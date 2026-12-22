import { createDecipheriv, createHash } from 'node:crypto';

function decryptSecret(value: string) {
  const [ivText, tagText, dataText] = String(value).split('.');
  if (!ivText || !tagText || !dataText) throw new Error('Invalid encrypted Chatwoot credential');
  const key = createHash('sha256').update(String(process.env.SECRETS_KEYS ?? process.env.NOCOBASE_ENCRYPTION_KEY ?? '')).digest();
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(ivText, 'base64url'));
  decipher.setAuthTag(Buffer.from(tagText, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(dataText, 'base64url')), decipher.final()]).toString('utf8');
}

export async function run({ input }: { input: { eventId: string; content: string; sessionId: string; employee: string; actorId: string } }, options: any): Promise<{ reply: string }> {
  // Workflow source handlers execute from application storage, outside the
  // package's node_modules resolution tree. Resolve the installed runtime
  // export explicitly, with a source/dev fallback for local execution.
  const runtimeImport = (specifier: string) => import(specifier);
  const aiEmployee = await runtimeImport('/app/dist/node_modules/@nocobase/app-plugin-ai-employee/dist/server/index.js').catch(() => import('@nocobase/app-plugin-ai-employee/server'));
  const aiEmployeeServer = await runtimeImport('/app/dist/node_modules/@nocobase/app-plugin-ai-employee/dist/server/index.js').catch(() => import('@nocobase/app-plugin-ai-employee/server'));
  const factory: any = options.services.resolve(aiEmployee.agentServiceFactoryToken);
  const conversations: any = options.services.resolve(aiEmployee.aiConversationsManagerToken);
  const database = await runtimeImport('/app/dist/node_modules/@nocobase/db/dist/src/index.js').catch(() => import('@nocobase/db'));
  const db: any = options.services.resolve(database.databaseManagerToken).connection();
  // AI Employee's native HTTP path passes the complete authenticated user as
  // `currentUser`. Do not replace it with a reduced `{ id, roles, isRoot }`
  // object: authorization resolves the user's native permission-set subject
  // from the user identity, while data tools also depend on the user shape.
  const principal: any = await db.repository('user').findOne({
    filter: { id: input.actorId },
    fields: ['id', 'username', 'name', 'email', 'kind', 'description', 'locale', 'isRoot'],
  });
  if (!principal) throw new Error('Execution principal was not found');
  const eventId = Number(input.eventId);
  const persist = async (values: Record<string, unknown>) => {
    if (Number.isSafeInteger(eventId) && eventId > 0) {
      await db.repository('socialEvents').updateOne({ filter: { id: eventId }, values });
    }
  };
  try {
    let sessionId = input.sessionId;
    let conversation: any = await conversations.getConversation({ sessionId, userId: principal.id });
    const defaultSkillSettings = {
      skills: ['data-metadata', 'data-query'],
      tools: ['getSkill', 'search_native_knowledge', 'getDataSources', 'dataSourceCounting', 'dataSourceQuery', 'getCollectionNames', 'getCollectionMetadata'],
      enabledSkills: ['data-metadata', 'data-query'],
      enabledTools: ['getSkill', 'search_native_knowledge', 'getDataSources', 'dataSourceCounting', 'dataSourceQuery', 'getCollectionNames', 'getCollectionMetadata'],
    };
    const storedSkillSettings = conversation?.options?.skillSettings ?? {};
    const skillSettings = {
      ...storedSkillSettings,
      skills: [...new Set([...(storedSkillSettings.skills ?? []), ...defaultSkillSettings.skills])],
      tools: [...new Set([...(storedSkillSettings.tools ?? []), ...defaultSkillSettings.tools])],
      enabledSkills: [...new Set([...(storedSkillSettings.enabledSkills ?? []), ...defaultSkillSettings.enabledSkills])],
      enabledTools: [...new Set([...(storedSkillSettings.enabledTools ?? []), ...defaultSkillSettings.enabledTools])],
    };
    if (!conversation) {
      const created = await conversations.create({
        userId: principal.id,
        aiEmployee: { username: input.employee },
        title: 'Chatwoot conversation',
        options: {
          skillSettings,
        },
      });
      sessionId = created.sessionId;
      conversation = created;
      await persist({ sessionId });
    } else {
      await conversations.update({ userId: principal.id, sessionId, options: { skillSettings } });
    }
    const agent = await factory.createAIEmployee({
        username: input.employee,
        from: 'main-agent',
        actor: { ...principal, type: 'user' },
        state: { sessionId },
        skillSettings,
        runtime: { logger: options.logger },
    });
    // Development runtime is packaged with NODE_ENV=production. Keep this
    // metadata-only diagnostic enabled for the explicitly instrumented R3-C
    // deployment; it never records prompts, secrets, or tool arguments.
    if (process.env.R3C_AI_TOOL_DIAGNOSTIC !== '0') {
      const aiManager = options.services.resolve(aiEmployeeServer.aiManagerToken);
      const registered = await aiManager.toolsManager.listTools({});
      options.logger?.info?.({
        event: 'r3c_ai_tool_boundary',
        actorId: String(principal.id),
        employee: input.employee,
        sessionId,
        registeredTools: registered.map((tool: any) => tool.definition?.name).filter(Boolean),
        skillKeys: Object.keys(skillSettings ?? {}),
      });
    }
    const result = await agent.invoke({ userMessages: [{ role: 'user', content: { type: 'text', content: input.content } }] });
    const message: any = result?.message;
    const rawContent: any = message?.content ?? result?.content ?? message;
    const content = typeof rawContent === 'string'
        ? rawContent
        : typeof rawContent?.content === 'string'
          ? rawContent.content
          : Array.isArray(rawContent)
            ? rawContent.map((part: any) => typeof part === 'string' ? part : part?.text ?? part?.content ?? '').join('')
          : JSON.stringify(rawContent ?? '');
    const event: any = await db.repository('socialEvents').findOne({ filter: { id: eventId } });
    const integration: any = event ? await db.repository('chatwootIntegrations').findOne({ filter: { id: event.integrationId } }) : null;
    if (!event || !integration?.enabled || !integration.chatwootApiTokenEncrypted) throw new Error('Chatwoot outbound is not configured for this integration');
    if (process.env.R3C_OUTBOUND_DISABLED === '1') {
      await persist({ aiResponse: content, status: 'completed', outboundStatus: 'disabled', processedAt: new Date() });
      return { reply: content };
    }
    const response = await fetch(`${String(integration.chatwootBaseUrl).replace(/\/$/, '')}/api/v1/accounts/${event.accountId}/conversations/${event.conversationId}/messages`, {
      method: 'POST',
      headers: { api_access_token: decryptSecret(integration.chatwootApiTokenEncrypted), 'content-type': 'application/json' },
      body: JSON.stringify({ content, message_type: 'outgoing', private: false }),
    });
    if (!response.ok) throw new Error(`Chatwoot outbound failed (${response.status})`);
    const sent: any = await response.json();
    await persist({ aiResponse: content, status: 'completed', outboundStatus: 'sent', outboundMessageId: sent?.id ?? sent?.message?.id ?? null, processedAt: new Date() });
    return { reply: content };
  } catch (error) {
    await persist({ status: 'failed', error: String(error instanceof Error ? error.message : error).slice(0, 2000), processedAt: new Date() });
    throw error;
  }
}

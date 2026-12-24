import { createDecipheriv, createHash } from 'node:crypto';

function decryptSecret(value: string) {
  const [ivText, tagText, dataText] = String(value).split('.');
  if (!ivText || !tagText || !dataText)
    throw new Error('Invalid encrypted Chatwoot credential');
  const key = createHash('sha256')
    .update(
      String(
        process.env.SECRETS_KEYS ?? process.env.NOCOBASE_ENCRYPTION_KEY ?? '',
      ),
    )
    .digest();
  const decipher = createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(ivText, 'base64url'),
  );
  decipher.setAuthTag(Buffer.from(tagText, 'base64url'));
  return Buffer.concat([
    decipher.update(Buffer.from(dataText, 'base64url')),
    decipher.final(),
  ]).toString('utf8');
}

export async function run(
  {
    input,
  }: {
    input: {
      eventId: string;
      content: string;
      sessionId: string;
      employee: string;
      actorId: string;
      integrationId: string;
      chatwootConversationId: string;
    };
  },
  options: any,
): Promise<{ reply: string }> {
  const runtimeImport = (specifier: string) => import(specifier);
  const unwrap = (value: any) => {
    let current = value;
    for (let depth = 0; depth < 4 && current && typeof current === 'object'; depth += 1) {
      current = current.id ?? current.value ?? current.key ?? current;
    }
    return current;
  };
  console.log('Chatwoot AI response workflow invoked with input:', input);
  const eventIdInput = unwrap(input.eventId);
  const contentInput = unwrap(input.content);
  const sessionInput = unwrap(input.sessionId);
  const employeeInput = unwrap(input.employee);
  const integrationInput = unwrap(input.integrationId);
  const conversationInput = unwrap(input.chatwootConversationId);
  const requiredString = (name: string, value: any) => {
    if (typeof value !== 'string' && typeof value !== 'number')
      throw new Error(`Workflow input ${name} must be a non-empty scalar string`);
    const normalized = String(value).trim();
    if (!normalized) throw new Error(`Workflow input ${name} must not be empty`);
    return normalized;
  };
  const actorInput = requiredString('actorId', unwrap(input.actorId));
  const integrationId = requiredString('integrationId', integrationInput);
  const sessionValue = requiredString('sessionId', sessionInput);
  const conversationId = requiredString('chatwootConversationId', conversationInput);
  // Workflow source handlers execute from application storage, outside the
  // package's node_modules resolution tree. Resolve the installed runtime
  // export explicitly, with a source/dev fallback for local execution.
  const aiEmployee = await runtimeImport(
    '/app/dist/node_modules/@nocobase/app-plugin-ai-employee/dist/server/index.js',
  ).catch(() => import('@nocobase/app-plugin-ai-employee/server'));
  const aiEmployeeServer = await runtimeImport(
    '/app/dist/node_modules/@nocobase/app-plugin-ai-employee/dist/server/index.js',
  ).catch(() => import('@nocobase/app-plugin-ai-employee/server'));
  const factory: any = options.services.resolve(
    aiEmployee.agentServiceFactoryToken,
  );
  const conversations: any = options.services.resolve(
    aiEmployee.aiConversationsManagerToken,
  );
  const database = await runtimeImport(
    '/app/dist/node_modules/@nocobase/db/dist/src/index.js',
  ).catch(() => import('@nocobase/db'));
  const db: any = options.services
    .resolve(database.databaseManagerToken)
    .connection();
  const repoFindOne = async (label: string, repository: any, filter: any, fields?: string[]) => {
    try {
      return await repository.findOne({ filter, ...(fields ? { fields } : {}) });
    } catch (error) {
      throw new Error(`${label} repository lookup failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  };
  // AI Employee's native HTTP path passes the complete authenticated user as
  // `currentUser`. Do not replace it with a reduced `{ id, roles, isRoot }`
  // object: authorization resolves the user's native permission-set subject
  // from the user identity, while data tools also depend on the user shape.
  const actorId = actorInput;
  const principal: any = await repoFindOne('principal', db.repository('user'), { id: String(actorId) }, [
      'id',
      'username',
      'name',
      'email',
      'kind',
      'description',
      'locale',
      'isRoot',
    ]);
  if (!principal) throw new Error('Execution principal was not found');
  const principalId = String(unwrap(principal.id));
  const principalRoles = Array.isArray(principal.roles)
    ? principal.roles.filter((role: unknown): role is string => typeof role === 'string')
    : ['member'];
  const eventId = Number(eventIdInput);
  const persist = async (values: Record<string, unknown>) => {
    if (Number.isSafeInteger(eventId) && eventId > 0) {
      await db
        .repository('socialEvents')
        .updateOne({ filter: { id: eventId }, values });
    }
  };
  try {
    let sessionId = sessionValue;
    let conversation: any;
    try {
      conversation = await conversations.getConversation({ sessionId, userId: principalId });
    } catch (error) {
      throw new Error(`conversation lookup failed: ${error instanceof Error ? error.message : String(error)}`);
    }
    // Employee configuration is the capability boundary. A conversation may
    // carry a narrower native skillSettings allowlist, but the workflow must
    // never manufacture or union tools/skills here: the native AgentService
    // applies the employee's enabledSkills/enabledTools policy first.
    const skillSettings = conversation?.options?.skillSettings;
    if (!conversation) {
      const created = await conversations.create({
        userId: principalId,
        aiEmployee: { username: String(employeeInput ?? '') },
        title: 'Chatwoot conversation',
      });
      sessionId = created.sessionId;
      conversation = created;
      await persist({ sessionId });
    }
    // Resolve an explicit unique Campus mention through the same controlled
    // select_active_campus write path before the agent turn. General queries
    // and ambiguous mentions remain non-mutating.
    const knowledgeTools: any = await runtimeImport(
      '/app/dist/node_modules/@business-assistant/app-plugin-knowledge-tools/dist/server/index.js',
    ).catch(() => import('@business-assistant/app-plugin-knowledge-tools/server'));
    if (knowledgeTools?.autoSelectExplicitCampus) {
      await knowledgeTools.autoSelectExplicitCampus({
        actor: { ...principal, id: principalId, roles: principalRoles, type: 'user' },
        state: { sessionId, eventId, chatwootContext: { integrationId, chatwootConversationId: conversationId } },
        deps: { database: { connection: () => db } },
      }, String(contentInput ?? ''));
    }
    const agent = await factory.createAIEmployee({
      username: String(employeeInput ?? ''),
      from: 'main-agent',
      actor: { ...principal, id: principalId, roles: principalRoles, type: 'user' },
      state: { sessionId, eventId, chatwootContext: { integrationId, chatwootConversationId: conversationId } },
      skillSettings,
      runtime: { logger: options.logger },
    });
    // Development runtime is packaged with NODE_ENV=production. Keep this
    // metadata-only diagnostic enabled for the explicitly instrumented R3-C
    // deployment; it never records prompts, secrets, or tool arguments.
    if (process.env.R3C_AI_TOOL_DIAGNOSTIC !== '0') {
      const aiManager = options.services.resolve(
        aiEmployeeServer.aiManagerToken,
      );
      const registered = await aiManager.toolsManager.listTools({});
      options.logger?.info?.({
        event: 'r3c_ai_tool_boundary',
        actorId: principalId,
        employee: String(employeeInput ?? ''),
        sessionId,
        registeredTools: registered
          .map((tool: any) => tool.definition?.name)
          .filter(Boolean),
        skillKeys: Object.keys(skillSettings ?? {}),
      });
    }
    const result = await agent.invoke({
      userMessages: [
        { role: 'user', content: { type: 'text', content: String(contentInput ?? '') } },
      ],
    });
    const message: any = result?.message;
    const rawContent: any = message?.content ?? result?.content ?? message;
    const content =
      typeof rawContent === 'string'
        ? rawContent
        : typeof rawContent?.content === 'string'
          ? rawContent.content
          : Array.isArray(rawContent)
            ? rawContent
                .map((part: any) =>
                  typeof part === 'string'
                    ? part
                    : (part?.text ?? part?.content ?? ''),
                )
                .join('')
            : JSON.stringify(rawContent ?? '');
    const event: any = await repoFindOne('social event', db.repository('socialEvents'), { id: eventId });
    const integration: any = event
      ? await repoFindOne('integration', db.repository('chatwootIntegrations'), { id: event.integrationId })
      : null;
    if (
      !event ||
      !integration?.enabled ||
      !integration.chatwootApiTokenEncrypted
    )
      throw new Error(
        'Chatwoot outbound is not configured for this integration',
      );
    if (process.env.R3C_OUTBOUND_DISABLED === '1') {
      await persist({
        aiResponse: content,
        status: 'completed',
        outboundStatus: 'disabled',
        processedAt: new Date(),
      });
      return { reply: content };
    }
    const response = await fetch(
      `${String(integration.chatwootBaseUrl).replace(/\/$/, '')}/api/v1/accounts/${event.accountId}/conversations/${event.conversationId}/messages`,
      {
        method: 'POST',
        headers: {
          api_access_token: decryptSecret(
            integration.chatwootApiTokenEncrypted,
          ),
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          content,
          message_type: 'outgoing',
          private: false,
        }),
      },
    );
    if (!response.ok)
      throw new Error(`Chatwoot outbound failed (${response.status})`);
    const sent: any = await response.json();
    await persist({
      aiResponse: content,
      status: 'completed',
      outboundStatus: 'sent',
      outboundMessageId: sent?.id ?? sent?.message?.id ?? null,
      processedAt: new Date(),
    });
    return { reply: content };
  } catch (error) {
    await persist({
      status: 'failed',
      error: String(error instanceof Error ? error.message : error).slice(
        0,
        2000,
      ),
      processedAt: new Date(),
    });
    throw error;
  }
}

import { createDecipheriv, createHash } from 'node:crypto';
import { basename, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Where this very module was actually loaded from, not an assumed mount
 * path: a deployed runtime loads a Workflow Artifact from
 * `<deploymentRoot>/storage/workflows/<key>/<hash>/...` (storage is a
 * sibling of `dist/`, not nested under it — see the production Dockerfile's
 * own comment: "the runtime takes the directory above `dist` as its
 * deployment root, so storage resolves to `/app/storage`"). Walking up
 * ancestor directories for `node_modules`, which a bare specifier import
 * does, therefore never reaches the framework's packages from here; they
 * only exist at `<deploymentRoot>/dist/node_modules`. Deriving that root
 * from the loaded file's own location keeps this independent of any one
 * container layout (`/app`), unlike hardcoding that path. */
function resolveDeploymentRoot(): string | null {
  let dir = dirname(fileURLToPath(import.meta.url));
  for (let depth = 0; depth < 32; depth += 1) {
    if (basename(dir) === 'storage') return dirname(dir);
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
  return null;
}
const deploymentRoot = resolveDeploymentRoot();
/** Tries the deployed Artifact's own `dist/node_modules` first (the only
 * path that resolves in a deployment where storage is not an ancestor of
 * the framework's packages), then falls back to a plain specifier, which
 * resolves normally in development (source-mounted, nothing under
 * `storage/` yet) and in any layout where ordinary ancestor resolution
 * already works. */
function resolveRuntimeImport(packageName: string, compiledEntryPath: string, sourceSpecifier: string) {
  const direct = deploymentRoot
    ? import(`${deploymentRoot}/dist/node_modules/${packageName}/${compiledEntryPath}`)
    : Promise.reject(new Error('No deployment root was found above this module'));
  return direct.catch(() => import(sourceSpecifier));
}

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
  const aiEmployee = await resolveRuntimeImport(
    '@nocobase/app-plugin-ai-employee',
    'dist/server/index.js',
    '@nocobase/app-plugin-ai-employee/server',
  );
  // Workflow artifacts can load a second copy of the AI Employee package
  // from dist/. Its token objects have the same names but are not identical
  // to the tokens used by the application container. Prefer the artifact
  // token only when the workflow service registry recognizes it; otherwise
  // resolve the token from the native package instance used by the app.
  const nativeAiEmployee = await import('@nocobase/app-plugin-ai-employee/server');
  const serviceToken = (name: 'agentServiceFactoryToken' | 'aiConversationsManagerToken') =>
    options.services.has(aiEmployee[name]) ? aiEmployee[name] : nativeAiEmployee[name];
  const aiEmployeeServer = nativeAiEmployee;
  const factory: any = options.services.resolve(serviceToken('agentServiceFactoryToken'));
  const conversations: any = options.services.resolve(serviceToken('aiConversationsManagerToken'));
  const database = await resolveRuntimeImport('@nocobase/db', 'dist/src/index.js', '@nocobase/db');
  const nativeDatabase = await import('@nocobase/db');
  const databaseManager = options.services.has(database.databaseManagerToken)
    ? database.databaseManagerToken
    : nativeDatabase.databaseManagerToken;
  const db: any = options.services
    .resolve(databaseManager)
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
    // Load the employee-owned identity before the agent turn. Greeting,
    // profile and role are native context for the model; greeting is a
    // reference, not text to concatenate after the model response.
    const employeeProfile: any = await repoFindOne(
      'AI Employee profile',
      db.repository('aiEmployees'),
      { username: String(employeeInput ?? '') },
      ['username', 'nickname', 'position', 'about', 'greeting', 'defaultPrompt'],
    );
    if (!employeeProfile) throw new Error('AI Employee profile was not found');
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
    const knowledgeTools: any = await resolveRuntimeImport(
      '@business-assistant/app-plugin-knowledge-tools',
      'dist/server/index.js',
      '@business-assistant/app-plugin-knowledge-tools/server',
    );
    const chatwootBridge: any = await resolveRuntimeImport(
      '@business-assistant/app-plugin-chatwoot-bridge',
      'dist/server/index.js',
      '@business-assistant/app-plugin-chatwoot-bridge/server',
    );
    const toolCtx = {
      actor: { ...principal, id: principalId, roles: principalRoles, type: 'user' },
      state: { sessionId, eventId, chatwootContext: { integrationId, chatwootConversationId: conversationId } },
      deps: { database: { connection: () => db } },
    };
    // Resolve an explicit unique Campus mention through the same controlled
    // select_active_campus write path before the agent turn. The tool's
    // inquire_area mode handles directory and count questions without
    // changing the selected Campus; general and ambiguous mentions here
    // remain non-mutating.
    const autoSelectResult = knowledgeTools?.autoSelectExplicitCampus
      ? await knowledgeTools.autoSelectExplicitCampus(toolCtx, String(contentInput ?? ''))
      : null;
    // A real Campus named outside this integration's advisory scope: decide
    // whether to stay silent (handoff only) or offer a human colleague,
    // before any agent turn runs. See
    // docs/tasks/TASK_05_HUMAN_HANDOFF_OUT_OF_SCOPE.vi.md.
    const handoffDecision = knowledgeTools?.evaluateHumanHandoff
      ? await knowledgeTools.evaluateHumanHandoff(toolCtx, autoSelectResult)
      : { action: 'NONE' as const };
    const integrationForHandoff: any = await repoFindOne(
      'integration',
      db.repository('chatwootIntegrations'),
      { id: Number(integrationId) },
    );
    // SILENT_HANDOFF is deliberately not short-circuited here: `evaluateHumanHandoff`
    // already recorded `pendingSilentHandoff` on the context, and the agent turn still
    // runs below so the customer's inbound message and the model's own tool trace stay
    // visible in the AI Employee's conversation history. The post-turn
    // `pendingSilentHandoff` block further down performs the actual suppression and
    // handoff after the turn completes. See
    // docs/tasks/TASK_05_HUMAN_HANDOFF_OUT_OF_SCOPE.vi.md.
    if (handoffDecision.action === 'OFFER_HANDOFF') {
      // Make the offer-to-confirmation transition durable at the workflow
      // boundary. Otherwise the next "ok" can be treated as a new AI query.
      const handoffContext: any = await repoFindOne(
        'conversation context',
        db.repository('chatwootConversationContexts'),
        { integrationId: Number(integrationId), chatwootConversationId: Number(conversationId) },
        ['id'],
      );
      if (handoffContext?.id != null) {
        await db.repository('chatwootConversationContexts').updateOne({
          filter: { id: handoffContext.id },
          values: { awaitingHandoffConfirmation: true, pendingSilentHandoff: false },
        });
      }
      await persist({
        aiResponse: handoffDecision.reply,
        status: 'completed',
        outboundStatus: process.env.R3C_OUTBOUND_DISABLED === '1' ? 'disabled' : 'sent',
        processedAt: new Date(),
      });
      if (process.env.R3C_OUTBOUND_DISABLED !== '1' && integrationForHandoff?.chatwootApiTokenEncrypted) {
        await fetch(
          `${String(integrationForHandoff.chatwootBaseUrl).replace(/\/$/, '')}/api/v1/accounts/${integrationForHandoff.chatwootAccountId}/conversations/${conversationId}/messages`,
          {
            method: 'POST',
            headers: {
              api_access_token: decryptSecret(integrationForHandoff.chatwootApiTokenEncrypted),
              'content-type': 'application/json',
            },
            body: JSON.stringify({ content: handoffDecision.reply, message_type: 'outgoing', private: false }),
          },
        );
      }
      return { reply: handoffDecision.reply };
    }
    // Captured before this turn's agent runs, so the post-turn safety net
    // below can tell a dangling offer from a previous turn (never answered,
    // must be cleared) apart from one the model itself just made via
    // `offer_human_handoff` in this very turn (must survive to the next
    // turn, for the customer's reply). See
    // docs/tasks/TASK_05_HUMAN_HANDOFF_OUT_OF_SCOPE.vi.md.
    const preTurnContext: any = await repoFindOne(
      'conversation context',
      db.repository('chatwootConversationContexts'),
      { integrationId: Number(integrationId), chatwootConversationId: Number(conversationId) },
      ['awaitingHandoffConfirmation'],
    );
    const wasAwaitingBeforeTurn = !!preTurnContext?.awaitingHandoffConfirmation;
    // Personal data the customer typed (phone numbers, emails) never reaches
    // the LLM provider or the persisted conversation history: it is replaced
    // by a shortcode here, and restored only in the final outbound reply.
    // See docs/tasks/TASK_06_PII_SHORTCODE_REDACTION.vi.md.
    const { redacted: redactedContent, tokens: piiTokens } = chatwootBridge?.redactPii
      ? chatwootBridge.redactPii(String(contentInput ?? ''))
      : { redacted: String(contentInput ?? ''), tokens: new Map<string, string>() };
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
    // Native AI Employee owns profile, role and greeting composition. The
    // workflow deliberately sends only the customer's message here; adding
    // profile text as a user message changes conversation semantics.
    const result = await agent.invoke({
      userMessages: [
        { role: 'user', content: { type: 'text', content: redactedContent } },
      ],
    });
    const message: any = result?.message;
    const rawContent: any = message?.content ?? result?.content ?? message;
    const rawReply =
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
    let content = chatwootBridge?.rehydratePii
      ? chatwootBridge.rehydratePii(rawReply, piiTokens)
      : rawReply;
    // The agent turn above may have called `confirm_human_handoff` or
    // `offer_human_handoff`. Re-read the context those write to rather than
    // inspecting tool-call results: the reply the customer actually
    // receives must be the fixed, scripted confirmation (or no reply at
    // all), not the model's own phrasing, and a confirmed/silent handoff
    // still needs its Chatwoot-side effect, which neither tool performs
    // itself. If an offer went unanswered, this turn is the one chance to
    // clear it — it is never carried forward another turn. See
    // docs/tasks/TASK_05_HUMAN_HANDOFF_OUT_OF_SCOPE.vi.md.
    const postTurnContext: any = await repoFindOne(
      'conversation context',
      db.repository('chatwootConversationContexts'),
      { integrationId: Number(integrationId), chatwootConversationId: Number(conversationId) },
      ['id', 'awaitingHandoffConfirmation', 'aiHandedOff', 'pendingSilentHandoff'],
    );
    if (postTurnContext?.pendingSilentHandoff) {
      // Set by `evaluateHumanHandoff` (out-of-scope Campus) or
      // `offer_human_handoff` (unknown topic) when this would be the first
      // reply this conversation ever sends: hand off without sending the
      // model's own "no information" text at all.
      await db.repository('chatwootConversationContexts').updateOne({
        filter: { id: postTurnContext.id },
        values: { pendingSilentHandoff: false },
      });
      if (integrationForHandoff?.enabled && integrationForHandoff.chatwootApiTokenEncrypted && process.env.R3C_OUTBOUND_DISABLED !== '1') {
        await chatwootBridge?.performChatwootHandoff?.(integrationForHandoff, {
          accountId: integrationForHandoff.chatwootAccountId,
          conversationId,
        });
      }
      await persist({ status: 'handed_off', outboundStatus: 'suppressed', processedAt: new Date() });
      return { reply: '' };
    }
    if (postTurnContext?.aiHandedOff) {
      content = knowledgeTools?.HANDOFF_CONFIRMED_REPLY ?? content;
      if (integrationForHandoff?.enabled && integrationForHandoff.chatwootApiTokenEncrypted && process.env.R3C_OUTBOUND_DISABLED !== '1') {
        await chatwootBridge?.performChatwootHandoff?.(integrationForHandoff, {
          accountId: integrationForHandoff.chatwootAccountId,
          conversationId,
        });
      }
    } else if (postTurnContext?.awaitingHandoffConfirmation && wasAwaitingBeforeTurn) {
      // A dangling offer from a previous turn that this turn's agent never
      // addressed with `confirm_human_handoff` — never carried forward a
      // second turn. A flag the model just set in this turn (via
      // `offer_human_handoff`) is left alone so the customer's next reply
      // can still confirm or decline it.
      await db.repository('chatwootConversationContexts').updateOne({
        filter: { id: postTurnContext.id },
        values: { awaitingHandoffConfirmation: false },
      });
    }
    // Next-topic suggestion review (v2): the model must not invent a
    // follow-up topic (it offered tuition details that do not exist in
    // Knowledge despite the Role prompt forbidding specific suggestions),
    // and its text is NEVER cut deterministically — cutting can remove
    // real information and leave the reply incoherent. Instead, only
    // when the reply actually contains a specific-topic suggestion, a
    // conditional LLM evaluation loop re-evaluates that suggestion
    // against verified topic availability: keep sends the reply
    // untouched; remove/replace sends the evaluator's FULL coherent
    // revised reply. The evaluator is a native AI Employee invoke on a
    // throwaway session (never the customer session, no Chatwoot context
    // in state, so no handoff/tool side effects on this conversation),
    // instructed to call no tools and return JSON only. No suggestion in
    // the reply → no evaluator call; the server may append at most one
    // templated suggestion under the value rules. Never on a handed-off
    // turn.
    if (!postTurnContext?.aiHandedOff && knowledgeTools?.applySuggestionReview) {
      const evaluateSuggestion = async (evaluationInput: any) => {
        const evaluator = await factory.createAIEmployee({
          username: String(employeeInput ?? ''),
          from: 'suggestion-review',
          actor: { ...principal, id: principalId, roles: principalRoles, type: 'user' },
          state: { sessionId: `${sessionId}-suggestion-review-${eventId}`, eventId },
          skillSettings,
          runtime: { logger: options.logger },
        });
        const prompt = knowledgeTools.buildSuggestionEvaluationPrompt(evaluationInput);
        const evalResult = await evaluator.invoke({
          userMessages: [{ role: 'user', content: { type: 'text', content: prompt } }],
        });
        const evalMessage: any = evalResult?.message;
        const evalRaw: any = evalMessage?.content ?? evalResult?.content ?? evalMessage;
        return typeof evalRaw === 'string'
          ? evalRaw
          : typeof evalRaw?.content === 'string'
            ? evalRaw.content
            : Array.isArray(evalRaw)
              ? evalRaw.map((part: any) => (typeof part === 'string' ? part : (part?.text ?? part?.content ?? ''))).join('')
              : evalRaw;
      };
      // Review the REDACTED reply so the evaluator loop never sees real
      // PII; shortcodes are restored only in the final outbound text.
      const suggestion = await knowledgeTools.applySuggestionReview(toolCtx, {
        customerMessage: redactedContent,
        reply: rawReply,
        handoffTurn: Boolean(postTurnContext?.awaitingHandoffConfirmation),
        evaluate: evaluateSuggestion,
      });
      if (suggestion?.reply) content = chatwootBridge?.rehydratePii ? chatwootBridge.rehydratePii(suggestion.reply, piiTokens) : suggestion.reply;
    }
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

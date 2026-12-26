import path from 'node:path';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import {
  defineApiRoutes,
  defineRootRoutes,
  defineRepositoryApiRoutes,
} from '@nocobase/app-server/router';
import {
  defineServerPlugin,
  type AppPluginApplication,
  type AppServerPlugin,
} from '@nocobase/app-server/plugins';
import { databaseManagerToken } from '@nocobase/db';
import { authenticationToken } from '@nocobase/app-plugin-authentication';
import { workflowServiceToken } from '@nocobase/app-plugin-workflow/server';
import { Hono } from 'hono';
import { decryptSecret, encryptSecret } from './secret-crypto.js';

const text = (v: unknown) => (v == null ? '' : String(v));
const validId = (v: unknown) =>
  Number.isSafeInteger(Number(v)) && Number(v) > 0 ? Number(v) : null;
const unique = (e: any) =>
  e?.name === 'SequelizeUniqueConstraintError' ||
  e?.original?.code === '23505' ||
  e?.parent?.code === '23505';
const sessionIdFor = (
  accountId: number,
  inboxId: number,
  conversationId: number,
) => {
  const hex = createHash('sha256')
    .update(`chatwoot:${accountId}:${inboxId}:${conversationId}`)
    .digest('hex')
    .slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20)}`;
};
function signature(raw: string, ts: string, sig: string, secret: string) {
  if (
    !/^\d+$/.test(ts) ||
    !sig.startsWith('sha256=') ||
    Math.abs(Date.now() / 1000 - Number(ts)) > 300
  )
    return false;
  const a = Buffer.from(
    `sha256=${createHmac('sha256', secret).update(`${ts}.${raw}`).digest('hex')}`,
  );
  const b = Buffer.from(sig);
  return a.length === b.length && timingSafeEqual(a, b);
}

const routes = defineRootRoutes<AppPluginApplication>(async (app) => {
  const router = new Hono();
  router.post('/chatwootBridge:inbound', async (ctx) => {
    // HMAC must cover the exact bytes sent by Chatwoot. Parsing and
    // re-serializing JSON changes valid representations such as 1.0 to 1.
    const raw = await ctx.req.text();
    const payload = JSON.parse(raw) as any;
    const accountId = validId(payload.account?.id ?? payload.account_id);
    const inboxId = validId(payload.inbox?.id ?? payload.inbox_id);
    const conversationId = validId(
      payload.conversation?.id ?? payload.conversation_id,
    );
    const messageId = validId(payload.id ?? payload.message_id);
    console.log('Received Chatwoot webhook:', {
      accountId,
      inboxId,
      conversationId,
      messageId,
      event: payload.event,
      messageType: payload.message_type,
      senderType: payload.sender_type,
      private: payload.private,
    });
    if (!accountId || !inboxId || !conversationId || !messageId)
      return ctx.json({ error: { message: 'Unauthorized webhook' } }, 401);
    const db = app.container.resolve(databaseManagerToken).connection();
    const repository: any = db.repository('chatwootIntegrations');
    const integrations = await repository.findMany({
      filter: {
        chatwootAccountId: accountId,
        chatwootInboxId: inboxId,
        enabled: true,
      },
      limit: 2,
    });
    if (integrations.length !== 1)
      return ctx.json(
        { error: { message: 'Integration not configured' } },
        403,
      );
    const integration: any = integrations[0];
    if (!integration.organizationId)
      return ctx.json({ error: { message: 'Integration organization scope is not configured' } }, 409);
    const secret = integration.webhookSecretEncrypted
      ? decryptSecret(integration.webhookSecretEncrypted)
      : '';
    const ts = text(ctx.req.header('x-chatwoot-timestamp'));
    const sig = text(ctx.req.header('x-chatwoot-signature'));
    if (!secret || !signature(raw, ts, sig, secret))
      return ctx.json({ error: { message: 'Unauthorized webhook' } }, 401);
    if (
      payload.event !== 'message_created' ||
      payload.message_type !== 'incoming' ||
      payload.private === true ||
      ['agent_bot', 'agentbot', 'user'].includes(
        text(payload.sender_type).toLowerCase(),
      )
    )
      return ctx.json({ data: { accepted: false, reason: 'not_relevant' } });
    const externalEventId = `${accountId}:${inboxId}:${messageId}:message_created`;
    try {
      const row = await (db.repository('socialEvents') as any).createOne({
        values: {
          externalEventId,
          integrationId: integration.id,
          accountId,
          inboxId,
          conversationId,
          messageId,
          eventType: 'message_created',
          messageType: 'incoming',
          senderType: text(payload.sender_type),
          content: text(payload.content),
          status: 'processing',
          outboundStatus: 'disabled',
          receivedAt: new Date(),
          requestId: text(ctx.req.header('x-request-id')) || undefined,
        },
      });
      const createdId = row?.id ?? row?.dataValues?.id ?? row?.get?.('id');
      const persisted: any = createdId
        ? row
        : await (db.repository('socialEvents') as any).findOne({
            filter: { externalEventId },
          });
      const eventId =
        createdId ??
        persisted?.id ??
        persisted?.dataValues?.id ??
        persisted?.get?.('id');
      if (!eventId)
        throw new Error('social_events create did not return an id');
      const principals = await (db.repository('user') as any).findMany({
        filter: { username: integration.executionPrincipalRef },
        limit: 2,
      });
      const principal: any = principals[0];
      if (!principal)
        throw new Error('Configured execution principal was not found');
      const workflow = app.container.resolve(workflowServiceToken);
      const priorRows: any[] = await (
        db.repository('socialEvents') as any
      ).findMany({ filter: { conversationId }, limit: 10 });
      const sessionId =
        priorRows
          .sort((a, b) => Number(b?.id || 0) - Number(a?.id || 0))
          .find((candidate) => candidate?.sessionId)?.sessionId ||
        sessionIdFor(accountId, inboxId, conversationId);
      await (db.repository('socialEvents') as any).updateOne({
        filter: { id: eventId },
        values: { sessionId },
      });
      if (!integration.workflowKey || !integration.aiEmployeeUsername)
        throw new Error('Integration AI workflow is not configured');
      const contextRepository: any = db.repository('chatwootConversationContexts');
      let context: any = await contextRepository.findOne({ filter: { integrationId: integration.id, chatwootConversationId: conversationId } });
      if (!context) {
        context = await contextRepository.createOne({ values: { integrationId: integration.id, chatwootConversationId: conversationId, sessionId } });
      }
      // A human colleague has already taken over this conversation (see
      // docs/tasks/TASK_05_HUMAN_HANDOFF_OUT_OF_SCOPE.vi.md): never trigger
      // the AI workflow for it again, so the bot does not talk over them.
      if (context.aiHandedOff) {
        await (db.repository('socialEvents') as any).updateOne({
          filter: { id: eventId },
          values: { status: 'suppressed_handed_off', outboundStatus: 'suppressed' },
        });
        return ctx.json({ data: { accepted: true, duplicate: false, eventId, workflow: { status: 'skipped', reason: 'ai_handed_off' } } });
      }
      const receipt: any = await workflow.trigger(
        integration.workflowKey,
        {
          eventId: String(eventId),
          content: text(payload.content),
          sessionId,
          employee: integration.aiEmployeeUsername,
          actorId: String(principal.id),
          integrationId: String(integration.id),
          chatwootConversationId: String(conversationId),
        },
        { eventKey: externalEventId },
      );
      if (receipt.status === 'accepted')
        await (db.repository('socialEvents') as any).updateOne({
          filter: { id: eventId },
          values: { workflowRunId: receipt.runId, executionId: receipt.runId },
        });
      return ctx.json({
        data: { accepted: true, duplicate: false, eventId, workflow: receipt },
      });
    } catch (e) {
      if (unique(e))
        return ctx.json({ data: { accepted: true, duplicate: true } });
      throw e;
    }
  });
  return router;
});

const repositories = defineApiRoutes<AppPluginApplication>(async (app) => {
  const router = new Hono();
  const auth = app.container.resolve(authenticationToken);
  router.use('*', auth.required());
  router.route(
    '/',
    await defineRepositoryApiRoutes({
      repositories: [
        {
          name: 'chatwootIntegrations',
          actions: {
            findMany: {},
            findOne: {},
            count: {},
            createOne: {},
            updateOne: {},
            deleteOne: {},
          },
          policy: { read: true, create: true, update: true, delete: true },
        },
        {
          name: 'socialEvents',
          actions: { findMany: {}, findOne: {}, count: {} },
          policy: { read: true, create: false, update: false, delete: false },
        },
      ],
    }).createRouter(app),
  );
  return router;
});

const integrationManagement = defineApiRoutes<AppPluginApplication>(
  async (app) => {
    const router = new Hono();
    const auth = app.container.resolve(authenticationToken);
    router.use('*', auth.required());
    const safe = (row: any) => {
      const {
        chatwootApiTokenEncrypted,
        webhookSecretEncrypted,
        accessTokenRef,
        webhookSecretRef,
        ...publicRow
      } = row ?? {};
      return {
        ...publicRow,
        hasApiToken: Boolean(chatwootApiTokenEncrypted),
        hasWebhookSecret: Boolean(webhookSecretEncrypted),
      };
    };
    router.post('/chatwootBridge:integrationList', async (ctx) => {
      const db = app.container.resolve(databaseManagerToken).connection();
      const rows = await (
        db.repository('chatwootIntegrations') as any
      ).findMany({});
      return ctx.json({ data: rows.map(safe) });
    });
    router.post('/chatwootBridge:integrationCreate', async (ctx) => {
      const body: any = await ctx.req.json();
      const db = app.container.resolve(databaseManagerToken).connection();
      const values = {
        ...body,
        organizationId: body.organizationId == null || body.organizationId === '' ? null : Number(body.organizationId),
        brandId: body.brandId == null || body.brandId === '' ? null : Number(body.brandId),
        allowedCampusIds: body.allowedCampusIds == null || body.allowedCampusIds === '' ? null : (Array.isArray(body.allowedCampusIds) ? body.allowedCampusIds.map(Number) : String(body.allowedCampusIds).split(',').map((v) => Number(v.trim())).filter(Number.isSafeInteger)),
        handoffTeamId: body.handoffTeamId == null || body.handoffTeamId === '' ? null : Number(body.handoffTeamId),
        chatwootApiTokenEncrypted: body.chatwootApiToken
          ? encryptSecret(String(body.chatwootApiToken))
          : undefined,
        webhookSecretEncrypted: body.webhookSecret
          ? encryptSecret(String(body.webhookSecret))
          : undefined,
      };
      delete values.chatwootApiToken;
      delete values.webhookSecret;
      const row = await (db.repository('chatwootIntegrations') as any).create({
        values,
      });
      return ctx.json({ data: safe(row) });
    });
    router.post('/chatwootBridge:integrationUpdate', async (ctx) => {
      const body: any = await ctx.req.json();
      const db = app.container.resolve(databaseManagerToken).connection();
      const values = { ...body.values };
      if (values.organizationId !== undefined) values.organizationId = values.organizationId === '' ? null : Number(values.organizationId);
      if (values.brandId !== undefined) values.brandId = values.brandId === '' ? null : Number(values.brandId);
      if (values.allowedCampusIds !== undefined)
        values.allowedCampusIds = values.allowedCampusIds === '' ? null : (Array.isArray(values.allowedCampusIds) ? values.allowedCampusIds.map(Number) : String(values.allowedCampusIds).split(',').map((v) => Number(v.trim())).filter(Number.isSafeInteger));
      if (values.handoffTeamId !== undefined)
        values.handoffTeamId = values.handoffTeamId === '' ? null : Number(values.handoffTeamId);
      if (values.chatwootApiToken)
        values.chatwootApiTokenEncrypted = encryptSecret(
          String(values.chatwootApiToken),
        );
      if (values.webhookSecret)
        values.webhookSecretEncrypted = encryptSecret(
          String(values.webhookSecret),
        );
      delete values.chatwootApiToken;
      delete values.webhookSecret;
      const row = await (
        db.repository('chatwootIntegrations') as any
      ).updateOne({ filter: { id: body.id }, values });
      return ctx.json({ data: safe(row) });
    });
    return router;
  },
);

const plugin: AppServerPlugin = defineServerPlugin({
  baseDir: path.resolve(import.meta.dirname, '..'),
  packageName: '@business-assistant/app-plugin-chatwoot-bridge',
  routes: [routes, repositories, integrationManagement],
  database: { migrations: './database/migrations' },
});
export default plugin;

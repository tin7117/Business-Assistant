import path from 'node:path';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { defineApiRoutes, defineRootRoutes, defineRepositoryApiRoutes } from '@nocobase/app-server/router';
import { defineServerPlugin, type AppPluginApplication, type AppServerPlugin } from '@nocobase/app-server/plugins';
import { databaseManagerToken } from '@nocobase/db';
import { authenticationToken } from '@nocobase/app-plugin-authentication';
import { Hono } from 'hono';

const text = (v: unknown) => v == null ? '' : String(v);
const validId = (v: unknown) => Number.isSafeInteger(Number(v)) && Number(v) > 0 ? Number(v) : null;
const unique = (e: any) => e?.name === 'SequelizeUniqueConstraintError' || e?.original?.code === '23505' || e?.parent?.code === '23505';
function signature(raw: string, ts: string, sig: string, secret: string) {
  if (!/^\d+$/.test(ts) || !sig.startsWith('sha256=') || Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  const a = Buffer.from(`sha256=${createHmac('sha256', secret).update(`${ts}.${raw}`).digest('hex')}`);
  const b = Buffer.from(sig); return a.length === b.length && timingSafeEqual(a, b);
}

const routes = defineRootRoutes<AppPluginApplication>(async (app) => {
  const router = new Hono();
  router.post('/chatwootBridge:inbound', async (ctx) => {
    const raw = text((ctx as any).request?.rawBody) || JSON.stringify(await ctx.req.json());
    const payload = JSON.parse(raw) as any;
    const accountId = validId(payload.account?.id ?? payload.account_id); const inboxId = validId(payload.inbox?.id ?? payload.inbox_id); const conversationId = validId(payload.conversation?.id ?? payload.conversation_id); const messageId = validId(payload.id ?? payload.message_id);
    if (!accountId || !inboxId || !conversationId || !messageId) return ctx.json({ error: { message: 'Unauthorized webhook' } }, 401);
    const db = app.container.resolve(databaseManagerToken).connection();
    const repository: any = db.repository('chatwootIntegrations'); const integrations = await repository.find({ filter: { chatwootAccountId: accountId, chatwootInboxId: inboxId, enabled: true }, limit: 2 });
    if (integrations.length !== 1) return ctx.json({ error: { message: 'Integration not configured' } }, 403);
    const integration: any = integrations[0]; const vars = (app as any).environment.getVariablesAndSecrets(); const secret = text(vars[text(integration.webhookSecretRef)]); const ts = text(ctx.req.header('x-chatwoot-timestamp')); const sig = text(ctx.req.header('x-chatwoot-signature'));
    if (!secret || !signature(raw, ts, sig, secret)) return ctx.json({ error: { message: 'Unauthorized webhook' } }, 401);
    if (payload.event !== 'message_created' || payload.message_type !== 'incoming' || payload.private === true || ['agent_bot', 'agentbot', 'user'].includes(text(payload.sender_type).toLowerCase())) return ctx.json({ data: { accepted: false, reason: 'not_relevant' } });
    const externalEventId = `${accountId}:${inboxId}:${messageId}:message_created`;
    try { const row = await (db.repository('socialEvents') as any).create({ values: { externalEventId, integrationId: integration.id, accountId, inboxId, conversationId, messageId, eventType: 'message_created', messageType: 'incoming', senderType: text(payload.sender_type), content: text(payload.content), status: 'received', outboundStatus: 'disabled', receivedAt: new Date(), requestId: text(ctx.req.header('x-request-id')) || undefined } }); return ctx.json({ data: { accepted: true, duplicate: false, eventId: row.id } }); } catch (e) { if (unique(e)) return ctx.json({ data: { accepted: true, duplicate: true } }); throw e; }
  });
  return router;
});

const repositories = defineApiRoutes<AppPluginApplication>(async (app) => { const router = new Hono(); const auth = app.container.resolve(authenticationToken); router.use('*', auth.required()); router.route('/', await defineRepositoryApiRoutes({ repositories: [{ name: 'chatwootIntegrations', actions: { findMany: {}, findOne: {}, count: {}, createOne: {}, updateOne: {}, deleteOne: {} }, policy: { read: true, create: true, update: true, delete: true } }, { name: 'socialEvents', actions: { findMany: {}, findOne: {}, count: {} }, policy: { read: true, create: false, update: false, delete: false } }] }).createRouter(app)); return router; });

const plugin: AppServerPlugin = defineServerPlugin({ baseDir: path.resolve(import.meta.dirname, '..'), packageName: '@business-assistant/app-plugin-chatwoot-bridge', routes: [routes, repositories], database: { migrations: './database/migrations' } });
export default plugin;

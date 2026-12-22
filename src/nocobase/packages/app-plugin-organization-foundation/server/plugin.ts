import path from 'node:path';

import { defineServerPlugin, type AppPluginApplication, type AppServerPlugin } from '@nocobase/app-server/plugins';
import { defineApiRoutes, defineRepositoryApiRoutes } from '@nocobase/app-server/router';
import { Hono } from 'hono';
import { databaseManagerToken } from '@nocobase/db';
import { authorizationToken } from '@nocobase/app-plugin-authorization/server';
import { authenticationToken } from '@nocobase/app-plugin-authentication';
import { KnowledgeAccessProvider } from './knowledge-access.js';
import { organizationResources } from './organization-resources.js';

const crudActions = {
  findMany: { maxLimit: 100 },
  findOne: {},
  count: {},
  createOne: {},
  updateOne: {},
  deleteOne: {},
};

const crudPolicy = {
  read: true,
  create: true,
  update: true,
  delete: true,
};

const organizationRepositoryRoutes = defineRepositoryApiRoutes({
  repositories: [
    { name: 'organizations', actions: crudActions, policy: crudPolicy },
    { name: 'brands', actions: crudActions, policy: crudPolicy },
    { name: 'campuses', actions: crudActions, policy: crudPolicy },
    { name: 'campusSchedules', collection: 'campus_schedules', actions: crudActions, policy: crudPolicy },
    { name: 'knowledgeDocumentMetadata', actions: crudActions, policy: crudPolicy },
    { name: 'knowledgeTopics', actions: crudActions, policy: crudPolicy },
    { name: 'knowledgeSpaceBindings', actions: crudActions, policy: crudPolicy },
    { name: 'kbSpaces', actions: { findMany: { maxLimit: 200 }, findOne: {}, count: {}, createOne: {}, updateOne: {} }, policy: { read: true, create: true, update: true, delete: false } },
  ],
});

const securedOrganizationRoutes = defineApiRoutes<AppPluginApplication>(async (app) => {
  const router = new Hono();
  const authentication = app.container.resolve(authenticationToken);
  const authorization = app.container.resolve(authorizationToken);
  router.use('*', authentication.required(), authorization.middleware());
  for (const [repository, resource] of organizationResources) {
    const reference = resource.reference();
    router.use('*', authorization.database.authorizeRepository({
      repository,
      resource: reference,
      actions: { findMany: 'read', findOne: 'read', count: 'read', createOne: 'create', updateOne: 'update', deleteOne: 'delete' },
    }));
  }
  router.get('/organizationPermissions', async (context) => {
    const authzContext = (context as any).var?.authz;
    if (!authzContext?.identity) return context.json({ error: { message: 'Authorization context is unavailable.' } }, 403);
    const identity = authzContext.identity;
    const rawPrincipal = identity?.principal ?? identity?.user ?? identity;
    const principal = rawPrincipal?.id || rawPrincipal?.userId
      ? { ...rawPrincipal, type: rawPrincipal.type ?? 'user', id: String(rawPrincipal.id ?? rawPrincipal.userId) }
      : rawPrincipal;
    const sets = await (authorization as any).permissionSets.getEffective({ principal });
    const unrestricted = Boolean(principal?.isRoot || principal?.isSuperAdmin || (sets ?? []).some((set: any) => String(set.key) === 'root'));
    return context.json({
      data: {
        unrestricted,
        permissions: sets.flatMap((set: any) => set.grants ?? []),
      },
    });
  });
  router.route('/', await organizationRepositoryRoutes.createRouter(app));
  return router;
});

const provisionRoutes = defineApiRoutes<AppPluginApplication>((app) => {
  const router = new Hono();
  router.post('/knowledgeSpaceBindings/provision', async (context) => {
    const body = await context.req.json<{ scope?: string; entityId?: string }>();
    const scope = String(body.scope ?? '');
    const entityId = String(body.entityId ?? '');
    const collection = scope === 'organization' ? 'organizations' : scope === 'brand' ? 'brands' : scope === 'campus' ? 'campuses' : '';
    if (!collection || !entityId) return context.json({ error: { message: 'Invalid Space scope or entity ID.' } }, 400);
    const db = app.container.resolve(databaseManagerToken).connection();
    const normalizedEntityId = /^\d+$/.test(entityId) ? Number(entityId) : entityId;
    const entity = await db.repository(collection).findOne({ filter: { id: normalizedEntityId } });
    if (!entity) return context.json({ error: { message: 'Entity not found.' } }, 404);
    const spaceId = `${scope}-${entityId}`;
    const spaces = db.repository('kbSpaces');
    const existing = await spaces.findOne({ filter: { id: spaceId } });
    if (!existing) await spaces.createOne({ values: { id: spaceId, scope, scopeId: entityId, settings: {} } });
    const bindings = db.repository('knowledgeSpaceBindings');
    const binding = await bindings.findOne({ filter: { entityType: scope, entityId } });
    if (!binding) await bindings.createOne({ values: { spaceId, entityType: scope, entityId, enabled: true, status: 'valid', displayName: String(entity.name ?? '') } });
    return context.json({ data: { spaceId, scope, scopeId: entityId, title: String(entity.name ?? '') } });
  });
  return router;
});

const plugin: AppServerPlugin = defineServerPlugin({
  baseDir: path.resolve(import.meta.dirname, '..'),
  packageName: '@business-assistant/app-plugin-organization-foundation',
  serviceProviders: [KnowledgeAccessProvider],
  routes: [securedOrganizationRoutes, provisionRoutes],
  database: { migrations: './database/migrations' },
});

export default plugin;

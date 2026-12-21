import path from 'node:path';

import { defineServerPlugin, type AppServerPlugin } from '@nocobase/app-server/plugins';
import { defineRepositoryApiRoutes } from '@nocobase/app-server/router';
import { KnowledgeAccessProvider } from './knowledge-access.js';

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

const organizationRoutes = defineRepositoryApiRoutes({
  repositories: [
    { name: 'organizations', actions: crudActions, policy: crudPolicy },
    { name: 'brands', actions: crudActions, policy: crudPolicy },
    { name: 'campuses', actions: crudActions, policy: crudPolicy },
    { name: 'knowledgeDocumentMetadata', actions: crudActions, policy: crudPolicy },
    { name: 'knowledgeTopics', actions: crudActions, policy: crudPolicy },
    { name: 'knowledgeSpaceBindings', actions: crudActions, policy: crudPolicy },
  ],
});

const plugin: AppServerPlugin = defineServerPlugin({
  baseDir: path.resolve(import.meta.dirname, '..'),
  packageName: '@business-assistant/app-plugin-organization-foundation',
  serviceProviders: [KnowledgeAccessProvider],
  routes: [organizationRoutes],
  database: { migrations: './database/migrations' },
});

export default plugin;

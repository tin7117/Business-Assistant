import path from 'node:path';
import { defineServerPlugin } from '@nocobase/app-server/plugins';
import { defineRepositoryApiRoutes } from '@nocobase/app-server/router';
const readOnlyActions = {
    findMany: { maxLimit: 100 },
    findOne: {},
    count: {},
};
const readOnlyPolicy = {
    read: true,
    create: false,
    update: false,
    delete: false,
};
const organizationRoutes = defineRepositoryApiRoutes({
    repositories: [
        { name: 'organizations', actions: readOnlyActions, policy: readOnlyPolicy },
        { name: 'brands', actions: readOnlyActions, policy: readOnlyPolicy },
        { name: 'campuses', actions: readOnlyActions, policy: readOnlyPolicy },
    ],
});
const plugin = defineServerPlugin({
    baseDir: path.resolve(import.meta.dirname, '..'),
    packageName: '@business-assistant/app-plugin-organization-foundation',
    routes: [organizationRoutes],
});
export default plugin;

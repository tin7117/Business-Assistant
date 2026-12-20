import path from 'node:path';

import {
  defineServerPlugin,
  type AppServerPlugin,
} from '@nocobase/app-server/plugins';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  defineApiRoutes,
  type AppApiRouteContribution,
} from '@nocobase/app-server/router';
import { Hono } from 'hono';

const apiRoutes: AppApiRouteContribution<AppPluginApplication> =
  defineApiRoutes(() => {
    const router = new Hono();
    router.get('/businessAssistantSmoke', (context) =>
      context.json({ data: { ok: true, plugin: '@business-assistant/app-plugin-smoke' } }),
    );
    return router;
  });

const plugin: AppServerPlugin = defineServerPlugin({
  baseDir: path.resolve(import.meta.dirname, '..'),
  packageName: '@business-assistant/app-plugin-smoke',
  routes: [apiRoutes],
});

export default plugin;

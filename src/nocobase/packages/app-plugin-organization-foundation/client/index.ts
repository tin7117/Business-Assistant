import { defineClientPlugin, defineAppRoutes } from '@nocobase/app-client/plugins';

export default defineClientPlugin({
  packageName: '@business-assistant/app-plugin-organization-foundation',
  routes: defineAppRoutes([
    { name: 'organizations', path: '/organizations', auth: 'required', authz: { resource: { type: 'page', id: 'organizations' }, action: 'access' }, navigation: { title: 'Organizations', order: 10 }, componentLoader: () => import('./pages/organization-pages.js').then((m) => ({ default: m.OrganizationPage })) },
    { name: 'brands', path: '/brands', auth: 'required', authz: { resource: { type: 'page', id: 'brands' }, action: 'access' }, navigation: { title: 'Brands', order: 11 }, componentLoader: () => import('./pages/organization-pages.js').then((m) => ({ default: m.BrandsPage })) },
    { name: 'campuses', path: '/campuses', auth: 'required', authz: { resource: { type: 'page', id: 'campuses' }, action: 'access' }, navigation: { title: 'Campuses', order: 12 }, componentLoader: () => import('./pages/organization-pages.js').then((m) => ({ default: m.CampusesPage })) },
    { name: 'knowledge', path: '/knowledge', auth: 'required', authz: { resource: { type: 'page', id: 'knowledge' }, action: 'access' }, navigation: { title: 'Knowledge', order: 13 }, componentLoader: () => import('./pages/knowledge-spaces.js').then((m) => ({ default: m.KnowledgeSpacesPage })) },
    { name: 'knowledgeSpaceBindings', path: '/knowledge-space-bindings', auth: 'required', componentLoader: () => import('./pages/knowledge-space-bindings.js').then((m) => ({ default: m.KnowledgeSpaceBindingsPage })) },
  ]),
});

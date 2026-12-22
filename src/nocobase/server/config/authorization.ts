import { defaultAccess } from '@nocobase/app-plugin-authz-default-access/server';
import { sharingRules } from '@nocobase/app-plugin-authz-sharing-rules/server';
import { restrictionRules } from '@nocobase/app-plugin-authz-restriction-rules/server';
import {
  defineAppConfig,
  type AppConfigFactory,
} from '@nocobase/app-server/config';
import {
  type AppAuthorization,
  type AuthorizationConfig,
} from '@nocobase/app-plugin-authorization/server';
import type { AuthorizationPlugin } from '@nocobase/authorization/core';
import { organizationResources } from '../../packages/app-plugin-organization-foundation/server/organization-resources.js';

/**
 * Opt the organization foundation repositories into the native V3 database
 * permission catalog. This only registers the operations shown in Permission
 * Sets; record-level enforcement remains a separate, explicitly gated task.
 */
const organizationBusinessOperations = (): AuthorizationPlugin => ({
  id: 'organization-business-operations',
  setup(authz) {
    // AuthorizationPlugin is intentionally typed against the core host. The
    // database extension adds this API at runtime; AppAuthorization is the
    // verified host type supplied by @nocobase/app-plugin-authorization.
    const collections = (authz as unknown as AppAuthorization).database.collections;
    // The native authorization UI only lists registered resource types that
    // have a section. NocoBase's built-in UI uses `business` for database
    // resources; registering this default is what makes the catalog visible
    // in Permission Set editor.
    (authz as unknown as AppAuthorization).ui.defaultSection(
      'database.collection',
      'business',
    );
    for (const name of [
      'main.organizations',
      'main.brands',
      'main.campuses',
      'main.campus_schedules',
      'chatwootIntegrations',
      'socialEvents',
    ]) {
      if (['main.organizations', 'main.brands', 'main.campuses', 'main.campus_schedules'].includes(name)) continue;
      collections.add({
        name,
        title: { key: name, ns: '@business-assistant/plugin-organization-foundation' },
        actions: ['read', 'create', 'update', 'delete'],
      });
    }
    for (const [, resource] of organizationResources) {
      const reference = (authz as any).compositeResources.define(resource);
      (authz as any).ui.place(reference, { section: (authz as any).ui.sections.other('business') });
    }
  },
});

// Permission sets, database, pages, settings, composites and workspace placement are built in.
const authorization: AppConfigFactory<AuthorizationConfig> = defineAppConfig(
  (_runtime) => ({
    permissionSets: { rootSet: 'root', defaultSet: 'member' },
    plugins: [
      defaultAccess(),
      sharingRules(),
      restrictionRules(),
      organizationBusinessOperations(),
    ],
  }),
);

export default authorization;

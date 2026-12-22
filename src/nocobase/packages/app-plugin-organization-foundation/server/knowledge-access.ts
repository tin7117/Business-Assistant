import { ServiceProvider } from '@nocobase/service-provider';
import { knowledgeAccessToken, knowledgeToken } from '@nocobase/app-plugin-knowledge/server/tokens';
import { accessOf } from '@nocobase/app-plugin-knowledge/shared/knowledge';
import { databaseManagerToken } from '@nocobase/db';
import { authorizationToken } from '@nocobase/app-plugin-authorization/server';

const allowedScopes = new Set(['default', 'organization', 'brand', 'campus']);
const names = new Map<string, string>();
const parents = new Map<string, readonly { scope: string; scopeId: string }[]>();
const smallWonderRefs = new Set<string>();

export class KnowledgeAccessProvider extends ServiceProvider<any> {
  readonly name = '@business-assistant/organization-knowledge-access';

  register() {
    const db = this.app.container.resolve(databaseManagerToken).connection();
    this.app.container.instance(knowledgeAccessToken, {
      space: (space: any) => (allowedScopes.has(space.scope) && (space.scope === 'default' || space.scopeId) ? space : null),
      inherits: (space: any) => parents.get(`${space.scope}:${space.scopeId}`) ?? [],
      forReader: (reader: any) => ({
        access: async (space: any) => {
          const userId = String(reader?.userId ?? '');
          if (!userId) return accessOf('none');
          const assignments = await db.repository('authorizationPermissionSetAssignments').findMany({
            filter: { subjectType: 'user', subjectId: userId },
          });
          if (assignments.some((assignment: any) => String(assignment.permissionSetKey) === 'root')) return accessOf('manage');
          // Any explicit non-root Permission Set assignment is the native policy
          // boundary. The resolver deliberately does not depend on a key/title
          // chosen by an administrator; changing the Permission Set name keeps
          // the authorization behavior intact.
          if (assignments.length === 0) return accessOf('none');
          if (space?.scope === 'default') return accessOf('read');
          const binding = await db.repository('knowledgeSpaceBindings').findOne({
            filter: { entityType: String(space?.scope), entityId: String(space?.scopeId), enabled: true, status: 'valid' },
          });
          if (!binding) return accessOf('none');
          const key = `${space?.scope}:${space?.scopeId}`;
          return smallWonderRefs.has(key) ? accessOf('read') : accessOf('none');
        },
      }),
      title: async (space: any) => names.get(`${space.scope}:${space.scopeId}`) ?? `${space.scope}: ${space.scopeId}`,
      names: async (refs: readonly any[]) => new Map(refs.map((ref) => [`${ref.kind}:${ref.id}`, names.get(`${ref.kind}:${ref.id}`) ?? `${ref.kind}: ${ref.id}`])),
    });
  }

  async boot() {
    const db = this.app.container.resolve(databaseManagerToken).connection();
    const authorization: any = this.app.container.resolve(authorizationToken);
    // NocoBase V3 database authorization is opt-in per collection. Repository
    // routes and stored Permission Set grants alone do not make a collection
    // an authorization resource.
    for (const [name, title] of [
      ['organizations', 'Organizations'],
      ['brands', 'Brands'],
      ['campuses', 'Campuses'],
      ['campus_schedules', 'Campus Schedules'],
    ] as const) {
      authorization.database.collections.add({ name, title });
    }
    const knowledge = this.app.container.resolve(knowledgeToken);
    knowledge.registerSubjectProvider({
      type: 'user',
      title: 'Users',
      icon: 'user',
      search: async (q: string, { limit }: { limit: number }) => {
        const rows = await db.repository('user').findMany({ fields: ['id', 'username', 'email'], limit: Math.max(limit, 50) });
        const needle = q.trim().toLowerCase();
        return rows
          .filter((row: any) => !needle || [row.username, row.email].some((value) => String(value ?? '').toLowerCase().includes(needle)))
          .slice(0, limit)
          .map((row: any) => ({ type: 'user', id: String(row.id), label: String(row.username ?? row.email ?? row.id), hint: row.email ?? null }));
      },
      describe: async (ids: readonly string[]) => {
        const rows = await db.repository('user').findMany({ fields: ['id', 'username', 'email'], filter: { id: { $in: ids } } });
        return rows.map((row: any) => ({ type: 'user', id: String(row.id), label: String(row.username ?? row.email ?? row.id), hint: row.email ?? null }));
      },
      subjectsOf: async (principal: { kind: string; id: string }) => principal.kind === 'user' ? [String(principal.id)] : [],
    });
    knowledge.registerSubjectProvider({
      type: 'role',
      title: 'Permission sets',
      icon: 'role',
      search: async (q: string, { limit }: { limit: number }) => {
        const rows = await db.repository('authorizationPermissionSets').findMany({ fields: ['key', 'title'], limit: Math.max(limit, 50) });
        const needle = q.trim().toLowerCase();
        return rows
          .filter((row: any) => !needle || [row.key, row.title].some((value) => String(value ?? '').toLowerCase().includes(needle)))
          .slice(0, limit)
          .map((row: any) => ({ type: 'role', id: String(row.key), label: String(row.title ?? row.key), hint: String(row.key) }));
      },
      describe: async (ids: readonly string[]) => {
        const rows = await db.repository('authorizationPermissionSets').findMany({ fields: ['key', 'title'], filter: { key: { $in: ids } } });
        return rows.map((row: any) => ({ type: 'role', id: String(row.key), label: String(row.title ?? row.key), hint: String(row.key) }));
      },
      subjectsOf: async (principal: { kind: string; id: string }) => {
        if (principal.kind === 'role') return [String(principal.id)];
        if (principal.kind !== 'user') return [];
        const assignments = await db.repository('authorizationPermissionSetAssignments').findMany({
          filter: { subjectType: 'user', subjectId: String(principal.id) },
          fields: ['permissionSetKey'],
        });
        return assignments.map((row: any) => String(row.permissionSetKey));
      },
    });
    const spaces = db.repository('kbSpaces');
    const bindings = db.repository('knowledgeSpaceBindings');
    const timestamps = { createdAt: new Date(), updatedAt: new Date() };
    const entities = [
      ['organizations', 'organization'],
      ['brands', 'brand'],
      ['campuses', 'campus'],
    ] as const;
    for (const [collection, scope] of entities) {
      const rows = await db.repository(collection).findMany({ fields: ['id', 'name', 'organizationId', 'brandId'] });
      for (const row of rows) {
        const scopeId = String(row.id);
        names.set(`${scope}:${scopeId}`, String(row.name ?? `${scope} ${scopeId}`));
        if (scope === 'brand' && String(row.name ?? '').toLowerCase().includes('small wonder')) {
          smallWonderRefs.add(`${scope}:${scopeId}`);
          if (row.organizationId) smallWonderRefs.add(`organization:${String(row.organizationId)}`);
        }
        const existing = await spaces.findOne({ filter: { scope, scopeId } });
        if (!existing) {
          await spaces.createOne({ values: { id: `${scope}-${scopeId}`, scope, scopeId, settings: {}, ...timestamps } });
        }
        const binding = await bindings.findOne({ filter: { entityType: scope, entityId: scopeId } });
        if (!binding) {
          await bindings.createOne({ values: { spaceId: `${scope}-${scopeId}`, entityType: scope, entityId: scopeId, enabled: true, status: 'valid', displayName: String(row.name ?? '') } });
        }
        if (scope === 'brand' && row.organizationId) parents.set(`${scope}:${scopeId}`, [{ scope: 'organization', scopeId: String(row.organizationId) }]);
        if (scope === 'campus' && row.brandId) {
          const brand = await db.repository('brands').findOne({ filter: { id: row.brandId }, fields: ['organizationId'] });
          parents.set(`${scope}:${scopeId}`, [
            { scope: 'brand', scopeId: String(row.brandId) },
            ...(brand?.organizationId ? [{ scope: 'organization', scopeId: String(brand.organizationId) }] : []),
          ]);
          if (smallWonderRefs.has(`brand:${String(row.brandId)}`)) smallWonderRefs.add(`${scope}:${scopeId}`);
        }
      }
    }
    const defaults = await spaces.findOne({ filter: { scope: 'default', scopeId: '' } });
    if (!defaults) await spaces.createOne({ values: { id: 'default', scope: 'default', scopeId: '', settings: {}, ...timestamps } });
  }
}

import { ServiceProvider } from '@nocobase/service-provider';
import { knowledgeAccessToken, knowledgeToken } from '@nocobase/app-plugin-knowledge/server/tokens';
import { accessOf } from '@nocobase/app-plugin-knowledge/shared/knowledge';
import { databaseManagerToken } from '@nocobase/db';
import { authorizationToken } from '@nocobase/app-plugin-authorization/server';

const allowedScopes = new Set(['default', 'organization', 'brand', 'campus']);
const names = new Map<string, string>();
const parents = new Map<string, readonly { scope: string; scopeId: string }[]>();

function registeredToken(container: any, token: any) {
  const bindings = container?.bindings;
  if (!(bindings instanceof Map)) return token;
  return [...bindings.keys()].find((key: any) => key?.name === token.name) ?? token;
}

export class KnowledgeAccessProvider extends ServiceProvider<any> {
  readonly name = '@business-assistant/organization-knowledge-access';

  register() {
    const db = this.app.container.resolve(databaseManagerToken).connection();
    const authorization: any = this.app.container.resolve(authorizationToken);
    for (const [name, title] of [
      ['organizations', 'Organizations'],
      ['brands', 'Brands'],
      ['campuses', 'Campuses'],
      ['campus_schedules', 'Campus Schedules'],
    ] as const) {
      // Required internally by repository policy resolution. These physical
      // names are not exposed as UI permission resources by this plugin.
      authorization.database.collections.add({ name, title });
    }
    this.app.container.instance(registeredToken(this.app.container, knowledgeAccessToken), {
      space: (space: any) => (allowedScopes.has(space.scope) && (space.scope === 'default' || space.scopeId) ? space : null),
      inherits: (space: any) => parents.get(`${space.scope}:${space.scopeId}`) ?? [],
      forReader: (reader: any) => ({
        access: async (space: any) => {
          const userId = String(reader?.userId ?? '');
          if (!userId) return accessOf('none');
          const principal = { type: 'user', id: userId };
          const effectiveSets = await authorization.permissionSets.getEffective({ principal });
          if (effectiveSets.some((set: any) => String(set.key) === 'root')) return accessOf('manage');
          if (space?.scope === 'default') return accessOf('none');
          const binding = await db.repository('knowledgeSpaceBindings').findOne({
            filter: { entityType: String(space?.scope), entityId: String(space?.scopeId), enabled: true, status: 'valid' },
          });
          if (!binding) return accessOf('none');
          const canReadKnowledge = effectiveSets.some((set: any) => (set.grants ?? []).some((grant: any) => grant.resource?.type === 'kb' && grant.resource?.id === 'kb.knowledge' && (grant.actions ?? []).some((a: any) => a.action === 'read.related')));
          if (!canReadKnowledge) return accessOf('none');
          const candidates = [
            { scope: String(space.scope), scopeId: String(space.scopeId) },
            ...(parents.get(`${space.scope}:${space.scopeId}`) ?? []),
          ];
          for (const candidate of candidates) {
            const candidateBinding = candidate.scope === space.scope && candidate.scopeId === String(space.scopeId)
              ? binding
              : await db.repository('knowledgeSpaceBindings').findOne({ filter: { entityType: candidate.scope, entityId: candidate.scopeId, enabled: true, status: 'valid' } });
            if (!candidateBinding) continue;
            const sets = Array.isArray(candidateBinding.grantedPermissionSets) ? candidateBinding.grantedPermissionSets.map(String) : [];
            const users = Array.isArray(candidateBinding.grantedUserIds) ? candidateBinding.grantedUserIds.map(String) : [];
            if (users.includes(userId) || effectiveSets.some((set: any) => sets.includes(String(set.key)))) return accessOf('read');
          }
          return accessOf('none');
        },
      }),
      title: async (space: any) => names.get(`${space.scope}:${space.scopeId}`) ?? `${space.scope}: ${space.scopeId}`,
      names: async (refs: readonly any[]) => new Map(refs.map((ref) => [`${ref.kind}:${ref.id}`, names.get(`${ref.kind}:${ref.id}`) ?? `${ref.kind}: ${ref.id}`])),
    });
  }

  async boot() {
    const db = this.app.container.resolve(databaseManagerToken).connection();
    const permissionSets = db.repository('authorizationPermissionSets');
    const aiService = await permissionSets.findOne({ filter: { key: 'ai_service' } });
    const storedGrants = typeof (aiService as any)?.grants === 'string'
      ? JSON.parse((aiService as any).grants)
      : (aiService as any)?.grants;
    if (aiService && Array.isArray(storedGrants)) {
      const grants = storedGrants.filter((grant: any) => !String(grant?.resource?.id ?? '').startsWith('organization.'));
      if (grants.length !== storedGrants.length) {
        await permissionSets.updateOne({ filter: { id: (aiService as any).id }, values: { grants } });
      }
    }
    const knowledge = this.app.container.resolve(registeredToken(this.app.container, knowledgeToken));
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
        }
      }
    }
    const defaults = await spaces.findOne({ filter: { scope: 'default', scopeId: '' } });
    if (!defaults) await spaces.createOne({ values: { id: 'default', scope: 'default', scopeId: '', settings: {}, ...timestamps } });
  }
}

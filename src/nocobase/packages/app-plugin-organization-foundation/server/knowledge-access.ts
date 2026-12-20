import { ServiceProvider } from '@nocobase/service-provider';
import { knowledgeAccessToken } from '@nocobase/app-plugin-knowledge/server/tokens';
import { accessOf } from '@nocobase/app-plugin-knowledge/shared/knowledge';
import { databaseManagerToken } from '@nocobase/db';

const allowedScopes = new Set(['default', 'organization', 'brand', 'campus']);
const names = new Map<string, string>();
const parents = new Map<string, readonly { scope: string; scopeId: string }[]>();

export class KnowledgeAccessProvider extends ServiceProvider<any> {
  readonly name = '@business-assistant/organization-knowledge-access';

  register() {
    this.app.container.instance(knowledgeAccessToken, {
      space: (space: any) => (allowedScopes.has(space.scope) && (space.scope === 'default' || space.scopeId) ? space : null),
      inherits: (space: any) => parents.get(`${space.scope}:${space.scopeId}`) ?? [],
      forReader: () => ({ access: async () => accessOf('manage') }),
      title: async (space: any) => names.get(`${space.scope}:${space.scopeId}`) ?? `${space.scope}: ${space.scopeId}`,
      names: async (refs: readonly any[]) => new Map(refs.map((ref) => [`${ref.kind}:${ref.id}`, names.get(`${ref.kind}:${ref.id}`) ?? `${ref.kind}: ${ref.id}`])),
    });
  }

  async boot() {
    const db = this.app.container.resolve(databaseManagerToken).connection();
    const spaces = db.repository('kbSpaces');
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

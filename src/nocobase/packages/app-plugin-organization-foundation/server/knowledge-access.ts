import { ServiceProvider } from '@nocobase/service-provider';
import { knowledgeAccessToken } from '@nocobase/app-plugin-knowledge/server/tokens';
import { accessOf } from '@nocobase/app-plugin-knowledge/shared/knowledge';

const allowedScopes = new Set(['default', 'organization', 'brand', 'campus']);

export class KnowledgeAccessProvider extends ServiceProvider<any> {
  readonly name = '@business-assistant/organization-knowledge-access';

  register() {
    this.app.container.instance(knowledgeAccessToken, {
      space: (space: any) => (allowedScopes.has(space.scope) && (space.scope === 'default' || space.scopeId) ? space : null),
      inherits: () => [],
      forReader: () => ({ access: async () => accessOf('manage') }),
      title: async (space: any) => `${space.scope}: ${space.scopeId}`,
      names: async () => new Map(),
    });
  }
}

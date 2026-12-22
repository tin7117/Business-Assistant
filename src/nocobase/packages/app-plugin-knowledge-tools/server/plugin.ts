import path from 'node:path';
import { defineTools } from '@nocobase/ai-employee';
import { AIResourceRegistrar, aiManagerToken } from '@nocobase/app-plugin-ai-employee/server';
import { knowledgeToken } from '@nocobase/app-plugin-knowledge/server/tokens';
import { defineServerPlugin, type AppServerPlugin } from '@nocobase/app-server/plugins';
import { ServiceProvider } from '@nocobase/service-provider';
import { z } from 'zod';
import { databaseManagerToken } from '@nocobase/db';

const searchTool = defineTools({
  scope: 'SPECIFIED', execution: 'backend', defaultPermission: 'ALLOW',
  introduction: { title: 'Search native knowledge', about: 'Search authorized, verified Native Knowledge documents only.' },
  definition: { name: 'search_native_knowledge', description: 'Search only authorized and verified Native Knowledge FAQ, article, policy, and procedure documents. Archived or unverified documents are excluded. Do not use this tool to count or list organizations, brands, campuses, schedules, or other structured business data.', schema: z.object({ query: z.string() }) },
  dependencies: { knowledge: knowledgeToken, database: databaseManagerToken },
  invoke: async (ctx, { query }) => {
    const reader = { userId: String(ctx.actor.id), actor: { kind: 'ai-employee', id: String(ctx.actor.id), runId: ctx.state.sessionId } };
    const database = ctx.deps.database.connection();
    const spaces = await database.repository('kbSpaces').findMany();
    const entityCollections: Record<string, string> = { organization: 'organizations', brand: 'brands', campus: 'campuses' };
    const eligibleSpaces = [] as any[];
    for (const space of spaces as any[]) {
      if (space.scope === 'default') continue;
      const collection = entityCollections[String(space.scope)];
      if (!collection || !space.scopeId) continue;
      const rawScopeId = String(space.scopeId);
      const entityId = /^\d+$/.test(rawScopeId) ? Number(rawScopeId) : rawScopeId;
      const entity = await (database.repository(collection) as any).findOne({ filter: { id: entityId }, fields: ['id', 'status'] });
      if (!entity || String(entity.status ?? '').toLowerCase() !== 'active') continue;
      eligibleSpaces.push(space);
    }
    const results = await Promise.all(eligibleSpaces.map(async (space: any) => {
      try {
        return await ctx.deps.knowledge.docs.search(reader, { scope: space.scope, scopeId: String(space.scopeId ?? '') }, query, { limit: 5 });
      } catch {
        return [];
      }
    }));
    const hits = results.flat().slice(0, 5) as any[];
    const hitIds = hits.map((hit) => String(hit.docId ?? hit.id ?? '')).filter(Boolean);
    const candidateDocs = await Promise.all(hitIds.map((id) => (database.repository('kbDocs') as any).findOne({ filter: { id }, fields: ['id', 'verifiedAt', 'archivedAt'] })));
    const verifiedIds = new Set((candidateDocs as any[])
      .filter((doc) => doc && Boolean(doc.verifiedAt) && !doc.archivedAt)
      .map((doc) => String(doc.id)));
    const documents = await Promise.all(hits.filter((hit) => verifiedIds.has(String(hit.docId ?? hit.id ?? ''))).map(async (hit) => {
      const docId = String(hit.docId ?? hit.id);
      try {
        const document = await ctx.deps.knowledge.docs.get(reader, docId);
        return { ...hit, docId: String(document.id), title: document.title, version: document.version, content: document.content, scope: document.scope, scopeId: document.scopeId };
      } catch {
        return null;
      }
    }));
    return { status: 'success', content: documents.filter(Boolean) };
  },
});

class KnowledgeResources extends AIResourceRegistrar {
  protected async registerTools(manager: any) { await manager.registerTools(searchTool); }
  protected async registerAIEmployees(_manager: any) { /* AI Employees are configured natively and resolved dynamically. */ }
}
class KnowledgeToolsProvider extends ServiceProvider {
  readonly name = '@business-assistant/app-plugin-knowledge-tools';
  async boot() {
    const app: any = this.app;
    await new KnowledgeResources({ source: 'application' }).registerAIResources(app.container.resolve(aiManagerToken));
  }
}
const plugin: AppServerPlugin = defineServerPlugin({ baseDir: path.resolve(import.meta.dirname, '..'), packageName: '@business-assistant/app-plugin-knowledge-tools', serviceProviders: [KnowledgeToolsProvider] });
export default plugin;

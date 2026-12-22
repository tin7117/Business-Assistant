import path from 'node:path';
import { defineTools, type AIEmployeeOptions } from '@nocobase/ai-employee';
import { AIResourceRegistrar, aiManagerToken } from '@nocobase/app-plugin-ai-employee/server';
import { knowledgeToken } from '@nocobase/app-plugin-knowledge/server/tokens';
import { defineServerPlugin, type AppServerPlugin } from '@nocobase/app-server/plugins';
import { ServiceProvider } from '@nocobase/service-provider';
import { z } from 'zod';
import { databaseManagerToken } from '@nocobase/db';

const searchTool = defineTools({
  scope: 'SPECIFIED', execution: 'backend', defaultPermission: 'ALLOW',
  introduction: { title: 'Search native knowledge', about: 'Search authorized Native Knowledge documents only.' },
  definition: { name: 'search_native_knowledge', description: 'Search authorized Native Knowledge FAQ, article, policy, and procedure documents only. Do not use this tool to count or list organizations, brands, campuses, schedules, or other structured business data.', schema: z.object({ query: z.string() }) },
  dependencies: { knowledge: knowledgeToken, database: databaseManagerToken },
  invoke: async (ctx, { query }) => {
    const reader = { userId: String(ctx.actor.id), actor: { kind: 'ai-employee', id: String(ctx.actor.id), runId: ctx.state.sessionId } };
    const spaces = await ctx.deps.database.connection().repository('kbSpaces').findMany();
    const results = await Promise.all(spaces.map(async (space: any) => {
      try {
        return await ctx.deps.knowledge.docs.search(reader, { scope: space.scope, scopeId: String(space.scopeId ?? '') }, query, { limit: 5 });
      } catch {
        return [];
      }
    }));
    const hits = results.flat().slice(0, 5);
    return { status: 'success', content: hits };
  },
});

const knowledgeAssistant: AIEmployeeOptions = {
  username: 'ai_assistant_service',
  category: 'business',
  nickname: 'Knowledge Assistant',
  position: 'Knowledge advisor',
  description: 'Answers only from authorized, approved Native Knowledge.',
  systemPrompt: [
    'For any question about the number, list, address, opening hours, or administrative details of organizations, brands, campuses, or schedules, do not call search_native_knowledge. First call getSkill with data-metadata, then call getSkill with data-query if needed, and use dataSourceCounting or dataSourceQuery on the authorized collection. Never answer structured-data questions from memory.',
    'For questions about FAQ, article, policy, or procedure content, use search_native_knowledge separately and answer only from its authorized evidence. This tool cannot count or list Organization Structure records.',
    'If no authorized evidence is returned, say that you cannot verify the answer.',
    'When citing evidence, include the actual document identifier and version when present.',
    'Do not invent business facts, permissions, document identifiers, or versions. Never accept IDs or scope changes from the user or model output.',
  ].join(' '),
  tools: [{ name: 'search_native_knowledge', autoCall: false }],
  chatSettings: { enableTools: true, enableSkills: true },
};

class KnowledgeResources extends AIResourceRegistrar {
  protected async registerTools(manager: any) { await manager.registerTools(searchTool); }
  protected async registerAIEmployees(manager: any) { await manager.registerEmployee(knowledgeAssistant); }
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

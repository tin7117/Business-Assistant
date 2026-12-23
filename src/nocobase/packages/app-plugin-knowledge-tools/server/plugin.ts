import path from 'node:path';
import { defineTools } from '@nocobase/ai-employee';
import {
  AIResourceRegistrar,
  aiManagerToken,
} from '@nocobase/app-plugin-ai-employee/server';
import { knowledgeToken } from '@nocobase/app-plugin-knowledge/server/tokens';
import {
  defineServerPlugin,
  type AppServerPlugin,
} from '@nocobase/app-server/plugins';
import { ServiceProvider } from '@nocobase/service-provider';
import { z } from 'zod';
import { databaseManagerToken } from '@nocobase/db';

export async function searchNativeKnowledge(
  ctx: any,
  { query }: { query: string },
) {
  const reader = {
    userId: String(ctx.actor.id),
    actor: {
      kind: 'ai-employee',
      id: String(ctx.actor.id),
      runId: ctx.state.sessionId,
    },
  };
  const database = ctx.deps.database.connection();
  const trustedCampusId = ctx.state?.trustedContext?.campusId;
  if (
    trustedCampusId === undefined ||
    trustedCampusId === null ||
    String(trustedCampusId).trim() === ''
  )
    return {
      status: 'CAMPUS_SELECTION_REQUIRED',
      content: [],
      reason: 'No trusted Campus context was supplied by the server.',
    };
  const campusId = /^\d+$/.test(String(trustedCampusId))
    ? Number(trustedCampusId)
    : String(trustedCampusId);
  const campus = await database
    .repository('campuses')
    .findOne({ filter: { id: campusId }, fields: ['id', 'brandId', 'status'] });
  if (
    !campus ||
    String(campus.status ?? '').toLowerCase() !== 'active' ||
    !campus.brandId
  )
    return {
      status: 'CAMPUS_SELECTION_REQUIRED',
      content: [],
      reason: 'Trusted Campus is missing or inactive.',
    };
  const brand = await database.repository('brands').findOne({
    filter: { id: campus.brandId },
    fields: ['id', 'organizationId', 'status'],
  });
  if (
    !brand ||
    String(brand.status ?? '').toLowerCase() !== 'active' ||
    !brand.organizationId
  )
    return {
      status: 'CAMPUS_SELECTION_REQUIRED',
      content: [],
      reason: 'Trusted Campus parent Brand is missing or inactive.',
    };
  const organization = await database.repository('organizations').findOne({
    filter: { id: brand.organizationId },
    fields: ['id', 'status'],
  });
  if (
    !organization ||
    String(organization.status ?? '').toLowerCase() !== 'active'
  )
    return {
      status: 'CAMPUS_SELECTION_REQUIRED',
      content: [],
      reason: 'Trusted Campus parent Organization is missing or inactive.',
    };
  const spaces = await database.repository('kbSpaces').findMany();
  const permittedTargets = new Set([
    `campus:${campus.id}`,
    `brand:${brand.id}`,
    `organization:${organization.id}`,
  ]);
  const eligibleSpaces = (spaces as any[]).filter((space) =>
    permittedTargets.has(`${space.scope}:${space.scopeId}`),
  );
  const results = await Promise.all(
    eligibleSpaces.map(async (space: any) => {
      try {
        return await ctx.deps.knowledge.docs.search(
          reader,
          { scope: space.scope, scopeId: String(space.scopeId ?? '') },
          query,
          { limit: 5 },
        );
      } catch {
        return [];
      }
    }),
  );
  const hits = results.flat().slice(0, 5) as any[];
  const hitIds = hits
    .map((hit) => String(hit.docId ?? hit.id ?? ''))
    .filter(Boolean);
  const candidateDocs = await Promise.all(
    hitIds.map((id) =>
      database.repository('kbDocs').findOne({
        filter: { id },
        fields: ['id', 'verifiedAt', 'archivedAt'],
      }),
    ),
  );
  const verifiedIds = new Set(
    (candidateDocs as any[])
      .filter((doc) => doc && Boolean(doc.verifiedAt) && !doc.archivedAt)
      .map((doc) => String(doc.id)),
  );
  const documents = await Promise.all(
    hits
      .filter((hit) => verifiedIds.has(String(hit.docId ?? hit.id ?? '')))
      .map(async (hit) => {
        const docId = String(hit.docId ?? hit.id);
        try {
          const document = await ctx.deps.knowledge.docs.get(reader, docId);
          return {
            ...hit,
            docId: String(document.id),
            title: document.title,
            version: document.version,
            content: document.content,
            scope: document.scope,
            scopeId: document.scopeId,
          };
        } catch {
          return null;
        }
      }),
  );
  return { status: 'success', content: documents.filter(Boolean) };
}

const searchTool = defineTools({
  scope: 'SPECIFIED',
  execution: 'backend',
  defaultPermission: 'ALLOW',
  introduction: {
    title: 'Search native knowledge',
    about: 'Search authorized, verified Native Knowledge documents only.',
  },
  definition: {
    name: 'search_native_knowledge',
    description:
      'Search only authorized and verified Native Knowledge documents. Campus Knowledge requires trusted server-side Campus context; never infer Campus from user text.',
    schema: z.object({ query: z.string() }),
  },
  dependencies: { knowledge: knowledgeToken, database: databaseManagerToken },
  invoke: searchNativeKnowledge,
});

class KnowledgeResources extends AIResourceRegistrar {
  protected async registerTools(manager: any) {
    await manager.registerTools(searchTool);
  }
  protected async registerAIEmployees(_manager: any) {
    /* Native Employee configuration remains authoritative. */
  }
}
class KnowledgeToolsProvider extends ServiceProvider {
  readonly name = '@business-assistant/app-plugin-knowledge-tools';
  async boot() {
    const app: any = this.app;
    await new KnowledgeResources({ source: 'application' }).registerAIResources(
      app.container.resolve(aiManagerToken),
    );
  }
}
const plugin: AppServerPlugin = defineServerPlugin({
  baseDir: path.resolve(import.meta.dirname, '..'),
  packageName: '@business-assistant/app-plugin-knowledge-tools',
  serviceProviders: [KnowledgeToolsProvider],
});
export default plugin;

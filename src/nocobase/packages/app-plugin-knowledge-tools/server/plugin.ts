import path from 'node:path';
import { defineTools } from '@nocobase/ai-employee';
import {
  AIResourceRegistrar,
} from '@nocobase/app-plugin-ai-employee/server';
import { knowledgeToken } from '@nocobase/app-plugin-knowledge/server/tokens';
import {
  defineServerPlugin,
  type AppServerPlugin,
} from '@nocobase/app-server/plugins';
import { ServiceProvider } from '@nocobase/service-provider';
import { z } from 'zod';
import { databaseManagerToken } from '@nocobase/db';

function registeredToken(container: any, token: any) {
  const bindings = container?.bindings;
  if (!(bindings instanceof Map)) return token;
  return [...bindings.keys()].find((key: any) => key?.name === token.name) ?? token;
}

function scalarId(value: any): string | number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) return value.trim();
  return null;
}

/** At most this many fallback candidates are handed to the agent's own model
 * to judge, when the native lexical search (every query word must literally
 * appear) finds nothing: enough for a campus FAQ space, bounded to keep the
 * tool result small. */
const FALLBACK_CANDIDATES_MAX = 15;

function queryTerms(query: string): string[] {
  return [
    ...new Set(
      String(query ?? '')
        .toLowerCase()
        .split(/\s+/u)
        .map((term) => term.trim())
        .filter(Boolean),
    ),
  ].slice(0, 8);
}

function termOverlap(text: string, terms: string[]): number {
  const lower = String(text ?? '').toLowerCase();
  return terms.reduce((count, term) => count + (lower.includes(term) ? 1 : 0), 0);
}

/** NocoBase 3's filter shorthand (`{ field: value }`) accepts only a scalar
 * per field; it has no Mongo-style `{ $in: [...] }` form. Membership against
 * several ids must be expressed as the builder callback's `or` of `eq`s. */
async function resolveInScopeCampuses(
  db: any,
  integration: any,
  applyAllowedCampusScope = true,
): Promise<{ brandFound: boolean; campuses: any[] }> {
  const brandFilter = (filter: any) => {
    const conditions = [
      filter.number('organizationId').eq(Number(integration.organizationId)),
      filter.string('status').eq('active'),
    ];
    if (integration.brandId) conditions.push(filter.number('id').eq(Number(integration.brandId)));
    return filter.and(conditions);
  };
  const brands: any[] = await db.repository('brands').findMany({ filter: brandFilter, fields: ['id'], limit: 200 });
  const brandIds = brands.map((brand: any) => Number(brand.id)).filter(Number.isFinite);
  if (!brandIds.length) return { brandFound: false, campuses: [] };
  const allowed = Array.isArray(integration.allowedCampusIds)
    ? integration.allowedCampusIds.map(Number).filter(Number.isFinite)
    : [];
  const campusFilter = (filter: any) => {
    const conditions = [
      filter.or(brandIds.map((id: number) => filter.number('brandId').eq(id))),
      filter.string('status').eq('active'),
    ];
    if (applyAllowedCampusScope && allowed.length) {
      conditions.push(filter.or(allowed.map((id: number) => filter.number('id').eq(id))));
    }
    return filter.and(conditions);
  };
  const campuses: any[] = await db.repository('campuses').findMany({ filter: campusFilter, fields: ['id', 'name', 'code'], limit: 200 });
  return { brandFound: true, campuses };
}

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
  const ref = ctx.state?.chatwootContext;
  const context = ref?.integrationId && ref?.chatwootConversationId
    ? await database.repository('chatwootConversationContexts').findOne({ filter: { integrationId: Number(ref.integrationId), chatwootConversationId: Number(ref.chatwootConversationId) } })
    : null;
  const trustedCampusId = context?.activeCampusId;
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
  const campusId = scalarId(trustedCampusId);
  if (campusId === null) return { status: 'CAMPUS_SELECTION_REQUIRED', content: [], reason: 'Invalid trusted Campus identifier.' };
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
    filter: { id: scalarId(campus.brandId) },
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
    filter: { id: scalarId(brand.organizationId) },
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
  const found = documents.filter(Boolean);
  if (found.length > 0) return { status: 'success', content: found };

  // The native lexical provider requires every query word to literally appear
  // in a doc's title or text (no partial/semantic match), so a naturally
  // phrased question can miss a document that does answer it. Rather than
  // report nothing found, list the active Campus's own verified documents
  // (titles ranked by crude term overlap, most recent first) and return their
  // full content as candidates: the agent's own model, which already reads
  // this tool's result, judges their relevance to the question itself.
  const terms = queryTerms(query);
  const trees = await Promise.all(
    eligibleSpaces.map((space: any) =>
      ctx.deps.knowledge.docs
        .tree(reader, { scope: space.scope, scopeId: String(space.scopeId ?? '') })
        .catch(() => null),
    ),
  );
  const candidates = (trees.flatMap((tree: any) => tree?.spaces.flatMap((s: any) => s.docs) ?? []) as any[])
    .filter((doc) => doc.kind === 'article' && doc.verifiedAt && !doc.archivedAt)
    .sort(
      (a, b) =>
        termOverlap(`${b.title} ${b.summary}`, terms) - termOverlap(`${a.title} ${a.summary}`, terms) ||
        String(b.updatedAt).localeCompare(String(a.updatedAt)),
    )
    .slice(0, FALLBACK_CANDIDATES_MAX);
  const fallbackDocs = await Promise.all(
    candidates.map(async (summary) => {
      try {
        const document = await ctx.deps.knowledge.docs.get(reader, summary.id);
        return {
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
  const fallbackFound = fallbackDocs.filter(Boolean);
  if (fallbackFound.length === 0) return { status: 'success', content: [] };
  return {
    status: 'success',
    content: fallbackFound,
    note: "No exact keyword match. These are the active Campus's verified documents; judge their relevance to the question yourself before answering.",
  };
}

export async function selectActiveCampus(ctx: any, { intentType, queryText }: { intentType: 'select' | 'inquire_area'; queryText: string }) {
  const ref = ctx.state?.chatwootContext;
  const db = ctx.deps.database.connection();
  if (!ref?.integrationId || !ref?.chatwootConversationId) return { status: 'CONTEXT_UNAVAILABLE', candidates: [] };
  const integration: any = await db.repository('chatwootIntegrations').findOne({ filter: { id: Number(ref.integrationId), enabled: true } });
  if (!integration?.organizationId) return { status: 'CAMPUS_SCOPE_UNCONFIGURED', candidates: [] };
  // `campuses` is scoped to a Brand in the V3 model; it does not expose an
  // `organizationId` field. Resolve the organization through the selected
  // Brand instead of sending an invalid repository filter to campuses.
  const { brandFound, campuses } = await resolveInScopeCampuses(db, integration);
  if (!brandFound) return { status: 'CAMPUS_SCOPE_UNCONFIGURED', candidates: [] };
  const q = String(queryText ?? '').trim().toLowerCase();
  const candidates = campuses.filter((c) => !q || [c.name, c.code].some((v) => String(v ?? '').toLowerCase().includes(q)));
  if (intentType !== 'select') return { status: 'SUGGESTIONS', candidates: candidates.map((c) => ({ id: c.id, name: c.name, code: c.code })) };
  if (candidates.length !== 1) return { status: candidates.length ? 'AMBIGUOUS' : 'NOT_FOUND', candidates: candidates.map((c) => ({ id: c.id, name: c.name, code: c.code })) };
  const conversationContext = await db.repository('chatwootConversationContexts').findOne({
    filter: { integrationId: Number(ref.integrationId), chatwootConversationId: Number(ref.chatwootConversationId) },
    fields: ['id'],
  });
  const contextId = scalarId(conversationContext?.id);
  if (contextId === null) return { status: 'CONTEXT_UNAVAILABLE', candidates: [] };
  const selectedCampusId = scalarId(candidates[0].id);
  if (selectedCampusId === null) return { status: 'NOT_FOUND', candidates: [] };
  await db.repository('chatwootConversationContexts').updateOne({ filter: { id: contextId }, values: { activeCampusId: selectedCampusId } });
  return { status: 'SELECTED', campus: { id: candidates[0].id, name: candidates[0].name, code: candidates[0].code } };
}

/** Resolve an explicit, unique Campus mention before an agent turn. This is
 * deliberately narrower than directory search: counts, lists, comparisons
 * and area suggestions must never mutate conversation context. */
export async function autoSelectExplicitCampus(ctx: any, message: string) {
  const text = String(message ?? '').trim().toLowerCase();
  if (!text || /\b(bao nhiêu|mấy|danh sách|liệt kê|so sánh|khu vực|ở đâu)\b/i.test(text)) return { status: 'NO_MUTATION' };
  const ref = ctx.state?.chatwootContext;
  const db = ctx.deps.database.connection();
  if (!ref?.integrationId || !ref?.chatwootConversationId) return { status: 'CONTEXT_UNAVAILABLE' };
  const integration: any = await db.repository('chatwootIntegrations').findOne({ filter: { id: Number(ref.integrationId), enabled: true } });
  if (!integration?.organizationId) return { status: 'CAMPUS_SCOPE_UNCONFIGURED' };
  const scoped = await resolveInScopeCampuses(db, integration, true);
  const allActive = await resolveInScopeCampuses(db, integration, false);
  if (!scoped.brandFound || !allActive.brandFound) return { status: 'NO_MATCH' };
  const allMatches = allActive.campuses.filter((campus) => [campus.name, campus.code].some((value) => {
    const candidate = String(value ?? '').trim().toLowerCase();
    return candidate.length > 0 && (text.includes(candidate) || new RegExp(`(^|[^a-z0-9])${candidate.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`, 'i').test(text));
  }));
  if (allMatches.length !== 1) return { status: allMatches.length > 1 ? 'AMBIGUOUS' : 'NO_MATCH' };
  const selected = allMatches[0];
  const selectedId = scalarId(selected.id);
  const isAllowed = scoped.campuses.some((campus) => scalarId(campus.id) === selectedId);
  if (!isAllowed) {
    const context = await db.repository('chatwootConversationContexts').findOne({
      filter: { integrationId: Number(ref.integrationId), chatwootConversationId: Number(ref.chatwootConversationId) },
      fields: ['id'],
    });
    const contextId = scalarId(context?.id);
    if (contextId !== null) {
      await db.repository('chatwootConversationContexts').updateOne({
        filter: { id: contextId },
        values: { activeCampusId: null },
      });
    }
    return { status: 'OUT_OF_SCOPE', campus: { id: selected.id, name: selected.name, code: selected.code }, activeCampusId: null };
  }
  return selectActiveCampus(ctx, { intentType: 'select', queryText: String(selected.name) });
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
const selectTool = defineTools({
  scope: 'SPECIFIED', execution: 'backend', defaultPermission: 'ALLOW',
  introduction: { title: 'Select active campus', about: 'Select an active campus from the server-authorized integration scope.' },
  definition: { name: 'select_active_campus', description: 'Use for campus selection or suggestions. Never accept or request an ID; resolve by the customer text within the server-authorized scope.', schema: z.object({ intentType: z.enum(['select', 'inquire_area']), queryText: z.string() }) },
  dependencies: { database: databaseManagerToken }, invoke: selectActiveCampus,
});

class KnowledgeResources extends AIResourceRegistrar {
  protected async registerTools(manager: any) {
    await manager.registerTools(searchTool);
    await manager.registerTools(selectTool);
  }
  protected async registerAIEmployees(_manager: any) {
    /* Native Employee configuration remains authoritative. */
  }
}
class KnowledgeToolsProvider extends ServiceProvider {
  readonly name = '@business-assistant/app-plugin-knowledge-tools';
  async boot() {
    const app: any = this.app;
    // The source-mounted dev app and the bundled server can resolve the same
    // native package through different pnpm peer paths. Alias the local token
    // to the already-registered native token by its public name.
    const nativeToken = registeredToken(app.container, knowledgeToken);
    if (nativeToken !== knowledgeToken && !app.container.has(knowledgeToken)) {
      app.container.instance(knowledgeToken, app.container.resolve(nativeToken));
    }
    // Resolve the token from the application workspace instance. In the
    // source-mounted dev runtime pnpm can expose a second peer copy; importing
    // the token through the package's resolved app path avoids token identity
    // mismatches while production remains unchanged.
    // A non-literal specifier keeps this out of Vite's static import analysis
    // (used by the vitest runner), which otherwise fails the build trying to
    // resolve this dev-runtime-only absolute path ahead of time.
    const workspaceAiEmployeePath = '/workspace/node_modules/@nocobase/app-plugin-ai-employee/dist/server/index.js';
    const aiEmployee = await import(workspaceAiEmployeePath)
      .catch(() => import('@nocobase/app-plugin-ai-employee/server'));
    await new KnowledgeResources({ source: 'application' }).registerAIResources(
      app.container.resolve(aiEmployee.aiManagerToken),
    );
  }
}
const plugin: AppServerPlugin = defineServerPlugin({
  baseDir: path.resolve(import.meta.dirname, '..'),
  packageName: '@business-assistant/app-plugin-knowledge-tools',
  serviceProviders: [KnowledgeToolsProvider],
});
export default plugin;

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
import {
  availableTopicsFromDocuments,
  buildSuggestionEvaluationPrompt,
  detectModelSuggestion,
  reviewSuggestionPolicy,
  SUGGESTION_SAFE_REPLY,
  type SuggestionEvaluator,
} from './suggestions.js';

export { buildSuggestionEvaluationPrompt };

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

/** Diacritic- and spacing-tolerant form for matching a Campus name/code
 * against free-form customer text: NFD-decompose (separates a Vietnamese
 * base letter, e.g. "ư", from its combining tone/horn marks), drop every
 * combining mark, fold "đ" to "d", collapse whitespace, lowercase. This
 * absorbs common typos (a missing or wrong tone/horn mark) without any
 * per-word dictionary. */
function normalizeForMatch(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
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
    // The Brand restriction only ever narrows what this integration may
    // recommend. When the caller asks whether a named Campus exists at all
    // in the Organization (`applyAllowedCampusScope=false`), every Brand of
    // the Organization must be searched, or a real Campus belonging to a
    // sibling Brand is indistinguishable from one that does not exist.
    if (applyAllowedCampusScope && integration.brandId) {
      conditions.push(filter.number('id').eq(Number(integration.brandId)));
    }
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

type ActiveScopeResult =
  | { ok: true; campus: any; brand: any; organization: any }
  | { ok: false; reason: string };

/** Resolve the one Campus/Brand/Organization this conversation is trusted to
 * act for, fail-closed at every step. Shared by every tool that answers with
 * campus-scoped facts, so none of them can be asked to resolve a campus named
 * in the request text instead of the server-trusted active one. Returns full
 * rows (not a narrow field list) so a caller like `getActiveScopeProfile` can
 * hand back every attribute without a second, separately-scoped query. */
async function resolveActiveScope(ctx: any): Promise<ActiveScopeResult> {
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
    return { ok: false, reason: 'No trusted Campus context was supplied by the server.' };
  const campusId = scalarId(trustedCampusId);
  if (campusId === null) return { ok: false, reason: 'Invalid trusted Campus identifier.' };
  const campus = await database.repository('campuses').findOne({ filter: { id: campusId } });
  if (
    !campus ||
    String(campus.status ?? '').toLowerCase() !== 'active' ||
    !campus.brandId
  )
    return { ok: false, reason: 'Trusted Campus is missing or inactive.' };
  const brand = await database.repository('brands').findOne({ filter: { id: scalarId(campus.brandId) } });
  if (
    !brand ||
    String(brand.status ?? '').toLowerCase() !== 'active' ||
    !brand.organizationId
  )
    return { ok: false, reason: 'Trusted Campus parent Brand is missing or inactive.' };
  const organization = await database.repository('organizations').findOne({ filter: { id: scalarId(brand.organizationId) } });
  if (
    !organization ||
    String(organization.status ?? '').toLowerCase() !== 'active'
  )
    return { ok: false, reason: 'Trusted Campus parent Organization is missing or inactive.' };
  return { ok: true, campus, brand, organization };
}

export async function getActiveScopeProfile(ctx: any) {
  const scope = await resolveActiveScope(ctx);
  if (!scope.ok) return { status: 'CAMPUS_SELECTION_REQUIRED', profile: null, reason: scope.reason };
  const { campus, brand, organization } = scope;
  return {
    status: 'success',
    profile: {
      campus: {
        id: campus.id, name: campus.name, code: campus.code, status: campus.status,
        address: campus.address, addressLine: campus.addressLine, ward: campus.ward,
        district: campus.district, province: campus.province, city: campus.city,
        phone: campus.phone, email: campus.email, description: campus.description,
        openingHours: campus.openingHours, mapUrl: campus.mapUrl, timezone: campus.timezone,
      },
      brand: {
        id: brand.id, name: brand.name, code: brand.code, status: brand.status,
        description: brand.description, website: brand.website, email: brand.email, phone: brand.phone,
      },
      organization: {
        id: organization.id, name: organization.name, code: organization.code, status: organization.status,
        description: organization.description, website: organization.website,
        email: organization.email, phone: organization.phone, address: organization.address,
      },
    },
  };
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
  const scope = await resolveActiveScope(ctx);
  if (!scope.ok) return { status: 'CAMPUS_SELECTION_REQUIRED', content: [], reason: scope.reason };
  const { campus, brand, organization } = scope;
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

/**
 * Next-topic suggestion review for the outbound reply (v2). Topic
 * availability is derived only from verified, non-archived Knowledge
 * documents in the active Campus/Brand/Organization spaces (title,
 * summary and curated `knowledgeDocumentMetadata.topic`); conversation
 * history comes from persisted `socialEvents`. Model text is NEVER cut:
 * a reply containing a specific-topic suggestion goes through the
 * conditional LLM evaluation loop (`input.evaluate`, wired by the
 * workflow to a native AI Employee) which returns keep, or a FULL
 * coherent revised reply for remove/replace. Any failure is fail-safe:
 * an unevaluated suggestion is never sent and never cut — the server
 * safe reply is sent instead; a reply without a suggestion is untouched.
 */
export async function applySuggestionReview(
  ctx: any,
  input: {
    customerMessage: string;
    reply: string;
    handoffTurn?: boolean;
    evaluate?: SuggestionEvaluator;
  },
): Promise<{ reply: string; suggestedTopicId: string | null; reason: string }> {
  try {
    const database = ctx.deps.database.connection();
    const scope = await resolveActiveScope(ctx);
    if (!scope.ok) {
      // No scope = no verified availability. A suggestion still gets its
      // evaluation loop (ground truth: nothing available); without an
      // evaluator it cannot be sent unevaluated.
      return reviewSuggestionPolicy({
        customerMessage: input.customerMessage,
        reply: input.reply,
        availableTopicIds: new Set(),
        history: { sentReplies: [], customerMessages: [] },
        handoffTurn: input.handoffTurn,
        evaluate: input.evaluate,
      });
    }
    const { campus, brand, organization } = scope;
    const permittedTargets = new Set([
      `campus:${campus.id}`,
      `brand:${brand.id}`,
      `organization:${organization.id}`,
    ]);
    const spaces = (await database.repository('kbSpaces').findMany()) as any[];
    const eligibleSpaceIds = new Set(
      spaces
        .filter((space) => permittedTargets.has(`${space.scope}:${space.scopeId}`))
        .map((space) => String(space.id)),
    );
    const docs = (await database.repository('kbDocs').findMany({
      fields: ['id', 'spaceId', 'kind', 'title', 'summary', 'verifiedAt', 'archivedAt'],
      limit: 1000,
    })) as any[];
    const verifiedDocs = docs.filter(
      (doc) =>
        eligibleSpaceIds.has(String(doc.spaceId)) &&
        doc.kind === 'article' &&
        Boolean(doc.verifiedAt) &&
        !doc.archivedAt,
    );
    let metadataByDocId = new Map<string, string>();
    try {
      const metadata = (await database.repository('knowledgeDocumentMetadata').findMany({
        fields: ['documentId', 'topic'],
        limit: 1000,
      })) as any[];
      metadataByDocId = new Map(metadata.map((row) => [String(row.documentId), String(row.topic ?? '')]));
    } catch {
      // Curated topic metadata is an enrichment only; title/summary
      // availability below remains conservative without it.
      metadataByDocId = new Map();
    }
    const availableTopicIds = availableTopicsFromDocuments(
      verifiedDocs.map((doc) => ({ ...doc, topic: metadataByDocId.get(String(doc.id)) })),
    );

    const ref = ctx.state?.chatwootContext;
    const events = ref?.integrationId && ref?.chatwootConversationId
      ? ((await database.repository('socialEvents').findMany({
          filter: {
            integrationId: Number(ref.integrationId),
            conversationId: Number(ref.chatwootConversationId),
          },
          fields: ['id', 'content', 'aiResponse', 'outboundStatus', 'receivedAt'],
          limit: 100,
        })) as any[])
      : [];
    const ordered = [...events].sort(
      (a, b) =>
        String(a.receivedAt ?? '').localeCompare(String(b.receivedAt ?? '')) ||
        Number(a.id ?? 0) - Number(b.id ?? 0),
    );
    return reviewSuggestionPolicy({
      customerMessage: input.customerMessage,
      reply: input.reply,
      availableTopicIds,
      handoffTurn: input.handoffTurn,
      evaluate: input.evaluate,
      history: {
        sentReplies: ordered
          .filter((event) => event.outboundStatus === 'sent' && event.aiResponse)
          .map((event) => String(event.aiResponse)),
        customerMessages: ordered.map((event) => String(event.content ?? '')),
      },
    });
  } catch {
    // Fail-safe, never cut: only a reply carrying a suggestion is unsafe
    // to send unevaluated; anything else goes out exactly as written.
    return detectModelSuggestion(input.reply)
      ? { reply: SUGGESTION_SAFE_REPLY, suggestedTopicId: null, reason: 'suggestion_check_failed' }
      : { reply: input.reply, suggestedTopicId: null, reason: 'suggestion_check_failed_no_suggestion' };
  }
}

/** Audit trail for `chatwootConversationContexts.activeCampusId` transitions:
 * old/new value, the inbound message that triggered it (`eventId`, the only
 * per-turn identifier available — the AI employee framework builds `ctx.state`
 * once per agent, not per turn, so no message id reaches tool invocations),
 * and which code path decided it. A no-op (old === new) is not logged. */
async function recordCampusContextChange(
  db: any,
  params: {
    contextId: number | string;
    eventId: number | string | null;
    oldCampusId: number | string | null;
    newCampusId: number | string | null;
    source: 'auto_explicit' | 'tool_select';
    matchedText?: string | null;
  },
) {
  if (params.oldCampusId === params.newCampusId) return;
  // Best-effort audit trail: never let a logging failure (e.g. the migration
  // that creates this collection not yet applied on this environment) break
  // the active-Campus transition it is only recording, which customers depend
  // on this turn.
  try {
    await db.repository('campusContextChangeLog').createOne({
      values: {
        contextId: params.contextId,
        eventId: params.eventId,
        oldCampusId: params.oldCampusId,
        newCampusId: params.newCampusId,
        source: params.source,
        matchedText: params.matchedText ?? null,
        createdAt: new Date(),
      },
    });
  } catch {
    // Swallowed deliberately; see comment above.
  }
}

/** Core implementation, callable with an explicit `source`/`matchedTextOverride`
 * by `autoSelectExplicitCampus`. Kept separate from the exported `selectActiveCampus`
 * below so that function's signature stays exactly `(ctx, args)`, matching the
 * `invoke` contract `defineTools` requires for the model-facing tool (a third
 * positional parameter there is the framework's own `runtime`, not ours). */
async function selectActiveCampusCore(
  ctx: any,
  { intentType, queryText }: { intentType: 'select' | 'inquire_area'; queryText: string },
  source: 'tool_select' | 'auto_explicit',
  matchedTextOverride?: string,
) {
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
  const textMatched = campuses.filter((c) => !q || [c.name, c.code].some((v) => String(v ?? '').toLowerCase().includes(q)));
  if (intentType !== 'select') {
    // "inquire_area" is a browse/list request, not a search: `queryText` is
    // the customer's free phrasing ("các cơ sở", "danh sách cơ sở"), which
    // legitimately matches no Campus name/code. Only narrow the in-scope
    // list when the text filter actually matched something; otherwise list
    // the organization's whole active roster (not just the in-scope subset)
    // with each entry marked allowed/out_of_scope, so a "how many campuses"
    // question is answered with the true total instead of silently reporting
    // fewer campuses than the organization actually has.
    const narrowed = textMatched.length > 0;
    const { campuses: allActiveCampuses } = narrowed
      ? { campuses: textMatched }
      : await resolveInScopeCampuses(db, integration, false);
    const allowedIds = new Set(campuses.map((c) => scalarId(c.id)));
    return {
      status: 'SUGGESTIONS',
      candidates: allActiveCampuses.map((c) => ({
        id: c.id,
        name: c.name,
        code: c.code,
        advisoryScope: allowedIds.has(scalarId(c.id)) ? 'allowed' : 'out_of_scope',
      })),
      totalActiveCount: allActiveCampuses.length,
      allowedCount: campuses.length,
    };
  }
  const candidates = textMatched;
  if (candidates.length !== 1) return { status: candidates.length ? 'AMBIGUOUS' : 'NOT_FOUND', candidates: candidates.map((c) => ({ id: c.id, name: c.name, code: c.code })) };
  const conversationContext = await db.repository('chatwootConversationContexts').findOne({
    filter: { integrationId: Number(ref.integrationId), chatwootConversationId: Number(ref.chatwootConversationId) },
    fields: ['id', 'activeCampusId'],
  });
  const contextId = scalarId(conversationContext?.id);
  if (contextId === null) return { status: 'CONTEXT_UNAVAILABLE', candidates: [] };
  const selectedCampusId = scalarId(candidates[0].id);
  if (selectedCampusId === null) return { status: 'NOT_FOUND', candidates: [] };
  await db.repository('chatwootConversationContexts').updateOne({ filter: { id: contextId }, values: { activeCampusId: selectedCampusId } });
  await recordCampusContextChange(db, {
    contextId,
    eventId: scalarId(ctx.state?.eventId),
    oldCampusId: scalarId(conversationContext?.activeCampusId),
    newCampusId: selectedCampusId,
    source,
    matchedText: matchedTextOverride ?? queryText,
  });
  return { status: 'SELECTED', campus: { id: candidates[0].id, name: candidates[0].name, code: candidates[0].code } };
}

export async function selectActiveCampus(
  ctx: any,
  args: { intentType: 'select' | 'inquire_area'; queryText: string },
) {
  return selectActiveCampusCore(ctx, args, 'tool_select');
}

/** Resolve an explicit, unique Campus mention before an agent turn. This is
 * deliberately narrower than directory search: counts, lists, comparisons
 * and area suggestions must never mutate conversation context. */
export async function autoSelectExplicitCampus(ctx: any, message: string) {
  const text = normalizeForMatch(message);
  if (!text) return { status: 'NO_MUTATION' };
  const ref = ctx.state?.chatwootContext;
  const db = ctx.deps.database.connection();
  if (!ref?.integrationId || !ref?.chatwootConversationId) return { status: 'CONTEXT_UNAVAILABLE' };
  const integration: any = await db.repository('chatwootIntegrations').findOne({ filter: { id: Number(ref.integrationId), enabled: true } });
  if (!integration?.organizationId) return { status: 'CAMPUS_SCOPE_UNCONFIGURED' };
  const scoped = await resolveInScopeCampuses(db, integration, true);
  const allActive = await resolveInScopeCampuses(db, integration, false);
  if (!scoped.brandFound || !allActive.brandFound) return { status: 'NO_MATCH' };
  // No hardcoded stopword list to guess "this is a general question": a
  // general, list or comparison question simply names zero or several
  // distinct campuses, which the match count below already resolves to
  // NO_MATCH or AMBIGUOUS without mutating context.
  const allMatches = allActive.campuses.filter((campus) => [campus.name, campus.code].some((value) => {
    const candidate = normalizeForMatch(value);
    return candidate.length > 0 && new RegExp(`(^|[^a-z0-9])${candidate.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`, 'i').test(` ${text} `);
  }));
  if (allMatches.length !== 1) return { status: allMatches.length > 1 ? 'AMBIGUOUS' : 'NO_MATCH' };
  const selected = allMatches[0];
  const selectedId = scalarId(selected.id);
  const isAllowed = scoped.campuses.some((campus) => scalarId(campus.id) === selectedId);
  if (!isAllowed) {
    const context = await db.repository('chatwootConversationContexts').findOne({
      filter: { integrationId: Number(ref.integrationId), chatwootConversationId: Number(ref.chatwootConversationId) },
      fields: ['id', 'activeCampusId'],
    });
    const contextId = scalarId(context?.id);
    if (contextId !== null) {
      const oldCampusId = scalarId(context?.activeCampusId);
      await db.repository('chatwootConversationContexts').updateOne({
        filter: { id: contextId },
        values: { activeCampusId: null },
      });
      await recordCampusContextChange(db, {
        contextId,
        eventId: scalarId(ctx.state?.eventId),
        oldCampusId,
        newCampusId: null,
        source: 'auto_explicit',
        matchedText: message,
      });
    }
    return { status: 'OUT_OF_SCOPE', campus: { id: selected.id, name: selected.name, code: selected.code }, activeCampusId: null };
  }
  return selectActiveCampusCore(ctx, { intentType: 'select', queryText: String(selected.name) }, 'auto_explicit', message);
}

const HANDOFF_OFFER_REPLY =
  'Dạ em không có thông tin để tư vấn cơ sở này, anh/chị có muốn gặp nhân viên tư vấn không ạ?';
export const HANDOFF_CONFIRMED_REPLY =
  'Dạ, thông tin của mình đã được chuyển cho nhân viên tư vấn, anh/chị vui lòng chờ trong giây lát ạ.';

/** Decides what to do, before the agent turn, when `autoSelectExplicitCampus`
 * just named a real Campus outside this integration's advisory scope. See
 * docs/tasks/TASK_05_HUMAN_HANDOFF_OUT_OF_SCOPE.vi.md. Deterministic and
 * code-driven on purpose: whether to stay silent or offer a human depends
 * only on whether the AI has ever successfully replied in this conversation
 * before, which is a fact, not something that needs model judgment. */
export async function evaluateHumanHandoff(
  ctx: any,
  autoSelectResult: { status?: string } | null | undefined,
): Promise<
  | { action: 'NONE' }
  | { action: 'SILENT_HANDOFF' }
  | { action: 'OFFER_HANDOFF'; reply: string }
> {
  if (autoSelectResult?.status !== 'OUT_OF_SCOPE') return { action: 'NONE' };
  const ref = ctx.state?.chatwootContext;
  const db = ctx.deps.database.connection();
  if (!ref?.integrationId || !ref?.chatwootConversationId) return { action: 'NONE' };
  const context = await db.repository('chatwootConversationContexts').findOne({
    filter: { integrationId: Number(ref.integrationId), chatwootConversationId: Number(ref.chatwootConversationId) },
    fields: ['id', 'awaitingHandoffConfirmation', 'aiHandedOff'],
  });
  // Already mid-confirmation, or already handed off: let the normal agent
  // turn (with `confirm_human_handoff` available) handle this turn instead.
  if (context?.awaitingHandoffConfirmation || context?.aiHandedOff) return { action: 'NONE' };
  const sentBefore = await db.repository('socialEvents').count({
    filter: { integrationId: Number(ref.integrationId), conversationId: Number(ref.chatwootConversationId), outboundStatus: 'sent' },
  });
  const contextId = scalarId(context?.id);
  if (!sentBefore) {
    // The decision to go silent is deterministic and made here, before the
    // agent turn — but the turn itself still runs (see execute.ts, which no
    // longer short-circuits on this action): only the outbound reply is
    // suppressed afterward, via this flag, the same way `offerHumanHandoff`
    // does for an unrecognized Campus. This keeps the customer's inbound
    // message and the model's own tool trace visible in the AI Employee's
    // conversation history instead of leaving it completely empty.
    if (contextId !== null) {
      await db.repository('chatwootConversationContexts').updateOne({
        filter: { id: contextId },
        values: { pendingSilentHandoff: true },
      });
    }
    return { action: 'SILENT_HANDOFF' };
  }
  if (contextId !== null) {
    await db.repository('chatwootConversationContexts').updateOne({
      filter: { id: contextId },
      values: { awaitingHandoffConfirmation: true },
    });
  }
  return { action: 'OFFER_HANDOFF', reply: HANDOFF_OFFER_REPLY };
}

/** Model-facing tool: records the customer's reply to the handoff offer.
 * Performs no Chatwoot API call itself (that belongs to the workflow layer,
 * which already owns Chatwoot outbound/secrets) — only the conversation
 * state transition, exactly like `selectActiveCampus` only ever writes
 * `chatwootConversationContexts`. */
export async function confirmHumanHandoff(
  ctx: any,
  { decision, confirmationText }: { decision: 'yes' | 'no'; confirmationText: string },
) {
  const ref = ctx.state?.chatwootContext;
  const db = ctx.deps.database.connection();
  if (!ref?.integrationId || !ref?.chatwootConversationId) return { status: 'CONTEXT_UNAVAILABLE' };
  const context = await db.repository('chatwootConversationContexts').findOne({
    filter: { integrationId: Number(ref.integrationId), chatwootConversationId: Number(ref.chatwootConversationId) },
    fields: ['id', 'awaitingHandoffConfirmation'],
  });
  const contextId = scalarId(context?.id);
  if (contextId === null || !context?.awaitingHandoffConfirmation) return { status: 'NOT_AWAITING' };
  // The model must pass the current customer utterance back with its decision.
  // This prevents a stale or inferred decision from being accepted without a
  // contemporaneous confirmation payload. The text is intentionally not
  // persisted or logged because it may contain personal information.
  if (typeof confirmationText !== 'string' || !confirmationText.trim()) {
    return { status: 'CONFIRMATION_TEXT_REQUIRED' };
  }
  if (decision === 'yes') {
    await db.repository('chatwootConversationContexts').updateOne({
      filter: { id: contextId },
      values: { awaitingHandoffConfirmation: false, aiHandedOff: true },
    });
    return { status: 'HANDED_OFF' };
  }
  await db.repository('chatwootConversationContexts').updateOne({
    filter: { id: contextId },
    values: { awaitingHandoffConfirmation: false },
  });
  return { status: 'DECLINED' };
}

/** Model-facing tool: records that the model, in this very turn, is about to
 * tell the customer it has no information and is offering a human colleague
 * instead — see rule 3 of the employee's `about` prompt and
 * docs/tasks/TASK_05_HUMAN_HANDOFF_OUT_OF_SCOPE.vi.md. Whether the current
 * question is answerable at all is left entirely to the model (no hardcoded
 * keyword list could tell "a real but unknown place" apart from an ordinary
 * question); this tool only persists the resulting state. Idempotent and a
 * no-op once already awaiting or already handed off.
 *
 * Mirrors `evaluateHumanHandoff`'s own rule, deterministically: if the AI
 * has never successfully sent a message in this conversation before, there
 * is no rapport to preserve by asking first — hand off straight to a human,
 * silently (`status: 'SILENT'`, read by `execute.ts` to suppress the
 * model's own reply this turn), exactly like the OUT_OF_SCOPE case. Only
 * once at least one message has gone out does this offer-and-wait
 * (`status: 'OFFERED'`), same as `evaluateHumanHandoff`. */
export async function offerHumanHandoff(ctx: any) {
  const ref = ctx.state?.chatwootContext;
  const db = ctx.deps.database.connection();
  if (!ref?.integrationId || !ref?.chatwootConversationId) return { status: 'CONTEXT_UNAVAILABLE' };
  const context = await db.repository('chatwootConversationContexts').findOne({
    filter: { integrationId: Number(ref.integrationId), chatwootConversationId: Number(ref.chatwootConversationId) },
    fields: ['id', 'awaitingHandoffConfirmation', 'aiHandedOff'],
  });
  const contextId = scalarId(context?.id);
  if (contextId === null) return { status: 'CONTEXT_UNAVAILABLE' };
  if (context?.aiHandedOff) return { status: 'ALREADY_HANDED_OFF' };
  if (context?.awaitingHandoffConfirmation) return { status: 'OFFERED' };
  const sentBefore = await db.repository('socialEvents').count({
    filter: { integrationId: Number(ref.integrationId), conversationId: Number(ref.chatwootConversationId), outboundStatus: 'sent' },
  });
  if (!sentBefore) {
    await db.repository('chatwootConversationContexts').updateOne({
      filter: { id: contextId },
      values: { pendingSilentHandoff: true },
    });
    return { status: 'SILENT' };
  }
  await db.repository('chatwootConversationContexts').updateOne({
    filter: { id: contextId },
    values: { awaitingHandoffConfirmation: true },
  });
  return { status: 'OFFERED' };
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
  definition: {
    name: 'select_active_campus',
    description: 'Use intentType inquire_area for counts, lists, and general Campus directory questions; this only reads active Campuses and never changes the selected Campus. Use intentType select only when the customer clearly selects one specific Campus. Never accept or request an ID; resolve by customer text within the server-authorized scope.',
    schema: z.object({ intentType: z.enum(['select', 'inquire_area']), queryText: z.string() }),
  },
  dependencies: { database: databaseManagerToken }, invoke: selectActiveCampus,
});
const profileTool = defineTools({
  scope: 'SPECIFIED', execution: 'backend', defaultPermission: 'ALLOW',
  introduction: { title: 'Get active scope profile', about: 'Every field of the Campus/Brand/Organization this conversation is currently authorized for.' },
  definition: {
    name: 'get_active_scope_profile',
    description: 'Returns every field (address, ward, district, province, phone, email, description, opening hours, map link, timezone, and the parent Brand/Organization) of the server-trusted active Campus only. Takes no input: it can never be used to look up a different Campus by name.',
    schema: z.object({}),
  },
  dependencies: { database: databaseManagerToken }, invoke: getActiveScopeProfile,
});
const confirmHandoffTool = defineTools({
  scope: 'SPECIFIED', execution: 'backend', defaultPermission: 'ALLOW',
  introduction: {
    title: 'Confirm human handoff',
    about: 'Call only when the previous turn offered to connect the customer with a human colleague and this turn is their reply to that offer.',
  },
  definition: {
    name: 'confirm_human_handoff',
    description:
      "Records the customer's decision about the human-handoff offer made last turn. Call with decision 'yes' only when the customer's reply clearly and directly agrees to talk to or be transferred to a human colleague; 'no' only when they clearly decline. A request to save, remember, collect, call, or use contact information is not a handoff confirmation by itself. If the reply does not explicitly address whether the customer wants a human colleague, do not call this tool; ask for clarification instead.",
    schema: z.object({
      decision: z.enum(['yes', 'no']),
      confirmationText: z.string().min(1).describe('The current customer message being classified; do not invent or summarize it.'),
    }),
  },
  dependencies: { database: databaseManagerToken }, invoke: confirmHumanHandoff,
});
const offerHandoffTool = defineTools({
  scope: 'SPECIFIED', execution: 'backend', defaultPermission: 'ALLOW',
  introduction: {
    title: 'Offer human handoff',
    about: 'Call exactly once, in the same turn you are about to tell the customer you have no information and ask if they want a human colleague instead.',
  },
  definition: {
    name: 'offer_human_handoff',
    description:
      'Takes no input. Call this exactly once, in the same turn where you are about to reply with the fixed "no information, want a human colleague?" fallback sentence (rule 3). Never call it for any other reply.',
    schema: z.object({}),
  },
  dependencies: { database: databaseManagerToken }, invoke: offerHumanHandoff,
});

class KnowledgeResources extends AIResourceRegistrar {
  protected async registerTools(manager: any) {
    await manager.registerTools(searchTool);
    await manager.registerTools(selectTool);
    await manager.registerTools(profileTool);
    await manager.registerTools(confirmHandoffTool);
    await manager.registerTools(offerHandoffTool);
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

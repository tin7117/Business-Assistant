import { describe, expect, it } from 'vitest';
import {
  autoSelectExplicitCampus,
  confirmHumanHandoff,
  evaluateHumanHandoff,
  getActiveScopeProfile,
  offerHumanHandoff,
  selectActiveCampus,
} from '../packages/app-plugin-knowledge-tools/server/plugin';
import * as publicServerEntry from '../packages/app-plugin-knowledge-tools/server/index';

describe('public server entry (the bare specifier execute.ts actually imports)', () => {
  it('re-exports every function/constant execute.ts calls through it, not just the ones selectActiveCampusTool uses', () => {
    // execute.ts imports `@business-assistant/app-plugin-knowledge-tools/server`,
    // which resolves to this index.ts, never to plugin.ts directly. A name
    // only exported from plugin.ts silently becomes `undefined` on the
    // `knowledgeTools` object execute.ts receives, and every `knowledgeTools?.x`
    // optional-chained call quietly no-ops instead of failing loudly — exactly
    // what happened to evaluateHumanHandoff before this test existed.
    expect(typeof publicServerEntry.autoSelectExplicitCampus).toBe('function');
    expect(typeof publicServerEntry.evaluateHumanHandoff).toBe('function');
    expect(typeof publicServerEntry.confirmHumanHandoff).toBe('function');
    expect(typeof publicServerEntry.offerHumanHandoff).toBe('function');
    expect(typeof publicServerEntry.HANDOFF_CONFIRMED_REPLY).toBe('string');
  });
});

/** Minimal stand-in for the repository filter-builder DSL `resolveInScopeCampuses`
 * calls (`filter.number(...).eq(...)`, `filter.and([...])`, `filter.or([...])`),
 * faithful enough to exercise the real campus-scoping logic end to end. */
function evalPredicate(pred: any, row: any): boolean {
  if (pred.op === 'and') return pred.conds.every((c: any) => evalPredicate(c, row));
  if (pred.op === 'or') return pred.conds.some((c: any) => evalPredicate(c, row));
  return row[pred.field] === pred.val;
}
function builder() {
  const cmp = (field: string) => ({ eq: (val: any) => ({ field, val }) });
  return { number: cmp, string: cmp, and: (conds: any[]) => ({ op: 'and', conds }), or: (conds: any[]) => ({ op: 'or', conds }) };
}

function fixture({
  allowedCampusIds,
  sentBefore = 0,
}: {
  allowedCampusIds: number[] | null;
  sentBefore?: number;
}) {
  const integration = { id: 1, organizationId: 100, brandId: 10, enabled: true, allowedCampusIds };
  // Brand 20 is a sibling Brand of the same Organization, not the
  // integration's own Brand 10 — it exercises the fix to the brand-level
  // filter in `resolveInScopeCampuses` (previously applied unconditionally,
  // hiding a sibling Brand's real Campus from the "does this exist at all"
  // check and silently collapsing OUT_OF_SCOPE into NO_MATCH).
  const brandRows = [
    { id: 10, organizationId: 100, status: 'active' },
    { id: 20, organizationId: 100, status: 'active' },
  ];
  const campusRows = [
    { id: 1, name: 'Vĩnh Hội', code: 'QUAN_4', brandId: 10, status: 'active', ward: 'P1', openingHours: { mon: '8-17' }, timezone: 'Asia/Ho_Chi_Minh' },
    { id: 2, name: 'Hiệp Bình', code: 'THU_DUC', brandId: 10, status: 'active' },
    { id: 4, name: 'Bình Lợi Trung', code: 'BINH_LOI', brandId: 10, status: 'active' },
    { id: 7, name: 'Nhà Bè', code: 'NHA_BE', brandId: 20, status: 'active' },
  ];
  const organizationRows = [{ id: 100, status: 'active' }];
  const contextRow: any = {
    id: 1,
    integrationId: 1,
    chatwootConversationId: 1,
    activeCampusId: 1,
    awaitingHandoffConfirmation: false,
    aiHandedOff: false,
    pendingSilentHandoff: false,
  };
  const changeLog: any[] = [];

  const database = {
    repository: (name: string) => {
      if (name === 'chatwootIntegrations') return { findOne: async () => integration };
      if (name === 'brands') {
        return {
          findMany: async ({ filter }: any) => brandRows.filter((row) => evalPredicate(filter(builder()), row)),
          findOne: async ({ filter }: any) => brandRows.find((row) => row.id === filter.id) ?? null,
        };
      }
      if (name === 'campuses') {
        return {
          findMany: async ({ filter }: any) => campusRows.filter((row) => evalPredicate(filter(builder()), row)),
          findOne: async ({ filter }: any) => campusRows.find((row) => row.id === filter.id) ?? null,
        };
      }
      if (name === 'organizations') {
        return { findOne: async ({ filter }: any) => organizationRows.find((row) => row.id === filter.id) ?? null };
      }
      if (name === 'chatwootConversationContexts') {
        return {
          findOne: async () => ({ ...contextRow }),
          updateOne: async ({ values }: any) => Object.assign(contextRow, values),
        };
      }
      if (name === 'campusContextChangeLog') {
        return { createOne: async ({ values }: any) => { changeLog.push(values); return values; } };
      }
      if (name === 'socialEvents') {
        return { count: async () => sentBefore };
      }
      throw new Error(`unexpected repository: ${name}`);
    },
  };
  const ctx: any = {
    actor: { id: 'user-a' },
    state: { sessionId: 's1', eventId: 777, chatwootContext: { integrationId: 1, chatwootConversationId: 1 } },
    deps: { database: { connection: () => database } },
  };
  return { ctx, contextRow, changeLog };
}

describe('Campus auto-select: no hardcoded keywords, typo/diacritic tolerant', () => {
  it('selects the right Campus despite a tone-mark typo, and logs the old/new transition', async () => {
    const { ctx, contextRow, changeLog } = fixture({ allowedCampusIds: [1, 2, 4] });
    const result = await autoSelectExplicitCampus(ctx, 'cơ sở bình lợi trưng có gì nổi bậc');
    expect(result).toMatchObject({ status: 'SELECTED', campus: { id: 4, name: 'Bình Lợi Trung' } });
    expect(contextRow.activeCampusId).toBe(4);
    expect(changeLog).toEqual([
      { contextId: 1, eventId: 777, oldCampusId: 1, newCampusId: 4, source: 'auto_explicit', matchedText: 'cơ sở bình lợi trưng có gì nổi bậc', createdAt: expect.any(Date) },
    ]);
  });

  it('does not mutate context when the message names two campuses (comparison), with no hardcoded stopword list', async () => {
    const { ctx, contextRow, changeLog } = fixture({ allowedCampusIds: [1, 2, 4] });
    const result = await autoSelectExplicitCampus(ctx, 'so sánh cơ sở vật chất giữa vĩnh hội và hiệp  bình');
    expect(result.status).toBe('AMBIGUOUS');
    expect(contextRow.activeCampusId).toBe(1);
    expect(changeLog).toEqual([]);
  });

  it('clears the active Campus and logs it when the matched Campus is outside the integration scope', async () => {
    const { ctx, contextRow, changeLog } = fixture({ allowedCampusIds: [1] });
    const result = await autoSelectExplicitCampus(ctx, 'tư vấn cơ sở bình lợi trung');
    expect(result.status).toBe('OUT_OF_SCOPE');
    expect(contextRow.activeCampusId).toBeNull();
    expect(changeLog).toEqual([
      { contextId: 1, eventId: 777, oldCampusId: 1, newCampusId: null, source: 'auto_explicit', matchedText: 'tư vấn cơ sở bình lợi trung', createdAt: expect.any(Date) },
    ]);
  });

  it('recognizes a real Campus belonging to a sibling Brand of the same Organization as OUT_OF_SCOPE, not NO_MATCH', async () => {
    const { ctx, contextRow } = fixture({ allowedCampusIds: [1, 2, 4] });
    const result = await autoSelectExplicitCampus(ctx, 'tôi muốn hỏi về cơ sở Nhà Bè');
    expect(result).toMatchObject({ status: 'OUT_OF_SCOPE', campus: { id: 7, name: 'Nhà Bè' } });
    expect(contextRow.activeCampusId).toBeNull();
  });
});

describe('Campus context change log also covers the model-invoked tool path', () => {
  it('records source "tool_select" when select_active_campus is called directly', async () => {
    const { ctx, changeLog } = fixture({ allowedCampusIds: [1, 2, 4] });
    const result = await selectActiveCampus(ctx, { intentType: 'select', queryText: 'Hiệp Bình' });
    expect(result).toMatchObject({ status: 'SELECTED', campus: { id: 2 } });
    expect(changeLog).toEqual([
      { contextId: 1, eventId: 777, oldCampusId: 1, newCampusId: 2, source: 'tool_select', matchedText: 'Hiệp Bình', createdAt: expect.any(Date) },
    ]);
  });

  it('"inquire_area" lists every active Campus of the Organization instead of none, when the customer\'s free phrasing matches no name/code', async () => {
    const { ctx } = fixture({ allowedCampusIds: [1, 2, 4] });
    const result = await selectActiveCampus(ctx, { intentType: 'inquire_area', queryText: 'các cơ sở' });
    expect(result.status).toBe('SUGGESTIONS');
    expect(result.candidates.map((c: any) => c.id).sort()).toEqual([1, 2, 4, 7]);
  });

  it('"inquire_area" reports the true organization-wide total, flagging campuses outside this integration\'s advisory scope', async () => {
    const { ctx } = fixture({ allowedCampusIds: [1, 2] });
    const result: any = await selectActiveCampus(ctx, { intentType: 'inquire_area', queryText: 'danh sách cơ sở' });
    expect(result.status).toBe('SUGGESTIONS');
    expect(result.totalActiveCount).toBe(4);
    expect(result.allowedCount).toBe(2);
    expect(result.candidates.map((c: any) => [c.id, c.advisoryScope]).sort()).toEqual([
      [1, 'allowed'],
      [2, 'allowed'],
      [4, 'out_of_scope'],
      [7, 'out_of_scope'],
    ]);
  });

  it('"inquire_area" still narrows to a matching area/name when the phrasing does match one', async () => {
    const { ctx } = fixture({ allowedCampusIds: [1, 2, 4] });
    const result = await selectActiveCampus(ctx, { intentType: 'inquire_area', queryText: 'Bình Lợi Trung' });
    expect(result.status).toBe('SUGGESTIONS');
    expect(result.candidates).toEqual([
      { id: 4, name: 'Bình Lợi Trung', code: 'BINH_LOI', advisoryScope: 'allowed' },
    ]);
  });
});

describe('get_active_scope_profile', () => {
  it('fails closed with no trusted active Campus', async () => {
    const { ctx, contextRow } = fixture({ allowedCampusIds: [1] });
    contextRow.activeCampusId = null;
    const result = await getActiveScopeProfile(ctx);
    expect(result).toMatchObject({ status: 'CAMPUS_SELECTION_REQUIRED', profile: null });
  });

  it('returns every field of the active Campus, Brand and Organization', async () => {
    const { ctx } = fixture({ allowedCampusIds: [1] });
    const result = await getActiveScopeProfile(ctx);
    expect(result.status).toBe('success');
    expect(result.profile.campus).toMatchObject({
      id: 1, name: 'Vĩnh Hội', code: 'QUAN_4', ward: 'P1', timezone: 'Asia/Ho_Chi_Minh',
    });
    expect(result.profile.brand).toMatchObject({ id: 10, status: 'active' });
    expect(result.profile.organization).toMatchObject({ id: 100, status: 'active' });
  });
});

describe('Human handoff for an out-of-scope Campus (Task 5)', () => {
  it('does nothing when the Campus match is not OUT_OF_SCOPE', async () => {
    const { ctx } = fixture({ allowedCampusIds: [1, 2, 4], sentBefore: 5 });
    const result = await evaluateHumanHandoff(ctx, { status: 'SELECTED' });
    expect(result).toEqual({ action: 'NONE' });
  });

  it('stays silent (handoff only) when the AI has never replied in this conversation before, and marks the context so the agent turn still runs but its reply is suppressed', async () => {
    const { ctx, contextRow } = fixture({ allowedCampusIds: [1, 2], sentBefore: 0 });
    const result = await evaluateHumanHandoff(ctx, { status: 'OUT_OF_SCOPE' });
    expect(result).toEqual({ action: 'SILENT_HANDOFF' });
    expect(contextRow.awaitingHandoffConfirmation).toBe(false);
    expect(contextRow.pendingSilentHandoff).toBe(true);
  });

  it('offers the canned handoff reply and marks the context as awaiting confirmation when the AI has replied before', async () => {
    const { ctx, contextRow } = fixture({ allowedCampusIds: [1, 2], sentBefore: 3 });
    const result: any = await evaluateHumanHandoff(ctx, { status: 'OUT_OF_SCOPE' });
    expect(result.action).toBe('OFFER_HANDOFF');
    expect(typeof result.reply).toBe('string');
    expect(result.reply.length).toBeGreaterThan(0);
    expect(contextRow.awaitingHandoffConfirmation).toBe(true);
  });

  it('leaves an already-awaiting or already-handed-off conversation to the normal agent turn', async () => {
    const { ctx, contextRow } = fixture({ allowedCampusIds: [1, 2], sentBefore: 3 });
    contextRow.awaitingHandoffConfirmation = true;
    const result = await evaluateHumanHandoff(ctx, { status: 'OUT_OF_SCOPE' });
    expect(result).toEqual({ action: 'NONE' });
  });
});

describe('confirm_human_handoff', () => {
  it('reports NOT_AWAITING and does not mutate context outside a pending offer', async () => {
    const { ctx, contextRow } = fixture({ allowedCampusIds: [1, 2] });
    const result = await confirmHumanHandoff(ctx, { decision: 'yes', confirmationText: 'Tôi đồng ý gặp nhân viên.' });
    expect(result).toEqual({ status: 'NOT_AWAITING' });
    expect(contextRow.aiHandedOff).toBe(false);
  });

  it('hands off and clears the pending offer when the customer agrees', async () => {
    const { ctx, contextRow } = fixture({ allowedCampusIds: [1, 2] });
    contextRow.awaitingHandoffConfirmation = true;
    const result = await confirmHumanHandoff(ctx, { decision: 'yes', confirmationText: 'Đồng ý, nhờ nhân viên hỗ trợ.' });
    expect(result).toEqual({ status: 'HANDED_OFF' });
    expect(contextRow.awaitingHandoffConfirmation).toBe(false);
    expect(contextRow.aiHandedOff).toBe(true);
  });

  it('declines and clears the pending offer without handing off when the customer refuses', async () => {
    const { ctx, contextRow } = fixture({ allowedCampusIds: [1, 2] });
    contextRow.awaitingHandoffConfirmation = true;
    const result = await confirmHumanHandoff(ctx, { decision: 'no', confirmationText: 'Không cần chuyển nhân viên.' });
    expect(result).toEqual({ status: 'DECLINED' });
    expect(contextRow.awaitingHandoffConfirmation).toBe(false);
    expect(contextRow.aiHandedOff).toBe(false);
  });
});

describe('offer_human_handoff (model-initiated, for an unanswerable question with no OUT_OF_SCOPE Campus)', () => {
  it('goes silent, not offer-and-wait, when the AI has never replied in this conversation before (mirrors evaluateHumanHandoff)', async () => {
    const { ctx, contextRow } = fixture({ allowedCampusIds: [1, 2], sentBefore: 0 });
    const result = await offerHumanHandoff(ctx);
    expect(result).toEqual({ status: 'SILENT' });
    expect(contextRow.pendingSilentHandoff).toBe(true);
    expect(contextRow.awaitingHandoffConfirmation).toBe(false);
  });

  it('marks the conversation as awaiting confirmation when the AI has replied before', async () => {
    const { ctx, contextRow } = fixture({ allowedCampusIds: [1, 2], sentBefore: 3 });
    const result = await offerHumanHandoff(ctx);
    expect(result).toEqual({ status: 'OFFERED' });
    expect(contextRow.awaitingHandoffConfirmation).toBe(true);
    expect(contextRow.pendingSilentHandoff).toBe(false);
  });

  it('is a no-op when already awaiting confirmation', async () => {
    const { ctx, contextRow } = fixture({ allowedCampusIds: [1, 2], sentBefore: 3 });
    contextRow.awaitingHandoffConfirmation = true;
    const result = await offerHumanHandoff(ctx);
    expect(result).toEqual({ status: 'OFFERED' });
    expect(contextRow.awaitingHandoffConfirmation).toBe(true);
  });

  it('refuses to reopen an already-handed-off conversation', async () => {
    const { ctx, contextRow } = fixture({ allowedCampusIds: [1, 2], sentBefore: 3 });
    contextRow.aiHandedOff = true;
    const result = await offerHumanHandoff(ctx);
    expect(result).toEqual({ status: 'ALREADY_HANDED_OFF' });
    expect(contextRow.awaitingHandoffConfirmation).toBe(false);
  });
});

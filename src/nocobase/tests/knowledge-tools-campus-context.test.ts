import { describe, expect, it } from 'vitest';
import {
  autoSelectExplicitCampus,
  getActiveScopeProfile,
  selectActiveCampus,
} from '../packages/app-plugin-knowledge-tools/server/plugin';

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

function fixture({ allowedCampusIds }: { allowedCampusIds: number[] | null }) {
  const integration = { id: 1, organizationId: 100, brandId: null, enabled: true, allowedCampusIds };
  const brandRows = [{ id: 10, organizationId: 100, status: 'active' }];
  const campusRows = [
    { id: 1, name: 'Vĩnh Hội', code: 'QUAN_4', brandId: 10, status: 'active', ward: 'P1', openingHours: { mon: '8-17' }, timezone: 'Asia/Ho_Chi_Minh' },
    { id: 2, name: 'Hiệp Bình', code: 'THU_DUC', brandId: 10, status: 'active' },
    { id: 4, name: 'Bình Lợi Trung', code: 'BINH_LOI', brandId: 10, status: 'active' },
  ];
  const organizationRows = [{ id: 100, status: 'active' }];
  const contextRow: any = { id: 1, integrationId: 1, chatwootConversationId: 1, activeCampusId: 1 };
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

  it('"inquire_area" lists every in-scope Campus instead of none, when the customer\'s free phrasing matches no name/code', async () => {
    const { ctx } = fixture({ allowedCampusIds: [1, 2, 4] });
    const result = await selectActiveCampus(ctx, { intentType: 'inquire_area', queryText: 'các cơ sở' });
    expect(result.status).toBe('SUGGESTIONS');
    expect(result.candidates.map((c: any) => c.id).sort()).toEqual([1, 2, 4]);
  });

  it('"inquire_area" still narrows to a matching area/name when the phrasing does match one', async () => {
    const { ctx } = fixture({ allowedCampusIds: [1, 2, 4] });
    const result = await selectActiveCampus(ctx, { intentType: 'inquire_area', queryText: 'Bình Lợi Trung' });
    expect(result.status).toBe('SUGGESTIONS');
    expect(result.candidates).toEqual([{ id: 4, name: 'Bình Lợi Trung', code: 'BINH_LOI' }]);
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

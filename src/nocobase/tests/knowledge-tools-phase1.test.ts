import { describe, expect, it, vi } from 'vitest';
import { searchNativeKnowledge } from '../packages/app-plugin-knowledge-tools/server/plugin';

function fixture() {
  const spaces = [
    { scope: 'campus', scopeId: '1' },
    { scope: 'campus', scopeId: '2' },
    { scope: 'brand', scopeId: '10' },
    { scope: 'organization', scopeId: '100' },
    { scope: 'campus', scopeId: '3' },
  ];
  const rows: Record<string, any> = {
    campuses: {
      '1': { id: 1, brandId: 10, status: 'active' },
      '2': { id: 2, brandId: 10, status: 'active' },
      '9': { id: 9, brandId: 10, status: 'inactive' },
    },
    brands: { '10': { id: 10, organizationId: 100, status: 'active' } },
    organizations: { '100': { id: 100, status: 'active' } },
    kbDocs: {
      good: { id: 'good', verifiedAt: new Date(), archivedAt: null },
      pending: { id: 'pending', verifiedAt: null, archivedAt: null },
      archived: {
        id: 'archived',
        verifiedAt: new Date(),
        archivedAt: new Date(),
      },
    },
    chatwootConversationContexts: { s1: { id: 1, activeCampusId: 1 } },
  };
  const searched: string[] = [];
  const repo = (name: string) => ({
    findMany: vi.fn(async () => (name === 'kbSpaces' ? spaces : [])),
    findOne: vi.fn(async ({ filter }: any) => name === 'chatwootConversationContexts'
      ? rows.chatwootConversationContexts.s1
      : rows[name]?.[String(filter.id)] ?? null),
  });
  const database = { repository: vi.fn((name: string) => repo(name)) };
  const knowledge = {
    docs: {
      search: vi.fn(async (_reader: any, scope: any) => {
        searched.push(`${scope.scope}:${scope.scopeId}`);
        return [{ docId: 'good' }, { docId: 'pending' }, { docId: 'archived' }];
      }),
      get: vi.fn(async (_reader: any, id: string) => ({
        id,
        title: id,
        version: 1,
        content: `content-${id}`,
        scope: 'campus',
        scopeId: '1',
      })),
    },
  };
  return {
    ctx: {
      actor: { id: 'user-a' },
      state: { sessionId: 's1' },
      deps: { database: { connection: () => database }, knowledge },
    },
    searched,
    spaces,
    knowledge,
    rows,
  };
}

describe('R3-C Phase 1 fail-closed Knowledge scope', () => {
  it('returns observable CAMPUS_SELECTION_REQUIRED without searching when context is absent', async () => {
    const { ctx, knowledge } = fixture();
    const result = await searchNativeKnowledge(ctx, { query: 'test' });
    expect(result).toMatchObject({
      status: 'CAMPUS_SELECTION_REQUIRED',
      content: [],
    });
    expect(knowledge.docs.search).not.toHaveBeenCalled();
  });

  it('searches only Campus A and its authorized parents', async () => {
    const { ctx, searched, knowledge } = fixture();
    ctx.state.chatwootContext = { integrationId: 1, chatwootConversationId: 1 };
    const result = await searchNativeKnowledge(ctx, { query: 'test' });
    expect(searched.sort()).toEqual([
      'brand:10',
      'campus:1',
      'organization:100',
    ]);
    expect(searched).not.toContain('campus:2');
    expect(result.content.length).toBeGreaterThan(0);
    expect(result.content.every((doc: any) => doc.docId === 'good')).toBe(true);
  });

  it('does not search sibling Campus B', async () => {
    const { ctx, searched, rows, spaces } = fixture();
    ctx.state.chatwootContext = { integrationId: 1, chatwootConversationId: 1 };
    (ctx.deps.database.connection() as any).repository = vi.fn((name: string) => ({
      findMany: vi.fn(async () => name === 'kbSpaces' ? spaces : []),
      findOne: vi.fn(async ({ filter }: any) => name === 'chatwootConversationContexts' ? ({ id: 1, activeCampusId: 2 }) : rows[name]?.[String(filter.id)] ?? null),
    }));
    await searchNativeKnowledge(ctx, { query: 'test' });
    expect(searched).toContain('campus:2');
    expect(searched).not.toContain('campus:1');
  });

  it('fails closed for inactive or invalid parent context', async () => {
    const inactive = fixture();
    const inactiveSpaces = inactive.spaces;
    inactive.ctx.state.chatwootContext = { integrationId: 1, chatwootConversationId: 1 };
    (inactive.ctx.deps.database.connection() as any).repository = vi.fn((name: string) => ({ findMany: vi.fn(async () => name === 'kbSpaces' ? inactiveSpaces : []), findOne: vi.fn(async ({ filter }: any) => name === 'chatwootConversationContexts' ? ({ id: 1, activeCampusId: 9 }) : inactive.rows[name]?.[String(filter.id)] ?? null) }));
    expect(
      await searchNativeKnowledge(inactive.ctx, { query: 'test' }),
    ).toMatchObject({ status: 'CAMPUS_SELECTION_REQUIRED', content: [] });
    const invalidParent = fixture();
    invalidParent.ctx.state.chatwootContext = { integrationId: 1, chatwootConversationId: 1 };
    (invalidParent.ctx.deps.database.connection() as any).repository = vi.fn((name: string) => ({ findMany: vi.fn(async () => name === 'kbSpaces' ? invalidParent.spaces : []), findOne: vi.fn(async ({ filter }: any) => name === 'chatwootConversationContexts' ? ({ id: 1, activeCampusId: 1 }) : invalidParent.rows[name]?.[String(filter.id)] ?? null) }));
    invalidParent.rows.brands['10'] = null;
    expect(
      await searchNativeKnowledge(invalidParent.ctx, { query: 'test' }),
    ).toMatchObject({ status: 'CAMPUS_SELECTION_REQUIRED', content: [] });
  });

  it('excludes pending and archived documents at the backend boundary', async () => {
    const { ctx } = fixture();
    ctx.state.chatwootContext = { integrationId: 1, chatwootConversationId: 1 };
    const result = await searchNativeKnowledge(ctx, { query: 'test' });
    expect(result.content.length).toBeGreaterThan(0);
    expect(result.content.every((doc: any) => doc.docId === 'good')).toBe(true);
  });

  it('falls back to the active Campus scope\'s verified docs, for the agent to judge, when lexical search finds nothing', async () => {
    const { ctx, knowledge, searched } = fixture();
    ctx.state.chatwootContext = { integrationId: 1, chatwootConversationId: 1 };
    knowledge.docs.search = vi.fn(async (_reader: any, scope: any) => {
      searched.push(`${scope.scope}:${scope.scopeId}`);
      return [];
    });
    (knowledge.docs as any).tree = vi.fn(async (_reader: any, space: any) => ({
      spaces: [
        {
          space,
          docs: [
            {
              id: 'good', kind: 'article', verifiedAt: new Date(), archivedAt: null,
              title: 'camera', summary: '', updatedAt: new Date().toISOString(),
            },
            {
              id: 'pending', kind: 'article', verifiedAt: null, archivedAt: null,
              title: 'other', summary: '', updatedAt: new Date().toISOString(),
            },
          ],
        },
      ],
    }));
    const result = await searchNativeKnowledge(ctx, { query: 'camera' });
    expect(result.status).toBe('success');
    expect(result.content.length).toBeGreaterThan(0);
    expect(result.content.every((doc: any) => doc.docId === 'good')).toBe(true);
    expect(searched.sort()).toEqual(['brand:10', 'campus:1', 'organization:100']);
    expect(searched).not.toContain('campus:2');
  });
});

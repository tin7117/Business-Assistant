import { useEffect, useMemo, useState } from 'react';
import { KnowledgePage } from '@nocobase/app-plugin-knowledge/client/pages';
import { Button } from '#components/ui/button';

type Space = { scope: string; scopeId: string; title?: string; inherited?: boolean };
type TreeEntry = { space: Space; docs?: unknown[] };

async function loadSpaces(space: Space): Promise<TreeEntry[]> {
  const query = new URLSearchParams({ scope: space.scope, scopeId: space.scopeId });
  const response = await fetch(`/main/api/knowledge/spaces?${query}`);
  if (!response.ok) throw new Error(`Knowledge spaces request failed (${response.status})`);
  const body = await response.json();
  return body.data ?? [];
}

export function KnowledgeSpacesPage() {
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [selected, setSelected] = useState<Space | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const load = async () => {
      try {
        const response = await fetch('/main/api/knowledge/spaces?scope=default&scopeId=');
        if (!response.ok) throw new Error(`Knowledge spaces request failed (${response.status})`);
        const body = await response.json();
        const defaults = (body.data ?? []).map((entry: TreeEntry) => entry.space);
        const entitySpaces: Space[] = [];
        const entities = [
          ['organization', '1'],
          ['brand', '1'],
          ['campus', '1'],
          ['campus', '2'],
          ['campus', '3'],
          ['campus', '4'],
          ['campus', '5'],
        ];
        for (const [scope, scopeId] of entities) {
          const tree = await loadSpaces({ scope, scopeId });
          const own = tree.find((entry) => !entry.space.inherited)?.space ?? { scope, scopeId };
          entitySpaces.push(own);
        }
        setSpaces([...defaults, ...entitySpaces]);
        setSelected(entitySpaces[0] ?? defaults[0] ?? null);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : String(cause));
      }
    };
    void load();
  }, []);

  const label = useMemo(() => selected?.title || `${selected?.scope}/${selected?.scopeId}`, [selected]);
  if (error) return <main className='p-6 text-destructive'>{error}</main>;
  if (!selected) return <main className='p-6'>Loading Knowledge Spaces…</main>;

  return (
    <main className='flex h-full min-h-0 flex-col gap-3 p-4'>
      <div className='flex flex-wrap items-center gap-2'>
        <h1 className='mr-3 text-lg font-semibold'>Knowledge Spaces</h1>
        {spaces.map((space) => (
          <Button key={`${space.scope}:${space.scopeId}`} size='sm' variant={selected.scope === space.scope && selected.scopeId === space.scopeId ? 'default' : 'outline'} onClick={() => setSelected(space)}>
            {space.title || `${space.scope}/${space.scopeId}`}
          </Button>
        ))}
      </div>
      <div className='min-h-0 flex-1'>
        <KnowledgePage space={selected} title={label} />
      </div>
    </main>
  );
}

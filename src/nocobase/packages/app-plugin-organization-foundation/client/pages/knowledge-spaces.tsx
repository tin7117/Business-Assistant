import { useEffect, useMemo, useState } from 'react';
import { KnowledgePage } from '@nocobase/app-plugin-knowledge/client/pages';
import { Button } from '#components/ui/button';
import { Input } from '#components/ui/input';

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
  const [docs, setDocs] = useState<{ id: string; title: string }[]>([]);
  const [docId, setDocId] = useState('');
  const [topic, setTopic] = useState('');
  const [sourceIds, setSourceIds] = useState('');
  const [topics, setTopics] = useState<{ id: number; name: string }[]>([]);
  const [propertiesOpen, setPropertiesOpen] = useState(false);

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
  useEffect(() => {
    if (!selected) return;
    void loadSpaces(selected).then((tree) => setDocs(tree.flatMap((entry) => entry.docs ?? []) as { id: string; title: string }[])).catch((cause) => setError(cause.message));
    void fetch('/main/api/knowledgeTopics/findMany', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).then((r) => r.json()).then((body) => setTopics(body.data ?? []));
  }, [selected]);
  const loadMetadata = async (id: string) => {
    setDocId(id);
    const response = await fetch('/main/api/knowledgeDocumentMetadata/findMany', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ filter: { documentId: id } }) });
    const body = await response.json();
    const row = body.data?.[0];
    setTopic(row?.topic ?? '');
    setSourceIds((row?.sourceIds ?? []).join(', '));
  };
  const saveMetadata = async () => {
    if (!docId) return;
    const existing = await fetch('/main/api/knowledgeDocumentMetadata/findMany', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ filter: { documentId: docId } }) }).then((r) => r.json());
    const values = { documentId: docId, topic, sourceIds: sourceIds.split(',').map((v) => v.trim()).filter(Boolean) };
    await fetch(`/main/api/knowledgeDocumentMetadata/${existing.data?.[0] ? 'updateOne' : 'createOne'}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(existing.data?.[0] ? { filter: { id: existing.data[0].id }, values } : { values }) });
  };
  const createTopic = async () => { if (!topic.trim()) return; await fetch('/main/api/knowledgeTopics/createOne', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ values: { name: topic.trim() } }) }); setTopics([...topics, { id: Date.now(), name: topic.trim() }]); };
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
      <div className='flex min-h-0 flex-1 flex-col gap-3'>
        <div className='flex justify-end'><Button variant='outline' onClick={() => setPropertiesOpen(!propertiesOpen)}>{propertiesOpen ? 'Hide Properties' : 'Edit Article Properties'}</Button></div>
        <div className={propertiesOpen ? 'grid min-h-0 flex-1 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]' : 'min-h-0 flex-1'}>
        <div className='min-h-0'><KnowledgePage space={selected} title={label} /></div>
        {propertiesOpen && <aside className='flex flex-col gap-3 rounded-lg border bg-card p-4'>
          <h2 className='font-semibold'>Article Properties</h2>
          <select className='rounded-md border bg-background p-2 text-sm' value={docId} onChange={(e) => void loadMetadata(e.target.value)}><option value=''>Select article</option>{docs.map((doc) => <option key={doc.id} value={doc.id}>{doc.title}</option>)}</select>
          <label className='text-sm font-medium'>Topic</label><Input list='knowledge-topics' value={topic} onChange={(e) => setTopic(e.target.value)} /><datalist id='knowledge-topics'>{topics.map((item) => <option key={item.id} value={item.name} />)}</datalist>
          <Button variant='outline' onClick={() => void createTopic()}>Add topic</Button>
          <label className='text-sm font-medium'>Source IDs</label><Input placeholder='N007, N008' value={sourceIds} onChange={(e) => setSourceIds(e.target.value)} />
          <Button onClick={() => void saveMetadata()} disabled={!docId}>Save Properties</Button>
        </aside>}
        </div>
      </div>
    </main>
  );
}

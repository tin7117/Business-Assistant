import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { KnowledgePage } from '@nocobase/app-plugin-knowledge/client/pages';
import { Button } from '#components/ui/button';
import { Input } from '#components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '#components/ui/select';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '#components/ui/dialog';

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
  const [docId, setDocId] = useState('');
  const [topic, setTopic] = useState('');
  const [topics, setTopics] = useState<{ id: number; name: string }[]>([]);
  const [topicManagerOpen, setTopicManagerOpen] = useState(false);
  const [newTopic, setNewTopic] = useState('');
  const [searchParams] = useSearchParams();
  const isEditing = searchParams.get('mode') === 'edit';
  const propertiesOpen = Boolean(searchParams.get('doc'));

  useEffect(() => {
    const load = async () => {
      try {
        const response = await fetch('/main/api/knowledge/spaces?scope=default&scopeId=');
        if (!response.ok) throw new Error(`Knowledge spaces request failed (${response.status})`);
        const body = await response.json();
        const defaults = (body.data ?? []).map((entry: TreeEntry) => entry.space);
        const entityLists = await Promise.all(
          [
            ['organization', 'organizations'],
            ['brand', 'brands'],
            ['campus', 'campuses'],
          ].map(async ([scope, collection]) => {
            const response = await fetch(`/main/api/${collection}/findMany`, {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: '{}',
            });
            if (!response.ok) throw new Error(`Unable to load ${collection}`);
            const body = await response.json();
            return (body.data ?? []).map((entity: Record<string, unknown>) => ({
              scope,
              scopeId: String(entity.id),
              name: String(entity.name ?? entity.code ?? entity.id),
            }));
          }),
        );
        const entities = entityLists.flat();
        const entitySpaces: Space[] = [];
        for (const { scope, scopeId, name } of entities) {
          const tree = await loadSpaces({ scope, scopeId });
          const own: Space = tree.find((entry) => !entry.space.inherited)?.space ?? { scope, scopeId };
          own.title = name;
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
    setDocId(searchParams.get('doc') ?? '');
    void fetch('/main/api/knowledgeTopics/findMany', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).then((r) => r.json()).then((body) => setTopics(body.data ?? []));
  }, [selected, searchParams]);
  const loadMetadata = async (id: string) => {
    setDocId(id);
    const response = await fetch('/main/api/knowledgeDocumentMetadata/findMany', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ filter: { documentId: id } }) });
    const body = await response.json();
    const row = body.data?.[0];
    setTopic(row?.topic ?? '');
  };
  useEffect(() => { if (docId) void loadMetadata(docId); }, [docId]);
  const saveMetadata = async () => {
    if (!docId) return;
    const existing = await fetch('/main/api/knowledgeDocumentMetadata/findMany', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ filter: { documentId: docId } }) }).then((r) => r.json());
    const values = { documentId: docId, topic };
    await fetch(`/main/api/knowledgeDocumentMetadata/${existing.data?.[0] ? 'updateOne' : 'createOne'}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(existing.data?.[0] ? { filter: { id: existing.data[0].id }, values } : { values }) });
  };
  const reloadTopics = async () => { const response = await fetch('/main/api/knowledgeTopics/findMany', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); const body = await response.json(); if (!response.ok) throw new Error(body?.error?.message ?? 'Unable to load topics'); setTopics(body.data ?? []); };
  const createTopic = async () => { if (!newTopic.trim()) return; const response = await fetch('/main/api/knowledgeTopics/createOne', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ values: { name: newTopic.trim() } }) }); const body = await response.json(); if (!response.ok) throw new Error(body?.error?.message ?? 'Unable to create topic'); setNewTopic(''); await reloadTopics(); };
  const deleteTopic = async (id: number) => { const response = await fetch('/main/api/knowledgeTopics/deleteOne', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ filter: { id } }) }); const body = await response.json(); if (!response.ok) throw new Error(body?.error?.message ?? 'Unable to delete topic'); await reloadTopics(); if (topics.find((item) => item.id === id)?.name === topic) setTopic(''); };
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
        <Button className='ml-auto' variant='outline' onClick={() => setTopicManagerOpen(true)}>Manage topics</Button>
        <Button variant='outline' onClick={() => { window.location.href = '/main/knowledge-space-bindings'; }}>Manage Space bindings</Button>
      </div>
      <div className='flex min-h-0 flex-1 flex-col gap-3'>
        <div className={propertiesOpen ? 'grid min-h-0 flex-1 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]' : 'min-h-0 flex-1'}>
        <div className='min-h-0'><KnowledgePage space={selected} title={label} /></div>
        {propertiesOpen && <aside className='flex flex-col gap-3 rounded-lg border bg-card p-4'>
          <h2 className='font-semibold'>Article Properties</h2>
          <p className='text-xs text-muted-foreground'>Editing article: {docId}</p>
          <label className='text-sm font-medium'>Topic</label><Select value={topic} onValueChange={(value) => setTopic(value ?? '')} disabled={!isEditing}><SelectTrigger className='w-full'><SelectValue placeholder='No topic' /></SelectTrigger><SelectContent>{topics.map((item) => <SelectItem key={item.id} value={item.name}>{item.name}</SelectItem>)}</SelectContent></Select>
          {isEditing && <Button onClick={() => void saveMetadata()} disabled={!docId}>Save Properties</Button>}
        </aside>}
        </div>
      </div>
      <Dialog open={topicManagerOpen} onOpenChange={setTopicManagerOpen}><DialogContent><DialogHeader><DialogTitle>Manage topics</DialogTitle></DialogHeader><div className='flex gap-2'><Input placeholder='New topic' value={newTopic} onChange={(e) => setNewTopic(e.target.value)} /><Button onClick={() => void createTopic()}>Add</Button></div><div className='flex flex-col gap-2'>{topics.map((item) => <div className='flex items-center justify-between rounded-md border px-3 py-2' key={item.id}><span>{item.name}</span><Button variant='destructive' size='sm' onClick={() => void deleteTopic(item.id)}>Delete</Button></div>)}</div><DialogFooter><Button variant='outline' onClick={() => setTopicManagerOpen(false)}>Close</Button></DialogFooter></DialogContent></Dialog>
    </main>
  );
}

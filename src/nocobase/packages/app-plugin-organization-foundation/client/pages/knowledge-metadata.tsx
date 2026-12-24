import { useEffect, useState } from 'react';
import { Button } from '#components/ui/button';
import { Input } from '#components/ui/input';
import { Label } from '#components/ui/label';

type Metadata = { id?: number; documentId: string; topic?: string; sourceIds?: string[] };
type Document = { id: string; title: string; spaceId: string };
const api = (action: string, body: Record<string, unknown> = {}) => fetch(`/main/api/knowledgeDocumentMetadata/${action}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(async (r) => { const value = await r.json(); if (!r.ok) throw new Error(value?.error?.message ?? `Request failed (${r.status})`); return value.data; });

export function KnowledgeMetadataPage() {
  const [docs, setDocs] = useState<Document[]>([]);
  const [rows, setRows] = useState<Metadata[]>([]);
  const [topic, setTopic] = useState<Record<string, string>>({});
  const [sources, setSources] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const load = async () => {
    const [trees, metadata] = await Promise.all([
      Promise.all([1, 2, 3, 4, 5].map((scopeId) => fetch(`/main/api/knowledge/spaces?scope=campus&scopeId=${scopeId}`).then((r) => r.json()))),
      api('findMany', { limit: 100 }),
    ]);
    const allDocs = (trees ?? []).flatMap((tree: { data?: { docs?: Document[] }[] }) => (tree.data ?? []).flatMap((entry) => entry.docs ?? []));
    setDocs(allDocs);
    setRows(metadata ?? []);
    setTopic(Object.fromEntries((metadata ?? []).map((row: Metadata) => [row.documentId, row.topic ?? ''])));
    setSources(Object.fromEntries((metadata ?? []).map((row: Metadata) => [row.documentId, (row.sourceIds ?? []).join(', ')])));
  };
  useEffect(() => { void load().catch((e) => setMessage(e.message)); }, []);
  const save = async (doc: Document) => {
    const existing = rows.find((row) => row.documentId === doc.id);
    const values = { documentId: doc.id, topic: topic[doc.id] ?? '', sourceIds: (sources[doc.id] ?? '').split(',').map((v) => v.trim()).filter(Boolean) };
    try { await api(existing ? 'updateOne' : 'createOne', existing ? { filter: { id: existing.id }, values } : { values }); setMessage(`Saved ${doc.id}`); await load(); } catch (e) { setMessage(e instanceof Error ? e.message : String(e)); }
  };
  return <main className='mx-auto flex max-w-6xl flex-col gap-5 p-6'><div><h1 className='text-2xl font-semibold'>Knowledge Metadata</h1><p className='text-sm text-muted-foreground'>Edit topic and source IDs without modifying Native Knowledge documents.</p></div>{message && <p role='status' className='text-sm'>{message}</p>}<div className='overflow-auto rounded-xl border'><table className='w-full text-sm'><thead><tr><th className='p-3 text-left'>Document</th><th className='p-3 text-left'>Topic</th><th className='p-3 text-left'>Source IDs</th><th className='p-3' /></tr></thead><tbody>{docs.map((doc) => <tr key={doc.id} className='border-t'><td className='p-3'><div className='font-medium'>{doc.title}</div><div className='text-xs text-muted-foreground'>{doc.id}</div></td><td className='p-3'><Label className='sr-only'>Topic</Label><Input value={topic[doc.id] ?? ''} onChange={(e) => setTopic({ ...topic, [doc.id]: e.target.value })} /></td><td className='p-3'><Label className='sr-only'>Source IDs</Label><Input value={sources[doc.id] ?? ''} placeholder='N007, N008' onChange={(e) => setSources({ ...sources, [doc.id]: e.target.value })} /></td><td className='p-3 text-right'><Button onClick={() => void save(doc)}>Save</Button></td></tr>)}</tbody></table></div></main>;
}

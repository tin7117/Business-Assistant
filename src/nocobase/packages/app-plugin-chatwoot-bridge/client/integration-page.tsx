import { useEffect, useState } from 'react';
import { Badge } from '../../../client/components/ui/badge.js';
import { Button } from '../../../client/components/ui/button.js';
import { Card, CardContent, CardHeader, CardTitle } from '../../../client/components/ui/card.js';
import { Input } from '../../../client/components/ui/input.js';
import { Label } from '../../../client/components/ui/label.js';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '../../../client/components/ui/sheet.js';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../../client/components/ui/table.js';

type Integration = Record<string, any> & { id?: number; enabled?: boolean };
const endpoint = '/main/api/chatwootIntegrations';
const fields = [['name', 'Name'], ['chatwootAccountId', 'Chatwoot account ID'], ['chatwootInboxId', 'Chatwoot inbox ID'], ['aiEmployeeUsername', 'AI Employee username'], ['executionPrincipalRef', 'Execution principal reference'], ['accessTokenRef', 'Access token reference'], ['webhookSecretRef', 'Webhook secret reference'], ['chatwootBaseUrl', 'Chatwoot base URL']] as const;

async function request(path: string, body: unknown) {
  const response = await fetch(`${endpoint}/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'include', body: JSON.stringify(body) });
  const value = await response.json();
  if (!response.ok) throw new Error(value?.error?.message ?? 'Request failed');
  return value?.data;
}

export default function ChatwootIntegrationsPage() {
  const [rows, setRows] = useState<Integration[]>([]);
  const [error, setError] = useState('');
  const [form, setForm] = useState<Integration>({ enabled: false });
  const [editing, setEditing] = useState<Integration | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const load = async () => { setLoading(true); try { setRows((await request('findMany', {})) ?? []); setError(''); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to load integrations'); } finally { setLoading(false); } };
  useEffect(() => { void load(); }, []);
  const openCreate = () => { setEditing(null); setForm({ enabled: false }); setSheetOpen(true); };
  const openEdit = (row: Integration) => { setEditing(row); setForm({ ...row }); setSheetOpen(true); };
  const save = async () => { try { if (editing?.id) await request('updateOne', { filterByTk: editing.id, values: form }); else await request('createOne', { values: form }); setSheetOpen(false); setEditing(null); setForm({ enabled: false }); await load(); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to save integration'); } };
  return <main className="mx-auto w-full max-w-6xl space-y-6 p-6">
    <Card><CardHeader className="flex-row items-center justify-between"><CardTitle>Chatwoot Integrations</CardTitle><Button type="button" onClick={openCreate}>Add integration</Button></CardHeader><CardContent><p className="text-sm text-muted-foreground">Map Chatwoot account/inbox pairs to an AI Employee and trusted execution principal.</p>{error && <p role="alert" className="mt-4 text-sm text-destructive">{error}</p>}</CardContent></Card>
    <Card><CardHeader><CardTitle>Configured integrations</CardTitle></CardHeader><CardContent><Table><TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Account</TableHead><TableHead>Inbox</TableHead><TableHead>AI Employee</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader><TableBody>{loading && <TableRow><TableCell colSpan={6}>Loading…</TableCell></TableRow>}{!loading && rows.length === 0 && <TableRow><TableCell colSpan={6}>No integrations configured.</TableCell></TableRow>}{rows.map((row) => <TableRow key={row.id}><TableCell>{row.name || '—'}</TableCell><TableCell>{row.chatwootAccountId || '—'}</TableCell><TableCell>{row.chatwootInboxId || '—'}</TableCell><TableCell>{row.aiEmployeeUsername || '—'}</TableCell><TableCell><Badge variant={row.enabled ? 'default' : 'secondary'}>{row.enabled ? 'Enabled' : 'Disabled'}</Badge></TableCell><TableCell><Button type="button" variant="outline" size="sm" onClick={() => openEdit(row)}>Edit</Button></TableCell></TableRow>)}</TableBody></Table></CardContent></Card>
    <Sheet open={sheetOpen} onOpenChange={setSheetOpen}><SheetContent side="right" className="overflow-y-auto"><SheetHeader><SheetTitle>{editing ? 'Edit integration' : 'Add integration'}</SheetTitle><SheetDescription>Configure the Chatwoot account, inbox and secure references.</SheetDescription></SheetHeader><div className="space-y-4 px-4 pb-4">{fields.map(([key, label]) => <div className="space-y-2" key={key}><Label htmlFor={`integration-${key}`}>{label}</Label><Input id={`integration-${key}`} value={form[key] ?? ''} onChange={(event) => setForm({ ...form, [key]: event.target.value })} /></div>)}<div className="flex items-center gap-2"><Label>Enabled</Label><Button type="button" variant={form.enabled ? 'default' : 'outline'} onClick={() => setForm({ ...form, enabled: !form.enabled })}>{form.enabled ? 'Enabled' : 'Disabled'}</Button></div><div className="flex gap-2 pt-2"><Button type="button" onClick={() => void save()}>{editing ? 'Save' : 'Create'}</Button><Button type="button" variant="outline" onClick={() => setSheetOpen(false)}>Cancel</Button></div></div></SheetContent></Sheet>
  </main>;
}

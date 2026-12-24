import { useEffect, useState } from 'react';
import { Badge } from '../../../client/components/ui/badge.js';
import { Button } from '../../../client/components/ui/button.js';
import { Input } from '../../../client/components/ui/input.js';
import { Label } from '../../../client/components/ui/label.js';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '../../../client/components/ui/sheet.js';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../client/components/ui/table.js';

type Integration = Record<string, any> & { id?: number; enabled?: boolean };
const MASKED_SECRET = '••••••••';
const endpoint = '/main/api/chatwootIntegrations';
const managementEndpoint = '/main/api';
const fields = [
  ['name', 'Name'],
  ['chatwootAccountId', 'Chatwoot account ID'],
  ['chatwootInboxId', 'Chatwoot inbox ID'],
  ['organizationId', 'Organization ID'],
  ['brandId', 'Brand ID (optional)'],
  ['allowedCampusIds', 'Allowed Campus IDs (comma-separated, optional)'],
  ['aiEmployeeUsername', 'AI Employee username'],
  ['executionPrincipalRef', 'Execution principal reference'],
  ['workflowKey', 'Workflow key'],
  ['chatwootBaseUrl', 'Chatwoot base URL'],
  ['handoffTeamId', 'Handoff Chatwoot Team ID (optional)'],
] as const;
const editableKeys = [
  ...fields.map(([key]) => key),
  'enabled',
  'chatwootApiToken',
  'webhookSecret',
];
function editableValues(form: Integration) {
  return Object.fromEntries(
    editableKeys
      .filter(
        (key) =>
          Object.prototype.hasOwnProperty.call(form, key) &&
          form[key] !== undefined &&
          form[key] !== '' &&
          form[key] !== MASKED_SECRET,
      )
      .map((key) => [key, form[key]]),
  );
}
async function request(path: string, body: unknown, base = managementEndpoint) {
  const response = await fetch(`${base}/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body),
  });
  const value = await response.json();
  if (!response.ok) throw new Error(value?.error?.message ?? 'Request failed');
  return value?.data;
}

export default function ChatwootIntegrationsPage() {
  const [rows, setRows] = useState<Integration[]>([]);
  const [error, setError] = useState('');
  const [form, setForm] = useState<Integration>({ enabled: false });
  const [editing, setEditing] = useState<Integration | null>(null);
  const [viewing, setViewing] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const load = async () => {
    setLoading(true);
    try {
      setRows((await request('chatwootBridge:integrationList', {})) ?? []);
      setError('');
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Unable to load integrations',
      );
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void load();
  }, []);
  const openCreate = () => {
    setEditing(null);
    setForm({ enabled: false });
    setSheetOpen(true);
  };
  const openEdit = (row: Integration) => {
    setEditing(row);
    setForm({
      ...row,
      chatwootApiToken: row.hasApiToken ? MASKED_SECRET : '',
      webhookSecret: row.hasWebhookSecret ? MASKED_SECRET : '',
    });
    setSheetOpen(true);
  };
  const openView = (row: Integration) => {
    setEditing(row);
    setForm({ ...row });
    setViewing(true);
    setSheetOpen(true);
  };
  const remove = async (row: Integration) => {
    if (
      !row.id ||
      !window.confirm(`Delete integration "${row.name ?? row.id}"?`)
    )
      return;
    try {
      await request('deleteOne', { filterByTk: row.id }, endpoint);
      await load();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Unable to delete integration',
      );
    }
  };
  const save = async () => {
    try {
      const values = editableValues(form);
      if (editing?.id)
        await request('chatwootBridge:integrationUpdate', {
          id: editing.id,
          values,
        });
      else await request('chatwootBridge:integrationCreate', values);
      setSheetOpen(false);
      setEditing(null);
      setForm({ enabled: false });
      await load();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Unable to save integration',
      );
    }
  };
  const visibleRows = rows.filter((row) =>
    `${row.name ?? ''} ${row.chatwootAccountId ?? ''} ${row.chatwootInboxId ?? ''}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  return (
    <main className='mx-auto flex max-w-6xl flex-col gap-5 p-6'>
      <div className='flex flex-wrap items-end justify-between gap-4'>
        <div>
          <h1 className='text-2xl font-semibold'>Chatwoot Integrations</h1>
          <p className='text-sm text-muted-foreground'>
            Manage Chatwoot account and inbox integrations.
          </p>
        </div>
        <div className='flex gap-2'>
          <Input
            aria-label='Search'
            placeholder='Search...'
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <Button onClick={openCreate}>Add Integration</Button>
        </div>
      </div>
      {error && (
        <p role='alert' className='text-sm text-destructive'>
          {error}
        </p>
      )}
      <div className='overflow-auto rounded-xl border bg-card shadow-sm'>
        <Table className='w-full text-sm'>
          <TableHeader className='bg-muted/50'>
            <TableRow>
              <TableHead className='border-b px-4 py-3'>Name</TableHead>
              <TableHead className='border-b px-4 py-3'>Account</TableHead>
              <TableHead className='border-b px-4 py-3'>Inbox</TableHead>
              <TableHead className='border-b px-4 py-3'>AI Employee</TableHead>
              <TableHead className='border-b px-4 py-3'>Status</TableHead>
              <TableHead className='border-b px-4 py-3 text-right'>
                Actions
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && (
              <TableRow>
                <TableCell colSpan={6} className='px-4 py-3'>
                  Loading…
                </TableCell>
              </TableRow>
            )}
            {!loading && visibleRows.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className='p-8 text-center text-muted-foreground'
                >
                  No records found.
                </TableCell>
              </TableRow>
            )}
            {visibleRows.map((row) => (
              <TableRow key={row.id}>
                {[
                  row.name,
                  row.chatwootAccountId,
                  row.chatwootInboxId,
                  row.aiEmployeeUsername,
                ].map((value, index) => (
                  <TableCell className='border-b px-4 py-3' key={index}>
                    {value || '—'}
                  </TableCell>
                ))}
                <TableCell className='border-b px-4 py-3'>
                  <Badge variant={row.enabled ? 'default' : 'secondary'}>
                    {row.enabled ? 'Active' : 'Inactive'}
                  </Badge>
                </TableCell>
                <TableCell className='border-b px-4 py-3 text-right'>
                  <div className='flex justify-end gap-2'>
                    <Button
                      size='sm'
                      variant='outline'
                      onClick={() => openView(row)}
                    >
                      View
                    </Button>
                    <Button
                      size='sm'
                      variant='outline'
                      onClick={() => openEdit(row)}
                    >
                      Edit
                    </Button>
                    <Button
                      size='sm'
                      variant='destructive'
                      onClick={() => void remove(row)}
                    >
                      Delete
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Sheet
        open={sheetOpen}
        onOpenChange={(open) => {
          setSheetOpen(open);
          if (!open) setViewing(false);
        }}
      >
        <SheetContent side='right' className='overflow-y-auto'>
          <SheetHeader>
            <SheetTitle>
              {viewing
                ? 'Integration details'
                : editing
                  ? 'Edit Integration'
                  : 'Add Integration'}
            </SheetTitle>
            <SheetDescription>
              {viewing
                ? 'Read-only integration details.'
                : 'Configure the Chatwoot account and secure credentials.'}
            </SheetDescription>
          </SheetHeader>
          <div className='space-y-4 px-4 pb-4'>
            {fields.map(([key, label]) => (
              <div className='space-y-2' key={key}>
                <Label htmlFor={`integration-${key}`}>{label}</Label>
                <Input
                  disabled={viewing}
                  id={`integration-${key}`}
                  value={form[key] ?? ''}
                  onChange={(event) =>
                    setForm({ ...form, [key]: event.target.value })
                  }
                />
              </div>
            ))}
            {!viewing && (
              <>
                <div className='space-y-2'>
                  <Label htmlFor='integration-api-token'>
                    Chatwoot API token
                  </Label>
                  <Input
                    id='integration-api-token'
                    type='password'
                    autoComplete='new-password'
                    placeholder='Enter to set or rotate'
                    value={form.chatwootApiToken ?? ''}
                    onFocus={() => {
                      if (form.chatwootApiToken === MASKED_SECRET)
                        setForm({ ...form, chatwootApiToken: '' });
                    }}
                    onChange={(event) =>
                      setForm({ ...form, chatwootApiToken: event.target.value })
                    }
                  />
                </div>
                <div className='space-y-2'>
                  <Label htmlFor='integration-webhook-secret'>
                    Webhook secret
                  </Label>
                  <Input
                    id='integration-webhook-secret'
                    type='password'
                    autoComplete='new-password'
                    placeholder='Enter to set or rotate'
                    value={form.webhookSecret ?? ''}
                    onFocus={() => {
                      if (form.webhookSecret === MASKED_SECRET)
                        setForm({ ...form, webhookSecret: '' });
                    }}
                    onChange={(event) =>
                      setForm({ ...form, webhookSecret: event.target.value })
                    }
                  />
                </div>
              </>
            )}
            <div className='flex items-center gap-2'>
              <Label>Enabled</Label>
              <Button
                disabled={viewing}
                type='button'
                variant={form.enabled ? 'default' : 'outline'}
                onClick={() => setForm({ ...form, enabled: !form.enabled })}
              >
                {form.enabled ? 'Active' : 'Inactive'}
              </Button>
            </div>
            {!viewing && (
              <div className='flex gap-2 pt-2'>
                <Button type='button' onClick={() => void save()}>
                  {editing ? 'Save' : 'Create'}
                </Button>
                <Button
                  type='button'
                  variant='outline'
                  onClick={() => setSheetOpen(false)}
                >
                  Cancel
                </Button>
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </main>
  );
}

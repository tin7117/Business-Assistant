import { useEffect, useState } from 'react';
import { Button } from '#components/ui/button';
import { Input } from '#components/ui/input';
import { Label } from '#components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#components/ui/table';
import { Badge } from '#components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#components/ui/dialog';
type Binding = {
  id?: number;
  spaceId: string;
  entityType: string;
  entityId: string;
  enabled: boolean;
  status: string;
  grantedPermissionSets?: string[];
  grantedUserIds?: string[];
};
type Row = Record<string, unknown>;
const displayTitle = (value: unknown, fallback: string) => {
  if (typeof value === 'string' && value.trim()) return value;
  if (value && typeof value === 'object') {
    const title = value as Record<string, unknown>;
    if (typeof title.defaultValue === 'string' && title.defaultValue.trim()) return title.defaultValue;
    if (typeof title.key === 'string' && title.key.trim()) return title.key;
  }
  return fallback;
};
const api = async (collection: string, action: string, body: Row = {}) => {
  const r = await fetch(`/main/api/${collection}/${action}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const d = await r.json();
  if (!r.ok)
    throw new Error(d?.error?.message ?? `Request failed (${r.status})`);
  return d.data;
};
export function KnowledgeSpaceBindingsPage() {
  const [rows, setRows] = useState<Binding[]>([]);
  const [spaces, setSpaces] = useState<Row[]>([]);
  const [entities, setEntities] = useState<Record<string, Row[]>>({});
  const [permissionSets, setPermissionSets] = useState<Row[]>([]);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState<Binding>({
    spaceId: '',
    entityType: 'organization',
    entityId: '',
    enabled: true,
    status: 'valid',
  });
  const reload = async () =>
    setRows(await api('knowledgeSpaceBindings', 'findMany'));
  useEffect(() => {
    void Promise.all([
      reload(),
      api('kbSpaces', 'findMany'),
      api('organizations', 'findMany'),
      api('brands', 'findMany'),
      api('campuses', 'findMany'),
      fetch('/main/api/authorization/permissionSets').then((r) => r.json()).then((d) => d.data ?? []),
    ])
      .then(([, s, o, b, c, ps]) => {
        setSpaces(s);
        setEntities({ organization: o, brand: b, campus: c });
        setPermissionSets(ps);
      })
      .catch((e) => setError(e.message));
  }, []);
  const name = (type: string, id: string) => {
    const v = entities[type]?.find((x) => String(x.id) === id);
    return v ? `${v.code ?? ''} — ${v.name ?? id}` : id;
  };
  const save = async () => {
    try {
      if (!form.spaceId || !form.entityId)
        throw new Error('Space and entity are required.');
      const { id: _id, ...values } = form;
      await api(
        'knowledgeSpaceBindings',
        form.id ? 'updateOne' : 'createOne',
        form.id ? { filter: { id: form.id }, values } : { values },
      );
      setOpen(false);
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const toggle = async (r: Binding) => {
    try {
      await api('knowledgeSpaceBindings', 'updateOne', {
        filter: { id: r.id },
        values: {
          enabled: !r.enabled,
          status: r.enabled ? 'disabled' : 'valid',
        },
      });
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const selectedSpace = spaces.find((s) => String(s.id) === form.spaceId);
  const selectedEntity = (entities[form.entityType] ?? []).find(
    (v) => String(v.id) === form.entityId,
  );
  const spaceTitle = (s: Row) => {
    const type = String(s.scope ?? '').toLowerCase();
    const entity = (entities[type] ?? []).find(
      (v) => String(v.id) === String(s.scopeId),
    );
    const name = entity
      ? String(entity.name ?? entity.code ?? entity.id)
      : String(s.title ?? s.scopeId);
    return `${type}: ${name} (${String(s.id)})`;
  };
  return (
    <main className='mx-auto flex max-w-6xl flex-col gap-5 p-6'>
      <div className='flex items-end justify-between gap-4'>
        <div>
          <h1 className='text-2xl font-semibold'>Knowledge Space Bindings</h1>
          <p className='text-sm text-muted-foreground'>
            Manage Space links to Organization, Brand and Campus.
          </p>
        </div>
        <div className='flex gap-2'>
          <Button variant='outline' onClick={() => void reload()}>
            Refresh
          </Button>
          <Button
            onClick={() => {
              setForm({
                spaceId: '',
                entityType: 'organization',
                entityId: '',
                enabled: true,
                status: 'valid',
                grantedPermissionSets: [],
                grantedUserIds: [],
              });
              setOpen(true);
            }}
          >
            Create binding
          </Button>
        </div>
      </div>
      {error && (
        <p role='alert' className='text-destructive'>
          {error}
        </p>
      )}
      <div className='rounded-xl border bg-card'>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Space</TableHead>
              <TableHead>Entity</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Enabled</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell>
                  {spaces.find((s) => String(s.id) === String(r.spaceId))
                    ? spaceTitle(
                        spaces.find((s) => String(s.id) === String(r.spaceId))!,
                      )
                    : r.spaceId}
                </TableCell>
                <TableCell>
                  {r.entityType}: {name(r.entityType, r.entityId)}
                </TableCell>
                <TableCell>
                  <Badge
                    variant={r.status === 'valid' ? 'default' : 'destructive'}
                  >
                    {r.status}
                  </Badge>
                </TableCell>
                <TableCell>{r.enabled ? 'Yes' : 'No'}</TableCell>
                <TableCell>
                  <Button
                    size='sm'
                    variant='outline'
                    onClick={() => {
                      setForm(r);
                      setOpen(true);
                    }}
                  >
                    Edit
                  </Button>{' '}
                  <Button
                    size='sm'
                    variant='outline'
                    onClick={() => void toggle(r)}
                  >
                    {r.enabled ? 'Disable' : 'Enable'}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {rows.length === 0 && (
          <div className='p-8 text-center text-muted-foreground'>
            No bindings configured.
          </div>
        )}
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {form.id ? 'Edit binding' : 'Create binding'}
            </DialogTitle>
          </DialogHeader>
          <div className='grid gap-4'>
            <div>
              <Label>Native Space</Label>
              <Select
                value={form.spaceId}
                onValueChange={(v) => v && setForm({ ...form, spaceId: v })}
              >
                <SelectTrigger className='w-full'>
                  <span className='truncate'>
                    {selectedSpace
                      ? spaceTitle(selectedSpace)
                      : 'Select Space'}
                  </span>
                </SelectTrigger>
                <SelectContent>
                  {spaces.map((s) => (
                    <SelectItem key={String(s.id)} value={String(s.id)}>
                      {spaceTitle(s)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Permission Sets allowed to read</Label>
              <div className='grid gap-2 rounded-md border p-3'>
                {permissionSets.map((ps) => {
                  const key = String(ps.key);
                  const checked = (form.grantedPermissionSets ?? []).includes(key);
                  return <label key={key} className='flex items-center gap-2 text-sm'>
                    <input type='checkbox' checked={checked} onChange={(e) => setForm({ ...form, grantedPermissionSets: e.target.checked ? [...(form.grantedPermissionSets ?? []), key] : (form.grantedPermissionSets ?? []).filter((v) => v !== key) })} />
                    {displayTitle(ps.title, key)} ({key})
                  </label>;
                })}
              </div>
            </div>
            <div>
              <Label>Entity type</Label>
              <Select
                value={form.entityType}
                onValueChange={(v) =>
                  v && setForm({ ...form, entityType: v, entityId: '' })
                }
              >
                <SelectTrigger className='w-full'>
                  <span>{form.entityType}</span>
                </SelectTrigger>
                <SelectContent>
                  {['organization', 'brand', 'campus'].map((v) => (
                    <SelectItem key={v} value={v}>
                      {v}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Entity</Label>
              <Select
                value={form.entityId}
                onValueChange={(v) => v && setForm({ ...form, entityId: v })}
              >
                <SelectTrigger className='w-full'>
                  <span className='truncate'>
                    {selectedEntity
                      ? `${String(selectedEntity.code ?? '')} — ${String(selectedEntity.name ?? selectedEntity.id)}`
                      : 'Select entity'}
                  </span>
                </SelectTrigger>
                <SelectContent>
                  {(entities[form.entityType] ?? []).map((v) => (
                    <SelectItem key={String(v.id)} value={String(v.id)}>
                      {String(v.code ?? '')} — {String(v.name ?? v.id)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant='outline' onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void save()}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}

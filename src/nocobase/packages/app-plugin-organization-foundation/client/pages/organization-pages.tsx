import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '#components/ui/alert-dialog';
import { Badge } from '#components/ui/badge';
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '#components/ui/sheet';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#components/ui/table';
import { Textarea } from '#components/ui/textarea';

type R = Record<string, unknown>;
const api = (c: string, a: string, body: R = {}) =>
  fetch(`/main/api/${c}/${a}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }).then(async (r) => {
    const v = await r.json();
    if (!r.ok)
      throw new Error(v?.error?.message ?? `Request failed (${r.status})`);
    return v.data;
  });
const statusLabel = (v: unknown) =>
  ({ draft: 'Draft', active: 'Active', inactive: 'Inactive' })[String(v)] ??
  String(v ?? '—');
const display = (v: unknown) =>
  v === null || v === undefined || v === '' ? '—' : String(v);
const integerId = (value: unknown) => {
  const raw = value && typeof value === 'object' ? (value as R).id : value;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed))
    throw new Error(
      'The record ID is invalid. Please reload the page and try again.',
    );
  return parsed;
};
const weekdays = [
  ['monday', 'Monday'],
  ['tuesday', 'Tuesday'],
  ['wednesday', 'Wednesday'],
  ['thursday', 'Thursday'],
  ['friday', 'Friday'],
  ['saturday', 'Saturday'],
  ['sunday', 'Sunday'],
] as const;
const hoursText = (v: unknown) => {
  if (!v || typeof v !== 'object') return display(v);
  return weekdays
    .map(([day, label]) => {
      const h = (v as R)[day];
      return `${label}: ${h && typeof h === 'object' ? `${display((h as R).open)}–${display((h as R).close)}` : 'Closed'}`;
    })
    .join('\n');
};
const fieldLabels: Record<string, string> = {
  code: 'Code',
  name: 'Name',
  description: 'Description',
  address: 'Address',
  addressLine: 'Address line',
  ward: 'Ward',
  province: 'Province',
  mapUrl: 'Map URL',
  openingHours: 'Opening hours',
  phone: 'Phone',
  email: 'Email',
  city: 'City',
  district: 'Legacy district',
  timezone: 'Timezone',
  organizationId: 'Organization',
  brandId: 'Brand',
  status: 'Status',
};
function Field({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className='flex flex-col gap-1.5'>
      <Label>{name}</Label>
      {children}
    </div>
  );
}
function SelectField({
  label,
  value,
  onChange,
  items,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  items: { value: string; label: string }[];
  placeholder: string;
}) {
  const selected = items.find((i) => i.value === value);
  return (
    <Field name={label}>
      <Select
        value={value}
        onValueChange={(v) => {
          if (v !== null) onChange(v);
        }}
      >
        <SelectTrigger className='w-full'>
          <span className='truncate'>{selected?.label ?? placeholder}</span>
        </SelectTrigger>
        <SelectContent>
          {items.map((i) => (
            <SelectItem key={i.value} value={i.value}>
              {i.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}
function Form({
  value,
  setValue,
  parents,
  parent,
  campus,
}: {
  value: R;
  setValue: (v: R) => void;
  parents?: R[];
  parent?: string;
  campus?: boolean;
}) {
  const set = (key: string, v: unknown) => setValue({ ...value, [key]: v });
  const hours = (value.openingHours ?? {}) as R;
  const setHour = (day: string, key: string, v: string) =>
    set('openingHours', {
      ...hours,
      [day]: { ...((hours[day] as R) ?? {}), [key]: v },
    });
  const removeHour = (day: string) => {
    const next = { ...hours };
    delete next[day];
    set('openingHours', next);
  };
  return (
    <div className='grid gap-4 sm:grid-cols-2'>
      {parent && (
        <SelectField
          label={parent === 'organizationId' ? 'Organization' : 'Brand'}
          value={String(value[parent] ?? '')}
          onChange={(v) => set(parent, Number(v))}
          placeholder={`Select ${parent === 'organizationId' ? 'organization' : 'brand'}`}
          items={(parents ?? []).map((p) => ({
            value: String(p.id),
            label: `${p.code} — ${p.name}`,
          }))}
        />
      )}
      <Field name='Code'>
        <Input
          value={String(value.code ?? '')}
          onChange={(e) => set('code', e.target.value)}
        />
      </Field>
      <Field name='Name'>
        <Input
          value={String(value.name ?? '')}
          onChange={(e) => set('name', e.target.value)}
        />
      </Field>
      <div className='sm:col-span-2'>
        <Field name='Description'>
          <Textarea
            className='min-h-24 resize-y'
            value={String(value.description ?? '')}
            onChange={(e) => set('description', e.target.value)}
          />
        </Field>
      </div>
      {campus && (
        <>
          <div className='sm:col-span-2'>
            <Field name='Address line'>
              <Textarea
                className='min-h-20 resize-y'
                value={String(value.addressLine ?? '')}
                onChange={(e) => set('addressLine', e.target.value)}
              />
            </Field>
          </div>
          <Field name='Ward'>
            <Input
              value={String(value.ward ?? '')}
              onChange={(e) => set('ward', e.target.value)}
            />
          </Field>
          <Field name='Province'>
            <Input
              value={String(value.province ?? '')}
              onChange={(e) => set('province', e.target.value)}
            />
          </Field>
          <Field name='Map URL'>
            <Input
              value={String(value.mapUrl ?? '')}
              onChange={(e) => set('mapUrl', e.target.value)}
            />
          </Field>
          <div className='sm:col-span-2 flex flex-col gap-2'>
            <Label>Opening hours</Label>
            {weekdays
              .filter(([day]) => hours[day])
              .map(([day, label]) => (
                <div
                  className='grid grid-cols-[1fr_1fr_1fr_auto] items-end gap-2'
                  key={day}
                >
                  <Label>{label}</Label>
                  <Input
                    type='time'
                    value={String((hours[day] as R)?.open ?? '')}
                    onChange={(e) => setHour(day, 'open', e.target.value)}
                  />
                  <Input
                    type='time'
                    value={String((hours[day] as R)?.close ?? '')}
                    onChange={(e) => setHour(day, 'close', e.target.value)}
                  />
                  <Button
                    type='button'
                    variant='outline'
                    onClick={() => removeHour(day)}
                  >
                    Remove
                  </Button>
                </div>
              ))}
            <div className='flex flex-wrap gap-2'>
              {weekdays
                .filter(([day]) => !hours[day])
                .map(([day, label]) => (
                  <Button
                    type='button'
                    key={day}
                    variant='outline'
                    onClick={() => setHour(day, 'open', '07:30')}
                  >
                    Add {label}
                  </Button>
                ))}
            </div>
          </div>
          <div className='sm:col-span-2'>
            <Field name='Address'>
              <Textarea
                className='min-h-20 resize-y'
                value={String(value.address ?? '')}
                onChange={(e) => set('address', e.target.value)}
              />
            </Field>
          </div>
          <Field name='Phone'>
            <Input
              value={String(value.phone ?? '')}
              onChange={(e) => set('phone', e.target.value)}
            />
          </Field>
          <Field name='Email'>
            <Input
              value={String(value.email ?? '')}
              onChange={(e) => set('email', e.target.value)}
            />
          </Field>
        </>
      )}
      <SelectField
        label='Status'
        value={String(value.status ?? 'draft')}
        onChange={(v) => set('status', v)}
        placeholder='Select status'
        items={[
          { value: 'draft', label: 'Draft' },
          { value: 'active', label: 'Active' },
          { value: 'inactive', label: 'Inactive' },
        ]}
      />
    </div>
  );
}
function Detail({
  row,
  names,
  close,
}: {
  row: R | null;
  names?: R;
  close: () => void;
}) {
  return (
    <Sheet open={Boolean(row)} onOpenChange={(open) => !open && close()}>
      <SheetContent
        side='right'
        className='p-0'
        style={{ width: 'min(100vw, 36rem)', maxWidth: 'min(100vw, 36rem)' }}
      >
        <SheetHeader className='px-6 pt-6 pb-2'>
          <SheetTitle>Details</SheetTitle>
          <SheetDescription>Read-only record details.</SheetDescription>
        </SheetHeader>
        {row && (
          <div className='min-h-0 flex-1 overflow-y-auto px-6 pb-6'>
            <div className='grid grid-cols-1 gap-4 text-sm sm:grid-cols-2'>
              {Object.entries(row)
                .filter(([k]) => !k.startsWith('_') && k !== 'id')
                .map(([k, v]) => (
                  <div
                    className={`min-w-0 ${k === 'email' || k === 'address' || k === 'openingHours' ? 'sm:col-span-2' : ''}`}
                    key={k}
                  >
                    <div className='text-muted-foreground'>
                      {fieldLabels[k] ?? k}
                    </div>
                    <div className='min-w-0 break-words whitespace-pre-line font-medium'>
                      {String(
                        names?.[k] ??
                          (k === 'status'
                            ? statusLabel(v)
                            : k === 'openingHours'
                              ? hoursText(v)
                              : display(v)),
                      )}
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
function Grid({
  rows,
  columns,
  names,
  onView,
  onEdit,
  onDelete,
  canEdit,
  canDelete,
}: {
  rows: R[];
  columns: string[];
  names?: R;
  onView: (r: R) => void;
  onEdit: (r: R) => void;
  onDelete: (r: R) => void;
  canEdit: boolean;
  canDelete: boolean;
}) {
  return (
    <div className='overflow-auto rounded-xl border bg-card shadow-sm'>
      <Table className='w-full text-sm'>
        <TableHeader className='bg-muted/50'>
          <TableRow>
            {columns.map((c) => (
              <TableHead className='border-b px-4 py-3' key={c}>
                {c}
              </TableHead>
            ))}
            <TableHead className='border-b px-4 py-3 text-right'>
              Actions
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r, i) => (
            <TableRow key={String(r.id ?? i)}>
              {columns.map((c) => (
                <TableCell className='border-b px-4 py-3' key={c}>
                  {c === 'status' ? (
                    <Badge
                      variant={r[c] === 'active' ? 'default' : 'secondary'}
                    >
                      {statusLabel(r[c])}
                    </Badge>
                  ) : (
                    display(names?.[`${c}:${String(r[c])}`] ?? r[c])
                  )}
                </TableCell>
              ))}
              <TableCell className='border-b px-4 py-3 text-right'>
                <div className='flex justify-end gap-2'>
                  <Button size='sm' variant='outline' onClick={() => onView(r)}>
                    View
                  </Button>
                  {canEdit && (
                    <Button
                      size='sm'
                      variant='outline'
                      onClick={() => onEdit(r)}
                    >
                      Edit
                    </Button>
                  )}
                  {canDelete && (
                    <Button
                      size='sm'
                      variant='destructive'
                      onClick={() => onDelete(r)}
                    >
                      Delete
                    </Button>
                  )}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {rows.length === 0 && (
        <div className='p-8 text-center text-muted-foreground'>
          No records found.
        </div>
      )}
    </div>
  );
}
function Shell({
  title,
  query,
  setQuery,
  onCreate,
  children,
}: {
  title: string;
  query: string;
  setQuery: (v: string) => void;
  onCreate?: () => void;
  children: ReactNode;
}) {
  return (
    <main className='mx-auto flex max-w-6xl flex-col gap-5 p-6'>
      <div className='flex flex-wrap items-end justify-between gap-4'>
        <div>
          <h1 className='text-2xl font-semibold'>{title}</h1>
          <p className='text-sm text-muted-foreground'>
            Manage {title.toLowerCase()}.
          </p>
        </div>
        <div className='flex gap-2'>
          <Input
            aria-label='Search'
            placeholder='Search...'
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {onCreate && <Button onClick={onCreate}>Create</Button>}
        </div>
      </div>
      {children}
    </main>
  );
}
function Editor({
  open,
  setOpen,
  title,
  form,
  setForm,
  parents,
  parent,
  campus,
  edit,
  save,
  error,
  saving,
}: {
  open: boolean;
  setOpen: (v: boolean) => void;
  title: string;
  form: R;
  setForm: (v: R) => void;
  parents?: R[];
  parent?: string;
  campus?: boolean;
  edit: boolean;
  save: () => void;
  error: string;
  saving: boolean;
}) {
  return (
    <Sheet open={open} onOpenChange={(next) => !saving && setOpen(next)}>
      <SheetContent
        side='right'
        className='p-0'
        style={{ width: 'min(100vw, 36rem)', maxWidth: 'min(100vw, 36rem)' }}
      >
        <SheetHeader className='px-6 pt-6 pb-2'>
          <SheetTitle>{edit ? `Edit ${title}` : `Create ${title}`}</SheetTitle>
          <SheetDescription>
            {edit
              ? `Update ${title.toLowerCase()} details.`
              : `Add a new ${title.toLowerCase()}.`}
          </SheetDescription>
        </SheetHeader>
        <div className='min-h-0 flex-1 overflow-y-auto px-6 pb-6'>
          <Form
            value={form}
            setValue={setForm}
            parents={parents}
            parent={parent}
            campus={campus}
          />
          {error && (
            <p role='alert' className='mt-4 text-sm text-destructive'>
              {error}
            </p>
          )}
        </div>
        <SheetFooter className='flex-row justify-end border-t px-6 py-4'>
          <Button
            variant='outline'
            disabled={saving}
            onClick={() => setOpen(false)}
          >
            Cancel
          </Button>
          <Button disabled={saving} onClick={save}>
            {saving ? 'Saving…' : edit ? 'Save' : 'Create'}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
function usePage(kind: 'organizations' | 'brands' | 'campuses') {
  const child = kind !== 'organizations';
  const parent = kind === 'brands' ? 'organizationId' : 'brandId';
  const parentCollection = kind === 'brands' ? 'organizations' : 'brands';
  const scope =
    kind === 'organizations'
      ? 'organization'
      : kind === 'brands'
        ? 'brand'
        : 'campus';
  const [rows, setRows] = useState<R[]>([]);
  const [parents, setParents] = useState<R[]>([]);
  const [parentNames, setParentNames] = useState<Record<string, string>>({});
  const [form, setForm] = useState<R>({ status: 'draft' });
  const [detail, setDetail] = useState<R | null>(null);
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<R | null>(null);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [permissions, setPermissions] = useState<{
    unrestricted?: boolean;
    permissions?: R[];
  }>({});
  const allowed = (action: string) => {
    if (permissions.unrestricted) return true;
    return (permissions.permissions ?? []).some(
      (p) =>
        (p.resource as R)?.type === 'database.collection' &&
        (p.resource as R)?.id === kind &&
        (p.actions as unknown[] | undefined)?.some((entry: any) =>
          typeof entry === 'string'
            ? entry === action
            : entry?.action === action,
        ),
    );
  };
  const load = () =>
    api(kind, 'findMany')
      .then(setRows)
      .catch((e) => setError(e.message));
  useEffect(() => {
    void load();
    void fetch('/main/api/organizationPermissions')
      .then((r) => r.json())
      .then((v) => setPermissions(v?.data ?? v ?? {}))
      .catch(() => undefined);
    if (child)
      void (async () => {
        try {
          const primary = await api(parentCollection, 'findMany');
          if (kind === 'campuses') {
            const organizations = await api('organizations', 'findMany');
            setParents([...(primary ?? []), ...(organizations ?? [])]);
            setParentNames({
              ...Object.fromEntries(
                (primary ?? []).map((p: R) => [
                  `brandId:${String(p.id)}`,
                  `${p.code} — ${p.name}`,
                ]),
              ),
              ...Object.fromEntries(
                (organizations ?? []).map((p: R) => [
                  `organizationId:${String(p.id)}`,
                  `${p.code} — ${p.name}`,
                ]),
              ),
            });
          } else {
            setParents(primary ?? []);
            setParentNames(
              Object.fromEntries(
                (primary ?? []).map((p: R) => [
                  `${parent}:${String(p.id)}`,
                  `${p.code} — ${p.name}`,
                ]),
              ),
            );
          }
        } catch (e) {
          setError((e as Error).message);
        }
      })();
  }, []);
  const filtered = useMemo(
    () =>
      rows.filter((r) =>
        JSON.stringify(r).toLowerCase().includes(query.toLowerCase()),
      ),
    [rows, query],
  );
  const names = parentNames;
  const create = () => {
    setForm({ status: 'draft' });
    setEditing(false);
    setError('');
    setFormError('');
    setOpen(true);
  };
  const edit = (r: R) => {
    setForm({ ...r });
    setEditing(true);
    setError('');
    setFormError('');
    setOpen(true);
  };
  const save = async () => {
    if (saving) return;
    setSaving(true);
    setFormError('');
    try {
      if (child && !form[parent])
        throw new Error(
          `Select ${kind === 'brands' ? 'Organization' : 'Brand'}.`,
        );
      const values = child
        ? {
            code: form.code,
            name: form.name,
            description: form.description,
            status: form.status,
            [parent]: form[parent],
            ...(kind === 'campuses'
              ? {
                  address: form.address,
                  addressLine: form.addressLine,
                  ward: form.ward,
                  province: form.province,
                  mapUrl: form.mapUrl,
                  openingHours: form.openingHours,
                  phone: form.phone,
                  email: form.email,
                }
              : {}),
          }
        : {
            code: form.code,
            name: form.name,
            description: form.description,
            status: form.status,
          };
      const result = await api(
        kind,
        editing ? 'updateOne' : 'createOne',
        editing ? { filter: { id: integerId(form.id) }, values } : { values },
      );
      const payload = Array.isArray(result)
        ? result
        : ((result as R)?.data ?? result ?? form);
      const responseEntity = Array.isArray(payload) ? payload[0] : payload;
      const refreshed = await api(kind, 'findMany', {
        filter: { code: values.code },
        limit: 1,
      });
      const entity = Array.isArray(refreshed) ? refreshed[0] : responseEntity;
      const entityId = String(entity?.id ?? form.id);
      if (!entityId || entityId === 'undefined') {
        throw new Error(
          'Entity was created but its ID was not returned; Space was not created.',
        );
      }
      const provision = await fetch(
        '/main/api/knowledgeSpaceBindings/provision',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ scope, entityId }),
        },
      );
      const provisionBody = await provision.json();
      if (!provision.ok) {
        throw new Error(
          provisionBody?.error?.message ??
            'Unable to provision Knowledge Space.',
        );
      }
      setOpen(false);
      setForm({ status: 'draft' });
      await load();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };
  const remove = async () => {
    if (!pending) return;
    const id = pending.id;
    try {
      await api(kind, 'deleteOne', { filter: { id: integerId(id) } });
      setRows((current) =>
        current.filter((row) => String(row.id) !== String(id)),
      );
      setPending(null);
    } catch (e) {
      setPending(null);
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  return {
    rows: filtered,
    names,
    form,
    setForm,
    detail,
    setDetail,
    editing,
    open,
    setOpen,
    pending,
    setPending,
    query,
    setQuery,
    error,
    formError,
    saving,
    create,
    edit,
    save,
    remove,
    parents,
    parent,
    canCreate: allowed('create'),
    canEdit: allowed('update'),
    canDelete: allowed('delete'),
  };
}
function Page({ kind }: { kind: 'organizations' | 'brands' | 'campuses' }) {
  const p = usePage(kind);
  const title = kind[0].toUpperCase() + kind.slice(1);
  const singular =
    kind === 'organizations'
      ? 'Organization'
      : kind === 'brands'
        ? 'Brand'
        : 'Campus';
  const columns =
    kind === 'organizations'
      ? ['code', 'name', 'status']
      : kind === 'brands'
        ? ['code', 'name', 'organizationId', 'status']
        : ['code', 'name', 'brandId', 'organizationId', 'status'];
  return (
    <>
      <Shell
        title={title}
        query={p.query}
        setQuery={p.setQuery}
        onCreate={p.canCreate ? p.create : undefined}
      >
        {p.error && (
          <p role='alert' className='text-sm text-destructive'>
            {p.error}
          </p>
        )}
        <Grid
          rows={p.rows}
          columns={columns}
          names={p.names}
          onView={p.setDetail}
          onEdit={p.edit}
          onDelete={p.setPending}
          canEdit={p.canEdit}
          canDelete={p.canDelete}
        />
      </Shell>
      <Editor
        open={p.open}
        setOpen={p.setOpen}
        title={singular}
        form={p.form}
        setForm={p.setForm}
        parents={p.parents}
        parent={kind === 'organizations' ? undefined : p.parent}
        campus={kind === 'campuses'}
        edit={p.editing}
        save={p.save}
        error={p.formError}
        saving={p.saving}
      />
      <Detail row={p.detail} names={p.names} close={() => p.setDetail(null)} />
      <AlertDialog
        open={Boolean(p.pending)}
        onOpenChange={(open) => !open && p.setPending(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {singular}?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. Child records may prevent deletion.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => p.setPending(null)}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction variant='destructive' onClick={p.remove}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
function OrganizationPage() {
  return <Page kind='organizations' />;
}
function BrandsPage() {
  return <Page kind='brands' />;
}
function CampusesPage() {
  return <Page kind='campuses' />;
}
export { OrganizationPage, BrandsPage, CampusesPage };

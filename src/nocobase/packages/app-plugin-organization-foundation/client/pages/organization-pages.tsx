import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '../../../../client/components/ui/button.js';
import { Input } from '../../../../client/components/ui/input.js';

type RecordValue = Record<string, unknown>;
const api = (name: string, action: string, body: RecordValue = {}) =>
  fetch(`/main/api/${name}/${action}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(async (r) => {
    const value = await r.json();
    if (!r.ok) throw new Error(value?.error?.message ?? `Request failed (${r.status})`);
    return value.data;
  });

function PageShell({ title, children }: { title: string; children: ReactNode }) {
  return <main className='mx-auto max-w-6xl space-y-4 p-6'><h1 className='text-2xl font-semibold'>{title}</h1>{children}</main>;
}

function Table({ rows, columns }: { rows: RecordValue[]; columns: string[] }) {
  return <div className='overflow-auto rounded-lg border'><table className='w-full text-sm'><thead><tr>{columns.map((c) => <th className='border-b p-2 text-left font-medium' key={c}>{c}</th>)}</tr></thead><tbody>{rows.map((row, i) => <tr key={String(row.id ?? i)}>{columns.map((c) => <td className='border-b p-2' key={c}>{String(row[c] ?? '')}</td>)}</tr>)}</tbody></table></div>;
}

function OrganizationPage() {
  const [rows, setRows] = useState<RecordValue[]>([]); const [code, setCode] = useState(''); const [name, setName] = useState(''); const [error, setError] = useState('');
  const load = () => api('organizations', 'findMany').then(setRows).catch((e) => setError(e.message)); useEffect(() => { void load(); }, []);
  const create = () => api('organizations', 'createOne', { values: { code, name, status: 'draft' } }).then(() => { setCode(''); setName(''); load(); }).catch((e) => setError(e.message));
  return <PageShell title='Organizations'><div className='flex gap-2'><Input aria-label='Organization code' placeholder='Code' value={code} onChange={(e) => setCode(e.target.value)} /><Input aria-label='Organization name' placeholder='Name' value={name} onChange={(e) => setName(e.target.value)} /><Button onClick={create}>Create</Button></div>{error && <p role='alert'>{error}</p>}<Table rows={rows} columns={['code', 'name', 'status']} /></PageShell>;
}

function ChildPage({ kind }: { kind: 'brands' | 'campuses' }) {
  const isBrand = kind === 'brands'; const [rows, setRows] = useState<RecordValue[]>([]); const [parents, setParents] = useState<RecordValue[]>([]); const [parentId, setParentId] = useState(''); const [code, setCode] = useState(''); const [name, setName] = useState(''); const [error, setError] = useState('');
  const load = () => api(kind, 'findMany').then(setRows).catch((e) => setError(e.message)); useEffect(() => { void load(); void api(isBrand ? 'organizations' : 'brands', 'findMany').then(setParents).catch((e) => setError(e.message)); }, []);
  const create = () => api(kind, 'createOne', { values: { [isBrand ? 'organizationId' : 'brandId']: Number(parentId), code, name, status: 'draft' } }).then(() => { setCode(''); setName(''); load(); }).catch((e) => setError(e.message));
  return <PageShell title={isBrand ? 'Brands' : 'Campuses'}><div className='flex flex-wrap gap-2'><select aria-label={isBrand ? 'Organization' : 'Brand'} className='h-8 rounded-lg border px-2' value={parentId} onChange={(e) => setParentId(e.target.value)}><option value=''>Select {isBrand ? 'Organization' : 'Brand'}</option>{parents.map((p) => <option key={String(p.id)} value={String(p.id)}>{String(p.code)} — {String(p.name)}</option>)}</select><Input aria-label='Code' placeholder='Code' value={code} onChange={(e) => setCode(e.target.value)} /><Input aria-label='Name' placeholder='Name' value={name} onChange={(e) => setName(e.target.value)} /><Button onClick={create}>Create</Button></div>{error && <p role='alert'>{error}</p>}<Table rows={rows} columns={isBrand ? ['code', 'name', 'organizationId', 'status'] : ['code', 'name', 'brandId', 'address', 'status']} /></PageShell>;
}

function BrandsPage() { return <ChildPage kind='brands' />; }
function CampusesPage() { return <ChildPage kind='campuses' />; }
export { OrganizationPage, BrandsPage, CampusesPage };

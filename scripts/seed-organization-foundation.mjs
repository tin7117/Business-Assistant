import fs from 'node:fs/promises';

const base = process.argv[2] ?? 'http://127.0.0.1:13021/main/api';
const seed = JSON.parse(await fs.readFile(new URL('../seeds/organization-foundation.json', import.meta.url)));

async function call(collection, action, body) {
  const response = await fetch(`${base}/${collection}/${action}`, {
    method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(`${collection}/${action}: ${response.status} ${JSON.stringify(result)}`);
  return result.data;
}
async function find(collection, code) {
  const result = await call(collection, 'findMany', {filter: {code}, limit: 2});
  return result[0] ?? null;
}
async function upsert(collection, values) {
  const current = await find(collection, values.code);
  if (current) return {record: current, created: false};
  return {record: (await call(collection, 'createOne', {values})).record, created: true};
}

for (const organization of seed.organizations) await upsert('organizations', organization);
for (const brand of seed.brands) {
  const organization = await find('organizations', brand.organization_code);
  if (!organization) throw new Error(`Missing organization ${brand.organization_code}`);
  const {organization_code, ...values} = brand;
  await upsert('brands', {...values, organizationId: organization.id});
}
for (const campus of seed.campuses) {
  const brand = await find('brands', campus.brand_code);
  if (!brand) throw new Error(`Missing brand ${campus.brand_code}`);
  const {brand_code, ...values} = campus;
  await upsert('campuses', {...values, brandId: brand.id});
}
const counts = {};
for (const collection of ['organizations', 'brands', 'campuses']) counts[collection] = await call(collection, 'count', {});
console.log(JSON.stringify({base, counts}));

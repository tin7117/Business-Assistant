import playwright from '/mnt/nvme/projects/nocobase-dev/node_modules/playwright/index.js';
const { chromium } = playwright;

const base = process.argv[2] ?? 'http://127.0.0.1:13024/main';
const browser = await chromium.launch({ headless: true, executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.goto(`${base}/login`, { waitUntil: 'domcontentloaded' });
const login = await page.evaluate(async ({ base, password }) => {
  const response = await fetch(`${base}/api/auth/sign-in/username`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'validation_admin', password }) });
  return { ok: response.ok, status: response.status };
}, { base, password: process.env.GATE4_ADMIN_PASSWORD ?? '' });
if (!login.ok) throw new Error(`official sign-in failed: ${login.status}`);
const results = {};
for (const [path, expected] of [['organizations', 'BUSY_BEES'], ['brands', 'SMALL_WONDER'], ['campuses', 'BINH_THANH']]) {
  await page.goto(`${base}/${path}`, { waitUntil: 'networkidle' });
  results[path] = { title: await page.locator('h1').first().textContent(), hasExpected: (await page.locator('body').textContent()).includes(expected) };
}
await page.goto(`${base}/organizations`, { waitUntil: 'networkidle' });
await page.getByLabel('Organization code').fill('BROWSER_ORG');
await page.getByLabel('Organization name').fill('Browser Organization');
await page.getByRole('button', { name: 'Create' }).click();
await page.reload({ waitUntil: 'networkidle' });
results.organizationCreate = (await page.locator('body').textContent()).includes('BROWSER_ORG');

await page.goto(`${base}/brands`, { waitUntil: 'networkidle' });
await page.getByLabel('Organization').selectOption({ index: 1 });
await page.getByLabel('Code').fill('BROWSER_BRAND');
await page.getByLabel('Name').fill('Browser Brand');
await page.getByRole('button', { name: 'Create' }).click();
await page.reload({ waitUntil: 'networkidle' });
results.brandCreateAndParent = (await page.locator('body').textContent()).includes('BROWSER_BRAND');

await page.goto(`${base}/campuses`, { waitUntil: 'networkidle' });
await page.getByLabel('Brand').selectOption({ index: 1 });
await page.getByLabel('Code').fill('BROWSER_CAMPUS');
await page.getByLabel('Name').fill('Browser Campus');
await page.getByRole('button', { name: 'Create' }).click();
await page.reload({ waitUntil: 'networkidle' });
results.campusCreateAndParent = (await page.locator('body').textContent()).includes('BROWSER_CAMPUS');
console.log(JSON.stringify(results));
await browser.close();

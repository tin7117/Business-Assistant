import playwright from '/mnt/nvme/projects/nocobase-dev/node_modules/playwright/index.js';
const { chromium } = playwright;

const base = process.argv[2] ?? 'http://127.0.0.1:13024/main';
const browser = await chromium.launch({ headless: true, executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.goto(`${base}/login`, { waitUntil: 'networkidle' });
const inputs = page.locator('input');
console.log('login-inputs', await inputs.evaluateAll((nodes) => nodes.map((n) => ({name: n.name, type: n.type, placeholder: n.placeholder, autocomplete: n.autocomplete}))));
if (await inputs.count() >= 2) {
  await inputs.nth(0).fill(process.env.GATE4_ADMIN_EMAIL ?? 'validation@example.invalid');
  await inputs.nth(1).fill(process.env.GATE4_ADMIN_PASSWORD ?? '');
  await page.getByRole('button', { name: /sign in|log in|login/i }).click();
  await page.waitForLoadState('networkidle');
  console.log('after-login', page.url(), (await page.locator('body').textContent()).slice(0, 240));
}
const results = {};
for (const [path, expected] of [['organizations', 'BUSY_BEES'], ['brands', 'SMALL_WONDER'], ['campuses', 'BINH_THANH']]) {
  await page.goto(`${base}/${path}`, { waitUntil: 'networkidle' });
  results[path] = { title: await page.locator('h1').first().textContent(), hasExpected: (await page.locator('body').textContent()).includes(expected) };
}
console.log(JSON.stringify(results));
await browser.close();

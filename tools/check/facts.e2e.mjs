import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const page = await browser.newPage({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', async route => {
    const url = new URL(route.request().url()), path = resolve(root, '.' + url.pathname);
    if (url.origin !== 'https://warmth.test' || !path.startsWith(resolve(root) + sep)) return route.abort();
    if (url.pathname === '/index.app.js') {
      const source = await readFile(path, 'utf8');
      return route.fulfill({ contentType: 'text/javascript', body: source + '\nwindow.factProbe = { extract: lmA, prompt: QJ };' });
    }
    try { await route.fulfill({ path }); } catch { await route.abort(); }
  });
  await page.addInitScript(() => {
    Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get: () => ({}), set() {} });
    if (top !== window) return;
    for (const key of ['warmth.intro.v2', 'warmth.intro.seen', 'warmth.guide.offer.v1', 'warmth.beta.welcome.v1']) localStorage.setItem(key, '1');
    localStorage.setItem('warmth.create.auto', 'off');
    localStorage.setItem('yowen_session', JSON.stringify({ id: 'test', login: 'tester', nick: '測試' }));
    sessionStorage.setItem('warmth.intro.session', '1');
  });
  await page.goto('https://warmth.test/index.html?from=intro');
  await page.waitForFunction(() => window.__yuwenLocal && window.WarmthOS && window.YWCharGone);

  await page.waitForFunction(() => window.YWVecMem?._app() && window.factProbe);
  const result = await page.evaluate(async () => {
    const app = YWVecMem._app();
    const write = value => fetch('/api/facts/location', {
      method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ value })
    }).then(r => r.json());
    const first = await write('高雄');
    factProbe.extract(app, { location: '台北', job: '翻譯員' });
    const pending = await (await fetch('/api/facts')).json();
    const prompt = factProbe.prompt(app);
    await fetch('/api/facts/job?suggestion=1', { method: 'DELETE' });
    const dismissed = await (await fetch('/api/facts')).json();
    return { first, pending, prompt, dismissed };
  });
  const current = result.pending.find(r => r.slot === 'location');
  assert.equal(current.value, '高雄');
  assert.equal(current.updatedAt, result.first[0].updatedAt);
  assert.equal(current.suggestion, '台北');
  assert.match(result.prompt, /高雄/);
  assert.doesNotMatch(result.prompt, /台北|翻譯員/);
  assert.equal(result.dismissed.length, 1);
  await page.evaluate(async () => {
    const created = await fetch('/api/characters', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: '小澄', data: { age: 24, persona: '咖啡店店員' } })
    }).then(r => r.json());
    sessionStorage.setItem('warmth.memory.char', created.character.id);
    WarmthOS.nav('Memory.html', {});
  });
  const frame = page.frameLocator('iframe[src*="Memory.html"]').first();
  await frame.locator('body').waitFor();
  const memory = page.frames().find(f => f.url().includes('/os/Memory.html'));
  await memory.waitForFunction(() => window.MM?.S.ch);
  await memory.evaluate(() => MM.go('control', false));
  await frame.locator('[data-m="fact"][data-v="location"]').click();
  await frame.getByRole('button', { name: '填入建議' }).click();
  assert.match(await page.evaluate(() => factProbe.prompt(YWVecMem._app())), /高雄/);
  await frame.locator('[data-m="fact-save"]').click();
  await page.waitForFunction(() => factProbe.prompt(YWVecMem._app())?.includes('台北'));
  const saved = await page.evaluate(async () => (await (await fetch('/api/facts')).json())[0]);
  assert.equal(saved.history[0].value, '高雄');
  assert.equal(saved.suggestion, undefined);
  assert.deepEqual(errors, []);
  console.log('聊天建議隔離、略過、確認、提示詞及變更歷史通過');
} finally {
  await browser.close();
}

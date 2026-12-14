import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const source = await readFile(new URL('../../yowen-id.js', import.meta.url), 'utf8');
  await page.route('**/*', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }));
  await page.addInitScript(() => {
    window.first = { id: 'a', login: 'a@example.test' };
    window.second = { id: 'b', login: 'b@example.test' };
    window.events = [];
    document.addEventListener('yowen:authenticated', e => events.push(e.detail.id));
    window.YOWEN_AUTH_CONFIG = { provider: 'supabase' };
    let calls = 0;
    window.YowenSupabaseAuth = { create: () => ({
      subscribe: async callback => { window.notifyAuth = callback; },
      restore: async () => {
        if (!calls++) return { ...first, offline: true, reason: 'server' };
        return new Promise((resolve, reject) => {
          window.finish = resolve;
          window.expire = () => reject({ kind: 'session' });
        });
      }
    }) };
  });
  for (const scenario of ['success', 'empty', 'expired', 'logout', 'newAccount', 'sameAccount']) {
    await page.goto('https://warmth.test/');
    await page.addScriptTag({ content: source });
    await page.evaluate(() => YowenID.ready());
    assert.match(await page.locator('.yid-banner').innerText(), /登入服務暫時無法使用/);
    await page.locator('[data-yb="retry"]').click();
    const result = await page.evaluate(async scenario => {
      const pending = YowenID.retry();
      if (scenario === 'logout') notifyAuth('SIGNED_OUT', null);
      else if (['success', 'empty', 'expired'].includes(scenario)) notifyAuth('SIGNED_IN', second);
      if (scenario === 'expired') expire();
      else finish(scenario === 'empty' ? null : scenario === 'newAccount' ? second : first);
      await pending;
      return [YowenID.session().id || null, YowenID.status().expired, events];
    }, scenario);
    if (scenario === 'logout') assert.deepEqual(result, [null, true, ['a']]);
    else if (scenario === 'sameAccount') assert.deepEqual(result, ['a', false, ['a']]);
    else assert.deepEqual(result, ['b', false, ['a', 'b']]);
    console.log('登入重試通過', scenario);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}

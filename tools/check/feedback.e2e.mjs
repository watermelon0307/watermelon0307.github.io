import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const html = await readFile(new URL('../../os/Feedback.html', import.meta.url), 'utf8');
  await page.route('**/*', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/os/Feedback.html') return route.fulfill({ contentType: 'text/html', body: html });
    if (path === '/os/feedback.js' || path === '/yw-diag.js') return route.fulfill({
      contentType: 'text/javascript', body: await readFile(new URL('../..' + path, import.meta.url))
    });
    return route.abort();
  });
  await page.addInitScript(() => {
    window.sent = [];
    window.YWOfficial = { base: 'fixture', signedIn: true, feedback: async data => sent.push(data), myFeedback: async () => ({ list: [] }) };
    window.YWDiag = { pageName: p => p === 'Main' ? p : '', snapshot: async () => {
      if (window.fail) throw new Error('fixture');
      return { build: 'test' };
    } };
  });
  await page.goto('https://warmth.test/os/Feedback.html#from=Main');
  const toggle = page.locator('[data-f=diag]'), send = page.locator('[data-f=send]');
  const body = page.locator('#fbbody'), again = page.locator('[data-f=again]');
  for (const enabled of [false, true, false]) {
    assert.equal(await toggle.getAttribute('aria-checked'), 'false');
    await body.fill('測試回報內容');
    await page.locator('#fbdet summary').click();
    await page.locator('#fbpre').filter({ hasText: 'test' }).waitFor();
    if (enabled) await toggle.click();
    await send.click();
    await again.waitFor();
    const payload = await page.evaluate(() => sent.at(-1));
    assert.deepEqual(payload.diag, enabled ? { build: 'test', from: 'Main' } : null);
    assert.equal(payload.page, enabled ? 'Main' : '');
    await again.click();
  }
  await page.evaluate(() => { window.fail = true; });
  await body.fill('保留測試文字');
  await toggle.click();
  await send.click();
  await page.locator('#fbtoast').filter({ hasText: '無法讀取診斷資訊' }).waitFor();
  assert.equal(await body.inputValue(), '保留測試文字');
  assert.equal(await page.evaluate(() => sent.length), 3);
  await toggle.click();
  await send.click();
  await again.waitFor();
  assert.equal(await page.evaluate(() => sent.at(-1).diag), null);
  assert.deepEqual(errors, []);
  console.log('回報預覽、逐次同意、診斷失敗保留文字與關閉後重試通過');
} finally {
  await browser.close();
}

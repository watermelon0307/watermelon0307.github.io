import { respondDialog } from './respond-dialog.mjs';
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
    if (path === '/os/bridge.js' || path === '/os/feedback.js' || path === '/yw-diag.js') return route.fulfill({
      contentType: 'text/javascript', body: await readFile(new URL('../..' + path, import.meta.url))
    });
    return route.abort();
  });
  await page.addInitScript(() => {
    window.sent = [];
    window.YWOfficial = { base: 'fixture', accountId: 'a', signedIn: true, feedback: async data => sent.push(data), myFeedback: async () => ({ list: [] }) };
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
  await again.click();
  const result = await page.evaluate(async () => {
    const key = 'warmth.feedback.queue.a';
    const rows = [{ body: 'first' }, { body: 'second', diag: { legacy: 'private' }, page: 'Main' }];
    localStorage.setItem(key, JSON.stringify(rows));
    const calls = [];
    YWOfficial.feedback = async item => {
      calls.push(item);
      if (item.body === 'first') throw new Error('fixture');
      localStorage.setItem(key, JSON.stringify([...JSON.parse(localStorage.getItem(key)), { body: 'third' }]));
    };
    await Promise.all([__fb.flush(), __fb.flush()]);
    return { calls, remaining: JSON.parse(localStorage.getItem(key)) };
  });
  assert.deepEqual(result.calls.map(item => item.body), ['first', 'second']);
  assert.match(result.calls[0].requestId, /^[a-f0-9]{32}$/);
  assert.equal(result.calls[0].requestId, result.remaining[0].requestId);
  assert.notEqual(result.calls[0].requestId, result.calls[1].requestId);
  assert.equal(result.calls[1].diag, null);
  assert.equal(result.calls[1].page, '');
  assert.deepEqual(result.remaining.map(item => item.body), ['first', 'third']);
  await page.evaluate(() => {
    YWOfficial.signedIn = false;
    localStorage.setItem('warmth.feedback.queue.a', JSON.stringify(Array.from({ length: 10 }, (_, i) => ({ body: String(i) }))));
  });
  await body.fill('滿載時保留原文');
  await send.click();
  await page.locator('#fbtoast').filter({ hasText: '無法儲存' }).waitFor();
  assert.equal(await body.inputValue(), '滿載時保留原文');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('warmth.feedback.queue.a'))[0].body), '0');
  console.log('部分補送、並行補送、舊診斷移除、新增待送與滿載保留通過');
  await page.evaluate(() => {
    localStorage.setItem('warmth.feedback.queue', JSON.stringify([{ body: 'legacy' }]));
    localStorage.setItem('warmth.feedback.queue.b', JSON.stringify([{ body: 'private' }]));
    YWOfficial.signedIn = true;
    YWOfficial.accountId = 'b';
  });
  assert.equal(await page.evaluate(() => __fb.flush()), 0);
  await page.evaluate(() => localStorage.removeItem('warmth.feedback.queue.a'));
  await page.reload();
  await page.evaluate(() => __fb.flush());
  assert.equal(await page.evaluate(() => sent.length), 0);
  await page.evaluate(() => __fb.setTab('mine'));
  await respondDialog(page, () => page.locator('[data-f=adopt]').click(), false);
  assert.equal(await page.evaluate(() => sent.length), 0);
  await respondDialog(page, () => page.locator('[data-f=adopt]').click());
  await page.waitForFunction(() => sent.length === 1);
  assert.equal(await page.evaluate(() => sent[0].body), 'legacy');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('warmth.feedback.queue.b'))[0].body), 'private');
  console.log('切換帳號停止補送，未綁定紀錄需確認，其他帳號資料保留');
  assert.deepEqual(errors, []);
  console.log('回報預覽、逐次同意、診斷失敗保留文字與關閉後重試通過');
} finally {
  await browser.close();
}

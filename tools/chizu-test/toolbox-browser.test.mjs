// 工具箱：每一格都打得開；金鑰不外流；跑太久會停；離開那頁也會響
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

const go = (page, h) => page.evaluate((x) => import('/chizu/core/router.mjs').then((m) => m.go(x)), h);
const tool = (page, name, args) => page.evaluate(([n, a]) => import('/chizu/core/registry.mjs').then((m) => m.runTool(n, a, { source: 'user' }).catch((e) => ({ ok: false, message: e.message }))), [name, args]);
test('工具箱', { timeout: 200000 }, (t) => withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', path: '/chizu/#/toolbox' }); await page.waitForSelector('.tb-grid');
  await t.test('每一格都打得開、手機上不會左右超出', async () => {
    const ids = await page.evaluate(async () => (await import('/chizu/modules/toolbox/list.mjs')).ITEMS.filter((i) => i.load).map((i) => i.id)); assert.ok(ids.length >= 24);
    for (const id of ids) { await go(page, '#/toolbox/' + id); await page.waitForSelector('.tb .cz-pb > *:not(.tb-wait)'); await page.waitForTimeout(90); assert.deepEqual(await overflow(page), [], id); assert.deepEqual(page.errors, [], id); }
  });
  await t.test('最近用過的排在前面，找得到、釘得住', async () => {
    await go(page, '#/toolbox/qr'); await page.locator('[aria-label*="釘"]').first().click(); await go(page, '#/toolbox'); await page.waitForSelector('.tb-grid'); assert.match(await page.locator('.tb-grid').first().innerText(), /QR/); await page.fill('.tb input', '字數'); await page.waitForFunction(() => document.querySelector('.tb').innerText.includes('文字整理')); await page.fill('.tb input', '');
  });
  await t.test('正規表示式跑太久會停下來，畫面沒有卡死', async () => {
    const t0 = Date.now(), r = await tool(page, 'test_regex', { pattern: '^(a+)+$', text: 'a'.repeat(42) + '!' }); assert.equal(r.ok, false); assert.ok(Date.now() - t0 < 9000); const ok = await tool(page, 'test_regex', { pattern: '(\\d+)', text: '3 隻貓 12 隻狗' }); assert.equal(ok.ok, true); assert.match(JSON.stringify(ok), /12/);
  });
  await t.test('JSON、排程、QR 的工具', async () => {
    const j = await tool(page, 'format_json', { text: "{ a: 1, b: ['x',], }", to: 'yaml' }); assert.equal(j.ok, true); assert.match(JSON.stringify(j), /a: 1/); const c = await tool(page, 'build_cron', { text: '每週一早上 9 點' }); assert.match(JSON.stringify(c), /0 9 \* \* 1/); const q = await tool(page, 'make_qr', { text: 'https://example.com' }); assert.match(JSON.stringify(q), /<svg/);
  });
  await t.test('API：金鑰只送到指定的主機，畫面和紀錄都沒有內容', async () => {
    const got = []; await page.route('https://api.example.test/**', (r) => { if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } }); got.push(r.request().headers().authorization); return r.fulfill({ status: 201, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: '{"id":12,"echo":"tok-1234567890"}' }); });
    await page.evaluate(async () => { const { secrets } = await import('/chizu/core/secrets.mjs'); await secrets.set('測試金鑰', 'tok-1234567890', { hosts: ['api.example.test'] }); const { keep } = await import('/chizu/modules/toolbox/parts.mjs'); keep('api', { req: { method: 'POST', url: 'https://api.example.test/v1/a', headers: [{ name: 'Authorization', value: 'Bearer {{secret:測試金鑰}}' }], body: '{}' }, out: null }); });
    await go(page, '#/toolbox/api'); await page.click('.tb-url button[type=submit]'); await page.waitForFunction(() => document.querySelector('.tb').innerText.includes('201')); assert.deepEqual(got, ['Bearer tok-1234567890']); const seen = await page.evaluate(async () => JSON.stringify([(await import('/chizu/core/settings.mjs')).settings.peek('toolbox.api.past'), [...document.querySelectorAll('.tb textarea, .tb input')].map((e) => e.value)])); assert.ok(!seen.includes('tok-1234567890'), seen.slice(0, 300));
    const other = await page.evaluate(async () => { const { sendRequest } = await import('/chizu/modules/toolbox/items/api.mjs'); try { await sendRequest({ method: 'GET', url: 'https://other.example.test/', headers: [{ name: 'X', value: '{{secret:測試金鑰}}' }], body: '' }); return '送出去了'; } catch (e) { return '擋下：' + e.message; } }); assert.match(other, /^擋下/);
  });
  await t.test('圖片：縮小並轉檔，真的變小', async () => {
    const r = await page.evaluate(async () => { const { readImage, shrink } = await import('/chizu/modules/toolbox/logic/canvas.mjs'), c = document.createElement('canvas'); c.width = 1600; c.height = 1200; const g = c.getContext('2d'); for (let i = 0; i < 400; i++) { g.fillStyle = `hsl(${i * 7} 70% 60%)`; g.fillRect((i * 97) % 1600, (i * 61) % 1200, 180, 120); } const b = await new Promise((ok) => c.toBlob(ok, 'image/png')), p = await readImage(new File([b], 'a.png', { type: 'image/png' })), out = await shrink(p, { type: 'image/jpeg', quality: .7, max: 800 }), d = await createImageBitmap(out.blob || out); return { before: b.size, after: (out.blob || out).size, type: (out.blob || out).type, w: d.width, h: d.height }; }); assert.ok(r.after < r.before); assert.deepEqual([r.type, r.w, r.h], ['image/jpeg', 800, 600]);
  });
  await t.test('倒數：離開那一頁也會響', async () => {
    await page.evaluate(async () => { const { startTimer } = await import('/chizu/modules/toolbox/alarm.mjs'); startTimer(900, 900); }); await go(page, '#/today'); await page.waitForFunction(() => document.body.innerText.includes('時間到'), null, { timeout: 8000 });
  });
  assert.deepEqual(page.errors, []);
}));

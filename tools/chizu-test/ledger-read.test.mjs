// 拍收據：在這台裝置上讀出店名、日期、品項、總額，圖不送出去；電子發票的兩個 QR；記一筆時附照片，金額自己填好。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { rowsOf } from '../../chizu/modules/receipts/read.mjs';

const CLOCK = `(()=>{const R=Date,off=R.parse('2026-12-23T10:00:00+08:00')-R.now();class D extends R{constructor(...a){a.length?super(...a):super(R.now()+off)}static now(){return R.now()+off}}globalThis.Date=D})()`;
const LINES = [['巷口文具行'], ['統一編號 12345675'], ['2026/12/21 14:35'], ['方格筆記本', '85'], ['中性筆 0.5', '45'], ['紙膠帶', '60'], ['總計', '190'], ['現金 200', '找零 10']];
// 放在桌上、拍得有一點歪的收據；價錢靠右，離品名很遠
const photo = `async (lines) => { const c = document.createElement('canvas'); c.width = 760; c.height = 900; const g = c.getContext('2d'); g.fillStyle = '#6b5744'; g.fillRect(0, 0, 760, 900); g.translate(60, 30); g.rotate(.022); g.fillStyle = '#f4f2ec'; g.fillRect(0, 0, 620, 820); g.fillStyle = '#26221d'; g.font = '30px "Noto Sans CJK TC", "Noto Sans TC", sans-serif'; lines.forEach(([l, r], i) => { g.textAlign = 'left'; g.fillText(l, 46, 120 + i * 62); if (r) { g.textAlign = 'right'; g.fillText(r, 560, 120 + i * 62); } }); return c.toDataURL('image/jpeg', .9).split(',')[1]; }`;
const hex = (n) => n.toString(16).toUpperCase().padStart(8, '0'), left = (total, tail) => `AB1234567811512231234${hex(Math.round(total / 1.05))}${hex(total)}0000000012345678${'x'.repeat(22)}==:**********:${tail}`;
const codes = `async ([a, b]) => { const Q = await import('/chizu/modules/toolbox/logic/qr.mjs'), c = document.createElement('canvas'); c.width = 900; c.height = 700; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 900, 700); let x = 50; for (const t of [a, b]) { const cells = await Q.qrCells(t, 'L'), k = Math.floor(360 / cells.length); g.fillStyle = '#111'; cells.forEach((row, y) => row.forEach((on, i) => on && g.fillRect(x + i * k, 220 + y * k, k, k))); x += 430; } return c.toDataURL('image/png').split(',')[1]; }`;

test('品名和價錢被讀成兩塊時，高度差不多的併回同一行', () => { const L = (text, x, y, h = 30) => ({ text, box: { x, y, w: 80, h } }); assert.equal(rowsOf([L('方格筆記本', 40, 100), L('總計', 40, 160), L('85', 500, 106), L('190', 500, 164)]), '方格筆記本  85\n總計  190'); });

await withBrowser(async ({ open, url }) => {
  const page = await open({ size: 'phone', path: '/chizu/#/receipts', init: CLOCK }), $ = (s, o) => page.locator(s, o), away = []; page.on('request', (r) => { if (!/^(?:data|blob):/.test(r.url()) && !r.url().startsWith(url)) away.push(r.url()); });
  const go = async (h, wait) => { await page.evaluate(async (x) => (await import('/chizu/core/router.mjs')).go(x), h); await page.waitForSelector(wait); }, D = (fn) => page.evaluate(`(async () => { const D = await import('/chizu/modules/ledger/data.mjs'), R = await import('/chizu/modules/receipts/data.mjs'); return (${fn})({ D, R }); })()`);
  const give = async (click, b64) => { const w = page.waitForEvent('filechooser'); await click(); await (await w).setFiles({ name: 'IMG_0412.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(b64, 'base64') }); }, pick = (b64) => give(() => $('.rc-add button', { hasText: '選圖片' }).click(), b64), read = async () => { await page.waitForSelector('.rc-big img'); await page.waitForFunction(() => !document.querySelector('.rc-busy') && /讀到/.test(document.querySelector('.rc-form')?.innerText || ''), null, { timeout: 200000 }); };

  await test('拍一張就讀好，圖不會離開裝置；核對後才記成支出，用品項也找得到', async () => {
    await page.waitForSelector('.rc-add'); await pick(await page.evaluate(`(${photo})(${JSON.stringify(LINES)})`)); await read(); const r = await D(({ R }) => { const x = R.receipts()[0]; return [x.shop, x.date, x.total, x.items.map((i) => [i.name.replace(/\s/g, ''), i.price]), x.state, x.readBy]; });
    assert.deepEqual(r, ['巷口文具行', '2026-12-21', 190, [['方格筆記本', 85], ['中性筆0.5', 45], ['紙膠帶', 60]], 'new', 'text']); assert.equal(await D(({ D }) => D.entries().length), 0, '沒按之前不會自己記'); await $('.cz-pf .is-primary', { hasText: '190' }).click(); await page.waitForSelector('.rc-form .lg-row');
    assert.deepEqual(await D(({ D }) => { const e = D.entries()[0]; return [e.title, e.amount, e.date, e.category]; }), ['巷口文具行', 190, '2026-12-21', '學習']); assert.deepEqual(away, [], '讀圖沒有連到外面');
  });
  await test('電子發票的兩個 QR：金額與品項直接解出來', async () => {
    await go('#/receipts', '.rc-add'); await pick(await page.evaluate(`(${codes})(${JSON.stringify([left(250, '3:3:1:方格筆記本:1:85:中性筆:2:45'), '**:紙膠帶:1:75'])})`)); await read();
    assert.deepEqual(await D(({ R }) => { const x = R.receipts().find((r) => r.invoice); return [x.invoice, x.total, x.date, x.items.length, x.readBy]; }), ['AB-12345678', 250, '2026-12-23', 3, 'qr']);
  });
  await test('記一筆時附照片：金額與店名自己填好，收據一起留著', async () => {
    await go('#/ledger', '.lg-keys'); const pic = await page.evaluate(`(${photo})(${JSON.stringify([['青田小館'], ['2026/12/23 12:20'], ['紅燒牛肉麵', '180'], ['合計', '180']])})`); await $('.lg-tools button', { hasText: '收據' }).click(); await give(() => $('.cz-menu button', { hasText: '選圖片' }).click(), pic);
    await page.waitForFunction(() => document.querySelector('.lg-big b')?.innerText === '180', null, { timeout: 30000 }); assert.equal(await $('.lg-text input').inputValue(), '青田小館'); await $('.lg-key.is-ok').click(); await page.waitForSelector('.lg-just'); const e = await D(async ({ D, R }) => { await new Promise((r) => setTimeout(r, 400)); const x = D.latest(1)[0]; return [x.title, x.amount, !!x.receipt, R.receiptOf(x.receipt)?.files.length]; }); assert.deepEqual(e, ['青田小館', 180, true, 1]);
  });
  await test('沒有錯誤', () => assert.deepEqual(page.errors.filter((e) => !/(?:模組「|沒有放成功 )(?!ledger|receipts|subs)/.test(e)), []));
});

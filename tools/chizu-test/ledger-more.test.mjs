// 訂閱簿、收據箱、從餘溫帶進來、今日頁的小工具、改分類名稱：在瀏覽器裡實際操作。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

const CLOCK = `(()=>{const R=Date,off=R.parse('2026-12-23T10:00:00+08:00')-R.now();class D extends R{constructor(...a){a.length?super(...a):super(R.now()+off)}static now(){return R.now()+off}}globalThis.Date=D})()`;
await withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', path: '/chizu/#/subs', init: CLOCK }), $ = (s, o) => page.locator(s, o);
  const D = (fn, arg) => page.evaluate(`(async (arg) => { const D = await import('/chizu/modules/ledger/data.mjs'), S = await import('/chizu/modules/subs/data.mjs'), R = await import('/chizu/modules/receipts/data.mjs'), { store } = await import('/chizu/core/store.mjs'), { settings } = await import('/chizu/core/settings.mjs'); return (${fn})({ D, S, R, store, settings }, arg); })(${JSON.stringify(arg ?? null)})`);
  const go = async (h, wait) => { await page.evaluate(async (x) => (await import('/chizu/core/router.mjs')).go(x), h); await page.waitForSelector(wait); }, sees = (s, re) => page.waitForFunction(([s, re]) => new RegExp(re).test(document.querySelector(s)?.innerText || ''), [s, re]);

  await test('訂閱：填名字和金額就好；漲價看得出來；想取消有步驟，取消後不再算錢', async () => {
    await $('.cz-empty .is-primary').click(); await $('.sb-chips button', { hasText: 'Netflix' }).click(); await $('.cz-form input[inputmode="decimal"]').fill('390'); await $('.cz-form [type="submit"]').click(); await sees('.lg-hero', '390[\\s\\S]*一年 4,680 元');
    const s = await D(({ S }) => S.subs()[0].id); await D(({ S, store }, id) => { const r = store.peek(id); store.update(id, { prices: [{ from: '2026-06-01', amount: 390, cur: 'TWD' }] }); S.saveSub({ title: r.title, amount: 450 }, id); }, s); await sees('.cz-list', '漲了 60'); await $('.cz-row', { hasText: 'Netflix' }).click(); await sees('.sb-one', '漲了 60（15%）');
    await $('.sb-acts button', { hasText: '想取消' }).click(); await page.waitForSelector('.sb-quit'); assert.match(await $('.sb-quit a').getAttribute('href'), /^https:\/\//); await $('.sb-quit button', { hasText: '已經取消了' }).click(); await go('#/subs', '.lg-hero'); assert.equal((await $('.lg-total b').first().innerText()).trim(), '0'); await sees('.cz-pb', '已經停的[\\s\\S]*Netflix');
  });
  await test('收據：讀不出來就對著圖自己填，記成支出後兩邊連著改；保固算得出日期', async () => {
    await go('#/receipts', '.rc-add'); const png = await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = 300; c.height = 460; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 300, 460); return c.toDataURL('image/png').split(',')[1]; }), w = page.waitForEvent('filechooser'); await $('.rc-add button', { hasText: '選圖片' }).click(); await (await w).setFiles({ name: '收據.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
    await page.waitForSelector('.rc-big img'); await page.waitForFunction(() => !document.querySelector('.rc-busy')); const put = async (l, v) => { const i = $('.cz-field', { hasText: l }).first().locator('input').first(); await i.fill(v); await i.blur(); }; await put('店家', '寶雅'); await put('總額', '250'); await $('.cz-pf .is-primary', { hasText: '250' }).click(); await page.waitForSelector('.rc-form .lg-row');
    const e = await D(({ D }) => D.entries()[0]); assert.deepEqual([e.title, e.amount, e.category], ['寶雅', 250, '日用']); await put('總額', '260'); await page.waitForTimeout(100); const now = await D(({ R, store }, id) => { const x = store.get(id), r = R.receiptOf(x.receipt); return [x.amount, r.state, r.expenseId === id, r.files.length]; }, e.id); assert.deepEqual(now, [260, 'done', true, 1]);
    await $('.lg-chips button', { hasText: '1 年' }).click(); await sees('.rc-terms', '2027/12/23'); await go('#/receipts', '.rc-kept'); await sees('.rc-kept', '寶雅[\\s\\S]*保固到');
  });
  await test('從餘溫帶進來：先看再帶，第二次沒有新的，餘溫那邊一筆都沒動', async () => {
    const count = () => page.evaluate(() => new Promise((ok) => { const q = indexedDB.open('warmth-ledger'); q.onsuccess = () => { const g = q.result.transaction('tx').objectStore('tx').getAll(); g.onsuccess = () => { q.result.close(); ok(JSON.stringify(g.result)); }; }; }));
    await page.addScriptTag({ url: '/os/ledger-data.js' }); await page.evaluate(async () => { const L = window.LG.D; await L.ready; const at = Date.parse('2026-12-20T12:00:00+08:00'); L.addTx({ type: 'expense', amount: 95, cat: 'food', item: '鍋燒麵', at }); L.addTx({ type: 'income', amount: 3000, cat: 'salary', item: '家教', at }); L.addTx({ type: 'expense', amount: 1, cat: 'food', item: '展示', at, demo: true }); await new Promise((r) => setTimeout(r, 300)); });
    const before = await count(); await go('#/ledger/import', '.lg-imp'); await $('.cz-row', { hasText: '從餘溫帶進來' }).click(); await sees('.lg-imp', '2 筆可以帶進來'); await $('.lg-go2 .is-primary').click(); await page.waitForSelector('.lg-total'); const l = await D(({ D }) => D.entries().filter((e) => String(e.importKey).startsWith('warmth:')).map((e) => [e.title, e.type, e.amount, e.category, e.date]).sort()); assert.deepEqual(l, [['家教', 'in', 3000, '薪水', '2026-12-20'], ['鍋燒麵', 'out', 95, '餐飲', '2026-12-20']]);
    await go('#/ledger/import', '.lg-imp'); await $('.cz-row', { hasText: '從餘溫帶進來' }).click(); await sees('.lg-imp', '都帶進來過了'); assert.equal(await count(), before);
  });
  await test('改分類名稱，記過的帳一起改；今日頁的三個小工具有真的數字', async () => {
    await go('#/settings/ledger', '.lg-catset'); await page.click('[aria-label="餐飲的選項"]'); await $('.cz-menu >> text=改名稱').click(); await page.keyboard.press('Control+A'); await page.keyboard.type('吃的'); await page.keyboard.press('Enter'); await sees('.lg-catset', '吃的'); assert.deepEqual(await D(({ D }) => D.entries().filter((e) => e.title === '鍋燒麵').map((e) => e.category)), ['吃的']);
    await D(({ D }) => { D.setBudget('2026-12', { total: 1000, cats: {} }); D.record({ type: 'out', amount: 70, title: '早餐', category: '吃的', date: '2026-12-23' }); D.saveBill({ title: '房租', amount: 9000, category: '居家', cycle: 'month', next: '2026-12-28' }); }); await page.evaluate(async () => { const B = await import('/chizu/modules/today/board.mjs'); B.saveLayout(B.currentLayout().id, { items: ['today', 'budget', 'due'].map((x) => ({ id: 'ledger.' + x, size: 'm' })) }); });
    await go('#/today', '.lg-w'); await page.waitForFunction(() => document.querySelectorAll('.lg-w').length === 3); const t = (await $('.cz-page').first().innerText()).replace(/\s+/g, ' '); assert.match(t, /330 元/); assert.match(t, /還可以花/); assert.match(t, /房租/); assert.deepEqual(await overflow(page), []);
  });
  await test('沒有錯誤', () => assert.deepEqual(page.errors.filter((e) => !/模組「(?!ledger|receipts|subs)|404|status of 404/.test(e)), []));
});

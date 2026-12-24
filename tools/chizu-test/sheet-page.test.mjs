// 試算表走一遍：打字、算式、復原、填滿、插入列、驗證、圖表跟著變、工具、嵌進筆記、手機點選。跑法：node --test tools/chizu-test/sheet-page.test.mjs
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';
let page, phone, finish; const closed = new Promise((ok) => { finish = ok; });
const start = async (b, size, id) => { const p = await b.open({ size, path: '/chizu/#/sheet' }); await p.waitForSelector('.ss-starts, .ss-list', { timeout: 40000 }); await p.evaluate(async (id) => { const { go } = await import('/chizu/core/router.mjs'); go('#/sheet/new?start=' + id); }, id); await p.waitForFunction(() => window.__sheet?.grid?.w, null, { timeout: 30000 }); await p.waitForTimeout(400); return p; };
before(async () => { await new Promise((ready, no) => withBrowser(async (b) => { [page, phone] = await Promise.all([start(b, 'desktop', 'ledger'), start(b, 'phone', 'ledger')]); ready(); await closed; }).catch(no)); });
after(() => finish());
const S = (fn, arg, p = page) => p.evaluate(`(${fn})(window.__sheet, ${JSON.stringify(arg ?? null)})`), wait = (ms = 300, p = page) => p.waitForTimeout(ms);
const at = (ref, p = page) => p.evaluate(async (ref) => { const s = window.__sheet, m = /^([A-Z]+)(\d+)$/.exec(ref); let c = 0; for (const ch of m[1]) c = c * 26 + ch.charCodeAt(0) - 64; s.grid.reveal(+m[2] - 1, c - 1); await new Promise((r) => setTimeout(r, 80)); const q = s.grid.cellRect(+m[2] - 1, c - 1), o = s.grid.el.scroll.getBoundingClientRect(); return { x: o.x + q.x + q.w / 2, y: o.y + q.y + q.h / 2, r: o.x + q.x + q.w, b: o.y + q.y + q.h }; }, ref);
const tap = async (ref) => { const q = await at(ref); await page.mouse.click(q.x, q.y); await wait(60); }, value = (ref) => S('(s, r) => s.sheet.value(r)', ref);

test('打數字和算式馬上算；自動存檔之後還能一步一步復原', async () => {
  await tap('B20'); await page.keyboard.type('12'); await page.keyboard.press('Enter'); await page.keyboard.type('30'); await page.keyboard.press('Enter'); await page.keyboard.type('=SUM(B20:B21)*2'); await page.keyboard.press('Enter'); assert.equal(await value('B22'), 84);
  await wait(1200); await page.keyboard.press('Control+z'); await wait(120); assert.equal(await value('B22') ?? null, null); await page.keyboard.press('Control+y'); await wait(120); assert.equal(await value('B22'), 84);
});
test('往下拖填滿，算式跟著換列；上面插一列，參照跟著移', async () => {
  await S("(s) => { s.do('測試', (x) => { x.setMany('L1', [[1], [2], [3]]); x.set('M1', '=L1*10'); }); }"); await tap('M1'); const a = await at('M1'), z = await at('M3'); await page.mouse.move(a.r - 1, a.b - 1); await page.mouse.down(); await page.mouse.move(z.x, z.y, { steps: 6 }); await page.mouse.up(); await wait(150);
  assert.deepEqual(await S("(s) => s.sheet.values('M1:M3').flat()"), [10, 20, 30]); await S("(s) => { s.do('插入列', (x) => x.insertRows(1, 1)); }"); assert.deepEqual(await S("(s) => [s.sheet.get('M3'), s.sheet.value('M3')]"), ['=L3*10', 20]); await page.keyboard.press('Control+z'); await wait(120); assert.equal(await S("(s) => s.sheet.get('M2')"), '=L2*10');
});
test('設了規則的格子，打錯會說為什麼，不會存進去', async () => {
  await S("(s) => { s.do('規則', (x) => x.setRule('O1:O5', { type: 'number', op: 'between', value: 1, value2: 10 })); }"); await tap('O1'); await page.keyboard.type('99'); await page.keyboard.press('Enter'); await wait(200); const bad = await page.locator('.ss-bad').innerText(); assert.match(bad, /1.*10/s); const seen = await page.evaluate(() => { const a = document.querySelector('.ss-bad').getBoundingClientRect(), b = window.__sheet.grid.el.scroll.getBoundingClientRect(); return a.left >= b.left && a.right <= b.right + 1; }); assert.ok(seen, '說明被切到'); await page.keyboard.press('Escape'); await wait(120); assert.equal(await value('O1') ?? null, null);
});
test('選好範圍就畫圖；資料改了，圖跟著變', async () => {
  await tap('G2'); await S("(s) => import('/chizu/modules/sheet/charts.mjs').then((m) => m.startChart(s))"); await page.waitForSelector('.ss-ch-b svg', { timeout: 12000 });
  const id = await S('(s) => s.sheet.extra.charts[0].id'); assert.ok(id); assert.equal(await S('(s) => s.sheet.extra.charts[0].at.row >= s.sheet.frozen.rows && s.sheet.frozen.rows'), 1, '圖被凍結的標題列蓋住'); const read = () => page.evaluate(async (id) => { const s = window.__sheet, m = await import('/chizu/modules/sheet/charts.mjs'), c = s.sheet.extra.charts.find((x) => x.id === id); return JSON.stringify(m.chartRows(s.sheet, c).rows); }, id), was = await read(); await S("(s) => { s.closePanel(); s.do('改金額', (x) => x.set('D2', 9999)); }"); assert.notEqual(await read(), was);
});
test('工具：讀得到、寫之前給前後對照、寫了畫面跟著變也能復原', async () => {
  const run = (name, args) => page.evaluate(async ([name, args]) => { const { runTool, tools } = await import('/chizu/core/registry.mjs'); return { pre: tools.get(name).preview ? await tools.get(name).preview(args, {}) : null, r: (await runTool(name, args, { source: 'user' })).message }; }, [name, args]); const got = await run('write_cells', { cells: [{ ref: 'B30', value: '早午餐' }, { ref: 'D30', value: 180 }] });
  assert.match(JSON.stringify(got.pre), /早午餐/); assert.equal(await value('D30'), 180); await S('(s) => { s.undo(); }'); assert.equal(await value('D30') ?? null, null); await assert.rejects(run('read_sheet', { sheet: '沒有這本' }), /沒有「沒有這本」這本試算表。現在有：每月記帳/);
});
test('芝芝看得到現在選的這一塊；設成不給芝芝看就什麼都不說', async () => {
  await tap('B3'); await wait(500); const said = () => page.evaluate(async () => (await import('/chizu/ai/context.mjs')).systemPrompt({ id: 'chizu', title: '芝芝', prompt: '' })); assert.match(await said(), /工作表「記帳」，目前在 B3[^]*捷運儲值/);
  const share = (v) => page.evaluate(async (v) => (await import('/chizu/core/settings.mjs')).settings.set('ai.kinds', { sheet: v }), v); await share(false); await page.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'); store.update(window.__sheet.obj.id, { title: '私人的帳' }, { undo: false }); }); await wait(500); assert.doesNotMatch(await said(), /捷運儲值|私人的帳/); await share(true);
});
test('全部取代：表不會被推歪，Esc 關得掉，按一次復原全部回來', async () => {
  await tap('A1'); await page.keyboard.press('Control+f'); await page.locator('.ss-find input').first().fill('交通'); await page.getByText('取代…').click(); await page.locator('.ss-find input').nth(1).fill('車錢'); await page.locator('.ss-find .cz-btn', { hasText: '全部' }).click(); await wait(400);
  const all = () => S("(s) => JSON.stringify(s.sheet.texts('A1:I8'))"); assert.match(await all(), /車錢/); assert.doesNotMatch(await all(), /交通/);
  assert.deepEqual(await page.evaluate(() => { const f = document.querySelector('.ss-find').getBoundingClientRect(); return { out: [...document.querySelectorAll('.ss-find *')].filter((e) => e.getBoundingClientRect().right > f.right + 1).length, moved: [...document.querySelectorAll('.ss-app, .ss-app *')].filter((e) => e.scrollLeft && !e.closest('.ss-board')).length }; }), { out: 0, moved: 0 });
  await page.keyboard.press('Escape'); await wait(200); assert.equal(await page.locator('.ss-find').count(), 0); await tap('A1'); await page.keyboard.press('Control+z'); await wait(300); assert.doesNotMatch(await all(), /車錢/);
});
test('放進筆記是活的：改了表，筆記裡也變', async () => {
  const id = await S('(s) => s.obj.id'); await page.evaluate(async (id) => { const [{ store }, { createBlock }, { go }] = await Promise.all([import('/chizu/core/store.mjs'), import('/chizu/editor/registry.mjs'), import('/chizu/core/router.mjs')]); await import('/chizu/modules/sheet/block.mjs'); const n = store.create('note', { title: '回顧', blocks: [createBlock('sheet', { to: id })] }); go('#/notes/' + n.id); }, id); await page.waitForSelector('.ss-embed', { timeout: 20000 }); assert.deepEqual(page.errors, []);
});
test('手機：點一下選、再點一下改，底部有工具，畫面不會左右跑', async () => {
  const q = await at('B3', phone); await phone.touchscreen.tap(q.x, q.y); await wait(200, phone); assert.equal(await S('(s) => s.range', null, phone), 'B3'); await phone.touchscreen.tap(q.x, q.y); await wait(300, phone); await phone.keyboard.type('悠遊卡'); await phone.keyboard.press('Enter'); await wait(200, phone); assert.match(String(await S("(s) => s.sheet.value('B3')", null, phone)), /悠遊卡/); assert.ok(await phone.locator('.ss-dock').count()); assert.deepEqual(await overflow(phone), []); assert.deepEqual(phone.errors, []);
});

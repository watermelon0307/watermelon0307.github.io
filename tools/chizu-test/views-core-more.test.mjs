// 視圖裡比較少用、但一定要對的操作：看板上限／摺疊／橫向分組、表格摺疊與統計、一組條件、鎖定、批次移動、瀑布流、手指長按拖曳。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

let page, tablet, done, stop; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
before(async () => { await new Promise((ok, bad) => { done = withBrowser(async ({ open }) => { [page, tablet] = await Promise.all([open({ size: 'desktop', path: '/chizu/#/database' }), open({ size: 'tablet', path: '/chizu/#/database' })]); for (const p of [page, tablet]) await p.waitForFunction(() => document.documentElement.dataset.ready !== undefined); ok(); await new Promise((r) => { stop = r; }); }).catch(bad); }); });
after(async () => { stop?.(); await done; });

const OPTIONS = [{ id: 'a', name: '想做', color: 'gray' }, { id: 'b', name: '在做', color: 'cheese' }, { id: 'c', name: '做完', color: 'matcha', done: true }], KIND = [{ id: 'k1', name: '家裡', color: 'sky' }, { id: 'k2', name: '工作', color: 'peach' }];
const FIELDS = [{ id: 's', name: '狀態', type: 'status', options: OPTIONS }, { id: 'k', name: '分類', type: 'select', options: KIND }, { id: 'n', name: '數量', type: 'number' }, { id: 'x', name: '說明', type: 'longtext' }];
const rows = [{ title: '甲', s: 'a', k: 'k1', n: 3 }, { title: '乙', s: 'a', k: 'k2', n: 1, x: '一段說明，'.repeat(20) }, { title: '丙', s: 'b', k: 'k1', n: 2 }, { title: '丁', s: 'c', k: 'k2', n: 9, x: '短短的' }];
const make = async (p, type, view = {}, title = '測試', list = rows) => { const id = await p.evaluate(async ({ type, view, rows, FIELDS, title }) => { const { store, ready } = await import('/chizu/core/store.mjs'), { closeTop } = await import('/chizu/core/ui.mjs'); await ready; while (closeTop()); const c = store.create('collection', { title, fields: FIELDS, views: [{ id: 'v', type, name: '全部', sort: [], filter: { op: 'and', rules: [] }, show: ['s', 'k', 'n'], opts: {}, ...view }] }); store.tx('放資料', () => rows.forEach(({ title: t, ...props }, i) => store.create('record', { collectionId: c.id, title: t, order: (i + 1) * 1024, props }))); location.hash = '#/database/' + c.id; return c.id; }, { type, view, rows: list, FIELDS, title }); await p.waitForSelector('.vw-host'); await wait(500); return id; };
const recs = (p, id) => p.evaluate(async (id) => { const { store } = await import('/chizu/core/store.mjs'); return store.all('record').filter((r) => r.collectionId === id).sort((a, b) => a.order - b.order).map((r) => ({ ...r.props, name: r.title })); }, id);
const viewOf = (p, id) => p.evaluate(async (id) => (await import('/chizu/core/store.mjs')).store.peek(id).views[0], id), undo = (p) => p.evaluate(async () => (await import('/chizu/core/store.mjs')).store.undo());
const pick = async (p, name) => { await p.locator('.cz-menu').last().getByText(name, { exact: true }).click(); await wait(260); }, tool = (p, name) => p.locator('.vw-host').getByRole('button', { name, exact: true }), esc = async (p, n = 1) => { for (let i = 0; i < n; i++) { await p.keyboard.press('Escape'); await wait(240); } };

test('看板：上限超過會提醒、摺起來再展開、橫向分組', async () => {
  const id = await make(page, 'board', { group: 's' }), col = () => page.getByRole('button', { name: '「想做」的選項' });
  await col().click(); await wait(200); await pick(page, '設上限'); await page.locator('.cz-ask input').fill('1'); await page.keyboard.press('Enter'); await wait(350); assert.equal((await viewOf(page, id)).opts.limits.a, 1); assert.equal(await page.locator('.is-over-l').count(), 1);
  await col().click(); await wait(200); await pick(page, '摺起來'); assert.equal(await page.locator('.vw-bc.is-shut').count(), 1); await page.getByRole('button', { name: '展開「想做」' }).click(); await wait(250); assert.equal(await page.locator('.vw-bc.is-shut').count(), 0);
  await tool(page, '顯示').click(); await wait(250); await page.locator('.vw-panel').getByText('橫向分組').locator('xpath=following::button[1]').click(); await wait(250); await pick(page, '分類'); await esc(page, 2); assert.equal((await viewOf(page, id)).opts.lane, 'k'); assert.ok(await page.locator('.vw-bl').count() >= 2); assert.equal(await page.locator('.vw-card', { hasText: '甲' }).count(), 1);
});
test('表格：分組摺疊、底部統計從欄位選單開', async () => {
  const id = await make(page, 'table', { group: 's' }), n = () => page.locator('.vw-tb-b .vw-tr[data-k]').count(); assert.equal(await n(), 4); await page.locator('.vw-gh-b').first().click(); await wait(250); assert.equal(await n(), 2); await page.locator('.vw-gh-b').first().click(); await wait(250); assert.equal(await n(), 4);
  await page.locator('.vw-th', { hasText: '數量' }).locator('.vw-th-b').click(); await wait(250); await page.locator('.cz-menu').last().getByText('底部統計').click(); await wait(300); await pick(page, '加總'); assert.equal((await viewOf(page, id)).opts.stats.n, 'sum'); assert.match(await page.locator('.vw-tr.is-f').innerText(), /15/);
});
test('篩選：一組條件（且／或）放在裡面', async () => {
  const id = await make(page, 'table', { filter: { op: 'or', rules: [{ field: 'title', op: 'has', value: '丁' }, { op: 'and', rules: [{ field: 's', op: 'in', value: ['a'] }, { field: 'n', op: 'gt', value: 2 }] }] } }); assert.deepEqual(await page.locator('.vw-tb-b .vw-tr[data-k] .vw-tt b').allInnerTexts(), ['甲', '丁']);
  await tool(page, '篩選').click(); await wait(250); await page.getByRole('button', { name: '加一組條件' }).last().click(); await wait(250); assert.equal((await viewOf(page, id)).filter.rules.length, 3); await esc(page); assert.equal((await viewOf(page, id)).filter.rules.length, 2, '空的一組關掉面板就拿掉');
});
test('鎖定：版面不會被改到，資料還是可以改；按解鎖就好', async () => {
  const id = await make(page, 'table'); await tool(page, '更多').click(); await wait(250); await pick(page, '鎖定版面'); assert.equal((await viewOf(page, id)).locked, true); await page.locator('.vw-th', { hasText: '數量' }).locator('.vw-th-b').click(); await wait(250); await page.locator('.cz-menu').last().getByText(/小到大|由小到大|從小到大/).first().click(); await wait(300); assert.equal((await viewOf(page, id)).sort.length, 0);
  await page.getByRole('button', { name: '解鎖' }).click(); await wait(300); assert.equal((await viewOf(page, id)).locked, false);
});
test('批次移到另一個資料庫：同名欄位跟著走，一步復原', async () => {
  const other = await make(page, 'table', {}, '另一個', [{ title: '原本的', s: 'a', n: 1 }]), id = await make(page, 'table', {}, '這一個'), g = page.locator('.vw-tb-b .vw-gut'); await g.nth(0).hover(); await g.nth(0).click(); await g.nth(2).click(); await wait(250); await page.locator('.vw-batch').getByText('移動').click(); await wait(300); await pick(page, '另一個'); await wait(300); const ok = page.getByRole('button', { name: '還是移過去' }); if (await ok.count()) { await ok.click(); await wait(300); }
  assert.deepEqual((await recs(page, id)).map((r) => r.name), ['乙', '丁']); assert.deepEqual((await recs(page, other)).map((r) => [r.name, r.s, r.n]), [['原本的', 'a', 1], ['甲', 'a', 3], ['丙', 'b', 2]]); await undo(page); await wait(200); assert.equal((await recs(page, id)).length, 4);
});
test('瀑布流：高低不一、不重疊', async () => {
  await make(page, 'masonry'); const b = await page.locator('.vw-tile').evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); })); assert.equal(b.length, 4); assert.ok(new Set(b.map((r) => r[3] - r[1])).size > 1); for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) assert.ok(b[i][2] <= b[j][0] + 1 || b[j][2] <= b[i][0] + 1 || b[i][3] <= b[j][1] + 1 || b[j][3] <= b[i][1] + 1, `${i} 和 ${j} 疊在一起`);
});
test('平板：手指長按卡片拖到另一欄；沒按住就只是捲動', async () => {
  const id = await make(tablet, 'board', { group: 's' }), cdp = await tablet.context().newCDPSession(tablet), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const at = async (t) => { const r = await tablet.locator('.vw-card', { hasText: t }).boundingBox(); return [r.x + 50, r.y + 16, r]; }, slide = async (hold) => { const [x, y] = await at('甲'), [tx, , r] = await at('丙'), ty = r.y + r.height + 14; await touch('touchStart', x, y); await wait(hold); for (let i = 1; i <= 14; i++) { await touch('touchMove', x + ((tx - x) * i) / 14, y + ((ty - y) * i) / 14); await wait(16); } await wait(120); await touch('touchEnd'); await wait(600); };
  await slide(0); assert.equal((await recs(tablet, id)).find((r) => r.name === '甲').s, 'a', '滑過去不會搬走'); await tablet.evaluate(() => { document.querySelector('.vw-bd-s').scrollLeft = 0; }); await wait(300); await slide(650); assert.equal((await recs(tablet, id)).find((r) => r.name === '甲').s, 'b'); await undo(tablet);
});
test('整輪操作沒有錯誤訊息', () => { for (const p of [page, tablet]) assert.deepEqual(p.errors.filter((e) => !/editor\/blocks|Failed to load resource/.test(String(e))), []); });

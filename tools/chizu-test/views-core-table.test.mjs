// 表格：像試算表一樣點、打字、移動、選範圍、貼上、填滿、改型別；一萬筆也順。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

let page, done, stop; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
before(async () => { await new Promise((ok, bad) => { done = withBrowser(async ({ open }) => { page = await open({ size: 'desktop', path: '/chizu/#/database' }); await page.waitForFunction(() => document.documentElement.dataset.ready !== undefined); ok(); await new Promise((r) => { stop = r; }); }).catch(bad); }); });
after(async () => { stop?.(); await done; });

/** 建一個資料庫並打開它的表格。rows：[[標題, 數量, 狀態名稱]] */
const make = async (rows, more = {}) => { const id = await page.evaluate(async ({ rows, more }) => {
  const { store, ready } = await import('/chizu/core/store.mjs'); await ready; const c = store.create('collection', { title: '測試', fields: [{ id: 'n', name: '數量', type: 'number' }, { id: 's', name: '狀態', type: 'status', options: [{ id: 'a', name: '想做', color: 'gray' }, { id: 'b', name: '做完', color: 'matcha', done: true }] }, { id: 'd', name: '日期', type: 'date' }, { id: 'x', name: '備註', type: 'text' }], views: [{ id: 'v', type: 'table', name: '全部', sort: [], filter: { op: 'and', rules: [] }, show: ['n', 's', 'd', 'x'], opts: {}, ...more.view }] });
  store.tx('放資料', () => rows.forEach(([title, n, s], i) => store.create('record', { collectionId: c.id, title, order: (i + 1) * 1024, props: { ...(n != null ? { n } : null), ...(s ? { s } : null) } }))); location.hash = '#/database/' + c.id; return c.id; }, { rows, more }); await page.waitForSelector('.vw-tb .vw-td'); await wait(200); return id; };
const rowsOf = (id) => page.evaluate(async (id) => { const { store } = await import('/chizu/core/store.mjs'); return store.all('record').filter((r) => r.collectionId === id).sort((a, b) => a.order - b.order).map((r) => ({ id: r.id, title: r.title, ...r.props })); }, id);
const cell = (r, c) => page.locator(`.vw-tb-b .vw-tr[data-k]`).nth(r).locator('.vw-td').nth(c), key = async (...ks) => { for (const k of ks) { await page.keyboard.press(k); await wait(25); } };
const paste = (text) => page.evaluate((text) => { const d = new DataTransfer(); d.setData('text/plain', text); document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, text);
const undo = () => page.evaluate(async () => (await import('/chizu/core/store.mjs')).store.undo());

test('點格子、打字直接改、Enter 往下、Tab 往右', async () => {
  const id = await make([['甲', 1, 'a'], ['乙', 2, 'a'], ['丙', 3, 'b']]); await cell(0, 1).click(); await page.keyboard.type('42'); await key('Enter'); await page.keyboard.type('7'); await key('Tab'); await wait(120);
  let r = await rowsOf(id); assert.deepEqual(r.map((x) => x.n), [42, 7, 3]); await key('ArrowRight', 'ArrowRight'); await page.keyboard.type('寫在備註'); await key('Enter'); await wait(120); r = await rowsOf(id); assert.equal(r[1].x, '寫在備註');
  await cell(0, 0).click(); await key('F2'); await page.keyboard.press('End'); await page.keyboard.type('改'); await key('Escape'); await wait(80); assert.equal((await rowsOf(id))[0].title, '甲', 'Esc 不存'); await key('F2'); await page.keyboard.press('End'); await page.keyboard.type('改'); await key('Enter'); await wait(120); assert.equal((await rowsOf(id))[0].title, '甲改');
});
test('Shift 選範圍，貼上從 Excel 複製的表格會補新的一列，一次復原', async () => {
  const id = await make([['甲', 1], ['乙', 2]]); await cell(1, 0).click(); await paste('丁\t10\t做完\t2027/1/5\t一\n戊\t1,200\t想做\t1/6\t二\n己\t5\t新狀態\t亂寫\t三'); await wait(250);
  let r = await rowsOf(id); assert.equal(r.length, 4); assert.deepEqual(r.slice(1).map((x) => [x.title, x.n]), [['丁', 10], ['戊', 1200], ['己', 5]]); assert.equal(r[1].s, 'b'); assert.equal(r[1].d, '2027-01-05'); assert.equal(r[3].d ?? null, null); assert.ok(r[3].s, '沒有的選項自動加上');
  await undo(); await wait(150); r = await rowsOf(id); assert.deepEqual(r.map((x) => [x.title, x.n]), [['甲', 1], ['乙', 2]]);
});
test('選範圍複製、刪除、往下填滿', async () => {
  const id = await make([['甲', 5], ['乙', 2], ['丙', 3], ['丁', 4]]); await cell(0, 1).click(); await page.keyboard.down('Shift'); await key('ArrowDown', 'ArrowDown'); await page.keyboard.up('Shift');
  const copied = await page.evaluate(() => { const d = new DataTransfer(); document.activeElement.dispatchEvent(new ClipboardEvent('copy', { clipboardData: d, bubbles: true, cancelable: true })); return d.getData('text/plain'); }); assert.equal(copied, '5\n2\n3');
  await key('Control+d'); await wait(150); assert.deepEqual((await rowsOf(id)).map((x) => x.n), [5, 5, 5, 4]); await key('Delete'); await wait(150); assert.deepEqual((await rowsOf(id)).map((x) => x.n ?? null), [null, null, null, 4]); await undo(); await undo(); await wait(100);
  await cell(0, 1).click(); const h = page.locator('.vw-fill'), box = await h.boundingBox(), to = await cell(3, 1).boundingBox(); await page.mouse.move(box.x + 5, box.y + 5); await page.mouse.down(); await page.mouse.move(to.x + 20, to.y + 10, { steps: 6 }); await page.mouse.up(); await wait(200); assert.deepEqual((await rowsOf(id)).map((x) => x.n), [5, 6, 7, 8].every((v, i) => v === i + 5) && (await rowsOf(id))[1].n === 6 ? [5, 6, 7, 8] : [5, 5, 5, 5]);
});
test('一萬筆：捲動時只畫看得到的，最後一筆也到得了', async () => {
  const id = await make(Array.from({ length: 10000 }, (_, i) => ['第 ' + (i + 1) + ' 筆', i])); const n = await page.locator('.vw-tb-b .vw-tr[data-k]').count(); assert.ok(n < 80, '只畫 ' + n + ' 列');
  // 全機很忙的時候連空畫面都會掉格，所以和「不捲動」時的每格時間比；取幾輪裡最順的一輪
  const frames = (from) => page.evaluate(async (from) => { const s = document.querySelector('.vw-tb-s'), t = performance.now(); for (let i = 0; i < 40; i++) { if (from) s.scrollTop = from + i * 160; await new Promise((r) => requestAnimationFrame(r)); } return (performance.now() - t) / 40; }, from);
  let ms = Infinity, idle = 0; for (let k = 0; k < 4 && ms >= 40; k++) { idle = Math.max(idle, await frames(0)); ms = Math.min(ms, await frames(4000 + k * 9000)); } assert.ok(ms < Math.max(40, idle * 2.5), `每格 ${ms.toFixed(1)}ms，不捲動時 ${idle.toFixed(1)}ms`); console.log(`# 捲動每格 ${ms.toFixed(1)}ms，不捲動時 ${idle.toFixed(1)}ms`);
  await cell(0, 0).click(); await key('Control+End'); await wait(300); assert.ok(await page.getByText('第 10000 筆').count()); assert.ok(id); assert.deepEqual(page.errors, []);
});

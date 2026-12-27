// 手繪與新增：筆壓、螢光筆、停住修形狀、手繪箭頭、橡皮擦、套索、形狀／便利貼／文字工具。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { board, frames, calls, forget, node, selection, drag, click, pen } from './canvas-kit.test.mjs';

let open, stop, done;
before(async () => { await new Promise((ready) => { done = withBrowser(async (b) => { open = b.open; ready(); await new Promise((r) => { stop = r; }); }); }); });
after(async () => { stop(); await done; });

// 鏡頭放在這裡時，世界座標剛好等於畫面座標，測試比較好讀
const VIEW = { x: 720, y: 450, zoom: 1 };
const doc = (nodes = [], edges = [], view = VIEW) => ({ nodes, edges, view });
const box = (id, x, y, more = {}) => ({ id, type: 'shape', x, y, w: 120, h: 80, data: { shape: 'round', text: id }, ...more });
const nodes = (page) => page.evaluate(() => window.s.getDoc().nodes);
const edges = (page) => page.evaluate(() => window.s.getDoc().edges);
const tool = (page, name, opts) => page.evaluate(([n, o]) => window.s.setTool(n, o), [name, opts]);
const line = (x0, y0, x1, y1, n = 12) => Array.from({ length: n + 1 }, (_, i) => [x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n]);
const wobble = (pts, k = 1.4) => pts.map(([x, y], i) => [x + Math.sin(i * 1.7) * k, y + Math.cos(i * 2.3) * k]);
const circle = (cx, cy, rx, ry = rx, n = 40) => Array.from({ length: n + 1 }, (_, i) => [cx + Math.cos((i / n) * Math.PI * 2 - 1.2) * rx, cy + Math.sin((i / n) * Math.PI * 2 - 1.2) * ry]);
/** 用滑鼠照著點畫一筆；still：停住多久才放開 */
async function stroke(page, pts, { still = 0 } = {}) {
  await page.mouse.move(...pts[0]); await page.mouse.down();
  for (const p of pts.slice(1)) await page.mouse.move(...p);
  if (still) await page.waitForTimeout(still);
  await page.mouse.up(); await frames(page);
}
/** 畫布最上層與中層在某一欄（世界座標）有顏色的高度 */
const inkHeight = (page, x, y0, y1) => page.evaluate(([x, y0, y1]) => {
  let best = 0;
  for (const c of document.querySelectorAll('canvas.cv-sheet')) {
    const r = c.getBoundingClientRect();
    if (!r.width || c.style.display === 'none') continue;
    const k = c.width / r.width, d = c.getContext('2d').getImageData(Math.round((x - r.left) * k), Math.round((y0 - r.top) * k), 1, Math.round((y1 - y0) * k)).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) n += d[i] / 255;
    best = Math.max(best, n / k);
  }
  return best;
}, [x, y0, y1]);

test('筆：一筆一個節點，工具留著可以連續畫；點一下是一個點', async () => {
  const page = await board(open, { doc: doc() });
  await tool(page, 'pen', { size: 6, color: 'taro' });
  await stroke(page, wobble(line(200, 200, 420, 260, 30)));
  await stroke(page, [[500, 300]]);
  const got = await nodes(page);
  assert.equal(got.length, 2);
  assert.deepEqual([got[0].type, got[0].data.brush, got[0].style.color, got[0].style.size], ['ink', 'pen', 'taro', 6]);
  assert.ok(Math.abs(got[0].x - 197) < 3 && Math.abs(got[0].w - 226) < 6, '框包住整筆和粗細：' + JSON.stringify([got[0].x, got[0].w]));
  assert.ok(Math.abs(got[1].w - 6) < 0.1, '點一下就是一個筆尖大小的點');
  assert.equal(await page.evaluate(() => window.s.tool.name), 'pen');
  assert.equal((await calls(page, 'change')).length, 2);
  assert.ok((await inkHeight(page, 310, 200, 260)) > 2, '畫面上看得到');
  assert.deepEqual(page.errors, []);
});

test('觸控筆：用真正的筆壓，越用力越粗', async () => {
  const page = await board(open, { doc: doc() });
  await tool(page, 'pen', { size: 16 });
  const p = await pen(page), pts = line(200, 300, 600, 300, 40);
  await p.down(...pts[0], 0.08);
  for (let i = 1; i < pts.length; i++) await p.move(...pts[i], 0.08 + (0.9 * i) / pts.length);
  await p.up(...pts.at(-1)); await frames(page, 3);
  const [n] = await nodes(page), press = n.data.pts.filter((_, i) => i % 3 === 2);
  assert.ok(press[0] < 0.15 && press.at(-1) > 0.85, '筆壓有存下來：' + press.join(' '));
  const thin = await inkHeight(page, 250, 270, 330), thick = await inkHeight(page, 560, 270, 330);
  assert.ok(thick > thin * 1.7, `細的那頭 ${thin.toFixed(1)}，粗的那頭 ${thick.toFixed(1)}`);
});

test('用過觸控筆之後，手指改成平移，不會在紙上亂畫', async () => {
  const page = await board(open, { doc: doc(), size: 'tablet' });
  await page.evaluate(() => { window.s.setView({ x: 410, y: 590, zoom: 1 }); window.s.setTool('pen'); });
  const p = await pen(page), cdp = await page.context().newCDPSession(page), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const finger = async () => { await touch('touchStart', 300, 500); for (let i = 1; i <= 8; i++) await touch('touchMove', 300 + i * 10, 500); await touch('touchEnd'); await frames(page); };
  await finger();
  assert.equal((await nodes(page)).length, 1, '還沒用過筆：手指可以畫');
  await p.down(200, 200, 0.4); await p.move(260, 220, 0.4); await p.move(320, 200, 0.4); await p.up(320, 200); await frames(page);
  const x = await page.evaluate(() => window.s.view.x);
  await finger();
  assert.equal((await nodes(page)).length, 2, '用過筆：手指只平移');
  assert.ok((await page.evaluate(() => window.s.view.x)) < x - 60);
});

test('螢光筆：半透明、粗細一致，停住只會修成直線', async () => {
  const page = await board(open, { doc: doc() });
  await tool(page, 'pen', { brush: 'highlighter' });
  await stroke(page, wobble(line(200, 200, 500, 204, 30), 2));
  await stroke(page, wobble(line(200, 300, 500, 304, 30), 2), { still: 520 });
  const got = await nodes(page);
  assert.deepEqual(got.map((n) => [n.type, n.data.brush, n.style.color]), [['ink', 'highlighter', 'cheese'], ['ink', 'highlighter', 'cheese']]);
  assert.ok(got[0].data.pts.length > 6);
  assert.equal(got[1].data.pts.length, 6, '停住後變成兩個點的直線');
  const h = await inkHeight(page, 350, 270, 340);
  assert.ok(h > 22 * 0.3 && h < 22 * 0.5, '半透明：' + h);
});

test('畫完停住：圓變正圓、方變方形、直線變線段；沒停住就保留手繪', async () => {
  const page = await board(open, { doc: doc() });
  await tool(page, 'pen', { size: 5, color: 'matcha' });
  await stroke(page, wobble(circle(300, 300, 90, 84)), { still: 520 });
  await stroke(page, wobble([...line(600, 200, 800, 204, 12), ...line(800, 204, 797, 340, 10), ...line(797, 340, 602, 338, 12), ...line(602, 338, 600, 204, 10)]), { still: 520 });
  await stroke(page, wobble(line(900, 300, 1150, 306, 20)), { still: 520 });
  await stroke(page, wobble(circle(300, 600, 90, 84)));
  const got = await nodes(page), [e] = await edges(page);
  assert.deepEqual(got.map((n) => n.type + ':' + (n.data.shape || n.data.brush)), ['shape:ellipse', 'shape:rect', 'ink:pen']);
  assert.ok(Math.abs(got[0].w - got[0].h) < 0.01 && Math.abs(got[0].w - 176) < 8, '接近正圓就給正圓：' + got[0].w);
  assert.ok(Math.abs(got[1].x - 600) < 6 && Math.abs(got[1].w - 200) < 8 && got[1].rot === 0);
  assert.equal(got[0].style.stroke, 'matcha'); assert.equal(got[0].style.fill, 'none');
  assert.equal(e.kind, 'straight'); assert.equal(e.arrow, 'none'); assert.equal(e.from.y, e.to.y, '差不多水平就拉平');
  assert.equal((await calls(page, 'change')).length, 4);
});

test('手繪箭頭停住：頭尾碰到節點就接成真的連線', async () => {
  const page = await board(open, { doc: doc([box('a', 200, 300), box('b', 600, 300)]) });
  await tool(page, 'pen');
  await stroke(page, [...line(325, 340, 592, 340, 24), ...line(592, 340, 552, 316, 6), ...line(552, 316, 592, 340, 6), ...line(592, 340, 552, 364, 6)], { still: 520 });
  const [e] = await edges(page);
  assert.ok(e, '有認出箭頭');
  assert.deepEqual([e.from.node, e.to.node, e.arrow], ['a', 'b', 'end']);
  await page.evaluate(() => window.s.update('b', { y: 500 })); await frames(page);
  assert.ok(await page.evaluate(() => window.s.selectionRect !== null));
});

test('畫到一半按 Esc 取消，不留下任何東西', async () => {
  const page = await board(open, { doc: doc() });
  await tool(page, 'pen');
  await page.mouse.move(200, 200); await page.mouse.down(); await page.mouse.move(400, 300, { steps: 8 }); await frames(page);
  await page.keyboard.press('Escape'); await page.mouse.up(); await frames(page);
  assert.equal((await nodes(page)).length, 0);
  assert.equal((await calls(page, 'change')).length, 0);
  assert.equal(await inkHeight(page, 300, 200, 300), 0, '畫面上也沒有殘影');
});

// 橡皮擦和套索要操作兩條手寫筆畫。在慢速環境中，滑鼠事件間距可能超過 420 毫秒，
// 所以這裡明確關閉停筆修形。上面另有預設開啟時，停住與不停住的測試。
const pencil = async (page) => {
  await tool(page, 'pen', { size: 6, fix: false });
  for (const y of [300,400]) await stroke(page, wobble(line(200, y, 600, y, 40), 1));
  assert.equal((await nodes(page)).filter(n => n.type === 'ink').length, 2);
};
test('橡皮擦（整筆）：碰到就整筆不見，一次拖過去算一次操作', async () => {
  const page = await board(open, { doc: doc([box('a', 350, 330, { h: 30 })]) });
  await pencil(page); await forget(page);
  await tool(page, 'eraser', { size: 20 });
  await stroke(page, line(400, 260, 400, 440, 12));
  assert.deepEqual((await nodes(page)).map((n) => n.type), ['shape'], '只擦筆畫，不會擦掉節點');
  const got = await calls(page, 'change');
  assert.equal(got.length, 1);
  assert.equal(got[0][2].label, '擦掉筆畫');
  await page.evaluate(() => window.s.apply(window.log.find((l) => l[0] === 'change')[2].inverse));
  assert.equal((await nodes(page)).filter((n) => n.type === 'ink').length, 2);
});

test('橡皮擦（局部）：從中間擦斷變成兩段，缺口和橡皮擦一樣寬；拖曳中就看得到', async () => {
  const page = await board(open, { doc: doc() });
  await pencil(page); await forget(page);
  await tool(page, 'eraser', { size: 40, mode: 'part' });
  await page.mouse.move(400, 270); await page.mouse.down(); await page.mouse.move(400, 330, { steps: 8 }); await frames(page);
  assert.equal(await inkHeight(page, 400, 285, 315), 0, '還沒放開，缺口已經出現');
  assert.ok((await inkHeight(page, 300, 285, 315)) > 2, '其他部分還在');
  assert.equal((await calls(page, 'change')).length, 0);
  await page.mouse.up(); await frames(page);
  const got = (await nodes(page)).filter((n) => Math.abs(n.y - 297) < 6).sort((a, b) => a.x - b.x);
  assert.equal(got.length, 2);
  const gap = got[1].x + 3 - (got[0].x + got[0].w - 3);
  assert.ok(Math.abs(gap - 46) < 3, `缺口 ${gap.toFixed(1)}（橡皮擦 40＋筆畫粗細 6）`);
  assert.equal((await calls(page, 'change')).length, 1);
  assert.equal((await nodes(page)).length, 3);
});

test('套索：圈到一半以上才選；圈完換回選取工具，可以直接搬', async () => {
  const page = await board(open, { doc: doc([box('a', 200, 200), box('b', 400, 200), box('c', 300, 400)]) });
  await tool(page, 'lasso');
  await stroke(page, circle(330, 240, 250, 90, 50));
  assert.deepEqual((await selection(page)).ids.sort(), ['a', 'b']);
  assert.equal(await page.evaluate(() => window.s.tool.name), 'select');
  await drag(page, [260, 240], [260, 290], { keys: ['Control'] });
  assert.deepEqual([(await node(page, 'a')).y, (await node(page, 'b')).y, (await node(page, 'c')).y], [250, 250, 400]);
});

test('套索可以圈起筆畫；圈空的地方不換工具', async () => {
  const page = await board(open, { doc: doc() });
  await pencil(page);
  await tool(page, 'lasso');
  await stroke(page, circle(900, 700, 60));
  assert.equal(await page.evaluate(() => window.s.tool.name), 'lasso');
  await stroke(page, circle(400, 300, 260, 50, 50));
  const s = await selection(page);
  assert.equal(s.ids.length, 1);
  assert.ok(Math.abs((await node(page, s.ids[0])).y - 296) < 6);
});

test('形狀工具：點一下放預設大小，拖曳拉出大小，Shift 正方，Alt 從中心', async () => {
  const page = await board(open, { doc: doc() });
  await tool(page, 'shape', { shape: 'diamond' });
  await click(page, 300, 300);
  await tool(page, 'shape', { shape: 'ellipse', keep: true, edit: false });
  await drag(page, [600, 200], [760, 300], { keys: ['Control'] });
  await drag(page, [600, 400], [700, 440], { keys: ['Shift'] });
  await drag(page, [1000, 400], [1060, 430], { keys: ['Alt', 'Control'] });
  const got = await nodes(page);
  assert.deepEqual(got.map((n) => [n.data.shape, n.x, n.y, n.w, n.h]), [['diamond', 225, 245, 150, 110], ['ellipse', 600, 200, 160, 100], ['ellipse', 600, 400, 100, 100], ['ellipse', 940, 370, 120, 60]]);
  assert.equal(await page.evaluate(() => window.s.tool.name), 'shape', 'keep 時可以一直畫');
  await page.keyboard.press('Escape'); await frames(page);
  assert.equal(await page.evaluate(() => window.s.tool.name), 'select');
});

test('拉出形狀時會對齊旁邊的節點', async () => {
  const page = await board(open, { doc: doc([box('a', 200, 200)]) });
  await tool(page, 'shape', { shape: 'rect' });
  await drag(page, [400, 203], [520, 284]);
  const made = (await nodes(page)).find((n) => n.id !== 'a');
  assert.equal(made.y + made.h, 280, '下緣吸到 a 的下緣');
});

test('便利貼：放下去直接打字，打完算一次新增；沒打字也留著', async () => {
  const page = await board(open, { doc: doc() });
  await tool(page, 'shape', { node: { type: 'sticky', edit: true, style: { fill: 'matcha-soft' } } });
  await click(page, 400, 400);
  await page.keyboard.type('買起司'); await page.keyboard.press('Escape'); await frames(page);
  const [n] = await nodes(page);
  assert.deepEqual([n.type, n.data.text, n.style.fill, n.x, n.y], ['sticky', '買起司', 'matcha-soft', 310, 310]);
  assert.equal((await calls(page, 'change')).length, 1);
  assert.equal((await calls(page, 'change'))[0][1][0].value.data.text, '買起司');
});

test('文字工具：拖曳先決定寬度，文字在裡面換行；沒打字就不留下東西', async () => {
  const page = await board(open, { doc: doc() });
  await tool(page, 'text');
  await drag(page, [300, 300], [460, 340]);
  await page.keyboard.type('這是一段會自動換行的文字，寬度固定'); await page.keyboard.press('Escape'); await frames(page);
  const [n] = await nodes(page);
  assert.ok(Math.abs(n.w - 160) < 1 && n.h > 40, '固定寬度、往下長：' + n.w + '×' + n.h);
  assert.ok(!n.data.autoW);
  await forget(page);
  await tool(page, 'text'); await click(page, 800, 300);
  await page.keyboard.press('Escape'); await frames(page);
  assert.equal((await nodes(page)).length, 1);
  assert.equal((await calls(page, 'change')).length, 0);
});

test('縮得很小時新增的東西照畫面放大，不會小到看不見', async () => {
  const page = await board(open, { doc: doc([], [], { x: 0, y: 0, zoom: 0.1 }) });
  await tool(page, 'shape', { shape: 'rect', edit: false });
  await click(page, 0, 0);
  const [n] = await nodes(page);
  assert.equal(n.w, 1600); assert.equal(n.h, 960);
  await tool(page, 'pen', { size: 4 });
  await page.mouse.move(300, 300); await page.mouse.down(); await page.mouse.move(500, 380, { steps: 10 }); await page.mouse.up(); await frames(page);
  assert.equal((await nodes(page))[1].style.size, 40);
});

test('已經畫好的筆畫事後修成標準形狀；看不出來的不動', async () => {
  const page = await board(open, { doc: doc() });
  await tool(page, 'pen');
  await stroke(page, wobble(circle(300, 300, 90, 88)));
  await stroke(page, Array.from({ length: 60 }, (_, i) => [600 + i * 5, 300 + Math.sin(i / 3) * 60]));
  const n = await page.evaluate(() => { window.s.setTool('select'); window.s.selectAll(); return window.s.fixInk(); });
  assert.equal(n, 1);
  assert.deepEqual((await nodes(page)).map((x) => x.type + ':' + (x.data.shape || x.data.brush)).sort(), ['ink:pen', 'shape:ellipse']);
});

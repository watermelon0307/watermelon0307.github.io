// 觸控：點、連點、拖節點、單指平移與慣性、雙指捏合、長按選單與框選、手掌誤觸、手機上打字時的放大與還原。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { board, frames, still, calls, node, selection, at, grip, touches } from './canvas-kit.test.mjs';

let open, stop, done;
before(async () => { await new Promise((ready) => { done = withBrowser(async (b) => { open = b.open; ready(); await new Promise((r) => { stop = r; }); }); }); });
after(async () => { stop(); await done; });

const box = (id, x, y, more = {}) => ({ id, type: 'shape', x, y, w: 120, h: 80, data: { shape: 'round', text: id }, ...more });
// 390×844 的手機；世界座標 (195, 422) 在正中央，所以世界座標＝畫面座標
const doc = (nodes, edges = []) => ({ nodes, edges, view: { x: 195, y: 422, zoom: 1 } });
const phone = (nodes = [box('a', 40, 200), box('b', 220, 200), box('c', 40, 500)], more = {}) => board(open, { size: 'phone', doc: doc(nodes), ...more });
const view = (page) => page.evaluate(() => window.s.view);

test('點一下選取，點空白取消；選到之後看得到手把', async () => {
  const page = await phone(), t = await touches(page);
  await t.tap(100, 240);
  assert.deepEqual((await selection(page)).ids, ['a']);
  assert.ok((await page.locator('.cv-grip.is-on').count()) >= 5);
  await t.tap(200, 700);
  assert.deepEqual((await selection(page)).ids, []);
  assert.deepEqual(page.errors, []);
});

test('手指直接拖沒選到的節點就會搬動；拖空白處是平移，不會框選', async () => {
  const page = await phone(), t = await touches(page);
  await t.drag({ x: 100, y: 240 }, { x: 130, y: 380 }, { rest: 120 });
  const a = await node(page, 'a');
  assert.ok(Math.abs(a.x - 70) < 8 && Math.abs(a.y - 340) < 8, JSON.stringify([a.x, a.y]));
  assert.equal((await calls(page, 'change')).length, 1);
  await t.tap(200, 760);
  const v = await view(page);
  await t.drag({ x: 200, y: 700 }, { x: 260, y: 640 }, { rest: 150 }); await still(page);
  const w = await view(page);
  assert.ok(Math.abs(w.x - (v.x - 60)) < 1 && Math.abs(w.y - (v.y + 60)) < 1, '停住再放開就不會滑：' + JSON.stringify([v, w]));
  assert.deepEqual((await selection(page)).ids, []);
});

test('甩一下會順著慣性滑，慢慢停；手指碰一下就停住，而且不會誤選', async () => {
  const page = await phone([box('big', -400, -400, { w: 2000, h: 2000 })].concat([])), t = await touches(page);
  await page.evaluate(() => window.s.setView({ x: 195, y: -900, zoom: 1 }));
  const y = (await view(page)).y;
  await t.flick({ x: 200, y: 700 }, { x: 200, y: 500 });
  const now = (await view(page)).y;
  assert.ok(now >= y + 199);
  await page.waitForTimeout(120);
  const later = (await view(page)).y;
  assert.ok(later > now + 15, `放手後還在滑：${now} → ${later}`);
  await t.down(0, 200, 500); await t.up(0); await frames(page);
  const a = (await view(page)).y; await page.waitForTimeout(150);
  assert.equal((await view(page)).y, a, '碰一下就停');
  assert.deepEqual((await selection(page)).ids, []);
});

test('減少動態效果時沒有慣性', async () => {
  const page = await phone([box('a', 40, 200)], { reduced: true }), t = await touches(page);
  await t.flick({ x: 200, y: 700 }, { x: 200, y: 500 });
  const a = (await view(page)).y; await page.waitForTimeout(150);
  assert.equal((await view(page)).y, a);
});

test('雙指捏合：以兩指中間為中心縮放，同時可以平移', async () => {
  const page = await phone(), t = await touches(page);
  const mid = await page.evaluate(() => window.s.toWorld(200, 400));
  await t.down(0, 150, 400); await t.down(1, 250, 400);
  for (let i = 1; i <= 10; i++) { await t.moveAll([[0, 150 - i * 5, 400], [1, 250 + i * 5, 400]]); await page.waitForTimeout(8); }
  await frames(page);
  let v = await view(page), m = await page.evaluate(() => window.s.toWorld(200, 400));
  assert.ok(Math.abs(v.zoom - 2) < 0.02, '兩指距離變兩倍：' + v.zoom);
  assert.ok(Math.hypot(m.x - mid.x, m.y - mid.y) < 1, '中間那一點沒跑掉');
  for (let i = 1; i <= 5; i++) { await t.moveAll([[0, 100, 400 + i * 10], [1, 300, 400 + i * 10]]); await page.waitForTimeout(8); }
  await frames(page);
  m = await page.evaluate(() => window.s.toWorld(200, 450));
  assert.ok(Math.hypot(m.x - mid.x, m.y - mid.y) < 1, '一起往下移，內容跟著手指');
  // 先放開一指，另一指接著平移，畫面不跳
  const before = await view(page);
  await t.up(1); await frames(page);
  v = await view(page);
  assert.ok(Math.hypot(v.x - before.x, v.y - before.y) < 0.6, '放開一指時不跳');
  await t.move(0, 100, 550); await page.waitForTimeout(120); await t.up(0); await still(page);
  assert.ok(Math.abs((await view(page)).y - (before.y - 100 / v.zoom)) < 1.5, '剩下的手指往下 100 像素');
  assert.deepEqual((await selection(page)).ids, []);
  assert.equal((await calls(page, 'change')).length, 0);
});

test('拖節點拖到一半多一根手指：改成縮放，節點回到原位', async () => {
  const page = await phone(), t = await touches(page);
  // 第二指要在開始拖動的 220 毫秒內放下。連續送手勢，避免逐點等待 CDP 回覆。
  await Promise.all([t.down(0, 100, 240),
    ...Array.from({ length: 5 }, (_, i) => t.move(0, 106 + i * 6, 240)),
    t.down(1, 300, 600)]);
  await t.moveAll([[0, 120, 230], [1, 320, 640]]); await frames(page);
  await t.up(1); await t.up(0); await still(page);
  assert.equal((await node(page, 'a')).x, 40);
  assert.equal((await calls(page, 'change')).length, 0);
});

test('長按節點：選起來並叫出選單；長按空白：放開是選單，繼續拖就是框選', async () => {
  const page = await phone(), t = await touches(page);
  await t.down(0, 100, 240); await page.waitForTimeout(520);
  let menu = await calls(page, 'context');
  assert.equal(menu.length, 1, '不用等放手');
  assert.deepEqual([menu[0][1].node.id, menu[0][1].ids, menu[0][1].clientX], ['a', ['a'], 100]);
  await t.up(0); await frames(page);
  assert.equal((await calls(page, 'context')).length, 1);
  await t.down(0, 200, 700); await page.waitForTimeout(520); await t.up(0); await frames(page);
  menu = await calls(page, 'context');
  assert.equal(menu.length, 2);
  assert.equal(menu[1][1].node, null);
  await t.tap(200, 760);
  await t.down(0, 20, 180); await page.waitForTimeout(520);
  for (let i = 1; i <= 8; i++) await t.move(0, 20 + i * 45, 180 + i * 20);
  await frames(page); await t.up(0); await frames(page);
  assert.deepEqual((await selection(page)).ids.sort(), ['a', 'b']);
  assert.equal((await calls(page, 'context')).length, 2, '框選之後不會再跳選單');
});

test('連點兩下便利貼直接打字：畫面放大到看得清楚，打完回到原本的視野', async () => {
  const page = await phone([{ id: 'n', type: 'sticky', x: 0, y: 0, w: 200, h: 200, data: { text: '原本' } }]), t = await touches(page);
  await page.evaluate(() => window.s.setView({ x: 100, y: 100, zoom: 0.4 }));
  const p = await at(page, 100, 100), before = await view(page);
  await t.doubleTap(p.x, p.y);
  await page.waitForFunction(() => window.s.editing === 'n'); await still(page);
  assert.equal(await page.evaluate(() => document.activeElement.tagName), 'TEXTAREA', '手指動作當下就要有焦點，鍵盤才會出來');
  assert.ok((await view(page)).zoom >= 0.5, '放大：' + (await view(page)).zoom);
  await page.keyboard.type('！');
  await t.tap(20, 830); await still(page);
  const v = await view(page);
  assert.ok(Math.abs(v.zoom - before.zoom) < 0.001 && Math.abs(v.x - before.x) < 0.5, '回到原本的視野：' + JSON.stringify([before, v]));
  assert.equal((await node(page, 'n')).data.text, '原本！');
});

test('用手指拉角縮放、拉圓點連線', async () => {
  const page = await phone(), t = await touches(page);
  await t.tap(100, 240);
  const g = await grip(page, 'se');
  await t.drag(g, { x: g.x + 40, y: g.y + 30 }, { rest: 60 });
  const a = await node(page, 'a');
  assert.ok(Math.abs(a.w - 160) < 8 && Math.abs(a.h - 110) < 8, JSON.stringify([a.w, a.h]));
  const d = await grip(page, 'dot', 'bottom');
  await t.drag(d, { x: 100, y: 540 }, { rest: 60 });
  const e = await page.evaluate(() => window.s.getDoc().edges);
  assert.deepEqual(e.map((x) => [x.from.node, x.to.node]), [['a', 'c']]);
});

test('系統把觸控收走（來電、手勢返回）：這次拖曳就當沒發生', async () => {
  const page = await phone(), t = await touches(page);
  await t.down(0, 100, 240); for (let i = 1; i <= 6; i++) await t.move(0, 100 + i * 10, 240 + i * 10);
  await frames(page); await t.cancel(); await frames(page);
  assert.equal((await node(page, 'a')).x, 40);
  assert.equal((await calls(page, 'change')).length, 0);
  await t.tap(100, 240);
  assert.deepEqual((await selection(page)).ids, ['a'], '之後照常能用');
});

test('細線、小節點手指也點得到', async () => {
  const page = await board(open, { size: 'phone', doc: { nodes: [box('a', 20, 200, { w: 60, h: 40 }), box('b', 300, 200, { w: 60, h: 40 }), box('s', 180, 500, { w: 16, h: 16 })], edges: [{ id: 'e', from: { node: 'a' }, to: { node: 'b' }, kind: 'straight', arrow: 'end' }], view: { x: 195, y: 422, zoom: 1 } } }), t = await touches(page);
  await t.tap(190, 231);
  assert.deepEqual((await selection(page)).edges, ['e'], '離線 11 像素');
  await t.tap(204, 515);
  assert.deepEqual((await selection(page)).ids, ['s'], '離小節點 8 像素');
});

test('筆的工具：手指畫線；畫到一半第二根手指放下去就改成縮放，剛起的那一小段不留', async () => {
  const page = await phone([]), t = await touches(page);
  await page.evaluate(() => window.s.setTool('pen'));
  await t.drag({ x: 60, y: 300 }, { x: 300, y: 420 }, { steps: 14 });
  assert.equal(await page.evaluate(() => window.s.getDoc().nodes.length), 1);
  await t.down(0, 100, 600); await t.move(0, 104, 604); await t.down(1, 300, 700);
  for (let i = 1; i <= 6; i++) await t.moveAll([[0, 100 - i * 5, 600], [1, 300 + i * 5, 700]]);
  await frames(page); await t.up(1); await t.up(0); await still(page);
  assert.equal(await page.evaluate(() => window.s.getDoc().nodes.length), 1);
  assert.ok((await view(page)).zoom > 1.1);
});

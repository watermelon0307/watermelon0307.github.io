// 畫布：滑鼠操作（選取、搬動、縮放、旋轉、框選、吸附、群組、外框、右鍵、滾輪）。真的在瀏覽器裡操作，看最後的資料對不對。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { board, drag, click, grip, dragFrom, frames, calls, forget, node, selection, at } from './canvas-kit.test.mjs';

let open, stop, done;
before(async () => { await new Promise((ready) => { done = withBrowser(async (b) => { open = b.open; ready(); await new Promise((r) => { stop = r; }); }); }); });
after(async () => { stop(); await done; });

const box = (id, x, y, w = 100, h = 80, more = {}) => ({ id, type: 'shape', x, y, w, h, data: { shape: 'rect', text: id }, ...more });
const near = (a, b, tol = 0.6, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} 應該是 ${b}，實際 ${a}`);
const doc = (nodes, edges = [], view = { x: 0, y: 0, zoom: 1 }) => ({ nodes, edges, view });

test('點選、Shift 加選、點空白取消；一次操作只通知一次', async () => {
  const p = await board(open, { doc: doc([box('a', -200, -40), box('b', 100, -40)]) });
  await click(p, -150, 0);
  assert.deepEqual((await selection(p)).ids, ['a']);
  await p.keyboard.down('Shift'); await click(p, 150, 0); await p.keyboard.up('Shift');
  assert.deepEqual((await selection(p)).ids, ['a', 'b']);
  assert.equal((await calls(p, 'select')).length, 2);
  await p.keyboard.down('Shift'); await click(p, 150, 0); await p.keyboard.up('Shift');
  assert.deepEqual((await selection(p)).ids, ['a']);
  await click(p, 0, 200);
  assert.deepEqual((await selection(p)).ids, []);
  assert.equal((await calls(p, 'change')).length, 0);
  assert.deepEqual(p.errors, []);
});

test('拖曳：中途不送，放手送一組，反向可以還原', async () => {
  const p = await board(open, { doc: doc([box('a', -200, -40), box('b', 300, 300)]), options: { snap: false } });
  const release = await drag(p, [-150, 0], [-37, 51], { hold: true });
  assert.equal((await calls(p, 'change')).length, 0, '拖曳中不該通知');
  assert.equal((await node(p, 'a')).x, -200, '放手前文件不變');
  await release();
  const ch = await calls(p, 'change');
  assert.equal(ch.length, 1);
  const n = await node(p, 'a');
  near(n.x, -87, 1); near(n.y, 11, 1);
  assert.equal(ch[0][2].label, '移動');
  await p.evaluate((inv) => s.apply(inv), ch[0][2].inverse);
  assert.equal((await node(p, 'a')).x, -200);
  assert.equal((await calls(p, 'change')).length, 1, 'apply 不再觸發 onChange');
  assert.deepEqual(p.errors, []);
});

test('拖曳中按 Esc：像沒發生過', async () => {
  const p = await board(open, { doc: doc([box('a', -200, -40)]) });
  const release = await drag(p, [-150, 0], [100, 100], { hold: true });
  await p.keyboard.press('Escape'); await release();
  assert.equal((await node(p, 'a')).x, -200);
  assert.equal((await calls(p, 'change')).length, 0);
});

test('Shift 只走一個方向；Alt 拖曳是複製，原本的不動', async () => {
  const p = await board(open, { doc: doc([box('a', -200, -40)]), options: { snap: false } });
  await dragFrom(p, await at(p, -150, 0), 130, 40, { keys: ['Shift'] });
  let n = await node(p, 'a');
  near(n.x, -70, 1); near(n.y, -40, 0.01);
  await drag(p, [n.x + 50, 0], [n.x + 50, 200], { keys: ['Alt'] });
  const all = await p.evaluate(() => s.getDoc().nodes);
  assert.equal(all.length, 2);
  const copy = all.find((x) => x.id !== 'a');
  near(copy.y, 160, 1); assert.equal(copy.data.text, 'a');
  assert.deepEqual((await selection(p)).ids, [copy.id]);
  assert.equal((await calls(p, 'change')).at(-1)[2].label, '複製');
});

test('吸附：靠近別人的邊會對齊並畫出提示線；按 Ctrl 不吸', async () => {
  const p = await board(open, { doc: doc([box('a', -300, -40), box('b', 100, -43)]) });
  const release = await drag(p, [-250, 0], [-120, 0], { hold: true });
  assert.ok(await p.evaluate(() => s.el.querySelector('.cv-lines').width > 0));
  await release();
  assert.equal((await node(p, 'a')).y, -43, '上緣吸到 b 的上緣');
  await p.evaluate(() => s.update('a', { y: -40 }));
  await dragFrom(p, await at(p, (await node(p, 'a')).x + 50, 0), 40, 0, { keys: ['Control'] });
  assert.equal((await node(p, 'a')).y, -40);
});

test('等距吸附：放到兩個節點中間', async () => {
  const p = await board(open, { doc: doc([box('a', -300, -40), box('b', 200, -40), box('m', -80, 200)]) });
  await drag(p, [-30, 240], [3, 0]);
  const n = await node(p, 'm');
  near(n.x, -50, 0.01, '左右間隔一樣'); near(n.y, -40, 0.01);
});

test('格線吸附', async () => {
  const p = await board(open, { doc: doc([box('a', 0, 0)]), options: { grid: { type: 'dots', size: 20 }, snap: { grid: true, objects: false } } });
  await drag(p, [50, 40], [95, 71]);
  const n = await node(p, 'a');
  assert.deepEqual([n.x % 20, n.y % 20], [0, 0]);
});

test('框選：左到右要全包，右到左碰到就算；群組看整組', async () => {
  const nodes = [box('a', -200, -40), box('b', 0, -40), box('c', 200, -40, 100, 80, { groupId: 'g' }), box('d', 200, 100, 100, 80, { groupId: 'g' }), { id: 'g', type: 'group' }];
  const p = await board(open, { doc: doc(nodes) });
  await drag(p, [-230, -80], [50, 80]);
  assert.deepEqual((await selection(p)).ids, ['a'], 'b 只被碰到一半，不算');
  await drag(p, [50, 80], [-230, -80]);
  assert.deepEqual((await selection(p)).ids.sort(), ['a', 'b']);
  await drag(p, [180, -80], [330, 60]);
  assert.deepEqual((await selection(p)).ids, [], '群組只框到一半');
  await drag(p, [180, -80], [330, 200]);
  assert.deepEqual((await selection(p)).ids, ['g']);
  assert.equal((await calls(p, 'change')).length, 0);
});

test('縮放手把：對角固定；Shift 鎖比例；Alt 從中心；縮到最小就停', async () => {
  const p = await board(open, { doc: doc([box('a', -100, -50, 200, 100)]), options: { snap: false } });
  await click(p, 0, 0);
  await dragFrom(p, await grip(p, 'se'), 60, 40);
  let n = await node(p, 'a');
  assert.deepEqual([n.x, n.y], [-100, -50]); near(n.w, 260); near(n.h, 140);
  await dragFrom(p, await grip(p, 'se'), 100, 0, { keys: ['Shift'] });
  n = await node(p, 'a');
  near(n.w / n.h, 260 / 140, 0.02, '比例');
  const c = { x: n.x + n.w / 2, y: n.y + n.h / 2 };
  await dragFrom(p, await grip(p, 'e'), 30, 0, { keys: ['Alt'] });
  const m = await node(p, 'a');
  near(m.x + m.w / 2, c.x, 0.1); near(m.w, n.w + 60);
  await dragFrom(p, await grip(p, 'nw'), 520, 330);
  const z = await node(p, 'a');
  assert.ok(z.w >= 16 && z.h >= 16);
  near(z.x + z.w, m.x + m.w, 0.1, '右緣不動'); near(z.y + z.h, m.y + m.h, 0.1, '下緣不動');
  assert.equal((await calls(p, 'change')).length, 4);
});

test('旋轉過的節點縮放，對角還是釘住', async () => {
  const p = await board(open, { doc: doc([box('a', -100, -50, 200, 100, { rot: 30 })]), options: { snap: false } });
  await click(p, 0, 0);
  const corner = (n) => { const r = (n.rot * Math.PI) / 180, cx = n.x + n.w / 2, cy = n.y + n.h / 2, x = -n.w / 2, y = -n.h / 2; return [cx + x * Math.cos(r) - y * Math.sin(r), cy + x * Math.sin(r) + y * Math.cos(r)]; };
  const before = corner(await node(p, 'a'));
  await dragFrom(p, await grip(p, 'se'), 70, 50);
  const after = corner(await node(p, 'a'));
  near(after[0], before[0], 0.1); near(after[1], before[1], 0.1);
});

test('旋轉：自由轉、Shift 每 15 度', async () => {
  const p = await board(open, { doc: doc([box('a', -100, -50, 200, 100)]) });
  await click(p, 0, 0);
  const g = await grip(p, 'rotate');
  await dragFrom(p, g, 20, -90, { keys: ['Shift'] });
  const n = await node(p, 'a');
  assert.ok(n.rot !== 0 && Math.abs(n.rot % 15) < 0.01, '15 的倍數：' + n.rot);
  assert.equal((await calls(p, 'change')).at(-1)[2].label, '旋轉');
});

test('多選一起縮放：相對位置等比', async () => {
  const p = await board(open, { doc: doc([box('a', -200, -100, 100, 100), box('b', 0, 0, 100, 100)]), options: { snap: false } });
  await p.evaluate(() => s.selectAll()); await frames(p);
  await dragFrom(p, await grip(p, 'se'), 300, 200);
  const a = await node(p, 'a'), b = await node(p, 'b');
  assert.deepEqual([a.x, a.y], [-200, -100]);
  near(a.w, 200, 1); near(b.x, 200, 1.5); near(b.w, 200, 1);
});

test('外框：裡面的東西跟著走；拖進拖出會換上層', async () => {
  const p = await board(open, { doc: doc([{ id: 'f', type: 'frame', x: -300, y: -200, w: 300, h: 300, data: { title: '外框' } }, box('a', -250, -120, 80, 60, { parentId: 'f' }), box('b', 150, 0, 80, 60)]), options: { snap: false } });
  await drag(p, [-240, -185], [-140, -135]);
  assert.equal((await node(p, 'f')).x, -200); assert.equal((await node(p, 'a')).x, -150);
  await drag(p, [190, 30], [-20, 60]);
  assert.equal((await node(p, 'b')).parentId, 'f', '拖進外框');
  await drag(p, [-20, 60], [400, 60]);
  assert.equal((await node(p, 'b')).parentId, null, '拖出外框');
});

test('外框中間是空白：在上面拖是框選，不會把外框拖走', async () => {
  const p = await board(open, { doc: doc([{ id: 'f', type: 'frame', x: -300, y: -200, w: 600, h: 400, data: { title: '外框' } }, box('a', -100, -60, 80, 60, { parentId: 'f' })]) });
  await drag(p, [-160, -100], [40, 60]);
  assert.deepEqual((await selection(p)).ids, ['a']);
  assert.equal((await node(p, 'f')).x, -300);
});

test('群組：點一下選整組，雙擊直接改成員的字，Esc 一層一層出來', async () => {
  const p = await board(open, { doc: doc([box('a', -200, -40), box('b', 0, -40)]) });
  await p.evaluate(() => { s.selectAll(); window.g = s.group(); });
  await click(p, 0, 300); await click(p, -150, 0);
  assert.deepEqual((await selection(p)).ids, [await p.evaluate(() => g)]);
  const q = await at(p, -150, 0);
  await p.mouse.dblclick(q.x, q.y); await frames(p);
  assert.equal(await p.evaluate(() => s.editing), 'a');
  await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(() => s.editing), null); assert.deepEqual((await selection(p)).ids, ['a'], '還在群組裡面');
  await p.keyboard.press('Escape');
  assert.deepEqual((await selection(p)).ids, [await p.evaluate(() => g)]);
  await p.keyboard.press('Escape');
  assert.deepEqual((await selection(p)).ids, []);
  await click(p, -150, 0);
  await p.evaluate(() => s.ungroup());
  assert.deepEqual((await selection(p)).ids.sort(), ['a', 'b']);
  assert.equal(await p.evaluate(() => s.getDoc().nodes.length), 2);
});

test('刪掉群組的一個成員，剩一個時群組自動解散，而且算同一次操作', async () => {
  const p = await board(open, { doc: doc([box('a', -200, -40), box('b', 0, -40)]) });
  await p.evaluate(() => { s.selectAll(); s.group(); s.select(['a'], { exact: true }); }); await forget(p);
  await p.evaluate(() => { s.el.focus(); }); await p.keyboard.press('Delete');
  const ch = await calls(p, 'change');
  assert.equal(ch.length, 1);
  const d = await p.evaluate(() => s.getDoc().nodes);
  assert.deepEqual(d.map((n) => [n.id, n.groupId]), [['b', null]]);
  await p.evaluate((inv) => s.apply(inv), ch[0][2].inverse);
  assert.equal(await p.evaluate(() => s.getDoc().nodes.length), 3);
});

test('鎖定：可以選、不能拖、不能刪；解鎖後恢復', async () => {
  const p = await board(open, { doc: doc([box('a', -200, -40, 100, 80, { locked: true })]) });
  await drag(p, [-150, 0], [0, 0]);
  assert.equal((await node(p, 'a')).x, -200);
  await click(p, -150, 0); await p.keyboard.press('Delete');
  assert.ok(await node(p, 'a'));
  await p.keyboard.press('Control+Shift+L');
  assert.equal((await node(p, 'a')).locked, false);
  await drag(p, [-150, 0], [0, 0]);
  assert.ok((await node(p, 'a')).x > -100);
});

test('沒填色的大形狀可以點穿，邊線才選得到', async () => {
  const p = await board(open, { doc: doc([box('in', -40, -30, 80, 60), box('ring', -200, -200, 400, 400, { style: { fill: 'none' }, z: 5 })]) });
  await click(p, 0, 0); assert.deepEqual((await selection(p)).ids, ['in']);
  await click(p, -200, 100); assert.deepEqual((await selection(p)).ids, ['ring']);
});

test('右鍵：選起來並給世界座標；右鍵拖曳是平移；空白處給 null', async () => {
  const p = await board(open, { doc: doc([box('a', -200, -40)]) });
  await click(p, -150, 0, { button: 'right' });
  let c = (await calls(p, 'context')).at(-1)[1];
  assert.equal(c.node.id, 'a'); near(c.x, -150, 1); assert.deepEqual(c.ids, ['a']);
  await click(p, 200, 200, { button: 'right' });
  c = (await calls(p, 'context')).at(-1)[1];
  assert.equal(c.node, null); near(c.x, 200, 1);
  await drag(p, [200, 200], [260, 230], { button: 'right' });
  assert.equal((await calls(p, 'context')).length, 2);
  near((await p.evaluate(() => s.view)).x, -60, 1.5);
});

test('滾輪平移、Ctrl＋滾輪以游標為中心縮放、中鍵與空白鍵拖曳平移', async () => {
  const p = await board(open, { doc: doc([box('a', 100, 60)]) });
  const q = await at(p, 150, 100);
  await p.mouse.move(q.x, q.y); await p.mouse.wheel(40, 120); await frames(p);
  let v = await p.evaluate(() => s.view);
  near(v.x, 40); near(v.y, 120);
  const before = await p.evaluate(([x, y]) => s.clientToWorld(x, y), [q.x, q.y]);
  await p.keyboard.down('Control'); for (let i = 0; i < 5; i++) await p.mouse.wheel(0, -100); await p.keyboard.up('Control'); await frames(p);
  const after = await p.evaluate(([x, y]) => s.clientToWorld(x, y), [q.x, q.y]);
  v = await p.evaluate(() => s.view);
  assert.ok(v.zoom > 1.8); near(before.x, after.x, 0.01); near(before.y, after.y, 0.01);
  await p.mouse.down({ button: 'middle' }); await p.mouse.move(q.x + 50, q.y); await p.mouse.up({ button: 'middle' }); await frames(p);
  near((await p.evaluate(() => s.view)).x, v.x - 50 / v.zoom, 0.5);
  v = await p.evaluate(() => s.view);
  await p.evaluate(() => s.focus());
  await p.keyboard.down('Space'); await p.mouse.down(); await p.mouse.move(q.x + 90, q.y); await p.mouse.up(); await p.keyboard.up('Space'); await frames(p);
  near((await p.evaluate(() => s.view)).x, v.x - 40 / v.zoom, 0.5);
  assert.equal((await calls(p, 'change')).length, 0);
});

test('縮放有上下限', async () => {
  const p = await board(open, { doc: doc([box('a', 0, 0)]) });
  await p.evaluate(() => s.zoomTo(99, { ms: 0 })); assert.equal((await p.evaluate(() => s.view)).zoom, 8);
  await p.evaluate(() => s.zoomTo(0.0001, { ms: 0 })); assert.equal((await p.evaluate(() => s.view)).zoom, 0.01);
  await p.evaluate(() => { s.setOptions({ minZoom: 0.5, maxZoom: 2 }); s.zoomTo(9, { ms: 0 }); }); assert.equal((await p.evaluate(() => s.view)).zoom, 2);
});

test('拖到邊緣自動捲動，東西黏在游標底下', async () => {
  const p = await board(open, { doc: doc([box('a', -200, -40)]), options: { snap: false } });
  const a = await at(p, -150, 0);
  await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(1435, a.y, { steps: 6 });
  await p.waitForTimeout(500);
  const w = await p.evaluate(([x, y]) => s.clientToWorld(x, y), [1435, a.y]);
  await p.mouse.up(); await frames(p);
  const n = await node(p, 'a'), v = await p.evaluate(() => s.view);
  assert.ok(v.x > 60, '畫面有往右捲：' + v.x); near(n.x + 50, w.x, 14);
});

test('雙擊：能打字的進編輯，其他的呼叫 onOpen；空白處給位置', async () => {
  const p = await board(open, { doc: doc([box('a', -200, -40), { id: 'i', type: 'image', x: 0, y: -40, w: 100, h: 80, data: {} }]) });
  let q = await at(p, -150, 0); await p.mouse.dblclick(q.x, q.y); await frames(p);
  assert.equal(await p.evaluate(() => s.editing), 'a');
  await p.keyboard.type('改'); q = await at(p, 50, 0); await p.mouse.dblclick(q.x, q.y); await frames(p);
  assert.equal((await node(p, 'a')).data.text, 'a改');
  assert.equal((await calls(p, 'open')).at(-1)[1].id, 'i');
  q = await at(p, 300, 300); await p.mouse.dblclick(q.x, q.y); await frames(p);
  near((await calls(p, 'blank')).at(-1)[1].x, 300, 1);
  assert.deepEqual(p.errors, []);
});

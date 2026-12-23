// 連線：從圓點拉出、貼最近的邊、跟著節點走、轉折避開節點、標籤、改接、拉到空白處、接點、規則。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { board, frames, calls, node, selection, at, drag, click, grip, dragFrom } from './canvas-kit.test.mjs';

let open, stop, done;
before(async () => { await new Promise((ready) => { done = withBrowser(async (b) => { open = b.open; ready(); await new Promise((r) => { stop = r; }); }); }); });
after(async () => { stop(); await done; });

const box = (id, x, y, more = {}) => ({ id, type: 'shape', x, y, w: 120, h: 80, data: { shape: 'round', text: id }, ...more });
const link = (id, from, to, more = {}) => ({ id, from: typeof from === 'string' ? { node: from } : from, to: typeof to === 'string' ? { node: to } : to, kind: 'curve', arrow: 'end', label: '', ...more });
const doc = (nodes, edges = []) => ({ nodes, edges, view: { x: 220, y: 160, zoom: 1 } });
const three = () => [box('a', 0, 0), box('b', 320, 0), box('c', 320, 240)];
const edges = (page) => page.evaluate(() => window.s.getDoc().edges);
const badge = (page) => page.evaluate(() => { const b = document.querySelector('.cv-badge.is-on'); return b ? b.textContent : null; });
const said = (page) => page.evaluate(() => document.querySelector('.cv-live').textContent);
const hoverAt = async (page, x, y) => { const p = await at(page, x, y); await page.mouse.move(p.x, p.y, { steps: 3 }); await frames(page); };
const dotOf = async (page, side, x, y) => { await hoverAt(page, x, y); return grip(page, 'dot', side); };

test('兩條線靠得很近：點到哪條就選哪條', async () => {
  const wire = (id, y, kind) => ({ id, from: { x: 0, y }, to: { x: 400, y }, kind, arrow: 'none', label: '' });
  const page = await board(open, { doc: doc([], [wire('s', 0, 'straight'), wire('c', 3, 'curve')]) });
  await click(page, 200, -1); assert.deepEqual((await selection(page)).edges, ['s']);
  await click(page, 200, 5); assert.deepEqual((await selection(page)).edges, ['c']);
});

test('兩個節點貼得很近：線上的字放到節點上面，不會被蓋掉一半，也點得到', async () => {
  const page = await board(open, { doc: doc([box('a', 0, 0, { w: 160 }), box('b', 176, 0, { w: 160 })], [link('e', 'a', 'b', { label: '先確定日期' })]) });
  await click(page, 146, 25); assert.deepEqual((await selection(page)).edges, ['e'], '點在字上（底下是 a）選到的是線');           // 線太短時字會放在線的上方
  await click(page, 50, 66); assert.deepEqual((await selection(page)).ids, ['a']);
});

test('拖到一半才進到畫面裡的線：路線照真正的位置算，按 Esc 取消後還在原位', async () => {
  // a、b 和中間的線一開始在畫面右邊外面，路線還沒算過；全選往左拖才第一次出現
  const page = await board(open, { doc: doc([box('c', 700, 400), box('a', 1500, 300), box('b', 1850, 500)], [link('e', 'a', 'b', { kind: 'elbow' })]) });
  await page.evaluate(() => window.s.selectAll());
  const up = await drag(page, [760, 440], [-440, 440], { keys: ['Control'], hold: true }); await frames(page, 4);
  await page.keyboard.press('Escape'); await up();
  const rect = () => page.evaluate(() => { window.s.select([], { edges: ['e'] }); const r = window.s.selectionRect(); return [r.x, r.y, r.w, r.h].map(Math.round); }), after = await rect();
  await page.evaluate(() => window.s.setDoc(window.s.getDoc())); assert.deepEqual(after, await rect(), '和重新載入後算出來的一樣');
  assert.ok(after[0] > 1900, String(after));
});

test('滑過節點出現四個圓點，拉到另一個節點就接起來，只送一次改動', async () => {
  const page = await board(open, { doc: doc(three()) });
  const p = await dotOf(page, 'right', 60, 40);
  assert.equal(await page.locator('.cv-grip.is-dot.is-on').count(), 4);
  const to = await at(page, 380, 40);
  await dragFrom(page, p, to.x - p.x, to.y - p.y);
  const got = await calls(page, 'change');
  assert.equal(got.length, 1);
  assert.equal(got[0][2].label, '連線');
  const [e] = await edges(page);
  assert.deepEqual([e.from, e.to], [{ node: 'a', side: 'right' }, { node: 'b' }]);
  assert.deepEqual((await selection(page)).edges, [e.id], '接好後選到這條線');
  assert.deepEqual(page.errors, []);
});

test('放在靠近哪一邊就固定那一邊；放在正中間讓它自動貼最近的邊', async () => {
  const page = await board(open, { doc: doc(three()) });
  const p = await dotOf(page, 'right', 60, 40), top = await at(page, 380, 8);
  await dragFrom(page, p, top.x - p.x, top.y - p.y);
  assert.deepEqual((await edges(page))[0].to, { node: 'b', side: 'top' });
});

test('節點搬動時線跟著走，自動的那一端會換到比較近的邊', async () => {
  const page = await board(open, { doc: doc(three(), [link('e', 'a', 'b')]) });
  const ends = () => page.evaluate(() => { const s = window.s, p = s.selectionRect; void p; s.select([], { edges: ['e'] }); return new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => { const at = (g) => { const el = document.querySelector(`.cv-grip.is-on[data-grip="${g}"]`), m = new DOMMatrix(getComputedStyle(el).transform); return s.toWorld(m.e, m.f); }; ok({ from: at('from'), to: at('to') }); }))); });
  let e = await ends();
  assert.ok(Math.abs(e.from.x - 120) < 1 && Math.abs(e.from.y - 40) < 1, JSON.stringify(e));
  assert.ok(Math.abs(e.to.x - 316) < 1 && Math.abs(e.to.y - 40) < 1, '箭頭和節點之間留一點空：' + JSON.stringify(e));
  await page.evaluate(() => window.s.clear());
  await drag(page, [380, 40], [60, 340], { keys: ['Control'] });
  assert.equal((await node(page, 'b')).y, 300);
  e = await ends();
  assert.ok(Math.abs(e.from.x - 60) < 1 && Math.abs(e.from.y - 80) < 1, 'a 改從下面出去：' + JSON.stringify(e));
  assert.ok(Math.abs(e.to.x - 60) < 1 && Math.abs(e.to.y - 296) < 1, 'b 改從上面進來：' + JSON.stringify(e));
});

test('拖曳途中線也跟著節點走（不必等放手）', async () => {
  const page = await board(open, { doc: doc(three(), [link('e', 'a', 'b', { kind: 'straight', color: '#ff0000', width: 6 })]) });
  const red = (x, y) => page.evaluate(async ([a, b]) => { const p = window.s.toScreen(a, b), n = (c) => { const k = c.width / c.clientWidth || 1, r = c.getBoundingClientRect(), q = c.getContext('2d').getImageData(Math.round((p.x - r.left) * k), Math.round((p.y - r.top) * k), 1, 1).data; return q[3] > 80 && q[0] > 150 && q[1] < 80; }; return [...document.querySelectorAll('canvas.cv-sheet')].some((c) => c.style.display !== 'none' && c.clientWidth && n(c)); }, [x, y]);
  assert.equal(await red(220, 40), true, '一開始線在兩個節點中間');
  const up = await drag(page, [380, 40], [380, 440], { keys: ['Control'], hold: true });
  assert.equal(await red(220, 40), false, '拖曳中舊的位置沒有殘影');
  assert.equal(await red(220, 240), true, '拖曳中線已經跟到新的位置');
  assert.equal((await calls(page, 'change')).length, 0);
  await up();
  assert.equal(await red(220, 240), true);
});

test('轉折線避開中間的節點，搬開之後變回直的', async () => {
  const page = await board(open, { doc: doc([box('a', 0, 0), box('b', 480, 0), box('wall', 240, -40, { h: 160 })], [link('e', 'a', 'b', { kind: 'elbow' })]) });
  const route = async () => { const r = await page.evaluate(() => window.s.exportSVG({ padding: 0 })); return r.text.match(/<path[^>]*d="(M120[^"]*)"/)?.[1]; };
  const bent = await route();
  assert.ok(bent && !/^M120 40L476 40$/.test(bent), '要繞路：' + bent);
  const nums = bent.match(/-?\d+(\.\d+)?/g).map(Number), xs = nums.filter((_, i) => i % 2 === 0), ys = nums.filter((_, i) => i % 2 === 1);
  assert.ok(Math.min(...ys) < -40 || Math.max(...ys) > 120, '從上面或下面繞過去：' + bent);
  assert.ok(xs.length >= 4);
  await page.evaluate(() => window.s.update('wall', { y: 600 }));
  await frames(page);
  assert.match(await route(), /^M120 40L(H)?4\d\d/, '沒東西擋就走直的');
});

test('雙擊線輸入標籤；Enter 完成、Shift＋Enter 換行、點別處也會存', async () => {
  const page = await board(open, { doc: doc(three(), [link('e', 'a', 'b')]) });
  await click(page, 220, 40, { clickCount: 2 });
  assert.equal(await page.locator('.cv-label-edit textarea').count(), 1);
  await page.keyboard.type('第一行'); await page.keyboard.press('Shift+Enter'); await page.keyboard.type('第二行'); await page.keyboard.press('Enter');
  assert.equal((await edges(page))[0].label, '第一行\n第二行');
  assert.equal(await page.locator('.cv-label-edit').count(), 0);
  assert.equal(await page.evaluate(() => document.activeElement === window.s.el), true, '焦點回到畫布，快捷鍵才有反應');
  await click(page, 220, 40, { clickCount: 2 });
  await page.keyboard.press('Control+a'); await page.keyboard.type('改過');
  await click(page, 60, 250);
  assert.equal((await edges(page))[0].label, '改過');
  assert.equal((await calls(page, 'change')).length, 2);
});

test('標籤可以沿著線拖；拖回中間就恢復自動置中', async () => {
  const page = await board(open, { doc: doc([box('a', 0, 0), box('b', 520, 0)], [link('e', 'a', 'b', { label: '是' })]) });
  await drag(page, [318, 40], [430, 60]);
  const t = (await edges(page))[0].labelAt;
  assert.ok(t > 0.75 && t < 0.85, '貼在線上最近的位置：' + t);
  const x = 120 + (516 - 120) * t;
  await drag(page, [x, 40], [320, 44]);
  assert.equal((await edges(page))[0].labelAt ?? null, null);
});

test('選到線之後兩端可以改接；放在空白處就停在那裡', async () => {
  const page = await board(open, { doc: doc(three(), [link('e', 'a', 'b')]) });
  await click(page, 220, 40);
  assert.deepEqual((await selection(page)).edges, ['e']);
  const g = await grip(page, 'to'), c = await at(page, 380, 280);
  await dragFrom(page, g, c.x - g.x, c.y - g.y);
  assert.deepEqual((await edges(page))[0].to, { node: 'c' });
  const f = await grip(page, 'from'), free = await at(page, 60, 300);
  await dragFrom(page, f, free.x - f.x, free.y - f.y);
  assert.deepEqual((await edges(page))[0].from, { x: 60, y: 300 });
  assert.equal((await calls(page, 'change')).length, 2);
});

test('改接途中按 Esc 或放在不能接的地方，線維持原樣', async () => {
  const page = await board(open, { doc: doc(three(), [link('e', 'a', 'b')]), options: { freeEdges: false } });
  await click(page, 220, 40);
  const g = await grip(page, 'to');
  await page.mouse.move(g.x, g.y); await page.mouse.down(); await page.mouse.move(g.x - 60, g.y + 200, { steps: 5 }); await frames(page);
  await page.keyboard.press('Escape'); await page.mouse.up(); await frames(page);
  assert.deepEqual((await edges(page))[0].to, { node: 'b' });
  const h = await grip(page, 'to');
  await dragFrom(page, h, -60, 200);
  assert.deepEqual((await edges(page))[0].to, { node: 'b' }, '不允許自由線頭時放在空白處沒有作用');
  assert.equal((await calls(page, 'change')).length, 0);
});

test('線拉到空白處交給使用端：回傳新節點就新增並接上，算一次操作', async () => {
  const page = await board(open, { doc: doc(three()), setup: "opt.onLinkDrop = (o) => { log.push(['link', { from: o.from, x: o.x, y: o.y, side: o.side }]); return { add: { type: 'sticky', w: 100, h: 60, data: { text: '新的' } } }; };" });
  const p = await dotOf(page, 'bottom', 60, 40), to = await at(page, 60, 300);
  await dragFrom(page, p, to.x - p.x, to.y - p.y);
  const [l] = await calls(page, 'link'), change = await calls(page, 'change');
  assert.deepEqual(l[1].from, { node: 'a', side: 'bottom' });
  assert.ok(Math.abs(l[1].x - 60) < 1 && Math.abs(l[1].y - 300) < 1);
  assert.equal(change.length, 1);
  assert.deepEqual(change[0][1].map((q) => q.op + q.kind), ['addnode', 'addedge']);
  const [n] = change[0][1].map((q) => q.value), [e] = await edges(page);
  assert.deepEqual([n.x, n.y, n.w, n.h], [10, 300, 100, 60], '新節點的上緣對齊放手的地方');
  assert.deepEqual([e.from.node, e.to.node], ['a', n.id]);
  assert.deepEqual((await selection(page)).ids, [n.id]);
});

test('使用端回傳 Promise 時線先留在畫面上，選好才接；取消就收掉', async () => {
  const page = await board(open, { doc: doc(three()), setup: "opt.onLinkDrop = () => new Promise((ok) => { window.choose = ok; });" });
  const pull = async () => { await page.evaluate(() => window.s.clear()); await hoverAt(page, 200, 200); const p = await dotOf(page, 'bottom', 60, 40), to = await at(page, 60, 300); await dragFrom(page, p, to.x - p.x, to.y - p.y); };
  await pull();
  const drawn = () => page.evaluate(() => { const c = document.querySelector('.cv-lines'), p = window.s.toScreen(60, 200), k = c.width / c.clientWidth, d = c.getContext('2d').getImageData((p.x - 3) * k, p.y * k, 7 * k, 1).data; let on = 0; for (let i = 3; i < d.length; i += 4) on += d[i] > 60; return on > 0; });
  assert.equal(await drawn(), true, '等待選擇時線還在');
  await page.evaluate(() => window.choose('c')); await frames(page);
  assert.deepEqual((await edges(page)).map((e) => e.to.node), ['c']);
  await pull();
  await page.evaluate(() => window.choose(null)); await frames(page);
  assert.equal((await edges(page)).length, 1);
  assert.equal(await drawn(), false);
  // 等待時點了別的地方：之後才選也不會突然冒出一條線
  await pull();
  await click(page, 220, 330);
  await page.evaluate(() => window.choose('b')); await frames(page);
  assert.equal((await edges(page)).length, 1);
});

test('點一下圓點：在那一邊長出下一個節點', async () => {
  const page = await board(open, { doc: doc([box('a', 0, 0)]), setup: "opt.onLinkDrop = (o) => { log.push(['link', { side: o.side, x: o.x, y: o.y }]); return { add: { type: 'shape', w: 120, h: 80, data: { shape: 'round', text: '' } } }; };" });
  const p = await dotOf(page, 'right', 60, 40);
  await page.mouse.click(p.x, p.y); await frames(page);
  const [l] = await calls(page, 'link');
  assert.equal(l[1].side, 'right');
  const all = await page.evaluate(() => window.s.getDoc()), made = all.nodes.find((n) => n.id !== 'a');
  assert.equal(made.x, 210); assert.equal(made.y, 0);
  assert.deepEqual(all.edges.map((e) => [e.from.node, e.from.side, e.to.node]), [['a', 'right', made.id]]);
});

test('沒給 onLinkDrop 時，拉到空白處就是停在空白處的箭頭；不允許自由線頭就什麼都不做', async () => {
  const page = await board(open, { doc: doc(three()) });
  let p = await dotOf(page, 'bottom', 60, 40), to = await at(page, 60, 300);
  await dragFrom(page, p, to.x - p.x, to.y - p.y);
  assert.deepEqual((await edges(page))[0].to, { x: 60, y: 300 });
  const other = await board(open, { doc: doc(three()), options: { freeEdges: false } });
  p = await dotOf(other, 'bottom', 60, 40); to = await at(other, 60, 300);
  await dragFrom(other, p, to.x - p.x, to.y - p.y);
  assert.equal((await edges(other)).length, 0);
});

const ports = "opt.nodeTypes = { step: { label: '步驟', w: 160, h: 90, title: (n) => n.data.name, ports: (n) => [{ id: 'in', side: 'left', kind: 'in' }, { id: 'yes', side: 'right', at: 0.3, kind: 'out', label: '是' }, { id: 'no', side: 'right', at: 0.7, kind: 'out', label: '否' }], render(n, el) { el.textContent = n.data.name; el.className = 'cv-body cv-card'; } } };";
const step = (id, x, y) => ({ id, type: 'step', x, y, w: 160, h: 90, data: { name: id } });

test('有接點的節點只能從接點拉；往回拉也會存成「輸出到輸入」', async () => {
  const page = await board(open, { doc: doc([step('a', 0, 0), step('b', 320, 0)]), setup: ports });
  await hoverAt(page, 80, 45);
  assert.equal(await page.locator('.cv-grip.is-dot.is-on').count(), 0, '有接點就不出現四邊的圓點');
  await drag(page, [160, 27], [380, 45]);
  assert.deepEqual((await edges(page)).map((e) => [e.from, e.to]), [[{ node: 'a', port: 'yes' }, { node: 'b', port: 'in' }]]);
  // 從 b 的輸入往回拉到 a 的下面那個輸出
  await drag(page, [320, 45], [158, 64]);
  assert.deepEqual((await edges(page))[1].from, { node: 'a', port: 'no' });
  assert.deepEqual((await edges(page))[1].to, { node: 'b', port: 'in' });
  assert.deepEqual(page.errors, []);
  // 從同一個輸出接著再拉一條：要得到新的線，不是把剛剛那條搬走
  await page.evaluate(() => window.s.add({ type: 'step', x: 320, y: 200, w: 160, h: 90, data: { name: 'c' }, id: 'c' }));
  await drag(page, [160, 27], [380, 245]);
  await drag(page, [160, 27], [380, 45]);
  assert.deepEqual((await edges(page)).map((e) => [e.from.port, e.to.node]), [['yes', 'b'], ['no', 'b'], ['yes', 'c']]);
  // 點一下那條線，兩端的把手才出現
  assert.equal(await page.locator('.cv-grip.is-end.is-on').count(), 2);
});

test('同樣的線不會重複加，直接選到原本那條', async () => {
  const page = await board(open, { doc: doc([step('a', 0, 0), step('b', 320, 0)], [link('e', { node: 'a', port: 'yes' }, { node: 'b', port: 'in' })]), setup: ports });
  await drag(page, [160, 27], [380, 45]);
  assert.equal((await edges(page)).length, 1);
  assert.deepEqual((await selection(page)).edges, ['e']);
  assert.equal((await calls(page, 'change')).length, 0);
});

test('不能接的時候游標旁邊說原因，放手也不會接；報讀軟體聽得到', async () => {
  const page = await board(open, { doc: doc(three()), setup: "opt.canConnect = ({ from, to }) => (to.node === 'c' ? '這一步只能接在最後' : true);" });
  const p = await dotOf(page, 'right', 60, 40), c = await at(page, 380, 280);
  await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move(c.x, c.y, { steps: 6 }); await frames(page);
  assert.equal(await badge(page), '這一步只能接在最後');
  await page.mouse.up(); await frames(page);
  assert.equal(await badge(page), null);
  assert.equal((await edges(page)).length, 0);
  assert.match(await said(page), /這一步只能接在最後/);
});

test('不能接回自己；開了 loops 就會在旁邊繞一圈', async () => {
  const page = await board(open, { doc: doc([box('a', 0, 0, { w: 200, h: 160 })]) });
  let p = await dotOf(page, 'right', 100, 80), to = await at(page, 100, 80);
  await dragFrom(page, p, to.x - p.x, to.y - p.y);
  assert.equal((await edges(page)).length, 0);
  assert.match(await said(page), /不能接回自己/);
  const loop = await board(open, { doc: doc([box('a', 0, 0, { w: 200, h: 160 })]), options: { loops: true } });
  p = await dotOf(loop, 'right', 100, 80); to = await at(loop, 100, 80);
  await dragFrom(loop, p, to.x - p.x, to.y - p.y);
  assert.deepEqual((await edges(loop)).map((e) => [e.from.node, e.to.node]), [['a', 'a']]);
});

test('連線工具：點一個再點另一個，或直接拖；用完換回選取', async () => {
  const page = await board(open, { doc: doc(three()) });
  await page.evaluate(() => window.s.setTool('connect', { keep: true, edge: { kind: 'elbow', color: 'taro' } }));
  await click(page, 60, 40); await click(page, 380, 40);
  await drag(page, [380, 60], [380, 280]);
  const got = await edges(page);
  assert.deepEqual(got.map((e) => [e.from.node, e.to.node, e.kind, e.color]), [['a', 'b', 'elbow', 'taro'], ['b', 'c', 'elbow', 'taro']]);
  assert.equal(await page.evaluate(() => window.s.tool.name), 'connect', 'keep 的工具會留著');
  await page.evaluate(() => window.s.startConnect('a'));
  await click(page, 380, 280);
  assert.equal((await edges(page)).length, 3);
  assert.equal(await page.evaluate(() => window.s.tool.name), 'connect');
  await page.evaluate(() => { window.s.setTool('select'); window.s.startConnect('c'); });
  await click(page, 60, 40);
  assert.deepEqual((await edges(page)).slice(-1).map((e) => [e.from.node, e.to.node]), [['c', 'a']]);
  assert.equal(await page.evaluate(() => window.s.tool.name), 'select');
});

test('連線工具在空白處拖，畫出兩端都停在空白處的箭頭；之後可以整條搬走', async () => {
  const page = await board(open, { doc: doc([]) });
  await page.evaluate(() => window.s.setTool('connect'));
  await drag(page, [0, 300], [200, 300]);
  let [e] = await edges(page);
  assert.deepEqual([e.from, e.to], [{ x: 0, y: 300 }, { x: 200, y: 300 }]);
  await page.evaluate(() => window.s.clear());
  await drag(page, [100, 300], [100, 200], { keys: ['Control'] });
  [e] = await edges(page);
  assert.deepEqual([e.from, e.to], [{ x: 0, y: 200 }, { x: 200, y: 200 }]);
  await click(page, 100, 200); await page.keyboard.press('Delete'); await frames(page);
  assert.equal((await edges(page)).length, 0);
});

test('刪掉節點時接在上面的線一起刪，反向可以全部還原', async () => {
  const page = await board(open, { doc: doc(three(), [link('e', 'a', 'b'), link('f', 'b', 'c')]) });
  const start = await page.evaluate(() => JSON.stringify(window.s.getDoc()));
  await page.evaluate(() => { window.s.select('b'); window.s.remove(); });
  assert.equal((await edges(page)).length, 0);
  await page.evaluate(() => window.s.apply(window.log.find((l) => l[0] === 'change')[2].inverse));
  assert.equal(await page.evaluate(() => JSON.stringify(window.s.getDoc())), start);
});

test('反轉、改樣式、點選兩條線一起改', async () => {
  const page = await board(open, { doc: doc(three(), [link('e', 'a', 'b', { label: '甲', labelAt: 0.25 }), link('f', 'a', 'c')]) });
  await page.evaluate(() => { window.s.select([], { edges: ['e'] }); window.s.reverseEdges(); });
  let got = await edges(page);
  assert.deepEqual([got[0].from.node, got[0].to.node, got[0].labelAt], ['b', 'a', 0.75]);
  await page.evaluate(() => { window.s.select([], { edges: ['e', 'f'] }); window.s.style({ stroke: 'taro', strokeWidth: 3, dash: 'dash' }); });
  got = await edges(page);
  assert.deepEqual(got.map((e) => [e.color, e.width, e.dash]), [['taro', 3, 'dash'], ['taro', 3, 'dash']]);
  assert.equal((await calls(page, 'change')).length, 2);
});

test('唯讀時沒有圓點、也不能改接，但可以點選', async () => {
  const page = await board(open, { doc: doc(three(), [link('e', 'a', 'b')]), options: { readOnly: true } });
  await hoverAt(page, 60, 40);
  assert.equal(await page.locator('.cv-grip.is-on').count(), 0);
  await click(page, 220, 40);
  assert.deepEqual((await selection(page)).edges, ['e']);
  assert.equal(await page.locator('.cv-grip.is-on').count(), 0);
  await page.evaluate(() => window.s.editLabel('e'));
  assert.equal(await page.locator('.cv-label-edit').count(), 0);
});

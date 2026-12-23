// 畫布：鍵盤、編輯文字、剪貼簿、復原、無障礙走訪。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { board, click, frames, calls, forget, node, selection, at } from './canvas-kit.test.mjs';

let open, stop, done;
before(async () => { await new Promise((ready) => { done = withBrowser(async (b) => { open = b.open; ready(); await new Promise((r) => { stop = r; }); }); }); });
after(async () => { stop(); await done; });

const box = (id, x, y, w = 100, h = 80, more = {}) => ({ id, type: 'shape', x, y, w, h, data: { shape: 'rect', text: id }, ...more });
const doc = (nodes, edges = [], view = { x: 0, y: 0, zoom: 1 }) => ({ nodes, edges, view });
const near = (a, b, tol = 0.6, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} 應該是 ${b}，實際 ${a}`);
// 欄位順序不影響內容：比對前先排序
const sorted = (v) => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);
const text = (v) => JSON.stringify(sorted(typeof v === 'string' ? JSON.parse(v) : v));
const rest = (p) => p.waitForTimeout(260);

test('方向鍵：連按算一次操作；Shift 是 10；沒選東西時平移畫面', async () => {
  const p = await board(open, { doc: doc([box('a', 0, 0)]) });
  await p.evaluate(() => { s.select(['a']); s.focus(); }); await forget(p);
  for (let i = 0; i < 5; i++) await p.keyboard.press('ArrowRight');
  await p.keyboard.press('Shift+ArrowDown');
  await rest(p);
  const n = await node(p, 'a'), ch = await calls(p, 'change');
  assert.deepEqual([n.x, n.y], [5, 10]); assert.equal(ch.length, 1);
  assert.deepEqual([ch[0][2].inverse[0].value.x, ch[0][2].inverse[0].value.y], [0, 0]);
  await p.keyboard.press('Escape'); await p.keyboard.press('ArrowRight'); await frames(p);
  assert.ok((await p.evaluate(() => s.view)).x > 30);
});

test('⌘／Ctrl＋方向鍵改大小；逗號、句號旋轉；移動後馬上做別的事也不會漏掉', async () => {
  const p = await board(open, { doc: doc([box('a', 0, 0)]) });
  await p.evaluate(() => { s.select(['a']); s.focus(); }); await forget(p);
  await p.keyboard.press('Control+Shift+ArrowRight'); await rest(p);
  assert.equal((await node(p, 'a')).w, 110);
  await p.keyboard.press('.'); assert.equal((await node(p, 'a')).rot, 15);
  await p.keyboard.press('Shift+Comma'); assert.equal((await node(p, 'a')).rot, 14);
  await p.keyboard.press('ArrowRight'); await p.keyboard.press('Control+d');
  const d = await p.evaluate(() => s.getDoc().nodes);
  assert.equal(d.length, 2); assert.equal(d.find((n) => n.id === 'a').x, 1);
  near(d.find((n) => n.id !== 'a').x, 25);
});

test('Tab 依閱讀順序走訪並報讀標題，走到底就離開畫布', async () => {
  const p = await board(open, { doc: doc([box('c', 200, 200), box('b', 200, 0), box('a', 0, 0), box('h', 0, 100, 100, 80, { hidden: true })]) });
  await p.evaluate(() => s.focus());
  const seen = [];
  for (let i = 0; i < 3; i++) { await p.keyboard.press('Tab'); seen.push(await p.evaluate(() => [document.activeElement.dataset.id, document.activeElement.getAttribute('aria-label')])); }
  assert.deepEqual(seen.map((v) => v[0]), ['a', 'b', 'c']);
  assert.match(seen[0][1], /矩形：a/);
  assert.deepEqual((await selection(p)).ids, ['c']);
  await p.keyboard.press('Tab');
  assert.equal(await p.evaluate(() => document.activeElement.id), 'after');
  await p.keyboard.press('Shift+Tab');
  assert.ok(await p.evaluate(() => s.el.contains(document.activeElement)), '退得回畫布');
});

test('Tab 到畫面外的節點會把鏡頭帶過去', async () => {
  const p = await board(open, { doc: doc([box('a', 0, 0), box('far', 6000, 4000)]) });
  await p.evaluate(() => s.focus());
  await p.keyboard.press('Tab'); await p.keyboard.press('Tab'); await p.waitForTimeout(350);
  const q = await at(p, 6050, 4040);
  assert.ok(q.x > 0 && q.x < 1440 && q.y > 0 && q.y < 900);
  assert.equal(await p.evaluate(() => document.activeElement.dataset.id), 'far');
});

test('Alt＋方向鍵往那個方向走', async () => {
  const p = await board(open, { doc: doc([box('m', 0, 0), box('r', 300, 10), box('d', 0, 300), box('l', -300, 0)]) });
  await p.evaluate(() => { s.select(['m']); s.focus(); });
  await p.keyboard.press('Alt+ArrowRight'); assert.deepEqual((await selection(p)).ids, ['r']);
  await p.keyboard.press('Alt+ArrowLeft'); await p.keyboard.press('Alt+ArrowLeft'); assert.deepEqual((await selection(p)).ids, ['l']);
});

test('Enter 編輯、Esc 存檔並回到節點；編輯時方向鍵、Delete、字母都不會動到節點', async () => {
  const p = await board(open, { doc: doc([box('a', 0, 0)]) });
  await p.evaluate(() => { s.select(['a']); s.focus(); }); await forget(p);
  await p.keyboard.press('Enter');
  assert.equal(await p.evaluate(() => document.activeElement.tagName), 'TEXTAREA');
  await p.keyboard.type('v h p'); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('Delete'); await p.keyboard.press('Control+a');
  assert.equal((await calls(p, 'change')).length, 0);
  await p.keyboard.press('Escape');
  const n = await node(p, 'a'), ch = await calls(p, 'change');
  assert.equal(n.data.text, 'av h '); assert.equal(n.x, 0); assert.equal(ch.length, 1);
  assert.deepEqual(ch[0][1][0].value, { 'data.text': 'av h ' });
  assert.equal(await p.evaluate(() => document.activeElement.dataset.id), 'a');
  assert.equal((await calls(p, 'tool')).length, 0);
});

test('新增文字：打完字才算一次新增；沒打字就當沒發生', async () => {
  const p = await board(open);
  await p.evaluate(() => s.setTool('text'));
  await click(p, 0, 0); await p.keyboard.type('你好 world'); await click(p, 300, 300);
  let ch = await calls(p, 'change'), d = await p.evaluate(() => s.getDoc().nodes);
  assert.equal(ch.length, 1); assert.equal(ch[0][2].label, '新增文字'); assert.equal(ch[0][1][0].value.data.text, '你好 world'); assert.equal(d.length, 1);
  assert.ok(d[0].w > 60 && d[0].w < 130, '寬度跟著字：' + d[0].w);
  assert.equal(await p.evaluate(() => s.tool.name), 'select', '用完回到選取');
  await p.evaluate(() => s.setTool('text')); await click(p, 0, 200); await p.keyboard.press('Escape');
  ch = await calls(p, 'change'); d = await p.evaluate(() => s.getDoc().nodes);
  assert.equal(ch.length, 1); assert.equal(d.length, 1);
});

test('固定寬度的文字會跟著內容長高；便利貼塞不下才往下長', async () => {
  const p = await board(open, { doc: doc([{ id: 't', type: 'text', x: 0, y: 0, w: 120, h: 24, data: { text: '一' } }, { id: 'n', type: 'sticky', x: 300, y: 0, w: 120, h: 120, data: { text: '短' } }]) });
  await p.evaluate(() => s.edit('t')); await p.keyboard.type('二三四五六七八九十一二三四五六七八九十'); await p.keyboard.press('Escape');
  const t = await node(p, 't');
  assert.ok(t.h > 60 && t.w === 120, `${t.w}×${t.h}`);
  await p.evaluate(() => s.edit('n')); await p.keyboard.type('兩個字'); await p.keyboard.press('Escape');
  assert.equal((await node(p, 'n')).h, 120);
  await p.evaluate(() => s.edit('n')); await p.keyboard.type('很長很長的內容'.repeat(16)); await p.keyboard.press('Escape');
  assert.ok((await node(p, 'n')).h > 180);
});

test('複製、剪下、貼上：連線跟著、群組跟著、貼上在滑鼠位置；跨畫布也行', async () => {
  const nodes = [box('a', -300, 0, 100, 80, { groupId: 'g' }), box('b', -100, 0, 100, 80, { groupId: 'g' }), { id: 'g', type: 'group' }, box('c', 200, 0)];
  const p = await board(open, { doc: doc(nodes, [{ id: 'e', from: { node: 'a' }, to: { node: 'b' }, label: '線' }, { id: 'e2', from: { node: 'b' }, to: { node: 'c' } }]) });
  await p.evaluate(() => { s.select(['g']); s.focus(); });
  await p.keyboard.press('Control+c');
  const q = await at(p, 0, 300); await p.mouse.move(q.x, q.y); await frames(p);
  await p.keyboard.press('Control+v');
  let d = await p.evaluate(() => s.getDoc());
  assert.equal(d.nodes.length, 7); assert.equal(d.edges.length, 3, '只帶走兩端都在裡面的線');
  const copy = d.nodes.filter((n) => !['a', 'b', 'c', 'g'].includes(n.id) && n.type !== 'group');
  assert.ok(copy[0].groupId && copy[0].groupId === copy[1].groupId && copy[0].groupId !== 'g');
  near((copy[0].x + copy[1].x + 100) / 2, 0, 2); near(copy[0].y + 40, 300, 2);
  await p.evaluate(() => { s.select(['c']); s.focus(); }); await p.keyboard.press('Control+x');
  assert.equal(await node(p, 'c'), null);
  // 另一張畫布（同一頁）
  await p.evaluate(() => { const h = document.createElement('div'); h.style.cssText = 'position:fixed;inset:0'; document.body.append(h); window.t = createSurface(h, {}); t.focus(); });
  await p.keyboard.press('Control+v');
  d = await p.evaluate(() => t.getDoc()); assert.equal(d.nodes.length, 1); assert.equal(d.nodes[0].data.text, 'c');
  assert.deepEqual(p.errors, []);
});

test('貼上外面的文字：交給 onDropExternal，並給位置', async () => {
  const p = await board(open, { permissions: ['clipboard-read', 'clipboard-write'] });
  await p.evaluate(async () => { await navigator.clipboard.writeText('外面來的字'); s.focus(); });
  await p.keyboard.press('Control+v'); await frames(p);
  const c = (await calls(p, 'drop')).at(-1);
  assert.equal(c[1].text, '外面來的字'); assert.equal(c[3].from, 'paste'); assert.ok(Number.isFinite(c[2].x));
});

test('從外面拖進來：給世界座標、底下的節點', async () => {
  const p = await board(open, { doc: doc([box('a', 0, 0)], [], { x: 100, y: 50, zoom: 2 }) });
  const q = await at(p, 50, 40);
  await p.evaluate(([x, y]) => { const dt = new DataTransfer(); dt.setData('text/plain', 'hi'); for (const t of ['dragenter', 'dragover', 'drop']) document.elementFromPoint(x, y).dispatchEvent(new DragEvent(t, { bubbles: true, cancelable: true, clientX: x, clientY: y, dataTransfer: dt })); }, [q.x, q.y]);
  const c = (await calls(p, 'drop')).at(-1);
  near(c[2].x, 50); near(c[2].y, 40); assert.equal(c[3].node.id, 'a'); assert.equal(c[3].from, 'drop');
  assert.equal(await p.evaluate(() => s.el.classList.contains('is-drop')), false);
});

test('復原與重做：每種操作來回都要一模一樣', async () => {
  const nodes = [box('a', -300, 0), box('b', -100, 40), box('c', 200, 90), { id: 'f', type: 'frame', x: -400, y: 200, w: 300, h: 200, data: { title: 'F' } }, box('in', -350, 260, 80, 60, { parentId: 'f' })];
  const p = await board(open, { doc: doc(nodes, [{ id: 'e', from: { node: 'a' }, to: { node: 'b' } }]), options: { history: true, reducedMotion: true } });
  const steps = [`s.select(['a','b','c']); s.align('top')`, `s.select(['a','b','c']); s.distribute('x')`, `s.select(['a','b']); s.group()`, `s.lock(true, ['c'])`, `s.select(['f']); s.duplicate()`, `s.select(['f']); s.remove()`, `s.update('b', { 'style.fill': 'taro', 'data.text': '新' })`, `s.select(['b'], { exact: true }); s.order('back')`, `s.clear(); s.tidy('grid')`, `s.add({ type: 'sticky', x: 0, y: 0, data: { text: '便利貼' } })`, `s.addEdge('b', 'c', { label: '接' })`, `s.selectAll(); s.ungroup()`, `s.update('c', { w: 140 })`, `s.lock(false, ['c'])`, `s.select(['b','c']); s.flip('x')`, `s.select(['b','c']); s.matchSize('width')`];
  const snaps = [await p.evaluate(() => JSON.stringify(s.getDoc()))];
  for (const code of steps) { await p.evaluate((c) => { (0, eval)(c); }, code); snaps.push(await p.evaluate(() => JSON.stringify(s.getDoc()))); }
  const undone = await p.evaluate(() => { const out = []; while (s.canUndo) { s.undo(); out.push(JSON.stringify(s.getDoc())); } return out; });
  const uniq = (l) => l.map(text).filter((v, i, a) => v !== a[i - 1]);
  assert.ok(undone.every((v, i) => text(v) === uniq(snaps).slice(0, -1).reverse()[i]) && undone.length === uniq(snaps).length - 1, '一步一步退回去');
  const redone = await p.evaluate(() => { const out = []; while (s.canRedo) { s.redo(); out.push(JSON.stringify(s.getDoc())); } return out; });
  assert.ok(redone.every((v, i) => text(v) === uniq(snaps).slice(1)[i]) && redone.length === undone.length, '一步一步重做');
  assert.equal(undone.length, steps.length, '每一步都真的有改到東西');
  assert.deepEqual(p.errors, []);
});

test('使用端自己存的文件，用 applyPatches 跟著套，永遠和畫布一致', async () => {
  const p = await board(open, { doc: doc([box('a', 0, 0), box('b', 200, 0)], [{ id: 'e', from: { node: 'a' }, to: { node: 'b' } }]), setup: 'window.mine = opt.doc; opt.onChange = (ps) => { window.mine = mod.applyPatches(window.mine, ps); };' });
  await p.evaluate(() => { s.select(['a', 'b']); s.group(); s.duplicate(); s.select(['a'], { exact: true }); s.remove(); s.add({ type: 'text', data: { text: 'x' }, x: 5, y: 5 }); s.selectAll(); s.order('back'); });
  const [m, d] = await p.evaluate(() => [mine, s.getDoc()].map((v) => ({ n: v.nodes, e: v.edges })));
  assert.ok(text(m) === text(d));
});

test('快捷鍵：群組、上下層、全選、工具、縮放；注音輸入法開著也認得工具鍵', async () => {
  const p = await board(open, { doc: doc([box('a', 0, 0, 100, 80, { z: 1 }), box('b', 40, 20, 100, 80, { z: 2 })]) });
  await p.evaluate(() => s.focus());
  await p.keyboard.press('Control+a'); await p.keyboard.press('Control+g');
  assert.equal(await p.evaluate(() => s.getDoc().nodes.length), 3);
  await p.keyboard.press('Control+Shift+g'); await p.evaluate(() => s.select(['a'])); await p.keyboard.press(']');
  assert.deepEqual(await p.evaluate(() => s.getDoc().nodes.map((n) => n.id)), ['b', 'a']);
  await p.keyboard.press('p'); assert.equal(await p.evaluate(() => s.tool.name), 'pen');
  await p.evaluate(() => s.el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ㄘ', code: 'KeyH', bubbles: true }))); assert.equal(await p.evaluate(() => s.tool.name), 'hand');
  await p.keyboard.press('Escape'); assert.equal(await p.evaluate(() => s.tool.name), 'select');
  await p.keyboard.press('Control+Equal'); await p.waitForTimeout(300); assert.equal((await p.evaluate(() => s.view)).zoom, 1.25);
  await p.keyboard.press('Control+0'); await p.waitForTimeout(300); assert.equal((await p.evaluate(() => s.view)).zoom, 1);
  await p.keyboard.press('Shift+Digit1'); await p.waitForTimeout(350); near((await p.evaluate(() => s.view)).x, 70, 1);
});

test('只用鍵盤也能新增、連線、打開選單', async () => {
  const p = await board(open, { doc: doc([box('a', -200, 0), box('b', 200, 0)]) });
  await p.evaluate(() => { s.select(['a']); s.focus(); });
  await p.keyboard.press('c'); await p.keyboard.press('Alt+ArrowRight'); await p.keyboard.press('Enter');
  const e = await p.evaluate(() => s.getDoc().edges);
  assert.equal(e.length, 1); assert.deepEqual([e[0].from.node, e[0].to.node], ['a', 'b']);
  await p.keyboard.press('Enter'); await p.keyboard.type('標籤'); await p.keyboard.press('Enter');
  assert.equal((await p.evaluate(() => s.getDoc().edges))[0].label, '標籤');
  await p.keyboard.press('r'); await p.keyboard.press('Enter'); await p.keyboard.type('新的'); await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(() => s.getDoc().nodes.length), 3);
  await p.evaluate(() => s.select(['a'])); await p.keyboard.press('Shift+F10');
  const c = (await calls(p, 'context')); assert.equal(c.length, 1); assert.equal(c[0][1].node.id, 'a');
});

test('唯讀：能看、能選、能複製，不能改', async () => {
  const p = await board(open, { doc: doc([box('a', 0, 0)]), options: { readOnly: true } });
  await click(p, 50, 40); await p.keyboard.press('Delete'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('Control+d'); await p.keyboard.press('Enter');
  await p.evaluate(() => { s.update('a', { x: 9 }); s.add({ type: 'text' }); });
  const n = await p.evaluate(() => s.getDoc().nodes);
  assert.equal(n.length, 1); assert.equal(n[0].x, 0); assert.equal((await calls(p, 'change')).length, 0);
  assert.equal(await p.locator('.cv-grip.is-on').count(), 0);
  assert.equal((await calls(p, 'open')).length, 1, 'Enter 交給使用端打開');
});

test('輸入法組字中的 Enter、Esc 不會結束編輯', async () => {
  const p = await board(open, { doc: doc([box('a', 0, 0)]) });
  await p.evaluate(() => s.edit('a'));
  await p.evaluate(() => { for (const key of ['Enter', 'Escape']) document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, isComposing: true })); });
  assert.equal(await p.evaluate(() => s.editing), 'a');
});

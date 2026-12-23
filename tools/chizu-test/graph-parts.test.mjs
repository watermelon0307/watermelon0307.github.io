// 圖譜的零件：資料整理、搜尋、標籤排位、時間播放、鏡頭、斷行、SVG 筆。都不需要瀏覽器。
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildScene, fingerprint, findNodes, toTime, OTHER, CUSTOM } from '../../chizu/graph/scene.mjs';
import { Labeler, Boxes } from '../../chizu/graph/labels.mjs';
import { Clock } from '../../chizu/graph/clock.mjs';
import { Camera } from '../../chizu/graph/camera.mjs';
import { wrap, clip, clampLines, textWidth } from '../../chizu/graph/text.mjs';
import { SvgPen, isIconName, fileName, exportScale } from '../../chizu/graph/pen.mjs';
import { TONES } from '../../chizu/graph/color.mjs';
import { rng } from '../../chizu/graph/community.mjs';

const N = (id, more) => ({ id, title: id, ...more }), E = (from, to, more) => ({ from, to, ...more });
const tone = (scene, id) => TONES[scene.slot[scene.at.get(id)]];

// ---------- 資料整理 ----------
test('連線整理：重複的合併計重、方向不同的分開、平行的往兩邊彎、壞的略過', () => {
  const s = buildScene([N('a'), N('b'), N('c'), N('a', { title: '重複的 id' }), null, { title: '沒有 id' }], [E('a', 'b', { rel: '引用' }), E('b', 'a', { rel: '引用' }), E('a', 'b', { rel: '反駁', directed: true }), E('b', 'a', { rel: '反駁', directed: true }), E('a', 'x'), E('c', 'c')]);
  assert.equal(s.nodes.length, 3); assert.deepEqual(s.titles, ['a', 'b', 'c']); assert.equal(s.edges.length, 3); assert.deepEqual(s.edges.map((e) => e.count), [2, 1, 1]); assert.equal(s.edges[0].weight, 2);
  assert.equal(new Set(s.edges.map((e) => e.bend * (e.a < e.b ? 1 : -1))).size, 3, '三條平行線要分開'); assert.deepEqual([...s.deg], [1, 1, 0]); assert.deepEqual([...s.lone], [0, 0, 1]);
  const empty = buildScene([], []); assert.equal(empty.nodes.length, 0); assert.equal(buildScene(null, null).edges.length, 0);
});

test('篩選：藏起孤立、還沒建立的、自訂條件；局部圖只留走得到的', () => {
  const nodes = [N('a', { kind: 'note' }), N('b', { kind: 'task' }), N('c', { ghost: true }), N('d'), N('e')], edges = [E('a', 'b'), E('b', 'c'), E('b', 'e')], ids = (o) => buildScene(nodes, edges, o).nodes.map((n) => n.id).join('');
  assert.equal(ids({}), 'abcde'); assert.equal(ids({ orphans: false }), 'abce'); assert.equal(ids({ ghosts: false }), 'abde'); assert.equal(ids({ filter: (n) => n.kind !== 'task' && !n.ghost }), 'ade');
  assert.equal(ids({ focus: 'a', depth: 1 }), 'ab'); assert.equal(ids({ focus: 'a', depth: 2 }), 'abce'); assert.equal(ids({ focus: '沒有這個' }), 'abcde');
  const local = buildScene(nodes, edges, { focus: 'a', depth: 2 }); assert.equal(local.focus, 'a'); assert.equal(local.far.get('e'), 2);
});

test('顏色跟著種類走：各頁一致、換篩選不變色、超過八種歸到其他、自己指定的照指定', () => {
  const kinds = ['note', 'event', 'habit', 'person', 'project', 'task'], nodes = kinds.map((kind) => N(kind, { kind })), all = buildScene(nodes, []), want = { note: 'taro', event: 'sea', habit: 'matcha', person: 'strawberry', project: 'caramel', task: 'cheese' };
  for (const k of kinds) assert.equal(tone(all, k), want[k], k); assert.equal(all.cat.legend.find((l) => l.key === 'note').name, '筆記');
  const some = buildScene(nodes.filter((n) => n.id !== 'note' && n.id !== 'event'), [], {}, all); for (const k of ['habit', 'person', 'project', 'task']) assert.equal(tone(some, k), want[k], '拿掉別的種類，這一種不可以變色');
  const many = buildScene(Array.from({ length: 24 }, (_, i) => N('m' + i, { tags: ['標籤' + (i % 12)] })), [], { colorBy: 'tag' }), slots = many.cat.legend.map((l) => l.slot); assert.equal(slots.filter((s) => s >= 0).length, 8); assert.equal(new Set(slots.filter((s) => s >= 0)).size, 8); assert.equal(slots.filter((s) => s === OTHER).length, 4);
  assert.equal(buildScene([N('x', { color: '#123456' })], []).slot[0], CUSTOM); assert.equal(buildScene([N('x', { color: '#123456', kind: 'note' })], [], { colorBy: 'kind' }).slot[0], TONES.indexOf('taro'));
  assert.equal(buildScene([N('q', { kind: 'recipe' })], [], { kindNames: { recipe: '食譜' } }).cat.legend[0].name, '食譜'); assert.deepEqual(buildScene(nodes, [], { colorBy: 'none' }).cat.legend, []);
});

test('分群：有給 group 就照給的，沒給就自動分；群名用連線最多的節點', () => {
  const ring = (p) => [0, 1, 2, 3].flatMap((i) => [E(p + i, p + ((i + 1) % 4)), E(p + 0, p + i)]), nodes = [...'ab'].flatMap((p) => [0, 1, 2, 3].map((i) => N(p + i, { title: `${p} 的 ${i}` }))), edges = [...ring('a'), ...ring('b'), E('a1', 'b1')];
  const auto = buildScene(nodes, edges, { hulls: true }); assert.equal(auto.cluster.auto, true); assert.deepEqual(auto.cluster.list.map((g) => g.name).sort(), ['a 的 0', 'b 的 0']);
  const given = buildScene(nodes.map((n) => ({ ...n, group: n.id[0] })), edges, { hulls: true, groupNames: { a: '甲' } }); assert.deepEqual(given.cluster.list.map((g) => [g.name, g.size]), [['甲', 4], ['b', 4]]);
  assert.equal(buildScene(nodes, edges).cluster.list.length, 0, '用不到就不算');
});

test('內容沒變、指紋就一樣；換了連線或大小就不同', () => {
  const nodes = [N('a'), N('b'), N('c')], edges = [E('a', 'b')], f = (n, e, o) => fingerprint(buildScene(n, e, o)); assert.equal(f(nodes, edges), f(nodes.map((n) => ({ ...n, title: '改名', color: 'taro' })), [{ ...edges[0], rel: '改了名稱' }]));
  assert.notEqual(f(nodes, edges), f(nodes, [...edges, E('b', 'c')])); assert.notEqual(f(nodes, edges), f(nodes.slice(0, 2), edges));
});

test('搜尋：完全相同排最前、開頭次之；種類、標籤、別名也找得到；多個詞要全部出現', () => {
  const s = buildScene([N('1', { title: '起司蛋糕的歷史', kind: 'note' }), N('2', { title: '起司' }), N('3', { title: '抹茶起司', tags: ['甜點'] }), N('4', { title: 'Cheese Cake', aliases: ['起司蛋糕'] }), N('5', { title: '貓' })], []), hit = (q) => findNodes(s, q).map((i) => s.nodes[i].id);
  assert.deepEqual(hit('起司').slice(0, 2), ['2', '1']); assert.ok(hit('起司').includes('3') && hit('起司').includes('4')); assert.deepEqual(hit('甜點'), ['3']); assert.deepEqual(hit('筆記'), ['1']); assert.deepEqual(hit('起司 抹茶'), ['3']); assert.deepEqual(hit('CHEESE'), ['4']); assert.deepEqual(hit('  '), []); assert.deepEqual(hit('沒有'), []);
});

test('時間：日期算當地零點、數字與 ISO 都行、看不懂的當成沒有日期', () => {
  assert.equal(toTime('2026-12-23'), new Date(2026, 11, 23).getTime()); assert.equal(toTime('2026-12-23T01:00:00Z'), Date.UTC(2026, 11, 23, 1)); assert.equal(toTime(5), 5); assert.ok(Number.isNaN(toTime(null)) && Number.isNaN(toTime('不是日期')));
  const s = buildScene([N('a', { time: '2026-01-02' }), N('b', { time: '2026-01-01' }), N('c')], [E('a', 'b'), E('a', 'c')]); assert.deepEqual(s.times, [toTime('2026-01-01'), toTime('2026-01-02')]); assert.equal(s.time[2], -Infinity, '沒有日期的一直都在'); assert.equal(s.nodes[s.parent[0]].id, 'c', '從最早就在的鄰居旁邊長出來');
});

// ---------- 標籤 ----------
function frame(n, seed, more = {}) {
  const r = rng(seed), nodes = Array.from({ length: n }, (_, i) => N('n' + i, { title: ['起司', '抹茶巴斯克', '統計學重點整理與練習題', 'Reading list'][i % 4] + i })), scene = buildScene(nodes, Array.from({ length: n }, (_, i) => E('n' + i, 'n' + Math.floor(r() * n)))), w = 1200, h = 800;
  const px = Float32Array.from({ length: n }, () => 20 + r() * (w - 40)), py = Float32Array.from({ length: n }, () => 20 + r() * (h - 40)), pr = Float32Array.from(scene.r), all = Array.from({ length: n }, (_, i) => i);
  return { scene, theme: { font: { ui: 'x', title: 'x' }, weight: { title: 600, medium: 500, plain: 400 }, calm: true }, px, py, pr, shown: new Uint8Array(n).fill(1), seen: all, mood: new Float32Array(n), special: [], near: [], big: new Set(), labelLimit: 400, labelTop: 6, labelScale: 1, textScale: 1, z: 1, z2: 1, w, h, dt: 16, fading: false, ...more };
}
const crash = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.01 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.01;
test('標籤彼此不重疊、不壓到別的節點、不寫在工具列下面；選到的一定看得到', () => {
  for (const n of [12, 60, 240]) {
    const f = frame(n, n, { blocks: [{ x: 0, y: 0, w: 260, h: 60 }], special: [3], big: new Set([3]) }), lab = new Labeler(); lab.begin(f); const out = lab.nodes(f);
    assert.ok(out.length > Math.min(8, n / 2), `${n} 個節點只出現 ${out.length} 個名字`); assert.ok(out.some((l) => l.i === 3 && l.full));
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) assert.ok(!crash(out[i], out[j]), `${f.scene.titles[out[i].i]} 和 ${f.scene.titles[out[j].i]} 疊在一起`);
    for (const l of out) if (!l.full) { assert.ok(!crash(l, f.blocks[0]), '寫在工具列下面'); let hit = 0; for (const i of f.seen) if (i !== l.i) { const r = f.pr[i], ox = Math.min(l.x + l.w, f.px[i] + r) - Math.max(l.x, f.px[i] - r), oy = Math.min(l.y + l.h, f.py[i] + r) - Math.max(l.y, f.py[i] - r); if (ox > 0 && oy > 0) hit += ox * oy; } assert.ok(hit / (l.w * l.h) < 0.2, `${f.scene.titles[l.i]} 蓋住別的節點`); }
  }
});
test('節點動一點點時，標籤留在原來那一側', () => {
  const f = frame(60, 7), lab = new Labeler(); lab.begin(f); const was = new Map(lab.nodes(f).map((l) => [l.i, l.side])); let moved = 0, both = 0;
  for (let t = 0; t < 20; t++) { f.px = f.px.map((v, i) => v + ((i * 7 + t) % 3) - 1); lab.begin(f); for (const l of lab.nodes(f)) if (was.has(l.i)) { both++; if (was.get(l.i) !== l.side) moved++; was.set(l.i, l.side); } }
  assert.ok(moved / both < 0.02, `${both} 次裡換邊 ${moved} 次`);
});
test('縮小時只留重要的，放大才全部出現；占位表找得到跨格的大框', () => {
  const near = frame(200, 3), far = frame(200, 3); far.pr = far.pr.map((v) => v * 0.3); const count = (f) => { const l = new Labeler(); l.begin(f); return l.nodes(f).length; }; assert.ok(count(far) <= 8 && count(near) > 40);
  const b = new Boxes(); b.add(0, 0, 400, 300); assert.equal(b.cover(390, 290, 50, 50), Infinity); assert.equal(b.cover(401, 0, 50, 50), 0); b.add(500, 0, 20, 20, 9); assert.equal(b.cover(500, 0, 20, 20, 9), 0, '自己的節點不算擋到'); assert.equal(b.cover(500, 0, 40, 20), 0.5);
});

// ---------- 時間播放 ----------
test('播放：從第一個長到最後一個、進度與時間互相換算、拉回去會收起來', () => {
  const each = Float64Array.from([-Infinity, 100, 200, 200, 90000]), c = new Clock(); c.load([100, 200, 200, 90000], each); assert.equal(c.on, false); assert.equal(c.count(), 5); assert.equal(c.play(), true); assert.equal(c.count(), 1, '剛開始只有沒有日期的');
  let seen = 0, steps = 0; while (c.playing && steps++ < 4000) { c.step(16.7, false); assert.ok(c.count() >= seen); seen = c.count(); } assert.equal(seen, 5); assert.ok(steps * 16.7 >= 6000 && steps * 16.7 < 26000, '播放時間要讓人看得清楚');
  for (const u of [0, 0.2, 0.5, 0.9, 1]) assert.ok(Math.abs(c.progressOf(c.timeAt(u)) - u) < 0.35, String(u)); for (const t of [100, 150, 200, 5000, 90000]) assert.ok(Math.abs(c.timeAt(c.progressOf(t)) - t) < 1e-6 * t + 1e-6, String(t));
  c.set(150); for (let i = 0; i < 60; i++) c.step(16.7, false); assert.deepEqual([...c.born], [1, 1, 0, 0, 0]); c.set(null); for (let i = 0; i < 60; i++) c.step(16.7, false); assert.equal(c.born, null, '全部長好就不再佔記憶體'); assert.equal(c.on, false);
  const none = new Clock(); none.load([], Float64Array.from([-Infinity])); assert.equal(none.play(), false); assert.deepEqual(c.bars(3), [3, 0, 1]);
  const one = new Clock(); one.load([7], Float64Array.from([7])); assert.equal(one.play(), true); while (one.playing) one.step(50, true); assert.equal(one.count(), 1);
});
test('播放到一半資料更新：不會從頭來', () => {
  const c = new Clock(); c.load([1, 2], Float64Array.from([1, 2])); c.set(1); for (let i = 0; i < 40; i++) c.step(16, false); c.load([1, 2, 3], Float64Array.from([3, 1, 2]), (i) => i - 1); assert.deepEqual([...c.born], [0, 1, 0]); assert.equal(c.t, 1); c.load([], Float64Array.from([-Infinity]), () => -1); assert.equal(c.on, false, '有日期的都刪光了就回到全部顯示');
});

// ---------- 鏡頭 ----------
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} 應該是 ${b}`);
test('鏡頭：換算來回一致、縮放黏住游標、放得進畫面、避開工具列', () => {
  const c = new Camera({ min: 0.1, max: 4 }); c.size(1000, 600); c.set({ x: 30, y: -20, z: 1.5 }); const p = c.toWorld(200, 100); near(c.sx(p.x), 200); near(c.sy(p.y), 100);
  c.zoomAt(200, 100, 3); near(c.toWorld(200, 100).x, p.x); near(c.toWorld(200, 100).y, p.y); c.zoomAt(0, 0, 99); assert.equal(c.z, 4); c.zoomAt(0, 0, 0); assert.ok(c.z >= 0.1);
  c.inset = { top: 100, right: 0, bottom: 0, left: 200 }; c.set(c.fit({ x: 0, y: 0, w: 2000, h: 500 })); assert.ok(c.sx(0) >= 200 && c.sx(2000) <= 1000 && c.sy(0) >= 100 && c.sy(500) <= 600); near((c.sx(0) + c.sx(2000)) / 2, 600, 1e-3);
  c.set(c.fit({ x: 0, y: 0, w: 10, h: 10 })); assert.equal(c.z, 1, '東西很少時不要放得很大');
});
test('鏡頭：看不到才移動、被面板蓋住才讓開，飛行途中也算得準', () => {
  const c = new Camera(); c.size(800, 600); assert.equal(c.reveal({ x: -20, y: -20, w: 40, h: 40 }), null); c.set(c.reveal({ x: 600, y: 0, w: 40, h: 40 })); near(c.sx(640), 776);
  c.set({ x: 0, y: 0, z: 1 }); assert.equal(c.dodge({ x: 0, y: 0, w: 40, h: 40 }, { x: 600, y: 0, w: 200, h: 600 }), null); c.set(c.dodge({ x: 220, y: 0, w: 40, h: 40 }, { x: 600, y: 0, w: 200, h: 600 })); assert.ok(c.sx(260) <= 600 - 13);
  c.fly({ x: 1000, y: 0, z: 1 }, 0, 400); c.step(100); assert.equal(c.reveal({ x: 990, y: 0, w: 20, h: 20 }), null, '已經在飛過去的路上，不用再移'); assert.ok(c.moving); c.step(400); assert.equal(c.x, 1000); assert.equal(c.moving, false);
});
test('鏡頭：慣性會慢慢停，掉格也滑一樣遠', () => {
  const slide = (dt) => { const c = new Camera(); c.size(800, 600); c.throw(1, 0, 0); let t = 0; while (c.step(t += dt)) assert.ok(t < 5000); return c.x; }; assert.ok(slide(16) < -200 && slide(16) > -320); assert.ok(Math.abs(slide(16) - slide(50)) < 16); const c = new Camera(); c.throw(0.01, 0, 0); assert.equal(c.moving, false);
});

// ---------- 文字 ----------
const wide = (s) => [...s].reduce((w, ch) => w + (ch.charCodeAt(0) > 0x2e80 ? 10 : 5), 0);
test('斷行：不超過寬度、標點不在行首、英文字不拆、超長網址才硬切', () => {
  const long = '今天下午三點，和客戶討論「春季檔期」的提案（第二版）。Remember to bring the contract, 順便問 https://example.com/a/very/long/path/that/never/ends 的內容！';
  for (const max of [40, 63, 90, 200]) for (const l of wrap(long, max, wide)) { assert.ok(wide(l) <= max + 10, `${max}：${l}`); assert.ok(!/^[，。、；：！？）」]/.test(l), `標點在行首：${l}`); assert.ok(!/[（「]$/.test(l), `開引號在行尾：${l}`); }
  assert.ok(wrap(long, 90, wide).join('|').includes('contract')); assert.equal(wrap(long, 63, wide).join('').replace(/\s/g, ''), long.replace(/\s/g, '')); assert.deepEqual(wrap('一\n\n二', 50, wide), ['一', '', '二']); assert.deepEqual(wrap('', 50, wide), ['']); assert.deepEqual(wrap(null, 50, wide), ['']);
  assert.equal(clip('起司蛋糕食譜', 35, wide), '起司蛋…'); assert.equal(clip('起司', 35, wide), '起司'); assert.equal(clip('😀😀😀😀', 30, wide).includes('\ufffd'), false); assert.deepEqual(clampLines(['一二三', '四五六', '七'], 2, 30, wide), ['一二三', '四五…']); assert.ok(textWidth('起司', 20, 'x') === 40);
});

// ---------- SVG ----------
test('SVG 筆：座標照縮放平移、文字跳脫、群組與虛線', () => {
  const p = new SvgPen(); p.save(); p.translate(10, 20); p.scale(2); p.fillStyle = '#ff0000'; p.beginPath(); p.moveTo(0, 0); p.lineTo(5, 5); p.closePath(); p.fill(); p.lineWidth = 2; p.setLineDash([3, 2]); p.beginPath(); p.arc(0, 0, 4, 0, Math.PI * 2); p.stroke(); p.restore();
  p.font = "600 12px 'Noto Sans TC',sans-serif"; p.textAlign = 'center'; p.globalAlpha = 0.5; p.fillText('<b>"起司" & 茶</b>\u0001', 7, 9); p.group(0.3, (q) => q.fillRect(0, 0, 1, 1)); const svg = p.toString({ x: -5, y: -5, w: 50, h: 40, title: 'A & B', background: '#ffffff' });
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="-5 -5 50 40"/); assert.ok(svg.includes('d="M10 20L20 30Z" fill="#ff0000"')); assert.ok(svg.includes('stroke-width="4"') && svg.includes('stroke-dasharray="6 4"')); assert.ok(svg.includes('<title>A &amp; B</title>'));
  assert.ok(svg.includes('&lt;b&gt;&quot;起司&quot; &amp; 茶&lt;/b&gt;</text>') && svg.includes('text-anchor="middle"') && svg.includes('fill-opacity="0.5"')); assert.ok(svg.includes('<g opacity="0.3">')); assert.equal((svg.match(/<g/g) || []).length, (svg.match(/<\/g>/g) || []).length);
});
test('檔名、圖示名稱、匯出尺寸的上限', () => {
  assert.equal(fileName('A/B: "起司"?', 'png', '圖譜'), 'A B 起司.png'); assert.equal(fileName('', 'svg', '圖譜'), '圖譜.svg'); assert.equal(isIconName('check-circle'), true); assert.equal(isIconName('🧀'), false); assert.equal(exportScale(1000, 800, 2), 2); const k = exportScale(30000, 20000, 2); assert.ok(30000 * k <= 8192 && 30000 * k * 20000 * k <= 16777217);
});

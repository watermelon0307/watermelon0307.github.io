// 心智圖的編輯邏輯：樹的動作、復原重做、拖曳落點、六種造型 × 八種結構的排版。都不需要瀏覽器。
import test from 'node:test';
import assert from 'node:assert/strict';
import * as ops from '../../chizu/graph/mind-ops.mjs';
import { MindEditor } from '../../chizu/graph/mind-editor.mjs';
import { outlineToTree, treeToOutline } from '../../chizu/graph/outline.mjs';
import { dropSlots, pickSlot, family } from '../../chizu/graph/mind-drop.mjs';
import { buildMap, newMemo, still, foldSpot, LOOKS, STRUCTURE_NAME } from '../../chizu/graph/mind-draw.mjs';
import { SvgPen } from '../../chizu/graph/pen.mjs';
import { palette, parse, toHex, BRAND } from '../../chizu/graph/color.mjs';
import { rng } from '../../chizu/graph/community.mjs';

const T = (text) => outlineToTree(text), shape = (n) => n.text + (n.children.length ? `(${n.children.map(shape).join(',')})` : ''), at = (t, text) => { let hit = null; ops.walk(t, (n) => { if (n.text === text) hit ||= n; }); return hit; }, id = (t, text) => at(t, text).id;
const base = () => T('根\n  甲\n    1\n    2\n  乙\n    3\n  丙');

// ---------- 樹的動作 ----------
test('新增、刪除、搬動：不改原本的樹，沒變就回傳同一個物件', () => {
  const t = base(), before = JSON.stringify(t), n = (text) => ops.newNode(text);
  assert.equal(shape(ops.addChild(t, id(t, '甲'), n('新'))), '根(甲(1,2,新),乙(3),丙)'); assert.equal(shape(ops.addChild(t, id(t, '甲'), n('新'), 0)), '根(甲(新,1,2),乙(3),丙)');
  assert.equal(shape(ops.addSibling(t, id(t, '乙'), n('新'))), '根(甲(1,2),乙(3),新,丙)'); assert.equal(shape(ops.addSibling(t, id(t, '乙'), n('新'), 'before')), '根(甲(1,2),新,乙(3),丙)'); assert.equal(shape(ops.addSibling(t, t.id, n('新'))), '根(甲(1,2),乙(3),丙,新)', '中心主題沒有同層，就變成分支');
  assert.equal(shape(ops.remove(t, id(t, '甲'))), '根(乙(3),丙)'); assert.equal(ops.remove(t, t.id), t, '中心主題刪不掉'); assert.equal(ops.remove(t, '沒有'), t);
  assert.equal(ops.nextAfterRemove(t, id(t, '乙')), id(t, '丙')); assert.equal(ops.nextAfterRemove(t, id(t, '丙')), id(t, '乙')); assert.equal(ops.nextAfterRemove(t, id(t, '3')), id(t, '乙'));
  assert.equal(ops.update(t, id(t, '乙'), { text: '乙' }), t); assert.equal(at(ops.update(t, id(t, '乙'), { color: 'taro' }), '乙').color, 'taro'); assert.equal('color' in at(ops.update(ops.update(t, id(t, '乙'), { color: 'taro' }), id(t, '乙'), { color: undefined }), '乙'), false);
  const moved = ops.move(t, id(t, '1'), id(t, '乙')); assert.equal(shape(moved), '根(甲(2),乙(3,1),丙)'); assert.equal(moved.children[2], t.children[2], '沒動到的分支是同一個物件'); assert.equal(JSON.stringify(t), before);
});
test('搬到自己底下、同一個位置：不動；同層往後搬不會差一格', () => {
  const t = base(); assert.equal(ops.move(t, id(t, '甲'), id(t, '1')), t); assert.equal(ops.move(t, t.id, id(t, '1')), t); assert.equal(ops.move(t, id(t, '甲'), '沒有'), t); assert.equal(ops.move(t, id(t, '甲'), t.id, 0), t); assert.equal(ops.move(t, id(t, '甲'), t.id, 1), t);
  assert.equal(shape(ops.move(t, id(t, '甲'), t.id, 2)), '根(乙(3),甲(1,2),丙)'); assert.equal(shape(ops.move(t, id(t, '甲'), t.id, 3)), '根(乙(3),丙,甲(1,2))'); assert.equal(shape(ops.move(t, id(t, '丙'), t.id, 0)), '根(丙,甲(1,2),乙(3))');
});
test('升一層、降一層、上下移、收合、只展開到第幾層', () => {
  const t = base(); assert.equal(shape(ops.indent(t, id(t, '乙'))), '根(甲(1,2,乙(3)),丙)'); assert.equal(ops.indent(t, id(t, '甲')), t, '第一個沒有前面的兄弟'); assert.equal(shape(ops.outdent(t, id(t, '1'))), '根(甲(2),1,乙(3),丙)'); assert.equal(ops.outdent(t, id(t, '甲')), t);
  assert.equal(shape(ops.shiftBy(t, id(t, '甲'), 1)), '根(乙(3),甲(1,2),丙)'); assert.equal(shape(ops.shiftBy(t, id(t, '丙'), -1)), '根(甲(1,2),丙,乙(3))'); assert.equal(ops.shiftBy(t, id(t, '甲'), -1), t);
  assert.equal(at(ops.fold(t, id(t, '甲')), '甲').collapsed, true); assert.equal(ops.fold(t, id(t, '丙')), t, '沒有子節點就沒得收'); assert.equal(ops.fold(t, id(t, '甲'), false), t);
  const one = ops.foldTo(t, 1); assert.deepEqual([one.collapsed, at(one, '甲').collapsed, at(one, '丙').collapsed], [undefined, true, undefined]); assert.equal(ops.foldTo(ops.foldTo(t, 1), Infinity).children[0].collapsed, undefined); assert.equal(ops.foldTo(t, Infinity), t);
  assert.equal(at(ops.addChild(ops.fold(t, id(t, '甲')), id(t, '甲'), ops.newNode('新')), '甲').collapsed, undefined, '加東西進收起來的節點，要打開才看得到');
});
test('畫面上顯示的文字不帶行內記號', () => {
  assert.equal(ops.plain('看 **重點** 和 ~~刪掉~~、==標記==、`程式`、[[起司|乳酪]]、[網頁](https://a.b)'), '看 重點 和 刪掉、標記、程式、乳酪、網頁'); assert.equal(ops.plain('5 * 3 ** 2'), '5 * 3 ** 2'); assert.equal(ops.plain(null), '');
});

// ---------- 編輯狀態 ----------
function editor(tree = base(), more) { const log = { change: 0, select: [] }, ed = new MindEditor(tree, { onChange: () => log.change++, onSelect: (v) => log.select.push(v) }, more); return { ed, log }; }
test('復原與重做：新增加打字算一步、隨便按 2,000 次也退得回去', () => {
  const { ed } = editor(), start = treeToOutline(ed.tree); ed.pick(id(ed.tree, '甲')); const n = ed.child(); ed.setText(n, '起司'); assert.equal(shape(ed.tree), '根(甲(1,2,起司),乙(3),丙)'); ed.undo(); assert.equal(treeToOutline(ed.tree), start, '一次就回到新增之前'); assert.equal(ed.select, id(ed.tree, '甲')); ed.redo(); assert.equal(shape(ed.tree), '根(甲(1,2,起司),乙(3),丙)'); ed.setText(n, '乳酪'); ed.undo(); assert.equal(at(ed.tree, '起司').id, n, '之後改字另外算一步');
  const r = rng(5), pick = () => { const all = []; ops.walk(ed.tree, (k) => all.push(k.id)); ed.pick(all[Math.floor(r() * all.length)]); };
  const act = [() => ed.setText(ed.child(), 'c' + Math.floor(r() * 99)), () => ed.setText(ed.sibling(), 's'), () => ed.sibling('before'), () => ed.remove(), () => ed.duplicate(), () => ed.indent(), () => ed.outdent(), () => ed.shift(1), () => ed.shift(-1), () => ed.fold(), () => ed.toggleDone(), () => ed.set({ color: 'sea' }), () => ed.paste('x\n  y\nz')], history = [];
  const fresh = editor().ed; Object.assign(ed, { tree: fresh.tree, past: [], future: [], select: null }); const origin = treeToOutline(ed.tree);
  for (let k = 0; k < 2000; k++) { pick(); const was = treeToOutline(ed.tree), top = ed.past.at(-1); act[Math.floor(r() * act.length)](); if (ed.past.at(-1) !== top) history.push(was); const ids = []; ops.walk(ed.tree, (m) => ids.push(m.id)); assert.equal(new Set(ids).size, ids.length, 'id 重複'); if (ops.count(ed.tree) > 400) { ed.load(fresh.tree); history.length = 0; } }
  const last = treeToOutline(ed.tree); let steps = 0; while (ed.canUndo) { ed.undo(); steps++; const want = history[history.length - steps]; if (want !== undefined) assert.equal(treeToOutline(ed.tree), want); } if (steps < 300) assert.equal(treeToOutline(ed.tree), origin); while (ed.canRedo) ed.redo(); assert.equal(treeToOutline(ed.tree), last);
});
test('新增後什麼都沒打就放棄：不留下空節點，也不留一步空的復原', () => {
  const { ed } = editor(), start = ed.tree; ed.pick(id(ed.tree, '乙')); ed.sibling(); assert.equal(ed.tree.children.length, 4); ed.forget(); assert.equal(ed.tree, start); assert.equal(ed.canUndo, false); assert.equal(ed.select, id(ed.tree, '乙'));
});
test('選到的節點被收進去：改選看得到的那一層；換掉內容後復原重新開始', () => {
  const { ed, log } = editor(); ed.pick(id(ed.tree, '1')); ed.fold(id(ed.tree, '甲')); assert.equal(ed.select, id(ed.tree, '甲')); ed.pick(id(ed.tree, '2')); assert.equal(ed.select, id(ed.tree, '甲')); assert.ok(log.select.length >= 2); ed.load(outlineToTree('別的\n  一', { prev: ed.tree })); assert.equal(ed.select, null, '新的節點不可以撿到舊節點的號碼'); assert.equal(ed.canUndo, false); assert.equal(ed.node, null);
});
test('唯讀：什麼都改不了，但可以收合來看，也不會通知外面', () => {
  const { ed, log } = editor(base(), { readOnly: true }), text = shape(ed.tree); ed.pick(id(ed.tree, '甲')); for (const act of [() => ed.child(), () => ed.sibling(), () => ed.remove(), () => ed.duplicate(), () => ed.indent(), () => ed.shift(1), () => ed.set({ color: 'sea' }), () => ed.toggleDone(), () => ed.paste('x'), () => ed.move(id(ed.tree, '甲'), id(ed.tree, '丙'))]) assert.ok(!act()); assert.equal(shape(ed.tree), text); assert.equal(ed.fold(), true); assert.equal(at(ed.tree, '甲').collapsed, true); assert.equal(ed.foldTo(Infinity), true); assert.equal(log.change, 0);
});
test('剪貼用的是大綱文字：貼進來的有自己的 id；中心主題不能刪、不能複製一份', () => {
  const { ed } = editor(); ed.pick(id(ed.tree, '甲')); const text = ed.copy(); assert.equal(text, '- 甲\n  - 1\n  - 2'); ed.pick(id(ed.tree, '丙')); ed.paste(text); assert.equal(shape(ed.tree), '根(甲(1,2),乙(3),丙(甲(1,2)))'); ed.pick(id(ed.tree, '丙')); ed.paste('一\n二'); assert.equal(shape(at(ed.tree, '丙')), '丙(甲(1,2),一,二)'); assert.equal(ed.paste('  '), null); ed.pick(ed.tree.id); assert.equal(ed.remove(), false); assert.equal(ed.duplicate(), null);
  ed.pick(id(ed.tree, '乙')); ed.toggleDone(); assert.equal(ed.node.done, false); ed.toggleDone(); assert.equal(ed.node.done, true);
});

// ---------- 排版與畫 ----------
const font = { ui: "'Noto Sans TC'", title: "'jf-openhuninn'", hand: "'Iansui'", num: 'x' }, hex = (s) => parse(s), dark = false, brand = Object.fromEntries(Object.entries(BRAND).map(([k, v]) => [k, hex(v)]));
const theme = { key: 'test', dark, bg: hex('#fffaf0'), surface: hex('#ffffff'), raised: hex('#ffffff'), ink: hex('#3a2e25'), ink2: hex('#6b5b4d'), ink3: hex('#8a7a6b'), accent: hex('#ffd66b'), accentInk: hex('#3a2e25'), accent2: hex('#e9af63'), accentSoft: hex('#fff3d1'), accentLine: hex('#d99a2b'), tone: { matcha: { base: brand.matcha } }, nodes: palette(brand, dark), other: hex('#b0a498'), font, weight: { title: 600, medium: 500, plain: 400 }, stroke: 1.6, scale: 1, calm: true, of: (v) => parse(v) || hex('#999999') };
const words = ['起司', '下午三點和客戶開會討論春季檔期的提案', '買牛奶', 'Roadmap for the second quarter', '一行\n兩行', '貓', '預算'];
function grow(n, seed) { const r = rng(seed), all = [{ id: 'n0', text: '中心主題', children: [] }]; for (let i = 1; i < n; i++) { const p = all[Math.floor(r() * Math.min(all.length, 1 + i * 0.7))], k = { id: 'n' + i, text: words[Math.floor(r() * words.length)] + i, children: [] }; if (r() < 0.15) k.icon = 'star'; if (r() < 0.15) k.done = r() < 0.5; if (r() < 0.1) k.note = '備註'; if (r() < 0.1) k.link = 'https://a.b'; p.children.push(k); all.push(k); } return all[0]; }
const KEYS = Object.keys(STRUCTURE_NAME);

test('六種造型 × 八種結構：節點不重疊、字放得進框裡、畫得出沒有壞座標的 SVG', () => {
  for (const { key: look } of LOOKS) for (const structure of KEYS) {
    const map = buildMap(grow(40, 3), { structure, look }, theme); assert.equal(map.items.length, 40);
    for (let i = 0; i < map.items.length; i++) {
      const a = map.items[i]; assert.ok(a.m.textX + a.m.textW <= a.w + 0.5 && a.m.lines.length * a.m.lh <= a.h + 0.5, `${look}/${structure}：字超出框`); for (const m of a.m.marks) assert.ok(m.x - m.s / 2 >= -0.5 && m.x + m.s / 2 <= a.w + 0.5, '圖示超出框');
      for (let j = i + 1; j < map.items.length; j++) { const b = map.items[j]; assert.ok(Math.abs(a.cx - b.cx) >= (a.w + b.w) / 2 - 0.5 || Math.abs(a.cy - b.cy) >= (a.h + b.h) / 2 - 0.5, `${look}/${structure}：${a.node.text} 和 ${b.node.text} 疊在一起`); }
    }
    const s = still(map, theme), pen = new SvgPen(); s.draw(pen); const svg = pen.toString({ w: s.w, h: s.h }); assert.ok(!/NaN|undefined|Infinity/.test(svg), `${look}/${structure}`); assert.ok((svg.match(/<text/g) || []).length >= 40);
  }
});
test('加一支、刪一支：其他分支不換邊、不換色；每支顏色不同', () => {
  const memo = newMemo(); let t = T('根\n' + 'ABCDEF'.split('').map((c) => `  ${c}`).join('\n')); const look = () => new Map(buildMap(t, {}, theme, memo).items.filter((i) => i.depth === 1).map((i) => [i.node.text, [i.side, toHex(i.color)]])), first = look(); assert.equal(new Set([...first.values()].map((v) => v[1])).size, 6); assert.equal([...first.values()].filter((v) => v[0] === 'left').length, 3);
  t = ops.addChild(t, t.id, ops.newNode('G'), 0); const next = look(); for (const [k, v] of first) assert.deepEqual(next.get(k), v, k); t = ops.remove(t, id(t, 'B')); const then = look(); for (const [k, v] of first) if (k !== 'B') assert.deepEqual(then.get(k), v, k);
});
test('改一個字只重量那一個節點（一千個節點打字也不卡）', () => {
  let t = grow(1000, 9); const memo = newMemo(), one = () => { const s = performance.now(); buildMap(t, { structure: 'right' }, theme, memo); return performance.now() - s; }; one(); const sizes = new Map(memo.sizes); const target = 'n500'; t = ops.update(t, target, { text: '改過了' }); const ms = Math.min(...Array.from({ length: 5 }, one)); let kept = 0; for (const [k, v] of memo.sizes) if (sizes.get(k)?.m === v.m) kept++; assert.ok(kept > 970, `${kept} 個沿用`); assert.ok(ms < 60, `${ms.toFixed(1)} ms`);
});

// 提示線畫在哪兩個兄弟中間，放下去就真的排在那兩個中間。用幾何位置獨立對照，不看程式給的 index
test('拖曳落點：八種結構，提示線的位置和放下後的順序一致', () => {
  let checked = 0;
  for (const structure of KEYS) for (const seed of [2, 5, 8]) {
    const t = grow(24, seed), memo = newMemo(), map = buildMap(t, { structure }, theme, memo), drag = map.items.filter((i) => i.depth === 1)[1].id, slots = dropSlots(map, drag), mine = family(map, drag); assert.ok(slots.length > map.items.length - mine.size, structure);
    for (const s of slots) {
      assert.ok(!mine.has(s.parent), '不能放到自己底下'); for (const p of [s.a, s.b]) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y), structure);
      const next = ops.move(t, drag, s.parent, s.index, s.side ? { side: s.side } : {}), up = ops.find(next, drag), sib = up.parent.children; assert.equal(up.parent.id, s.parent, structure);
      // 左右、上下兩排的結構，要拿同一側的兄弟來比
      const spot = { x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 }, home = map.at.get(s.parent), row = sib.filter((k) => k.id !== drag && map.at.has(k.id)).map((k) => map.at.get(k.id)).filter((k) => !s.side || k.side === s.side); if (!row.length || home.depth === 0 && structure === 'fishbone') continue;
      if (structure === 'radial') { const turn = (p) => (Math.atan2(p.y - home.cy, p.x - home.cx) + 2 * Math.PI) % (2 * Math.PI), me = turn(spot), prev = sib[up.index - 1] && turn({ x: map.at.get(sib[up.index - 1].id).cx, y: map.at.get(sib[up.index - 1].id).cy }), after = sib[up.index + 1] && turn({ x: map.at.get(sib[up.index + 1].id).cx, y: map.at.get(sib[up.index + 1].id).cy }); if (prev !== undefined && after !== undefined) { const gap = (a, b) => (b - a + 2 * Math.PI) % (2 * Math.PI); assert.ok(gap(prev, me) <= gap(prev, after) + 1e-6, `放射：${s.parent}#${s.index}`); checked++; } continue; }
      // 兄弟排成直的還是橫的：上下範圍互相錯開的就是直的。組織圖同一排裡直的橫的都有，照提示線的方向比
      const one = row.length === 1, mixed = structure === 'org' || structure === 'up', stacked = row.every((i, m) => row.every((j, k) => k <= m || Math.abs(i.cy - j.cy) >= (i.h + j.h) / 2 - 0.5)), axis = one || mixed ? (Math.abs(s.a.y - s.b.y) < 1 ? 'y' : 'x') : stacked ? 'y' : 'x', c = axis === 'y' ? 'cy' : 'cx';
      const order = sib.filter((k) => k.id === drag || row.some((i) => i.id === k.id)), i = order.findIndex((k) => k.id === drag), of = (k) => map.at.get(k.id)[c], flip = !one && !mixed && of(order.filter((k) => k.id !== drag)[0]) > of(order.filter((k) => k.id !== drag).at(-1)) ? -1 : 1;
      if (order[i - 1]) assert.ok((spot[axis] - of(order[i - 1])) * flip > 0, `${structure}：${s.parent}#${s.index} 提示線在前一個的前面`); if (order[i + 1]) assert.ok((of(order[i + 1]) - spot[axis]) * flip > 0, `${structure}：${s.parent}#${s.index} 提示線在後一個的後面`); checked++;
    }
  }
  assert.ok(checked > 400, `只檢查了 ${checked} 個落點`);
});
test('放在節點中間變成它的子節點、靠邊排在它前後、太遠就取消', () => {
  const t = base(), map = buildMap(t, { structure: 'right' }, theme), drag = id(t, '丙'), slots = dropSlots(map, drag), to = map.at.get(id(t, '甲')), pick = (dx, dy) => pickSlot(slots, map, drag, { x: to.cx + dx * to.w, y: to.cy + dy * to.h });
  const into = pick(0, 0); assert.deepEqual([into.parent, into.into, into.index], [to.id, true, 2]); const before = pick(0, -0.45); assert.deepEqual([before.parent, before.index], [t.id, 0]); const after = pick(0, 0.45); assert.deepEqual([after.parent, after.index], [t.id, 1]); assert.equal(pickSlot(slots, map, drag, { x: 9999, y: 9999 }), null); assert.equal(shape(ops.move(t, drag, into.parent, into.index)), '根(甲(1,2,丙),乙(3))');
  const both = buildMap(t, { structure: 'both' }, theme), root = both.at.get(t.id), side = pickSlot(dropSlots(both, drag), both, drag, { x: root.cx - root.w, y: root.cy }); assert.equal(side.side, 'left'); assert.equal(at(ops.move(t, drag, side.parent, side.index, { side: side.side }), '丙').side, 'left');
});
test('收合鈕在節點外面，不會蓋住字', () => {
  for (const structure of KEYS) { const map = buildMap(ops.foldTo(grow(24, 4), 1), { structure }, theme); for (const i of map.items) if (i.depth) { const p = foldSpot(map, i, { x: i.cx, y: i.cy }); assert.ok(Math.abs(p.x - i.cx) >= i.w / 2 + 2 || Math.abs(p.y - i.cy) >= i.h / 2 + 2, structure); assert.ok(Math.hypot(p.x - i.cx, p.y - i.cy) < Math.hypot(i.w, i.h) / 2 + 30, structure); } }
});

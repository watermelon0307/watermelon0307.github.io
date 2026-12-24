// 分割畫面怎麼排。純計算：不碰畫面、不碰設定，Node 也能跑。
// 一格寫成代號（'a'）；幾格排在一起寫成 { dir: 'row' 左右｜'col' 上下, kids: [代號，或再一層], r: [各佔幾份] }：
//   { dir: 'row', kids: ['a', { dir: 'col', kids: ['b', 'c'], r: [1, 1] }], r: [3, 2] }　左邊一格、右邊上下兩格
// 最多三格，所以最多兩層，而且只會有一個裡層。
export const BAR = 9, MIN_W = 360, MIN_H = 300, MAX = 3;
const DIR = { left: 'row', right: 'row', top: 'col', bottom: 'col' }, FRONT = new Set(['left', 'top']);
const sum = (l) => l.reduce((a, b) => a + b, 0), node = (dir, kids, r = kids.map(() => 1)) => ({ dir, kids, r });
export const leaves = (t) => (!t ? [] : typeof t === 'string' ? [t] : t.kids.flatMap(leaves));

// 少一格之後把空殼收掉；裡層和外層同方向時攤平，[甲 | [乙 | 丙]] 就是三欄
function tidy(t) {
  if (!t || typeof t === 'string') return t || null; const kids = [], r = [];
  t.kids.forEach((k, i) => { const x = tidy(k); if (!x) return; if (typeof x === 'object' && x.dir === t.dir) { const all = sum(x.r); x.kids.forEach((y, j) => { kids.push(y); r.push((t.r[i] * x.r[j]) / all); }); } else { kids.push(x); r.push(t.r[i]); } });
  return kids.length > 1 ? { dir: t.dir, kids, r } : kids[0] || null;
}
/** 讀存起來的排列：認不得的、重複的、超過三格的拿掉；全都不能用就回 null */
export function clean(t, known) {
  const seen = new Set(), ok = (x) => {
    if (typeof x === 'string') { if (!known.includes(x) || seen.has(x) || seen.size >= MAX) return null; seen.add(x); return x; }
    if (!x || !Array.isArray(x.kids) || !['row', 'col'].includes(x.dir)) return null; const r = Array.isArray(x.r) ? x.r : [];
    return node(x.dir, x.kids.map(ok), x.kids.map((_, i) => (Number.isFinite(r[i]) && r[i] > 0 ? r[i] : 1)));
  };
  return tidy(ok(t));
}
export const without = (t, key) => tidy(typeof t === 'string' ? (t === key ? null : t) : { ...t, kids: t.kids.map((k) => without(k, key)) });
export const swapped = (t, a, b) => (typeof t === 'string' ? (t === a ? b : t === b ? a : t) : { ...t, kids: t.kids.map((k) => swapped(k, a, b)) });
/** 把一格貼到整個畫面的某一邊（本來就在裡面的會先拿出來） */
export function dock(t, key, side) {
  const rest = leaves(t).includes(key) ? without(t, key) : t, dir = DIR[side], front = FRONT.has(side); if (!rest) return key;
  if (rest.dir === dir) { const r = sum(rest.r) / rest.r.length; return { dir, kids: front ? [key, ...rest.kids] : [...rest.kids, key], r: front ? [r, ...rest.r] : [...rest.r, r] }; }
  return node(dir, front ? [key, rest] : [rest, key]);
}
/** 把一格放在另一格的旁邊：那一格讓出一半 */
export function beside(t, key, near, side) {
  if (t === near) return dock(near, key, side); if (typeof t === 'string') return t;
  return tidy({ ...t, kids: t.kids.map((k) => beside(k, key, near, side)) });
}

// ---------- 放不放得下 ----------
export function need(t) {
  if (typeof t === 'string') return { w: MIN_W, h: MIN_H }; const l = t.kids.map(need), gap = BAR * (l.length - 1), row = t.dir === 'row', w = l.map((x) => x.w), h = l.map((x) => x.h);
  return { w: row ? sum(w) + gap : Math.max(...w), h: row ? Math.max(...h) : sum(h) + gap };
}
// box：{ w, h, spare 側欄收窄後會多出來的寬度, one 手機不分割 }
export function fits(t, box) { if (typeof t === 'string') return true; const n = need(t); return !box.one && n.w <= box.w + (box.spare || 0) && n.h <= box.h; }
/** 放不下時先收起幾格。order 是最近用過的順序，最久沒用的先收 */
export function folded(t, box, order) { let out = t; for (const k of [...order].reverse()) { if (fits(out, box)) break; if (leaves(out).length > 1) out = without(out, k); } return out; }
/** 多加一格可以怎麼排，好的在前：把最後一格切成兩半（往長的那一邊切），再來才是並排成三欄、三列 */
export function thirds(t, key, box) {
  const last = leaves(t).at(-1), at = place(t, box).cells[last], long = at.w > at.h * 1.15 ? ['right', 'bottom'] : ['bottom', 'right'];
  return [...long.map((s) => beside(t, key, last, s)), dock(t, key, 'right'), dock(t, key, 'bottom')];
}

// ---------- 每一格在哪裡、多大 ----------
// 照份數分；太小的先給到最小，剩下的再分
function share(t, total) {
  const min = t.kids.map((k) => need(k)[t.dir === 'row' ? 'w' : 'h']), out = min.slice(), open = new Set(t.kids.keys()); let rest = total - BAR * (t.kids.length - 1);
  for (;;) {
    const all = sum([...open].map((i) => t.r[i])), low = [...open].filter((i) => (rest * t.r[i]) / all < min[i]);
    if (!low.length || low.length === open.size) { if (!low.length) open.forEach((i) => { out[i] = (rest * t.r[i]) / all; }); return out; }
    for (const i of low) { open.delete(i); rest -= min[i]; }
  }
}
/** 換成畫面上的位置（px）。bars 是格線：path 是在哪一層，i 是第幾條 */
export function place(t, box, path = []) {
  const { x = 0, y = 0, w, h } = box; if (typeof t === 'string') return { cells: { [t]: { x, y, w, h } }, bars: [] };
  const row = t.dir === 'row', size = share(t, row ? w : h), cells = {}, bars = []; let at = 0;
  t.kids.forEach((k, i) => {
    const one = place(k, row ? { x: x + at, y, w: size[i], h } : { x, y: y + at, w, h: size[i] }, [...path, i]); Object.assign(cells, one.cells); bars.push(...one.bars); at += size[i];
    if (i < t.kids.length - 1) { bars.push({ path, i, dir: t.dir, ...(row ? { x: x + at, y, w: BAR, h } : { x, y: y + at, w, h: BAR }) }); at += BAR; }
  });
  return { cells, bars };
}
const edit = (t, path, fn) => (path.length ? { ...t, kids: t.kids.map((k, i) => (i === path[0] ? edit(k, path.slice(1), fn) : k)) } : fn(t));
/** 拖格線：第 i 條往右（往下）移 px，兩邊都不會小於最小 */
export const drag = (t, path, i, px, box) => edit(t, path, (n) => {
  const at = path.length ? place(t, box) : null, mine = at && leaves(n).map((k) => at.cells[k]), row = n.dir === 'row';
  const total = !mine ? (row ? box.w : box.h) : row ? Math.max(...mine.map((c) => c.x + c.w)) - Math.min(...mine.map((c) => c.x)) : Math.max(...mine.map((c) => c.y + c.h)) - Math.min(...mine.map((c) => c.y));
  const size = share(n, total), min = n.kids.map((k) => need(k)[row ? 'w' : 'h']), d = Math.max(min[i] - size[i], Math.min(size[i + 1] - min[i + 1], px));
  size[i] += d; size[i + 1] -= d; return { ...n, r: size.map((v) => Math.round(v * 100) / 100) };
});
/** 雙擊格線：這一排回到一樣大 */
export const evened = (t, path) => edit(t, path, (n) => ({ ...n, r: n.kids.map(() => 1) }));

// ---------- 給畫面用 ----------
/** CSS grid 的欄、列，和每一格、每條格線佔哪裡。edge 是這一格碰到畫面的哪幾邊（安全區、底部列只有碰到的才要讓） */
export function gridOf(t) {
  const full = 'minmax(0, 1fr)'; if (typeof t === 'string') return { cols: full, rows: full, area: { [t]: '1 / 1 / 2 / 2' }, bars: [], edge: { [t]: { top: true, bottom: true, left: true, right: true } } };
  const row = t.dir === 'row', inner = t.kids.find((k) => typeof k === 'object'), area = {}, bars = [], edge = {}, ends = row ? ['left', 'right'] : ['top', 'bottom'], sides = row ? ['top', 'bottom'] : ['left', 'right'];
  const track = (n) => { const all = sum(n.r); return n.kids.map((k, i) => `minmax(${need(k)[n.dir === 'row' ? 'w' : 'h']}px, ${Math.max(1, Math.round((n.r[i] / all) * 1000))}fr)`).join(` ${BAR}px `); };
  // along 是外層的第幾條，across 是裡層的第幾條；沒有裡層就佔滿
  const spot = (along, across) => { const l = [along, along + 1], c = across ? [across, across + 1] : [1, -1], [r, k] = row ? [c, l] : [l, c]; return `${r[0]} / ${k[0]} / ${r[1]} / ${k[1]}`; };
  t.kids.forEach((kid, i) => {
    const at = i * 2 + 1, last = i === t.kids.length - 1, out = { [ends[0]]: !i, [ends[1]]: last };
    if (typeof kid === 'string') { area[kid] = spot(at); edge[kid] = { ...out, [sides[0]]: true, [sides[1]]: true }; }
    else kid.kids.forEach((k, j) => { const end = j === kid.kids.length - 1; area[k] = spot(at, j * 2 + 1); edge[k] = { ...out, [sides[0]]: !j, [sides[1]]: end }; if (!end) bars.push({ path: [i], i: j, dir: kid.dir, area: spot(at, j * 2 + 2) }); });
    if (!last) bars.push({ path: [], i, dir: t.dir, area: spot(at + 1) });
  });
  const main = track(t), cross = inner ? track(inner) : full; return { cols: row ? main : cross, rows: row ? cross : main, area, bars, edge };
}
// 選單上的排法
export const SHAPES = [
  { id: 'row', n: 2, name: '左右', icon: 'columns-2', make: ([a, b]) => node('row', [a, b]) },
  { id: 'col', n: 2, name: '上下', icon: 'rows-2', make: ([a, b]) => node('col', [a, b]) },
  { id: 'left', n: 3, name: '左邊一格、右邊兩格', icon: 'layout-panel-left', make: ([a, b, c]) => node('row', [a, node('col', [b, c])]) },
  { id: 'top', n: 3, name: '上面一格、下面兩格', icon: 'layout-panel-top', make: ([a, b, c]) => node('col', [a, node('row', [b, c])]) },
  { id: 'cols', n: 3, name: '三欄', icon: 'columns-3', make: ([a, b, c]) => node('row', [a, b, c]) },
  { id: 'rows', n: 3, name: '三列', icon: 'rows-3', make: ([a, b, c]) => node('col', [a, b, c]) }
];
const sketch = (t) => (typeof t === 'string' ? '.' : `${t.dir}(${t.kids.map(sketch).join('')})`);
export const shapeOf = (t) => SHAPES.find((s) => s.n === leaves(t).length && sketch(s.make(['a', 'b', 'c'])) === sketch(t))?.id || null;
/** 從某一格往某個方向，最近的是哪一格 */
export function toward(t, key, way, box) {
  const { cells } = place(t, box), a = cells[key], mid = (c) => [c.x + c.w / 2, c.y + c.h / 2], [ax, ay] = mid(a); let best = null, gap = Infinity;
  for (const [k, c] of Object.entries(cells)) { if (k === key) continue; const ok = { left: c.x + c.w <= a.x, right: c.x >= a.x + a.w, up: c.y + c.h <= a.y, down: c.y >= a.y + a.h }[way]; if (!ok) continue; const [x, y] = mid(c), d = Math.hypot(x - ax, y - ay); if (d < gap) { gap = d; best = k; } }
  return best;
}

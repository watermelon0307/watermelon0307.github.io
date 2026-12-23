// 對齊、分布、自動整理（純函式）。輸入 [{ id, box, key? }]，box 是正框；回傳 Map<id, { dx, dy, scale? }>，由 surface 換成節點位置。
import { unionBoxes } from './geom.mjs';

const moves = (items, fn) => new Map(items.map((it, i) => { const r = fn(it, i); return [it.id, { dx: r.x - it.box.x, dy: r.y - it.box.y, ...(r.scale ? { scale: r.scale } : {}) }]; }));

// within：只有一個東西時，相對於它的外框（容器）對齊
export function align(items, how, within = null) {
  const u = within || unionBoxes(items.map((i) => i.box));
  const at = {
    left: (b) => ({ x: u.x, y: b.y }), center: (b) => ({ x: u.x + (u.w - b.w) / 2, y: b.y }), right: (b) => ({ x: u.x + u.w - b.w, y: b.y }),
    top: (b) => ({ x: b.x, y: u.y }), middle: (b) => ({ x: b.x, y: u.y + (u.h - b.h) / 2 }), bottom: (b) => ({ x: b.x, y: u.y + u.h - b.h })
  }[how];
  if (!at) throw new Error('不認得的對齊方式：' + how);
  return moves(items, (it) => at(it.box));
}

/** 分布：axis 'x'（水平）｜'y'（垂直）。沒給 gap 就固定頭尾、中間平均；給了就從第一個開始排固定間隔 */
export function distribute(items, axis, { gap = null } = {}) {
  const pos = axis === 'x' ? 'x' : 'y', size = axis === 'x' ? 'w' : 'h';
  const list = [...items].sort((a, b) => a.box[pos] + a.box[size] / 2 - (b.box[pos] + b.box[size] / 2));
  if (list.length < (gap === null ? 3 : 2)) return new Map();
  const total = list.reduce((s, i) => s + i.box[size], 0), first = list[0].box[pos], end = Math.max(...list.map((i) => i.box[pos] + i.box[size]));
  const space = gap === null ? (end - first - total) / (list.length - 1) : gap, place = new Map();
  let at = first;
  for (const it of list) { place.set(it.id, at); at += it.box[size] + space; }
  return moves(items, (it) => (pos === 'x' ? { x: place.get(it.id), y: it.box.y } : { x: it.box.x, y: place.get(it.id) }));
}

// 人眼的閱讀順序：先分列（上下重疊超過一半算同一列），列裡由左到右。整理前後的順序才對得起來，Tab 走訪也用這個
export function readingOrder(items) {
  const rows = [];
  for (const it of [...items].sort((a, b) => a.box.y + a.box.h / 2 - (b.box.y + b.box.h / 2) || a.box.x - b.box.x)) {
    const mid = it.box.y + it.box.h / 2, row = rows[rows.length - 1];
    if (row && mid < row.bottom && it.box.y < row.mid) { row.items.push(it); continue; }
    rows.push({ items: [it], mid, bottom: it.box.y + it.box.h });
  }
  return rows.flatMap((r) => r.items.sort((a, b) => a.box.x - b.box.x));
}

function gridPlace(list, x0, y0, { cols, gap }) {
  const n = Math.min(cols, list.length), colW = Array(n).fill(0), rowH = [];
  list.forEach((it, i) => { const c = i % n, r = Math.floor(i / n); colW[c] = Math.max(colW[c], it.box.w); rowH[r] = Math.max(rowH[r] || 0, it.box.h); });
  const xs = [], ys = [];
  colW.reduce((x, w, i) => { xs[i] = x; return x + w + gap; }, x0);
  rowH.reduce((y, h, i) => { ys[i] = y; return y + h + gap; }, y0);
  const at = new Map(list.map((it, i) => [it.id, { x: xs[i % n], y: ys[Math.floor(i / n)] }]));
  return { at, w: colW.reduce((a, b) => a + b, 0) + gap * (n - 1), h: rowH.reduce((a, b) => a + b, 0) + gap * (rowH.length - 1) };
}

// 欄數：讓整理後的外形接近 ratio（寬÷高），畫面比較好看全貌
function goodCols(list, gap, ratio) {
  const w = list.reduce((s, i) => s + i.box.w, 0) / list.length + gap, h = list.reduce((s, i) => s + i.box.h, 0) / list.length + gap;
  return Math.max(1, Math.min(list.length, Math.round(Math.sqrt((list.length * h * ratio) / w))));
}

function masonryPlace(list, x0, y0, { cols, gap, fit }) {
  const n = Math.min(cols, list.length), widths = list.map((i) => i.box.w).sort((a, b) => a - b);
  // fit：圖片等比縮到同一個欄寬（參考圖板用），取中位數免得一張超大圖把每欄都撐開
  const colW = fit ? widths[Math.floor(widths.length / 2)] : widths[widths.length - 1], y = Array(n).fill(y0), at = new Map();
  for (const it of list) {
    let c = 0;
    for (let i = 1; i < n; i++) if (y[i] < y[c] - 0.5) c = i;
    const scale = fit ? colW / it.box.w : 1;
    at.set(it.id, { x: x0 + c * (colW + gap), y: y[c], ...(fit ? { scale } : {}) });
    y[c] += it.box.h * scale + gap;
  }
  return at;
}

// 等高排：每一排等比縮放到同高、左右切齊（像相簿）
function rowsPlace(list, x0, y0, { gap, ratio }) {
  const area = list.reduce((s, i) => s + i.box.w * i.box.h, 0), width = Math.sqrt(area * ratio), target = Math.sqrt(area / list.length) * 0.95, at = new Map();
  let row = [], y = y0;
  const flush = (last) => {
    if (!row.length) return;
    const aspect = row.reduce((s, i) => s + i.box.w / i.box.h, 0), full = (width - gap * (row.length - 1)) / aspect, h = last ? Math.min(full, target * 1.15) : full;
    let x = x0;
    for (const it of row) { const scale = h / it.box.h; at.set(it.id, { x, y, scale }); x += it.box.w * scale + gap; }
    y += h + gap; row = [];
  };
  for (const it of list) { row.push(it); if (row.reduce((s, i) => s + (i.box.w / i.box.h) * target + gap, -gap) >= width) flush(false); }
  flush(true);
  return at;
}

/** 自動整理。how：
 *  'grid' 格狀｜'masonry' 瀑布（fit:true 會把寬度縮成一樣）｜'rows' 等高排（圖片）｜'type' 依 key 分堆，每堆自己排格狀
 *  opts：gap 間距（預設 24）、cols 欄數、ratio 想要的寬高比（預設 1.5）、fit、keyOrder 分堆的先後 */
export function tidy(items, how = 'grid', { gap = 24, cols = 0, ratio = 1.5, fit = false, keyOrder = [] } = {}) {
  if (!items.length) return new Map();
  const list = readingOrder(items), u = unionBoxes(items.map((i) => i.box)), n = cols > 0 ? Math.round(cols) : goodCols(list, gap, ratio);
  if (how === 'type') return typePiles(items, list, u, { gap, cols, ratio, keyOrder });
  const at = how === 'grid' ? gridPlace(list, u.x, u.y, { cols: n, gap }).at : how === 'masonry' ? masonryPlace(list, u.x, u.y, { cols: n, gap, fit }) : how === 'rows' ? rowsPlace(list, u.x, u.y, { gap, ratio }) : null;
  if (!at) throw new Error('不認得的整理方式：' + how);
  return moves(items, (it) => at.get(it.id));
}

function typePiles(items, list, u, { gap, cols, ratio, keyOrder }) {
  const piles = new Map();
  for (const it of list) { const k = it.key ?? ''; if (!piles.has(k)) piles.set(k, []); piles.get(k).push(it); }
  const rank = (k) => { const i = keyOrder.indexOf(k); return i < 0 ? keyOrder.length : i; };
  const at = new Map(), wide = Math.sqrt(items.reduce((s, i) => s + (i.box.w + gap) * (i.box.h + gap), 0) * ratio) * 1.15;
  let x = u.x, y = u.y, rowH = 0;
  for (const [, pile] of [...piles].sort((a, b) => rank(a[0]) - rank(b[0]))) {
    const size = { cols: cols > 0 ? cols : goodCols(pile, gap, 1), gap }, tryOut = gridPlace(pile, x, y, size);
    if (x > u.x && x + tryOut.w - u.x > wide) { x = u.x; y += rowH + gap * 3; rowH = 0; }
    const g = gridPlace(pile, x, y, size);
    for (const [id, p] of g.at) at.set(id, p);
    x += g.w + gap * 3; rowH = Math.max(rowH, g.h);
  }
  return moves(items, (it) => at.get(it.id));
}

/** 統一尺寸：how 'width'｜'height'｜'area'（面積一樣大，直的橫的圖放一起最協調）。回傳 Map<id, 倍率>，等比不變形 */
export function matchSize(items, how) {
  const v = { width: (b) => b.w, height: (b) => b.h, area: (b) => Math.sqrt(b.w * b.h) }[how];
  if (!v) throw new Error('不認得的統一方式：' + how);
  const sorted = items.map((i) => v(i.box)).sort((a, b) => a - b), mid = sorted[Math.floor((sorted.length - 1) / 2)];
  return new Map(items.map((i) => [i.id, mid / v(i.box)]));
}

/** 從某個框往一個方向走，下一個最順的是誰（鍵盤用 Alt＋方向鍵走訪）。dir：'left'｜'right'｜'up'｜'down' */
export function neighbor(items, from, dir) {
  const flat = dir === 'left' || dir === 'right', sign = dir === 'right' || dir === 'down' ? 1 : -1, cx = from.x + from.w / 2, cy = from.y + from.h / 2;
  let best = null, low = Infinity;
  for (const it of items) {
    const dx = it.box.x + it.box.w / 2 - cx, dy = it.box.y + it.box.h / 2 - cy, ahead = (flat ? dx : dy) * sign, aside = Math.abs(flat ? dy : dx);
    // 斜得太偏的不算「在那個方向」
    if (ahead <= 1 || aside > ahead * 2.2) continue;
    const cost = ahead + aside * 1.8;
    if (cost < low) { low = cost; best = it.id; }
  }
  return best;
}

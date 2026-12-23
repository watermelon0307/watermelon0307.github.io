// 參考板的計算：每張多大、貼在哪、吸附、對齊、瀑布流、箭頭怎麼繞。只有計算，不碰畫面與網路（node 直接測）。
//
// pin.data  t  note 便利貼（字在 body）· pic 照片（b 檔案、r 寬/高）· link 網址（u）· color 色票（hex）· text 標題字 · frame 群組框（h 高）· arrow 箭頭（a → b）
//           x y 左上角（牆上的座標，沒有邊界）· w 寬 · c 便利貼的紙色 t0–t7 · top 置頂
// pin.pos   疊放順序（大的在上面）· pin.state 'shut' 收起來的便利貼
export const W = { note: 180, pic: 220, link: 220, color: 120, text: 280, frame: 420 }, MIN = { note: 120, pic: 64, link: 160, color: 72, text: 90, frame: 140 }, MAX = 1600;
export const TONES = ['t1', 't0', 't2', 't3', 't4', 't5', 't6', 't7'];
export const type = (p) => (p.data.t in W || p.data.t === 'arrow' ? p.data.t : 'note');
const wide = (s) => { let n = 0; for (const c of s) n += /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]/.test(c) ? 1 : .56; return n; };
/** 這些字在這個寬度會排成幾行（還沒畫出來之前先估一個） */
export const lines = (text, width, size) => String(text || '').split('\n').reduce((n, l) => n + Math.max(1, Math.ceil((wide(l) * size) / Math.max(20, width))), 0);
/** 一張多大 [w, h]。量過的高度（size）優先，沒有就估 */
export function sizeOf(p, size) {
  const t = type(p), w = Math.min(MAX, Math.max(MIN[t] || 40, +p.data.w || W[t] || 180));
  if (t === 'pic') return [w, w / (p.data.r > 0 ? p.data.r : 4 / 3)]; if (t === 'color') return [w, w * 1.18]; if (t === 'frame') return [w, Math.max(100, Math.min(MAX * 2, +p.data.h || 300))]; if (t === 'arrow') return [0, 0];
  const got = size?.get(p.id); if (got) return [w, got];
  if (t === 'link') return [w, 82]; if (t === 'text') return [w, lines(p.body || p.title, w, 28) * 39]; return [w, Math.max(84, 30 + Math.min(14, lines(p.body, w - 32, 15.5)) * 24.8)];
}
export const rect = (p, size, at) => { const [w, h] = sizeOf(p, size); return { id: p.id, x: at ? at[0] : +p.data.x || 0, y: at ? at[1] : +p.data.y || 0, w, h }; };
export function bounds(rects) { if (!rects.length) return null; let x = Infinity, y = Infinity, r = -Infinity, b = -Infinity; for (const q of rects) { x = Math.min(x, q.x); y = Math.min(y, q.y); r = Math.max(r, q.x + q.w); b = Math.max(b, q.y + q.h); } return { x, y, w: r - x, h: b - y }; }
export const touch = (a, b, gap = 0) => a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y;
const inside = (a, f) => { const cx = a.x + a.w / 2, cy = a.y + a.h / 2; return cx > f.x && cx < f.x + f.w && cy > f.y && cy < f.y + f.h; };
/** 框裡面有哪些（中心點在框裡） */
export const within = (frame, rects) => rects.filter((r) => r.id !== frame.id && inside(r, frame)).map((r) => r.id);

/** 找一塊放得下的空位：從 near 開始一圈一圈往外 */
export function spot(rects, w, h, near, gap = 16) {
  const at = (x, y) => ({ x: Math.round(x - w / 2), y: Math.round(y - h / 2), w, h }), free = (q) => !rects.some((r) => touch(q, r, gap - 1)); let q = at(near.x, near.y); if (free(q)) return q;
  for (let ring = 1; ring < 40; ring++) { const step = 46 * ring, n = 6 + ring * 4; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + .4; q = at(near.x + Math.cos(a) * step, near.y + Math.sin(a) * step * 1.15); if (free(q)) return q; } }
  const b = bounds(rects); return at(near.x, b.y + b.h + h / 2 + gap);
}

/** 拖的時候貼齊旁邊的：回傳 { dx, dy, lines:[{ x|y, a, b }] } */
export function snapTo(box, others, tol) {
  const best = { x: null, y: null }, X = [0, .5, 1];
  for (const o of others) for (const [k, d, s] of [['x', 'w', 'y'], ['y', 'h', 'x']]) for (const i of X) for (const j of X) {
    if ((i === .5) !== (j === .5)) continue; const gap = o[k] + o[d] * j - (box[k] + box[d] * i); if (Math.abs(gap) > tol || (best[k] && Math.abs(best[k].gap) <= Math.abs(gap))) continue;
    const e = s === 'y' ? 'h' : 'w'; best[k] = { gap, at: o[k] + o[d] * j, a: Math.min(o[s], box[s]), b: Math.max(o[s] + o[e], box[s] + box[e]) };
  }
  return { dx: best.x?.gap || 0, dy: best.y?.gap || 0, lines: [best.x && { x: best.x.at, a: best.x.a, b: best.x.b }, best.y && { y: best.y.at, a: best.y.a, b: best.y.b }].filter(Boolean) };
}

/** 對齊：left center right top middle bottom；across down＝等距。回傳 Map(id → [x, y])，只有真的動了的 */
export function align(rects, how) {
  const b = bounds(rects), out = new Map(); if (!b || rects.length < 2) return out; const put = (r, x, y) => { x = Math.round(x); y = Math.round(y); if (Math.abs(x - r.x) > .5 || Math.abs(y - r.y) > .5) out.set(r.id, [x, y]); };
  if (how === 'across' || how === 'down') {
    const [k, d] = how === 'across' ? ['x', 'w'] : ['y', 'h'], list = [...rects].sort((p, q) => p[k] + p[d] / 2 - q[k] - q[d] / 2), sum = list.reduce((n, r) => n + r[d], 0), gap = Math.max(12, (b[d] - sum) / (list.length - 1)); let at = b[k];
    for (const r of list) { put(r, k === 'x' ? at : r.x, k === 'y' ? at : r.y); at += r[d] + gap; } return out;
  }
  for (const r of rects) put(r, how === 'left' ? b.x : how === 'center' ? b.x + (b.w - r.w) / 2 : how === 'right' ? b.x + b.w - r.w : r.x, how === 'top' ? b.y : how === 'middle' ? b.y + (b.h - r.h) / 2 : how === 'bottom' ? b.y + b.h - r.h : r.y);
  return out;
}

/** 整理成瀑布流：照現在看起來的順序（上到下、左到右）一張一張放進最短的那一欄；寬度統一。回傳 [{ id, x, y, w }] 與整塊的大小 */
export function tidy(pins, size, { x, y, cols, col = 220, gap = 16 } = {}) {
  const list = pins.map((p) => ({ p, r: rect(p, size) })), b = bounds(list.map((o) => o.r)); if (!b) return { put: [], w: 0, h: 0 }; const row = 140, X = x ?? Math.round(b.x), Y = y ?? Math.round(b.y);
  list.sort((a, c) => Math.round((a.r.y - b.y) / row) - Math.round((c.r.y - b.y) / row) || a.r.x - c.r.x || a.r.y - c.r.y);
  const n = Math.max(1, Math.min(8, cols || Math.max(2, Math.round(Math.sqrt(pins.length * .9))))), tall = Array(n).fill(0), put = [];
  for (const { p, r } of list) { const i = tall.indexOf(Math.min(...tall)), t = type(p), w = t === 'text' ? col : t === 'color' ? Math.min(col, 120) : col, h = ['note', 'text', 'link'].includes(t) ? (Math.abs(r.w - w) < 1 ? r.h : sizeOf({ ...p, data: { ...p.data, w } })[1]) : sizeOf({ ...p, data: { ...p.data, w } })[1]; put.push({ id: p.id, x: X + i * (col + gap), y: Y + Math.round(tall[i]), w }); tall[i] += h + gap; }
  return { put, w: Math.min(n, list.length) * (col + gap) - gap, h: Math.max(...tall) - gap };
}

/** 箭頭：從 a 的邊到 b 的邊，微微彎一點。回傳 { d 線, head 箭頭, mid 中點 } 或 null（疊在一起就不畫） */
export function arrow(a, b, gap = 7) {
  const c = (r) => [r.x + r.w / 2, r.y + r.h / 2], [ax, ay] = c(a), [bx, by] = c(b), D = Math.hypot(bx - ax, by - ay); if (D < 1 || touch(a, b, -4)) return null;
  const bend = Math.min(60, D * .13), mx = (ax + bx) / 2 - ((by - ay) / D) * bend, my = (ay + by) / 2 + ((bx - ax) / D) * bend;
  const edge = (r, [cx, cy], tx, ty) => { const dx = tx - cx, dy = ty - cy, k = Math.min(dx ? (r.w / 2 + gap) / Math.abs(dx) : Infinity, dy ? (r.h / 2 + gap) / Math.abs(dy) : Infinity); return k < 1 ? [cx + dx * k, cy + dy * k] : [tx, ty]; };
  const [x1, y1] = edge(a, c(a), mx, my), [x2, y2] = edge(b, c(b), mx, my), t = Math.atan2(y2 - my, x2 - mx), f = (n) => n.toFixed(1), wing = (s) => f(x2 - 13 * Math.cos(t + s)) + ' ' + f(y2 - 13 * Math.sin(t + s));
  return { d: `M${f(x1)} ${f(y1)}Q${f(mx)} ${f(my)} ${f(x2)} ${f(y2)}`, head: `M${wing(.48)}L${f(x2)} ${f(y2)}L${wing(-.48)}`, mid: [(x1 + 2 * mx + x2) / 4, (y1 + 2 * my + y2) / 4] };
}

// ---------- 顏色 ----------
export const hex = (t) => { const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(t || '').trim()); if (!m) return null; const s = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1]; return '#' + s.toUpperCase(); };
export const bright = (h) => { const n = parseInt(h.slice(1), 16); return ((n >> 16) * .299 + ((n >> 8) & 255) * .587 + (n & 255) * .114) / 255; };
/** 從一張圖的像素（RGBA）抽 n 個主要的顏色：先分格子，再挑數量多而且彼此不像的 */
export function palette(px, n = 5) {
  const m = new Map(); for (let i = 0; i < px.length; i += 4) { if (px[i + 3] < 128) continue; const k = (px[i] >> 4 << 8) | (px[i + 1] >> 4 << 4) | (px[i + 2] >> 4), o = m.get(k) || [0, 0, 0, 0]; o[0]++; o[1] += px[i]; o[2] += px[i + 1]; o[3] += px[i + 2]; m.set(k, o); }
  const all = [...m.values()].map(([c, r, g, b]) => ({ c, v: [r / c, g / c, b / c] })).map((o) => ({ ...o, s: o.c * (1 + (Math.max(...o.v) - Math.min(...o.v)) / 90) })).sort((a, b) => b.s - a.s), out = [];
  for (let far = 64; far >= 12 && out.length < n; far -= 13) for (const o of all) { if (out.length >= n) break; if (out.every((q) => Math.hypot(q.v[0] - o.v[0], q.v[1] - o.v[1], q.v[2] - o.v[2]) > far)) out.push(o); }
  return out.sort((a, b) => a.v[0] + a.v[1] * 2 + a.v[2] - b.v[0] - b.v[1] * 2 - b.v[2]).map((o) => '#' + o.v.map((x) => Math.round(x).toString(16).padStart(2, '0')).join('').toUpperCase());
}

/** 便利貼整齊排：置頂的先，再照新到舊；分成 n 欄，每次放進比較短的那一欄 */
export function columns(pins, n = 2, width = 169) {
  const tall = Array(n).fill(0), out = Array.from({ length: n }, () => []);
  for (const p of pins) { const i = tall.indexOf(Math.min(...tall)), t = type(p); out[i].push(p); tall[i] += (t === 'note' || t === 'text' ? Math.min(10, lines(p.body || p.title, width - 32, 15.5)) * 25 + 60 : t === 'pic' ? width / (p.data.r || 1) + 34 : 96) + 12; } return out;
}
export const freshFirst = (list) => [...list].sort((a, b) => !!b.data.top - !!a.data.top || b.made - a.made);

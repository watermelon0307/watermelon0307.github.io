// 相冊的版面：把一天的照片切成幾塊，每塊 1 到 6 張，有大有小，外緣剛好對齊，照片一刀都不裁。
//
// 每個格子的寬都是高的一次式（寬 = a × 高 + b），直的橫的疊起來還是一次式，
// 所以圖說的高度、右邊那條「誰放的」、中間的縫都算得剛剛好。
// 結果只看照片本身，不看時間和人：兩個人打開看到的是同一本。

/** 直排、橫排的組法。數字是第幾張，照拍攝順序從左到右、從上到下讀 */
const r = (...k) => ({ r: k }), c = (...k) => ({ c: k });
const PLANS = [[],
  [0],
  [r(0, 1), c(0, 1)],
  [c(0, r(1, 2)), r(0, c(1, 2)), r(c(0, 1), 2), c(r(0, 1), 2), r(0, 1, 2)],
  [c(0, r(1, 2, 3)), r(0, c(1, 2, 3)), r(c(0, 1, 2), 3), c(r(0, c(1, 2)), 3), c(0, r(1, c(2, 3))), c(0, r(c(1, 2), 3)), r(c(0, 1), c(2, 3)), c(r(0, 1), r(2, 3)), c(r(0, 1, 2), 3)],
  [c(0, r(1, 2), r(3, 4)), c(r(0, c(1, 2)), r(3, 4)), c(r(c(0, 1), 2), r(3, 4)), c(r(0, 1), r(2, c(3, 4))), r(c(0, 1), c(2, 3, 4)), r(c(0, 1, 2), c(3, 4)), c(r(0, 1), 2, r(3, 4)), r(0, c(1, 2), c(3, 4)), c(r(0, 1), r(2, 3, 4)), r(c(0, r(1, 2)), c(3, 4))],
  [r(c(0, 1), c(2, 3), c(4, 5)), c(0, r(1, c(2, 3)), r(4, 5)), c(r(0, c(1, 2)), r(c(3, 4), 5)), r(c(0, r(1, 2)), c(r(3, 4), 5)), c(r(0, 1, 2), r(3, 4, 5)), r(0, c(1, 2), c(3, r(4, 5))), c(r(0, 1), r(2, 3, 4, 5))]];
const count = (t) => (typeof t === 'number' ? 1 : (t.r || t.c).reduce((n, k) => n + count(k), 0)), name = (t) => (typeof t === 'number' ? '.' : (t.r ? '(' : '[') + (t.r || t.c).map(name).join('') + (t.r ? ')' : ']'));

/** 算出一次式。g＝照片右邊留給「誰放的」的寬，v＝上下的縫 */
function solve(t, ps, o) {
  if (typeof t === 'number') { const p = ps[t]; return { i: t, a: p.r, b: o.g - p.r * p.cap, p }; }
  const kids = (t.r || t.c).map((k) => solve(k, ps, o));
  if (t.r) return { r: kids, a: kids.reduce((n, k) => n + k.a, 0), b: kids.reduce((n, k) => n + k.b, 0) };
  const a = 1 / kids.reduce((n, k) => n + 1 / k.a, 0); return { c: kids, a, b: (kids.reduce((n, k) => n + k.b / k.a, 0) - o.v * (kids.length - 1)) * a };
}
function lay(n, x, y, w, h, o, out) {
  if (n.p) out.push({ i: n.i, x, y, w: w - o.g, h: h - n.p.cap, cap: n.p.cap });
  else if (n.r) for (const k of n.r) { const kw = k.a * h + k.b; lay(k, x, y, kw, h, o, out); x += kw; }
  else for (const k of n.c) { const kh = (w - k.b) / k.a; lay(k, x, y, w, kh, o, out); y += kh + o.v; }
  return out;
}
/** 這樣排好不好看：分數越低越好。太小看不清、太高一頁裝不下、每張一樣大都不好 */
function judge(boxes, h, o) {
  let bad = 0; const area = boxes.map((b) => b.w * b.h).sort((a, b) => b - a), W = o.w - o.g;
  for (const b of boxes) { if (!(b.w > 0 && b.h > 0)) return Infinity; if (b.w < o.min) bad += (o.min - b.w) * .5; if (b.h < o.min * .72) bad += (o.min * .72 - b.h) * .5; if (b.w > W * .98 && boxes.length > 1 && b.h > W * 1.02) bad += 9; }
  if (h > o.tall) bad += (h - o.tall) / o.w * 60; if (h < W * .42) bad += (W * .42 - h) / o.w * 40;
  if (boxes.length > 1) { const mid = area.slice(1).reduce((n, x) => n + x, 0) / (area.length - 1), k = area[0] / mid; bad += k < 1.7 ? (1.7 - k) * 9 : k > 5.5 ? (k - 5.5) * 3 : 0; }
  return bad;
}
/** 一張照片自成一塊：橫的滿版；直的、方的縮進去，左右輪流留白 */
function solo(p, o, right) {
  const W = o.w - o.g, k = p.r >= 1.25 ? 1 : p.r >= .95 ? .78 : Math.min(.7, (o.tall - p.cap) * p.r / W), w = W * k, h = w / p.r;
  return { boxes: [{ i: 0, x: right ? W - w : 0, y: 0, w, h, cap: p.cap }], h: h + p.cap };
}
/** 手機拍的照片就那幾種比例，同樣幾張排在一起的結果記下來，一千張也不用算一千次 */
const known = new Map();
function plans(ps, o, right, only) {
  const key = [o.w, o.g, o.v, o.min, o.tall, right, only].join() + '|' + ps.map((p) => p.r.toFixed(3) + (p.cap ? '+' + p.cap : '')).join(); let list = known.get(key); if (list) return list; list = [];
  if (ps.length === 1) { const s = solo(ps[0], o, right); list.push({ id: '.', score: (ps[0].r >= 1.25 ? 5 : 9) + (only ? 0 : 3), h: s.h, boxes: s.boxes }); }
  else for (const t of PLANS[ps.length]) { if (count(t) !== ps.length) continue; const s = solve(t, ps, o), h = (o.w - s.b) / s.a; if (!(h > 0)) continue; const boxes = lay(s, 0, 0, o.w, h, o, []), score = judge(boxes, h, o); if (score < 400) list.push({ id: name(t), score, h, boxes }); }
  list.sort((a, b) => a.score - b.score); if (known.size > 6000) known.clear(); known.set(key, list); return list;
}

/**
 * photos：[{ r: 寬÷高, cap: 圖說的高 }]；o：{ w 總寬（含最右邊那條）, g, v, min 最窄, tall 一塊最高, most 一塊最多幾張, seed }
 * → [{ boxes: [{ i, x, y, w, h, cap }], h }]，i 是第幾張
 */
export function layout(photos, o) {
  const n = photos.length, ps = photos.map((p) => ({ ...p, r: +Math.min(2.6, Math.max(.46, p.r || 1)).toFixed(3) })), most = Math.min(o.most || 5, PLANS.length - 1), memo = new Map();
  // 從第 at 張開始拿 k 張：每種組法的分數
  const tries = (at, k) => { const key = at * 8 + k; let list = memo.get(key); if (!list) memo.set(key, list = plans(ps.slice(at, at + k), o, k === 1 && (at + (o.seed || 0)) % 2 === 1, n === 1)); return list; };
  // 怎麼切最順：從後面往前算，連續兩塊一樣多張要扣分，看起來才不像格子
  const best = Array.from({ length: n + 1 }, () => []);
  for (let last = 0; last <= most; last++) best[n][last] = { cost: 0 };
  for (let at = n - 1; at >= 0; at--) for (let last = 0; last <= most; last++) {
    let win = { cost: Infinity };
    for (let k = 1; k <= Math.min(most, n - at); k++) { const t = tries(at, k)[0]; if (!t) continue; const cost = t.score + 3 + (k === last ? 7 : 0) + best[at + k][k].cost; if (cost < win.cost) win = { cost, k }; }
    best[at][last] = win;
  }
  const out = []; let prev = '';
  for (let at = 0, last = 0; at < n; ) {
    const k = best[at][last].k || 1, list = tries(at, k), pick = list.find((t) => t.id !== prev && t.score < list[0].score + 6) || list[0];
    out.push({ boxes: pick.boxes.map((b) => ({ ...b, i: b.i + at })), h: pick.h }); prev = pick.id; at += k; last = k;
  }
  return out;
}

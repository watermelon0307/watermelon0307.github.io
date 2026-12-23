// 樹狀排版的四種算法。layout.mjs 會先把樹量好尺寸再交進來；這裡只負責填每個節點的 cx、cy、side（需要特別走線的再填 path）。
//   內部節點 { w, h, cx, cy, side, path?, depth, parent, kids }，根節點中心固定在 (0, 0)。
const NEAR = 10;             // 前後相距不到這麼多時，也算「擋到」，免得兩個框幾乎貼在一起
const point = (x, y) => ({ x, y });

// ---------- 往一個方向長的樹（向右、向左、向下、向上） ----------
// 先不管方向：main 是往外長的軸，cross 是兄弟排開的軸。子樹用輪廓線互相嵌合，所以不會浪費空間，也不會重疊
export function grow(root, kids, side, o) {
  if (!kids.length) return;
  const flat = side === 'right' || side === 'left', hung = flat ? [] : hang(kids, o);
  const main = (n) => (flat ? n.w : n.h), cross = (n) => (flat ? n.h : n.w);
  const step = flat ? o.gapX : o.gapY * 2.4, gap = flat ? o.gapY : o.gapX * 0.6;
  const rows = flat ? null : rowStarts(root, kids, main, step);           // 組織圖同一層要對齊
  const start0 = main(root) / 2 + step;
  const place = (n, start) => {
    n.m = rows ? rows[n.depth] : start;
    const end = rows && !n.list ? rows[n.depth + 1] - step : n.m + main(n), own = { from: n.m - step, to: end, up: -cross(n) / 2, low: cross(n) / 2 };
    if (!n.kids.length) return [own];
    return [own, ...stack(n.kids, (k) => place(k, end + step), gap, o.compact)];
  };
  stack(kids, (k) => place(k, start0), gap, o.compact);
  const sign = side === 'right' || side === 'down' ? 1 : -1;
  const settle = (n, base) => {
    const c = base + n.off, m = sign * (n.m + main(n) / 2);
    n.cx = flat ? m : c; n.cy = flat ? c : m; n.side = side;
    for (const k of n.kids) settle(k, c);
  };
  for (const k of kids) settle(k, 0);
  for (const bundle of hung) unhang(bundle, sign, o);
}

// 組織圖很容易寬到看不清楚：連續 hang 個以上的末端節點，改成一條一條往下掛
const HANG_IN = 18;
function hang(kids, o) {
  const out = [], most = o.hang ?? 3;
  const visit = (n) => {
    const all = n.kids, next = [];
    for (let i = 0; i < all.length;) {
      let j = i; while (j < all.length && !all[j].kids.length) j++;
      if (j - i >= most) { const b = bundle(n, all.slice(i, j), o); next.push(b); out.push({ b, all }); i = j; continue; }
      if (j === i) j++;
      while (i < j) next.push(all[i++]);
    }
    n.kids = next;
    all.forEach(visit);
  };
  kids.forEach(visit);
  return out;
}
const bundle = (owner, list, o) => ({ owner, list, depth: owner.depth + 1, kids: [], w: HANG_IN + Math.max(...list.map((k) => k.w)), h: list.reduce((a, k) => a + k.h + o.gapY, -o.gapY) });
function unhang({ b: { owner, list, w, h, cx, cy }, all }, sign, o) {
  const left = cx - w / 2, x = left + 7, foot = owner.cy + (sign * owner.h) / 2, bend = foot + sign * Math.min(o.gapY, 12);
  let y = cy - h / 2;
  for (const k of list) {
    k.cx = left + HANG_IN + k.w / 2; k.cy = y + k.h / 2; k.side = sign > 0 ? 'down' : 'up'; y += k.h + o.gapY;
    k.path = [point(owner.cx, foot), point(owner.cx, bend), point(x, bend), point(x, k.cy), point(left + HANG_IN, k.cy)];
  }
  owner.kids = all;
}

function rowStarts(root, kids, main, step) {
  const deep = [];
  const visit = (n) => { deep[n.depth] = Math.max(deep[n.depth] || 0, n.list ? main(n.list[0]) : main(n)); n.kids.forEach(visit); };      // 往下掛的一串不撐高整列
  kids.forEach(visit);
  const starts = []; let at = main(root) / 2 + step;
  for (let d = root.depth + 1; d <= deep.length; d++) { starts[d] = at; at += (deep[d] || 0) + step; }
  return starts;
}

// 兄弟一個接一個放下去，剛好不碰到；父節點對準頭尾兩個的中間。回傳合起來的輪廓（相對於父節點）
function stack(kids, place, gap, compact) {
  let all = null, last = null;
  for (const k of kids) {
    const line = place(k);
    if (!all) { k.off = 0; all = line; } else {
      const loose = last.kids.length || k.kids.length ? gap * 1.4 : gap;        // 帶著子樹的兄弟離遠一點，比較看得出是不同家
      k.off = clearance(all, line, compact) + loose;
      all = merge(all, line, k.off);
    }
    last = k;
  }
  const mid = (kids[0].off + last.off) / 2;
  for (const k of kids) k.off -= mid;
  return all.map((s) => ({ ...s, up: s.up - mid, low: s.low - mid }));
}
// 下面那棵要往下推多少，才不會碰到上面那棵
function clearance(above, below, compact) {
  if (!compact) return Math.max(...above.map((s) => s.low)) - Math.min(...below.map((s) => s.up));
  let push = -Infinity;
  for (const a of above) {
    for (const b of below) {
      if (b.from >= a.to + NEAR) break;
      if (a.from < b.to + NEAR) push = Math.max(push, a.low - b.up);
    }
  }
  return push;
}
// 兩段輪廓都從同一個起點開始、中間沒有洞：一起往外走，每一小段取最上緣和最下緣
function merge(above, below, off) {
  const out = []; let i = 0, j = 0, at = above[0].from;
  while (i < above.length || j < below.length) {
    const a = above[i], b = below[j], to = Math.min(a ? a.to : Infinity, b ? b.to : Infinity);
    const up = Math.min(a ? a.up : Infinity, b ? b.up + off : Infinity), low = Math.max(a ? a.low : -Infinity, b ? b.low + off : -Infinity), prev = out[out.length - 1];
    if (prev && prev.up === up && prev.low === low) prev.to = to; else if (to > at) out.push({ from: at, to, up, low });
    at = to;
    if (a && a.to <= to) i++;
    if (b && b.to <= to) j++;
  }
  return out;
}

// ---------- 放射 ----------
// 每棵子樹分到一塊扇形，大小看它需要多少弧長；轉到左右側的框比較「薄」、上下側比較「寬」，所以要來回算幾次才會準
export function radial(root, o) {
  const all = [], levels = []; const visit = (n) => { all.push(n); (levels[n.depth] ||= []).push(n); n.kids.forEach(visit); }; visit(root);
  if (all.length === 1) return;
  for (const n of all) n.t = n.depth ? 0 : -Math.PI / 2;
  const ring = levels.map(() => 0), out = (n) => (n.depth ? Math.abs(n.w * Math.cos(n.t)) + Math.abs(n.h * Math.sin(n.t)) : Math.max(n.w, n.h));
  let room = 1;
  for (let round = 0; round < 40; round++) {
    levels.forEach((list, d) => { if (d) ring[d] = ring[d - 1] + (Math.max(...levels[d - 1].map(out)) * (d === 1 ? 0.5 : 0.78) + Math.max(...list.map(out)) * 0.22 + o.gapX * 0.7) * room; });
    share(root, ring, o);
    for (const n of all) if (n.depth) aim(n, ring[n.depth]);
    if (round > 5) { if (!collides(all, o.gapY * 0.6)) break; room *= 1.07; }
  }
  for (const n of all) if (n.depth) n.side = 'radial';
}
// 框往外「長」：右半邊貼左緣、左半邊貼右緣，文字才會順著方向往外排
function aim(n, r) { const c = Math.cos(n.t), s = Math.sin(n.t); n.cx = c * r + Math.max(-1, Math.min(1, c * 1.6)) * n.w * 0.28; n.cy = s * r; }

function share(root, ring, o) {
  const need = (n) => {
    const own = n.depth ? (Math.abs(n.w * Math.sin(n.t)) + Math.abs(n.h * Math.cos(n.t)) + o.gapY) / ring[n.depth] : 0;
    n.need = Math.max(own, n.kids.reduce((a, k) => a + need(k), 0));
    return n.need;
  };
  need(root);
  const spread = (n, from, span) => {
    const total = n.kids.reduce((a, k) => a + k.need, 0); if (!total) return;
    // 子節點只用需要的寬度，多的留白平均放兩邊；整圈都給第一層用
    const use = n.depth ? Math.min(span, total * 1.25) : span; let at = from + (span - use) / 2;
    for (const k of n.kids) { const mine = (use * k.need) / total; k.t = at + mine / 2; spread(k, at, mine); at += mine; }
  };
  const first = root.kids[0].need / root.kids.reduce((a, k) => a + k.need, 0);
  spread(root, -Math.PI / 2 - first * Math.PI, 2 * Math.PI);      // 第一個放在正上方，順時針
}
function collides(all, gap) {
  const list = [...all].sort((a, b) => a.cx - a.w / 2 - (b.cx - b.w / 2));
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j]; if (b.cx - b.w / 2 >= a.cx + a.w / 2 + gap) break;
    if (Math.abs(a.cy - b.cy) < (a.h + b.h) / 2 + gap) return true;
  }
  return false;
}

// ---------- 一列一列的子項目（魚骨、時間軸共用） ----------
// 第二層以下攤平成清單：每一列一個節點，越深縮排越多。回傳 { rows:[{ n, dx, cy }], h }
function rowsOf(kids, o) {
  const rows = []; let y = 0;
  const visit = (n, depth) => { rows.push({ n, dx: depth * 22, cy: y + n.h / 2 }); y += n.h + o.gapY; n.kids.forEach((k) => visit(k, depth + 1)); };
  kids.forEach((k) => visit(k, 0));
  return { rows, h: Math.max(0, y - o.gapY) };
}
const box = (cx, cy, w, h) => ({ x0: cx - w / 2, x1: cx + w / 2, y0: cy - h / 2, y1: cy + h / 2 });
// 新的一組要往右推多少，才不會碰到已經放好的
function pushRight(done, fresh, gap) { let x = 0; for (const a of done) for (const b of fresh) if (a.y0 < b.y1 + gap * 0.5 && b.y0 < a.y1 + gap * 0.5) x = Math.max(x, a.x1 + gap - b.x0); return x; }
// 第三層以下：從上一層的左下角拉一條直角線過來
const elbow = (p, n) => { const x = p.cx - p.w / 2 + 11; return [point(x, p.cy + p.h / 2), point(x, n.cy), point(n.cx - n.w / 2, n.cy)]; };

// ---------- 魚骨 ----------
// 頭在右邊（head:'left' 就左右相反）。第一層輪流長在脊椎上下，斜斜地離開頭部；更細的原因一列一列靠在骨頭旁。
// 整個清單跟著骨頭一起斜：每一列離骨頭的距離固定，接線也和骨頭平行，才不會互相穿過
export function fishbone(root, o) {
  if (!root.kids.length) return [];
  const gap = o.gapX * 0.6, ribs = placeRibs(root, o, gap), flip = o.head === 'left' ? -1 : 1;
  const nose = Math.max(...ribs.map((r) => Math.max(r.right + gap * 0.4, r.x + gap * 1.5))) + root.w / 2;
  for (const rib of ribs) drawRib(rib, (px, v) => point((px - nose) * flip, rib.up ? -v : v), flip);
  const tail = Math.min(...ribs.map((r) => r.x)) - gap * 1.5;
  return [{ role: 'spine', points: [point((tail - nose) * flip, 0), point((-root.w / 2) * flip, 0)] }];
}
const lean = (v) => -v * 0.42, BESIDE = 16;       // v 是離脊椎多遠；骨頭越往外越斜離頭部

function placeRibs(root, o, gap) {
  const done = { up: [], down: [] }, ribs = []; let x = 0;
  root.kids.forEach((n, i) => {
    const up = i % 2 === 0, { rows, h } = rowsOf(n.kids, o), len = Math.max(64, h + gap * 1.6), side = done[up ? 'up' : 'down'];
    const rel = rows.map((r) => { const v = up ? len - gap * 0.5 - r.cy : gap * 0.9 + r.cy; return { ...r, v, x: lean(v) + BESIDE + r.dx + r.n.w / 2 }; });
    const parts = [box(lean(len), len + n.h / 2, n.w, n.h), ...rel.map((r) => box(r.x, r.v, r.n.w, r.n.h)), ...slices(len)];
    const at = Math.max(up ? x : ribs[i - 1].x, pushRight(side, parts, gap));       // 上下成對，共用脊椎上差不多的位置
    side.push(...parts.map((b) => ({ ...b, x0: b.x0 + at, x1: b.x1 + at })));
    ribs.push({ n, up, len, rel, x: at, right: at + Math.max(...parts.map((b) => b.x1)) });
    x = Math.max(at, up ? at : ribs[i - 1].x) + gap * 1.5;
  });
  return ribs;
}

function drawRib({ n, up, len, rel, x }, put, flip) {
  const end = put(x + lean(len), len + n.h / 2);
  n.cx = end.x; n.cy = end.y; n.side = up ? 'up' : 'down';
  n.path = [put(x, 0), put(x + lean(len), len)];
  const row = new Map(rel.map((r) => [r.n, r]));
  for (const r of rel) {
    const c = put(x + r.x, r.v), p = row.get(r.n.parent), door = put(x + r.x - r.n.w / 2, r.v);
    r.n.cx = c.x; r.n.cy = c.y; r.n.side = flip > 0 ? 'right' : 'left';
    if (!p) { r.n.path = [put(x + lean(r.v), r.v), door]; continue; }
    const from = p.v + (up ? -1 : 1) * (p.n.h / 2), shift = x + BESIDE + p.dx + 9;
    r.n.path = [put(lean(from) + shift, from), put(lean(r.v) + shift, r.v), door];
  }
}
// 骨頭是斜線：切成幾小段矩形，碰撞才算得準
function slices(len) { const n = Math.ceil(len / 18), out = []; for (let i = 0; i < n; i++) { const a = (i / n) * len, b = ((i + 1) / n) * len; out.push({ x0: lean(b), x1: lean(a), y0: a, y1: b }); } return out; }

// ---------- 時間軸 ----------
export function timeline(root, o) { return o.dir === 'v' ? timelineDown(root, o) : timelineAcross(root, o); }

// 橫式：第一層排在軸上，細項輪流放在上面與下面
function timelineAcross(root, o) {
  const gap = o.gapX * 0.7, done = []; let edge = root.w / 2 + gap;
  root.kids.forEach((n, i) => {
    const up = i % 2 === 1, { rows, h } = rowsOf(n.kids, o), away = n.h / 2 + gap * 0.6;
    const rel = rows.map((r) => ({ n: r.n, x: 12 + r.dx + r.n.w / 2, y: up ? -(away + h) + r.cy : away + r.cy }));
    const parts = [box(n.w / 2, 0, n.w, n.h), ...rel.map((r) => box(r.x, r.y, r.n.w, r.n.h))], at = Math.max(edge, pushRight(done, parts, gap));
    done.push(...parts.map((b) => ({ ...b, x0: b.x0 + at, x1: b.x1 + at }))); edge = at + n.w + gap;
    n.cx = at + n.w / 2; n.cy = 0; n.side = 'right';
    for (const r of rel) { r.n.cx = at + r.x; r.n.cy = r.y; r.n.side = up ? 'up' : 'down'; }
    // 上方的清單由上往下讀，直線從第一層的框往上拉到每一列
    for (const r of rel) { const p = r.n.parent, x = at + 11 - 6; r.n.path = p === n ? [point(x, up ? -n.h / 2 : n.h / 2), point(x, r.n.cy), point(r.n.cx - r.n.w / 2, r.n.cy)] : elbow(p, r.n); }
  });
  root.kids.forEach((n, i) => { const p = i ? root.kids[i - 1] : root; n.path = [point(p.cx + p.w / 2, 0), point(n.cx - n.w / 2, 0)]; });
  const end = root.kids.length ? edge + gap * 0.5 : root.w / 2;
  return root.kids.length ? [{ role: 'axis', points: [point(root.w / 2, 0), point(end, 0)] }] : [];
}

// 直式：軸往下走，第一層一個一個往下排，細項縮排跟在後面。適合手機
function timelineDown(root, o) {
  const x = -root.w / 2 + 18, left = x + 24; let y = root.h / 2 + o.gapY * 2;
  for (const n of root.kids) {
    n.cx = left + n.w / 2; n.cy = y + n.h / 2; n.side = 'right'; n.path = [point(x, n.cy), point(left, n.cy)]; y += n.h + o.gapY;
    const { rows, h } = rowsOf(n.kids, o);
    for (const r of rows) { r.n.cx = left + 24 + r.dx + r.n.w / 2; r.n.cy = y + r.cy; r.n.side = 'right'; r.n.path = elbow(r.n.parent, r.n); }
    y += h + (rows.length ? o.gapY : 0) + o.gapY * 1.2;
  }
  return root.kids.length ? [{ role: 'axis', points: [point(x, root.h / 2), point(x, y)] }] : [];
}

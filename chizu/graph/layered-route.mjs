// 分層的最後一步：決定每一層的高度、層與層之間留多寬，然後替每條線走出路徑（頭尾在節點邊框，中間是轉折點）。
// 仍然以「由上往下」來算；線一律從節點下緣離開、從上緣進去。
const TRACK = 14;            // 直角走線時，相鄰兩條橫線的距離
const point = (x, y) => ({ x, y });

export function routeEdges(layers, chains, o) {
  const gaps = Array.from({ length: layers.length + 1 }, () => []), lines = chains.map((c) => trace(c, gaps));
  const ortho = o.route === 'ortho', { top, bottom, total } = stackLayers(layers, gaps, ortho, o);
  for (const list of layers) for (const v of list) v.y = o.align === 'start' ? top[v.layer] + v.h / 2 : (top[v.layer] + bottom[v.layer]) / 2;
  const edges = lines.map(({ link, runs }) => { const points = simplify(runs.flatMap((r) => r(top, bottom, ortho))); return { link, points, label: halfway(points) }; });
  let right = 0; for (const list of layers) for (const v of list) right = Math.max(right, v.x + v.w / 2);
  return { edges, w: right, h: total };
}

// 出入口在邊框上的位置：有好幾個出口就平均分；同一對節點之間的多條線錯開一點
function portX(v, l, isOut) {
  if (l.ports) { const [i, n] = isOut ? [l.out, v.outs] : [l.in, v.ins]; return v.x - v.w / 2 + (v.w * (i + 1)) / (n + 1); }
  return v.x + (l.twin - (l.twins - 1) / 2) * Math.min(12, v.w / (l.twins + 1));
}

// 一條線要經過哪些「層與層之間的空隙」：先登記在 gaps（才知道空隙要留多寬），回傳之後怎麼畫
function trace({ link, top, low, stops, laneTop, laneLow }, gaps) {
  const runs = [], cross = (g, from, to, up, down) => { const s = { from, to, up, down, lo: Math.min(from, to), hi: Math.max(from, to), src: null, dst: null }; if (s.hi - s.lo > 0.5) gaps[g].push(s); return s; };
  if (!laneTop) {
    const path = [top, ...stops, low], xs = straighten(path.map((v, i) => (i === 0 ? portX(v, link, true) : i === path.length - 1 ? portX(v, link, false) : v.x)));
    path.forEach((v, i) => {
      const w = path[i + 1]; if (!w) return;
      const x0 = xs[i], x1 = xs[i + 1], s = cross(w.layer, x0, x1, [x0], [x1]);
      if (!i) s.src = v; if (i + 2 === path.length) s.dst = w;
      runs.push((t, b, ortho) => [...(i ? [] : [point(x0, v.y + v.h / 2)]), point(x0, b[v.layer]), ...middle(s, ortho), point(x1, t[w.layer]), ...(i + 2 < path.length ? [] : [point(x1, w.y - w.h / 2)])]);
    });
    return { link, runs };
  }
  // 往回走：出口往下繞進車道，一路往上，再從上面繞回入口
  const out = portX(low, link, true), into = portX(top, link, false), back = laneTop === laneLow ? [laneLow] : [laneLow, ...[...stops].reverse(), laneTop];
  straighten(back.map((v) => v.x)).forEach((x, i) => { back[i].x = x; });
  const dip = cross(low.layer + 1, out, laneLow.x, [out, laneLow.x], []); dip.turn = 'below';
  runs.push((t, b) => [point(out, low.y + low.h / 2), point(out, turnY(dip, t, b, low.layer)), point(laneLow.x, turnY(dip, t, b, low.layer))]);
  back.forEach((v, i) => {
    const w = back[i + 1]; runs.push((t, b) => [point(v.x, b[v.layer]), point(v.x, t[v.layer])]); if (!w) return;
    const s = cross(v.layer, w.x, v.x, [w.x], [v.x]); runs.push((t, b, ortho) => middle(s, ortho).reverse());
  });
  const rise = cross(top.layer, laneTop.x, into, [], [laneTop.x, into]); rise.turn = 'above';
  runs.push((t, b) => [point(laneTop.x, turnY(rise, t, b, top.layer)), point(into, turnY(rise, t, b, top.layer)), point(into, top.y - top.h / 2)]);
  return { link, runs };
}
// 差不到一像素就當成直的，免得直角走線出現歪一點點的線
const straighten = (xs) => { for (let i = 1; i < xs.length; i++) if (Math.abs(xs[i] - xs[i - 1]) < 1) xs[i] = xs[i - 1]; return xs; };
const middle = (s, ortho) => (ortho && s.y !== undefined ? [point(s.from, s.y), point(s.to, s.y)] : []);
const turnY = (s, t, b, layer) => (s.y !== undefined ? s.y : s.turn === 'below' ? b[layer] + TRACK : t[layer] - TRACK);

// 由上往下疊：每層的高度取最高的節點，空隙至少 gapLayer，軌道多就撐開
function stackLayers(layers, gaps, ortho, o) {
  const top = [], bottom = []; let y = 0;
  layers.forEach((list, k) => {
    y += openGap(gaps[k], y, k === 0, ortho, o);
    top[k] = y; y += Math.max(...list.map((v) => v.h)); bottom[k] = y;
  });
  return { top, bottom, total: y + openGap(gaps[layers.length], y, true, ortho, o) };
}
function openGap(segs, y, outer, ortho, o) {
  const used = ortho ? segs : segs.filter((s) => s.turn);
  if (!used.length) return outer ? 0 : o.gapLayer;
  if (!ortho) {                                            // 斜線模式只有掉頭的線需要橫走：貼著節點那一側排
    const below = used.filter((s) => s.turn === 'below'), above = used.filter((s) => s.turn === 'above'), deep = lay(below) + 1, high = lay(above) + 1;
    const size = outer ? (deep + high) * TRACK * 0.8 + TRACK * 0.6 : Math.max(o.gapLayer, (deep + high + 2) * TRACK);
    for (const s of below) s.y = y + (s.track + 1) * TRACK * 0.8;
    for (const s of above) s.y = y + size - (s.track + 1) * TRACK * 0.8;
    return size;
  }
  const count = lay(used) + 1, size = Math.max(outer ? 0 : o.gapLayer, (count + 1) * TRACK), step = size / (count + 1);
  for (const s of used) s.y = y + (s.track + 1) * step;
  return size;
}

// ---------- 分軌道 ----------
// 兩條橫線左右有重疊就不能同一軌；誰在上面，看哪一種交叉少。回傳用到的最大軌號（沒有就 -1）
function lay(segs) {
  const n = segs.length, above = segs.map(() => []), need = new Int32Array(n), clash = (a, b) => a.lo < b.hi + 6 && b.lo < a.hi + 6 && !(a.src && a.src === b.src && Math.abs(a.from - b.from) < 1) && !(a.dst && a.dst === b.dst && Math.abs(a.to - b.to) < 1);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (!clash(segs[i], segs[j])) continue;
    const a = crossings(segs[i], segs[j]), b = crossings(segs[j], segs[i]); if (a === b) continue;
    const [p, q] = a < b ? [i, j] : [j, i]; above[p].push(q); need[q]++;
  }
  const done = new Uint8Array(n), floor = new Int32Array(n), rows = []; let most = -1;
  for (let k = 0; k < n; k++) {                            // 每次挑限制最少的先放；互相牽制成圈時也放得下去
    let i = -1; for (let j = 0; j < n; j++) if (!done[j] && (i < 0 || need[j] < need[i] || (need[j] === need[i] && segs[j].lo < segs[i].lo))) i = j;
    done[i] = 1; let t = floor[i];
    while (rows[t]?.some((s) => clash(s, segs[i]))) t++;
    (rows[t] ||= []).push(segs[i]); segs[i].track = t; most = Math.max(most, t);
    for (const q of above[i]) { need[q]--; floor[q] = Math.max(floor[q], t + 1); }
  }
  return most;
}
// s 在 t 上面時會交叉幾次；兩條直線剛好疊在一起的情況罰重一點
function crossings(s, t) {
  let c = 0;
  for (const x of s.down) if (x > t.lo && x < t.hi) c++;
  for (const x of t.up) if (x > s.lo && x < s.hi) c++;
  for (const x of s.down) for (const y of t.up) if (Math.abs(x - y) < 6) c += 10;
  return c;
}

// ---------- 路徑小工具 ----------
// 拿掉重複的點、以及剛好在直線上的點
function simplify(points) {
  const out = [];
  for (const p of points) {
    const a = out[out.length - 1], b = out[out.length - 2];
    if (a && Math.abs(a.x - p.x) < 0.05 && Math.abs(a.y - p.y) < 0.05) continue;
    if (a && b && Math.abs((a.x - b.x) * (p.y - b.y) - (a.y - b.y) * (p.x - b.x)) < 0.05 && (a.x - b.x) * (p.x - a.x) + (a.y - b.y) * (p.y - a.y) >= 0) out.pop();
    out.push(p);
  }
  return out;
}
function halfway(points) {
  const seg = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y)); let left = seg.reduce((a, b) => a + b, 0) / 2;
  for (let i = 0; i < seg.length; i++) { if (left <= seg[i] && seg[i]) { const k = left / seg[i]; return point(points[i].x + (points[i + 1].x - points[i].x) * k, points[i].y + (points[i + 1].y - points[i].y) * k); } left -= seg[i]; }
  return points[0];
}

// 轉折處磨圓，回傳 SVG 路徑
export function roundPath(points, r = 10) {
  if (!points.length) return '';
  const f = (v) => Math.round(v * 100) / 100; let d = `M${f(points[0].x)} ${f(points[0].y)}`;
  for (let i = 1; i < points.length; i++) {
    const p = points[i], a = points[i - 1], b = points[i + 1];
    if (!b) { d += `L${f(p.x)} ${f(p.y)}`; break; }
    const la = Math.hypot(p.x - a.x, p.y - a.y), lb = Math.hypot(b.x - p.x, b.y - p.y), k = Math.min(r, la / 2, lb / 2); if (!(k > 0.1)) { d += `L${f(p.x)} ${f(p.y)}`; continue; }
    d += `L${f(p.x + ((a.x - p.x) / la) * k)} ${f(p.y + ((a.y - p.y) / la) * k)}Q${f(p.x)} ${f(p.y)} ${f(p.x + ((b.x - p.x) / lb) * k)} ${f(p.y + ((b.y - p.y) / lb) * k)}`;
  }
  return d;
}

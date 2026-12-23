// 斜視圖的小引擎：每件家具只用真的長寬高寫一次，四個方向、受光、影子都由這裡算，所以全部東西的透視和光一致。
// 座標：一格＝10 公分；x 往右下、y 往左下、z 往上。看得到的是朝 +x、+y、+z 的面。家具的「正面」都寫成朝 +y。
// 畫出來的是很輕的樹 [標籤, 屬性, 孩子]，toDOM() 變成節點、toText() 變成字串（做圖片用）。
export const A = .7071, B = .4082, C = .8165, S = B / A;
export const iso = (x, y, z = 0) => [(x - y) * A, (x + y) * B - z * C];
/** 畫面上的點，在高度 z 的平面上是哪裡 */
export const flat = (sx, sy, z = 0) => { const a = sx / A, b = (sy + z * C) / B; return [(a + b) / 2, (b - a) / 2]; };
const f = (n) => Math.round(n * 100) / 100;
export const at = (p) => f(p[0]) + ' ' + f(p[1]);
export const poly = (ps, open) => 'M' + ps.map(at).join('L') + (open ? '' : 'Z');

// ---------- 顏色與光 ----------
const lin = (v) => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4), gam = (v) => (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055);
const seen = new Map();
export const rgb = (c) => { let v = seen.get(c); if (!v) { const n = parseInt(c.slice(1), 16); v = [n >> 16, (n >> 8) & 255, n & 255].map((x) => lin(x / 255)); seen.set(c, v); } return v; };
const two = (v) => Math.round(gam(Math.max(0, Math.min(1, v))) * 255).toString(16).padStart(2, '0');
export const hex = (v) => '#' + two(v[0]) + two(v[1]) + two(v[2]);
/** 兩個顏色之間（線性光） */
export const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return hex(p.map((v, i) => v + (q[i] - v) * t)); };
export const lighter = (c, t) => mix(c, '#ffffff', t);
export const darker = (c, t) => mix(c, '#1a1420', t);
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const VIEW = unit([1, 1, 1]);
/** 這個方向的面、在這個地方，收到多少光 → [r,g,b] 倍率 */
export function lit(L, n, pos) {
  const up = .5 + .5 * n[2], d = Math.max(0, -(n[0] * L.to[0] + n[1] * L.to[1] + n[2] * L.to[2])), o = [0, 0, 0];
  for (let i = 0; i < 3; i++) o[i] = L.amb[i] + L.sky[i] * up + L.sun[i] * d;
  if (pos && L.lamps) for (const l of L.lamps) {
    const v = [l.x - pos[0], l.y - pos[1], l.z - pos[2]], q = Math.hypot(...v) || 1, w = Math.max(0, (n[0] * v[0] + n[1] * v[1] + n[2] * v[2]) / q) * .75 + .25, k = l.p * w / (1 + (q / l.r) ** 2);
    for (let i = 0; i < 3; i++) o[i] += l.c[i] * k;
  }
  return o;
}
export const shade = (base, L, n, pos) => { const c = rgb(base), k = lit(L, n, pos); return hex([0, 1, 2].map((i) => { const v = c[i] * k[i]; return v > .8 ? .8 + (1 - Math.exp(-(v - .8) / .2)) * .2 : v; })); };

// ---------- 樹 → 節點或字串 ----------
const NS = 'http://www.w3.org/2000/svg';
export function toDOM(t) {
  if (t == null || t === false) return document.createDocumentFragment();
  if (typeof t === 'string') return document.createTextNode(t);
  if (typeof t[0] !== 'string') { const fr = document.createDocumentFragment(); for (const x of t) if (x) fr.append(toDOM(x)); return fr; }
  const el = document.createElementNS(NS, t[0]); if (t[1]) for (const k in t[1]) if (t[1][k] != null && t[1][k] !== false) el.setAttribute(k, t[1][k]);
  if (t[2] != null) for (const x of Array.isArray(t[2]) && typeof t[2][0] !== 'string' ? t[2] : [t[2]]) if (x) el.append(toDOM(x));
  return el;
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export function toText(t) {
  if (t == null || t === false) return '';
  if (typeof t === 'string') return esc(t);
  if (typeof t[0] !== 'string') return t.map(toText).join('');
  let a = ''; if (t[1]) for (const k in t[1]) if (t[1][k] != null && t[1][k] !== false) a += ' ' + k + '="' + esc(t[1][k]) + '"';
  return '<' + t[0] + a + '>' + (t[2] == null ? '' : Array.isArray(t[2]) && typeof t[2][0] !== 'string' ? t[2].map(toText).join('') : toText(t[2])) + '</' + t[0] + '>';
}
let count = 0;
export const newId = () => 'nx' + (++count).toString(36);
/** 橫向漸層：stops＝[[畫面 x, 顏色]…] */
export function fade(stops) {
  const a = stops[0][0], b = stops.at(-1)[0], id = newId(), w = b - a || 1;
  return [['linearGradient', { id, gradientUnits: 'userSpaceOnUse', x1: f(a), x2: f(b), y1: 0, y2: 0 }, stops.map(([x, c, o]) => ['stop', { offset: f((x - a) / w), 'stop-color': c, 'stop-opacity': o }])], 'url(#' + id + ')'];
}
export const dice = (seed) => { let a = seed >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
export const seedOf = (s) => { let v = 7; for (const c of String(s)) v = Math.imul(v ^ c.charCodeAt(0), 16777619) >>> 0; return v; };

// ---------- 誰在前面 ----------
/** 兩個方盒：1＝a 在前（後畫）、-1＝b 在前、0＝畫面上沒有疊到 */
export function front(a, b) {
  const E = .02, u = (q, i) => [2 * B * q[i] - C * q[5], 2 * B * q[i + 3] - C * q[2]];
  if (a[3] - a[1] <= b[0] - b[4] + E || b[3] - b[1] <= a[0] - a[4] + E) return 0;
  for (const i of [0, 1]) { const p = u(a, i), q = u(b, i); if (p[1] <= q[0] + E || q[1] <= p[0] + E) return 0; }
  let best = -1e9, out = 0;
  for (const i of [0, 1, 2]) { const ab = b[i] - a[i + 3], ba = a[i] - b[i + 3]; if (ab > best) { best = ab; out = -1; } if (ba > best) { best = ba; out = 1; } }
  return out;
}
/** 由遠到近排好。list＝[{ b:[x0,y0,z0,x1,y1,z1], … }] */
export function order(list) {
  const n = list.length, next = list.map(() => []), wait = new Array(n).fill(0), key = list.map(({ b }) => b[0] + b[3] + b[1] + b[4] + (b[2] + b[5]) * 1.02);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const r = list[i].on === list[j] ? 1 : list[j].on === list[i] ? -1 : front(list[i].b, list[j].b); if (r > 0) { next[j].push(i); wait[i]++; } else if (r < 0) { next[i].push(j); wait[j]++; } }
  const out = [], left = new Set(list.keys());
  while (left.size) {
    let pick = -1; for (const i of left) if (!wait[i] && (pick < 0 || key[i] < key[pick])) pick = i;
    if (pick < 0) for (const i of left) if (pick < 0 || key[i] < key[pick]) pick = i;   // 互相咬住（形狀真的穿過去）：遠的先畫
    left.delete(pick); out.push(list[pick]); for (const j of next[pick]) wait[j]--;
  }
  return out;
}
/** 一堆點的外框（凸包） */
export function hull(ps) {
  const p = [...ps].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (l) => { const o = []; for (const q of l) { while (o.length > 1 && (o.at(-1)[0] - o.at(-2)[0]) * (q[1] - o.at(-2)[1]) - (o.at(-1)[1] - o.at(-2)[1]) * (q[0] - o.at(-2)[0]) <= 0) o.pop(); o.push(q); } o.pop(); return o; };
  return p.length < 3 ? p : [...half(p), ...half(p.reverse())];
}

// ---------- 平面上的形狀（給 ext 用；i＝往內縮多少） ----------
export const rect = (x0, y0, x1, y1, r = 0) => (i = 0) => {
  const a = x0 + i, b = y0 + i, c = x1 - i, d = y1 - i, q = Math.max(0, Math.min(r - i * .6, (c - a) / 2, (d - b) / 2)); if (q < .06) return [[a, b], [c, b], [c, d], [a, d]];
  const o = [], n = q > 2.4 ? 8 : 5; for (const [cx, cy, s] of [[c - q, b + q, -.5], [c - q, d - q, 0], [a + q, d - q, .5], [a + q, b + q, 1]]) for (let k = 0; k <= n; k++) { const t = (s + k / n / 2) * Math.PI; o.push([cx + q * Math.cos(t), cy + q * Math.sin(t)]); }
  return o;
};
export const round = (cx, cy, r, ry = r, n = 36) => (i = 0) => Array.from({ length: n }, (_, k) => { const t = k / n * 2 * Math.PI; return [cx + (r - i) * Math.cos(t), cy + (ry - i) * Math.sin(t)]; });
/** 自己給的輪廓（往中心縮） */
export const blob = (pts) => { const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length; return (i = 0) => (i ? pts.map(([x, y]) => { const l = Math.hypot(x - cx, y - cy) || 1; return [x - (x - cx) / l * i, y - (y - cy) / l * i]; }) : pts); };

/** 畫一件東西用的筆。r＝轉幾次 90 度，w、d＝沒轉之前的寬深，L＝光，pos＝在房間裡的位置（收檯燈的光用） */
export class Geo {
  constructor({ r = 0, w, d, L, pos = null, seed = 1 }) { this.r = r & 3; this.w = w; this.d = d; this.L = L; this.pos = pos; this.parts = []; this.sh = []; this.home = 0; this.rnd = dice(seed); }
  // ---------- 轉向 ----------
  T(x, y) { const { w, d, r } = this; return r === 1 ? [d - y, x] : r === 2 ? [w - x, d - y] : r === 3 ? [y, w - x] : [x, y]; }
  N(n) { const [x, y, z] = n, r = this.r; return r === 1 ? [-y, x, z] : r === 2 ? [-x, -y, z] : r === 3 ? [y, -x, z] : [x, y, z]; }
  p(x, y, z = 0) { const [a, b] = this.T(x, y); return iso(a, b, z); }
  /** 顏色：base 在這個方向的面上看起來的樣子（n 是本地方向） */
  c(base, n = [0, 0, 1]) { return shade(base, this.L, this.N(n), this.pos); }
  world(base, n) { return shade(base, this.L, n, this.pos); }
  /** 朝 n 的面看不看得到 */
  sees(n) { const v = this.N(n); return v[0] * VIEW[0] + v[1] * VIEW[1] + v[2] * VIEW[2] > .001; }
  // ---------- 收集 ----------
  bb(ps, z0, z1) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, y] of ps) { const [X, Y] = this.T(x, y); a = Math.min(a, X); b = Math.min(b, Y); c = Math.max(c, X); d = Math.max(d, Y); } return [a, b, Math.min(z0, z1), c, d, Math.max(z0, z1)]; }
  /** home：這一塊算在家具的哪一段（轉角沙發兩段、高架床上下層，各自跟別的家具排前後） */
  add(b, ...t) { this.parts.push({ b, t, home: this.home }); return this; }
  /** 接在上一塊後面（同一塊的細節，不用重新排前後） */
  also(...t) { this.parts.at(-1).t.push(...t); return this; }
  /** 最後加的這一塊，一定畫在往前數第 n 塊的上面（毯子蓋在被子上） */
  over(n = 1) { this.parts.at(-1).on = this.parts.at(-1 - n); return this; }
  shadow(ps, z0, z1) { if (this.mute) return; const q = ps.length > 14 ? ps.filter((_, i) => i % Math.ceil(ps.length / 10) === 0) : ps; this.sh.push(q.flatMap(([x, y]) => { const [X, Y] = this.T(x, y); return z1 == null ? [[X, Y, z0]] : [[X, Y, z0], [X, Y, z1]]; })); }
  tree(extra = [], home) { return order([...(home == null ? this.parts : this.parts.filter((p) => p.home === home)), ...extra]).map((p) => p.t); }

  // ---------- 直立的柱體：盒子、圓柱、任何輪廓 ----------
  /** shape(縮)→輪廓。o：{ b 上緣圓角, m 側面另外的顏色, top 上面另外的顏色, edge 上緣亮線, noTop } */
  ext(shape, z0, z1, m, o = {}) {
    const loc = shape(0), side = o.m || m, b = Math.min(o.b || 0, (z1 - z0) * .96), out = [], sharp = loc.length <= 8 && !o.smooth;
    const path = (i, zt, zb, tilt, base) => {
      const w = shape(i).map(([x, y]) => this.T(x, y)), n = w.length, sx = w.map(([x, y]) => x - y), li = sx.indexOf(Math.min(...sx)), ri = sx.indexOf(Math.max(...sx));
      const walk = (s) => { const o = [w[li]]; for (let k = li; k !== ri;) { k = (k + s + n) % n; o.push(w[k]); } return o; }, one = walk(1), two = walk(-1), mean = (l) => l.reduce((t, p) => t + p[0] + p[1], 0) / l.length, fr = mean(one) > mean(two) ? one : two, bk = fr === one ? two : one;
      const cs = Math.cos(tilt), sn = Math.sin(tilt), hue = (p, q) => { let nx = q[1] - p[1], ny = p[0] - q[0]; if (nx + ny < 0 || (Math.abs(nx + ny) < 1e-6 && nx < 0)) { nx = -nx; ny = -ny; } const l = Math.hypot(nx, ny) || 1; return shade(base, this.L, [nx / l * cs, ny / l * cs, sn], this.pos); };
      const lo = fr.map(([x, y]) => iso(x, y, zb)), hi = fr.map(([x, y]) => iso(x, y, zt));
      if (sharp && !tilt) { const g = []; for (let k = 0; k < fr.length - 1; k++) { if (hi[k + 1][0] - hi[k][0] < .01) continue; g.push(['path', { d: poly([hi[k], lo[k], lo[k + 1], hi[k + 1]]), fill: hue(fr[k], fr[k + 1]) }]); } return [['path', { d: poly([hi[0], ...lo, hi.at(-1), ...[...bk].reverse().map(([x, y]) => iso(x, y, zt))]), fill: hue(fr.at(-2), fr.at(-1)) }], ...g]; }
      const st = []; for (let k = 0; k < fr.length - 1; k++) { const c = hue(fr[k], fr[k + 1]); if (sharp) st.push([hi[k][0], c], [hi[k + 1][0], c]); else st.push([(hi[k][0] + hi[k + 1][0]) / 2, c]); }
      const thin = st.filter((s, k) => k === 0 || k === st.length - 1 || sharp || s[1] !== st[k - 1][1]), [g, url] = fade(thin.length > 1 ? thin : [thin[0], [thin[0][0] + 1, thin[0][1]]]);
      return [g, ['path', { d: poly([hi[0], ...lo, hi.at(-1), ...(tilt || b ? [...bk].reverse().slice(1, -1).map(([x, y]) => iso(x, y, zt)) : [...hi].reverse().slice(1, -1))]), fill: url }]];
    };
    out.push(...path(0, z1 - b, z0, 0, side));
    if (b) { const n = b > .7 ? 4 : b > .3 ? 3 : 2; for (let k = 1; k <= n; k++) { const t = k / n * Math.PI / 2, tm = (k - .5) / n * Math.PI / 2; out.push(...path(b * (1 - Math.cos(t)), z1 - b + b * Math.sin(t), z1 - b + b * Math.sin((k - 1) / n * Math.PI / 2) - .1, tm, k === n ? m : side)); } }
    if (!o.noTop) { const tp = shape(b).map(([x, y]) => this.p(x, y, z1)); out.push(['path', { d: poly(tp), fill: this.c(o.top || m) }]); if (o.edge !== 0 && !b) { const ln = this.rim(shape(0), z1); out.push(['path', { d: poly(ln, true), fill: 'none', stroke: this.world(lighter(o.top || m, .5), [0, 0, 1]), 'stroke-width': o.edge || .14, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', opacity: .62 }]); } }
    this.shadow(loc, z0, z1); return this.add(this.bb(loc, z0, z1), ...out);
  }
  /** 上緣靠近看的人的那一圈 */
  rim(loc, z) { const w = loc.map(([x, y]) => this.T(x, y)), n = w.length, sx = w.map(([x, y]) => x - y), li = sx.indexOf(Math.min(...sx)), ri = sx.indexOf(Math.max(...sx)), walk = (s) => { const o = [w[li]]; for (let k = li; k !== ri;) { k = (k + s + n) % n; o.push(w[k]); } return o; }, a = walk(1), b = walk(-1), m = (l) => l.reduce((t, p) => t + p[0] + p[1], 0) / l.length; return (m(a) > m(b) ? a : b).map(([x, y]) => iso(x, y, z)); }
  /** 方盒。on：{ py, px, ny, nx, top }，各給 (寬, 高, 上色) => 樹；左上角是原點，往下是正的 */
  box(x0, y0, z0, x1, y1, z1, m, o = {}) {
    this.ext(rect(x0, y0, x1, y1, o.r || 0), z0, z1, m, o);
    if (o.on) for (const k in o.on) if (o.on[k]) this.face(k, x0, y0, z0, x1, y1, z1, o.on[k]);
    return this;
  }
  /** 在上一個方盒的某一面畫東西 */
  face(k, x0, y0, z0, x1, y1, z1, draw) {
    const n = { py: [0, 1, 0], ny: [0, -1, 0], px: [1, 0, 0], nx: [-1, 0, 0], top: [0, 0, 1] }[k]; if (!this.sees(n)) return this;
    const [o, u, v, w, h] = k === 'py' ? [[x0, y1, z1], [1, 0, 0], [0, 0, -1], x1 - x0, z1 - z0] : k === 'ny' ? [[x1, y0, z1], [-1, 0, 0], [0, 0, -1], x1 - x0, z1 - z0] : k === 'px' ? [[x1, y1, z1], [0, -1, 0], [0, 0, -1], y1 - y0, z1 - z0] : k === 'nx' ? [[x0, y0, z1], [0, 1, 0], [0, 0, -1], y1 - y0, z1 - z0] : [[x0, y0, z1], [1, 0, 0], [0, 1, 0], x1 - x0, y1 - y0];
    return this.also(this.plane(o, u, v, draw(w, h, (c) => this.c(c, n), this.rnd)));
  }
  /** 任何一個平面：o 原點、u 往右、v 往下（本地方向） */
  plane(o, u, v, kids, more) {
    const a = this.p(...o), p = this.p(o[0] + u[0], o[1] + u[1], o[2] + u[2]), q = this.p(o[0] + v[0], o[1] + v[1], o[2] + v[2]), r = (n) => Math.round(n * 1e4) / 1e4;
    return ['g', { transform: 'matrix(' + [p[0] - a[0], p[1] - a[1], q[0] - a[0], q[1] - a[1], a[0], a[1]].map(r).join(' ') + ')', ...more }, kids];
  }
  // ---------- 歪的盒子：椅背、翻開的書、斜的抱枕 ----------
  /** 原點加三個方向。o.r＝用同色的粗線把角磨圓 */
  skew(o, u, v, w, m, opt = {}) {
    const add = (...l) => l.reduce((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + p[2]]), O = [0, 0, 0], faces = [[O, u, v], [w, v, u], [O, v, w], [u, w, v], [O, w, u], [v, u, w]], ctr = add(o, u.map((x) => x / 2), v.map((x) => x / 2), w.map((x) => x / 2)), out = [], all = [];
    for (const a of [O, u]) for (const b of [O, v]) for (const c of [O, w]) all.push(add(o, a, b, c));
    for (const [s, a, b] of faces) {
      const q = [add(o, s), add(o, s, a), add(o, s, a, b), add(o, s, b)]; let n = unit(cross(a, b)); const mid = add(o, s, a.map((x) => x / 2), b.map((x) => x / 2)), d = add(mid, ctr.map((x) => -x)); if (n[0] * d[0] + n[1] * d[1] + n[2] * d[2] < 0) n = n.map((x) => -x);
      if (!this.sees(n)) continue; const col = this.c(opt.faces?.(n) || m, n); out.push([n, ['path', { d: poly(q.map((p) => this.p(...p))), fill: col, stroke: opt.r ? col : null, 'stroke-width': opt.r ? opt.r * 2 : null, 'stroke-linejoin': 'round' }]]);
    }
    out.sort((a, b) => a[0][2] - b[0][2]); const xy = all.map(([x, y]) => [x, y]), zs = all.map((p) => p[2]); this.sh.push(all.map(([x, y, z]) => [...this.T(x, y), z]));
    return this.add(this.bb(xy, Math.min(...zs), Math.max(...zs)), ...out.map((x) => x[1]));
  }
  /** 三度空間裡的一片（自動判斷朝哪邊） */
  sheet(ps, m, o = {}) { const n0 = unit(cross(ps[1].map((v, i) => v - ps[0][i]), ps[2].map((v, i) => v - ps[0][i]))), n = this.sees(n0) ? n0 : n0.map((x) => -x); this.sh.push(ps.map(([x, y, z]) => [...this.T(x, y), z])); return this.add(this.bb(ps.map((p) => [p[0], p[1]]), Math.min(...ps.map((p) => p[2])), Math.max(...ps.map((p) => p[2]))), ['path', { d: poly(ps.map((p) => this.p(...p))), fill: o.fill || this.c(m, o.n || n), stroke: o.line ? this.c(o.line, n) : null, 'stroke-width': o.lw || null, 'stroke-linejoin': 'round', opacity: o.o }]); }

  // ---------- 旋轉體：花瓶、燈罩、碗、盆 ----------
  /** prof＝[[半徑, 高]…] 由下往上。o：{ smooth, open 內側顏色, noTop, top, glow } */
  lathe(cx, cy, prof, m, o = {}) {
    let ps = prof; if (o.smooth && prof.length > 2) { ps = []; for (let i = 0; i < prof.length - 1; i++) { const p = [prof[i - 1] || prof[i], prof[i], prof[i + 1], prof[i + 2] || prof[i + 1]], n = 7; for (let k = 0; k < n; k++) { const t = k / n; ps.push([0, 1].map((j) => .5 * (2 * p[1][j] + (p[2][j] - p[0][j]) * t + (2 * p[0][j] - 5 * p[1][j] + 4 * p[2][j] - p[3][j]) * t * t + (3 * p[1][j] - p[0][j] - 3 * p[2][j] + p[3][j]) * t * t * t))); } } ps.push(prof.at(-1)); }
    const [X, Y] = this.T(cx, cy), right = [], R = Math.max(...ps.map((p) => p[0])), T = S / C, c0 = iso(X, Y, 0);
    ps.forEach(([r, z], i) => { const a = ps[i - 1] || ps[i], b = ps[i + 1] || ps[i], dz = b[1] - a[1], m1 = dz ? (b[0] - a[0]) / dz : 0, sn = m1 * T; if (Math.abs(sn) > 1 && i && i < ps.length - 1) return; const s = Math.max(-1, Math.min(1, sn)), k = Math.sqrt(1 - s * s); right.push([r * k, -z * C + r * S * s]); });
    const [r0, zb] = ps[0], [r1, zt] = ps.at(-1), base = [], cap = [], s0 = Math.atan2((right[0][1] + zb * C) / (r0 * S || 1), right[0][0] / (r0 || 1)), s1 = Math.atan2((right.at(-1)[1] + zt * C) / (r1 * S || 1), right.at(-1)[0] / (r1 || 1));
    for (let k = 0; k <= 12; k++) { const t = Math.PI - s0 + (2 * s0 - Math.PI) * (k / 12); base.push([r0 * Math.cos(t), -zb * C + r0 * S * Math.sin(t)]); }
    for (let k = 0; k <= 12; k++) { const t = s1 - (Math.PI + 2 * s1) * (k / 12); cap.push([r1 * Math.cos(t), -zt * C + r1 * S * Math.sin(t)]); }
    const slope = (ps.at(-1)[0] - ps[0][0]) / ((ps.at(-1)[1] - ps[0][1]) || 1), nz = Math.max(-.6, Math.min(.6, -slope / Math.hypot(1, slope))), k = Math.sqrt(1 - nz * nz), d2 = Math.SQRT1_2;
    const st = [-1, -.8, -.45, 0, .4, .75, 1].map((u) => { const v = Math.sqrt(1 - u * u), n = [(u * d2 + v * d2) * k, (-u * d2 + v * d2) * k, nz]; return [c0[0] + u * R, o.glow ? mix(this.world(m, n), o.glow, .82 - Math.abs(u) * .2) : this.world(m, n)]; }), [g, url] = fade(st), put = ([x, y]) => [x + c0[0], y + c0[1]];
    const body = [...right.map(([x, y]) => [-x, y]).reverse(), ...base.slice(1, -1), ...right, ...cap.slice(1, -1)].map(put), out = [g, ['path', { d: poly(body), fill: url }]];
    const disc = (r, z, fill, more) => ['ellipse', { cx: f(c0[0]), cy: f(c0[1] - z * C), rx: f(r), ry: f(r * S), fill, ...more }];
    if (o.open) { out.push(disc(r1, zt, this.c(o.rim || lighter(m, .16))), disc(r1 * (o.lip || .88), zt - .04, o.glow ? mix(this.c(o.open), o.glow, .9) : this.c(darker(o.open, .3)))); if (o.fill) out.push(disc(r1 * (o.lip || .88) * .94, zt - (o.sink || .3), this.c(o.fill))); } else if (!o.noTop) out.push(disc(r1, zt, o.glow ? mix(this.c(o.top || m), o.glow, .7) : this.c(o.top || m)));
    const circ = round(cx, cy, 1, 1, 10)(0).map(([x, y]) => [x - cx, y - cy]); if (!this.mute) for (let i = 0; i < prof.length - 1; i++) this.sh.push(circ.flatMap(([x, y]) => [prof[i], prof[i + 1]].map(([r, z]) => [...this.T(cx + x * r, cy + y * r), z])));
    return this.add([X - R, Y - R, zb, X + R, Y + R, zt], ...out);
  }
  cyl(cx, cy, r, z0, z1, m, o) { return this.lathe(cx, cy, [[r, z0], [r, z1]], m, o); }
  ball(cx, cy, cz, r, m, o = {}) {
    const p = this.p(cx, cy, cz), id = newId(), n = (x, y, z) => this.world(m, unit([x, y, z])), g = ['radialGradient', { id, gradientUnits: 'userSpaceOnUse', cx: f(p[0] - r * .28), cy: f(p[1] - r * .42), r: f(r * 1.36) }, o.glow ? [['stop', { offset: 0, 'stop-color': o.glow }], ['stop', { offset: .55, 'stop-color': o.glow }], ['stop', { offset: 1, 'stop-color': mix(o.glow, this.world(m, [0, 1, 0]), .5) }]] : [['stop', { offset: 0, 'stop-color': n(.1, .5, 1) }], ['stop', { offset: .45, 'stop-color': n(.3, .9, .4) }], ['stop', { offset: .8, 'stop-color': n(.9, .5, 0) }], ['stop', { offset: 1, 'stop-color': n(1, .1, -.6) }]]];
    const c = round(cx, cy, r, r, 8)(0).map(([x, y]) => this.T(x, y)); if (!this.mute) this.sh.push([...c.map(([x, y]) => [x, y, cz]), ...c.map(([x, y]) => { const [X, Y] = this.T(cx, cy); return [X + (x - X) * .7, Y + (y - Y) * .7, cz + r * .7]; }), ...c.map(([x, y]) => { const [X, Y] = this.T(cx, cy); return [X + (x - X) * .7, Y + (y - Y) * .7, cz - r * .7]; })]);
    const [X, Y] = this.T(cx, cy); return this.add([X - r, Y - r, cz - r, X + r, Y + r, cz + r], g, ['circle', { cx: f(p[0]), cy: f(p[1]), r: f(r), fill: 'url(#' + id + ')' }]);
  }
  // ---------- 細的東西：桌腳、燈桿、電線 ----------
  /** 往下收細的腳：上面 (x,y,z1)，下面可以往外斜 */
  leg(x, y, z0, z1, r, m, { to = [x, y], r0 = r * .62 } = {}) {
    const t = this.p(x, y, z1), b = this.p(to[0], to[1], z0), d = Math.SQRT1_2, l = this.world(m, [-.2 * d, d, .1]), k = this.world(m, [d, .1, 0]);
    this.shadow([[x - r, y - r], [x + r, y + r], [to[0] - r0, to[1] + r0], [to[0] + r0, to[1] - r0]], z0, z1);
    const e = (u, w) => ['path', { d: 'M' + at([t[0] + u * r, t[1]]) + 'L' + at([t[0] + w * r, t[1]]) + 'L' + at([b[0] + w * r0, b[1]]) + (w - u > 1.5 ? 'A' + f(r0) + ' ' + f(r0 * S) + ' 0 0 1 ' + at([b[0] + u * r0, b[1]]) : 'L' + at([b[0] + u * r0, b[1] + r0 * S * .9])) + 'Z', fill: u < 0 ? l : k }];
    return this.add(this.bb([[x - r, y - r], [x + r, y + r], [to[0] - r0, to[1] - r0], [to[0] + r0, to[1] + r0]], z0, z1), e(-1, 1), e(.15, 1));
  }
  /** 一條有粗細的線（金屬管、藤條、花莖） */
  tube(ps, w, m, o = {}) {
    const q = ps.map((p) => this.p(...p)), d = o.curve ? smooth(q) : poly(q, true), n = [.3, .55, .5], mid = this.c(m, [0, 0, 1]); if (!this.mute && !o.quiet) for (let i = 0; i < ps.length - 1; i++) this.sh.push([ps[i], ps[i + 1]].flatMap(([x, y, z]) => [[x - w / 2, y + w / 2], [x + w / 2, y - w / 2]].map(([a, b]) => [...this.T(a, b), z])));
    const out = [['path', { d, fill: 'none', stroke: this.world(m, n), 'stroke-width': f(w), 'stroke-linecap': o.cap || 'round', 'stroke-linejoin': 'round' }]]; if (w > .34 && o.shine !== 0) out.push(['path', { d, fill: 'none', stroke: lighter(mid, .3), 'stroke-width': f(w * .3), 'stroke-linecap': 'round', 'stroke-linejoin': 'round', transform: 'translate(' + f(-w * .18) + ' ' + f(-w * .14) + ')', opacity: .7 }]);
    const h = w / 2; return this.add(this.bb(ps.flatMap(([x, y]) => [[x - h, y - h], [x + h, y + h]]), Math.min(...ps.map((p) => p[2])), Math.max(...ps.map((p) => p[2]))), ...out);
  }
  /** 弧形的牆：圓椅背、浴缸、藤籃邊。z1 可以是函式（角度）=> 高度。一段一段分開，才能把坐墊夾在中間 */
  curve(cx, cy, r0, r1, t0, t1, z0, z1, m, { n = 18, inner = m, top = m, ky = 1, lean = 0 } = {}) {
    const zt = typeof z1 === 'function' ? z1 : () => z1, P = (t, r, z) => { const q = r + lean * (z - z0); return [cx + q * Math.cos(t), cy + q * Math.sin(t) * ky, z]; };
    for (let i = 0; i < n; i++) {
      const a = t0 + (t1 - t0) * i / n, b = t0 + (t1 - t0) * (i + 1) / n, mid = (a + b) / 2, za = zt(a), zb = zt(b), out = [], face = (ps, base, nn) => { if (!this.sees(nn)) return; const c = this.c(base, nn); out.push(['path', { d: poly(ps.map((p) => this.p(...p))), fill: c, stroke: c, 'stroke-width': .07, 'stroke-linejoin': 'round' }]); };
      const N = [Math.cos(mid), Math.sin(mid) / ky, -lean]; face([P(a, r0, za), P(b, r0, zb), P(b, r0, z0), P(a, r0, z0)], inner, N.map((x) => -x)); face([P(a, r1, za), P(b, r1, zb), P(b, r1, z0), P(a, r1, z0)], m, N);
      if (i === 0 || i === n - 1) { const t = i ? b : a, z = i ? zb : za, s = i ? 1 : -1; face([P(t, r0, z), P(t, r1, z), P(t, r1, z0), P(t, r0, z0)], m, [-Math.sin(t) * s, Math.cos(t) * s, 0]); }
      face([P(a, r0, za), P(b, r0, zb), P(b, r1, zb), P(a, r1, za)], top, [0, 0, 1]);
      const ps = [P(a, r0, za), P(a, r1, za), P(b, r0, zb), P(b, r1, zb), P(a, r0, z0), P(a, r1, z0), P(b, r0, z0), P(b, r1, z0)]; if (!this.mute) this.sh.push(ps.map(([x, y, z]) => [...this.T(x, y), z])); this.add(this.bb(ps, z0, Math.max(za, zb)), ...out);
    }
    return this;
  }
  /** 抱枕：四個角比較尖、邊往內彎的一片，厚厚的 */
  pillow(o, u, v, th, m, { deco, pipe } = {}) {
    const n = unit(cross(u, v)), s = this.sees(n) ? 1 : -1, q = n.map((x) => x * s), P = (a, b, t) => this.p(...[0, 1, 2].map((i) => o[i] + u[i] * a + v[i] * b + q[i] * t)), edge = (t, e) => { const c = [[0, 0], [1, 0], [1, 1], [0, 1]], mid = [[.5, e], [1 - e, .5], [.5, 1 - e], [e, .5]]; return 'M' + at(P(...c[0], t)) + mid.map((p, i) => { const to = c[(i + 1) % 4]; const [mx, my] = [2 * p[0] - (c[i][0] + to[0]) / 2, 2 * p[1] - (c[i][1] + to[1]) / 2]; return 'Q' + at(P(mx, my, t)) + ' ' + at(P(...to, t)); }).join('') + 'Z'; };
    const deep = this.c(darker(m, .2), q.map((x, i) => (i === 2 ? -.3 : x * .6))), face = this.c(m, q), hi = this.c(lighter(m, .2), [q[0], q[1], Math.abs(q[2]) + .6]), cs = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => [0, 1, 2].map((i) => o[i] + u[i] * a + v[i] * b)), all = [...cs, ...cs.map((c) => c.map((x, i) => x + q[i] * th))];
    this.sh.push(all.map(([x, y, z]) => [...this.T(x, y), z]));
    const out = [['path', { d: edge(0, .05), fill: deep, stroke: deep, 'stroke-width': f(th * .5), 'stroke-linejoin': 'round' }], ['path', { d: edge(th * .35, .045), fill: mix(deep, face, .5), stroke: mix(deep, face, .5), 'stroke-width': f(th * .4), 'stroke-linejoin': 'round' }], ['path', { d: edge(th * .7, .05), fill: face }]];
    if (deco) { const id = newId(); out.push(['clipPath', { id }, [['path', { d: edge(th * .7, .05) }]]], ['g', { 'clip-path': 'url(#' + id + ')' }, [this.plane([0, 1, 2].map((i) => o[i] + q[i] * th * .7), u, v, deco((c) => this.c(c, q)))]]); }
    out.push(['path', { d: edge(th * .7, .05), fill: 'none', stroke: pipe ? this.c(pipe, q) : hi, 'stroke-width': pipe ? .22 : .16, 'stroke-linejoin': 'round', opacity: pipe ? .9 : .5 }]);
    return this.add(this.bb(all.map((p) => [p[0], p[1]]), Math.min(...all.map((p) => p[2])), Math.max(...all.map((p) => p[2]))), ...out);
  }
}
/** 順順的曲線（Catmull-Rom → 三次曲線） */
export function smooth(q, close) {
  const n = q.length, g = (i) => (close ? q[(i + n) % n] : q[Math.max(0, Math.min(n - 1, i))]); let d = 'M' + at(q[0]);
  for (let i = 0; i < (close ? n : n - 1); i++) { const a = g(i - 1), b = g(i), c = g(i + 1), e = g(i + 2); d += 'C' + at([b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6]) + ' ' + at([c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6]) + ' ' + at(c); }
  return d + (close ? 'Z' : '');
}

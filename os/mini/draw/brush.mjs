// 畫筆。每一筆都先畫在自己的一張透明片上，吃過紙紋，再整筆疊到圖層上：
// 所以同一筆裡重疊的地方不會變深，邊畫邊看到的、畫完留下的、對方手機上重畫的，三個是同一個樣子。
// 亂數都從那一筆的種子來，紙紋固定在紙上的位置，重畫幾次都一樣。
import { unpack, unpackRings } from './pack.mjs';

/** 每支筆：名字、粗細範圍、預設濃度、能不能調濃度、收到筆壓時會怎樣（寫在 Brush 裡） */
export const TOOLS = {
  pencil: { name: '鉛筆', lo: 2, hi: 40, w: 7, o: 88 },
  pen: { name: '針筆', lo: 1.5, hi: 30, w: 6, o: 100 },
  brush: { name: '毛筆', lo: 4, hi: 120, w: 26, o: 100 },
  marker: { name: '麥克筆', lo: 10, hi: 140, w: 46, o: 62 },
  wash: { name: '水彩', lo: 14, hi: 220, w: 78, o: 58 },
  crayon: { name: '蠟筆', lo: 6, hi: 120, w: 30, o: 96 },
  coal: { name: '炭筆', lo: 8, hi: 160, w: 40, o: 78 },
  mist: { name: '噴槍', lo: 20, hi: 320, w: 110, o: 70 },
  eraser: { name: '橡皮擦', lo: 6, hi: 240, w: 54, o: 100 },
  fill: { name: '填色', lo: 1, hi: 1, w: 1, o: 100 }
};
export const PENS = ['pencil', 'pen', 'brush', 'marker', 'wash', 'crayon', 'coal', 'mist'];

const make = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; };
export const rng = (seed) => { let a = (seed >>> 0) || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const smooth = (t) => t * t * (3 - 2 * t), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ramp = (v, a, b) => smooth(clamp((v - a) / (b - a), 0, 1));

// ---------- 紙紋 ----------
const T = 512, tiles = {};
export function noise(seed, cell) {   // 可以接起來的平滑雜訊
  const n = Math.max(2, Math.round(T / cell)), r = rng(seed), g = Float32Array.from({ length: n * n }, r), out = new Float32Array(T * T), k = n / T;
  for (let y = 0; y < T; y++) { const v = y * k, j = Math.floor(v), fy = smooth(v - j), a = (j % n) * n, b = ((j + 1) % n) * n; for (let x = 0; x < T; x++) { const u = x * k, i = Math.floor(u), fx = smooth(u - i), p = i % n, q = (i + 1) % n; out[y * T + x] = (g[a + p] * (1 - fx) + g[a + q] * fx) * (1 - fy) + (g[b + p] * (1 - fx) + g[b + q] * fx) * fy; } }
  return out;
}
const MIX = {
  // [種子, 格子, 比重]…，再把深淺拉開：透明度＝這裡凹下去多少（顏料沾不到）
  fine: { layers: [[11, 2, .46], [12, 4.4, .26], [13, 1, .28]], to: (v) => ramp(v, .3, .74) },
  tooth: { layers: [[21, 2.8, .5], [22, 6.4, .26], [23, 1, .24]], to: (v) => ramp(v, .42, .62) },
  dust: { layers: [[31, 2.4, .36], [32, 13, .3], [33, 1, .34]], to: (v) => ramp(v, .34, .7) },
  bloom: { layers: [[41, 190, .5], [42, 74, .3], [43, 22, .14], [44, 2.4, .06]], to: (v) => ramp(v, .3, .72) }
};
function tile(name) {
  if (tiles[name]) return tiles[name];
  const m = MIX[name], c = make(T, T), g = c.getContext('2d'), im = g.createImageData(T, T), sum = new Float32Array(T * T);
  for (const [seed, cell, k] of m.layers) { const n = noise(seed, cell); for (let i = 0; i < sum.length; i++) sum[i] += n[i] * k; }
  for (let i = 0; i < sum.length; i++) im.data[i * 4 + 3] = m.to(sum[i]) * 255;
  g.putImageData(im, 0, 0); return (tiles[name] = c);
}

// ---------- 筆尖 ----------
const tips = new Map();
/** 沾了顏色的筆尖：type 是質地，d 是直徑（取 2 的次方），n 是第幾種長相 */
function tip(type, color, d, n) {
  const size = clamp(2 ** Math.ceil(Math.log2(Math.max(4, d))), 8, 256), key = type + color + size + '.' + n, old = tips.get(key);
  if (old) { tips.delete(key); tips.set(key, old); return old; }
  const c = make(size, size), g = c.getContext('2d'), r = rng(77 + n * 131 + size), m = size / 2;
  if (type === 'lead') { const f = g.createRadialGradient(m, m, 0, m, m, m); f.addColorStop(0, color); f.addColorStop(.62, color); f.addColorStop(1, color + '00'); g.fillStyle = f; g.fillRect(0, 0, size, size); }
  else if (type === 'soft') { const f = g.createRadialGradient(m, m, 0, m, m, m); for (let i = 0; i <= 10; i++) { const t = i / 10; f.addColorStop(t, color + Math.round(255 * (1 - smooth(t)) ** 1.35).toString(16).padStart(2, '0')); } g.fillStyle = f; g.fillRect(0, 0, size, size); }
  else {   // grit：一小把顆粒，越外面越稀
    g.fillStyle = color; const dots = Math.round(90 + size * 2.4), big = type === 'chunk' ? .15 : .085;
    for (let i = 0; i < dots; i++) { const a = r() * Math.PI * 2, d1 = Math.sqrt(r()) * (.72 + r() * .28), s = m * (big * (.4 + r())); g.globalAlpha = .35 + r() * .65; g.beginPath(); g.arc(m + Math.cos(a) * d1 * (m - s), m + Math.sin(a) * d1 * (m - s), s, 0, 7); g.fill(); }
  }
  tips.set(key, c); if (tips.size > 90) tips.delete(tips.keys().next().value); return c;
}

// ---------- 走線 ----------
/** 把手指的折線變成順的曲線，每隔一樣的距離叫一次 each(x, y, 筆壓, 角度, 走了多遠) */
class Track {
  constructor(step, each) { this.step = step; this.each = each; this.n = 0; this.gone = 0; this.next = 0; }
  add(x, y, p) {
    if (!this.n++) { this.q = this.m = this.at = [x, y, p]; return; }
    const q = this.q, mid = [(q[0] + x) / 2, (q[1] + y) / 2, (q[2] + p) / 2];
    this.#curve(this.m, q, mid); this.m = mid; this.q = [x, y, p];
  }
  end() { if (!this.n) return; if (this.n > 1) this.#curve(this.m, this.q, this.q); if (!this.gone) this.each(this.q[0], this.q[1], this.q[2], 0, 0); }
  #curve(a, c, b) {
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]) + Math.hypot(b[0] - c[0], b[1] - c[1]), n = clamp(Math.ceil(len / 6), 1, 40);
    for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; this.#to(u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1], u * u * a[2] + 2 * u * t * c[2] + t * t * b[2]); }
  }
  #to(x, y, p) {
    const [ax, ay, ap] = this.at, d = Math.hypot(x - ax, y - ay); if (d < 1e-6) return;
    const ang = Math.atan2(y - ay, x - ax);
    while (this.next <= this.gone + d) { const t = (this.next - this.gone) / d; this.each(ax + (x - ax) * t, ay + (y - ay) * t, ap + (p - ap) * t, ang, this.next); this.next += this.step; }
    this.gone += d; this.at = [x, y, p];
  }
}
/** 一條路徑畫出來有多長（毛筆收尾要用） */
function lengthOf(pts) { let n = 0; const t = new Track(4, (x, y, p, a, s) => { n = s; }); for (const q of pts) t.add(q[0], q[1], q[2]); t.end(); return n; }

// ---------- 工作台：這一張畫面大小的透明片，用完放回來 ----------
/** win＝這塊畫布對到紙上的哪一塊（單位），q＝一個單位幾個像素 */
export class Bench {
  constructor(win, q = 1) { this.win = win; this.q = q; this.w = Math.round(win.w * q); this.h = Math.round(win.h * q); this.free = []; }
  sheet() { return make(this.w, this.h).getContext('2d'); }
  take() { return this.free.pop() || this.sheet(); }
  give(g) { if (g && this.free.length < 3) this.free.push(g); else if (g) g.canvas.width = g.canvas.height = 1; }
  get tmp() { return (this.t ||= this.sheet()); }
  grain(name) {   // 紙紋跟著紙走，不跟著畫面走
    this.pat ||= {}; if (this.pat[name]) return this.pat[name];
    const p = this.tmp.createPattern(tile(name), 'repeat'), { x, y } = this.win; p.setTransform(new DOMMatrix([this.q, 0, 0, this.q, -x * this.q, -y * this.q])); return (this.pat[name] = p);
  }
  px(x) { return (x - this.win.x) * this.q; } py(y) { return (y - this.win.y) * this.q; }
  /** 單位座標的範圍 → 畫布上的整數範圍；完全在外面就 null */
  clip([a, b, c, d]) { const x = Math.max(0, Math.floor(a)), y = Math.max(0, Math.floor(b)), X = Math.min(this.w, Math.ceil(c)), Y = Math.min(this.h, Math.ceil(d)); return X > x && Y > y ? [x, y, X - x, Y - y] : null; }
  dispose() { for (const g of [...this.free, this.t]) if (g) g.canvas.width = g.canvas.height = 1; this.free = []; this.t = null; this.pat = null; }
}
const NONE = () => [1e9, 1e9, -1e9, -1e9];
const join = (a, b) => { a[0] = Math.min(a[0], b[0]); a[1] = Math.min(a[1], b[1]); a[2] = Math.max(a[2], b[2]); a[3] = Math.max(a[3], b[3]); };

const NIB = -.66;   // 麥克筆的斜頭
const PLAN = {
  pencil: { step: (w) => Math.max(.9, w * .22), grain: [['fine', .86]] },
  pen: { step: () => 3 }, brush: { step: (w) => Math.max(1, w * .07), grain: [['dust', .1]] },
  marker: { step: (w) => Math.max(1.2, w * .045), blend: 'multiply', grain: [['bloom', .16]] },
  wash: { step: (w) => Math.max(1.5, w * .07), blend: 'multiply', grain: [['bloom', .5], ['fine', .1]] },
  crayon: { step: (w) => Math.max(1.5, w * .14), grain: [['tooth', .93]] },
  coal: { step: (w) => Math.max(1.5, w * .1), grain: [['dust', .86]] },
  mist: { step: (w) => Math.max(2, w * .09), blend: 'source-over' },
  eraser: { step: (w) => Math.max(1.5, w * .1), blend: 'destination-out' }
};

/** 正在畫的一筆 */
export class Brush {
  constructor(bench, s, total = 0) {
    this.b = bench; this.s = s; this.plan = PLAN[s.t] || PLAN.pen; this.total = total; this.rnd = rng(s.s * 7919 + 17); this.g = bench.take(); if (s.t === 'wash') this.in = bench.take();
    this.box = NONE(); this.fresh = NONE(); this.t = new Track(this.plan.step(s.w), (...a) => this.#dab(...a)); this.last = null; this.wob = 0; this.count = 0;
  }
  feed(pts) { for (const p of pts) { this.t.add(p[0], p[1], p[2]); this.count++; } this.#flush(); }
  end() { this.t.end(); this.#flush(); return this; }
  #hit(x, y, r) { const q = this.b.q, X = this.b.px(x), Y = this.b.py(y), R = r * q + 2, b = [X - R, Y - R, X + R, Y + R]; join(this.box, b); join(this.fresh, b); }
  /** 收尾和起筆：毛筆進紙、離紙時會變尖 */
  #taper(s, w) { const k = .3 + .7 * clamp((s + w * .1) / (w * .8), 0, 1); return this.total ? Math.min(k, clamp((this.total - s) / (w * 1.5), 0, 1) ** .7 + .02) : k; }
  #dab(x, y, p, ang, s) {
    const { t, w, c } = this.s, g = this.g, q = this.b.q, r = this.rnd, X = this.b.px(x), Y = this.b.py(y);
    if (t === 'pencil') {
      const d = w * (.62 + p * .62), im = tip('lead', c, d * q, 0); g.globalAlpha = clamp(.16 + p * .62, .1, .9) * (.82 + r() * .18);
      const e = w > 14 ? d * .16 : 0, dx = e ? (r() - .5) * e : 0, dy = e ? (r() - .5) * e : 0; g.drawImage(im, X - d * q / 2 + dx, Y - d * q / 2 + dy, d * q, d * q); this.#hit(x, y, d);
    } else if (t === 'crayon' || t === 'coal') {
      const wax = t === 'crayon', d = w * (wax ? .86 + p * .3 : .8 + p * .4), im = tip(wax ? 'chunk' : 'grit', c, d * q, Math.floor(r() * 4)), a = r() * 6.3; g.globalAlpha = wax ? .5 + p * .45 : .2 + p * .42;
      g.setTransform(Math.cos(a) * q, Math.sin(a) * q, -Math.sin(a) * q, Math.cos(a) * q, X, Y); if (!wax) g.transform(1, 0, 0, .72, 0, 0); g.drawImage(im, -d / 2, -d / 2, d, d); g.setTransform(1, 0, 0, 1, 0, 0); this.#hit(x, y, d * .6);
    } else if (t === 'mist') {
      const d = w * (.9 + p * .3), im = tip('soft', c, d * q, 0); g.globalAlpha = .035 + p * .11; g.drawImage(im, X - d * q / 2, Y - d * q / 2, d * q, d * q);
      g.fillStyle = c; { const a = r() * 6.3, e = Math.sqrt(r()) * d * .46, z = (.5 + r() * .9) * q; g.globalAlpha = .1 + r() * .25; g.beginPath(); g.arc(X + Math.cos(a) * e * q, Y + Math.sin(a) * e * q, z, 0, 7); g.fill(); } this.#hit(x, y, d * .62);
    } else if (t === 'marker') {
      const l = w * .5, m = w * .13, C = Math.cos(NIB), S = Math.sin(NIB); g.fillStyle = c; g.globalAlpha = 1; const now = [X - C * l * q, Y - S * l * q, X + C * l * q, Y + S * l * q];
      g.setTransform(C * q, S * q, -S * q, C * q, X, Y); g.beginPath(); const R = m * .7; g.moveTo(-l + R, -m); g.lineTo(l - R, -m); g.quadraticCurveTo(l, -m, l, -m + R); g.lineTo(l, m - R); g.quadraticCurveTo(l, m, l - R, m); g.lineTo(-l + R, m); g.quadraticCurveTo(-l, m, -l, m - R); g.lineTo(-l, -m + R); g.quadraticCurveTo(-l, -m, -l + R, -m); g.fill(); g.setTransform(1, 0, 0, 1, 0, 0);
      if (this.last) { const o = this.last; g.beginPath(); g.moveTo(o[0], o[1]); g.lineTo(o[2], o[3]); g.lineTo(now[2], now[3]); g.lineTo(now[0], now[1]); g.fill(); } this.last = now; this.#hit(x, y, w * .62);
    } else {
      // 針筆、毛筆、水彩、橡皮擦：一串圓，一次塗滿，邊緣是乾淨的
      let d = w; if (t === 'pen') d = w * (.86 + p * .28); else if (t === 'brush') d = w * (.12 + 1.02 * p ** 1.25) * this.#taper(s, w); else if (t === 'wash') { this.wob += (r() - .5) * .09; this.wob *= .93; d = w * (.74 + p * .4) * (1 + this.wob); } else d = w * (.8 + p * .3);
      (this.run ||= []).push([X, Y, d * q / 2]); this.#hit(x, y, d * .6);
    }
  }
  #flush() {
    const run = this.run; if (!run?.length) return; this.run = null; const { t, c } = this.s, g = this.g, was = this.last;
    const path = (g, k, less) => { g.beginPath(); for (const [x, y, r] of run) { const e = Math.max(.35, r * k - less); g.moveTo(x + e, y); g.arc(x, y, e, 0, 7); } };
    g.globalAlpha = 1; g.fillStyle = c;
    if (t === 'pen') {   // 針筆很細，用線接起來比一串圓順
      g.strokeStyle = c; g.lineCap = g.lineJoin = 'round'; let a = was; for (const b of run) { g.lineWidth = Math.max(.5, b[2] * 2); g.beginPath(); g.moveTo(a ? a[0] : b[0], a ? a[1] : b[1]); g.lineTo(b[0] + (a ? 0 : .01), b[1]); g.stroke(); a = b; } this.last = run[run.length - 1]; return;
    }
    path(g, 1, 0); g.fill();
    if (this.in) { const q = this.b.q, e = clamp(this.s.w * .045, 1.6, 7) * q; this.in.fillStyle = '#000'; this.in.globalAlpha = .5; path(this.in, 1, e); this.in.fill(); path(this.in, 1, e * 2.6); this.in.fill(); }
  }
  /** 這一筆動到的範圍（從上次問到現在），畫布的整數座標 */
  took() { const r = this.b.clip(this.fresh); this.fresh = NONE(); return r; }
  get rect() { return this.b.clip(this.box); }
  /** 把這一筆的某一塊疊到 ctx 上（ctx 是同一張工作台的大小） */
  draw(ctx, [x, y, w, h]) {
    const { b, plan, s } = this, wet = plan.grain || this.in; let from = this.g.canvas;
    if (wet) {
      const t = b.tmp; t.globalCompositeOperation = 'source-over'; t.globalAlpha = 1; t.clearRect(x, y, w, h); t.drawImage(from, x, y, w, h, x, y, w, h); t.globalCompositeOperation = 'destination-out';
      if (this.in) { t.globalAlpha = .46; t.drawImage(this.in.canvas, x, y, w, h, x, y, w, h); }
      for (const [name, k] of plan.grain || []) { t.globalAlpha = s.t === 'pencil' ? k * (.5 + .5 * ramp(s.w, 5, 24)) : k;   // 細的鉛筆線壓得比較實，不然會像一串點
        t.fillStyle = b.grain(name); t.fillRect(x, y, w, h); }
      from = t.canvas;
    }
    ctx.globalCompositeOperation = plan.blend || 'source-over'; ctx.globalAlpha = s.o / 100; ctx.drawImage(from, x, y, w, h, x, y, w, h); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }
  free() { for (const g of [this.g, this.in]) if (g) { const r = this.rect; g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; if (r) g.clearRect(...r); this.b.give(g); } this.g = this.in = null; }
}

/** 整筆一次畫上去。回傳動到的範圍；沒有畫到東西是 null */
export function paintStroke(ctx, bench, s) {
  if (s.t === 'wipe') { ctx.clearRect(0, 0, bench.w, bench.h); return [0, 0, bench.w, bench.h]; }
  if (s.t === 'fill') return paintFill(ctx, bench, s);
  const pts = s.pts || unpack(s.p); if (!pts.length || !PLAN[s.t]) return null;
  const b = new Brush(bench, s, s.t === 'brush' ? Math.max(.01, lengthOf(pts)) : 0); b.feed(pts); b.end(); const r = b.rect; if (r) b.draw(ctx, r); b.free(); return r;
}
/** 填色：裡面整塊換成新的顏色，邊緣再從線條底下伸進去一點，才不會留白邊，也不會咬到線 */
function paintFill(ctx, bench, s) {
  const rings = s.rings || unpackRings(s.p); if (!rings.length) return null;
  const path = new Path2D(), box = NONE(), q = bench.q, rim = 5 * q;
  for (const r of rings) { r.forEach(([x, y], i) => { const X = bench.px(x), Y = bench.py(y); if (i) path.lineTo(X, Y); else path.moveTo(X, Y); join(box, [X, Y, X, Y]); }); path.closePath(); }
  const rect = bench.clip([box[0] - rim, box[1] - rim, box[2] + rim, box[3] + rim]); if (!rect) return null; const [x, y, w, h] = rect, t = bench.tmp;
  t.globalCompositeOperation = 'source-over'; t.globalAlpha = 1; t.clearRect(x, y, w, h); t.fillStyle = t.strokeStyle = s.c; t.lineJoin = 'round'; t.lineWidth = rim * 2; t.fill(path, 'evenodd'); t.stroke(path);
  ctx.save(); ctx.globalCompositeOperation = 'destination-out'; ctx.fill(path, 'evenodd'); ctx.globalCompositeOperation = 'destination-over'; ctx.globalAlpha = s.o / 100; ctx.drawImage(t.canvas, x, y, w, h, x, y, w, h); ctx.restore(); return rect;
}
/** 這一筆會落在哪裡（單位座標），用來判斷兩筆有沒有碰到 */
export function boxOf(s) {
  if (s.t === 'wipe') return [-1e9, -1e9, 1e9, 1e9]; const b = NONE(), all = s.t === 'fill' ? (s.rings || unpackRings(s.p)).flat() : s.pts || unpack(s.p), m = s.t === 'fill' ? 6 : s.w * .75 + 3;
  for (const [x, y] of all) { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; } return [b[0] - m, b[1] - m, b[2] + m, b[3] + m];
}
export const meet = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

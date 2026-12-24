// 盆栽：龜背芋、虎尾蘭、橡皮樹。葉子一片一片畫好葉脈再彎出弧度，口渴時葉柄會軟下來，新葉從中間捲著長出來。
import { M, add, sub, mul, dot, cross, unit, lerp, dice, rgb, paint, clamp, soft } from './math.mjs';
import { surface, lathe } from './shape.mjs';

const MOST = 11; export const PARTS = Array.from({ length: MOST * 2 }, (_, i) => 'stem' + (i >> 1) + (i & 1 ? 'b' : 'a'));
export const MASKS = (() => { const w = new Uint32Array(PARTS.length * 2); for (let i = 0; i < PARTS.length; i++) for (const j of [i, i ^ 1]) w[i * 2 + (j >> 5)] |= 1 << (j & 31); return w; })();
/** g 0–1 長大多少；新葉一片一片多，最後一片還沒展開 */
export function build(g, id = 'monstera', seed = 5) {
  const r = dice(seed), many = id === 'snake' ? 11 : id === 'rubber' ? 11 : 9, grown = lerp(id === 'snake' ? 4 : 3, many, g), leaves = [];
  for (let i = 0; i < many; i++) { const age = clamp(grown - i, 0, 1); if (age <= .02) break; const a = i * 2.39996 + r() * .5, k = i / many; leaves.push({ i, age, turn: a, r1: r(), r2: r(), r3: r(), k }); }
  return { blend: 1.2, id, solve, g, leaves, size: lerp(.72, 1, g), head: { k: 1 }, dense: {} };
}
export function solve(k, p) {
  const N = PARTS.length, out = { A: new Float32Array(N * 4), B: new Float32Array(N * 4), S: new Float32Array(N * 4) }, J = (out.J = { leaves: [], f: [1, 0, 0], u: [0, 1, 0], s: [0, 0, 1], head: [0, 90, 0], mid: [0, 70, 0] }), soil = 41, d = p.droop || 0, w = p.wind || 0, T = p.t || 0;
  const put = (i, a, b, ra, rb) => { out.A.set([...a, ra], i * 4); out.B.set([...b, rb], i * 4); const ax = unit(sub(b, a)), s = Math.abs(ax[2]) > .9 ? [1, 0, 0] : [0, 0, 1]; out.S.set([...unit(sub(s, mul(ax, dot(s, ax)))), 1], i * 4); };
  for (let i = 0; i < N; i++) put(i, [0, 30, 0], [0, 31, 0], 0, 0);
  const K = k.size; for (const l of k.leaves) {
    const y = l.turn + (p.turn || 0), out1 = [Math.cos(y), 0, Math.sin(y)], sway = Math.sin(T * .9 + l.i * 1.7) * .014 * (1 + w * 4) + w * Math.sin(T * 2.3 + l.i) * .03, e = soft(l.age), ang = (lean) => unit(add(mul(out1, Math.sin(lean)), [0, 1, 0], Math.cos(lean)));
    if (k.id === 'monstera') {
      const lean = lerp(.92, .3, l.k) + (l.r1 - .5) * .22 + d * .5 + sway, long = (lerp(46, 66, l.r2) + l.k * 26) * K * lerp(.62, 1, e), a = [out1[0] * 3, soil - 2, out1[2] * 3], m = add(a, ang(lean * .5), long * .52), b = add(m, ang(lean * 1.15 + d * .5), long * .5), tip = lean * 1.1 + 1.06 + d * .9 + sway * 2; put(l.i * 2, a, m, 1.75 * K, 1.35 * K); put(l.i * 2 + 1, m, b, 1.35 * K, 1.05 * K); J.leaves.push({ at: b, dir: ang(tip), out: out1, size: lerp(.34, .9 + l.r3 * .24, e) * K, roll: (l.r1 - .5) * .5, age: l.age });
    } else if (k.id === 'rubber') {
      const h = (l.i + .6) * 11.2 * K, trunk = (q) => [Math.sin(q * .03) * 5, soil - 2 + q, Math.cos(q * .021) * 3 - 3], top = l.i === k.leaves.length - 1, a = trunk(h - 12), b = trunk(h), lean = lerp(1.25, .62, l.k) + (l.r1 - .5) * .24 + d * .5 + sway; put(l.i * 2, a, b, 2.9 * K * lerp(1, .55, l.k), 2.7 * K * lerp(1, .5, l.k)); const s = add(b, ang(lean * .8), 8 * K); put(l.i * 2 + 1, b, s, 1 * K, .8 * K); J.leaves.push({ at: s, dir: ang(top ? .2 : lean + d * .5), out: out1, size: lerp(.34, .86 + l.r3 * .26, e) * K, roll: (l.r1 - .5) * .4, age: l.age });
    } else { const lean = .05 + l.r1 * .2 + d * .3 + sway * .6, from = 3 + l.k * 7, a = [out1[0] * from, soil - 3, out1[2] * from]; J.leaves.push({ at: a, dir: ang(lean), out: [Math.cos(y + 1.2 * l.r2), 0, Math.sin(y + 1.2 * l.r2)], size: lerp(.4, .68 + l.r3 * .4, e) * K, roll: 0, age: l.age }); }
  }
  return out;
}
export function poses() { const stand = { droop: 0, wind: 0, t: 0 }; return { stand, sit: stand, lie: stand, sleep: stand, eat: stand, bat: stand, wash: stand }; }
export const COATS = { monstera: { name: '龜背芋', stem: '#6E8C4C', young: '#A9C46A' }, snake: { name: '虎尾蘭', stem: '#7C8F5A', young: '#B9C98A' }, rubber: { name: '橡皮樹', stem: '#7A6450', young: '#B4574B' } };
export const coat = (id) => (q) => ({ c: id === 'rubber' && q.part.endsWith('b') ? rgb('#8A9A58') : rgb(COATS[id].stem), bare: .12 });
export const FACES = []; export const drawFace = () => [];

// ---------- 葉子 ----------
const arts = new Map();
const art = (key, w, h, draw) => { let cv = arts.get(key); if (!cv) { cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.ver = 1; draw(cv.getContext('2d'), w, h); arts.set(key, cv); } return cv; };
/** 葉子的圖：左右是寬、下面是葉柄、上面是葉尖 */
function leafArt(id) {
  if (id === 'monstera') return art(id, 512, 512, (g, W, H) => {
    const x = (v) => W / 2 + v * W * .5, y = (v) => H - v * H, deep = '#2F5B36', lite = '#5E8F4C';
    const half = (s) => { g.moveTo(x(0), y(.12)); g.bezierCurveTo(x(.1 * s), y(.02), x(.3 * s), y(-.02), x(.55 * s), y(.03)); g.bezierCurveTo(x(.9 * s), y(.1), x(1.0 * s), y(.34), x(.95 * s), y(.52)); g.bezierCurveTo(x(.88 * s), y(.78), x(.4 * s), y(.92), x(0), y(1)); };
    g.save(); g.beginPath(); half(1); g.lineTo(x(0), y(.12)); half(-1); g.closePath(); g.fillStyle = deep; g.fill(); g.globalCompositeOperation = 'source-atop'; const f = g.createLinearGradient(0, H, 0, 0); f.addColorStop(0, lite); f.addColorStop(.5, '#40703F'); f.addColorStop(1, '#4C7E45'); g.fillStyle = f; g.fillRect(0, 0, W, H);
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const a = .16 + i * .165, b = a + .02 + i * .034; g.strokeStyle = 'rgba(28,58,34,.42)'; g.lineWidth = W * .05; g.beginPath(); g.moveTo(x(.03 * s), y(a - .03)); g.quadraticCurveTo(x(.45 * s), y(b - .05), x(1 * s), y(b - .12 + i * .012)); g.stroke(); g.strokeStyle = 'rgba(196,220,150,.8)'; g.lineWidth = W * .0085; g.beginPath(); g.moveTo(x(.01 * s), y(a)); g.quadraticCurveTo(x(.45 * s), y(b), x(.96 * s), y(b - .07 + i * .012)); g.stroke(); g.lineWidth = W * .002; g.strokeStyle = 'rgba(190,214,150,.45)'; for (let j = 1; j < 6; j++) { g.beginPath(); g.moveTo(x(j * .15 * s), y(a + .005)); g.lineTo(x((j * .15 + .07) * s), y(a + .055)); g.stroke(); } }
    g.strokeStyle = 'rgba(206,226,160,.95)'; g.lineWidth = W * .016; g.beginPath(); g.moveTo(x(0), y(.08)); g.lineTo(x(0), y(.98)); g.stroke();
    // 裂口和靠近葉脈的洞
    g.globalCompositeOperation = 'destination-out'; for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const a = .24 + i * .165, b = a + .03 + i * .034; g.beginPath(); g.moveTo(x((.36 + i * .02) * s), y(b - .008)); g.quadraticCurveTo(x(.7 * s), y(b - .008 - .04), x(1.08 * s), y(b - .12 + i * .015)); g.lineTo(x(1.08 * s), y(b - .058 + i * .015)); g.quadraticCurveTo(x(.7 * s), y(b), x((.36 + i * .02) * s), y(b + .008)); g.fill(); if (i < 3) { g.beginPath(); g.ellipse(x(.17 * s), y(a + .018 + i * .006), W * .034, H * .013, -s * .22, 0, 7); g.fill(); } } g.restore();
  });
  if (id === 'rubber') return art(id, 256, 512, (g, W, H) => {
    const x = (v) => W / 2 + v * W * .5, y = (v) => H - v * H; g.beginPath(); for (const s of [1, -1]) { g.moveTo(x(0), y(0)); g.bezierCurveTo(x(.7 * s), y(.1), x(1.12 * s), y(.42), x(.86 * s), y(.7)); g.bezierCurveTo(x(.66 * s), y(.9), x(.2 * s), y(.93), x(0), y(1)); } g.fillStyle = '#23402F'; g.fill('nonzero'); g.globalCompositeOperation = 'source-atop'; const f = g.createLinearGradient(0, 0, W, 0); f.addColorStop(0, '#21402E'); f.addColorStop(.48, '#3B6243'); f.addColorStop(.52, '#2C5139'); f.addColorStop(1, '#1E3A2B'); g.fillStyle = f; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(150,180,130,.2)'; g.lineWidth = W * .006; for (const s of [-1, 1]) for (let i = 0; i < 26; i++) { g.beginPath(); g.moveTo(x(0), y(.04 + i * .035)); g.lineTo(x(1.1 * s), y(.12 + i * .036)); g.stroke(); } g.strokeStyle = '#B86A55'; g.lineWidth = W * .026; g.beginPath(); g.moveTo(x(0), y(0)); g.lineTo(x(0), y(.97)); g.stroke();
  });
  return art(id, 160, 640, (g, W, H) => {
    const x = (v) => W / 2 + v * W * .5, y = (v) => H - v * H, r = dice(9); g.beginPath(); for (const s of [1, -1]) { g.moveTo(x(0), y(0)); g.lineTo(x(.62 * s), y(0)); g.bezierCurveTo(x(.96 * s), y(.3), x(1 * s), y(.66), x(.62 * s), y(.88)); g.quadraticCurveTo(x(.3 * s), y(.97), x(0), y(1)); g.closePath(); } g.fillStyle = '#5F7A58'; g.fill(); g.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 64; i++) { const v = i / 64 + r() * .01; g.strokeStyle = i % 2 ? 'rgba(36,58,44,.72)' : 'rgba(150,172,138,.5)'; g.lineWidth = H * (.004 + r() * .009); g.beginPath(); g.moveTo(x(-1), y(v)); for (let j = 1; j <= 8; j++) g.lineTo(x(-1 + j * .25), y(v + (r() - .5) * .022)); g.stroke(); }
    for (const s of [-1, 1]) { g.strokeStyle = '#D9CD84'; g.lineWidth = W * .15; g.beginPath(); g.moveTo(x(.64 * s), y(0)); g.bezierCurveTo(x(.99 * s), y(.3), x(1.03 * s), y(.66), x(.64 * s), y(.885)); g.quadraticCurveTo(x(.31 * s), y(.975), x(0), y(1.005)); g.stroke(); }
  });
}
const meshes = new Map();
/** 葉子的形狀：沿著中肋往下彎，兩側微微翹起。寬高的單位跟骨架一樣 */
function leafMesh(id, furl) {
  const key = id + furl; if (meshes.has(key)) return meshes.get(key); const [W, L, sag, cup] = id === 'monstera' ? [27, 56, 1.15, .22] : id === 'rubber' ? [13, 44, .7, .34] : [8.4, 118, .16, .42], roll = furl ? 2.5 : 0;
  const m = surface(12, 16, (u, v) => { const x = u * 2 - 1, a = v * sag, y = v < 1e-4 ? 0 : L * Math.sin(a) / sag, z = -L * (1 - Math.cos(a)) / sag, tw = id === 'snake' ? Math.sin(v * 3.4) * .35 : 0, q = Math.abs(x), wave = id === 'monstera' ? Math.sin(v * 9 + x * 2) * .5 * q : id === 'snake' ? Math.sin(v * 11) * .5 * x : 0; let px = x * W, pz = z + cup * W * q * q + wave; if (roll) { const t = x * roll, R = W / roll * .75; px = Math.sin(t) * R; pz = z + (1 - Math.cos(t)) * R; } return { p: [px * Math.cos(tw) - 0, y, pz + px * Math.sin(tw)], c: '#FFFFFF', g: id === 'rubber' ? .55 : id === 'monstera' ? .28 : .16, uv: [u, v * .985 + .004] }; }); meshes.set(key, m); return m;
}
let pots = null;
const potMesh = () => (pots ||= [lathe([[0, 2, '#A8583C'], [22, 2, '#A8583C'], [24, 4, '#B7664A'], [28, 34, '#C27355'], [28.5, 35, '#C97C5D'], [31.5, 35.5, '#CD8263'], [32, 44, '#C97B5B'], [30, 45, '#D58E6F'], [28.6, 44, '#A95E42'], [28, 40, '#7D4632']], { turns: 48 }), lathe([[0, 41.4, '#4B382B'], [12, 41.6, '#443226'], [24, 40.8, '#4F3C2E'], [28.6, 40, '#3A2A20']], { turns: 40 }), lathe([[0, 1, '#B96A4D'], [30, 1, '#B96A4D'], [34, 3.4, '#C57A5B'], [35, 5, '#CF8767'], [33.4, 5, '#B86C4F'], [29, 2.6, '#9E573E'], [0, 2.4, '#9E573E']], { turns: 48 })]);
const POTS = { terra: [1, 1, 1], celadon: [.84, 1.62, 1.92], ash: [.86, 1.36, 1.72], ink: [.3, .5, .84] };
/** 空的盆子：換盆的時候挑 */
export const pot = (id) => potMesh().map((mesh, i) => ({ mesh, dye: i === 1 ? undefined : POTS[id] || POTS.terra }));
export function extras(id, k, body, seed, p = {}) {
  const c = COATS[id], tex = leafArt(id), dull = p.dust || 0, list = potMesh().map((mesh, i) => ({ mesh, dye: i === 1 ? (p.wet ? [.72, .7, .72] : undefined) : POTS[p.pot] || POTS.terra })); 
  for (const l of body.J.leaves) { const y = l.dir, side0 = unit(cross(y, l.out)), side = Math.hypot(...cross(y, l.out)) < .05 ? [0, 0, 1] : side0, up = cross(side, y), x = unit(add(mul(side, Math.cos(l.roll)), up, Math.sin(l.roll))), n = cross(x, y), furl = l.age < .55, s = l.size * (furl ? .8 : 1), young = clamp((1 - l.age) * 1.2), dye = paint([1, 1, 1], c.young, young * .8); list.push({ mesh: leafMesh(id, furl), tex, at: M.of(mul(x, s), mul(y, s), mul(n, s), l.at), dye: paint(mul(dye, 1 + young * .7), [.86, .84, .78], dull * .5), gleam: 1 - dull }); }
  return list;
}

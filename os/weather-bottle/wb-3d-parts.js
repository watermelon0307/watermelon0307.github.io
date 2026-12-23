/* WEATHER BOTTLE｜天氣瓶 — 瓶子裡的小世界與瓶外的配件，全部用程式搭出來（os/weather-bottle/wb-3d-parts.js，ES module）
   沒有下載任何模型：地形、樹、草、花、小屋、兔子、小熊、微縮城市、雲，還有軟木塞、麻繩吊牌、水晶瓶塞、小熊蓋、風鈴的短冊、沙漏的架子。
   每個零件是一個幾何體，頂點上帶顏色（aCol）與三個數字（aFx：夜裡發光、隨風擺動、會不會積雪），最後併成少數幾個網格，一次畫完。 */
let T, M4, Q, E, P3, S3;
export function initialize(three) {
  if (T === three) return;
  T = three;
  M4 = new T.Matrix4(); Q = new T.Quaternion(); E = new T.Euler();
  P3 = new T.Vector3(); S3 = new T.Vector3();
}
export function rgb(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
export function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function h2(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
export function vnoise(x, y) { const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); return (h2(xi, yi) * (1 - fx) + h2(xi + 1, yi) * fx) * (1 - fy) + (h2(xi, yi + 1) * (1 - fx) + h2(xi + 1, yi + 1) * fx) * fy; }
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** 一個零件：幾何體 → 擺好位置 → 塗上顏色。o：{ p 位置, r 旋轉（弧度）, s 縮放, emi 發光, sway 擺動（越高擺越多）, snow 積雪, flat 平面著色, grad:[底色, 頂色] } */
export function part(geo, color, o = {}) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  if (g.attributes.uv) g.deleteAttribute('uv');
  const s = o.s == null ? 1 : o.s;
  if (Array.isArray(s)) S3.set(s[0], s[1], s[2]); else S3.set(s, s, s);
  const r = o.r || [0, 0, 0], p = o.p || [0, 0, 0];
  M4.compose(P3.set(p[0], p[1], p[2]), Q.setFromEuler(E.set(r[0], r[1], r[2])), S3);
  g.applyMatrix4(M4);
  if (o.flat) g.computeVertexNormals();
  const pos = g.attributes.position, n = pos.count, col = new Float32Array(n * 3), fx = new Float32Array(n * 3);
  const c0 = typeof color === 'string' ? rgb(color) : color, c1 = o.grad ? rgb(o.grad) : null;
  let y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < n; i++) { const y = pos.getY(i); if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const base = o.swayBase == null ? y0 : o.swayBase, hgt = Math.max(1e-4, y1 - base);
  for (let i = 0; i < n; i++) {
    const y = pos.getY(i), t = (y - y0) / Math.max(1e-4, y1 - y0);
    const c = typeof color === 'function' ? color(pos.getX(i), y, pos.getZ(i), t) : c1 ? mixc(c0, c1, t) : c0;
    col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
    fx[i * 3] = o.emi || 0; fx[i * 3 + 1] = o.sway ? o.sway * Math.pow(Math.max(0, (y - base) / hgt), 1.4) * hgt : 0; fx[i * 3 + 2] = o.snow == null ? 1 : o.snow;
  }
  g.setAttribute('aCol', new T.BufferAttribute(col, 3)); g.setAttribute('aFx', new T.BufferAttribute(fx, 3));
  return g;
}
export function merge(list) { const g = T.mergeGeometries(list.filter(Boolean), false); list.forEach((x) => x && x.dispose()); return g; }
const ball = (r, d = 1) => new T.IcosahedronGeometry(r, d);
const box = (w, h, d) => new T.BoxGeometry(w, h, d);
const cyl = (r0, r1, h, seg = 12) => new T.CylinderGeometry(r0, r1, h, seg, 1);
const cone = (r, h, seg = 10) => new T.ConeGeometry(r, h, seg, 1);

/* ───────── 地形：一座小島，四周緩緩沒入水裡 ───────── */
export function terrainHeight(shape, biome) {
  const R = shape.ground.r, gy = shape.ground.y, wy = shape.waterY, dome = (biome === 'city' ? 0.05 : 0.13) * R / 0.72;
  return (x, z) => {
    const r = Math.hypot(x, z) / R;
    const hills = biome === 'city' ? 0 : (vnoise(x * 3.1 + 7, z * 3.1 + 3) - 0.5) * 0.07 * R + (vnoise(x * 7 + 1, z * 7 + 9) - 0.5) * 0.02 * R;
    const plateau = 1 - sstep(0.74, 1.14, r);
    let y = wy + (gy - wy) * plateau + (dome * Math.max(0, 1 - r * r) + hills) * plateau;
    if (r > 1.0) y -= (r - 1.0) * 0.22 * R;
    return Math.max(y, shape.bottom + shape.wall + 0.01);
  };
}
export function buildTerrain(shape, biome) {
  const R = shape.ground.r, hAt = terrainHeight(shape, biome), wy = shape.waterY;
  const rMax = Math.max(shape.rIn(wy), shape.rIn(wy - 0.1)) / R + 0.02, rings = 22, segs = 56;
  const pos = [], col = [], fx = [], idx = [];
  const G = { meadow: ['#7CC46A', '#A3DB80', '#5FAE5C'], garden: ['#86CC72', '#B4E38C', '#66B560'], forest: ['#5FA85C', '#86C46E', '#3F8A50'], city: ['#8CC878', '#A9D98A', '#6FB466'] }[biome] || ['#7CC46A', '#A3DB80', '#5FAE5C'];
  const g0 = rgb(G[0]), g1 = rgb(G[1]), g2 = rgb(G[2]), sand = rgb('#E8D9AE'), mud = rgb('#5E7F78'), pave = rgb('#C5CBD2'), pave2 = rgb('#AEB6BF');
  for (let i = 0; i <= rings; i++) {
    const rr = Math.pow(i / rings, 0.85) * rMax;
    for (let j = 0; j <= segs; j++) {
      const a = j / segs * Math.PI * 2, x = Math.cos(a) * rr * R, z = Math.sin(a) * rr * R, y = hAt(x, z);
      pos.push(x, y, z);
      const n = vnoise(x * 5 + 20, z * 5 + 4), n2 = vnoise(x * 13, z * 13);
      let c = mixc(mixc(g2, g0, sstep(0.15, 0.6, n)), g1, sstep(0.55, 0.95, n) * 0.8);
      c = mixc(c, g2, n2 * 0.18);
      if (biome === 'city' && rr < 0.66) { const road = Math.abs(((x / R * 2.6 + 0.5) % 1 + 1) % 1 - 0.5) < 0.08 || Math.abs(((z / R * 2.6) % 1 + 1) % 1 - 0.5) < 0.08; c = mixc(road ? pave2 : pave, c, sstep(0.52, 0.66, rr)); }
      const beach = sstep(wy + 0.07, wy + 0.012, y); c = mixc(c, sand, beach);
      c = mixc(c, mud, sstep(wy - 0.005, wy - 0.08, y));
      col.push(c[0], c[1], c[2]); fx.push(0, 0, y > wy + 0.01 ? 1 : 0);
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) { const a = i * (segs + 1) + j, b = a + segs + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('aCol', new T.Float32BufferAttribute(col, 3)); g.setAttribute('aFx', new T.Float32BufferAttribute(fx, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return { geo: g, hAt };
}

/* ───────── 植物 ───────── */
function roundTree(x, y, z, s, greens, seed) {
  const R = rng(seed), out = [], th = 0.17 * s;
  out.push(part(cyl(0.022 * s, 0.032 * s, th, 7), '#8A6447', { p: [x, y + th / 2, z], grad: '#A07A5A', sway: 0.25, swayBase: y, snow: 0 }));
  const blobs = [[0, 0.11, 0, 0.15], [0.09, 0.06, 0.03, 0.115], [-0.09, 0.07, -0.02, 0.11], [0.02, 0.19, -0.03, 0.105], [-0.03, 0.06, 0.08, 0.1]];
  blobs.forEach((b, i) => out.push(part(ball(b[3] * s * (0.92 + R() * 0.16), 2), greens[i % greens.length], { p: [x + b[0] * s, y + th + b[1] * s, z + b[2] * s], s: [1, 0.9, 1], grad: greens[(i + 1) % greens.length], sway: 0.8, swayBase: y })));
  return out;
}
function pine(x, y, z, s, seed) {
  const R = rng(seed), out = [], th = 0.1 * s, tilt = (R() - 0.5) * 0.08;
  out.push(part(cyl(0.018 * s, 0.026 * s, th, 6), '#7A5A44', { p: [x, y + th / 2, z], sway: 0.2, swayBase: y, snow: 0 }));
  const tiers = [[0.14, 0.2, 0.06], [0.112, 0.18, 0.17], [0.082, 0.16, 0.27], [0.05, 0.13, 0.36]], cols = ['#3F8F5E', '#4BA06A', '#5BB077', '#6CBF84'];
  tiers.forEach((t, i) => out.push(part(cone(t[0] * s, t[1] * s, 9), cols[i], { p: [x + tilt * i * s * 0.2, y + th + t[2] * s, z], grad: cols[Math.min(3, i + 1)], sway: 0.7, swayBase: y })));
  return out;
}
function bush(x, y, z, s, c1, c2) { return [part(ball(0.075 * s, 1), c1, { p: [x, y + 0.04 * s, z], s: [1.2, 0.8, 1], grad: c2, sway: 0.3, swayBase: y }), part(ball(0.055 * s, 1), c2, { p: [x + 0.07 * s, y + 0.035 * s, z + 0.02 * s], s: [1.1, 0.8, 1], sway: 0.3, swayBase: y })]; }
function rock(x, y, z, s, seed) { const R = rng(seed); return part(new T.DodecahedronGeometry(0.05 * s, 0), '#AEB4BB', { p: [x, y + 0.015 * s, z], r: [R() * 3, R() * 3, R() * 3], s: [1.2, 0.7, 1], flat: true, grad: '#C9CED4', snow: 1 }); }
function flower(x, y, z, s, c, seed) {
  const R = rng(seed), h = (0.04 + R() * 0.035) * s;
  return [part(cyl(0.004 * s, 0.004 * s, h, 4), '#5FA85C', { p: [x, y + h / 2, z], sway: 1.2, swayBase: y, snow: 0 }), part(ball(0.017 * s, 0), c, { p: [x, y + h + 0.008 * s, z], s: [1, 0.7, 1], sway: 1.2, swayBase: y, snow: 0.4 }), part(ball(0.007 * s, 0), '#FFE48A', { p: [x, y + h + 0.018 * s, z], sway: 1.2, swayBase: y, snow: 0 })];
}
function mushroom(x, y, z, s) { return [part(cyl(0.012 * s, 0.016 * s, 0.04 * s, 6), '#F4EBDD', { p: [x, y + 0.02 * s, z], snow: 0 }), part(new T.SphereGeometry(0.036 * s, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), '#E3655B', { p: [x, y + 0.036 * s, z], s: [1, 0.8, 1], grad: '#F08A7A' }), part(ball(0.006 * s, 0), '#FFFFFF', { p: [x + 0.014 * s, y + 0.058 * s, z + 0.012 * s], snow: 0 })]; }

/* ───────── 小屋 ───────── */
function house(x, y, z, s, yaw) {
  const o = [], W = 0.25 * s, H = 0.16 * s, D = 0.2 * s, cy = Math.cos(yaw), sy = Math.sin(yaw);
  const at = (lx, ly, lz) => [x + lx * cy + lz * sy, y + ly, z - lx * sy + lz * cy], R = [0, yaw, 0];
  o.push(part(box(W, H, D), '#F6EBDD', { p: at(0, H / 2, 0), r: R, grad: '#FFF8EE', snow: 0 }));
  o.push(part(box(W * 1.02, 0.02 * s, D * 1.02), '#D9C8B4', { p: at(0, 0.008 * s, 0), r: R, snow: 0 }));
  // 屋頂：三角柱
  const roof = new T.CylinderGeometry(0.001, D * 0.78, 0.13 * s, 4, 1); roof.rotateY(Math.PI / 4); roof.scale(W * 1.16 / (D * 0.78 * 1.414), 1, 1.08);
  o.push(part(roof, '#D9695A', { p: at(0, H + 0.062 * s, 0), r: R, grad: '#EA8A76', flat: true }));
  o.push(part(box(0.045 * s, 0.09 * s, 0.045 * s), '#C9B8A8', { p: at(0.06 * s, H + 0.09 * s, -0.03 * s), r: R }));
  o.push(part(box(0.052 * s, 0.085 * s, 0.012 * s), '#8B5E3C', { p: at(-0.045 * s, 0.045 * s, D / 2 + 0.002 * s), r: R, snow: 0 }));
  o.push(part(ball(0.006 * s, 0), '#F2D27A', { p: at(-0.03 * s, 0.045 * s, D / 2 + 0.012 * s), snow: 0, emi: 0.3 }));
  o.push(part(box(0.058 * s, 0.052 * s, 0.012 * s), '#FFE7A6', { p: at(0.055 * s, 0.085 * s, D / 2 + 0.002 * s), r: R, emi: 1, snow: 0 }));
  o.push(part(box(0.012 * s, 0.05 * s, 0.05 * s), '#FFE7A6', { p: at(W / 2 + 0.002 * s, 0.085 * s, 0), r: R, emi: 1, snow: 0 }));
  o.push(part(box(0.066 * s, 0.008 * s, 0.016 * s), '#FFFFFF', { p: at(0.055 * s, 0.056 * s, D / 2 + 0.004 * s), r: R, snow: 0 }));
  return o;
}

/* ───────── 兔子、小熊 ───────── */
export function buildRabbit(s) {
  const o = [], W = '#FBF8F3', Wd = '#EDE6DC';
  o.push(part(ball(0.06 * s, 2), W, { p: [0, 0.055 * s, 0], s: [1, 0.92, 1.18], grad: '#FFFFFF', snow: 0 }));
  o.push(part(ball(0.042 * s, 2), W, { p: [0, 0.115 * s, 0.045 * s], grad: '#FFFFFF', snow: 0 }));
  [-1, 1].forEach((k) => {
    o.push(part(new T.CapsuleGeometry(0.011 * s, 0.05 * s, 3, 8), W, { p: [k * 0.02 * s, 0.185 * s, 0.035 * s], r: [-0.18, 0, k * -0.16], snow: 0 }));
    o.push(part(new T.CapsuleGeometry(0.006 * s, 0.036 * s, 2, 6), '#F7C9CF', { p: [k * 0.02 * s, 0.185 * s, 0.043 * s], r: [-0.18, 0, k * -0.16], snow: 0 }));
    o.push(part(ball(0.0058 * s, 0), '#3A3440', { p: [k * 0.018 * s, 0.124 * s, 0.083 * s], snow: 0 }));
    o.push(part(ball(0.02 * s, 1), Wd, { p: [k * 0.034 * s, 0.018 * s, 0.045 * s], s: [1, 0.7, 1.4], snow: 0 }));
    o.push(part(ball(0.008 * s, 0), '#F7B9C3', { p: [k * 0.028 * s, 0.108 * s, 0.076 * s], s: [1, 0.7, 0.6], snow: 0 }));
  });
  o.push(part(ball(0.0055 * s, 0), '#E99AA8', { p: [0, 0.112 * s, 0.087 * s], snow: 0 }));
  o.push(part(ball(0.022 * s, 1), '#FFFFFF', { p: [0, 0.06 * s, -0.07 * s], snow: 0 }));
  return merge(o);
}
export function buildBear(s) {
  const o = [], B = '#C0946C', Bd = '#A87C58', C = '#F0DCC0';
  o.push(part(ball(0.075 * s, 2), B, { p: [0, 0.07 * s, 0], s: [1, 1.05, 0.95], grad: '#CFA680', snow: 0 }));
  o.push(part(ball(0.045 * s, 2), C, { p: [0, 0.06 * s, 0.045 * s], s: [1, 1.1, 0.6], snow: 0 }));
  o.push(part(ball(0.058 * s, 2), B, { p: [0, 0.175 * s, 0.012 * s], grad: '#CFA680', snow: 0 }));
  o.push(part(ball(0.027 * s, 1), C, { p: [0, 0.16 * s, 0.058 * s], s: [1.1, 0.85, 0.8], snow: 0 }));
  o.push(part(ball(0.0085 * s, 0), '#3A2E2A', { p: [0, 0.168 * s, 0.079 * s], s: [1.2, 0.8, 0.7], snow: 0 }));
  [-1, 1].forEach((k) => {
    o.push(part(ball(0.022 * s, 1), B, { p: [k * 0.045 * s, 0.226 * s, 0.006 * s], snow: 0 }));
    o.push(part(ball(0.012 * s, 0), C, { p: [k * 0.045 * s, 0.226 * s, 0.02 * s], s: [1, 1, 0.5], snow: 0 }));
    o.push(part(ball(0.0062 * s, 0), '#3A2E2A', { p: [k * 0.024 * s, 0.186 * s, 0.062 * s], snow: 0 }));
    o.push(part(ball(0.009 * s, 0), '#EFB0A8', { p: [k * 0.038 * s, 0.162 * s, 0.054 * s], s: [1, 0.7, 0.5], snow: 0 }));
    o.push(part(ball(0.026 * s, 1), Bd, { p: [k * 0.07 * s, 0.085 * s, 0.03 * s], s: [0.85, 1.25, 0.9], r: [0, 0, k * 0.5], snow: 0 }));
    o.push(part(ball(0.03 * s, 1), Bd, { p: [k * 0.045 * s, 0.022 * s, 0.06 * s], s: [1, 0.75, 1.25], snow: 0 }));
    o.push(part(ball(0.015 * s, 0), C, { p: [k * 0.045 * s, 0.022 * s, 0.094 * s], s: [1, 0.9, 0.4], snow: 0 }));
  });
  return merge(o);
}

/* ───────── 微縮城市 ───────── */
function building(x, y, z, w, h, d, c, c2, seed, yaw) {
  const R = rng(seed), o = [], cy = Math.cos(yaw), sy = Math.sin(yaw), at = (lx, ly, lz) => [x + lx * cy + lz * sy, y + ly, z - lx * sy + lz * cy], RR = [0, yaw, 0];
  o.push(part(box(w, h, d), c, { p: at(0, h / 2, 0), r: RR, grad: c2, snow: 0 }));
  o.push(part(box(w * 1.04, 0.012, d * 1.04), c2, { p: at(0, h + 0.006, 0), r: RR }));
  const cols = Math.max(2, Math.round(w / 0.045)), rows = Math.max(2, Math.round(h / 0.055));
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const lit = R() < 0.62, wx = (i + 0.5) / cols * w - w / 2, wy = (j + 0.6) / rows * h * 0.92;
    o.push(part(box(w / cols * 0.5, h / rows * 0.44, 0.006), lit ? '#FFE7A6' : '#93A7BD', { p: at(wx, wy, d / 2 + 0.001), r: RR, emi: lit ? 1 : 0, snow: 0 }));
    if (i < 2) o.push(part(box(0.006, h / rows * 0.44, d / 2 * 0.5), R() < 0.5 ? '#FFE7A6' : '#93A7BD', { p: at(w / 2 + 0.001, wy, (i - 0.5) * d * 0.45), r: RR, emi: R() < 0.5 ? 1 : 0, snow: 0 }));
  }
  return o;
}
function lamp(x, y, z, s) { return [part(cyl(0.005 * s, 0.006 * s, 0.13 * s, 5), '#55606E', { p: [x, y + 0.065 * s, z], snow: 0 }), part(ball(0.016 * s, 1), '#FFF1C4', { p: [x, y + 0.14 * s, z], emi: 1.4, snow: 0 })]; }

/* ───────── 把選好的地景與住客擺上去 ─────────
   回傳 { statics（一個合併的幾何體）, grass, animals:[{ geo, pos, yaw, kind }], keepOut:[{ x, z, r }] }。座標以小島半徑為 1。 */
export function buildWorld(shape, biome, residents, tier) {
  const R = shape.ground.r, s = R / 0.72, hAt = terrainHeight(shape, biome), wy = shape.waterY, L = [], keep = [], animals = [];
  const U = (ux, uz) => { const x = ux * R, z = uz * R; return [x, hAt(x, z), z]; };
  const has = (k) => residents.indexOf(k) >= 0;
  const add = (arr) => { if (Array.isArray(arr)) arr.forEach((g) => L.push(g)); else L.push(arr); };
  const greens = ['#6FBF6E', '#86CE7A', '#5AAE64'];
  if (biome === 'city') {
    const B = [[-0.3, -0.34, 0.11, 0.3, 0.1, '#DCE3EC', '#F2F5F9'], [-0.1, -0.44, 0.1, 0.46, 0.1, '#BFD0E6', '#E1EAF5'], [0.12, -0.36, 0.12, 0.36, 0.1, '#F1DCCB', '#FBEDE1'], [0.34, -0.26, 0.1, 0.24, 0.1, '#CBD9C8', '#E6F0E2'], [-0.46, -0.1, 0.09, 0.2, 0.09, '#E8D9E6', '#F6ECF4'], [0.5, -0.02, 0.085, 0.17, 0.085, '#D8DEE6', '#EEF2F6'], [0.0, -0.16, 0.1, 0.2, 0.09, '#F3E7C8', '#FBF3DD']];
    B.forEach((b, i) => { const p = U(b[0], b[1]); add(building(p[0], p[1], p[2], b[2] * s, b[3] * s, b[4] * s, b[5], b[6], 40 + i, (i % 2 ? 0.12 : -0.08))); keep.push({ x: p[0], z: p[2], r: 0.085 * s }); });
    const tp = U(-0.1, -0.44); add(part(cyl(0.003 * s, 0.003 * s, 0.1 * s, 4), '#8A96A6', { p: [tp[0], tp[1] + 0.51 * s, tp[2]], snow: 0 })); add(part(ball(0.008 * s, 0), '#FF8E8E', { p: [tp[0], tp[1] + 0.565 * s, tp[2]], emi: 1.2, snow: 0 }));
    [[-0.3, 0.14], [0.3, 0.2]].forEach((q) => { const p = U(q[0], q[1]); add(lamp(p[0], p[1], p[2], s)); });
    const t = U(0.56, 0.3); add(roundTree(t[0], t[1], t[2], s * 0.6, greens, 5));
    const t2 = U(-0.6, 0.28); add(roundTree(t2[0], t2[1], t2[2], s * 0.55, greens, 6));
    if (has('house')) { const p = U(0.02, 0.2); add(house(p[0], p[1], p[2], s * 0.7, -0.3)); keep.push({ x: p[0], z: p[2], r: 0.13 * s }); }
  } else {
    if (has('house')) { const p = U(0.1, -0.24); add(house(p[0], p[1] - 0.006, p[2], s, -0.42)); keep.push({ x: p[0], z: p[2], r: 0.2 * s }); }
    if (biome === 'forest') {
      [[-0.56, -0.2, 1.0], [-0.3, -0.5, 1.15], [0.52, -0.34, 1.05], [0.68, 0.02, 0.8], [-0.7, 0.14, 0.78], [0.3, -0.62, 0.9], [-0.05, -0.66, 0.84], [-0.36, 0.06, 0.66]].forEach((q, i) => { const p = U(q[0], q[1]); add(pine(p[0], p[1] - 0.01, p[2], s * q[2], 11 + i)); keep.push({ x: p[0], z: p[2], r: 0.05 * s }); });
      [[0.44, 0.34], [-0.52, 0.42], [0.08, 0.52]].forEach((q) => { const p = U(q[0], q[1]); add(mushroom(p[0], p[1], p[2], s)); });
      const lg = U(-0.14, 0.42); add(part(cyl(0.03 * s, 0.03 * s, 0.16 * s, 8), '#8A6447', { p: [lg[0], lg[1] + 0.028 * s, lg[2]], r: [0, 0.5, Math.PI / 2], grad: '#A8805E' }));
    } else {
      const a = U(-0.52, -0.16); add(roundTree(a[0], a[1] - 0.01, a[2], s * (biome === 'garden' ? 1.0 : 1.1), biome === 'garden' ? ['#F7B6C8', '#FBD0DA', '#F29DB6'] : greens, 3)); keep.push({ x: a[0], z: a[2], r: 0.05 * s });
      const b = U(0.58, -0.24); add(pine(b[0], b[1] - 0.01, b[2], s * 0.86, 4)); keep.push({ x: b[0], z: b[2], r: 0.05 * s });
      const c = U(-0.22, -0.56); add(pine(c[0], c[1] - 0.01, c[2], s * 0.66, 8));
    }
    const bu = U(0.62, 0.22); add(bush(bu[0], bu[1], bu[2], s, '#6FBF6E', '#8FD487'));
    const bu2 = U(-0.68, 0.2); add(bush(bu2[0], bu2[1], bu2[2], s * 0.8, '#5FAE64', '#7EC97A'));
    add(rock(...U(0.74, -0.42), s, 3)); add(rock(...U(-0.34, 0.74), s * 0.7, 9)); add(rock(...U(0.2, 0.8), s * 0.5, 12));
    if (biome === 'garden') {
      // 一圈矮籬笆、一張長椅、花圃
      for (let i = 0; i < 9; i++) { const a = -2.5 + i * 0.26, p = U(Math.cos(a) * 0.78, Math.sin(a) * 0.78); add(part(box(0.012 * s, 0.06 * s, 0.012 * s), '#FFFFFF', { p: [p[0], p[1] + 0.03 * s, p[2]], snow: 0.6 })); if (i < 8) { const a2 = a + 0.13, p2 = U(Math.cos(a2) * 0.78, Math.sin(a2) * 0.78); add(part(box(0.2 * R, 0.008 * s, 0.008 * s), '#FFFFFF', { p: [p2[0], p2[1] + 0.042 * s, p2[2]], r: [0, -a2 + Math.PI / 2, 0], snow: 0.6 })); } }
      const be = U(-0.3, 0.2); add(part(box(0.12 * s, 0.012 * s, 0.045 * s), '#C89A6E', { p: [be[0], be[1] + 0.04 * s, be[2]], r: [0, 0.5, 0] })); add(part(box(0.12 * s, 0.04 * s, 0.01 * s), '#C89A6E', { p: [be[0] - 0.012 * s, be[1] + 0.065 * s, be[2] - 0.02 * s], r: [0, 0.5, 0] }));
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach((k) => add(part(box(0.008 * s, 0.04 * s, 0.008 * s), '#A87C58', { p: [be[0] + k[0] * 0.045 * s, be[1] + 0.02 * s, be[2] + k[1] * 0.015 * s], r: [0, 0.5, 0], snow: 0 })));
    }
  }
  // 花
  const RF = rng(77), FC = ['#FF9FC4', '#FFD98A', '#FFFFFF', '#C9B8FF', '#FF8F8F', '#9FD8FF'], nf = biome === 'garden' ? 46 : biome === 'city' ? 6 : biome === 'forest' ? 10 : 18;
  for (let i = 0, tries = 0; i < nf && tries < 400; tries++) {
    const a = RF() * 6.283, rr = Math.sqrt(RF()) * 0.86, x = Math.cos(a) * rr * R, z = Math.sin(a) * rr * R, y = hAt(x, z);
    if (y < wy + 0.03 || keep.some((k) => Math.hypot(x - k.x, z - k.z) < k.r) || (biome === 'city' && rr < 0.66)) continue;
    add(flower(x, y, z, s, FC[i % FC.length], 300 + i)); i++;
  }
  // 住客
  if (has('rabbit')) { const p = biome === 'city' ? U(0.4, 0.46) : U(0.36, 0.36); animals.push({ kind: 'rabbit', geo: buildRabbit(s), pos: p, yaw: -0.5 }); keep.push({ x: p[0], z: p[2], r: 0.09 * s }); }
  if (has('bear')) { const p = biome === 'city' ? U(-0.42, 0.44) : U(-0.34, 0.34); animals.push({ kind: 'bear', geo: buildBear(s), pos: p, yaw: 0.45 }); keep.push({ x: p[0], z: p[2], r: 0.1 * s }); }
  // 草：每一根是一片細長的三角形，根深、尖端亮，尖端會隨風擺
  const RG = rng(5), n = (tier === 'high' ? 760 : 340) * (biome === 'city' ? 0.5 : 1), gp = [], gc = [], gf = [], gn = [];
  const cA = rgb('#4E9C55'), cB = rgb('#A9E08A'), cC = rgb('#7CC46A');
  for (let i = 0, tries = 0; i < n && tries < n * 6; tries++) {
    const a = RG() * 6.283, rr = Math.sqrt(RG()) * 0.93, x = Math.cos(a) * rr * R, z = Math.sin(a) * rr * R, y = hAt(x, z);
    if (y < wy + 0.022 || keep.some((k) => Math.hypot(x - k.x, z - k.z) < k.r * 0.8) || (biome === 'city' && rr < 0.67)) continue;
    const h = (0.035 + RG() * 0.055) * s * (0.8 + vnoise(x * 6, z * 6) * 0.5), w = 0.011 * s, ya = RG() * Math.PI, dx = Math.cos(ya) * w, dz = Math.sin(ya) * w, lean = (RG() - 0.5) * 0.03 * s;
    gp.push(x - dx, y - 0.004, z - dz, x + dx, y - 0.004, z + dz, x + lean, y + h, z + lean);
    const tip = mixc(cC, cB, RG());
    gc.push(cA[0], cA[1], cA[2], cA[0], cA[1], cA[2], tip[0], tip[1], tip[2]);
    gf.push(0, 0, 0, 0, 0, 0, 0, h * 1.3, 0.5);
    gn.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    i++;
  }
  const grass = new T.BufferGeometry();
  grass.setAttribute('position', new T.Float32BufferAttribute(gp, 3)); grass.setAttribute('normal', new T.Float32BufferAttribute(gn, 3));
  grass.setAttribute('aCol', new T.Float32BufferAttribute(gc, 3)); grass.setAttribute('aFx', new T.Float32BufferAttribute(gf, 3));
  return { statics: L.length ? merge(L) : null, grass, animals, hAt, s };
}

/* ───────── 雲：三種形狀 ───────── */
export function buildClouds() {
  const V = [
    [[0, 0, 0, 0.25], [0.23, -0.03, 0.02, 0.19], [-0.23, -0.04, 0, 0.18], [0.09, 0.1, -0.02, 0.18], [-0.09, 0.08, 0.04, 0.16], [0.4, -0.07, 0, 0.12], [-0.4, -0.08, 0, 0.11]],
    [[0, 0, 0, 0.21], [0.2, -0.02, 0, 0.17], [-0.19, -0.03, 0.03, 0.15], [0.05, 0.09, 0, 0.15], [0.34, -0.06, 0, 0.1]],
    [[0, 0, 0, 0.19], [-0.18, -0.02, 0, 0.15], [0.17, -0.03, -0.02, 0.14], [-0.04, 0.08, 0.02, 0.13], [-0.32, -0.05, 0, 0.09], [0.3, -0.06, 0, 0.09]]
  ];
  return V.map((blobs) => {
    const gs = blobs.map((b) => { const g = ball(b[3], 2); g.scale(1, 0.82, 0.9); g.translate(b[0], b[1], b[2]); if (g.attributes.uv) g.deleteAttribute('uv'); return g; });
    const g = T.mergeGeometries(gs, false); gs.forEach((x) => x.dispose());
    // 底部壓平一點
    const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < -0.07) p.setY(i, -0.07 + (y + 0.07) * 0.3); }
    return g;
  });
}

/* ───────── 瓶外的配件 ─────────
   回傳 { geo（合併的幾何體）, paper（短冊，可能沒有）, swing（會晃的那一組，可能沒有） } */
export function buildCap(shape) {
  const L = [], nk = shape.neck, kind = shape.cap, out = { geo: null, charm: null, paper: null };
  const add = (g) => L.push(g), C = [];
  const cork = (r, y0, h, c1, c2) => { add(part(cyl(r * 1.08, r * 0.94, h, 20), (x, y, z, t) => { const n = vnoise(x * 60 + 3, y * 60 + z * 40), n2 = vnoise(x * 150, z * 150 + y * 90); return mixc(mixc(rgb(c1), rgb(c2), t * 0.6 + n * 0.4), rgb('#8E6A47'), n2 > 0.78 ? 0.5 : 0); }, { p: [0, y0 + h / 2, 0] })); };
  const ringOf = (r, tube, y, c, seg = 28) => { const g = new T.TorusGeometry(r, tube, 8, seg); g.rotateX(Math.PI / 2); return part(g, c, { p: [0, y, 0] }); };
  if (kind === 'cork' || kind === 'wish') {
    cork(nk.r - 0.012, nk.top - 0.14, kind === 'wish' ? 0.38 : 0.32, '#C39B6F', '#DDB98C');
    add(ringOf(nk.r + 0.018, 0.016, nk.y - 0.05, '#D9C6A0')); add(ringOf(nk.r + 0.02, 0.016, nk.y - 0.018, '#CDB88E'));
    // 吊著的小東西（麻繩＋吊牌，或星星）：另外一組，會輕輕晃
    const sx = nk.r + 0.03, sy = nk.y - 0.04;
    C.push(part(cyl(0.006, 0.006, 0.3, 5), '#D9C6A0', { p: [0, -0.15, 0] }));
    if (kind === 'cork') {
      const tag = new T.Shape(); tag.moveTo(-0.075, 0.06); tag.lineTo(0.075, 0.06); tag.lineTo(0.075, -0.11); tag.lineTo(-0.075, -0.11); tag.lineTo(-0.075, 0.06);
      const tg = new T.ExtrudeGeometry(tag, { depth: 0.012, bevelEnabled: false }); tg.translate(0, -0.36, -0.006);
      C.push(part(tg, '#F8F1E3', { grad: '#FFFDF7' }));
      C.push(part(box(0.09, 0.008, 0.016), '#C9B79A', { p: [0, -0.37, 0] })); C.push(part(box(0.07, 0.008, 0.016), '#D8C9AE', { p: [0, -0.4, 0] }));
      C.push(part(ball(0.012, 0), '#C39B6F', { p: [0, -0.315, 0.01] }));
    } else {
      const st = new T.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.045 : 0.1; if (i) st.lineTo(Math.cos(a) * r, Math.sin(a) * r); else st.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
      const sg = new T.ExtrudeGeometry(st, { depth: 0.03, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 1 }); sg.translate(0, -0.4, -0.015);
      C.push(part(sg, '#F2CF6E', { grad: '#FFE9A6', emi: 0.25 }));
    }
    out.charm = { geo: merge(C), pos: [sx * 0.86, sy, sx * 0.5], spec: kind === 'wish' ? 0.5 : 0.05 };
  } else if (kind === 'crystal') {
    add(ringOf(nk.r + 0.03, 0.03, nk.top - 0.02, '#8E7CC0', 24)); add(ringOf(nk.r + 0.02, 0.018, nk.y - 0.1, '#B9A6E8', 24));
    add(part(cyl(nk.r - 0.01, nk.r - 0.02, 0.12, 12), '#7C6AB0', { p: [0, nk.top + 0.02, 0] }));
    const oc = new T.OctahedronGeometry(0.17, 0); add(part(oc, '#CBB8FF', { p: [0, nk.top + 0.24, 0], s: [0.86, 1.25, 0.86], flat: true, grad: '#EDE4FF', emi: 0.22 }));
    add(part(ball(0.03, 1), '#F5EEFF', { p: [0, nk.top + 0.47, 0], emi: 0.4 }));
  } else if (kind === 'bear') {
    const lp = [[0.0, 0.42], [0.3, 0.41], [0.52, 0.34], [0.66, 0.2], [0.71, 0.08], [0.7, 0.0], [0.67, -0.04]].map((p) => new T.Vector2(p[0], p[1]));
    const lid = new T.LatheGeometry(lp.reverse(), 40); add(part(lid, '#F7EAD6', { p: [0, nk.y + 0.02, 0], grad: '#FFF6E8' }));
    add(ringOf(0.69, 0.022, nk.y + 0.04, '#EBD7B8', 40));
    [-1, 1].forEach((k) => { add(part(ball(0.19, 2), '#F7EAD6', { p: [k * 0.43, nk.y + 0.4, 0], s: [1, 1, 0.72], grad: '#FFF6E8' })); add(part(ball(0.11, 2), '#F6C9C0', { p: [k * 0.43, nk.y + 0.4, 0.09], s: [1, 1, 0.5] })); });
    add(part(ball(0.03, 1), '#4A3A36', { p: [-0.2, nk.y + 0.22, 0.62] })); add(part(ball(0.03, 1), '#4A3A36', { p: [0.2, nk.y + 0.22, 0.62] }));
    add(part(ball(0.11, 2), '#FFFAF0', { p: [0, nk.y + 0.14, 0.64], s: [1.15, 0.8, 0.5] })); add(part(ball(0.035, 1), '#4A3A36', { p: [0, nk.y + 0.17, 0.705], s: [1.2, 0.8, 0.6] }));
    add(part(ball(0.05, 1), '#F7C4C0', { p: [-0.36, nk.y + 0.12, 0.56], s: [1, 0.7, 0.4] })); add(part(ball(0.05, 1), '#F7C4C0', { p: [0.36, nk.y + 0.12, 0.56], s: [1, 0.7, 0.4] }));
  } else if (kind === 'furin') {
    add(part(ball(0.07, 1), '#D8574F', { p: [0, nk.top + 0.03, 0] }));
    add(part(cyl(0.008, 0.008, 0.36, 5), '#D8574F', { p: [0, nk.top + 0.2, 0] }));
    add(ringOf(0.05, 0.01, nk.top + 0.4, '#D8574F', 14));
    // 底下：線、玻璃舌片
    add(part(cyl(0.006, 0.006, 0.42, 5), '#E9E2D6', { p: [0, -0.77, 0] }));
    add(part(ball(0.05, 2), '#9FC8E8', { p: [0, -0.72, 0], grad: '#D8ECFA', emi: 0.12 }));
    add(part(ball(0.022, 1), '#D8574F', { p: [0, -0.98, 0] }));
    const pg = new T.PlaneGeometry(0.3, 0.84, 1, 12); pg.translate(0, -0.42, 0);
    out.paper = { geo: pg, pos: [0, -0.99, 0] };
  } else if (kind === 'hourglass') {
    const plate = (y, flip) => { add(part(cyl(0.8, 0.8, 0.09, 40), '#8F6246', { p: [0, y, 0], grad: '#B58562' })); add(ringOf(0.8, 0.026, y + (flip ? -0.045 : 0.045), '#D9B76E', 40)); add(ringOf(0.66, 0.02, y + (flip ? 0.05 : -0.05), '#C9A55C', 36)); };
    plate(-1.29, false); plate(1.29, true);
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.52, x = Math.cos(a) * 0.71, z = Math.sin(a) * 0.71; add(part(cyl(0.028, 0.028, 2.5, 8), '#D9B76E', { p: [x, 0, z], grad: '#F0D795' })); add(part(ball(0.05, 1), '#E9C97E', { p: [x, 0, z], s: [1, 1.6, 1] })); add(part(ball(0.045, 1), '#E9C97E', { p: [x, 0.62, z] })); add(part(ball(0.045, 1), '#E9C97E', { p: [x, -0.62, z] })); }
  }
  out.geo = L.length ? merge(L) : null;
  return out;
}

/* ───────── 貼圖：水珠（法線＋形狀＋出現順序）、手指擦過的痕跡 ───────── */
export function dropsTexture(size = 256) {
  const R = rng(9), data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) { data[i * 4] = 128; data[i * 4 + 1] = 128; data[i * 4 + 2] = 0; data[i * 4 + 3] = 255; }
  const drops = [];
  for (let k = 0; k < 150; k++) {
    const big = R() < 0.2, r = big ? 7 + R() * 5 : 2.2 + R() * 3.6, x = R() * size, y = R() * size;
    if (drops.some((d) => { let dx = Math.abs(d.x - x), dy = Math.abs(d.y - y); dx = Math.min(dx, size - dx); dy = Math.min(dy, size - dy); return Math.hypot(dx, dy) < d.r + r + 1.5; })) continue;
    drops.push({ x, y, r, id: big ? 0.35 + R() * 0.65 : R(), ex: 0.86 + R() * 0.2 });
  }
  drops.forEach((d) => {
    const r = Math.ceil(d.r + 1);
    for (let yy = -r; yy <= r; yy++) for (let xx = -r; xx <= r; xx++) {
      const nx = xx / d.r, ny = yy / (d.r * d.ex) + (yy > 0 ? 0 : 0), l = Math.hypot(nx, ny); if (l > 1.08) continue;
      const px = ((Math.round(d.x) + xx) % size + size) % size, py = ((Math.round(d.y) + yy) % size + size) % size, i = (py * size + px) * 4;
      const m = Math.max(0, Math.min(1, (1.04 - l) / 0.16)), k = Math.min(1, l);
      data[i] = Math.round(128 + nx * k * 120); data[i + 1] = Math.round(128 - ny * k * 120); data[i + 2] = Math.round(m * 255); data[i + 3] = Math.round(d.id * 255);
    }
  });
  const t = new T.DataTexture(data, size, size, T.RGBAFormat, T.UnsignedByteType);
  t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearFilter; t.needsUpdate = true;
  return t;
}

/* 兔兔跳跳 HOP —— 3D 場景（os/hop-scene.js，three.js r187，vendor/three/three.min.js，原生 ES module）
 *
 * 只管畫面：落點、分數都由 hop-engine.js 算好；hop.js 每一幀把「比賽時間」傳進來（暫停時停住），動畫全部照比賽時間算，掉幀也不會跑掉。
 * 等距正交相機（跟著目前和下一個平台自動取景）、半球光＋柔和陰影、環境反射；平台模型全部用程式蓋（不用外部模型和圖片），
 * 同一個平台的零件合成一個網格（頂點顏色），一個平台一到兩次繪製。果凍角色：蓄力壓扁、起跳拉長、落地回彈、耳朵跟著晃。
 * 粒子用 InstancedMesh（一種形狀一次繪製）。可以分割畫面（同一支手機兩個人比賽）。
 *
 *   const S = await create(canvas, { quality: 'auto'|'high'|'mid'|'low', reduce });
 *   S.setTheme(id)、S.setLook(look)、S.addTrack(tr)、S.sync(tr, from, to)、S.addRunner(o) → R
 *   R.stand(idx, rel)、R.charge(k)、R.play(res)、R.respawn(idx, t)、R.remove()
 *   S.look(view, ax, az, bx, bz, ext)、S.frame(t, dt)、S.project(x, y, z, view)、S.fx.*、S.setViews(n)、S.dispose()
 */
import * as T from '../vendor/three/three.min.js';

const E = window.HopEngine;
const TAU = Math.PI * 2;
const DYN = 35048;   // gl.DYNAMIC_DRAW（這個精簡版 three 沒有匯出 DynamicDrawUsage）
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const outBack = (t) => { const c = 1.6; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

// ───────── 主題 ─────────
export const THEME = {
  sweet: { zh: '甜品王國', bg: ['#FFE3EE', '#D9F2E8'], ground: '#CDEEDF', dots: '#FFFFFF', fog: '#F1FAF5', sky: '#FFF4FA', gnd: '#FFDCC4', key: '#FFF6EC', fill: '#FFC9DE', amb: 'sprinkle',
    pal: ['#FFB3C7', '#FFF1D6', '#BDEBD6', '#D9C8F5', '#FFD59E', '#FFC8B4'], acc: ['#8E5B4A', '#FF7FA3', '#FFFFFF', '#E8A15A'] },
  star: { zh: '星空夢境', bg: ['#2E3180', '#9C8AE0'], ground: '#46429A', dots: '#FFF6C8', fog: '#8A7FD8', sky: '#C9C2FF', gnd: '#4A3F8F', key: '#E8E6FF', fill: '#FFB8E8', amb: 'twinkle',
    pal: ['#F4F1FF', '#FFF2B3', '#C3B5FF', '#FFC2A8', '#B8E6FF', '#FFD6F0'], acc: ['#FFD86B', '#7C6BE0', '#FFFFFF', '#FF9EC7'] },
  neon: { zh: '霓虹都市', bg: ['#24184D', '#E58CB4'], ground: '#2C2350', dots: '#FF7FC0', fog: '#6E427E', sky: '#FFC2E0', gnd: '#3A2A60', key: '#FFE9F4', fill: '#7FE8FF', amb: 'glow',
    pal: ['#6A5F92', '#59507F', '#7A6BA8', '#5C5A86', '#706394', '#4F4877'], acc: ['#FF5FA2', '#4FE3FF', '#FFE45E', '#B07CFF'] },
  sakura: { zh: '櫻花庭院', bg: ['#FFE3EE', '#E2F2D6'], ground: '#CFE7BF', dots: '#FFFFFF', fog: '#F5F6EC', sky: '#FFF2F6', gnd: '#CFE6BE', key: '#FFF8EE', fill: '#FFD1E0', amb: 'petal',
    pal: ['#D9A777', '#CFCAC2', '#A8C98A', '#FFC3D6', '#E6C9A8', '#BFB8AE'], acc: ['#E8644E', '#FF9EBB', '#6E8F5A', '#FFFFFF'] },
  cat: { zh: '黑貓幻境', bg: ['#2A1E46', '#7A5AA0'], ground: '#30264A', dots: '#B794FF', fog: '#5A4683', sky: '#C7B2FF', gnd: '#30254A', key: '#F2E8FF', fill: '#8CFFC8', amb: 'firefly',
    pal: ['#4A3F66', '#8C5BA6', '#3F8C8C', '#D9A441', '#5B4C7A', '#A36C9E'], acc: ['#7CF29C', '#FFD166', '#2B2638', '#FFFFFF'] },
  sea: { zh: '海底世界', bg: ['#8FDDEB', '#2D78B0'], ground: '#F1D9AE', dots: '#FFFFFF', fog: '#A6DDEB', sky: '#D6F7FF', gnd: '#F7D9A8', key: '#F4FDFF', fill: '#8FE6FF', amb: 'bubble',
    pal: ['#FFB8E1', '#FFE9D6', '#8EF0E6', '#FF9C8A', '#F7F3FF', '#B9E4FF'], acc: ['#FF7FA8', '#5FD3C8', '#FFFFFF', '#FFC36B'] }
};
export const LOOKS = { soft: '柔光', jelly: '果凍', clay: '黏土', glass: '玻璃' };

// ───────── 幾何小工具 ─────────
function roundBox(w, h, d, r, s = 3) {
  r = Math.max(0.002, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));
  const g = new T.BoxGeometry(1, 1, 1, s * 2, s * 2, s * 2), P = g.attributes.position, N = g.attributes.normal, v = new T.Vector3();
  const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r, sg = (x) => (x > 1e-6 ? 1 : x < -1e-6 ? -1 : 0);
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i); const sx = sg(v.x), sy = sg(v.y), sz = sg(v.z); v.normalize();
    N.setXYZ(i, v.x, v.y, v.z); P.setXYZ(i, v.x * r + sx * hx, v.y * r + sy * hy, v.z * r + sz * hz);
  }
  g.translate(0, h / 2, 0); g.deleteAttribute('uv');
  return g;
}
function puck(R, h, b = 0.12, seg = 40, bb) {   // 圓角圓柱（車床），底在 y=0
  const pts = [new T.Vector2(0, 0)], tb = Math.min(b, h / 2, R * 0.9), bt = Math.min(bb == null ? b * 0.7 : bb, h / 2, R * 0.9);
  for (let i = 0; i <= 4; i++) { const a = -Math.PI / 2 + i / 4 * Math.PI / 2; pts.push(new T.Vector2(R - bt + Math.cos(a) * bt, bt + Math.sin(a) * bt)); }
  for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI / 2; pts.push(new T.Vector2(R - tb + Math.cos(a) * tb, h - tb + Math.sin(a) * tb)); }
  pts.push(new T.Vector2(0, h));
  const g = new T.LatheGeometry(pts, seg); g.deleteAttribute('uv'); return g;
}
function lathe(prof, seg = 36) { const g = new T.LatheGeometry(prof.map(([x, y]) => new T.Vector2(Math.max(0, x), y)), seg); g.deleteAttribute('uv'); return g; }
function prism(pts, h, bevel = 0.1) {   // 多邊形（局部 x、z）往上長 h
  const sh = new T.Shape(pts.map(([x, z]) => new T.Vector2(x * 0.94, -z * 0.94)));
  const g = new T.ExtrudeGeometry(sh, { depth: Math.max(0.01, h - bevel * 2), bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.9, bevelSegments: 3, curveSegments: 6 });
  g.rotateX(-Math.PI / 2); g.translate(0, bevel, 0); g.deleteAttribute('uv');
  return g;
}
function sphere(r, ws = 18, hs = 12) { const g = new T.SphereGeometry(r, ws, hs); g.deleteAttribute('uv'); return g; }
function cyl(rt, rb, h, seg = 18) { const g = new T.CylinderGeometry(rt, rb, h, seg); g.translate(0, h / 2, 0); g.deleteAttribute('uv'); return g; }
function cone(r, h, seg = 16) { const g = new T.ConeGeometry(r, h, seg); g.translate(0, h / 2, 0); g.deleteAttribute('uv'); return g; }
function torus(R, r, seg = 32, ts = 10, arc = TAU) { const g = new T.TorusGeometry(R, r, ts, seg, arc); g.deleteAttribute('uv'); return g; }
function capsule(r, len, seg = 8) { const g = new T.CapsuleGeometry(r, len, 4, seg); g.deleteAttribute('uv'); return g; }
function tube(pts, r, seg = 40, rs = 8) { const g = new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(p[0], p[1], p[2]))), seg, r, rs, false); g.deleteAttribute('uv'); return g; }
const _m = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler(), _p = new T.Vector3(), _s = new T.Vector3();
function M(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) { _e.set(rx, ry, rz); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(sx, sy, sz); return new T.Matrix4().compose(_p, _q, _s); }
/** 一個零件：幾何＋顏色＋變形。合併前全部轉成不共用頂點的三角形 */
function part(geo, color, m) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  geo.dispose();
  if (m) g.applyMatrix4(m);
  const n = g.attributes.position.count, c = new T.Color(color), a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new T.BufferAttribute(a, 3));
  return g;
}
function merge(parts) {
  let n = 0; parts.forEach((g) => { n += g.attributes.position.count; });
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3); let o = 0;
  parts.forEach((g) => { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); C.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; g.dispose(); });
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.BufferAttribute(P, 3)); out.setAttribute('normal', new T.BufferAttribute(N, 3)); out.setAttribute('color', new T.BufferAttribute(C, 3));
  out.computeBoundingSphere();
  return out;
}
function shade(hex, k) { const c = new T.Color(hex); const h = { h: 0, s: 0, l: 0 }; c.getHSL(h); c.setHSL(h.h, h.s, clamp(h.l + k, 0, 1)); return '#' + c.getHexString(); }
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; }

// ───────── 平台模型 ─────────
// 每個模型回傳 { solid: [零件], glow: [零件], clear: [零件] }：solid 一般材質、glow 自己發光、clear 半透明（果凍、冰、水晶）
function topRim(p) { return p.shape === 'round' ? p.r : p.shape === 'poly' ? p.r : Math.min(p.w, p.d) / 2; }
function rimPts(p, n, inset = 0) {   // 頂面邊緣上平均分布的點（局部 x、z），放裝飾用
  const out = [];
  if (p.shape === 'round') { for (let i = 0; i < n; i++) { const a = i / n * TAU + 0.3; out.push([Math.cos(a) * (p.r - inset), Math.sin(a) * (p.r - inset), a]); } return out; }
  if (p.shape === 'poly') { const pts = p.poly; for (let i = 0; i < n; i++) { const q = pts[Math.floor(i / n * pts.length)]; const L = Math.hypot(q[0], q[1]) || 1; out.push([q[0] * (1 - inset / L), q[1] * (1 - inset / L), Math.atan2(q[1], q[0])]); } return out; }
  const hw = p.w / 2 - inset, hd = p.d / 2 - inset;
  for (let i = 0; i < n; i++) { const t = i / n * 4, s = Math.floor(t), f = t - s; const pt = [[-hw + f * 2 * hw, -hd], [hw, -hd + f * 2 * hd], [hw - f * 2 * hw, hd], [-hw, hd - f * 2 * hd]][s]; out.push([pt[0], pt[1], [-Math.PI / 2, 0, Math.PI / 2, Math.PI][s]]); }
  return out;
}
function body(p, h, color, b) {   // 平台本體（照形狀）
  if (p.shape === 'round') return part(puck(p.r, h, b == null ? 0.16 : b), color);
  if (p.shape === 'poly') return part(prism(p.poly, h, b == null ? 0.1 : b), color);
  return part(roundBox(p.w, h, p.d, b == null ? 0.16 : b), color);
}
function sprinkles(out, p, h, cols, n, rnd) {   // 側面的彩色糖粒
  for (let i = 0; i < n; i++) {
    const a = rnd() * TAU, y = h * (0.2 + rnd() * 0.6), R = p.shape === 'round' ? p.r : topRim(p);
    const x = Math.cos(a) * R * 1.0, z = Math.sin(a) * R * 1.0;
    if (p.shape !== 'round') continue;
    out.solid.push(part(capsule(0.035, 0.12, 4), cols[i % cols.length], M(x, y, z, rnd() * 3, rnd() * 3, rnd() * 3)));
  }
}
function buildKind(p, th, look, rnd) {
  const out = { solid: [], glow: [], clear: [] }, h = p.h, pal = th.pal, acc = th.acc, c0 = pal[p.col % pal.length], c1 = pal[(p.col + 2) % pal.length];
  const R = topRim(p);
  switch (p.kind) {
    // ── 甜品王國 ──
    case 'cake': {
      out.solid.push(part(puck(p.r, h * 0.62, 0.1), '#FFE2B8'));
      out.solid.push(part(puck(p.r * 1.015, h * 0.14, 0.05), '#FFFDF7', M(0, h * 0.5, 0)));
      out.solid.push(part(puck(p.r * 1.02, h * 0.36, 0.14), c0, M(0, h * 0.64, 0)));
      for (let i = 0; i < 11; i++) { const a = i / 11 * TAU + 0.2, L = 0.1 + rnd() * 0.16; out.solid.push(part(capsule(0.07, L, 6), c0, M(Math.cos(a) * p.r * 1.005, h * 0.66 - L / 2, Math.sin(a) * p.r * 1.005))); }
      rimPts(p, 4, 0.16).forEach(([x, z]) => { out.solid.push(part(sphere(0.12, 12, 10), '#FF5C7A', M(x, h + 0.08, z, 0, 0, 0, 1, 1.15, 1))); out.solid.push(part(cone(0.07, 0.07, 6), '#5BC27A', M(x, h + 0.2, z))); });
      break;
    }
    case 'macaron': {
      const top = lathe([[0, 0], [p.r * 0.9, 0], [p.r, h * 0.08], [p.r * 0.98, h * 0.26], [p.r * 0.8, h * 0.36], [0, h * 0.38]]);
      out.solid.push(part(lathe([[0, 0], [p.r * 0.8, 0], [p.r * 0.98, h * 0.1], [p.r, h * 0.3], [p.r * 0.9, h * 0.38], [0, h * 0.38]]), c0));
      out.solid.push(part(puck(p.r * 0.93, h * 0.2, 0.06), '#FFF8EE', M(0, h * 0.36, 0)));
      out.solid.push(part(top, c0, M(0, h * 0.56, 0, 0, 0, 0, 1, (h * 0.44) / (h * 0.38), 1)));
      for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; out.solid.push(part(sphere(0.05, 6, 5), shade(c0, -0.06), M(Math.cos(a) * p.r * 0.97, h * 0.38, Math.sin(a) * p.r * 0.97))); }
      break;
    }
    case 'pudding': {
      out.solid.push(part(lathe([[0, 0], [p.r * 1.12, 0], [p.r * 1.14, 0.06], [p.r * 1.02, h * 0.78], [p.r, h * 0.8], [0, h * 0.8]], 40), '#FFE08A'));
      out.solid.push(part(puck(p.r * 1.005, h * 0.22, 0.1), '#B8692E', M(0, h * 0.78, 0)));
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.4, L = 0.1 + rnd() * 0.18; out.solid.push(part(capsule(0.065, L, 6), '#B8692E', M(Math.cos(a) * p.r * 1.03, h * 0.8 - L / 2, Math.sin(a) * p.r * 1.03))); }
      out.solid.push(part(puck(p.r * 1.25, 0.08, 0.04), '#FFFFFF'));
      break;
    }
    case 'candybox': case 'gift': {
      out.solid.push(body(p, h, c0, 0.14));
      const stripe = p.kind === 'gift' ? acc[0] : '#FFFFFF';
      out.solid.push(part(roundBox(p.w * 1.01, h * 0.98, 0.18, 0.06), stripe, M(0, 0.005, 0)));
      out.solid.push(part(roundBox(0.18, h * 0.98, p.d * 1.01, 0.06), stripe, M(0, 0.005, 0)));
      if (p.kind === 'gift') for (let i = 0; i < 10; i++) { const s = rnd() < 0.5 ? 1 : -1, ax = rnd() < 0.5; out.glow.push(part(sphere(0.05, 6, 5), acc[0], ax ? M(s * p.w / 2 * 1.01, h * (0.2 + rnd() * 0.6), (rnd() - 0.5) * p.d * 0.8) : M((rnd() - 0.5) * p.w * 0.8, h * (0.2 + rnd() * 0.6), s * p.d / 2 * 1.01))); }
      break;
    }
    case 'heart': {
      out.solid.push(part(prism(p.poly, h * 0.78, 0.12), '#F2B880'));
      out.solid.push(part(prism(p.poly.map(([x, z]) => [x * 0.9, z * 0.9]), h * 0.24, 0.08), c0 === '#FFF1D6' ? '#FFB3C7' : c0, M(0, h * 0.76, 0)));
      break;
    }
    // ── 星空夢境 ──
    case 'cloud': {
      out.solid.push(part(puck(p.r * 0.92, h, 0.3), c0));
      for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + rnd() * 0.3, rr = 0.36 + rnd() * 0.18; out.solid.push(part(sphere(rr, 14, 10), c0, M(Math.cos(a) * p.r * 0.86, h * (0.35 + rnd() * 0.2), Math.sin(a) * p.r * 0.86))); }
      break;
    }
    case 'moon': {
      out.solid.push(part(puck(p.r, h, 0.22), '#FFF2B3'));
      for (let i = 0; i < 6; i++) { const a = rnd() * TAU, y = h * (0.25 + rnd() * 0.5); out.solid.push(part(sphere(0.1 + rnd() * 0.08, 10, 8), '#F2DC85', M(Math.cos(a) * p.r * 0.98, y, Math.sin(a) * p.r * 0.98, 0, 0, 0, 1, 1, 0.4))); }
      break;
    }
    case 'star': {
      out.solid.push(part(prism(p.poly, h, 0.14), '#FFD86B'));
      out.glow.push(part(prism(p.poly.map(([x, z]) => [x * 0.45, z * 0.45]), 0.04, 0.01), '#FFF6C8', M(0, h + 0.005, 0)));
      break;
    }
    case 'planet': {
      out.solid.push(part(lathe([[0, 0], [p.r * 0.7, 0], [p.r * 0.96, h * 0.3], [p.r, h * 0.6], [p.r * 0.96, h * 0.92], [p.r * 0.9, h], [0, h]], 40), '#FFC2A8'));
      out.solid.push(part(torus(p.r * 1.18, 0.06, 48, 8), '#FFF2B3', M(0, h * 0.5, 0, Math.PI / 2 + 0.18, 0, 0.1)));
      out.solid.push(part(puck(p.r * 1.003, h * 0.12, 0.04), '#FF9E9E', M(0, h * 0.35, 0)));
      break;
    }
    // ── 霓虹都市 ──
    case 'roof': case 'sign': case 'arcade': {
      out.solid.push(body(p, h, c0, 0.1));
      out.solid.push(part(roundBox(p.w * 1.03, 0.1, p.d * 1.03, 0.04), shade(c0, 0.12), M(0, h - 0.09, 0)));
      const ng = acc[p.col % acc.length];
      // 頂面邊緣的霓虹燈條
      out.glow.push(part(roundBox(p.w * 1.04, 0.05, 0.05, 0.02), ng, M(0, h - 0.12, p.d * 0.52)));
      out.glow.push(part(roundBox(0.05, 0.05, p.d * 1.04, 0.02), ng, M(p.w * 0.52, h - 0.12, 0)));
      if (p.kind === 'roof') {
        for (let r = 0; r < 2; r++) for (let k = 0; k < 3; k++) { const on = rnd() < 0.7; const wc = on ? (rnd() < 0.5 ? '#FFE9A8' : '#FFB8E0') : shade(c0, -0.08); const g = part(roundBox(p.w * 0.18, h * 0.16, 0.03, 0.01), wc, M(-p.w * 0.3 + k * p.w * 0.3, h * (0.25 + r * 0.3), p.d / 2 + 0.005)); (on ? out.glow : out.solid).push(g); const g2 = part(roundBox(0.03, h * 0.16, p.d * 0.18, 0.01), wc, M(p.w / 2 + 0.005, h * (0.25 + r * 0.3), -p.d * 0.3 + k * p.d * 0.3)); (on ? out.glow : out.solid).push(g2); }
      } else if (p.kind === 'sign') {
        out.solid.push(part(roundBox(p.w * 0.8, h * 0.5, 0.08, 0.04), '#2E2748', M(0, h * 0.25, p.d / 2 + 0.02)));
        out.glow.push(part(roundBox(p.w * 0.7, h * 0.4, 0.02, 0.02), ng, M(0, h * 0.3, p.d / 2 + 0.065)));
        const heart = E.polyPts('heart', h * 0.14); out.glow.push(part(prism(heart, 0.04, 0.01), '#FFFFFF', M(0, h * 0.5, p.d / 2 + 0.1, Math.PI / 2, 0, 0)));
      } else {
        for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) { out.glow.push(part(roundBox(p.w * 0.14, h * 0.12, 0.025, 0.01), acc[(r + k + p.col) % 4], M(-p.w * 0.33 + k * p.w * 0.22, h * (0.2 + r * 0.22), p.d / 2 + 0.005))); out.glow.push(part(roundBox(0.025, h * 0.12, p.d * 0.14, 0.01), acc[(r * 2 + k) % 4], M(p.w / 2 + 0.005, h * (0.2 + r * 0.22), -p.d * 0.33 + k * p.d * 0.22))); }
      }
      break;
    }
    case 'drum': {
      out.solid.push(part(puck(p.r, h, 0.08), c0));
      for (let i = 0; i < 3; i++) out.solid.push(part(torus(p.r * 1.01, 0.035, 40, 6), shade(c0, 0.1), M(0, h * (0.25 + i * 0.25), 0, Math.PI / 2)));
      out.glow.push(part(torus(p.r * 0.98, 0.045, 48, 6), acc[p.col % 4], M(0, h - 0.02, 0, Math.PI / 2)));
      break;
    }
    // ── 櫻花庭院 ──
    case 'deck': {
      out.solid.push(part(roundBox(p.w * 0.94, h * 0.84, p.d * 0.94, 0.08), '#B9875C'));
      const n = Math.max(4, Math.round(p.w / 0.42));
      for (let i = 0; i < n; i++) out.solid.push(part(roundBox(p.w / n * 0.9, 0.16, p.d, 0.04), i % 2 ? '#D9A777' : '#E2B585', M(-p.w / 2 + (i + 0.5) * p.w / n, h - 0.16, 0)));
      break;
    }
    case 'stone': {
      out.solid.push(part(lathe([[0, 0], [p.r * 0.86, 0], [p.r * 1.02, h * 0.3], [p.r, h * 0.75], [p.r * 0.86, h * 0.97], [p.r * 0.6, h], [0, h]], 14), '#CFCAC2'));
      for (let i = 0; i < 7; i++) { const a = rnd() * TAU; out.solid.push(part(sphere(0.09 + rnd() * 0.07, 8, 6), '#A8C98A', M(Math.cos(a) * p.r * 0.92, h * (0.7 + rnd() * 0.22), Math.sin(a) * p.r * 0.92, 0, 0, 0, 1, 0.6, 1))); }
      break;
    }
    case 'lantern': {
      out.solid.push(part(roundBox(p.w * 0.78, h * 0.82, p.d * 0.78, 0.06), '#C9C3BA'));
      out.solid.push(part(roundBox(p.w, h * 0.2, p.d, 0.08), '#B5AFA6', M(0, h * 0.8, 0)));
      out.glow.push(part(roundBox(p.w * 0.3, h * 0.26, 0.04, 0.02), '#FFD98A', M(0, h * 0.38, p.d * 0.39)));
      out.glow.push(part(roundBox(0.04, h * 0.26, p.d * 0.3, 0.02), '#FFD98A', M(p.w * 0.39, h * 0.38, 0)));
      break;
    }
    case 'bridge': {
      out.solid.push(body(p, h, '#E8644E', 0.08));
      out.solid.push(part(roundBox(p.w * 1.02, 0.12, p.d * 1.02, 0.04), '#3F2E2A', M(0, h - 0.12, 0)));
      [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([a, b]) => out.solid.push(part(cyl(0.06, 0.07, 0.24, 8), '#3F2E2A', M(a * p.w * 0.46, h, b * p.d * 0.46))));
      break;
    }
    case 'lily': {
      out.solid.push(part(puck(p.r * 1.1, h * 0.7, 0.2), '#8FD3E6'));
      out.solid.push(part(puck(p.r, h * 0.34, 0.1), '#8CC56E', M(0, h * 0.66, 0)));
      out.solid.push(part(cone(0.16, 0.28, 8), '#FFB3CC', M(p.r * 0.7, h, -p.r * 0.45)));
      out.solid.push(part(sphere(0.07, 8, 6), '#FFE27A', M(p.r * 0.7, h + 0.2, -p.r * 0.45)));
      break;
    }
    // ── 黑貓幻境 ──
    case 'books': {
      const cols = [pal[1], pal[2], pal[3], pal[5]]; let y = 0;
      for (let i = 0; i < 3; i++) {
        const bh = h / 3, sw = p.w * (1 - (2 - i) * 0.03), sd = p.d * (1 - (2 - i) * 0.03), c = cols[(i + p.col) % 4];
        out.solid.push(part(roundBox(sw, bh * 0.96, sd, 0.06), c, M((i - 1) * 0.04, y, (1 - i) * 0.04, 0, (i - 1) * 0.06, 0)));
        out.solid.push(part(roundBox(sw * 0.97, bh * 0.7, sd * 1.005, 0.03), '#FFF8E6', M((i - 1) * 0.04 + 0.03, y + bh * 0.13, (1 - i) * 0.04, 0, (i - 1) * 0.06, 0)));
        out.solid.push(part(roundBox(0.06, bh * 0.98, sd * 1.02, 0.02), acc[1], M((i - 1) * 0.04 - sw * 0.42, y, (1 - i) * 0.04, 0, (i - 1) * 0.06, 0)));
        y += bh;
      }
      break;
    }
    case 'tower': {
      out.solid.push(part(puck(p.r, h, 0.06), '#5B4C7A'));
      const n = Math.max(8, Math.round(p.r * 9));
      for (let i = 0; i < n; i++) { if (i % 2) continue; const a = i / n * TAU; out.solid.push(part(roundBox(0.18, 0.2, 0.14, 0.04), '#6A5A8C', M(Math.cos(a) * (p.r - 0.06), h, Math.sin(a) * (p.r - 0.06), 0, -a, 0))); }
      out.glow.push(part(roundBox(0.22, 0.3, 0.04, 0.08), '#FFD166', M(p.r * 0.7, h * 0.45, p.r * 0.7, 0, Math.PI / 4, 0)));
      break;
    }
    case 'cauldron': {
      out.solid.push(part(lathe([[0, 0], [p.r * 0.7, 0], [p.r * 1.02, h * 0.35], [p.r * 0.98, h * 0.75], [p.r * 0.86, h * 0.9], [p.r * 0.94, h * 0.95], [p.r, h], [0, h]], 40), '#2B2638'));
      out.glow.push(part(puck(p.r * 0.88, 0.05, 0.02), '#7CF29C', M(0, h - 0.02, 0)));
      [0, 2.1, 4.2].forEach((a) => out.solid.push(part(cyl(0.08, 0.1, 0.22, 8), '#2B2638', M(Math.cos(a) * p.r * 0.6, -0.04, Math.sin(a) * p.r * 0.6))));
      break;
    }
    case 'cathead': {
      out.solid.push(body(p, h, '#3D3554', 0.24));
      out.solid.push(part(cone(0.32, 0.46, 4), '#3D3554', M(-p.w * 0.3, h - 0.08, -p.d * 0.32, 0, Math.PI / 4, 0)));
      out.solid.push(part(cone(0.32, 0.46, 4), '#3D3554', M(p.w * 0.3, h - 0.08, -p.d * 0.32, 0, Math.PI / 4, 0)));
      out.glow.push(part(sphere(0.12, 10, 8), '#FFD166', M(-p.w * 0.22, h * 0.55, p.d / 2 - 0.02, 0, 0, 0, 1, 1.3, 0.5)));
      out.glow.push(part(sphere(0.12, 10, 8), '#FFD166', M(p.w * 0.22, h * 0.55, p.d / 2 - 0.02, 0, 0, 0, 1, 1.3, 0.5)));
      out.solid.push(part(sphere(0.06, 8, 6), '#FF9EC7', M(0, h * 0.4, p.d / 2 + 0.01)));
      break;
    }
    // ── 海底世界 ──
    case 'jelly': {
      out.solid.push(part(lathe([[0, h * 0.45], [p.r * 0.96, h * 0.45], [p.r, h * 0.55], [p.r * 0.97, h * 0.85], [p.r * 0.8, h], [0, h]], 40), shade(c0, 0.04)));
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; out.solid.push(part(sphere(0.09, 8, 6), shade(c0, -0.04), M(Math.cos(a) * p.r * 0.97, h * 0.47, Math.sin(a) * p.r * 0.97, 0, 0, 0, 1, 0.7, 1))); }
      for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, x = Math.cos(a) * p.r * 0.7, z = Math.sin(a) * p.r * 0.7; out.clear.push(part(tube([[x, h * 0.5, z], [x * 1.05, h * 0.3, z * 1.05 + 0.08], [x * 0.95, h * 0.12, z * 0.95 - 0.06], [x, 0.02, z]], 0.05, 16, 6), shade(c0, 0.06))); }
      out.glow.push(part(puck(p.r * 0.5, 0.03, 0.01), '#FFFFFF', M(0, h * 0.62, 0)));
      break;
    }
    case 'shell': {
      out.solid.push(part(prism(p.poly, h, 0.12), '#FFE9D6'));
      // 從貝殼的鉸鏈（靠鏡頭那一端）放射出去的稜線
      const hx = 0, hz = p.r * 0.56;
      for (let i = 0; i < 7; i++) { const a = Math.PI * (1.16 + i * 0.68 / 6), ex = Math.cos(a) * p.r * 0.86, ez = Math.sin(a) * p.r * 0.8 + p.r * 0.34, dx = ex - hx, dz = ez - hz, L = Math.hypot(dx, dz); out.solid.push(part(roundBox(0.07, 0.05, L * 0.9, 0.02), '#FFC9AE', M((hx + ex) / 2, h - 0.02, (hz + ez) / 2, 0, Math.atan2(dx, dz), 0))); }
      break;
    }
    case 'crystal': {
      out.clear.push(part(prism(p.poly, h, 0.08), '#8EF0E6'));
      p.poly.forEach(([x, z], i) => { if (i % 2) return; out.clear.push(part(cone(0.12, 0.5 + rnd() * 0.3, 6), '#B9FFF6', M(x * 0.92, 0.1, z * 0.92, (rnd() - 0.5) * 0.5, 0, (rnd() - 0.5) * 0.5))); });
      break;
    }
    case 'coral': {
      out.solid.push(part(lathe([[0, 0], [p.r * 0.9, 0], [p.r * 1.02, h * 0.4], [p.r, h * 0.85], [p.r * 0.85, h], [0, h]], 18), '#FFB4A2'));
      for (let i = 0; i < 5; i++) { const a = rnd() * TAU, x = Math.cos(a) * p.r, z = Math.sin(a) * p.r; out.solid.push(part(tube([[x, h * 0.3, z], [x * 1.15, h * 0.55, z * 1.15], [x * 1.22, h * 0.8 + rnd() * 0.2, z * 1.2]], 0.06, 10, 6), '#FF7F8F')); }
      break;
    }
    case 'clam': {
      out.solid.push(part(puck(p.r, h, 0.18), '#F7F3FF'));
      out.solid.push(part(puck(p.r * 1.01, h * 0.08, 0.03), '#D9CCFF', M(0, h * 0.5, 0)));
      out.solid.push(part(sphere(0.16, 16, 12), '#FFFFFF', M(p.r * 0.62, h + 0.12, p.r * 0.4)));
      break;
    }
    // ── 起點 ──
    default: {
      out.solid.push(body(p, h, c1, 0.18));
      out.solid.push(part(p.shape === 'round' ? puck(p.r * 0.7, 0.04, 0.02) : roundBox(p.w * 0.7, 0.04, p.d * 0.7, 0.02), shade(c1, 0.1), M(0, h - 0.02, 0)));
    }
  }
  return out;
}
function buildSpecial(p, th, rnd) {
  const out = { solid: [], glow: [], clear: [] }, h = p.h, acc = th.acc;
  switch (p.special) {
    case 'spring': {
      out.solid.push(part(puck(p.r * 1.05, 0.22, 0.08), '#9AA6C8'));
      const pts = []; for (let i = 0; i <= 64; i++) { const a = i / 64 * TAU * 5; pts.push([Math.cos(a) * p.r * 0.55, 0.22 + (h - 0.48) * i / 64, Math.sin(a) * p.r * 0.55]); }
      out.coil = part(tube(pts, 0.06, 160, 6), '#E8EEF8');
      out.pad = [part(puck(p.r, 0.26, 0.1), '#FF7FA3'), part(puck(p.r * 0.55, 0.03, 0.01), '#FFFFFF', M(0, 0.25, 0))];
      break;
    }
    case 'music': {
      out.solid.push(part(roundBox(p.w, h, p.d, 0.1), '#B07CFF'));
      out.solid.push(part(roundBox(p.w * 1.04, 0.1, p.d * 1.04, 0.04), '#FFD166', M(0, h * 0.2, 0)));
      out.solid.push(part(roundBox(p.w * 1.04, 0.1, p.d * 1.04, 0.04), '#FFD166', M(0, h - 0.18, 0)));
      out.solid.push(part(cyl(0.05, 0.05, 0.3, 8), '#FFD166', M(p.w / 2, h * 0.55, 0, 0, 0, -Math.PI / 2)));
      out.solid.push(part(roundBox(0.06, 0.3, 0.06, 0.02), '#FFD166', M(p.w / 2 + 0.3, h * 0.42, 0)));
      out.glow.push(part(prism(notePts(0.32), 0.03, 0.005), '#FFFFFF', M(0, h + 0.002, 0)));
      break;
    }
    case 'chest': {
      out.solid.push(part(roundBox(p.w, h * 0.62, p.d, 0.1), '#C98A4B'));
      out.solid.push(part(roundBox(p.w * 1.02, h * 0.4, p.d * 1.02, 0.18), '#B8783C', M(0, h * 0.6, 0)));
      [-0.3, 0.3].forEach((f) => out.solid.push(part(roundBox(0.14, h * 1.01, p.d * 1.04, 0.04), '#FFD166', M(f * p.w, 0, 0))));
      out.solid.push(part(roundBox(0.26, 0.3, 0.1, 0.05), '#FFD166', M(0, h * 0.48, p.d / 2 + 0.03)));
      out.glow.push(part(sphere(0.05, 8, 6), '#FFFFFF', M(0, h * 0.6, p.d / 2 + 0.09)));
      break;
    }
    case 'ice': {
      out.clear.push(part(p.shape === 'round' ? puck(p.r, h, 0.2) : p.shape === 'poly' ? prism(p.poly, h, 0.12) : roundBox(p.w, h, p.d, 0.18), '#BFEFFF'));
      for (let i = 0; i < 8; i++) { const R = topRim(p) * 0.8; out.glow.push(part(sphere(0.035, 6, 5), '#FFFFFF', M((rnd() - 0.5) * R * 1.4, h * (0.3 + rnd() * 0.6), (rnd() - 0.5) * R * 1.4))); }
      break;
    }
    case 'rainbow': {
      const cols = ['#FF8FA3', '#FFC36B', '#FFF08A', '#9BE8A0', '#8FD3FF', '#C3A6FF'];
      const n = cols.length, hh = h / n;
      // 多邊形（愛心、星星、貝殼…）沒有 w、d，要用 prism 疊色層，不然 roundBox 會算出 NaN
      for (let i = 0; i < n; i++) {
        const edge = i === n - 1 || i === 0;
        const geo = p.shape === 'round' ? puck(p.r * (1 - i * 0.004), hh + 0.01, i === n - 1 ? 0.16 : 0.02, 40, i === 0 ? 0.1 : 0.01)
          : p.shape === 'poly' ? prism(p.poly, hh + 0.01, edge ? 0.05 : 0.015) : roundBox(p.w, hh + 0.01, p.d, edge ? 0.12 : 0.02);
        out.solid.push(part(geo, cols[i], M(0, i * hh, 0)));
      }
      break;
    }
    case 'portal': {
      Object.assign(out, buildKind(p, th, 'soft', rnd));
      out.portal = true;
      break;
    }
    case 'spin': {
      out.solid.push(part(cyl(0.22, 0.3, h - 0.3, 16), '#8C86A8'));
      out.spinTop = [part(roundBox(p.w, 0.34, p.d, 0.14), th.pal[(p.col + 1) % th.pal.length]), part(roundBox(p.w * 0.96, 0.02, 0.12, 0.01), '#FFFFFF', M(0, 0.33, 0))];
      out.spinH = h - 0.34;
      break;
    }
    case 'goal': {
      out.solid.push(part(puck(p.r, h, 0.2), '#FFF6E0'));
      const n = 16; for (let i = 0; i < n; i++) { const a = i / n * TAU; out.solid.push(part(roundBox(0.3, h * 0.96, 0.1, 0.03), i % 2 ? '#FF8FA3' : '#FFFFFF', M(Math.cos(a) * p.r * 0.985, 0.02, Math.sin(a) * p.r * 0.985, 0, -a + Math.PI / 2, 0))); }
      out.solid.push(part(cyl(0.04, 0.04, 1.6, 8), '#FFFFFF', M(-p.r * 0.7, h, -p.r * 0.55)));
      out.solid.push(part(prism([[0, 0], [0.7, 0.22], [0, 0.44]], 0.04, 0.01), '#FF5C8A', M(-p.r * 0.7, h + 1.58, -p.r * 0.55, Math.PI / 2, 0, 0)));
      out.glow.push(part(prism(E.polyPts('star', 0.4), 0.03, 0.005), '#FFD166', M(0, h + 0.002, 0)));
      break;
    }
    case 'hidden': case 'move': default:
      Object.assign(out, buildKind(p, th, 'soft', rnd));
  }
  return out;
}
function notePts(s) {   // 八分音符的輪廓（局部 x、z）
  const pts = []; for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; pts.push([Math.cos(a) * s * 0.42 - s * 0.2, Math.sin(a) * s * 0.3 + s * 0.6]); }
  return pts.concat([[s * 0.2, s * 0.55], [s * 0.2, -s * 0.8], [s * 0.62, -s * 0.5], [s * 0.6, -s * 0.36], [s * 0.3, -s * 0.52], [s * 0.3, s * 0.5]]).reverse();
}

// ───────── 角色 ─────────
export const SKINS = {
  bunny: { zh: '兔兔', body: '#FFF6F8', belly: '#FFFFFF', ear: '#FFC4D6', cheek: '#FFADC6' },
  cat: { zh: '黑貓', body: '#2E2A44', belly: '#3E3A58', ear: '#FF9EC7', cheek: '#FF7FAE', eye: '#FFD166' },
  bear: { zh: '小熊', body: '#D9A574', belly: '#F6DDBF', ear: '#C48A5A', cheek: '#FF9E9E' },
  jelly: { zh: '水母', body: '#FFB8E1', belly: '#FFD9F0', ear: '#B9E4FF', cheek: '#FF7FC0', clear: true },
  ghost: { zh: '小幽靈', body: '#F7F7FF', belly: '#FFFFFF', ear: '#E6E6FA', cheek: '#FFB3CC', clear: true },
  doll: { zh: '布偶', body: '#FFE3C4', belly: '#FFF2DF', ear: '#FF8FA3', cheek: '#FFA3A3' },
  chibi: { zh: '角色 Q 版', body: '#FFE6D5', belly: '#FFFFFF', ear: '#5B4C7A', cheek: '#FFADC6' }
};
function eyePair(parts, y, z, sep, r, col, hi) {
  [-1, 1].forEach((s) => {
    parts.push(part(sphere(r, 14, 10), col || '#2B2233', M(s * sep, y, z, 0, 0, 0, 0.9, 1.1, 0.55)));
    parts.push(part(sphere(r * 0.36, 8, 6), hi || '#FFFFFF', M(s * sep + r * 0.3, y + r * 0.35, z + r * 0.45)));
  });
}
function buildRunner(skin, o) {
  const S = SKINS[skin] || SKINS.bunny, tint = o.tint || null, parts = [], clear = [], ears = [], extra = [];
  const bc = tint ? tint.body : S.body;
  // 身體：一顆麻糬（頭身一體），臉朝 +z
  const prof = [[0, 0], [0.3, 0], [0.4, 0.06], [0.45, 0.2], [0.46, 0.36], [0.43, 0.52], [0.36, 0.66], [0.22, 0.76], [0, 0.79]];
  if (skin === 'ghost') {   // 小幽靈：下襬一圈波浪
    const g = new T.SphereGeometry(0.46, 40, 20); g.deleteAttribute('uv'); const P = g.attributes.position, v = new T.Vector3();
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); let y = v.y * 0.9 + 0.4; if (v.y < 0) { const k = -v.y / 0.46, a = Math.atan2(v.z, v.x); const rr = 0.46 + k * 0.06; const L = Math.hypot(v.x, v.z) || 1; v.x = v.x / L * Math.max(L, rr * Math.sqrt(Math.max(0, 1 - k * k * 0.3))); v.z = v.z / L * Math.max(L, rr * Math.sqrt(Math.max(0, 1 - k * k * 0.3))); y = 0.4 - k * 0.42 + Math.max(0, k - 0.55) * 0.12 * Math.sin(a * 7); } P.setXYZ(i, v.x, Math.max(0, y), v.z); }
    g.computeVertexNormals(); clear.push(part(g, bc));
  } else (S.clear ? clear : parts).push(part(lathe(prof, 32), bc));
  if (skin === 'jelly') { parts.push(part(sphere(0.3, 16, 12), S.belly, M(0, 0.34, 0, 0, 0, 0, 1, 0.9, 1))); }
  else parts.push(part(sphere(0.27, 18, 12), tint ? tint.belly : S.belly, M(0, 0.24, 0.3, 0, 0, 0, 1, 0.85, 0.55)));
  // 臉
  const eyeCol = S.eye ? S.eye : '#2B2233';
  if (skin === 'doll') { [-1, 1].forEach((s) => { parts.push(part(cyl(0.075, 0.075, 0.03, 14), '#3B2B3A', M(s * 0.15, 0.47, 0.425, Math.PI / 2, 0, 0))); parts.push(part(sphere(0.022, 6, 5), '#FFFFFF', M(s * 0.15 + 0.02, 0.49, 0.45))); }); }
  else eyePair(parts, 0.47, 0.415, 0.15, 0.078, eyeCol, '#FFFFFF');
  if (skin === 'cat') [-1, 1].forEach((s) => parts.push(part(sphere(0.032, 6, 5), '#2B2233', M(s * 0.15, 0.47, 0.452, 0, 0, 0, 0.5, 1.7, 0.5))));
  [-1, 1].forEach((s) => parts.push(part(sphere(0.065, 10, 8), S.cheek, M(s * 0.26, 0.38, 0.385, 0, s * 0.55, 0, 1.25, 0.72, 0.35))));
  parts.push(part(torus(0.045, 0.013, 10, 6, Math.PI), '#5A3A4A', M(0, 0.385, 0.452, 0, 0, Math.PI)));
  if (skin === 'bunny') parts.push(part(sphere(0.032, 8, 6), '#FF8FB0', M(0, 0.425, 0.452, 0, 0, 0, 1.3, 0.8, 0.7)));
  if (skin === 'bear') { parts.push(part(sphere(0.12, 12, 10), S.belly, M(0, 0.39, 0.41, 0, 0, 0, 1.2, 0.85, 0.5))); parts.push(part(sphere(0.042, 8, 6), '#3B2B2B', M(0, 0.425, 0.47, 0, 0, 0, 1.3, 0.9, 0.8))); }
  if (skin === 'cat') [-1, 1].forEach((s) => [0, 1].forEach((k) => parts.push(part(capsule(0.007, 0.16, 3), '#E8E0FF', M(s * 0.33, 0.38 + k * 0.04, 0.36, 0, -s * 0.5, Math.PI / 2 + s * (k ? 0.12 : -0.08))))));
  if (skin === 'doll') { for (let i = 0; i < 7; i++) parts.push(part(capsule(0.008, 0.04, 3), '#C98A8A', M(-0.02, 0.12 + i * 0.07, 0.455 - Math.abs(i - 3) * 0.012, 0, 0, Math.PI / 2))); parts.push(part(sphere(0.06, 8, 6), '#FF8FA3', M(-0.18, 0.74, 0.1))); parts.push(part(sphere(0.06, 8, 6), '#FF8FA3', M(-0.05, 0.76, 0.12))); }
  // 手（小圓球）
  [-1, 1].forEach((s) => parts.push(part(sphere(0.08, 10, 8), bc, M(s * 0.42, 0.22, 0.12, 0, 0, 0, 0.9, 0.8, 0.9))));
  // 耳朵／特徵（分開的網格才會晃）
  const earMesh = (geo, col, x, y, z, rz) => { const g = new T.Group(); g.position.set(x, y, z); g.rotation.z = rz; g.userData.base = rz; const m = merge([part(geo.g, col, geo.m)].concat(geo.inner ? [part(geo.inner, S.ear, geo.mi)] : [])); g.add(new T.Mesh(m)); ears.push(g); return g; };
  if (skin === 'bunny' || skin === 'doll') [-1, 1].forEach((s) => earMesh({ g: capsule(0.085, 0.36, 8), m: M(0, 0.24, 0, 0, 0, 0, 1, 1, 0.7), inner: capsule(0.045, 0.28, 6), mi: M(0, 0.24, 0.045, 0, 0, 0, 1, 1, 0.5) }, skin === 'doll' ? S.body : bc, s * 0.15, 0.68, -0.02, -s * 0.16));
  if (skin === 'cat') [-1, 1].forEach((s) => earMesh({ g: cone(0.13, 0.24, 4), m: M(0, 0, 0, 0, Math.PI / 4, 0), inner: cone(0.07, 0.15, 4), mi: M(0, 0.01, 0.05, 0, Math.PI / 4, 0) }, bc, s * 0.2, 0.62, 0, -s * 0.3));
  if (skin === 'bear') [-1, 1].forEach((s) => earMesh({ g: sphere(0.11, 12, 10), m: M(0, 0.04, 0, 0, 0, 0, 1, 1, 0.7), inner: sphere(0.06, 8, 6), mi: M(0, 0.04, 0.05, 0, 0, 0, 1, 1, 0.5) }, bc, s * 0.27, 0.64, 0, -s * 0.2));
  if (skin === 'chibi') { const hair = tint && tint.hair ? tint.hair : '#5B4C7A'; parts.push(part(sphere(0.47, 24, 14, 0, TAU, 0, Math.PI * 0.55), hair, M(0, 0.33, -0.03, -0.25, 0, 0, 1.02, 1.05, 1.02))); parts.push(part(sphere(0.12, 10, 8), hair, M(-0.3, 0.6, 0.18))); parts.push(part(sphere(0.12, 10, 8), hair, M(0.28, 0.62, 0.2))); }
  if (skin === 'jelly') for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3, x = Math.cos(a) * 0.28, z = Math.sin(a) * 0.28; const g = new T.Group(); g.position.set(x, 0.12, z); g.userData.base = 0; g.userData.ph = i; g.add(new T.Mesh(merge([part(capsule(0.035, 0.2, 5), S.ear, M(0, -0.12, 0))]))); extra.push(g); }
  if (skin === 'bunny') parts.push(part(sphere(0.1, 10, 8), '#FFFFFF', M(0, 0.18, -0.44)));
  if (skin === 'cat') parts.push(part(tube([[0, 0.12, -0.4], [0.1, 0.2, -0.58], [0.22, 0.42, -0.6], [0.2, 0.56, -0.5]], 0.045, 20, 6), bc));
  return { solid: merge(parts), clear: clear.length ? merge(clear) : null, ears, extra };
}

// ───────── 粒子 ─────────
class Pool {
  constructor(geo, mat, cap, billboard) {
    this.mesh = new T.InstancedMesh(geo, mat, cap); this.mesh.instanceMatrix.setUsage(DYN); this.mesh.count = 0; this.mesh.frustumCulled = false;
    this.mesh.setColorAt(0, new T.Color('#fff')); this.mesh.instanceColor.setUsage(DYN);
    this.cap = cap; this.items = []; this.bb = !!billboard; this.c = new T.Color(); this.m = new T.Matrix4(); this.q = new T.Quaternion(); this.e = new T.Euler(); this.v = new T.Vector3(); this.s = new T.Vector3();
  }
  add(o) { if (this.items.length >= this.cap) this.items.shift(); this.items.push(Object.assign({ age: 0, life: 1, size: 0.1, g: 0, drag: 0, spin: 0, rot: Math.random() * TAU, grow: 0, col: '#fff' }, o)); }
  update(dt, camQ) {
    const it = this.items; let n = 0;
    for (let i = 0; i < it.length; i++) {
      const p = it[i]; p.age += dt; if (p.age >= p.life) continue;
      p.vy -= p.g * dt; const d = Math.max(0, 1 - p.drag * dt); p.vx *= d; p.vy *= d; p.vz *= d;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt;
      const k = p.age / p.life, sc = p.size * (1 + p.grow * k) * (k < 0.15 ? k / 0.15 : 1 - Math.pow((k - 0.15) / 0.85, 2));
      if (this.bb) { this.e.set(0, 0, p.rot); this.q.setFromEuler(this.e); this.q.premultiply(camQ); } else { this.e.set(p.rot, p.rot * 0.7, p.rot * 0.3); this.q.setFromEuler(this.e); }
      this.v.set(p.x, p.y, p.z); this.s.set(sc * (p.sx || 1), sc * (p.sy || 1), sc * (p.sz || 1));
      this.m.compose(this.v, this.q, this.s); this.mesh.setMatrixAt(n, this.m); this.c.set(p.col); this.mesh.setColorAt(n, this.c); it[n++] = p;
    }
    it.length = n; this.mesh.count = n;
    if (n) { this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true; }
  }
  clear() { this.items.length = 0; this.mesh.count = 0; }
}

// Observe presentation intervals, not the capped simulation step. Pausing
// or returning from a background tab must not count as a run of slow frames.
export function qualityMonitor() {
  let previous = null, elapsed = 0, count = 0, slow = 0, severe = 0, smooth = 0;
  function reset() {
    previous = null;
    elapsed = count = slow = severe = smooth = 0;
  }
  function sample(now, active, level, reduced) {
    if (!active) { reset(); return; }
    const ms = previous === null ? 0 : now - previous;
    previous = now;
    if (ms <= 0) return;
    if (ms > 1500) { reset(); return; }
    // Software renderers may take several hundred ms per frame. Waiting
    // for 120 simulated frames can cost the whole first round.
    severe = ms >= 95 ? severe + 1 : 0;
    if (severe >= 6 && !reduced) {
      reset();
      return 'scale-down';
    }
    if (reduced) {
      smooth = ms <= 21 ? smooth + ms : 0;
      if (smooth >= 4000) { reset(); return 'scale-up'; }
      return;
    }
    elapsed += ms;
    count++;
    if (elapsed < 1000) return;
    slow = elapsed / count > 22 ? slow + 1 : 0;
    elapsed = count = 0;
    if (slow >= 3 && level !== 'low') {
      reset();
      return level === 'high' ? 'mid' : 'low';
    }
  }
  return { reset, sample };
}

// ───────── 場景 ─────────
// Use the context we already own. No new WebGL probe, renderer name in
// storage or network reporting. If the browser masks it, frame-time
// measurements still provide adaptive scaling.
export function softwareScene(gl) {
  try {
    const info=gl.getExtension('WEBGL_debug_renderer_info');
    return /swiftshader|llvmpipe|softpipe|software rasterizer|microsoft basic render/i.test(
      gl.getParameter(info?.UNMASKED_RENDERER_WEBGL || gl.RENDERER) || '');
  } catch { return false; }
}
export async function create(canvas, opts = {}) {
  const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || '');
  let quality = opts.quality && opts.quality !== 'auto' ? opts.quality : (mobile ? 'mid' : 'high');
  let auto = !opts.quality || opts.quality === 'auto', scaled = false;
  let reduce = !!opts.reduce;
  const renderer = new T.WebGLRenderer({ canvas, antialias: quality !== 'low', alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.keep });
  const software=softwareScene(renderer.getContext());
  if (auto && software) { quality='low'; scaled=true; }
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.NeutralToneMapping; renderer.toneMappingExposure = 1.04;
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = quality !== 'low'; renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  const hemi = new T.HemisphereLight('#ffffff', '#ffeedd', 1.0); scene.add(hemi);
  const key = new T.DirectionalLight('#ffffff', 2.4); key.castShadow = quality !== 'low';
  key.shadow.mapSize.set(quality === 'high' ? 2048 : 1024, quality === 'high' ? 2048 : 1024);
  Object.assign(key.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 80 });
  key.shadow.bias = -0.0005; key.shadow.normalBias = 0.03;
  scene.add(key, key.target);
  const fill = new T.DirectionalLight('#ffd6ea', 0.5); scene.add(fill, fill.target);
  let envTarget=null;
  function lighting(low) {
    if (low) {
      scene.environment=null;
      if (envTarget) { envTarget.dispose(); envTarget=null; }
      return;
    }
    if (envTarget) return;
    let pm,room;
    try {
      pm=new T.PMREMGenerator(renderer);
      room=new T.RoomEnvironment();
      envTarget=pm.fromScene(room,0.04);
      scene.environment=envTarget.texture;
      scene.environmentIntensity=0.32;
    } catch { /* Ambient and directional lights remain available. */ }
    finally { room?.dispose?.(); pm?.dispose(); }
  }
  lighting(quality==='low');
  scene.fog = new T.Fog('#ffffff', 52, 92);

  // 地面：主題色＋點點花紋，霧把遠處融進背景
  const groundMat = new T.MeshStandardMaterial({ color: '#ffffff', roughness: 1, metalness: 0 });
  const ground = new T.Mesh(new T.PlaneGeometry(600, 600), groundMat); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

  // 材質
  const MAT = {};
  function makeMats(look) {
    Object.values(MAT).forEach((m) => m && m.dispose && m.dispose());
    const P = look === 'jelly' ? new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.18, sheen: 0.4, sheenColor: new T.Color('#ffffff') })
      : look === 'clay' ? new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 })
        : look === 'glass' ? new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.12, metalness: 0, clearcoat: 1, transparent: true, opacity: 0.8 })
          : new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0 });
    MAT.solid = P;
    MAT.glow = new T.MeshBasicMaterial({ vertexColors: true });
    MAT.clear = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.15, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.1, transparent: true, opacity: 0.72, depthWrite: false });
    MAT.char = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.3, sheen: 0.5, sheenColor: new T.Color('#ffffff') });
    MAT.charClear = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.2, metalness: 0, clearcoat: 1, transparent: true, opacity: 0.78, depthWrite: false });
    MAT.shadow = new T.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.16, depthWrite: false });
    MAT.rail = new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.45, depthWrite: false });
  }
  let lookId = opts.look || 'soft'; makeMats(lookId);

  // 粒子
  const starG = prism(E.polyPts('star', 0.5), 0.12, 0.03); starG.center();
  const noteG = prism(notePts(0.5), 0.06, 0.01); noteG.center(); noteG.rotateX(Math.PI / 2);
  const heartG = prism(E.polyPts('heart', 0.5), 0.1, 0.02); heartG.center(); heartG.rotateX(Math.PI / 2);
  const petalG = sphere(0.5, 8, 6); petalG.scale(1, 0.22, 0.62);
  const POOL = {
    puff: new Pool(sphere(0.5, 10, 8), new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 }), 80),
    spark: new Pool(starG, new T.MeshBasicMaterial({ color: '#ffffff' }), 120),
    note: new Pool(noteG, new T.MeshBasicMaterial({ color: '#ffffff', side: T.DoubleSide }), 40, true),
    heart: new Pool(heartG, new T.MeshBasicMaterial({ color: '#ffffff', side: T.DoubleSide }), 40, true),
    petal: new Pool(petalG, new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 }), 120),
    bubble: new Pool(sphere(0.5, 12, 8), new T.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.05, transparent: true, opacity: 0.5, clearcoat: 1, depthWrite: false }), 100),
    crumb: new Pool((() => { const g = new T.BoxGeometry(1, 1, 1); g.deleteAttribute('uv'); return g; })(), new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 }), 80),
    ring: new Pool((() => { const g = torus(0.5, 0.05, 40, 6); g.rotateX(Math.PI / 2); return g; })(), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, depthWrite: false }), 16)
  };
  Object.values(POOL).forEach((p) => scene.add(p.mesh));

  // 落點提示（休閒模式、角色技能）：地上一個發亮的小圈
  const guideM = new T.Mesh((() => { const g = new T.RingGeometry(0.16, 0.26, 28); g.rotateX(-Math.PI / 2); return g; })(), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false }));
  const guideDot = new T.Mesh((() => { const g = new T.CircleGeometry(0.07, 16); g.rotateX(-Math.PI / 2); return g; })(), guideM.material);
  guideM.add(guideDot); guideM.visible = false; guideM.renderOrder = 5; scene.add(guideM);
  function guide(on, x, y, z, ok) { guideM.visible = !!on; if (!on) return; guideM.position.set(x, y + 0.03, z); guideM.material.color.set(ok === false ? '#FF8FA3' : '#ffffff'); const k = 1 + Math.sin(tNow * 8) * 0.08; guideM.scale.set(k, 1, k); }
  function reveal(tr, i, a) {   // 隱藏平台：蓄力時慢慢浮現（只有透明／深度設定改變時才要重新編譯材質）
    const v = platOf(tr, i); if (!v || !v.hidden) return;
    const m = v.hidden, op = clamp(a, 0.12, 1), tp = op < 0.999, dw = op > 0.95;
    m.opacity = op; if (m.transparent !== tp || m.depthWrite !== dw) { m.transparent = tp; m.depthWrite = dw; m.needsUpdate = true; }
  }

  // 相機（一個或兩個視窗）
  const views = [mkView(), mkView()];
  let nViews = 1;
  function mkView() { const c = new T.OrthographicCamera(-5, 5, 5, -5, 0.1, 200); return { cam: c, tx: 0, tz: 0, tvx: 0, tvz: 0, zoomV: 14, zoomT: 14, ready: false, rect: [0, 0, 1, 1], ax: 0, az: 0, bx: 0, bz: 0, ext: 1.4 }; }
  const CAM_DIR = new T.Vector3(1, 1.22, 1).normalize();

  // 狀態
  let theme = THEME.sweet, themeId = 'sweet';
  const tracks = [];          // { tr, plats: Map(idx → vis) , decor: Map }
  const runners = new Set();
  let W = 1, H = 1, disposed = false;
  const amb = { pool: null, kind: '' };
  let tNow = 0;

  function setTheme(id) {
    theme = THEME[id] || THEME.sweet; themeId = THEME[id] ? id : 'sweet';
    hemi.color.set(theme.sky); hemi.groundColor.set(theme.gnd); key.color.set(theme.key); fill.color.set(theme.fill);
    const dark = id === 'star' || id === 'neon' || id === 'cat';
    hemi.intensity = dark ? 0.95 : 1.0; key.intensity = dark ? 1.9 : 2.5; fill.intensity = dark ? 0.7 : 0.4;
    renderer.setClearColor(theme.fog, 1);
    scene.fog.color.set(theme.fog);
    groundMat.color.set('#ffffff');
    if (groundMat.map) groundMat.map.dispose();
    groundMat.map = groundTex(theme); groundMat.needsUpdate = true;
  }
  function groundTex(th) {
    const t = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = th.ground; g.fillRect(0, 0, w, h);
      const id = themeId, dot = th.dots;
      g.globalAlpha = id === 'star' || id === 'cat' || id === 'neon' ? 0.5 : 0.55;
      if (id === 'neon') { g.strokeStyle = dot; g.lineWidth = 3; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.stroke(); g.beginPath(); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke(); } }
      else if (id === 'sea') { g.strokeStyle = dot; g.lineWidth = 4; for (let k = 0; k < 4; k++) { g.beginPath(); for (let x = 0; x <= w; x += 8) g.lineTo(x, 32 + k * 64 + Math.sin(x / 20 + k) * 6); g.stroke(); } }
      else if (id === 'sakura') { g.fillStyle = '#FFE3EC'; for (let k = 0; k < 18; k++) { g.beginPath(); g.ellipse((k * 53) % w, (k * 97) % h, 9, 5, k, 0, TAU); g.fill(); } }
      else if (id === 'star' || id === 'cat') { g.fillStyle = dot; for (let k = 0; k < 26; k++) { g.globalAlpha = 0.25 + (k % 4) * 0.15; g.beginPath(); g.arc((k * 67) % w, (k * 131 + (k % 3) * 40) % h, 1.5 + (k % 3), 0, TAU); g.fill(); } }
      else { g.fillStyle = dot; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.beginPath(); g.arc(x * 64 + (y % 2) * 32 + 16, y * 64 + 32, 9, 0, TAU); g.fill(); } }
      g.globalAlpha = 1;
    });
    t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(70, 70); t.anisotropy = 4;
    return t;
  }
  // ───────── 平台 ─────────
  function addTrack(tr) { const o = { tr, plats: new Map(), decor: new Map() }; tracks.push(o); return o; }
  function findTrack(tr) { return tracks.find((x) => x.tr === tr) || addTrack(tr); }
  function clearTracks() { tracks.forEach((o) => { o.plats.forEach((v) => dropPlat(v)); o.decor.forEach((d) => dropDecor(d)); }); tracks.length = 0; }
  function platVis(o, i) {
    const p = E.plat(o.tr, i); if (!p) return null;
    const th = THEME[p.theme] || theme, rnd = E.rng((o.tr.seed ^ (i * 2654435761)) >>> 0);
    const parts = p.special && p.special !== 'hidden' && p.special !== 'move' && p.special !== 'rainbow' && p.special !== 'ice' && p.special !== 'portal' ? buildSpecial(p, th, rnd) : (p.special === 'rainbow' || p.special === 'ice' || p.special === 'portal' ? buildSpecial(p, th, rnd) : buildKind(p, th, lookId, rnd));
    const g = new T.Group(), sq = new T.Group(); g.add(sq);
    const hiddenMat = p.special === 'hidden' ? MAT.solid.clone() : null; if (hiddenMat) { hiddenMat.transparent = true; hiddenMat.opacity = 0.12; hiddenMat.depthWrite = false; }
    const addMesh = (list, mat, parent) => { if (!list || !list.length) return null; const m = new T.Mesh(merge(list), mat); m.castShadow = mat !== MAT.glow && !(mat === MAT.clear); m.receiveShadow = true; (parent || sq).add(m); return m; };
    addMesh(parts.solid, hiddenMat || MAT.solid); addMesh(parts.glow, MAT.glow); addMesh(parts.clear, MAT.clear);
    const vis = { i, p, g, sq, q: 0, qv: 0, hidden: hiddenMat, extra: {} };
    if (parts.coil) { const c = new T.Mesh(merge([parts.coil]), MAT.solid); c.castShadow = true; sq.add(c); vis.extra.coil = c; const pad = new T.Mesh(merge(parts.pad), MAT.solid); pad.castShadow = true; pad.position.y = p.h - 0.26; sq.add(pad); vis.extra.pad = pad; }
    if (parts.spinTop) { const top = new T.Group(); top.position.y = parts.spinH; const m = new T.Mesh(merge(parts.spinTop), MAT.solid); m.castShadow = true; m.receiveShadow = true; top.add(m); sq.add(top); vis.extra.spin = top; }
    if (parts.portal) {
      const tex = canvasTex(128, 128, (c, w, h) => { const gr = c.createRadialGradient(64, 64, 4, 64, 64, 64); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.4, '#C3A6FF'); gr.addColorStop(0.8, '#7FD3FF'); gr.addColorStop(1, 'rgba(127,211,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 5; c.beginPath(); for (let a = 0; a < TAU * 3; a += 0.1) { const r = a * 3.2; c.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } c.stroke(); });
      const disc = new T.Mesh(new T.CircleGeometry(topRim(p) * 0.78, 40), new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      disc.rotation.x = -Math.PI / 2; disc.position.y = p.h + 0.02; sq.add(disc); vis.extra.portal = disc;
    }
    if (p.special === 'move') {   // 地上畫出來回的軌道
      const L = p.amp * 2 + 0.4, rail = new T.Mesh(new T.CapsuleGeometry(0.06, L, 4, 8), MAT.rail);
      rail.rotation.set(Math.PI / 2, 0, p.ax ? Math.PI / 2 : 0); rail.position.set(p.x, 0.03, p.z); scene.add(rail); vis.extra.rail = rail;
    }
    platformShadow(vis);
    g.position.set(p.x, 0, p.z);
    g.scale.setScalar(0.001); vis.born = -1;
    scene.add(g);
    return vis;
  }
  function platformShadow(v) {
    const low = quality === 'low';
    if (low && !v.extra.shadow) {
      const sh = new T.Mesh(new T.CircleGeometry(topRim(v.p) * 1.05, 24), MAT.shadow);
      sh.rotation.x = -Math.PI / 2; sh.position.set(0.25, 0.01, 0.15);
      v.extra.shadow = sh;
      v.g.add(sh);
    }
    if (v.extra.shadow) v.extra.shadow.visible = low;
  }
  function dropPlat(v) {
    scene.remove(v.g); v.g.traverse((m) => { if (m.geometry) m.geometry.dispose(); if (m.material && m.material !== MAT.solid && m.material !== MAT.glow && m.material !== MAT.clear && m.material !== MAT.shadow) { if (m.material.map) m.material.map.dispose(); m.material.dispose(); } });
    if (v.extra.rail) { scene.remove(v.extra.rail); v.extra.rail.geometry.dispose(); }
  }
  /** 只留 from～to 之間的平台（其他的拿掉），新出現的平台從天上掉下來 */
  function sync(tr, from, to) {
    const o = findTrack(tr);
    o.plats.forEach((v, i) => { if (i < from || i > to) { dropPlat(v); o.plats.delete(i); } });
    for (let i = Math.max(0, from); i <= to; i++) if (!o.plats.has(i)) { const v = platVis(o, i); if (!v) break; o.plats.set(i, v); }
    o.decor.forEach((d, i) => { if (i < from - 2 || i > to + 2) { dropDecor(d); o.decor.delete(i); } });
    if (quality !== 'low') for (let i = Math.max(0, from - 1); i <= to + 1; i++) if (!o.decor.has(i) && E.plat(tr, i)) o.decor.set(i, makeDecor(o.tr, i));
  }
  function platOf(tr, i) { const o = tracks.find((x) => x.tr === tr); return o ? o.plats.get(i) : null; }
  function topY(tr, i) { const v = platOf(tr, i); const p = E.plat(tr, i); if (!p) return 0; return p.h * (v ? v.sq.scale.y * v.g.scale.y : 1); }
  function kick(tr, i, imp) { const v = platOf(tr, i); if (v) v.qv += imp; }

  // ───────── 裝飾（路線兩旁，不擋路） ─────────
  const decoMat = () => MAT.solid;
  function makeDecor(tr, i) {
    const p = E.plat(tr, i), rnd = E.rng((tr.seed * 31 + i * 7919) >>> 0), th = THEME[p.theme] || theme, list = [];
    const n = rnd() < 0.7 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      // 往鏡頭這一側（+）的裝飾會擋到平台：那一側只放矮的，而且放遠一點
      const side = k === 0 ? -1 : 1, near = side > 0, d = (near ? 4.2 : 3.2) + rnd() * 3.2;
      // 跟路線垂直的方向（往畫面左右兩旁）
      const lx = (p.dir === 'x' ? 0 : 1) * side * d, lz = (p.dir === 'x' ? 1 : 0) * side * d;
      const x = p.x + lx * 1, z = p.z + lz * 1;
      const parts = [], glow = [];
      switch (p.theme) {
        case 'sweet': {
          if (rnd() < 0.5 && !near) { parts.push(part(cyl(0.05, 0.05, 1.3, 8), '#FFFFFF')); parts.push(part(cyl(0.42, 0.42, 0.12, 24), th.pal[Math.floor(rnd() * 4)], M(0, 1.5, 0, Math.PI / 2, 0, 0))); parts.push(part(torus(0.3, 0.05, 24, 6), '#FFFFFF', M(0, 1.5, 0.07))); }
          else { parts.push(part(sphere(0.35, 14, 10), th.pal[Math.floor(rnd() * 6)], M(0, 0.32, 0))); parts.push(part(cone(0.16, 0.25, 6), th.pal[Math.floor(rnd() * 6)], M(0.36, 0.2, 0, 0, 0, -Math.PI / 2))); parts.push(part(cone(0.16, 0.25, 6), th.pal[Math.floor(rnd() * 6)], M(-0.36, 0.45, 0, 0, 0, Math.PI / 2))); }
          break;
        }
        case 'star': { const s = 0.3 + rnd() * 0.3; glow.push(part(prism(E.polyPts('star', s), 0.08, 0.02), rnd() < 0.5 ? '#FFF2B3' : '#FFD6F0', M(0, near ? 0.4 : 1.2 + rnd() * 2.2, 0, Math.PI / 2, rnd() * 3, 0))); if (rnd() < 0.5) parts.push(part(sphere(0.5, 14, 10), '#F4F1FF', M(0, 0.2, 0, 0, 0, 0, 1.6, 0.6, 1))); break; }
        case 'neon': { const bh = near ? 0.4 + rnd() * 0.4 : 1.5 + rnd() * 3; parts.push(part(roundBox(1.4, bh, 1.4, 0.08), th.pal[Math.floor(rnd() * 6)])); for (let w = 0; w < 4; w++) if (rnd() < 0.6) glow.push(part(roundBox(0.25, 0.25, 0.02, 0.01), th.acc[Math.floor(rnd() * 4)], M(-0.35 + (w % 2) * 0.7, bh * (0.3 + Math.floor(w / 2) * 0.35), 0.71))); break; }
        case 'sakura': { if (near) { for (let b = 0; b < 3; b++) parts.push(part(sphere(0.22 + rnd() * 0.12, 10, 8), b % 2 ? '#A8C98A' : '#BFD9A0', M((rnd() - 0.5) * 0.6, 0.12, (rnd() - 0.5) * 0.6, 0, 0, 0, 1, 0.7, 1))); break; } parts.push(part(cyl(0.12, 0.18, 1.1, 8), '#8E6B53')); for (let b = 0; b < 4; b++) parts.push(part(sphere(0.55 + rnd() * 0.2, 12, 10), b % 2 ? '#FFC3D6' : '#FFD6E2', M((rnd() - 0.5) * 0.7, 1.3 + rnd() * 0.4, (rnd() - 0.5) * 0.7))); break; }
        case 'cat': { if (rnd() < 0.5 || near) { parts.push(part(cyl(0.12, 0.12, 0.5, 10), '#FFF2D6')); glow.push(part(sphere(0.07, 8, 6), '#FFD166', M(0, 0.6, 0, 0, 0, 0, 0.8, 1.4, 0.8))); } else { parts.push(part(roundBox(0.7, 0.18, 0.5, 0.04), th.pal[1 + Math.floor(rnd() * 3)], M(0, 1.4 + rnd(), 0, 0.3, rnd() * 3, 0.2))); } break; }
        case 'sea': { const sh = near ? 0.45 : 1; for (let s = 0; s < 3; s++) parts.push(part(tube([[s * 0.15, 0, 0], [s * 0.15 + 0.12, 0.5 * sh, 0.05], [s * 0.15 - 0.08, 1.0 * sh, 0], [s * 0.15 + 0.06, (1.4 + rnd() * 0.5) * sh, 0.05]], 0.05, 16, 5), s % 2 ? '#5FC98A' : '#7FDDA0')); if (rnd() < 0.5) parts.push(part(sphere(0.3, 12, 8), '#FFC3A8', M(0.6, 0.12, 0.2, 0, 0, 0, 1, 0.5, 1))); break; }
      }
      const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = rnd() * TAU;
      if (parts.length) { const m = new T.Mesh(merge(parts), decoMat()); m.castShadow = true; m.receiveShadow = true; g.add(m); }
      if (glow.length) g.add(new T.Mesh(merge(glow), MAT.glow));
      g.userData.bob = p.theme === 'star' || p.theme === 'cat' ? rnd() * TAU : null;
      scene.add(g); list.push(g);
    }
    return list;
  }
  function dropDecor(list) { list.forEach((g) => { scene.remove(g); g.traverse((m) => { if (m.geometry) m.geometry.dispose(); }); }); }

  // ───────── 角色 ─────────
  function addRunner(o) {
    const built = buildRunner(o.skin || 'bunny', o);
    const root = new T.Group(), spin = new T.Group(), sq = new T.Group(), face = new T.Group();
    root.add(spin); spin.add(sq); sq.add(face);
    const bodyM = new T.Mesh(built.solid, MAT.char); bodyM.castShadow = true; face.add(bodyM);
    if (built.clear) { const c = new T.Mesh(built.clear, MAT.charClear); face.add(c); }
    built.ears.forEach((e) => { e.children[0].material = (o.skin === 'jelly' || o.skin === 'ghost') ? MAT.charClear : MAT.char; e.children[0].castShadow = true; face.add(e); });
    built.extra.forEach((e) => { e.children[0].material = MAT.charClear; face.add(e); });
    let badge = null;
    if (o.avatar) {
      badge = new T.Mesh(new T.CircleGeometry(0.17, 28), new T.MeshBasicMaterial({ color: '#ffffff' }));
      badge.position.set(0, 0.2, 0.47); face.add(badge);
      const ring = new T.Mesh(new T.RingGeometry(0.17, 0.2, 28), new T.MeshBasicMaterial({ color: '#ffffff' })); ring.position.set(0, 0.2, 0.468); face.add(ring);
      // 頭像畫進圓形畫布再當貼圖（這個精簡版 three 沒有 TextureLoader）；跨網域又沒有開放的圖片載不進來就留白
      try {
        const img = new Image(); if (!/^data:|^blob:/.test(o.avatar)) img.crossOrigin = 'anonymous';
        img.onload = () => { if (disposed) return; const tx = canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h); c.save(); c.beginPath(); c.arc(w / 2, h / 2, w / 2, 0, TAU); c.clip(); const s = Math.max(w / img.width, h / img.height); c.drawImage(img, (w - img.width * s) / 2, (h - img.height * s) / 2, img.width * s, img.height * s); c.restore(); }); badge.material.map = tx; badge.material.needsUpdate = true; };
        img.src = o.avatar;
      } catch (e) { /* 沒有頭像就留白 */ }
    }
    root.scale.setScalar(o.scale || 1.38);
    scene.add(root);
    const R = {
      o, root, spin, sq, face, ears: built.ears, extra: built.extra, blob: null, tr: o.track,
      idx: 0, rel: { x: 0, z: 0 }, mode: 'stand', q: 0, qv: 0, charge: 0, yaw: Math.PI / 4, yawT: Math.PI / 4, seq: null, pos: new T.Vector3(), down: null, earV: 0, earA: 0, alpha: 1,
      ofs: { x: 0, z: 0 }, ofsV: { x: 0, z: 0 }, ofsA: null,   // 兩隻站在同一個平台上時，畫面上往旁邊讓一點（不影響規則）
      setOffset(x, z) { this.ofs = { x: x || 0, z: z || 0 }; },
      stand(idx, rel) { this.idx = idx; this.rel = rel || { x: 0, z: 0 }; this.mode = 'stand'; this.seq = null; this.down = null; },
      setCharge(k) { this.charge = clamp(k, 0, 1); },
      play(res) { this.seq = plan(res); this.mode = 'seq'; this.charge = 0; this.qv -= 5.5; this.q = Math.min(this.q, 0.2); kick(this.tr, this.idx, 3.2); this.ofsA = { x: this.ofsV.x, z: this.ofsV.z }; this.ofs = { x: 0, z: 0 }; },
      respawn(idx, t) { this.stand(idx, { x: 0, z: 0 }); this.drop = { t0: t, h: 6 }; },
      remove() { scene.remove(root); if (this.blob) { scene.remove(this.blob); this.blob.geometry.dispose(); } runners.delete(this); root.traverse((m) => { if (m.geometry) m.geometry.dispose(); if (m.material && m.material.map) m.material.map.dispose(); }); },
      setVisible(v) { root.visible = v; if (this.blob) this.blob.visible = v && quality === 'low'; }
    };
    runners.add(R);
    runnerShadow(R);
    return R;
  }
  function runnerShadow(R) {
    const low = quality === 'low';
    if (low && !R.blob) {
      R.blob = new T.Mesh(new T.CircleGeometry(0.38, 20), MAT.shadow);
      R.blob.rotation.x = -Math.PI / 2;
      scene.add(R.blob);
    }
    if (R.blob) R.blob.visible = low && R.root.visible;
  }
  /** 把一個跳躍結果拆成照時間播放的片段 */
  function plan(res) {
    const segs = [];
    let r = res;
    for (let guard = 0; r && guard < 8; guard++) {
      segs.push({ k: 'air', a: r.t0, b: r.t1, r });
      if (r.kind === 'land') {
        if (r.slide) segs.push({ k: 'slide', a: r.t1, b: r.t1 + 0.32, r });
        if (r.chain) { segs.push({ k: 'spring', a: r.t1, b: r.chain.t0, r }); r = r.chain; continue; }
      } else if (r.kind === 'edge' || r.kind === 'slip') {
        const ta = r.slide ? r.t1 + 0.3 : r.t1;
        if (r.slide) segs.push({ k: 'slide', a: r.t1, b: ta, r });
        segs.push({ k: 'tip', a: ta, b: ta + 0.3, r });
        segs.push({ k: 'drop', a: ta + 0.3, b: ta + 0.66, r });
      }
      break;
    }
    return { segs, last: r, end: segs[segs.length - 1].b };
  }
  function styleRot(style, s, dir) {   // 空中的花式（s：0～1）
    const e = ease(s);
    switch (style) {
      case 'flip': return [e * TAU, 0];
      case 'backflip': return [-e * TAU, 0];
      case 'spin': return [0, e * TAU];
      case 'float': return [Math.sin(s * Math.PI) * 0.25, 0];
      case 'wobble': return [Math.sin(s * TAU * 2) * 0.3, Math.sin(s * TAU) * 0.4];
      case 'stiff': return [0, 0];
      default: return [Math.sin(s * Math.PI) * 0.35, 0];
    }
  }
  const _v = new T.Vector3(), _ax = new T.Vector3(), _qq = new T.Quaternion();
  function updRunner(R, t, dt) {
    const tr = R.tr, root = R.root;
    let x = 0, y = 0, z = 0, flip = 0, turn = 0, tilt = null, lying = 0, sqT = 0;
    if (R.mode === 'seq' && R.seq) {
      const S = R.seq;
      let seg = null; for (const sg of S.segs) if (t < sg.b) { seg = sg; break; }
      if (!seg) {
        const r = S.last;
        R.ofsV = { x: 0, z: 0 }; R.ofsA = null;
        if (r.kind === 'land' || r.kind === 'stay') { R.stand(r.idx, r.rel); R.qv += r.kind === 'land' ? 6 : 4; }
        else { R.mode = 'down'; const pt = r.kind === 'fall' ? r.to : edgeOut(r, 1); R.down = { x: pt.x, z: pt.z, t: t, dir: r.dir }; R.qv += 7; }
      } else {
        const r = seg.r, s = clamp((t - seg.a) / Math.max(1e-3, seg.b - seg.a), 0, 1);
        if (seg.k === 'air') {
          const y0 = r.from.y * 1, y1 = r.kind === 'fall' ? 0.0 : r.top1;
          x = lerp(r.from.x, r.to.x, s); z = lerp(r.from.z, r.to.z, s);
          y = lerp(y0, y1, s) + 4 * E.apex(r.p) * s * (1 - s) * (r.chain || seg.r.p === 0 ? 1 : 1);
          if (r.kind === 'land' || r.kind === 'stay') { const vis = platOf(tr, r.idx); if (vis && s > 0.85) y = Math.max(y, lerp(y, topY(tr, r.idx), (s - 0.85) / 0.15)); }
          if (R.ofsA && seg === S.segs[0]) { const k = 1 - ease(s); x += R.ofsA.x * k; z += R.ofsA.z * k; }
          const st = styleRot(R.o.style, s, r.dir); flip = st[0]; turn = st[1];
          sqT = s < 0.3 ? -0.18 * (1 - s / 0.3) : 0;
          R.yawT = faceYaw(r.dir);
          if (seg.b - t < dt * 1.5 && !seg.kicked) { seg.kicked = true; if (r.kind === 'land' || r.kind === 'stay') kick(tr, r.idx, -2.2); }
        } else if (seg.k === 'slide') {
          const a = r.to, b = r.slide; const e2 = 1 - Math.pow(1 - s, 2);
          x = lerp(a.x, b.x, e2); z = lerp(a.z, b.z, e2); y = topY(tr, r.kind === 'land' ? r.idx : r.idx + 1);
        } else if (seg.k === 'spring') {
          const w = E.where(tr, { idx: r.idx, rel: r.rel }, t); x = w.x; z = w.z;
          const vis = platOf(tr, r.idx), comp = Math.sin(s * Math.PI) * 0.35;
          if (vis && vis.extra.coil) { vis.extra.coil.scale.y = 1 - comp; vis.extra.pad.position.y = (r.top1 - 0.26) - (r.top1 - 0.48) * comp; }
          y = r.top1 - (r.top1 - 0.48) * comp; sqT = comp * 1.2;
        } else if (seg.k === 'tip') {
          const pt = r.slide && r.kind === 'slip' ? r.slide : r.edge; const out = edgeOut(r, s * 0.5);
          x = out.x; z = out.z; y = r.top1 - s * 0.15;
          tilt = { dir: r.dir, a: s * 1.2 * (r.short ? -1 : 1) }; void pt;
        } else if (seg.k === 'drop') {
          const out = edgeOut(r, 0.5 + s * 0.5); x = out.x; z = out.z; y = r.top1 * (1 - s * s); tilt = { dir: r.dir, a: (1.2 + s * 0.4) * (r.short ? -1 : 1) };
        }
      }
    }
    if (R.mode === 'stand') {
      const p = E.plat(tr, R.idx); if (!p) return;
      const w = E.where(tr, R, t); x = w.x; z = w.z; y = topY(tr, R.idx);
      const ka = Math.min(1, dt * 7); R.ofsV.x += (R.ofs.x - R.ofsV.x) * ka; R.ofsV.z += (R.ofs.z - R.ofsV.z) * ka; x += R.ofsV.x; z += R.ofsV.z;
      sqT = R.charge * 0.46;
      const nx = E.plat(tr, R.idx + 1); if (nx) { const dx = nx.x - x, dz = nx.z - z, L = Math.hypot(dx, dz) || 1; R.yawT = faceYaw({ x: dx / L, z: dz / L }); }
      if (R.drop) { const k = clamp((t - R.drop.t0) / 0.45, 0, 1); y += R.drop.h * (1 - k * k); if (k >= 1) { R.drop = null; R.qv += 6; } }
      const vis = platOf(tr, R.idx); if (vis && R.charge > 0) vis.q = Math.max(vis.q, R.charge * 0.22);
    }
    if (R.mode === 'down' && R.down) { x = R.down.x; z = R.down.z; y = 0; lying = 1; }
    // 果凍彈簧：q＞0 壓扁、q＜0 拉長
    const kS = 210, cS = 13; R.qv += (-(R.q - sqT) * kS - R.qv * cS) * dt; R.q += R.qv * dt; R.q = clamp(R.q, -0.45, 0.6);
    const sy = 1 - R.q, sxz = 1 + R.q * 0.55;
    R.sq.scale.set(sxz, sy, sxz);
    R.yaw += angDiff(R.yaw, R.yawT) * Math.min(1, dt * 10);
    R.face.rotation.y = R.yaw;
    root.position.set(x, y, z);
    // 翻轉：繞著跟跳躍方向垂直的水平軸
    R.spin.quaternion.identity();
    if (flip || turn) {
      const d = R.seq ? R.seq.segs[0].r.dir : { x: 0, z: -1 };
      _ax.set(d.z, 0, -d.x).normalize(); _qq.setFromAxisAngle(_ax, -flip); R.spin.quaternion.multiply(_qq);
      if (turn) { _qq.setFromAxisAngle(_v.set(0, 1, 0), turn); R.spin.quaternion.multiply(_qq); }
      R.spin.position.y = 0.4; R.sq.position.y = -0.4;
    } else { R.spin.position.y = 0; R.sq.position.y = 0; }
    if (tilt) { _ax.set(tilt.dir.z, 0, -tilt.dir.x).normalize(); _qq.setFromAxisAngle(_ax, -tilt.a); R.spin.quaternion.multiply(_qq); }
    if (lying) { const d = R.down.dir || { x: 0, z: -1 }; _ax.set(d.z, 0, -d.x).normalize(); _qq.setFromAxisAngle(_ax, -Math.PI / 2 * 0.92); R.spin.quaternion.multiply(_qq); R.spin.position.y = 0.3; R.sq.position.y = -0.3; root.position.y = 0.02; }
    // 耳朵：跟著上下速度晃（次要動作）
    R.earA += (-R.earA * 120 - R.earV * 9 + R.qv * 4) * dt; R.earV += R.earA * dt; R.earV = clamp(R.earV, -1.2, 1.2);
    R.ears.forEach((e, i) => { e.rotation.x = clamp(R.earV * 0.6, -0.7, 0.7); e.rotation.z = e.userData.base * (1 + R.q * 0.8); });
    R.extra.forEach((e) => { e.rotation.x = Math.sin(t * 4 + e.userData.ph) * 0.3; e.rotation.z = Math.cos(t * 3 + e.userData.ph) * 0.2; });
    if (R.blob) { R.blob.position.set(x + 0.08, R.mode === 'down' ? 0.02 : Math.max(0.02, (R.mode === 'stand' ? y : 0) + 0.01), z + 0.05); R.blob.scale.setScalar(R.mode === 'stand' ? 1 : 0.7); }
    R.pos.set(x, y, z);
  }
  function edgeOut(r, k) { const pt = r.kind === 'slip' && r.slide ? r.slide : r.edge || r.to; return { x: pt.x + r.dir.x * 0.4 * k * (r.short ? -1 : 1), z: pt.z + r.dir.z * 0.4 * k * (r.short ? -1 : 1) }; }
  // 臉：朝著鏡頭，往下一跳的方向轉一點
  function faceYaw(d) { const cam = Math.PI / 4, j = Math.atan2(d.x, d.z); return cam + clamp(angDiff(cam, j), -0.75, 0.75) * 0.5; }
  function angDiff(a, b) { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }

  // ───────── 特效 ─────────
  const MATERIAL_FX = { sweet: 'crumb', star: 'spark', neon: 'spark', sakura: 'petal', cat: 'spark', sea: 'bubble' };
  const fx = {
    land(x, y, z, th, strong) {
      const T2 = THEME[th] || theme, n = reduce ? 5 : 10;
      for (let i = 0; i < n; i++) { const a = i / n * TAU + Math.random() * 0.4, sp = 1.4 + Math.random() * 1.2; POOL.puff.add({ x: x + Math.cos(a) * 0.25, y: y + 0.08, z: z + Math.sin(a) * 0.25, vx: Math.cos(a) * sp, vy: 0.4 + Math.random() * 0.6, vz: Math.sin(a) * sp, drag: 4.5, life: 0.55 + Math.random() * 0.25, size: 0.18 + Math.random() * 0.12, col: '#ffffff' }); }
      const k = MATERIAL_FX[th] || 'spark', pool = POOL[k];
      for (let i = 0; i < (strong ? 12 : 6); i++) { const a = Math.random() * TAU, sp = 1 + Math.random() * 2; pool.add({ x, y: y + 0.1, z, vx: Math.cos(a) * sp, vy: 2 + Math.random() * 2.5, vz: Math.sin(a) * sp, g: k === 'bubble' ? -1.5 : 9, drag: 1, life: 0.7 + Math.random() * 0.4, size: k === 'crumb' ? 0.07 : k === 'bubble' ? 0.12 : 0.14, spin: 6, col: T2.acc[Math.floor(Math.random() * 3)] === '#FFFFFF' ? T2.pal[Math.floor(Math.random() * 4)] : (k === 'spark' ? T2.acc[Math.floor(Math.random() * 2)] : T2.pal[Math.floor(Math.random() * T2.pal.length)]) }); }
    },
    perfect(x, y, z, combo) {
      POOL.ring.add({ x, y: y + 0.05, z, vx: 0, vy: 0, vz: 0, life: 0.6, size: 0.6, grow: 3.2, col: '#FFFFFF' });
      const n = reduce ? 6 : 14;
      for (let i = 0; i < n; i++) { const a = i / n * TAU, sp = 2.2 + Math.random() * 1.4; POOL.spark.add({ x, y: y + 0.4, z, vx: Math.cos(a) * sp, vy: 2.6 + Math.random() * 2, vz: Math.sin(a) * sp, g: 6, drag: 1.4, life: 0.9, size: 0.16 + Math.random() * 0.08, spin: 8, col: ['#FFE27A', '#FFFFFF', '#FFB8D9', '#B8E6FF'][i % 4] }); }
      for (let i = 0; i < Math.min(5, 1 + combo); i++) POOL.note.add({ x: x + (Math.random() - 0.5) * 0.6, y: y + 0.8, z: z + (Math.random() - 0.5) * 0.6, vx: (Math.random() - 0.5) * 0.6, vy: 1.4 + Math.random(), vz: (Math.random() - 0.5) * 0.6, g: -0.2, life: 1.3, size: 0.32, rot: (Math.random() - 0.5) * 0.6, col: ['#FF8FB8', '#8FD3FF', '#C3A6FF', '#FFC36B'][i % 4] });
    },
    effect(kind, x, y, z) {   // 收藏的「落地特效」
      if (kind === 'stars') for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; POOL.spark.add({ x, y: y + 0.2, z, vx: Math.cos(a) * 2.6, vy: 1.5, vz: Math.sin(a) * 2.6, g: 4, drag: 2, life: 0.8, size: 0.14, spin: 9, col: '#FFE27A' }); }
      else if (kind === 'petals') for (let i = 0; i < 14; i++) { const a = Math.random() * TAU; POOL.petal.add({ x, y: y + 0.3, z, vx: Math.cos(a) * 2, vy: 2.5, vz: Math.sin(a) * 2, g: 3, drag: 2.5, life: 1.4, size: 0.2, spin: 5, col: i % 2 ? '#FFC3D6' : '#FFE3EC' }); }
      else if (kind === 'ripple') { POOL.ring.add({ x, y: y + 0.03, z, vx: 0, vy: 0, vz: 0, life: 0.8, size: 0.5, grow: 4.5, col: '#B8E6FF' }); POOL.ring.add({ x, y: y + 0.03, z, vx: 0, vy: 0, vz: 0, life: 1.1, size: 0.3, grow: 6, col: '#FFFFFF' }); }
      else if (kind === 'confetti') for (let i = 0; i < 20; i++) { const a = Math.random() * TAU; POOL.crumb.add({ x, y: y + 0.4, z, vx: Math.cos(a) * 2, vy: 3 + Math.random() * 2, vz: Math.sin(a) * 2, g: 7, drag: 1.5, life: 1.2, size: 0.08, sx: 1.6, sy: 0.3, sz: 1, spin: 10, col: ['#FF8FA3', '#FFD166', '#8FD3FF', '#9BE8A0', '#C3A6FF'][i % 5] }); }
      else if (kind === 'notes') for (let i = 0; i < 6; i++) POOL.note.add({ x: x + (Math.random() - 0.5), y: y + 0.4, z: z + (Math.random() - 0.5), vx: 0, vy: 1.6, vz: 0, g: -0.3, life: 1.2, size: 0.3, rot: (Math.random() - 0.5), col: ['#FF8FB8', '#8FD3FF', '#C3A6FF'][i % 3] });
      else if (kind === 'hearts') for (let i = 0; i < 8; i++) POOL.heart.add({ x: x + (Math.random() - 0.5) * 0.8, y: y + 0.4, z: z + (Math.random() - 0.5) * 0.8, vx: 0, vy: 1.4 + Math.random(), vz: 0, g: -0.2, life: 1.2, size: 0.26, col: i % 2 ? '#FF8FB8' : '#FFC3D6' });
    },
    trail(kind, x, y, z) {   // 收藏的「跳躍軌跡」：飛行中每幀呼叫
      if (!kind || kind === 'none') return;
      const j = () => (Math.random() - 0.5) * 0.25;
      if (kind === 'stardust') POOL.spark.add({ x: x + j(), y: y + 0.35 + j(), z: z + j(), vx: 0, vy: -0.2, vz: 0, life: 0.5, size: 0.08, spin: 6, col: Math.random() < 0.5 ? '#FFE27A' : '#FFFFFF' });
      else if (kind === 'bubbles') POOL.bubble.add({ x: x + j(), y: y + 0.35 + j(), z: z + j(), vx: 0, vy: 0.4, vz: 0, life: 0.7, size: 0.1, col: '#DFF6FF' });
      else if (kind === 'petals') POOL.petal.add({ x: x + j(), y: y + 0.35 + j(), z: z + j(), vx: j(), vy: -0.4, vz: j(), life: 0.9, size: 0.14, spin: 4, col: '#FFC3D6' });
      else if (kind === 'notes') { if (Math.random() < 0.35) POOL.note.add({ x: x + j(), y: y + 0.4, z: z + j(), vx: 0, vy: 0.3, vz: 0, life: 0.8, size: 0.2, rot: j(), col: ['#FF8FB8', '#8FD3FF', '#C3A6FF'][Math.floor(Math.random() * 3)] }); }
      else if (kind === 'hearts') { if (Math.random() < 0.4) POOL.heart.add({ x: x + j(), y: y + 0.4, z: z + j(), vx: 0, vy: 0.3, vz: 0, life: 0.8, size: 0.18, col: '#FF9EC4' }); }
      else if (kind === 'neon') POOL.puff.add({ x, y: y + 0.35, z, vx: 0, vy: 0, vz: 0, life: 0.35, size: 0.16, col: Math.random() < 0.5 ? '#FF7FC0' : '#7FE8FF' });
      else if (kind === 'rainbow') POOL.puff.add({ x, y: y + 0.35, z, vx: 0, vy: 0, vz: 0, life: 0.45, size: 0.15, col: ['#FF8FA3', '#FFC36B', '#FFF08A', '#9BE8A0', '#8FD3FF', '#C3A6FF'][Math.floor(tNow * 20) % 6] });
    },
    chest(x, y, z) { for (let i = 0; i < 12; i++) { const a = Math.random() * TAU; POOL.spark.add({ x, y: y + 0.3, z, vx: Math.cos(a) * 1.4, vy: 4 + Math.random() * 2, vz: Math.sin(a) * 1.4, g: 9, drag: 0.6, life: 1.1, size: 0.15, spin: 7, col: ['#FFD166', '#FF8FA3', '#8FD3FF', '#9BE8A0'][i % 4] }); } },
    portal(x, y, z) { for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; POOL.spark.add({ x: x + Math.cos(a) * 0.9, y: y + 0.1, z: z + Math.sin(a) * 0.9, vx: -Math.cos(a) * 0.6, vy: 3 + Math.random() * 2, vz: -Math.sin(a) * 0.6, g: 0, drag: 0.8, life: 1, size: 0.13, spin: 6, col: i % 2 ? '#C3A6FF' : '#7FD3FF' }); } },
    music(x, y, z) { POOL.note.add({ x: x + (Math.random() - 0.5) * 0.8, y: y + 0.6, z: z + (Math.random() - 0.5) * 0.8, vx: (Math.random() - 0.5) * 0.4, vy: 1.1, vz: 0, g: -0.1, life: 1.6, size: 0.3, rot: (Math.random() - 0.5) * 0.6, col: ['#FF8FB8', '#8FD3FF', '#C3A6FF', '#FFC36B'][Math.floor(Math.random() * 4)] }); },
    dizzy(x, y, z) { for (let i = 0; i < 3; i++) POOL.spark.add({ x: x + Math.cos(tNow * 5 + i * 2.1) * 0.35, y: y + 0.75, z: z + Math.sin(tNow * 5 + i * 2.1) * 0.35, vx: 0, vy: 0, vz: 0, life: 0.12, size: 0.1, col: '#FFE27A' }); },
    goal(x, y, z) { fx.effect('confetti', x, y, z); fx.effect('confetti', x, y + 0.5, z); fx.perfect(x, y, z, 4); }
  };
  // 環境粒子（花瓣、泡泡、星光……）
  function ambient(dt) {
    const v = views[0], k = theme.amb, cnt = reduce ? 0 : quality === 'low' ? 8 : quality === 'mid' ? 18 : 30;
    if (!cnt) return;
    const want = cnt * dt / 2.2;
    for (let i = 0; i < 3 && Math.random() < want * 3; i++) {
      const x = v.tx + (Math.random() - 0.5) * 22, z = v.tz + (Math.random() - 0.5) * 22;
      if (k === 'petal') POOL.petal.add({ x, y: 7, z, vx: 0.6, vy: -0.9, vz: 0.3, life: 6, size: 0.16, spin: 2, col: Math.random() < 0.5 ? '#FFC3D6' : '#FFE3EC' });
      else if (k === 'bubble') POOL.bubble.add({ x, y: 0.2, z, vx: 0, vy: 0.9, vz: 0, life: 5, size: 0.08 + Math.random() * 0.1, col: '#E8FBFF' });
      else if (k === 'twinkle') POOL.spark.add({ x, y: 1 + Math.random() * 4, z, vx: 0, vy: 0, vz: 0, life: 1.6, size: 0.12, spin: 1, col: Math.random() < 0.5 ? '#FFF6C8' : '#FFFFFF' });
      else if (k === 'firefly') POOL.puff.add({ x, y: 0.5 + Math.random() * 2, z, vx: (Math.random() - 0.5) * 0.3, vy: 0.2, vz: (Math.random() - 0.5) * 0.3, life: 2.5, size: 0.07, col: '#C8FFB0' });
      else if (k === 'glow') POOL.puff.add({ x, y: 0.4 + Math.random() * 3, z, vx: 0, vy: 0.3, vz: 0, life: 2, size: 0.06, col: Math.random() < 0.5 ? '#FF7FC0' : '#7FE8FF' });
      else if (k === 'sprinkle') POOL.crumb.add({ x, y: 6, z, vx: 0, vy: -1.2, vz: 0, life: 5, size: 0.06, sx: 0.5, sy: 1.8, sz: 0.5, spin: 2, col: THEME.sweet.pal[Math.floor(Math.random() * 6)] });
    }
  }

  // ───────── 相機 ─────────
  function look(vi, ax, az, bx, bz, ext) { const v = views[vi || 0]; v.ax = ax; v.az = az; v.bx = bx; v.bz = bz; v.ext = ext || 1.4; if (!v.ready) { const m = target(v); v.tx = m.x; v.tz = m.z; v.zoomV = v.zoomT; v.ready = true; } }
  const RIGHT = new T.Vector3(1, 0, -1).normalize(), UP = new T.Vector3(-1, 0, -1).normalize();
  function target(v) {
    // 取景：目前位置和下一個平台的中點；可視寬度至少放得下兩個平台＋邊界
    const mx = (v.ax + v.bx) / 2, mz = (v.az + v.bz) / 2;
    const dx = v.bx - v.ax, dz = v.bz - v.az;
    const lat = Math.abs(dx * RIGHT.x + dz * RIGHT.z), lon = Math.abs(dx * UP.x + dz * UP.z) * 0.55;
    const aspect = (W * v.rect[2]) / Math.max(1, H * v.rect[3]);
    const needW = lat + v.ext * 2 + 1.4, needH = lon + v.ext + 5.2;
    v.zoomT = clamp(Math.max(needW / aspect, needH, 8.5), 8.5, 22);
    // 中點稍微往畫面上方推一點，角色站在畫面下半部
    return { x: mx + UP.x * 0.5, z: mz + UP.z * 0.5 };
  }
  // 畫面平移（選單畫面讓角色露在面板外面）：dx、dy 是畫面寬、高的比例，正的往右、往下；只用在單一畫面
  const shift = { x: 0, y: 0, tx: 0, ty: 0 };
  function setShift(dx, dy, instant) { shift.tx = +dx || 0; shift.ty = +dy || 0; if (instant || reduce) { shift.x = shift.tx; shift.y = shift.ty; } }
  function updCam(v, dt) {
    const m = target(v), k = reduce ? 14 : 5.5, a = 1 - Math.exp(-k * dt);
    v.tx += (m.x - v.tx) * a; v.tz += (m.z - v.tz) * a; v.zoomV += (v.zoomT - v.zoomV) * (1 - Math.exp(-3 * dt));
    const c = v.cam, aspect = (W * v.rect[2]) / Math.max(1, H * v.rect[3]), hh = v.zoomV / 2;
    const one = v === views[0] && nViews === 1, ox = one ? -shift.x * 2 * hh * aspect : 0, oy = one ? shift.y * 2 * hh : 0;
    c.left = -hh * aspect + ox; c.right = hh * aspect + ox; c.top = hh + oy; c.bottom = -hh + oy; c.updateProjectionMatrix();
    c.position.set(v.tx + CAM_DIR.x * 60, 1 + CAM_DIR.y * 60, v.tz + CAM_DIR.z * 60); c.lookAt(v.tx, 1, v.tz);
  }

  // ───────── 每一幀 ─────────
  const camQ = new T.Quaternion();
  const perf = qualityMonitor();
  function frame(t, dt) {
    if (disposed) return;
    if (auto) watch(performance.now(), !document.hidden && dt > 0);
    dt = clamp(dt || 0.016, 0, 0.05); tNow = t;
    // 平台：姿態、出場、蓄力壓扁彈簧
    tracks.forEach((o) => o.plats.forEach((v) => {
      const ps = E.pose(v.p, t); v.g.position.x = ps.x; v.g.position.z = ps.z;
      if (v.extra.spin) v.extra.spin.rotation.y = ps.rot; else v.g.rotation.y = ps.rot;
      if (v.born < 0) v.born = t;
      const k = clamp((t - v.born) / 0.42, 0, 1); v.g.scale.setScalar(k >= 1 ? 1 : Math.max(0.001, outBack(k)));
      const qT = 0; v.qv += (-(v.q - qT) * 260 - v.qv * 14) * dt; v.q += v.qv * dt; v.q = clamp(v.q, -0.12, 0.3);
      v.sq.scale.y = 1 - v.q; const sx = 1 + v.q * 0.12; v.sq.scale.x = sx; v.sq.scale.z = sx;
      v.q *= 1; if (v.extra.portal) v.extra.portal.rotation.z = -t * 2.2;
    }));
    // 衰減：讓下一幀的蓄力重新設定壓扁量
    runners.forEach((R) => { if (R.mode === 'stand' && R.charge > 0) { const vis = platOf(R.tr, R.idx); if (vis) { vis.q = Math.max(vis.q, R.charge * 0.22); vis.qv = 0; } } });
    runners.forEach((R) => updRunner(R, t, dt));
    tracks.forEach((o) => o.decor.forEach((list) => list.forEach((g) => { if (g.userData.bob != null) g.position.y = Math.sin(t * 1.3 + g.userData.bob) * 0.25; })));
    ambient(dt);
    { const sa = 1 - Math.exp(-6 * dt); shift.x += (shift.tx - shift.x) * sa; shift.y += (shift.ty - shift.y) * sa; }
    for (let i = 0; i < nViews; i++) updCam(views[i], dt);
    const v0 = views[0];
    key.position.set(v0.tx - 7, 16, v0.tz + 5); key.target.position.set(v0.tx, 0, v0.tz);
    key.shadow.camera.left = -v0.zoomV; key.shadow.camera.right = v0.zoomV; key.shadow.camera.top = v0.zoomV; key.shadow.camera.bottom = -v0.zoomV; key.shadow.camera.updateProjectionMatrix();
    fill.position.set(v0.tx + 8, 6, v0.tz + 10); fill.target.position.set(v0.tx, 0, v0.tz);
    camQ.copy(v0.cam.quaternion);
    Object.values(POOL).forEach((p) => p.update(dt, camQ));
    render();
  }
  function render() {
    if (nViews === 1) { renderer.setScissorTest(false); renderer.setViewport(0, 0, W, H); renderer.render(scene, views[0].cam); return; }
    renderer.setScissorTest(true);
    for (let i = 0; i < nViews; i++) {
      const r = views[i].rect, x = r[0] * W, y = (1 - r[1] - r[3]) * H, w = r[2] * W, h = r[3] * H;
      renderer.setViewport(x, y, w, h); renderer.setScissor(x, y, w, h); renderer.render(scene, views[i].cam);
    }
    renderer.setScissorTest(false);
  }
  function watch(now, active) {
    const next = perf.sample(now, active, quality, scaled);
    if (!next) return;
    if (next === 'scale-up') {
      scaled = false;
      resolution();
    } else if (next === 'scale-down') {
      scaled = true;
      setQuality('low', true);
    } else setQuality(next, true);
  }
  function resolution() {
    // Keep CSS coordinates, pointer hit targets and both players' views
    // at native size. Only reduce the WebGL drawing buffer on severe lag.
    const floor=software?Math.min(0.65,Math.sqrt(268000/(W*H))):0.65;
    const minScale = Math.min(1, Math.max(floor, 300 / Math.min(W, H)));
    const cap = scaled ? minScale : quality === 'high' ? 2 : quality === 'mid' ? 1.5 : 1;
    const dpr = Math.min(window.devicePixelRatio || 1, cap);
    const size = renderer.getSize(new T.Vector2());
    if (renderer.getPixelRatio() !== dpr || size.x !== W || size.y !== H)
      renderer.setDrawingBufferSize(W, H, dpr);
  }
  function setQuality(q, fromAuto) {
    if (!fromAuto) {
      auto = q === 'auto';
      if (auto) q=software ? 'low' : mobile ? 'mid' : 'high';
      scaled=auto && software;
      perf.reset();
    }
    const changed = quality !== q;
    quality = q;
    resolution();
    if (!changed) return;
    const low = q === 'low';
    lighting(low);
    renderer.shadowMap.enabled = !low;
    key.castShadow = !low;
    const shadowSize = q === 'high' ? 2048 : 1024;
    key.shadow.mapSize.set(shadowSize, shadowSize);
    if (key.shadow.map) { key.shadow.map.dispose(); key.shadow.map = null; }
    tracks.forEach(o => {
      o.plats.forEach(platformShadow);
      if (low) { o.decor.forEach(dropDecor); o.decor.clear(); }
    });
    runners.forEach(runnerShadow);
    const dirty = new Set();
    scene.traverse(m => { if (m.material) dirty.add(m.material); });
    dirty.forEach(mat => { mat.needsUpdate = true; });
    if (api.onQuality) api.onQuality(q, !!fromAuto);
  }
  function resize() {
    const r = canvas.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width));
    H = Math.max(1, Math.round(r.height));
    resolution();
  }
  function setViews(n) {
    nViews = n === 2 ? 2 : 1;
    if (nViews === 2) { views[0].rect = [0, 0.5, 1, 0.5]; views[1].rect = [0, 0, 1, 0.5]; } else views[0].rect = [0, 0, 1, 1];
    views.forEach((v) => { v.ready = false; });
  }
  function project(x, y, z, vi) {
    const v = views[vi || 0]; _v.set(x, y, z).project(v.cam);
    return { x: (v.rect[0] + (_v.x + 1) / 2 * v.rect[2]) * W, y: (v.rect[1] + (1 - _v.y) / 2 * v.rect[3]) * H };
  }
  function setLook(l) { if (!LOOKS[l] || l === lookId) return; lookId = l; makeMats(l); tracks.forEach((o) => { o.plats.forEach((v) => dropPlat(v)); o.plats.clear(); }); runners.forEach((R) => { if (R.blob) R.blob.material = MAT.shadow; R.root.traverse((m) => { if (m.isMesh && m.material && m.material.isMeshPhysicalMaterial && m.material.vertexColors) m.material = m.material.transparent ? MAT.charClear : MAT.char; }); }); }
  function clearFx() { Object.values(POOL).forEach((p) => p.clear()); }
  function dispose() {
    disposed = true; clearTracks(); runners.forEach((R) => R.remove());
    Object.values(POOL).forEach((p) => { scene.remove(p.mesh); p.mesh.geometry.dispose(); p.mesh.material.dispose(); p.mesh.dispose && p.mesh.dispose(); });
    Object.values(MAT).forEach((m) => m.dispose()); groundMat.dispose(); if (groundMat.map) groundMat.map.dispose(); ground.geometry.dispose(); lighting(true);
    renderer.dispose();
  }
  resize(); setTheme(opts.theme || 'sweet');
  const api = {
    renderer, scene, THEME, SKINS, LOOKS, get quality() { return quality; }, get W() { return W; }, get H() { return H; },
    setTheme, setLook, setQuality, setReduce(v) { reduce = !!v; }, setShift, addTrack, clearTracks, sync, platOf, topY, kick, addRunner, look, frame, resize, setViews, project, fx, clearFx, dispose, plan, guide, reveal,
    get themeId() { return themeId; }, get views() { return nViews; },
    snapshot(w = 720) { render(); const c = document.createElement('canvas'), r = canvas.width / canvas.height; c.width = w; c.height = Math.round(w / r); c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height); return c; }
  };
  return api;
}

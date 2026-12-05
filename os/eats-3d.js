/* WARMTH EATS 3D 食物引擎（three.js）：舞台與燈光、材質、幾何工具、可以咬的材質（咬掉的地方露出內餡顏色、按壓變形、拉伸）、
   容器（碗、盤、木板、便當、各種杯、鍋…）、飲料（分層液體、珍珠、冰塊、奶蓋、杯膜、吸管）、組合一道菜、縮圖快取。
   食物部件在 eats-dishes.js 註冊到 DISH。單位：1 ≈ 4 公分，餐點底部在 y = 0。 */
import * as T from '../vendor/three/three.min.js';
import { TEX, mix, lt, dk, rng, hash, fbm } from './eats-tex.js';

export { T };
export const V3 = (x, y, z) => new T.Vector3(x, y, z);
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- 材質
export const MAT = {
  ceramic(c = '#F4EFE6', map, o = {}) { return new T.MeshPhysicalMaterial(Object.assign({ color: map ? '#FFFFFF' : c, map: map || null, roughness: 0.28, clearcoat: 0.7, clearcoatRoughness: 0.12, envMapIntensity: 0.9 }, o)); },
  food(c, o = {}) { return new T.MeshPhysicalMaterial(Object.assign({ color: c, roughness: 0.55, envMapIntensity: 0.7 }, o)); },
  shiny(c, o = {}) { return new T.MeshPhysicalMaterial(Object.assign({ color: c, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1 }, o)); },
  glass(tint = '#EAF6FF', op = 0.2, o = {}) { return new T.MeshPhysicalMaterial(Object.assign({ color: tint, transparent: true, opacity: op, roughness: 0.03, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.8, depthWrite: false, side: T.DoubleSide, specularIntensity: 1 }, o)); },
  clear(tint, op = 0.6, o = {}) { return new T.MeshPhysicalMaterial(Object.assign({ color: tint, transparent: true, opacity: op, roughness: 0.06, clearcoat: 1, envMapIntensity: 1.3, depthWrite: false }, o)); },
  matte(c, o = {}) { return new T.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.9 }, o)); },
  wood(c = '#B98250') { return new T.MeshStandardMaterial({ map: TEX.wood(c), roughness: 0.62 }); },
  paper(c = '#F4EFE6', map) { return new T.MeshStandardMaterial({ color: map ? '#FFFFFF' : c, map: map || null, roughness: 0.85 }); },
  metal(c = '#C9CDD6') { return new T.MeshStandardMaterial({ color: c, metalness: 0.85, roughness: 0.25, envMapIntensity: 1.2 }); },
  glow(c) { return new T.MeshBasicMaterial({ color: c, toneMapped: false }); }
};

// 可以吃的材質：uBites 是咬痕（物件自己的座標），背面顯示內餡顏色；uSquash 壓扁；uGrab/uPullV 拉伸
export function edible(mat, inside) {
  const U = { uBites: { value: Array.from({ length: 10 }, () => new T.Vector4()) }, uBiteN: { value: 0 }, uInside: { value: new T.Color(inside || '#F4E2C0') }, uGrab: { value: new T.Vector4() }, uPullV: { value: new T.Vector3() }, uSquash: { value: new T.Vector3() } };
  mat.side = T.DoubleSide;
  mat.userData.eat = U;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'uniform vec4 uGrab; uniform vec3 uPullV; uniform vec3 uSquash; varying vec3 vLocal;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vLocal = position;
      if (uSquash.x != 0.0) { float hy = max(transformed.y - uSquash.y, 0.0); transformed.y = uSquash.y + hy * (1.0 - uSquash.x); transformed.xz *= 1.0 + uSquash.x * 0.55 * smoothstep(0.0, uSquash.z + 0.001, hy); }
      if (uGrab.w > 0.0) { float d = distance(position, uGrab.xyz); float f = exp(-d * d / (uGrab.w * uGrab.w)); transformed += uPullV * f; }`);
    sh.fragmentShader = 'uniform vec4 uBites[10]; uniform int uBiteN; uniform vec3 uInside; varying vec3 vLocal;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      for (int i = 0; i < 10; i++) { if (i >= uBiteN) break; if (distance(vLocal, uBites[i].xyz) < uBites[i].w) discard; }`).replace('#include <color_fragment>', `#include <color_fragment>
      if (!gl_FrontFacing) { diffuseColor.rgb = uInside; }`);
  };
  mat.customProgramCacheKey = () => 'edible1';
  return mat;
}

// ---------------------------------------------------------------- 幾何工具
export function lathe(pts, seg = 48, phi0 = 0, phiL = TAU) { return new T.LatheGeometry(pts.map((p) => new T.Vector2(p[0], p[1])), seg, phi0, phiL); }
export function noise3(x, y, z) { return fbm(x * 3.1 + z * 1.7, y * 3.1 - z * 2.3, 3); }
// 沿法線推動頂點（做出凹凸不平的炸物、冰沙、司康）
export function bumpify(geo, amp = 0.05, freq = 2, seed = 1) {
  geo = geo.index ? geo.toNonIndexed() : geo.clone();
  const p = geo.attributes.position, n0 = geo.attributes.normal || (geo.computeVertexNormals(), geo.attributes.normal), v = new T.Vector3(), nn = new T.Vector3();
  const s = (seed % 97) * 0.37;
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); nn.fromBufferAttribute(n0, i); const k = (noise3(v.x * freq + s, v.y * freq, v.z * freq - s) - 0.5) * 2 * amp; p.setXYZ(i, v.x + nn.x * k, v.y + nn.y * k, v.z + nn.z * k); }
  geo.deleteAttribute('normal'); const m = T.mergeVertices ? T.mergeVertices(geo, 1e-4) : geo; m.computeVertexNormals(); return m;
}
// 圓角方塊（超橢球）：e 越小越方
export function superBox(w, h, d, e = 0.25, seg = 24) {
  const g = new T.SphereGeometry(1, seg, Math.max(8, seg >> 1)), p = g.attributes.position, v = new T.Vector3();
  const f = (a) => Math.sign(a) * Math.pow(Math.abs(a), e);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); p.setXYZ(i, f(v.x) * w / 2, f(v.y) * h / 2, f(v.z) * d / 2); }
  g.computeVertexNormals(); return g;
}
// 扇形塊（蛋糕切片、披薩）：r0 內半徑（被吃掉的尖端）、r1 外半徑、角度 a0~a1、高 h；材質群組：0 頂面、1 外側、2 切面與內側、3 底面
export function wedge(r0, r1, a0, a1, h, seg = 24) {
  const pos = [], uv = [], groups = [], idx = [];
  let vi = 0;
  const add = (x, y, z, u, v) => { pos.push(x, y, z); uv.push(u, v); return vi++; };
  const quad = (a, b, c, d) => { idx.push(a, b, c, a, c, d); };
  const P = (r, a, y) => [Math.sin(a) * r, y, Math.cos(a) * r];
  function face(build, gi) { const s = idx.length; build(); groups.push([s, idx.length - s, gi]); }
  face(() => { for (let i = 0; i < seg; i++) { const ta = a0 + (a1 - a0) * i / seg, tb = a0 + (a1 - a0) * (i + 1) / seg; const A = P(r0, ta, h), B = P(r1, ta, h), C = P(r1, tb, h), D = P(r0, tb, h); quad(add(...A, 0.5 + A[0] / (2 * r1), 0.5 + A[2] / (2 * r1)), add(...B, 0.5 + B[0] / (2 * r1), 0.5 + B[2] / (2 * r1)), add(...C, 0.5 + C[0] / (2 * r1), 0.5 + C[2] / (2 * r1)), add(...D, 0.5 + D[0] / (2 * r1), 0.5 + D[2] / (2 * r1))); } }, 0);
  face(() => { for (let i = 0; i < seg; i++) { const ta = a0 + (a1 - a0) * i / seg, tb = a0 + (a1 - a0) * (i + 1) / seg; const A = P(r1, ta, 0), B = P(r1, tb, 0), C = P(r1, tb, h), D = P(r1, ta, h); quad(add(...A, i / seg, 0), add(...B, (i + 1) / seg, 0), add(...C, (i + 1) / seg, 1), add(...D, i / seg, 1)); } }, 1);
  face(() => {
    const cut = (a, flip) => { const A = P(r0, a, 0), B = P(r1, a, 0), C = P(r1, a, h), D = P(r0, a, h); if (flip) quad(add(...A, 0, 0), add(...D, 0, 1), add(...C, 1, 1), add(...B, 1, 0)); else quad(add(...A, 0, 0), add(...B, 1, 0), add(...C, 1, 1), add(...D, 0, 1)); };
    cut(a0, false); cut(a1, true);
    if (r0 > 0.001) for (let i = 0; i < seg; i++) { const ta = a0 + (a1 - a0) * i / seg, tb = a0 + (a1 - a0) * (i + 1) / seg; const A = P(r0, ta, 0), B = P(r0, tb, 0), C = P(r0, tb, h), D = P(r0, ta, h); quad(add(...A, i / seg, 0), add(...D, i / seg, 1), add(...C, (i + 1) / seg, 1), add(...B, (i + 1) / seg, 0)); }
  }, 2);
  face(() => { for (let i = 0; i < seg; i++) { const ta = a0 + (a1 - a0) * i / seg, tb = a0 + (a1 - a0) * (i + 1) / seg; const A = P(r0, ta, 0), B = P(r1, ta, 0), C = P(r1, tb, 0), D = P(r0, tb, 0); quad(add(...A, 0, 0), add(...D, 0, 0), add(...C, 0, 0), add(...B, 0, 0)); } }, 3);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  groups.forEach((q) => g.addGroup(q[0], q[1], q[2])); g.computeVertexNormals(); return g;
}
// 沿曲線的變粗細管子（可頌、蝦子、香腸章魚）：rf(t) 半徑函數、sq 截面壓扁
export function loft(curve, rf, seg = 48, rs = 16, sq = 1) {
  const frames = curve.computeFrenetFrames(seg, false), pos = [], uv = [], idx = [];
  for (let i = 0; i <= seg; i++) { const t = i / seg, P = curve.getPointAt(t), N = frames.normals[i], B = frames.binormals[i], r = rf(t); for (let j = 0; j <= rs; j++) { const a = j / rs * TAU, c = Math.cos(a), s = Math.sin(a); pos.push(P.x + (N.x * c + B.x * s * sq) * r, P.y + (N.y * c + B.y * s * sq) * r, P.z + (N.z * c + B.z * s * sq) * r); uv.push(t, j / rs); } }
  for (let i = 0; i < seg; i++) for (let j = 0; j < rs; j++) { const a = i * (rs + 1) + j, b = a + rs + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export function mesh(geo, mat, x = 0, y = 0, z = 0) { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; return m; }
export function group(...kids) { const g = new T.Group(); kids.forEach((k) => k && g.add(k)); return g; }
// 大量小東西（芝麻、蔥花、玉米粒、珍珠）
export function scatter(geo, mat, list) {
  const im = new T.InstancedMesh(geo, mat, list.length), o = new T.Object3D();
  list.forEach((it, i) => { o.position.set(it[0], it[1], it[2]); o.rotation.set(it[3] || 0, it[4] || 0, it[5] || 0); const s = it[6] || 1; o.scale.set(s, s, s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
  im.castShadow = true; im.receiveShadow = true; im.userData.list = list; return im;
}

// ---------------------------------------------------------------- 舞台
export function makeStage(canvas, o = {}) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: !!o.keep, powerPreference: 'high-performance' });
  renderer.setPixelRatio(o.dpr || Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = T.SRGBColorSpace; renderer.toneMapping = T.NeutralToneMapping; renderer.toneMappingExposure = o.exposure || 1.02;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.localClippingEnabled = true;
  const scene = new T.Scene(), pmrem = new T.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new T.RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.75;
  const key = new T.DirectionalLight('#FFF1DE', 2.3); key.position.set(-4, 9, 5); key.castShadow = true; key.shadow.mapSize.set(o.shadow || 1024, o.shadow || 1024); key.shadow.camera.left = -7; key.shadow.camera.right = 7; key.shadow.camera.top = 7; key.shadow.camera.bottom = -7; key.shadow.radius = 5; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02;
  const fill = new T.HemisphereLight('#FFF6EC', '#9A7864', 0.55), rim = new T.DirectionalLight('#DDE8FF', 0.9); rim.position.set(5, 4, -6);
  scene.add(key, fill, rim);
  const ground = new T.Mesh(new T.PlaneGeometry(80, 80), new T.ShadowMaterial({ opacity: o.shadowOp || 0.2 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const cam = new T.PerspectiveCamera(o.fov || 28, 1, 0.1, 300), root = new T.Group(); scene.add(root);
  const orbit = { theta: o.theta == null ? 0.42 : o.theta, phi: o.phi == null ? 0.98 : o.phi, dist: 12, target: new T.Vector3(0, 1, 0) };
  let W = 1, H = 1;
  const st = {
    renderer, scene, cam, root, ground, key, fill, rim, orbit, pmrem,
    resize(w, h) { W = Math.max(1, w); H = Math.max(1, h); renderer.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); },
    place() { const o2 = orbit, s = Math.sin(o2.phi); cam.position.set(o2.target.x + o2.dist * s * Math.sin(o2.theta), o2.target.y + o2.dist * Math.cos(o2.phi), o2.target.z + o2.dist * s * Math.cos(o2.theta)); cam.lookAt(o2.target); },
    // 讓物件剛好塞滿畫面
    frame(obj, pad = 1.18, lift = 0) {
      const box = new T.Box3().setFromObject(obj), sph = box.getBoundingSphere(new T.Sphere());
      orbit.target.copy(sph.center); orbit.target.y += lift;
      const fov = cam.fov * Math.PI / 180, fovH = 2 * Math.atan(Math.tan(fov / 2) * cam.aspect);
      orbit.dist = sph.radius * pad / Math.sin(Math.min(fov, fovH) / 2);
      st.place(); return sph;
    },
    render() { st.place(); renderer.render(scene, cam); },
    clear() { while (root.children.length) { const c = root.children[0]; root.remove(c); disposeDeep(c); } },
    dispose() { st.clear(); pmrem.dispose(); renderer.dispose(); try { renderer.forceContextLoss(); } catch (e) { /* 略過 */ } }
  };
  return st;
}
export function disposeDeep(obj) { obj.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (m.map && !m.map.userData?.shared && !m.map.isCanvasTexture) m.map.dispose(); m.dispose(); }); }); }

// ---------------------------------------------------------------- 容器
export const CONT = {};
// 碗：外側一圈花紋、內側素色；湯面高度 fill
CONT.bowl = (p, ctx) => {
  const r = p.r || 2.3, h = p.h || 1.35, c = p.c || '#F4EFE6';
  const outer = [[0, 0.02], [r * 0.38, 0.02], [r * 0.4, 0.08], [r * 0.38, 0.16], [r * 0.46, 0.2], [r * 0.7, 0.42], [r * 0.88, 0.75], [r * 0.97, 1.08 * h / 1.35], [r, h - 0.02], [r * 0.995, h]];
  const inner = [[r * 0.995, h], [r * 0.965, h - 0.02], [r * 0.93, h * 0.82], [r * 0.82, h * 0.55], [r * 0.6, h * 0.3], [r * 0.3, h * 0.18], [0, h * 0.16]];
  const band = p.band ? TEX.band(c, p.band, p.pat || 'line', 0.1, 0.4) : null;
  const g = group(mesh(lathe(outer, 64), MAT.ceramic(c, band)), mesh(lathe(inner, 64), MAT.ceramic(p.in || dk(c, 0.03))));
  if (p.rim) { const rm = mesh(new T.TorusGeometry(r * 0.985, 0.03, 8, 64), MAT.ceramic(p.rim)); rm.rotation.x = Math.PI / 2; rm.position.y = h; g.add(rm); }
  ctx.surf = { y: h * (p.fill || 0.8), r: r * (0.84 + (p.fill || 0.8) * 0.08), top: h, rIn: r * 0.95 };
  return g;
};
// 盤子
CONT.plate = (p, ctx) => {
  const r = p.r || 2.7, c = p.c || '#FBF8F2';
  const prof = [[0, 0], [r * 0.5, 0], [r * 0.53, 0.05], [r * 0.6, 0.06], [r * 0.95, 0.15], [r, 0.2], [r * 0.985, 0.23], [r * 0.94, 0.21], [r * 0.7, 0.11], [r * 0.66, 0.1], [0, 0.1]];
  const g = group(mesh(lathe(prof, 72), MAT.ceramic(c, p.rim ? TEX.band(c, p.rim, p.pat || 'line', 0.03, 0.12) : null)));
  if (p.lace) { const lc = mesh(new T.TorusGeometry(r * 0.83, 0.025, 6, 80), MAT.ceramic(p.lace)); lc.rotation.x = Math.PI / 2; lc.position.y = 0.16; g.add(lc); }
  ctx.surf = { y: 0.1, r: r * 0.64, top: 0.2 };
  return g;
};
// 木板、方盤、托盤
CONT.board = (p, ctx) => { const w = p.w || 5.2, d = p.d || 3.4; const b = mesh(superBox(w, 0.28, d, 0.12, 32), MAT.wood(p.c || '#C99561')); b.position.y = 0.14; ctx.surf = { y: 0.28, r: Math.min(w, d) * 0.42, top: 0.28 }; return b; };
CONT.tray = (p, ctx) => { const w = p.w || 5, d = p.d || 3.6, c = p.c || '#2B2A33'; const g = group(mesh(superBox(w, 0.18, d, 0.18, 32), MAT.ceramic(c, null, { clearcoat: 0.4 }))); g.children[0].position.y = 0.09; ctx.surf = { y: 0.18, r: Math.min(w, d) * 0.42, top: 0.18 }; return g; };
// 便當盒：cells [x, z, w, d]（以盒子為 1×1）
CONT.bento = (p, ctx) => {
  const w = p.w || 4.6, d = p.d || 3.2, h = p.h || 0.8, wood = p.wood !== false, c = p.c || '#B98250', t = 0.08;
  const m = wood ? MAT.wood(c) : MAT.ceramic('#1F1416', null, { clearcoat: 1, roughness: 0.2 }), mi = wood ? MAT.wood(dk(c, 0.1)) : MAT.ceramic('#9E1B2C', null, { clearcoat: 1, roughness: 0.25 });
  const g = group(mesh(new T.BoxGeometry(w, t, d), m, 0, t / 2, 0));
  [[0, h / 2, d / 2 - t / 2, w, h, t], [0, h / 2, -d / 2 + t / 2, w, h, t], [w / 2 - t / 2, h / 2, 0, t, h, d], [-w / 2 + t / 2, h / 2, 0, t, h, d]].forEach((q) => g.add(mesh(new T.BoxGeometry(q[3], q[4], q[5]), m, q[0], q[1], q[2])));
  const inner = mesh(new T.BoxGeometry(w - t * 2, 0.01, d - t * 2), mi, 0, t + 0.005, 0); g.add(inner);
  const cells = p.cells || [[0, 0, 1, 1]];
  cells.forEach((cl) => { if (cl[0] > 0.001) g.add(mesh(new T.BoxGeometry(0.05, h * 0.86, (d - t * 2) * cl[3]), mi, -w / 2 + t + (w - t * 2) * cl[0], h * 0.43, -d / 2 + t + (d - t * 2) * (cl[1] + cl[3] / 2))); if (cl[1] > 0.001) g.add(mesh(new T.BoxGeometry((w - t * 2) * cl[2], h * 0.86, 0.05), mi, -w / 2 + t + (w - t * 2) * (cl[0] + cl[2] / 2), h * 0.43, -d / 2 + t + (d - t * 2) * cl[1])); });
  ctx.cells = cells.map((cl) => ({ x: -w / 2 + t + (w - t * 2) * (cl[0] + cl[2] / 2), z: -d / 2 + t + (d - t * 2) * (cl[1] + cl[3] / 2), w: (w - t * 2) * cl[2], d: (d - t * 2) * cl[3], y: t }));
  ctx.surf = { y: t, r: Math.min(w, d) * 0.4, top: h };
  return g;
};
// 鍋（部隊鍋）、石鍋（拌飯）
CONT.pot = (p, ctx) => {
  const r = p.r || 2.7, h = p.h || 1.0, c = p.c || '#C9CDD6';
  const g = group(mesh(lathe([[0, 0], [r * 0.92, 0], [r, 0.06], [r, h], [r * 0.97, h + 0.03], [r * 0.95, h], [r * 0.95, 0.1], [0, 0.1]], 64), MAT.metal(c)));
  [-1, 1].forEach((s) => { const hd = mesh(new T.TorusGeometry(0.32, 0.07, 10, 24, Math.PI), MAT.metal(dk(c, 0.1))); hd.position.set(s * (r + 0.05), h * 0.75, 0); hd.rotation.set(0, s > 0 ? -Math.PI / 2 : Math.PI / 2, 0); g.add(hd); });
  ctx.surf = { y: h * 0.72, r: r * 0.93, top: h, rIn: r * 0.95 };
  return g;
};
CONT.stone = (p, ctx) => {
  const r = p.r || 2.1, h = p.h || 1.15;
  const g = group(mesh(superBox(r * 2.7, 0.26, r * 2.7, 0.15, 32), MAT.wood('#A8754A'), 0, 0.13, 0));
  const pot = mesh(lathe([[0, 0.26], [r * 0.7, 0.26], [r * 0.95, 0.5], [r, h], [r * 0.93, h + 0.04], [r * 0.88, h], [r * 0.84, 0.5], [0, 0.42]], 56), MAT.ceramic('#3A3638', null, { roughness: 0.6, clearcoat: 0.2, map: TEX.noise('#2E2A2C', '#4A4547', 6, 3, 2) }));
  g.add(pot);
  ctx.surf = { y: h * 0.72, r: r * 0.84, top: h, rIn: r * 0.88 };
  return g;
};
// 杯子：kind 決定外形；liquid 在 drink()
const CUP = {
  tall: { pts: [[0.74, 0], [0.76, 0.02], [1.02, 3.6], [1.06, 3.62]], cap: 3.6, mat: 'plastic' },
  paper: { pts: [[0.7, 0], [0.72, 0.02], [0.98, 3.1], [1.02, 3.14]], cap: 3.1, mat: 'paper' },
  mug: { pts: [[1.05, 0], [1.1, 0.04], [1.12, 2.2], [1.15, 2.24]], cap: 2.2, mat: 'ceramic', handle: true },
  teacup: { pts: [[0.62, 0], [0.66, 0.05], [1.2, 0.95], [1.38, 1.3], [1.4, 1.34]], cap: 1.3, mat: 'ceramic', saucer: true, handleS: true },
  glass: { pts: [[0.66, 0], [0.7, 0.06], [0.9, 3.2], [0.93, 3.24]], cap: 3.2, mat: 'glass' },
  parfait: { pts: [[0.25, 0], [0.32, 0.05], [1.05, 2.0], [1.12, 3.2], [1.15, 3.24]], cap: 3.2, mat: 'glass', stem: 0.9 },
  goblet: { pts: [[0.2, 0], [0.5, 0.15], [1.05, 0.9], [1.18, 2.4], [1.2, 2.44]], cap: 2.4, mat: 'glass', stem: 1.3, facet: true },
  bear: { pts: [[0.6, 0], [0.86, 0.06], [1.0, 0.28], [1.08, 0.6], [1.07, 0.92], [0.99, 1.2], [0.88, 1.42], [0.86, 1.56], [0.92, 1.78], [0.96, 2.06], [0.93, 2.36], [0.8, 2.62], [0.58, 2.84], [0.46, 2.93], [0.49, 2.97]], cap: 2.92, mat: 'glass', bear: true },
  heart: { pts: [[0.4, 0], [0.46, 0.06], [1.1, 1.0], [1.18, 2.2], [1.05, 2.8], [1.08, 2.84]], cap: 2.8, mat: 'glass' },
  milkbox: { pts: [[0.92, 0], [0.95, 0.05], [0.95, 3.0], [0.98, 3.04]], cap: 3.0, mat: 'glass', seg: 4 },
  rose: { pts: [[0.2, 0], [0.45, 0.14], [1.0, 0.85], [1.15, 2.3], [1.18, 2.34]], cap: 2.3, mat: 'glass', stem: 1.1, tint: '#8C2F4A' },
  bottle: { pts: [[0.95, 0], [1.0, 0.08], [1.0, 2.6], [0.6, 3.3], [0.42, 3.5], [0.42, 3.75]], cap: 3.4, mat: 'plastic' },
  jar: { pts: [[0.8, 0], [0.86, 0.06], [0.88, 1.2], [0.78, 1.5], [0.7, 1.6]], cap: 1.45, mat: 'glass' }
};
export const CUPS = CUP;
function cupR(k, y) { const pts = CUP[k].pts; for (let i = 1; i < pts.length; i++) { if (y <= pts[i][1]) { const a = pts[i - 1], b = pts[i], t = (y - a[1]) / Math.max(1e-4, b[1] - a[1]); return a[0] + (b[0] - a[0]) * t; } } return pts[pts.length - 1][0]; }
CONT.cup = (p, ctx) => {
  const k = p.kind || 'tall', C = Object.assign({}, CUP[k], p.mat ? { mat: p.mat } : {}), g = new T.Group(), base = C.stem || 0, seg = C.seg || (C.facet ? 14 : 64);
  const outer = C.pts.map((q) => [q[0], q[1] + base]);
  const inner = C.pts.slice().reverse().map((q) => [Math.max(0, q[0] - 0.05), q[1] + base]).concat([[0, base + 0.05]]);
  let mat;
  if (C.mat === 'glass' || C.mat === 'plastic') mat = MAT.glass(p.glass || C.tint || '#EAF6FF', C.tint ? 0.42 : C.mat === 'plastic' ? 0.16 : 0.2, { flatShading: !!C.facet, bumpMap: p.drops !== false && ctx.cold ? TEX.drops() : null, bumpScale: 0.6 });
  else if (C.mat === 'paper') mat = MAT.paper(p.c || '#FFFFFF', p.print ? TEX.print(p.print) : null);
  else mat = MAT.ceramic(p.c || '#F4EEE6', p.band ? TEX.band(p.c || '#F4EEE6', p.band, p.pat || 'line', 0.08, 0.3) : null);
  const body = mesh(lathe(outer.concat([[outer[outer.length - 1][0] - 0.05, outer[outer.length - 1][1]]]).concat(inner), seg), mat);
  if (C.mat === 'glass' || C.mat === 'plastic') { body.castShadow = false; body.renderOrder = 5; }
  if (C.facet) body.rotation.y = Math.PI / seg;
  g.add(body);
  if (C.mat === 'glass' || C.mat === 'plastic') { const bot = mesh(new T.CylinderGeometry(C.pts[0][0], C.pts[0][0], 0.06, seg), MAT.glass(p.glass || C.tint || '#EAF6FF', 0.3)); bot.position.y = base + 0.03; bot.renderOrder = 5; g.add(bot); }
  if (base) { const st = mesh(new T.CylinderGeometry(0.09, 0.12, base, 16), MAT.glass(C.tint || '#EAF6FF', 0.45)); st.position.y = base / 2; const ft = mesh(new T.CylinderGeometry(0.95, 1.0, 0.08, 48), MAT.glass(C.tint || '#EAF6FF', 0.45)); ft.position.y = 0.04; g.add(st, ft); }
  if (C.handle) { const hd = mesh(new T.TorusGeometry(0.52, 0.11, 12, 32, Math.PI * 1.2), mat); hd.position.set(1.18, 1.15, 0); hd.rotation.z = -Math.PI * 0.6; g.add(hd); }
  if (C.handleS) { const hd = mesh(new T.TorusGeometry(0.3, 0.07, 10, 24, Math.PI * 1.25), mat); hd.position.set(1.32, 0.85, 0); hd.rotation.z = -Math.PI * 0.62; g.add(hd); }
  if (C.saucer) { const sc = mesh(lathe([[0, 0], [1.4, 0], [2.1, 0.1], [2.15, 0.16], [2.05, 0.15], [1.5, 0.07], [0, 0.06]], 64), mat); g.add(sc); g.children[0].position.y = 0.06; }
  if (C.bear) {   // 坐著的胖胖小熊玻璃杯：手抱著肚子、腿往前伸、圓耳朵、凸出的口鼻；眼睛鼻子印在杯面
    const gm = MAT.glass(p.glass || '#F2F8FF', 0.24, { envMapIntensity: 2.2 });
    const put = (m) => { m.renderOrder = 5; m.castShadow = false; g.add(m); return m; };
    const blob = (rx, ry, rz, x, y, z, rot) => { const e = put(mesh(new T.SphereGeometry(1, 30, 20), gm)); e.scale.set(rx, ry, rz); e.position.set(x, y, z); if (rot) e.rotation.set(rot[0], rot[1], rot[2]); return e; };
    const limb = (S, P, rad) => { const d = new T.Vector3().subVectors(P, S), len = d.length(), e = put(mesh(new T.CapsuleGeometry(rad, Math.max(0.01, len), 8, 20), gm)); e.position.copy(S).addScaledVector(d, 0.5); e.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); return e; };
    [-1, 1].forEach((sd) => {
      blob(0.42, 0.34, 0.56, sd * 0.52, 0.34, 0.62, [0, sd * 0.3, 0]);                       // 腿
      blob(0.2, 0.2, 0.07, sd * 0.6, 0.36, 1.15, [0, sd * 0.3, 0]);                          // 腳掌
      limb(new T.Vector3(sd * 0.8, 1.34, 0.26), new T.Vector3(sd * 0.3, 0.86, 0.9), 0.21);   // 手臂抱肚子
      blob(0.25, 0.23, 0.22, sd * 0.28, 0.84, 0.94);                                         // 手掌
      blob(0.32, 0.32, 0.2, sd * 0.7, 2.56, -0.04, [0, 0, sd * 0.3]);                        // 耳朵
    });
    blob(0.38, 0.29, 0.3, 0, 1.98, 0.76);                                                     // 口鼻
    const ink = MAT.shiny('#1E1A1C', { roughness: 0.15 });
    [-1, 1].forEach((sd) => { const eye = mesh(new T.SphereGeometry(0.08, 16, 12), ink); eye.scale.set(1, 1.15, 0.45); eye.position.set(sd * 0.31, 2.26, 0.86); eye.rotation.y = sd * 0.36; g.add(eye); });
    const ns = new T.Shape(); ns.moveTo(-0.12, 0.05); ns.quadraticCurveTo(0, 0.11, 0.12, 0.05); ns.quadraticCurveTo(0.09, -0.08, 0, -0.1); ns.quadraticCurveTo(-0.09, -0.08, -0.12, 0.05);
    const nose = mesh(new T.ExtrudeGeometry(ns, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 3 }), ink); nose.position.set(0, 2.05, 1.04); g.add(nose);
    const mouth = mesh(new T.TorusGeometry(0.065, 0.013, 6, 16, Math.PI), ink); mouth.position.set(0, 1.9, 1.05); mouth.rotation.z = Math.PI; g.add(mouth);
  }
  if (p.sleeve) { const sl = mesh(lathe([[cupR(k, 1.0) + 0.02, 1.0], [cupR(k, 2.1) + 0.02, 2.1]], 64), MAT.paper(p.sleeve, p.sleevePrint ? TEX.print(p.sleevePrint) : null)); g.add(sl); }
  if (p.label) { const y0 = p.label.y || 0.9, y1 = p.label.y1 || 2.2; const lb = mesh(lathe([[cupR(k, y0) + 0.01, y0 + base], [cupR(k, y1) + 0.01, y1 + base]], 64), MAT.paper('#fff', TEX.print(p.label.print))); lb.material.side = T.DoubleSide; g.add(lb); }
  if (k === 'bottle') { const cp = mesh(new T.CylinderGeometry(0.46, 0.46, 0.42, 32), MAT.shiny(p.capc || '#3A9B5C')); cp.position.y = 3.72; g.add(cp); }
  const capY = C.cap + base, kIn = Math.cos(Math.PI / seg), rot = C.facet ? Math.PI / seg : 0;
  // wall(y)：杯子內壁離中心最近的距離（方形牛奶盒、多面杯的平面比頂點近）；r(y)：放東西用，再往內 1 公分；rv(y)：和杯子同樣分段的液體用的頂點半徑
  ctx.cup = { k, base, capY, seg, rot, wall: (y) => (cupR(k, y - base) - 0.05) * kIn, r: (y) => (cupR(k, y - base) - 0.05) * kIn - 0.012, rv: (y) => cupR(k, y - base) - 0.062, top: C.pts[C.pts.length - 1][1] + base };
  ctx.surf = { y: capY * 0.9, r: (cupR(k, C.cap * 0.9) - 0.05) * kIn - 0.06, top: capY };
  return g;
};

// ---------------------------------------------------------------- 飲料（杯子裡的東西）：分層液體、珍珠、冰塊、奶蓋、水果片、杯膜、吸管
// d = { layers:[{c,h}], mix, tiger, cloud, level(0~1), pearls:{n,c,kind}, ice:{n,shape,c}, foam:{c,h,art}, fruit:{kind,n}, lid:'film'|'dome'|'flat'|'', film:{print}, straw:'#c', cream:'#c', bubbles }
export function drink(p, ctx, state = {}) {
  const cu = ctx.cup; if (!cu) return new T.Group();
  const g = new T.Group(); g.name = 'drink';
  const level = state.level == null ? (p.level == null ? 0.9 : p.level) : state.level;
  const y0 = cu.base + 0.07, yMax = cu.capY - (p.lid === 'film' ? 0.08 : 0.25), yTop = y0 + (yMax - y0) * Math.max(0, Math.min(1, level));
  const layers = state.layers || p.layers || [{ c: '#C98F5A', h: 1 }], mixK = state.mix == null ? (p.mix || 0.15) : state.mix;
  const LS = cu.seg <= 16 ? cu.seg : 48, LR = LS === cu.seg ? cu.rv : cu.r, LROT = LS === cu.seg ? cu.rot : 0;
  if (level > 0.01) {
    const n = 14, pts = [[0, y0]]; for (let i = 0; i <= n; i++) { const y = y0 + (yTop - y0) * i / n; pts.push([LR(y), y]); } pts.push([0, yTop]);
    const geo = lathe(pts, LS), uvs = geo.attributes.uv, pos = geo.attributes.position;
    for (let i = 0; i < uvs.count; i++) uvs.setY(i, (pos.getY(i) - y0) / Math.max(0.01, yTop - y0));
    const inside = !p.clearLiquid && ((p.balls && p.balls.length) || p.pearls);
    const lm = new T.MeshPhysicalMaterial({ map: TEX.liquid(layers, mixK, p.tiger, p.cloud), roughness: 0.15, clearcoat: 0.6, transparent: !!p.clearLiquid || !!inside, opacity: p.clearLiquid ? 0.78 : 1, alphaMap: inside ? TEX.alphaRamp(0.5, 0.97, 0.34) : null, envMapIntensity: 0.8 });
    const lq = mesh(geo, lm); lq.name = 'liquid'; lq.renderOrder = 1; lq.castShadow = false; lq.rotation.y = LROT; g.add(lq);
  }
  ctx.liq = { y0, yTop, level };
  if (CUP[cu.k] && CUP[cu.k].bear && level > 0.01) {   // 飲料也裝滿手腳
    const lc = (layers[0] || {}).c || '#F2A6C2', lm2 = new T.MeshPhysicalMaterial({ color: lc, roughness: 0.15, clearcoat: 0.6, transparent: !!p.clearLiquid, opacity: p.clearLiquid ? 0.85 : 1 });
    const fill = (m) => { m.renderOrder = 1; m.castShadow = false; g.add(m); };
    [-1, 1].forEach((sd) => {
      if (yTop > 0.25) { const lg = mesh(new T.SphereGeometry(1, 20, 14), lm2); lg.scale.set(0.36, 0.28, 0.5); lg.position.set(sd * 0.52, 0.34, 0.6); lg.rotation.y = sd * 0.3; fill(lg); }
      if (yTop > 1.3) { const S = new T.Vector3(sd * 0.78, 1.32, 0.26), P = new T.Vector3(sd * 0.3, 0.86, 0.88), d = new T.Vector3().subVectors(P, S), am = mesh(new T.CapsuleGeometry(0.15, d.length(), 6, 14), lm2); am.position.copy(S).addScaledVector(d, 0.5); am.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); fill(am); }
    });
  }
  // 珍珠、晶球、寒天…（沉在杯底）
  (p.balls || (p.pearls ? [p.pearls] : [])).forEach((b, bi) => {
    const nn = state.balls ? state.balls[bi] : b.n, r = b.r || 0.13, list = [], rr = rng(hash(b.c || 'p') + bi);
    let placed = 0, row = 0;
    while (placed < nn && row < 14) {
      const y = y0 + r + row * r * 1.7 + bi * 0.02, R = cu.r(y) - r - 0.04, per = Math.max(1, Math.floor(TAU * R / (r * 2.2)));
      const wallR = Math.min(cu.r(y), cu.r(y - r * 0.7), cu.r(y + r * 0.7));
      for (let i = 0; i < per && placed < nn; i++) { const a = i / per * TAU + row * 0.4 + rr() * 0.3, rad = i % 3 !== 2 ? wallR - r - 0.025 : R * (0.3 + rr() * 0.5); /* 大部分靠著杯壁（仍在飲料裡），透過下半部半透明的茶看得到 */ list.push([Math.cos(a) * rad, Math.min(y + rr() * r * 0.4, yTop - r), Math.sin(a) * rad, rr() * 3, rr() * 3, 0, 0.88 + rr() * 0.24]); placed++; }
      row++;
    }
    if (!list.length) return;
    const geo = b.kind === 'cube' ? superBox(r * 2, r * 2, r * 2, 0.35, 12) : b.kind === 'star' ? starGeo(r * 1.3, 0.5, r * 1.1) : b.kind === 'heart' ? heartGeo(r * 1.3, r * 1.0) : new T.SphereGeometry(r, 16, 12);
    const mat = b.kind === 'crystal' || b.kind === 'cube' || b.kind === 'star' || b.kind === 'heart' ? MAT.clear(b.c || '#F4F0E8', 0.7) : MAT.shiny(b.c || '#2A1712');
    const im = scatter(geo, mat, list); im.name = 'balls' + bi; im.renderOrder = 2; g.add(im);
  });
  // 冰塊
  const nIce = state.ice == null ? (p.ice ? p.ice.n : 0) : state.ice;
  if (nIce > 0 && level > 0.05) {
    const s = (p.ice && p.ice.s) || 0.36, list = [], rr = rng(77);
    const iceTop = p.lid === 'film' ? s * 0.6 : s * 0.25;
    for (let i = 0; i < nIce; i++) { const y = Math.min(yTop - iceTop, yTop - 0.05 - (i % 2) * s * 0.7), R = cu.r(y) - s * 0.75, a = i / nIce * TAU + rr(); list.push([Math.cos(a) * R * 0.55, y, Math.sin(a) * R * 0.55, rr() * 0.8, rr() * 3, rr() * 0.8, 0.9 + rr() * 0.2]); }
    const sh = (p.ice && p.ice.shape) || 'cube';
    const geo = sh === 'ball' ? new T.SphereGeometry(s * 0.62, 20, 14) : sh === 'heart' ? heartGeo(s * 0.8, s * 0.7) : sh === 'star' || sh === 'gem' ? new T.OctahedronGeometry(s * 0.66, 0) : sh === 'bear' ? bearGeo(s * 0.55) : sh === 'petal' ? superBox(s, s, s, 0.3, 14) : superBox(s, s, s, 0.28, 14);
    const im = scatter(geo, MAT.clear((p.ice && p.ice.c) || '#F0FAFF', 0.42, { flatShading: sh === 'gem' }), list); im.name = 'ice'; im.renderOrder = 3; im.castShadow = false; g.add(im);
    if (sh === 'petal' || (p.ice && p.ice.inside)) { const inner = scatter(new T.CircleGeometry(s * 0.22, 10), new T.MeshStandardMaterial({ color: (p.ice && p.ice.inside) || '#E86A9A', side: T.DoubleSide, roughness: 0.6 }), list.map((q) => [q[0], q[1], q[2], q[3] + 1, q[4], q[5], 1])); inner.renderOrder = 2; g.add(inner); }
  }
  // 水果片（貼在杯壁）
  if (p.fruit && level > 0.1) { const fr = fruitSlices(p.fruit, cu, y0, yTop); if (fr) g.add(fr); }
  // 氣泡
  if (p.bubbles && level > 0.05) { const list = [], rr = rng(5); for (let i = 0; i < 40; i++) { const y = y0 + rr() * (yTop - y0), R = cu.r(y) * 0.8 * Math.sqrt(rr()), a = rr() * TAU; list.push([Math.cos(a) * R, y, Math.sin(a) * R, 0, 0, 0, 0.4 + rr() * 0.8]); } const im = scatter(new T.SphereGeometry(0.035, 8, 6), MAT.clear('#FFFFFF', 0.7), list); im.name = 'bubbles'; im.renderOrder = 2; g.add(im); }
  // 奶蓋、奶泡、拉花
  const foam = state.foam === undefined ? p.foam : state.foam;
  if (foam && level > 0.05) {
    const h = foam.h || 0.35, fy0 = yTop, fy1 = Math.min(yTop + h, cu.capY - 0.02), pts = [[0, fy0]];
    for (let i = 0; i <= 6; i++) { const y = fy0 + (fy1 - fy0) * i / 6; pts.push([LR(y) - 0.01, y]); }
    pts.push([LR(fy1) * 0.7, fy1 + 0.03], [0, fy1 + 0.04]);
    const fm = new T.MeshPhysicalMaterial({ color: foam.art ? '#FFFFFF' : (foam.c || '#FFF6E6'), roughness: 0.62, sheen: 0.6, sheenColor: new T.Color('#FFFFFF') });
    const fo = mesh(lathe(pts, LS), fm); fo.name = 'foam'; fo.rotation.y = LROT; g.add(fo);
    if (foam.art) { const top = mesh(new T.CircleGeometry(cu.r(fy1) * 0.98, 48), new T.MeshPhysicalMaterial({ map: foam.art.isTexture ? foam.art : TEX.latte(foam.art, foam.base || '#B7804E', foam.c || '#FFF4E4'), roughness: 0.5, sheen: 0.4 })); top.rotation.x = -Math.PI / 2; top.position.y = fy1 + 0.045; top.name = 'art'; g.add(top); }
    if (foam.dust) { const list = [], rr = rng(3); for (let i = 0; i < 160; i++) { const a = rr() * TAU, R = Math.sqrt(rr()) * cu.r(fy1) * 0.9; list.push([Math.cos(a) * R, fy1 + 0.05, Math.sin(a) * R, 0, 0, 0, 0.6 + rr()]); } g.add(scatter(new T.SphereGeometry(0.02, 5, 4), MAT.matte(foam.dust), list)); }
    ctx.liq.yTop = fy1;
  }
  // 鮮奶油（杯口上的漩渦）
  if (p.cream && level > 0.6) { const cr = creamSwirl(cu.r(cu.capY) * 0.9, 0.9, p.cream); cr.position.y = cu.capY - 0.05; g.add(cr); if (p.top) { /* 由組合畫在上面 */ } }
  // 杯蓋
  const lid = p.lid || '';
  if (lid === 'film') { const fm = mesh(new T.CircleGeometry(cu.r(cu.capY) + 0.05, 48), new T.MeshPhysicalMaterial({ map: p.film ? TEX.print(p.film) : null, color: p.film ? '#FFFFFF' : '#F6EEF0', roughness: 0.25, clearcoat: 0.8, transparent: true, opacity: 0.92, side: T.DoubleSide })); fm.rotation.x = -Math.PI / 2; fm.position.y = cu.capY + 0.03; fm.name = 'film'; g.add(fm); if (state.pierced) { const hole = mesh(new T.CircleGeometry(0.14, 16), MAT.matte('#8A8A90')); hole.rotation.x = -Math.PI / 2; hole.position.set(0.18, cu.capY + 0.035, 0.1); g.add(hole); } }
  if (lid === 'dome') { const dm = mesh(lathe([[cu.r(cu.capY) + 0.08, cu.capY], [cu.r(cu.capY) * 0.95, cu.capY + 0.5], [cu.r(cu.capY) * 0.6, cu.capY + 0.95], [0.3, cu.capY + 1.05], [0.3, cu.capY + 1.05]], 48), MAT.glass('#F4FAFF', 0.18)); dm.renderOrder = 6; dm.name = 'lid'; g.add(dm); }
  if (lid === 'bear') {   // 粉色圓帽杯蓋＋鮮奶油＋櫻桃
    const lc = p.lidc || '#F7B8C8', R = cu.r(cu.capY) + 0.16, cap = new T.Group(); cap.name = 'lid';
    const dome = mesh(lathe([[R, 0], [R * 1.02, 0.08], [R * 0.95, 0.24], [R * 0.72, 0.42], [R * 0.36, 0.52], [0, 0.54]], 48), MAT.ceramic(lc, null, { roughness: 0.45, clearcoat: 0.3 }));
    const rimL = mesh(new T.TorusGeometry(R * 1.0, 0.05, 10, 48), MAT.ceramic(lc, null, { roughness: 0.45 })); rimL.rotation.x = Math.PI / 2; rimL.position.y = 0.04;
    const cr = creamSwirl(0.22, 0.26, '#FFFBF4'); cr.position.y = 0.5;
    const ch = mesh(new T.SphereGeometry(0.09, 16, 12), MAT.shiny('#D8203A', { roughness: 0.1 })); ch.position.y = 0.82;
    const stem = mesh(new T.TubeGeometry(new T.QuadraticBezierCurve3(new T.Vector3(0, 0.9, 0), new T.Vector3(0.03, 1.02, 0), new T.Vector3(0.1, 1.08, 0)), 8, 0.012, 5), MAT.matte('#5A7A2A'));
    const spr = new T.Group(); ['#FFFFFF', '#FF8FB0', '#FFE38A', '#9FD3FF'].forEach((c, i) => { for (let k = 0; k < 4; k++) { const a = (i * 4 + k) * 1.7, rr2 = R * (0.45 + 0.4 * ((k * 7 + i * 3) % 5) / 5), y = 0.52 * (1 - Math.pow(rr2 / (R * 1.02), 2)) + 0.03; const d = mesh(new T.CapsuleGeometry(0.018, 0.05, 3, 6), MAT.shiny(c)); d.position.set(Math.cos(a) * rr2, Math.max(0.06, y), Math.sin(a) * rr2); d.rotation.set(a, a * 2, 0); spr.add(d); } });
    cap.add(dome, rimL, cr, ch, stem, spr); cap.position.y = cu.capY - 0.02; g.add(cap);
  }
  if (lid === 'cap') {   // 棒球帽杯蓋
    const R = cu.r(cu.capY) + 0.2, cap = new T.Group(); cap.name = 'lid';
    const crown = mesh(lathe([[R, 0], [R * 0.99, 0.14], [R * 0.88, 0.34], [R * 0.6, 0.5], [0, 0.56]], 48), MAT.ceramic('#FFF6F2', null, { roughness: 0.6, clearcoat: 0.1 }));
    const band = mesh(new T.CylinderGeometry(R * 1.005, R * 1.01, 0.1, 48, 1, true), MAT.ceramic('#F7B8C8', null, { roughness: 0.6, side: T.DoubleSide })); band.position.y = 0.05;
    const bs = new T.Shape(); bs.absarc(0, 0, R * 1.75, Math.PI * 0.22, Math.PI * 0.78, false); bs.absarc(0, 0, R * 0.92, Math.PI * 0.78, Math.PI * 0.22, true);
    const brim = mesh(new T.ExtrudeGeometry(bs, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.03, bevelSegments: 2, curveSegments: 24 }), MAT.ceramic('#F7B8C8', null, { roughness: 0.55 })); brim.rotation.x = Math.PI / 2 + 0.12; brim.position.set(0, 0.08, 0);
    const btn = mesh(new T.SphereGeometry(0.07, 12, 8), MAT.ceramic('#F7B8C8')); btn.position.y = 0.56; btn.scale.y = 0.5;
    const patch = mesh(new T.CircleGeometry(0.16, 24), MAT.ceramic('#F7B8C8', null, { roughness: 0.7 })); patch.position.set(0, 0.3, R * 0.83); patch.rotation.x = -0.55;
    cap.add(crown, band, brim, btn, patch); cap.position.y = cu.capY - 0.02; g.add(cap);
  }
  if (lid === 'flat') { const fl = mesh(lathe([[cu.r(cu.capY) + 0.1, cu.capY - 0.05], [cu.r(cu.capY) + 0.12, cu.capY + 0.12], [cu.r(cu.capY) * 0.85, cu.capY + 0.2], [0, cu.capY + 0.2]], 48), MAT.paper(p.lidc || '#F6F3EE')); fl.name = 'lid'; g.add(fl); }
  // 吸管
  if (p.straw && (lid !== 'film' || state.pierced)) {
    const len = (cu.capY - cu.base) + 1.4, w = p.strawW || 0.13;
    const sm = new T.MeshPhysicalMaterial({ color: p.strawStripe ? '#FFFFFF' : p.straw, map: p.strawStripe ? TEX.stripe(p.straw) : null, transparent: true, opacity: 0.88, roughness: 0.2, clearcoat: 0.8, side: T.DoubleSide });
    const cy = cu.base + len / 2 + 0.1, lean = Math.tan(0.14) * (cu.capY - cy), neck = Math.min(cu.r(cu.capY), cu.r(cu.capY - 0.25)), sz = neck < 0.7 ? 0.05 : 0.1, sx = Math.min(0.18, Math.sqrt(Math.max(0, Math.pow(neck - w - 0.05, 2) - sz * sz)) - lean);
    const st = mesh(new T.CylinderGeometry(w, w, len, 18, 1, true), sm); st.position.set(sx, cy, sz); st.rotation.z = -0.14; st.name = 'straw'; st.renderOrder = 4; g.add(st);
    if (p.topper === 'berry') { const tp = new T.Group(), bb = mesh(lathe([[0, 0], [0.12, 0.03], [0.2, 0.12], [0.22, 0.24], [0.19, 0.34], [0.1, 0.4], [0, 0.41]], 24), new T.MeshPhysicalMaterial({ map: TEX.strawberry(), roughness: 0.3, clearcoat: 0.8 })); bb.rotation.x = Math.PI; bb.position.y = 0.42; const cal = mesh(starGeo(0.15, 0.42, 0.03), MAT.food('#3F8A3A')); cal.rotation.x = -Math.PI / 2; cal.position.y = 0.44; tp.add(bb, cal); tp.position.set(0, len / 2 - 0.05, 0); st.add(tp); }
  }
  return g;
}
// 掛壁水果片：每片照著杯子內壁彎（方形、多面杯貼平在某一面上），外側離玻璃 4 公釐、在液體表面前面，不會穿出杯壁
const RIND = { lemon: '#F2C81F', orange: '#F28A1E', lime: '#5FA83A', grapefruit: '#F2795E', kiwi: '#8A6A3A' };
function fruitSlices(f, cu, y0, yTop) {
  const kind = f.kind || 'lemon', round = !!RIND[kind], n = f.n || 3, rs = f.r || (kind === 'strawberry' ? 0.32 : 0.4), th = round ? 0.045 : 0.03, geos = [], rims = [], flat = cu.seg <= 8;
  for (let i = 0; i < n; i++) {
    const a = flat ? cu.rot + Math.PI / cu.seg + (i % cu.seg) * TAU / cu.seg : CUP[cu.k] && CUP[cu.k].bear ? 1.45 + i * 3.4 / Math.max(1, n - 1) : 0.6 + i * 1.9;   // 小熊杯：避開正面的臉和手
    let yc = y0 + (yTop - y0) * (0.25 + 0.6 * i / Math.max(1, n - 1)); yc = Math.max(y0 + rs + 0.03, Math.min(yTop - rs * 0.55, yc));
    if (yc - rs < y0) continue;
    // 正面用分圈的圓盤（扇形大三角形彎在圓柱上會切進液體裡，只剩上下兩塊看得到），側邊是很薄的一圈果皮
    const spin = (i * 1.3) % TAU, face = new T.RingGeometry(0, rs, 32, 6).rotateZ(spin).translate(0, 0, th / 2), sa = Math.sin(a), ca = Math.cos(a);
    const bend = (geo) => { const P = geo.attributes.position; for (let k = 0; k < P.count; k++) { const lx = P.getX(k), ly = P.getY(k), lz = P.getZ(k), Y = yc + ly, wall = cu.wall(Y) - 0.004, rho = wall - (th / 2 - lz); if (flat) P.setXYZ(k, sa * rho + ca * lx, Y, ca * rho - sa * lx); else { const t = a + lx / Math.max(0.3, wall); P.setXYZ(k, Math.sin(t) * rho, Y, Math.cos(t) * rho); } } geo.computeVertexNormals(); return geo; };
    geos.push(bend(face.toNonIndexed()));
    if (round) rims.push(bend(new T.CylinderGeometry(rs * 0.985, rs * 0.985, th, 40, 1, true).rotateX(Math.PI / 2).toNonIndexed()));
  }
  if (!geos.length) return null;
  // 不透明＋alphaTest 裁形：不會和液體、玻璃排序打架；兩面都畫，從杯口往下看也看得到背面
  const g = new T.Group(); g.name = 'fruit';
  const m = mesh(T.mergeGeometries(geos, false), new T.MeshStandardMaterial({ map: TEX.wallFruit(kind), alphaTest: 0.45, roughness: 0.35, side: T.DoubleSide })); m.castShadow = false; m.renderOrder = 2; g.add(m);
  if (rims.length) { const rm = mesh(T.mergeGeometries(rims, false), new T.MeshStandardMaterial({ color: RIND[kind], roughness: 0.5, side: T.DoubleSide })); rm.castShadow = false; g.add(rm); }
  return g;
}
export function creamSwirl(r, h, c) {
  const pts = []; const n = 22; for (let i = 0; i <= n; i++) { const t = i / n, y = t * h, rr = r * (1 - t * 0.92) * (1 + 0.08 * Math.sin(t * Math.PI * 7)); pts.push([Math.max(0.01, rr), y]); } pts.push([0, h + 0.02]);
  const geo = lathe(pts, 40), p = geo.attributes.position, v = new T.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const a = Math.atan2(v.z, v.x), k = 1 + 0.12 * Math.sin(a * 8 + v.y * 9); p.setXYZ(i, v.x * k, v.y, v.z * k); }
  geo.computeVertexNormals();
  return mesh(geo, new T.MeshPhysicalMaterial({ color: c || '#FFFBF4', roughness: 0.45, sheen: 0.5, sheenColor: new T.Color('#FFFFFF'), clearcoat: 0.2 }));
}
export function starGeo(r, k = 0.5, d = 0.2) { const s = new T.Shape(); for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * k : r, a = -Math.PI / 2 + i * Math.PI / 5; if (i) s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); } s.closePath(); const g = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: d * 0.4, bevelSize: r * 0.08, bevelSegments: 3 }); g.center(); return g; }
export function heartGeo(r, d = 0.3) { const s = new T.Shape(); s.moveTo(0, -r * 0.9); s.bezierCurveTo(-r * 1.4, r * 0.1, -r * 0.7, r * 1.2, 0, r * 0.45); s.bezierCurveTo(r * 0.7, r * 1.2, r * 1.4, r * 0.1, 0, -r * 0.9); const g = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: d * 0.35, bevelSize: r * 0.12, bevelSegments: 4 }); g.center(); return g; }
export function bearGeo(r) { const parts = [new T.SphereGeometry(r, 14, 10).scale(1, 1.1, 0.8)]; [[-0.62, 0.78], [0.62, 0.78]].forEach((q) => parts.push(new T.SphereGeometry(r * 0.38, 10, 8).translate(q[0] * r, q[1] * r, 0))); return T.mergeGeometries(parts.map((g) => g.toNonIndexed()), false); }

// ---------------------------------------------------------------- 組合一道菜
export const DISH = {};
export function place(o, p, ctx) {
  const s = ctx.surf || { y: 0, r: 1 };
  if (p.at) { const a = p.at[0] * Math.PI / 180, r = (p.at[1] || 0) * s.r; o.position.set(Math.sin(a) * r, s.y + (p.at[2] || 0), Math.cos(a) * r); }
  else if (p.cell != null && ctx.cells) { const c = ctx.cells[p.cell]; o.position.set(c.x + (p.dx || 0), c.y + (p.dy || 0), c.z + (p.dz || 0)); }
  else if (p.pos) o.position.set(p.pos[0], p.pos[1] + (p.onSurf === false ? 0 : s.y), p.pos[2]);
  else o.position.y = s.y;
  if (p.rot) o.rotation.set(p.rot[0] || 0, p.rot[1] || 0, p.rot[2] || 0);
  if (p.ry != null) o.rotation.y = p.ry;
  if (p.s) o.scale.multiplyScalar(p.s);
}
export function buildDish(item, o = {}) {
  const m = item.m || {}, ctx = { rnd: rng(hash(item.id || 'x')), units: [], recipe: o.recipe || {}, hot: !!m.hot, cold: m.cold != null ? m.cold : (m.c === 'cup' && !/mug|teacup|paper/.test((m.cp || {}).kind || '')), state: o.state || {}, id: item.id };
  const root = new T.Group(); root.name = item.id || 'dish';
  const mods = typeof o.mods === 'function' ? o.mods : null;
  const cp = Object.assign({}, m.cp || {}, o.cp || {});
  if (m.c && CONT[m.c]) { const c = CONT[m.c](cp, ctx); c.name = 'container'; root.add(c); }
  let layers = (m.L || []).slice();
  if (mods) layers = mods(layers, ctx) || layers;
  layers.forEach((L, i) => {
    const k = L[0], p = Object.assign({}, L[1] || {});
    if (k === 'drink') { const d = drink(p, ctx, o.state || {}); root.add(d); return; }
    const f = DISH[k]; if (!f) return;
    const obj = f(p, ctx); if (!obj) return;
    obj.userData.layer = i; obj.userData.k = k;
    if (!p.free && !obj.userData.free) place(obj, p, ctx);
    root.add(obj);
    if (p.eat) ctx.units.push({ obj, k, eat: p.eat, inside: p.inside, i });
  });
  root.traverse((x) => { if (x.isMesh && x.castShadow !== false && !(x.material && x.material.transparent)) x.castShadow = true; });
  root.userData.ctx = ctx;
  return root;
}

// ---------------------------------------------------------------- 縮圖：同一個離屏舞台畫每道菜，存在記憶體與 IndexedDB
let thumbStage = null, thumbQ = [], thumbBusy = false;
const thumbMem = new Map();
const IDB = (() => { let dbp = null; const open = () => dbp || (dbp = new Promise((res) => { try { const r = indexedDB.open('warmth-eats', 1); r.onupgradeneeded = () => { r.result.createObjectStore('thumbs'); r.result.createObjectStore('photos'); }; r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch (e) { res(null); } })); return { get: (s, k) => open().then((db) => db ? new Promise((res) => { const q = db.transaction(s).objectStore(s).get(k); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }) : null), put: (s, k, v) => open().then((db) => db ? new Promise((res) => { const tx = db.transaction(s, 'readwrite'); tx.objectStore(s).put(v, k); tx.oncomplete = () => res(true); tx.onerror = () => res(false); }) : false), del: (s, k) => open().then((db) => db && db.transaction(s, 'readwrite').objectStore(s).delete(k)) }; })();
export { IDB };
export const ART_VER = 'v2';
export function thumb(item, size = 320, o = {}) {
  const key = (item.id || 'x') + '@' + ART_VER + (o.key || '') + size;
  if (thumbMem.has(key)) return Promise.resolve(thumbMem.get(key));
  return IDB.get('thumbs', key).then((blob) => {
    if (blob) { const u = URL.createObjectURL(blob); thumbMem.set(key, u); return u; }
    return new Promise((res) => { thumbQ.push({ item, size, o, key, res }); pump(); });
  });
}
/* 軟體算圖（沒有顯示卡，例如 SwiftShader）：第一次用到的 shader 要在 GPU 那邊現場編譯，連結 shader、toBlob 讀回畫面時主執行緒都要等它
   （第一張縮圖一等好幾秒，整頁叫不動）。所以先只編 shader、等 GPU 做完（fence，不卡主執行緒）再畫，畫完也等 GPU 做完再讀。有顯示卡時照原本馬上畫、馬上讀。
   畫之前再一支一支先問好每支 shader 的資料（第一次用到時要同步問 GPU，GPU 正忙時一問就卡；全部擠在同一張裡問會卡很久，所以每支分開在不同的 task 問）。 */
let gpuSoft = null;
function softGPU(r) {
  if (gpuSoft == null) {
    gpuSoft = false;
    try { const gl = r.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); gpuSoft = !!gl.fenceSync && /swiftshader|llvmpipe|software|softpipe|basic render/i.test(String(x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER))); } catch (e) { gpuSoft = false; }
  }
  return gpuSoft;
}
function gpuIdle(r) {
  return new Promise((res) => {
    const gl = r.getContext(), t0 = performance.now();
    let s = null;
    try { s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); } catch (e) { s = null; }
    if (!s) { res(); return; }
    const poll = () => { let ok = true; try { ok = gl.getSyncParameter(s, gl.SYNC_STATUS) === gl.SIGNALED; } catch (e) { ok = true; } if (ok || performance.now() - t0 > 20000) { try { gl.deleteSync(s); } catch (e) { /* 略過 */ } res(); } else setTimeout(poll, 32); };
    setTimeout(poll, 32);
  });
}
const gpuAsked = new WeakSet();
function gpuAsk(r) {
  const list = (r.info.programs || []).filter((p) => !gpuAsked.has(p));
  return new Promise((res) => {
    const next = () => { const p = list.shift(); if (!p) { res(); return; } gpuAsked.add(p); try { p.getUniforms(); p.getAttributes(); } catch (e) { /* 略過 */ } setTimeout(next, 0); };
    next();
  });
}
function pump() {
  if (thumbBusy || !thumbQ.length) return;
  thumbBusy = true;
  const job = thumbQ.shift();
  const fail = (e) => { console.error('thumb', job.item && job.item.id, e); thumbBusy = false; job.res(''); setTimeout(pump, 0); };
  const take = (st) => { try { st.renderer.domElement.toBlob((b) => { thumbBusy = false; if (b) { IDB.put('thumbs', job.key, b); const u = URL.createObjectURL(b); thumbMem.set(job.key, u); job.res(u); } else job.res(''); setTimeout(pump, 0); }, 'image/webp', 0.9); } catch (e) { fail(e); } };
  const run = () => {
    try {
      if (!thumbStage) { const cv = document.createElement('canvas'); thumbStage = makeStage(cv, { keep: true, dpr: 1, shadow: 1024, shadowOp: 0.18 }); }
      const st = thumbStage; st.resize(job.size, job.size); st.clear();
      const g = buildDish(job.item, job.o); st.root.add(g);
      st.orbit.theta = job.o.theta == null ? 0.5 : job.o.theta; st.orbit.phi = job.o.phi == null ? 0.95 : job.o.phi;
      st.frame(g, job.o.pad || 1.08);
      if (softGPU(st.renderer)) {
        st.renderer.compile(st.scene, st.cam);
        gpuIdle(st.renderer).then(() => gpuAsk(st.renderer)).then(() => { st.render(); return gpuIdle(st.renderer); }).then(() => take(st), fail);
        return;
      }
      st.render();
      take(st);
    } catch (e) { fail(e); }
  };
  (window.requestIdleCallback || ((f) => setTimeout(f, 16)))(run);
}
export function clearThumbs() { thumbMem.clear(); }

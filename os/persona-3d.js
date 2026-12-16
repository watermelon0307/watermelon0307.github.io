/* 人格香水工坊的 3D 香水（os/persona-3d.js，ES module；persona.js 需要時才 import）
 * window.PS3D：
 *   .attach(el) / .detach()   唯一那張 3D 畫布搬進 el（調香台、封瓶台共用）；搬走就不畫
 *   .set(rc, { tag, sign })   照配方換瓶身、材質、瓶蓋、裝飾、液體、特效、吊牌（sign＝吊牌上署名的角色名）
 *   .drip(顏色, 幾滴)          滴管滴香精：瓶塞自動打開，一滴一滴落進瓶裡，液面起漣漪；落下時發 'ps3d-drop' 事件
 *   .hover(true/false, 顏色)   滴管停在瓶口上方（拖著香精經過瓶子時）
 *   .shake() / .spray() / .cork(開或關) / .zoom(倍率) / .spin(速度)
 *   .snap(rc, 寬, 高, opt)      同一張畫布拍一張去背 PNG（列表的瓶子小圖都是這樣拍的）；.thumbs([...], cb) 排隊慢慢拍
 * - 36 款瓶身照 PSBottles.DEF 的形狀資料即時組出來：擠出（愛心、貝殼、星星…）、旋轉成形（兔子、蛋糕、鑽石…）、球體、圓餅
 * - 液體：瓶身內縮一圈的同形狀，著色器照高度分層（下＝後調、上＝前調）；液面在世界座標永遠水平，會晃、會起漣漪、搖的時候有氣泡
 * - 玻璃用 transmission（真的折射瓶裡的液體），外面套一層菲涅耳描邊（冰裂紋、星河亮點也畫在這層）
 * - 單指左右拖轉瓶子；data-orbit="full" 的容器還可以上下拖、雙指縮放；點瓶蓋可以拔開／蓋回
 * - 開不了 WebGL：PS3D.ok = false，persona.js 用 2D 的 SVG 瓶子 */
import * as T from '../vendor/three/three.min.js';
import { detectGPU } from './w3d-gpu.js';
import { loadLight, lightTexture, perfumeFallback } from './w3d-light.js';

const P = window.YWPersona, B = window.PSBottles;
const S = 1 / 50, X = (x) => (x - 70) * S, Y = (y) => (120 - y) * S, L = (v) => v * S;
const PI = Math.PI, RM = matchMedia('(prefers-reduced-motion: reduce)').matches;

let R = null, scene, cam, canvas, host = null, shadow = null, raf = 0, tPrev = 0, tAll = 0;
let rcCur = null, optCur = {}, cur = null, G = null;
let yaw = -0.5, pitch = 0.12, zoom = 1, vel = 0, idleAt = 0, camC = new T.Vector3(0, 0, 0), camD = 5;
const ptrs = new Map(); let drag = null, pinch = null;
let fillCur = 0, fillTo = 0, corkT = 0, corkTo = 0, corkManual = false, hoverOn = false, hoverC = '#ffffff', pipAt = 0, shakeT = 0, plume = 0, ripT = 9, sprayT = 9;
const MAT = {}, TONE = new Map(), BUILT = new Map(), THUMB = new Map(), FXS = {}, Q = [];
const RC = new T.Raycaster();

// ---------- 材質 ----------
const GL = {
  clear: { c: '#ffffff', r: 0.03, tr: 1, th: 0.35, ior: 1.46, e: '#8f6479', a: 0.62 },
  frost: { c: '#fff6ec', r: 0.42, tr: 0.9, th: 0.7, ior: 1.45, e: '#b08a72', a: 0.5, sh: '#fff1e2' },
  pearl: { c: '#fff4fa', r: 0.1, tr: 0.86, th: 0.4, ior: 1.5, ir: 1, e: '#9a7fb0', a: 0.55 },
  obsidian: { c: '#8a6a84', r: 0.05, tr: 0.85, th: 0.5, ior: 1.5, at: '#4a2244', ad: 1.1, e: '#22141e', a: 0.85 },
  rosemetal: { c: '#f4bcaa', r: 0.16, tr: 0.55, th: 0.3, ior: 1.5, m: 0.3, ir: 0.4, e: '#a0604f', a: 0.7 },
  emerald: { c: '#c8f2da', r: 0.03, tr: 1, th: 0.6, ior: 1.57, at: '#2f9a6a', ad: 0.95, e: '#2e6e50', a: 0.62 },
  crackle: { c: '#f5fcff', r: 0.05, tr: 1, th: 0.5, ior: 1.5, e: '#6f93ad', a: 0.6, ck: 1 },
  galaxy: { c: '#a3a9f5', r: 0.06, tr: 0.7, th: 0.5, ior: 1.5, at: '#3a2f99', ad: 0.5, e: '#2e2580', a: 0.75, sp: 1 },
  sakura: { c: '#ffd9e6', r: 0.08, tr: 0.9, th: 0.45, ior: 1.5, ir: 0.5, at: '#f5a9c2', ad: 1.2, e: '#b06a86', a: 0.6 }
};
const FINM = { gold: ['#e9c46f', 0.26, 1], rose: ['#e9ab98', 0.28, 1], pearl: ['#dcd9e8', 0.22, 1], black: ['#2e2629', 0.34, 0.85] };
const SER = {
  1: { satin: '#f3a6bf', petal: '#f6b3c8', jewel: '#ff86ab' }, 2: { satin: '#2b1b27', petal: '#3a0a1c', jewel: '#c0245a' },
  3: { satin: '#9fd3ec', petal: '#d3effa', jewel: '#59c3e6' }, 4: { satin: '#7a74d6', petal: '#bdb8f6', jewel: '#8e6cf2' },
  5: { satin: '#99203a', petal: '#c93a57', jewel: '#d8284c' }, 6: { satin: '#d9c08a', petal: '#fbf6ec', jewel: '#3fb886' }
};

function cv(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; }

function materials() {
  MAT.glass = new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.03, metalness: 0, transmission: 1, thickness: 0.35, ior: 1.46, clearcoat: 1, clearcoatRoughness: 0.04, specularIntensity: 1, envMapIntensity: 1.3 });
  MAT.glassF = MAT.glass.clone(); MAT.glassF.flatShading = true;
  MAT.metal = new T.MeshStandardMaterial({ color: 0xe9c46f, metalness: 1, roughness: 0.26, envMapIntensity: 1.25 });
  MAT.metalD = MAT.metal.clone(); MAT.metalD.side = T.DoubleSide;
  MAT.wire = new T.MeshStandardMaterial({ color: 0xe9c46f, metalness: 1, roughness: 0.3, wireframe: true });
  MAT.pearl = new T.MeshPhysicalMaterial({ color: 0xfff6f3, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.1, iridescence: 0.85, iridescenceIOR: 1.6, sheen: 0.6, sheenColor: new T.Color('#ffd9e6') });
  MAT.iri = MAT.pearl.clone(); MAT.iri.color.set('#e8dcff'); MAT.iri.iridescence = 1;
  MAT.tint = new T.MeshPhysicalMaterial({ color: 0xffc8da, roughness: 0.04, transmission: 0.9, thickness: 0.5, ior: 1.5, clearcoat: 1, attenuationColor: new T.Color('#ffc8da'), attenuationDistance: 0.5 });
  MAT.tintF = MAT.tint.clone(); MAT.tintF.flatShading = true;
  MAT.ink = new T.MeshPhysicalMaterial({ color: '#1d1418', roughness: 0.2, clearcoat: 1 });
  MAT.wing = new T.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.2, transparent: true, opacity: 0.55, side: T.DoubleSide, iridescence: 1, depthWrite: false });
  MAT.honey = new T.MeshPhysicalMaterial({ color: '#f2b23c', roughness: 0.08, transmission: 0.6, thickness: 0.3, ior: 1.5, clearcoat: 1, attenuationColor: new T.Color('#d98a12'), attenuationDistance: 0.3 });
  const lace = cv(512, 64, (g, w, h) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, 14);
    for (let x = 0; x < w; x += 32) { g.beginPath(); g.arc(x + 16, 40, 18, 0, PI * 2); g.fill(); }
    g.globalCompositeOperation = 'destination-out';
    for (let x = 0; x < w; x += 32) { g.beginPath(); g.arc(x + 16, 38, 7, 0, PI * 2); g.fill(); g.beginPath(); g.arc(x, 22, 4, 0, PI * 2); g.fill(); for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(x + 8 + k * 8, 8, 2.2, 0, PI * 2); g.fill(); } }
  });
  lace.wrapS = T.RepeatWrapping; lace.repeat.set(2, 1);
  MAT.lace = new T.MeshStandardMaterial({ color: '#fffaf6', map: lace, alphaTest: 0.45, side: T.DoubleSide, roughness: 0.7 });
  MAT.laceB = MAT.lace.clone(); MAT.laceB.color.set('#2a1d26');
  MAT.stripe = new T.MeshStandardMaterial({ roughness: 0.55, map: cv(256, 8, (g, w) => { for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#fff4ee' : '#f4a9c0'; g.fillRect(i * w / 12, 0, w / 12 + 1, 8); } }) });
  MAT.bee = new T.MeshStandardMaterial({ roughness: 0.5, map: cv(8, 128, (g) => { for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#2a1d18' : '#f6c63e'; g.fillRect(0, i * 128 / 6, 8, 128 / 6 + 1); } }) });
  MAT.rim = new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uEdge: { value: new T.Color('#8f6479') }, uA: { value: 0.62 }, uCrack: { value: 0 }, uSpark: { value: 0 }, uTime: { value: 0 } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main() { vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uEdge; uniform float uA; uniform float uCrack; uniform float uSpark; uniform float uTime;
      varying vec3 vN; varying vec3 vV; varying vec3 vP;
      float h1(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      vec3 h3(vec3 p) { return fract(sin(vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)))) * 43758.5453); }
      float cell(vec3 p) {
        vec3 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
        for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
          vec3 g = vec3(float(x), float(y), float(z)); vec3 r = g + h3(i + g) - f; float d = dot(r, r);
          if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
        }
        return sqrt(d2) - sqrt(d1);
      }
      void main() {
        float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.4);
        vec4 col = vec4(uEdge, clamp(f * uA, 0.0, uA));
        if (uCrack > 0.5) { float e = cell(vP * 7.0); float ln = 1.0 - smoothstep(0.015, 0.06, e); col.rgb = mix(col.rgb, vec3(1.0), ln); col.a = max(col.a, ln * 0.6); }
        if (uSpark > 0.5) {
          vec3 q = vP * 30.0; vec3 id = floor(q); float r = h1(id);
          if (r > 0.88) { float d = length(fract(q) - 0.5); float s = smoothstep(0.28, 0.0, d) * (0.45 + 0.55 * sin(uTime * 3.0 + r * 60.0)); col.rgb = mix(col.rgb, vec3(1.0, 0.95, 0.82), s); col.a = max(col.a, s); }
        }
        gl_FragColor = col;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  MAT.liquid = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: {
      uCol: { value: Array.from({ length: 8 }, () => new T.Color()) }, uStop: { value: new Array(8).fill(1) }, uN: { value: 1 },
      uFill: { value: 0 }, uBot: { value: -1 }, uTime: { value: 0 }, uEdgeW: { value: 0.1 }, uMode: { value: 0 }, uSwirl: { value: 0 },
      uPlume: { value: 0 }, uPlumeC: { value: new T.Color() }, uRip: { value: 0 }, uRipT: { value: 9 }, uC: { value: new T.Vector2() }
    },
    vertexShader: `varying vec3 vW; varying vec3 vN; varying vec3 vV;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mv = viewMatrix * w; vV = -mv.xyz; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uCol[8]; uniform float uStop[8]; uniform int uN; uniform float uFill; uniform float uBot; uniform float uTime;
      uniform float uEdgeW; uniform int uMode; uniform float uSwirl; uniform float uPlume; uniform vec3 uPlumeC; uniform float uRip; uniform float uRipT; uniform vec2 uC;
      varying vec3 vW; varying vec3 vN; varying vec3 vV;
      float h1(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      void main() {
        float d = length(vW.xz - uC);
        float wave = (sin(vW.x * 5.0 + uTime * 1.7) * 0.012 + sin(vW.z * 6.0 + uTime * 1.3) * 0.01) * (1.0 + uSwirl * 4.0);
        wave += uRip * sin(d * 40.0 - uRipT * 11.0) * exp(-d * 4.0 - uRipT * 1.6) * 0.03;
        float surf = uFill + wave;
        if (vW.y > surf) discard;
        float t = clamp((vW.y - uBot) / max(uFill - uBot, 0.001), 0.0, 1.0);
        t += uSwirl * 0.2 * sin(vW.x * 9.0 + vW.z * 7.0 + uTime * 5.0) * sin(vW.y * 11.0 - uTime * 3.0);
        vec3 c = uCol[0];
        for (int i = 1; i < 8; i++) { if (i < uN) c = mix(c, uCol[i], smoothstep(uStop[i] - uEdgeW, uStop[i] + uEdgeW, t)); }
        float pl = uPlume * smoothstep(uFill - 0.4 * uPlume - 0.05, uFill, vW.y + 0.06 * sin(vW.x * 18.0 + vW.z * 11.0 + uTime * 4.0));
        c = mix(c, uPlumeC, clamp(pl, 0.0, 1.0) * 0.85);
        vec3 col;
        if (!gl_FrontFacing) { col = mix(c, vec3(1.0), 0.22); }
        else {
          vec3 n = normalize(vN), v = normalize(vV);
          float fr = pow(1.0 - abs(dot(n, v)), 2.0);
          float lam = 0.62 + 0.38 * max(dot(n, normalize(vec3(-0.45, 0.6, 0.65))), 0.0);
          col = c * lam * (0.9 + 0.2 * (1.0 - fr)) + fr * 0.18 + smoothstep(0.035, 0.0, surf - vW.y) * 0.3;
          if (uMode == 1) { vec3 ir = 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + fr * 1.4 + vW.y * 1.8 + uTime * 0.08)); col = mix(col, ir, 0.12 + 0.25 * fr); col += 0.07 * sin(vW.y * 38.0 + vW.x * 24.0 + uTime * 1.4); }
          if (uMode == 2) { float r = h1(floor(vW * 95.0 + vec3(0.0, uTime * 0.6 * uSwirl, 0.0))); col += step(0.982, r) * (0.55 + 0.45 * sin(uTime * 4.0 + r * 90.0)); }
          if (uMode == 3) { vec3 q = vW * 58.0; float r = h1(floor(q)); float low = 1.0 - smoothstep(0.0, 0.32 + uSwirl * 0.68, t); float s = step(0.955, r) * low * smoothstep(0.42, 0.1, length(fract(q) - 0.5)); col = mix(col, vec3(1.0, 0.86, 0.5), s); }
          if (uSwirl > 0.02) { vec3 q = vec3(vW.x * 26.0, vW.y * 26.0 - uTime * 6.0, vW.z * 26.0); float r = h1(floor(q)); if (r > 0.86) { float dd = length(fract(q).xy - 0.5); col += smoothstep(0.32, 0.26, dd) * smoothstep(0.14, 0.22, dd) * 0.55 * uSwirl; } }
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  MAT.drop = new T.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.08, clearcoat: 1 });
  MAT.pipGlass = new T.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.05, transparent: true, opacity: 0.32, clearcoat: 1, depthWrite: false });
  MAT.pipLiq = new T.MeshBasicMaterial({ color: '#ffffff' });
}
function tone(kind, col) {
  const k = kind + col; let m = TONE.get(k); if (m) return m;
  const soft = new T.Color(col).lerp(new T.Color('#ffffff'), 0.55);
  if (kind === 'satin') m = new T.MeshPhysicalMaterial({ color: col, roughness: 0.5, sheen: 1, sheenColor: soft, sheenRoughness: 0.35 });
  else if (kind === 'petal') m = new T.MeshPhysicalMaterial({ color: col, roughness: 0.55, sheen: 0.8, sheenColor: soft, side: T.DoubleSide });
  else if (kind === 'gloss') m = new T.MeshPhysicalMaterial({ color: col, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08 });
  else if (kind === 'jewel') m = new T.MeshPhysicalMaterial({ color: col, roughness: 0.04, transmission: 0.5, thickness: 0.25, ior: 1.7, clearcoat: 1, flatShading: true });
  else m = new T.MeshStandardMaterial({ color: col, roughness: 0.75 });
  TONE.set(k, m); return m;
}
function setGlass(id) {
  const g = GL[id] || GL.clear;
  [MAT.glass, MAT.glassF].forEach((m) => {
    m.color.set(g.c); m.roughness = g.r; m.transmission = g.tr; m.thickness = g.th; m.ior = g.ior; m.metalness = g.m || 0;
    m.iridescence = g.ir || 0; m.attenuationColor.set(g.at || '#ffffff'); m.attenuationDistance = g.ad || Infinity;
    m.sheen = g.sh ? 0.6 : 0; if (g.sh) m.sheenColor.set(g.sh);
  });
  const u = MAT.rim.uniforms; u.uEdge.value.set(g.e); u.uA.value = g.a; u.uCrack.value = g.ck || 0; u.uSpark.value = g.sp || 0;
}
function setFinish(id) { const f = FINM[id] || FINM.gold; [MAT.metal, MAT.metalD, MAT.wire].forEach((m) => { m.color.set(f[0]); m.roughness = f[1]; m.metalness = f[2]; }); }

// ---------- 小工具（座標都用 140×200 的畫布單位；z 往鏡頭是正） ----------
function mesh(geo, mat, x, y, z) { const m = new T.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); return m; }
const add = (o) => { G.add(o); return o; };
const v3 = (x, y, z) => new T.Vector3(X(x), Y(y), L(z || 0));
const SPH = (r, a, b) => new T.SphereGeometry(L(r), a || 20, b || 14);
function M(geo, mat, x, y, z) { return add(mesh(geo, mat, X(x), Y(y), L(z || 0))); }
function ball(r, mat, x, y, z, s) { const m = M(SPH(r, r > 8 ? 36 : 18, r > 8 ? 26 : 12), mat, x, y, z); if (s) m.scale.set(s[0], s[1], s[2]); return m; }
function cyl(rt, rb, h, x, y, mat, seg, z) { return M(new T.CylinderGeometry(L(rt), L(rb), L(h), seg || 40), mat || MAT.metal, x, y, z); }
function ring(r0, r, mat, x, y, z, flat) { const m = M(new T.TorusGeometry(L(r0), L(r), 10, Math.max(24, Math.round(r0 * 2.4))), mat || MAT.metal, x, y, z); if (flat) m.rotation.x = PI / 2; return m; }
function curveOf(pts, closed) { return new T.CatmullRomCurve3(pts.map((p) => v3(p[0], p[1], p[2])), !!closed); }
function tube(pts, r, mat, closed) { return add(new T.Mesh(new T.TubeGeometry(curveOf(pts, closed), Math.max(20, pts.length * 12), L(r), 8, !!closed), mat || MAT.metal)); }
function beads(pts, n, r, mat, closed) { const c = curveOf(pts, closed), geo = SPH(r, 12, 10); for (let i = 0; i <= n - (closed ? 1 : 0); i++) { const p = c.getPoint(i / n); add(mesh(geo, mat || MAT.pearl, p.x, p.y, p.z)); } }
function around(geo, mat, n, r0, y, cx, ph, fn) { for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2 + (ph || 0); const m = add(mesh(geo, mat, X(cx == null ? 70 : cx) + Math.sin(a) * L(r0), Y(y), Math.cos(a) * L(r0))); if (fn) fn(m, a, i); } }
function pivot(x, y, z, ry, rx, rz) { const p = new T.Group(); p.position.set(X(x), Y(y), L(z || 0)); p.rotation.set(rx || 0, ry || 0, rz || 0, 'YXZ'); G.add(p); return p; }
function rAtP(p, y) { for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i]; if (a[1] !== b[1] && (y - a[1]) * (y - b[1]) <= 0) return a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]); } return 0; }
function lathe(prof, mat, seg, ph, len) { return add(new T.Mesh(new T.LatheGeometry(prof.map((q) => new T.Vector2(L(q[0]), Y(q[1]))), seg || 48, ph || 0, len || PI * 2), mat)); }
function starPath(cx, cy, ro, ri) { let d = ''; for (let i = 0; i < 10; i++) { const r = i % 2 ? ri : ro, a = (-90 + i * 36) * PI / 180; d += (i ? 'L' : 'M') + (cx + r * Math.cos(a)).toFixed(1) + ' ' + (cy + r * Math.sin(a)).toFixed(1); } return d + 'Z'; }
// SVG 路徑（M L H V C Q Z，大小寫都可）→ THREE.Shape；local＝路徑原點就是物件原點
function shapeOf(d, local) {
  const tk = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g), sh = new T.Shape(), fx = local ? (v) => L(v) : X, fy = local ? (v) => -L(v) : Y;
  let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0;
  const isN = (t) => !/^[a-zA-Z]$/.test(t), n = () => parseFloat(tk[i++]);
  while (i < tk.length) {
    if (!isN(tk[i])) cmd = tk[i++]; else if (cmd === 'M') cmd = 'L'; else if (cmd === 'm') cmd = 'l';
    const rel = cmd === cmd.toLowerCase(), ox = rel ? x : 0, oy = rel ? y : 0;
    switch (cmd.toUpperCase()) {
      case 'M': x = ox + n(); y = oy + n(); sx = x; sy = y; sh.moveTo(fx(x), fy(y)); break;
      case 'L': x = ox + n(); y = oy + n(); sh.lineTo(fx(x), fy(y)); break;
      case 'H': x = ox + n(); sh.lineTo(fx(x), fy(y)); break;
      case 'V': y = oy + n(); sh.lineTo(fx(x), fy(y)); break;
      case 'C': { const a = ox + n(), b = oy + n(), c = ox + n(), e = oy + n(); x = ox + n(); y = oy + n(); sh.bezierCurveTo(fx(a), fy(b), fx(c), fy(e), fx(x), fy(y)); break; }
      case 'Q': { const a = ox + n(), b = oy + n(); x = ox + n(); y = oy + n(); sh.quadraticCurveTo(fx(a), fy(b), fx(x), fy(y)); break; }
      case 'Z': x = sx; y = sy; sh.closePath(); break;
      default: i++;
    }
  }
  return sh;
}
function extrude(sh, depth, bt, bs, seg, curve, off) {
  const g = new T.ExtrudeGeometry(sh, { depth: L(depth), bevelEnabled: true, bevelThickness: L(bt), bevelSize: L(bs), bevelOffset: L(off || 0), bevelSegments: seg || 4, curveSegments: curve || 40 });
  g.translate(0, 0, -L(depth) / 2); g.computeVertexNormals(); return g;
}
function slab(d, depth, mat, z, bt, bs, local) { const m = add(new T.Mesh(extrude(shapeOf(d, local), depth, bt == null ? 1.2 : bt, bs == null ? 0.8 : bs, 3, 24), mat)); m.position.z = L(z || 0); return m; }
function circleShape(c, r) { const s = new T.Shape(); s.absellipse(X(c[0]), Y(c[1]), L(r), L(r), 0, PI * 2, false, 0); return s; }

// ---------- 小零件 ----------
function bow(x, y, z, col, s, tails) {
  s = s || 1; const m = tone('satin', col), loop = new T.TorusGeometry(L(7 * s), L(2.6 * s), 10, 28);
  [-1, 1].forEach((sd) => {
    const o = M(loop, m, x + sd * 9 * s, y, z); o.scale.set(1.4, 0.85, 0.6); o.rotation.z = -sd * 0.35;
    if (tails !== false) { const t = M(new T.BoxGeometry(L(4 * s), L(18 * s), L(1.4 * s)), m, x + sd * 5 * s, y + 10 * s, z + 0.6); t.rotation.z = sd * 0.42; }
  });
  ball(4.2 * s, m, x, y + 0.5, z + 0.6);
}
function rose(x, y, z, col, s, leaves) {
  const pm = tone('petal', col), pg = SPH(6.2 * s, 18, 12);
  ball(4.2 * s, pm, x, y - 1.5 * s, z, [1, 1.2, 1]);
  [[5, 3.6, 0.35, 0], [7, 6.4, 0.8, 0.5]].forEach((r, row) => {
    for (let i = 0; i < r[0]; i++) { const pv = pivot(x, y + row * 1.6 * s, z, (i / r[0]) * PI * 2 + r[3]); const m = mesh(pg, pm, 0, 0, L(r[1] * s)); m.rotation.x = r[2]; m.scale.set(0.95, 0.75 + row * 0.1, 0.32); pv.add(m); }
  });
  if (leaves) [-1, 1].forEach((sd) => { const pv = pivot(x + sd * 9 * s, y + 7 * s, z, 0, 0, sd * 0.5); const m = mesh(SPH(5 * s, 14, 10), tone('satin', '#7fb26f'), 0, 0, 0); m.scale.set(1.5, 0.45, 0.9); pv.add(m); });
}
function rosette(x, y, z, col, s) {
  const pm = tone('petal', col); ball(2.2 * s, pm, x, y, z + 1);
  for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; ball(2.7 * s, pm, x + Math.cos(a) * 2.6 * s, y + Math.sin(a) * 2.6 * s, z, [1, 1, 0.5]); }
  [-1, 1].forEach((sd) => { const l = ball(2.6 * s, tone('satin', '#7fb26f'), x + sd * 5.5 * s, y + 3 * s, z - 0.5, [1.6, 0.6, 0.4]); l.rotation.z = sd * 0.5; });
}
function mini(x, y, s, z) {
  cyl(2.6 * s, 3 * s, 10 * s, x, y - 5 * s, tone('matte', '#f6efe2'), 12, z);
  ball(7 * s, tone('gloss', '#d9483f'), x, y - 10 * s, z, [1, 0.6, 1]);
  [[-3, -13, 3], [2.5, -14.5, 2], [0, -15, -3]].forEach((p) => ball(1.2 * s, tone('matte', '#fffaf2'), x + p[0] * s, y + p[1] * s, (z || 0) + p[2] * s));
}
// 一圈花瓣（部分旋轉面），上緣修成圓弧
function petalCup(prof, n, ph, mat, curl) {
  for (let i = 0; i < n; i++) {
    const len = (PI * 2 / n) * 1.18, st = ph + (i / n) * PI * 2, g = new T.LatheGeometry(prof.map((q) => new T.Vector2(L(q[0]), Y(q[1]))), 14, st, len);
    const pos = g.attributes.position, yb = Y(prof[0][1]), yt = Y(prof[prof.length - 1][1]);
    for (let k = 0; k < pos.count; k++) {
      const px = pos.getX(k), pz = pos.getZ(k); let a = Math.atan2(px, pz) - st; while (a < 0) a += PI * 2; while (a > PI * 2) a -= PI * 2;
      const u = Math.min(1, a / len), hh = Math.max(0, (pos.getY(k) - yb) / (yt - yb || 1));
      pos.setY(k, pos.getY(k) - (1 - Math.sin(u * PI)) * hh * hh * L(curl || 14));
    }
    g.computeVertexNormals(); add(new T.Mesh(g, mat));
  }
}
function links(pts, s) {
  const c = curveOf(pts, true), n = Math.max(12, Math.round(c.getLength() / L(2.8 * s))), geo = new T.TorusGeometry(L(1.5 * s), L(0.45 * s), 6, 14);
  for (let i = 0; i < n; i++) {
    const t = i / n, p = c.getPointAt(t), tg = c.getTangentAt(t), m = add(mesh(geo, MAT.metal, p.x, p.y, p.z));
    m.lookAt(p.clone().add(tg)); m.rotateY(PI / 2); if (i % 2) m.rotateX(PI / 2); m.scale.x = 1.5;
  }
  return c;
}

// ---------- 36 款瓶身各自的裝飾（c：瓶子資料；front(y, x)＝那一點瓶身正面的 z） ----------
const EX = {
  P001(c) { const zf = 20; beads([[36, 122, zf - 2], [52, 140, zf], [70, 150, zf + 0.5], [88, 140, zf], [104, 122, zf - 2]], 12, 2); bow(70, 88, 13, c.ser.satin, 1); ball(2.6, MAT.metal, 70, 187); },
  P002(c) {
    [-1, 1].forEach((sd) => {
      const p = pivot(70 + sd * 17, 104, 0, 0, 0, -sd * 0.3), ear = mesh(SPH(8, 24, 16), MAT.pearl, 0, L(24), 0), inner = mesh(SPH(5, 20, 12), tone('satin', '#f6b2c6'), 0, L(23), L(3.6));
      ear.scale.set(1, 3.2, 0.62); inner.scale.set(1, 2.8, 0.4); p.add(ear); p.add(inner);
      ball(2.4, MAT.ink, 70 + sd * 12, 134, c.front(134, 70 + sd * 12) - 0.6);
      ball(4.5, tone('matte', '#f7b9c9'), 70 + sd * 20, 145, c.front(145, 70 + sd * 20) - 1.4, [1, 0.6, 0.3]);
    });
    ball(2.2, tone('gloss', '#f08aa8'), 70, 141, c.front(141));
  },
  P003(c) {
    const cream = tone('matte', '#f2dcc2');
    [-1, 1].forEach((sd) => { ball(8, cream, 70 + sd * 19, 88, 0, [1, 1, 0.55]); ball(4.5, tone('matte', '#f3b9b0'), 70 + sd * 19, 88, 3.5, [1, 1, 0.3]); ball(2.2, MAT.ink, 70 + sd * 8.5, 100, c.front(100, 70 + sd * 8.5) - 0.3); });
    ball(8.5, cream, 70, 111, c.front(111) - 3, [1.15, 0.85, 0.55]); ball(3, MAT.ink, 70, 107, c.front(111) + 1.6);
    bow(70, 125, c.front(125) + 1, c.ser.satin, 0.62, false);
  },
  P004(c) {
    const seed = tone('gloss', '#f7d77a'), sg = SPH(1.4, 10, 8);
    for (let y = 110, row = 0; y <= 180; y += 9, row++) {
      const r = rAtP(c.b.p, y) + 0.2; if (r < 8) continue;
      const n = Math.max(6, Math.round(r * 0.36));
      for (let i = 0; i < n; i++) { const a = ((i + (row % 2) * 0.5) / n) * PI * 2, m = add(mesh(sg, seed, Math.sin(a) * L(r), Y(y), Math.cos(a) * L(r))); m.rotation.y = a; m.scale.set(0.7, 1.2, 0.5); }
    }
    around(SPH(7, 16, 10), tone('satin', '#7fb86a'), 6, 12, 97, 70, 0, (m, a) => { m.rotation.set(0.45, a, 0, 'YXZ'); m.scale.set(0.5, 0.22, 1.5); });
  },
  P005() {
    const cream = tone('gloss', '#fff6ee'), pink = tone('gloss', '#f7b7c9');
    ring(41, 3.2, cream, 70, 148.5, 0, true); ring(29.5, 2.8, pink, 70, 115, 0, true);
    around(SPH(2.6, 12, 10), cream, 14, 41.6, 153, 70, 0.2, (m, a, i) => m.scale.set(1, 1.6 + (i % 3) * 0.6, 1));
    around(SPH(2.2, 12, 10), pink, 10, 30, 119, 70, 0.1, (m, a, i) => m.scale.set(1, 1.5 + (i % 2) * 0.8, 1));
    around(SPH(1.8, 10, 8), MAT.pearl, 28, 43, 170, 70); cyl(48, 46, 5, 70, 190.5);
  },
  P006() {
    cyl(40, 42, 7, 70, 187.5); ring(35.6, 2, tone('satin', '#f6b2c6'), 70, 110, 0, true);
    around(new T.CylinderGeometry(L(1.3), L(1.3), L(76), 10), MAT.metal, 8, 39, 146, 70, PI / 8);
    around(SPH(2.4), MAT.pearl, 8, 39, 108, 70, PI / 8); around(SPH(2.4), MAT.pearl, 8, 39, 184, 70, PI / 8);
  },
  P007(c) {
    const lace = tone('gloss', '#1b1218'), g = SPH(1.9, 10, 8), cy = Y(134);
    shapeOf(c.b.d).getSpacedPoints(64).forEach((p) => { const dx = p.x, dy = p.y - cy, k = Math.hypot(dx, dy) || 1; add(mesh(g, lace, p.x + dx / k * L(5.5), p.y + dy / k * L(5.5), 0)); });
    bow(70, 92, 12, '#f3a6bf', 0.75, false); ball(4, tone('jewel', c.ser.jewel), 70, 140, 19, [1, 1, 0.6]);
  },
  P008(c) {
    const zf = 15;
    [[112, 112], [28, 112], [70, 188]].forEach((p) => ball(3.6, MAT.metal, p[0], p[1], 0));
    [[60, 100], [80, 100], [60, 124], [80, 124]].forEach((p) => ball(1.8, MAT.metal, p[0], p[1], zf));
    ring(9, 1.2, MAT.metal, 70, 112, zf + 0.3); ball(5, tone('jewel', c.ser.jewel), 70, 112, zf + 1, [1, 1, 0.6]);
  },
  P009(c) {
    const pm = tone('petal', c.ser.petal);
    petalCup([[28, 190], [42, 180], [49, 166], [52, 152], [53, 140], [57, 131]], 5, 0, pm, 16);
    petalCup([[34, 192], [46, 184], [53, 172], [56, 160], [60, 152]], 5, PI / 5, pm, 12);
  },
  P010(c) {
    const zf = 17;
    M(new T.BoxGeometry(L(5), L(34), L(2)), MAT.metal, 70, 128, zf + 0.5); M(new T.BoxGeometry(L(22), L(5), L(2)), MAT.metal, 70, 120, zf + 0.5);
    [[56, 76], [84, 76], [104, 106], [92, 188], [48, 188], [36, 106]].forEach((p) => ball(2.6, MAT.metal, p[0], p[1], 0));
    ball(3, tone('jewel', c.ser.jewel), 70, 120, zf + 1.6);
  },
  P011() {
    const zf = 18;
    tube([[40, 107, 0], [40, 92, 0], [43, 76, 0], [54, 63, 0], [70, 58, 0], [86, 63, 0], [97, 76, 0], [100, 92, 0], [100, 107, 0]], 4.2, MAT.metal);
    slab('M70 132C66 132 63 135 63 139C63 142 65 144 67 145L65 156H75L73 145C75 144 77 142 77 139C77 135 74 132 70 132Z', 1, MAT.ink, zf + 0.2, 0.5, 0.4);
    ring(14, 1.6, MAT.metal, 70, 143, zf + 0.4);
    rosette(42, 112, zf + 1, '#f29bb8', 1); rosette(99, 180, zf + 1, '#f29bb8', 0.9); rosette(48, 182, zf + 1, '#fbe3ea', 0.7);
  },
  P012(c) {
    const zf = 13; ball(3.6, MAT.ink, 70, 126, zf + 1, [1, 6, 0.8]);
    [-1, 1].forEach((sd) => {
      const f = (x) => 70 + sd * x, vein = (pts) => tube(pts.map((p) => [p[0], p[1], zf + 0.4]), 0.7, MAT.metal);
      vein([[f(3), 110], [f(16), 96], [f(32), 84], [f(46), 78]]); vein([[f(3), 114], [f(22), 106], [f(44), 104]]); vein([[f(3), 132], [f(18), 138], [f(32), 148]]);
      ball(3, tone('jewel', c.ser.jewel), f(36), 96, zf + 0.6, [1, 1, 0.5]);
    });
  },
  P013(c) {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * PI * 2, r0 = 24 + (i % 2) * 7, pts = [];
      for (let k = 0; k <= 6; k++) { const w = Math.sin(k * 1.3 + i) * 3, rr = r0 - k * 1.4; pts.push([70 + Math.sin(a) * rr + Math.cos(a) * w, 149 + k * 7.5, Math.cos(a) * rr - Math.sin(a) * w]); }
      tube(pts, 1.1, MAT.pearl);
    }
    around(SPH(3.2, 12, 10), MAT.pearl, 20, rAtP(c.b.p, 146) + 1, 146, 70, 0, (m) => m.scale.set(1, 0.6, 1));
    for (let i = 0; i < 4; i++) { const a = (i / 4) * PI * 2 + 0.4, pts = []; for (let k = 0; k <= 5; k++) pts.push([70 + Math.sin(a) * (8 + Math.sin(k + i) * 3), 150 + k * 8, Math.cos(a) * (8 + Math.cos(k * 1.2) * 3)]); tube(pts, 2, tone('petal', '#f6d0e6')); }
  },
  P014(c) { [[54, 152, 3.6], [88, 134, 2.8], [62, 172, 2.4], [86, 166, 3.2]].forEach((p) => ball(p[2], MAT.glass, p[0], p[1], c.front(p[1], p[0]) + p[2] * 0.3)); },
  P015() {
    const zf = 19, vs = B.SHELL_VALLEYS, hinge = v3(70, 184);
    [1, -1].forEach((sd) => vs.forEach((v, i) => {
      if (!i || i === vs.length - 1) return;
      const end = new T.Vector3(X(v[0]), Y(v[1]), sd * L(zf) * 0.55), mid = hinge.clone().lerp(end, 0.5); mid.z = sd * L(zf + 1.5); hinge.z = sd * L(zf) * 0.6;
      add(new T.Mesh(new T.TubeGeometry(new T.QuadraticBezierCurve3(hinge.clone(), mid, end), 14, L(0.9), 6), MAT.metal));
    }));
    const foot = cyl(20, 25, 8, 70, 193); foot.scale.z = 0.6;
    cyl(13, 13, 10, 70, 89); around(SPH(1.8, 10, 8), MAT.pearl, 16, 13.6, 85, 70);
  },
  P016(c) { [[44, 160, 5], [60, 146, 3.5], [110, 158, 4.5], [96, 138, 3]].forEach((p) => slab(starPath(p[0], p[1], p[2], p[2] * 0.45), 1.2, MAT.metal, (c.front(p[1], p[0]) || 25) - 0.4, 0.6, 0.5)); },
  P017() { [[112, 108, 10, 4], [26, 160, 8, -4], [108, 170, 6, 6], [30, 116, 5, 2]].forEach((p) => ball(p[2], MAT.glass, p[0], p[1], p[3])); ring(17, 2.4, MAT.metal, 70, 181, 0, true); cyl(20, 22, 4, 70, 185); },
  P018() {
    const wing = 'M0 0C12 -22 40 -38 64 -34C58 -27 61 -22 55 -18C58 -12 53 -7 47 -5C48 1 42 5 36 5C35 11 27 13 20 11C14 10 6 6 0 0Z';
    [-1, 1].forEach((sd) => {
      const p = pivot(70 + sd * 27, 134, -4, sd * 0.5), m = new T.Mesh(extrude(shapeOf(wing, true), 3, 1.6, 1.2, 3, 20), MAT.pearl); m.scale.x = sd; p.add(m);
      [[10, -6, 34, -26], [8, -2, 42, -14], [6, 2, 34, -2]].forEach((f) => { const t = new T.Mesh(new T.TubeGeometry(new T.LineCurve3(new T.Vector3(L(f[0]) * sd, -L(f[1]), L(3)), new T.Vector3(L(f[2]) * sd, -L(f[3]), L(3))), 4, L(0.4), 5), MAT.metal); p.add(t); });
    });
  },
  P019(c) { [[46, 136, 5], [58, 172, 3.5], [40, 112, 2.6]].forEach((p) => slab(starPath(p[0], p[1], p[2], p[2] * 0.45), 1, MAT.metal, (c.front(p[1], p[0]) || 20) - 0.4, 0.5, 0.4)); },
  P020(c) { for (let i = 0; i < 5; i++) { const a = (-90 + i * 72) * PI / 180; ball(3, MAT.metal, 70 + 60 * Math.cos(a), 134 + 60 * Math.sin(a), 0); } ball(4.2, tone('jewel', c.ser.jewel), 70, 134, 19, [1, 1, 0.6]); },
  P021() {
    lathe([[0, 194], [30, 194], [31, 191], [26, 186], [18, 183], [16, 176], [21, 170], [0, 170]], MAT.metal, 48);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * PI * 2 + PI / 6; tube([[17, 176], [30, 168], [40, 157], [43, 146]].map((q) => [70 + Math.sin(a) * q[0], q[1], Math.cos(a) * q[0]]), 1.7, MAT.metal); ball(2.4, MAT.pearl, 70 + Math.sin(a) * 43, 145, Math.cos(a) * 43); }
  },
  P022() { cyl(40, 40, 6, 70, 179); cyl(40, 40, 6, 70, 81); around(new T.CylinderGeometry(L(1.8), L(1.8), L(92), 12), MAT.metal, 3, 37, 130, 70, PI / 6); around(SPH(3), MAT.pearl, 3, 37, 75, 70, PI / 6); },
  P023() {
    const tilt = (m) => { m.rotation.set(PI / 2 - 0.38, 0, 0.22); return m; };
    tilt(M(new T.TorusGeometry(L(60), L(3.4), 12, 120), MAT.iri, 70, 132)).scale.z = 0.35;
    tilt(M(new T.TorusGeometry(L(68), L(0.9), 8, 120), MAT.metal, 70, 132));
    ball(6, MAT.pearl, 124, 98, 6); ring(12, 2, MAT.metal, 70, 171, 0, true); cyl(18, 20, 5, 70, 176);
  },
  P024(c) {
    const zf = 17; cyl(4, 4, 44, 70, 172, MAT.metal, 20);
    M(new T.BoxGeometry(L(14), L(5), L(5)), MAT.metal, 79, 176, 0); M(new T.BoxGeometry(L(10), L(5), L(5)), MAT.metal, 77, 184, 0);
    cyl(18, 20, 5, 70, 196.5); ring(9, 1.6, MAT.metal, 70, 114, zf + 0.3); ball(4, tone('jewel', c.ser.jewel), 70, 114, zf + 1, [1, 1, 0.6]);
  },
  P025() {
    ring(46.5, 1.4, MAT.metal, 70, 108, 0, true); ring(13, 1.8, MAT.metal, 70, 160, 0, true); cyl(20, 22, 5, 70, 191);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * PI * 2 + PI / 4; tube([[70 + Math.sin(a) * 13, 160, Math.cos(a) * 13], [70 + Math.sin(a) * 16, 175, Math.cos(a) * 16], [70 + Math.sin(a) * 18, 189, Math.cos(a) * 18]], 1.4, MAT.metal); }
  },
  P026() {
    const zf = 31; M(new T.BoxGeometry(L(46), L(30), L(1)), tone('matte', '#f6ecd8'), 70, 146, zf + 0.3);
    [[70, 131, 48, 2], [70, 161, 48, 2], [46, 146, 2, 32], [94, 146, 2, 32]].forEach((b) => M(new T.BoxGeometry(L(b[2]), L(b[3]), L(1.6)), MAT.metal, b[0], b[1], zf + 0.6));
    [[46, 131], [94, 131], [46, 161], [94, 161]].forEach((p) => ball(1.8, MAT.metal, p[0], p[1], zf + 1));
  },
  P027(c) {
    const r = rAtP(c.b.p, 108) + 1.2;
    M(new T.CylinderGeometry(L(r), L(r + 1), L(10), 48, 1, true), MAT.metalD, 70, 108);
    around(new T.ConeGeometry(L(3.2), L(14), 12), MAT.metal, 8, r, 96, 70); around(SPH(2.6), MAT.pearl, 8, r, 88.5, 70);
    around(SPH(2.2, 12, 8), tone('jewel', c.ser.jewel), 8, r + 0.8, 108, 70, PI / 8); cyl(24, 26, 6, 70, 189);
  },
  P028() {
    add(new T.Mesh(new T.TubeGeometry(new T.CubicBezierCurve3(v3(64, 96), v3(84, 97, 4), v3(94, 86, 6), v3(104, 86, 2)), 30, L(1.3), 8), MAT.metal));
    const bulb = ball(13, tone('satin', '#f2b1c3'), 114, 94, 2, [1, 1.3, 1]); bulb.rotation.z = -0.3;
    const net = M(SPH(13.5, 10, 8), MAT.wire, 114, 94, 2); net.scale.copy(bulb.scale); net.rotation.z = -0.3;
    cyl(0.7, 0.7, 20, 116, 120); ball(3.6, MAT.metal, 116, 131); M(new T.ConeGeometry(L(6), L(22), 18, 1, true), MAT.metalD, 116, 145);
    ring(39.6, 1.3, MAT.metal, 58, 134, 0, true); around(SPH(1.9, 10, 8), MAT.pearl, 36, 41, 141, 58); cyl(22, 26, 10, 58, 184);
  },
  P029() { [[50, 96], [90, 96], [104, 110], [104, 172], [90, 186], [50, 186], [36, 172], [36, 110]].forEach((p) => [1, -1].forEach((sd) => ball(2.6, MAT.metal, p[0], p[1], sd * 19))); M(new T.BoxGeometry(L(60), L(6), L(40)), MAT.metal, 70, 190); },
  P030() {
    const zf = 17, cy = 136, circ = (r, z) => { const p = []; for (let i = 0; i < 48; i++) { const a = (i / 48) * PI * 2; p.push([70 + r * Math.cos(a), cy + r * Math.sin(a), z]); } return p; };
    [1, -1].forEach((sd) => { tube(circ(47, sd * (zf - 3)), 3, MAT.metal, true); tube(circ(40, sd * (zf - 0.5)), 0.7, MAT.metal, true); });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2, m = M(new T.BoxGeometry(L(1.6), L(i % 3 ? 4 : 7), L(0.8)), MAT.metal, 70 + Math.sin(a) * 34, cy - Math.cos(a) * 34, zf + 0.2); m.rotation.z = -a; }
    [[-PI / 3, 9, 20], [PI * 0.6, 12, 27]].forEach((h) => { const m = M(new T.BoxGeometry(L(1.8), L(h[2]), L(0.8)), MAT.metal, 70 + Math.sin(h[0]) * h[1], cy - Math.cos(h[0]) * h[1], zf + 0.6); m.rotation.z = -h[0]; });
    ball(2.2, MAT.metal, 70, cy, zf + 1);
    [-1, 1].forEach((sd) => { const f = cyl(2, 3, 16, 70 + sd * 12, 186); f.rotation.z = sd * 0.5; });
  },
  P031(c) {
    [-1, 1].forEach((sd) => { const p = pivot(70 + sd * 30, 186, 10, 0, 0, sd * 0.75), m = mesh(SPH(10, 16, 10), tone('satin', '#7fb26f'), 0, L(12), 0); m.scale.set(0.42, 1.8, 0.2); p.add(m); });
    ring(rAtP(c.b.p, 100) + 1, 1.2, MAT.metal, 70, 100, 0, true);
  },
  P032(c) {
    for (let k = 0; k < 3; k++) {
      const a0 = (k / 3) * PI * 2, pts = [];
      for (let s = -1; s <= 1.0001; s += 0.125) { const y = 146 - Math.pow(1 - s * s, 0.7) * 60, r = rAtP(c.b.p, y) + 0.8, a = a0 + s * 1.05; pts.push([70 + Math.sin(a) * r, y, Math.cos(a) * r]); }
      tube(pts, 0.8, MAT.metal);
    }
    const st = tone('satin', '#6fae6a'); tube([[70, 149, 0], [70, 170, 0], [71, 194, 0]], 2.6, st);
    const p = pivot(73, 180, 2, 0.3, 0, -0.7), lf = mesh(SPH(9, 16, 10), st, L(6), L(8), 0); lf.scale.set(0.45, 1.7, 0.25); p.add(lf);
    cyl(18, 20, 5, 70, 196);
  },
  P033() { ball(30, tone('matte', '#7fae6e'), 70, 191, 0, [1.25, 0.2, 1]); mini(40, 186, 1, 8); mini(102, 188, 0.8, 4); },
  P034(c) {
    const fz = (y) => (c.front(y) || 16) + 0.2;
    tube([[70, 78, fz(80)], [70, 120, fz(120)], [70, 176, fz(176)]], 0.9, MAT.metal);
    for (let i = 0; i < 4; i++) { const y = 98 + i * 18, w = 18 * (1 - i * 0.12); [-1, 1].forEach((sd) => tube([[70, y + 6, fz(y + 6)], [70 + sd * w * 0.55, y - 2, (c.front(y - 2, 70 + sd * w * 0.55) || 14) + 0.2], [70 + sd * w, y - 8, (c.front(y - 8, 70 + sd * w) || 10) + 0.1]], 0.55, MAT.metal)); }
    [[84, 140, 3], [58, 118, 2.4]].forEach((p) => ball(p[2], MAT.glass, p[0], p[1], (c.front(p[1], p[0]) || 16) + p[2] * 0.3));
  },
  P035() {
    const moss = tone('matte', '#7fb06c'), fern = tone('satin', '#5f9a58');
    ball(32, moss, 70, 180, 0, [1, 0.32, 1]);
    [[56, 166, 6, 6, 40], [84, 168, -2, 5, 34], [70, 164, -10, 7, 46], [46, 172, -8, 4, 26], [92, 172, 10, 4, 28]].forEach((f) => M(new T.ConeGeometry(L(f[3]), L(f[4]), 10), fern, f[0], f[1] - f[4] / 2, f[2]));
    mini(84, 176, 0.6, 10); rosette(60, 150, 12, '#f6c6d6', 0.6);
    ball(3, tone('matte', '#d9d1c4'), 50, 179, 10, [1, 0.6, 1]); ball(2.4, tone('matte', '#cfc6b8'), 94, 180, -6, [1, 0.6, 1]);
  },
  P036() {
    const hx = new T.TorusGeometry(L(5), L(0.7), 4, 6);
    for (let k = 0; k < 6; k++) { const a = (k / 6) * PI * 2; [[0, 134], [-9, 150], [9, 150], [0, 166]].forEach((o) => { const r = 36.6, m = add(mesh(hx, MAT.metal, Math.sin(a) * L(r) + Math.cos(a) * L(o[0]), Y(o[1]), Math.cos(a) * L(r) - Math.sin(a) * L(o[0]))); m.rotation.set(0, a, PI / 6, 'YXZ'); }); }
    around(SPH(3, 12, 10), MAT.honey, 9, 39, 108, 70, 0.3, (m, a, i) => m.scale.set(1, 1.6 + (i % 3) * 0.9, 1));
  }
};
const AUTO = { P001: 'heart', P002: 'bow', P003: 'heart', P004: 'stem', P005: 'cherry', P006: 'canopy', P007: 'rose', P008: 'gem', P009: 'rose', P010: 'gem', P011: 'heart', P012: 'antenna', P013: 'ball', P014: 'drop', P015: 'pearl', P016: 'moon', P017: 'ball', P018: 'halo', P019: 'star', P020: 'ball', P021: 'gem', P022: 'metal', P023: 'star', P024: 'gem', P025: 'gem', P026: 'stopper', P027: 'gem', P028: 'dome', P029: 'gem', P030: 'watch', P031: 'lily', P032: 'ball', P033: 'mushroom', P034: 'drop', P035: 'cork', P036: 'bee' };
const FIXED = { canopy: 1, mushroom: 1, cork: 1 };

// ---------- 瓶蓋（瓶口在 (70,120)，往上是 y 變小） ----------
const CAP = {
  heart() { cyl(9, 7, 6, 70, 117); slab('M70 114C64 106 50 102 50 92C50 82 63 79 70 88C77 79 90 82 90 92C90 102 76 106 70 114Z', 6, MAT.tint, 0, 3, 2); },
  ball() { cyl(8, 7, 6, 70, 117); ball(9, MAT.pearl, 70, 105); },
  pearl() { cyl(12, 8, 6, 70, 117); ball(15, MAT.pearl, 70, 99); M(new T.ConeGeometry(L(2.6), L(11), 16), MAT.metal, 70, 80); },
  gem() { cyl(9, 7, 7, 70, 116.5); const m = M(new T.OctahedronGeometry(1, 0), MAT.tintF, 70, 99); m.scale.set(L(11), L(18), L(11)); m.rotation.y = PI / 8; around(new T.ConeGeometry(L(1.4), L(8), 6), MAT.metal, 4, 8, 109, 70, PI / 4); },
  crown(c) {
    cyl(9, 7, 5, 70, 117.5); ball(9, tone('satin', c.ser.satin), 70, 108, 0, [1, 0.8, 1]);
    M(new T.CylinderGeometry(L(11), L(10), L(9), 40, 1, true), MAT.metalD, 70, 110.5);
    around(new T.ConeGeometry(L(2.4), L(10), 10), MAT.metal, 8, 10.6, 101, 70); around(SPH(1.9, 10, 8), MAT.pearl, 8, 10.6, 95.5, 70);
    ball(2.6, tone('jewel', c.ser.jewel), 70, 110.5, 11.2); ball(3, MAT.metal, 70, 97);
    M(new T.BoxGeometry(L(1.4), L(7), L(1.4)), MAT.metal, 70, 91); M(new T.BoxGeometry(L(5), L(1.4), L(1.4)), MAT.metal, 70, 90);
  },
  rose(c) { cyl(9, 7, 6, 70, 117); rose(70, 104, 0, c.ser.petal, 1, true); },
  bow(c) { cyl(8, 8, 9, 70, 115.5); bow(70, 104, 4, c.ser.satin, 0.8, true); },
  metal() { cyl(10, 10, 18, 70, 111, MAT.metal, 48); [104, 111, 118].forEach((y) => ring(10.2, 0.8, MAT.metal, 70, y, 0, true)); ball(10, MAT.metal, 70, 102, 0, [1, 0.32, 1]); ball(2.8, MAT.tint, 70, 98.5); },
  stem() { const g = tone('satin', '#6fae5f'); cyl(7, 6, 4, 70, 118, g); tube([[70, 118, 0], [70, 108, 0], [73, 100, 0], [79, 96, 0]], 2, g); const lf = ball(5, tone('satin', '#86c06f'), 64, 108, 0, [1.4, 0.4, 0.8]); lf.rotation.z = 0.5; },
  cherry() { const cr = tone('gloss', '#fffaf5'); M(new T.ConeGeometry(L(10), L(10), 24), cr, 70, 114); ring(8, 2.6, cr, 70, 117, 0, true); ring(5.5, 2.2, cr, 70, 112, 0, true); ball(7, tone('gloss', '#d8344b'), 70, 101); tube([[70, 95, 0], [72, 88, 0], [77, 82, 0]], 0.9, tone('satin', '#6b8f4a')); },
  canopy() { M(new T.ConeGeometry(L(44), L(22), 24), MAT.stripe, 70, 109); around(SPH(3.2, 12, 8), MAT.pearl, 24, 43.5, 121, 70, 0, (m) => m.scale.set(1, 0.7, 1)); cyl(1.4, 1.4, 14, 70, 91); ball(3, MAT.metal, 70, 84); },
  halo() { cyl(7, 6, 5, 70, 117.5); ball(7, MAT.pearl, 70, 108); ring(9, 1.2, MAT.metal, 70, 95, 0, true); },
  star() { cyl(8, 7, 6, 70, 117); slab(starPath(70, 102, 12, 5.2), 4, MAT.metal, 0, 1.5, 1); },
  moon() { cyl(8, 7, 6, 70, 117); slab('M76 84C63 84 56 92 56 100C56 108 63 116 76 116C69 112 65 107 65 100C65 93 69 88 76 84Z', 4, MAT.metal, 0, 1.5, 1); },
  antenna() { cyl(7, 6, 5, 70, 117.5); ball(6, MAT.tint, 70, 109); [-1, 1].forEach((sd) => { tube([[70 + sd * 2, 104, 0], [70 + sd * 6, 96, 0], [70 + sd * 12, 88, 0], [70 + sd * 16, 86, 0]], 0.8, MAT.metal); ball(1.8, MAT.metal, 70 + sd * 16, 86); }); },
  drop() { cyl(7, 6, 4, 70, 118); lathe([[0, 116], [5, 115.5], [8, 111], [8.4, 105], [6.5, 99], [3.4, 93], [0, 88]], MAT.tint, 32); },
  dome() { cyl(9, 9, 6, 70, 117); const d = M(new T.SphereGeometry(L(9), 28, 16, 0, PI * 2, 0, PI / 2), MAT.metal, 70, 114); d.scale.y = 1.35; const nz = cyl(2, 2, 12, 60, 108); nz.rotation.z = PI / 2; ball(2.2, MAT.metal, 70, 101); },
  watch() { cyl(5, 5, 9, 70, 115.5, MAT.metal, 18); [113, 116, 119].forEach((y) => ring(5.2, 0.6, MAT.metal, 70, y, 0, true)); ball(3, MAT.metal, 70, 110); ring(8, 1.8, MAT.metal, 70, 100); },
  lily() {
    cyl(8, 7, 5, 70, 117.5); const pm = tone('petal', '#fffaf2');
    for (let i = 0; i < 6; i++) { const pv = pivot(70, 114, 0, (i / 6) * PI * 2 + 0.3), m = mesh(SPH(7, 18, 12), pm, 0, L(12), L(5)); m.scale.set(0.55, 2.1, 0.2); m.rotation.x = 0.62; pv.add(m); }
    ball(4, tone('satin', '#cfe3a8'), 70, 112);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2, s = Math.sin(a), co = Math.cos(a); tube([[70, 112, 0], [70 + s * 3, 101, co * 3], [70 + s * 5, 95, co * 5]], 0.45, tone('satin', '#a5c26b')); ball(1.3, tone('gloss', '#e0893a'), 70 + s * 5, 94.5, co * 5); }
  },
  mushroom() {
    const prof = [[0, 84], [16, 85], [30, 90], [40, 99], [44, 110], [42, 120], [36, 126], [20, 124], [8, 122], [0, 121]], wh = tone('matte', '#fffaf2');
    lathe(prof, tone('gloss', '#d8473f'), 48);
    [[90, 0, 4], [96, 1.3, 3.2], [98, 3, 3.6], [104, 2.1, 3], [106, 4.4, 3.4], [102, 5.4, 2.8], [112, 0.6, 2.6], [110, 3.6, 2.4], [94, 4.2, 2.8], [100, -1.2, 3]].forEach((d) => {
      const r = rAtP(prof, d[0]) + 0.3, m = ball(d[2], wh, 70 + Math.sin(d[1]) * r, d[0], Math.cos(d[1]) * r); m.lookAt(0, Y(d[0]) - L(14), 0); m.scale.set(1, 1, 0.35);
    });
    const gl = M(new T.CircleGeometry(L(40), 48), tone('matte', '#f4e6d2'), 70, 122); gl.rotation.x = PI / 2;
  },
  cork(c) { const w = tone('matte', '#c79a68'), r = c.nk[0]; cyl(r + 1, r - 1, 16, 70, 118, w, 40); ball(r + 1, w, 70, 110, 0, [1, 0.18, 1]); ring(r + 1.5, 0.9, tone('matte', '#b7864f'), 70, 122, 0, true); },
  bee() {
    cyl(11, 11, 8, 70, 116, MAT.metal, 6);
    const b = ball(6, MAT.bee, 70, 104); b.rotation.z = PI / 2; b.scale.set(1, 1.45, 1); ball(4, MAT.ink, 79, 103);
    [-1, 1].forEach((sd) => { const w = M(new T.CircleGeometry(L(5.5), 20), MAT.wing, 68, 97, sd * 2.6); w.scale.set(0.7, 1.2, 1); w.rotation.set(sd * 0.5, sd * 0.5, 0.3); });
    [-1, 1].forEach((sd) => tube([[81, 100, sd * 1.5], [84, 95, sd * 2.5], [86, 93, sd * 3]], 0.4, MAT.ink));
  },
  stopper() { cyl(9, 9, 4, 70, 118); M(new T.CylinderGeometry(L(13), L(9), L(20), 8), MAT.glassF, 70, 106); M(new T.CylinderGeometry(L(16), L(14), L(5), 8), MAT.glassF, 70, 93.5); }
};

// ---------- 裝飾（在瓶頸上，c.ay＝綁的高度） ----------
function drape(c, drop) {
  const r = c.nk[0] + 1.2, x = c.nx, y = c.ay, zf = (c.front(y + drop, x) || r + 2) + 2;
  return [[x, y, -r], [x - r, y, 0], [x - r - 6, y + drop * 0.55, zf * 0.75], [x, y + drop, zf], [x + r + 6, y + drop * 0.55, zf * 0.75], [x + r, y, 0]];
}
const DECO = {
  ribbon(c) { ring(c.nk[0] + 1, 1.7, tone('satin', c.ser.satin), c.nx, c.ay, 0, true); bow(c.nx, c.ay - 1, c.nk[0] + 3, c.ser.satin, 0.85, true); },
  lace(c) { const r = c.nk[0], dark = c.s === 2, m = dark ? MAT.laceB : MAT.lace; M(new T.CylinderGeometry(L(r + 1.2), L(r + 12), L(10), 64, 1, true), m, c.nx, c.ay + 4); ring(r + 1.4, 1.1, dark ? MAT.ink : MAT.pearl, c.nx, c.ay - 0.6, 0, true); },
  chain(c) { links(drape(c, 30), 1); },
  pendant(c) {
    const pts = drape(c, 20), cc = links(pts, 0.85), p = cc.getPointAt(0.5);
    const g = new T.Group(); g.position.set(p.x, p.y - L(7), p.z + L(1)); G.add(g);
    const h = new T.Mesh(extrude(shapeOf('M0 6C-2 2 -8 1 -8 -3C-8 -7 -3 -8 0 -4C3 -8 8 -7 8 -3C8 1 2 2 0 6Z', true), 2, 1, 0.8, 3, 20), MAT.metal); h.rotation.z = PI; g.add(h);
    g.add(mesh(SPH(3, 16, 12), MAT.tint, 0, L(0.5), L(2))); g.children[1].scale.z = 0.6;
  },
  flower(c) {
    const x = c.nx, y = c.ay, z0 = c.nk[0] + 2, st = tone('satin', '#8c9a5b');
    ring(c.nk[0] + 1, 0.8, tone('matte', '#b48a5a'), x, y, 0, true);
    [[18, -26, 6, 'lav'], [24, -14, 4, 'rose'], [10, -30, 2, 'baby'], [27, -4, 7, 'baby'], [14, -20, 9, 'lav']].forEach((f) => {
      const tip = [x + f[0], y + f[1], z0 + f[2]], dir = new T.Vector3(f[0], f[1], f[2]).normalize();
      tube([[x - 3, y + 8, z0 - 1], [x + 1, y + 2, z0], [x + f[0] * 0.5, y + f[1] * 0.5, z0 + f[2] * 0.6], tip], 0.5, st);
      if (f[3] === 'lav') for (let i = 0; i < 6; i++) ball(1.3, tone('matte', '#9c86c9'), tip[0] + dir.x * i * 1.7, tip[1] + dir.y * i * 1.7, tip[2] + dir.z * i * 1.7);
      else if (f[3] === 'rose') rose(tip[0], tip[1], tip[2], '#c98a8a', 0.35);
      else for (let i = 0; i < 7; i++) { const a = i * 2.4; ball(1, tone('matte', '#fffaf2'), tip[0] + Math.cos(a) * 2.6, tip[1] + Math.sin(a) * 2.2 - 1, tip[2] + (i % 3) - 1); }
    });
  }
};

// ---------- 吊牌 ----------
const FONTF = { serif: '"Didot","Bodoni 72","Songti TC","Noto Serif TC",Georgia,serif', script: 'italic "Snell Roundhand","Apple Chancery","Kaiti TC","STKaiti","BiauKai",cursive', round: '"Hiragino Maru Gothic ProN","Yuanti TC","Arial Rounded MT Bold","PingFang TC",sans-serif' };
function star5(g, x, y, r) { g.beginPath(); for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.45 : r, a = -PI / 2 + i * PI / 5; g.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a)); } g.closePath(); g.fill(); }
function tagTex(rc, sign) {
  const fin = (B.find(B.FIN, rc.finish) || {}).c || ['#fff3cc', '#e0b55a', '#94681f'], tg = rc.tag || {}, info = B.info(rc.bottle);
  return cv(256, 352, (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#fffaf3'); bg.addColorStop(1, '#f6e9dc');
    g.fillStyle = bg; g.beginPath(); g.moveTo(40, 0); g.lineTo(w - 40, 0); g.lineTo(w, 40); g.lineTo(w, h); g.lineTo(0, h); g.lineTo(0, 40); g.closePath(); g.fill();
    const tint = P.colorOf(rc) || '#d7a8c0';
    if (tg.pat === 'lace') { g.fillStyle = 'rgba(214,170,190,.35)'; for (let x = 8; x < w; x += 16) { g.beginPath(); g.arc(x, h - 6, 7, 0, PI * 2); g.fill(); } for (let y = 56; y < h - 16; y += 16) { g.beginPath(); g.arc(7, y, 5, 0, PI * 2); g.arc(w - 7, y, 5, 0, PI * 2); g.fill(); } }
    if (tg.pat === 'floral') { g.strokeStyle = 'rgba(150,170,120,.6)'; g.lineWidth = 2; [[26, h - 30, 1], [w - 26, h - 30, -1]].forEach((p) => { g.beginPath(); g.moveTo(p[0], p[1] + 20); g.quadraticCurveTo(p[0] + 18 * p[2], p[1] - 10, p[0] + 6 * p[2], p[1] - 34); g.stroke(); g.fillStyle = 'rgba(232,150,175,.7)'; for (let k = 0; k < 5; k++) { const a = k / 5 * PI * 2; g.beginPath(); g.arc(p[0] + 6 * p[2] + Math.cos(a) * 5, p[1] - 38 + Math.sin(a) * 5, 4, 0, PI * 2); g.fill(); } }); }
    if (tg.pat === 'stars') { g.fillStyle = 'rgba(201,161,90,.55)'; for (let i = 0; i < 22; i++) { const x = (i * 97) % (w - 24) + 12, y = 60 + ((i * 53) % (h - 90)); star5(g, x, y, 3 + (i % 3)); } }
    g.strokeStyle = fin[1]; g.lineWidth = 3; g.strokeRect(12, 50, w - 24, h - 62); g.lineWidth = 1; g.strokeRect(18, 56, w - 36, h - 74);
    g.beginPath(); g.arc(w / 2, 24, 10, 0, PI * 2); g.fillStyle = '#6b4a58'; g.fill(); g.lineWidth = 4; g.strokeStyle = fin[1]; g.stroke();
    g.fillStyle = tint; g.fillRect(w / 2 - 30, 70, 60, 3);
    g.fillStyle = '#8a6a50'; g.textAlign = 'center'; g.font = '600 13px ' + FONTF.serif; g.fillText('E A U   D E   P E R S O N A', w / 2, 96);
    g.fillStyle = '#4a3040'; const name = rc.name || '未命名的香'; let fs = 40; g.font = '700 ' + fs + 'px ' + FONTF[tg.font || 'serif'];
    while (g.measureText(name).width > w - 48 && fs > 18) { fs -= 2; g.font = '700 ' + fs + 'px ' + FONTF[tg.font || 'serif']; }
    g.fillText(name, w / 2, 164);
    g.fillStyle = '#9a7a62'; g.font = '500 14px ' + FONTF.serif; g.fillText(info.id.replace('P', 'No.') + ' · ' + info.n + '・' + info.k, w / 2, 204);
    const nt = P.notes(rc), line = (k) => nt[k].filter((x) => x.id).map((x) => x.scent).slice(0, 2).join('、');
    g.font = '500 13px ' + FONTF.serif; g.fillStyle = '#7a5a62';
    [['TOP', 't'], ['HEART', 'h'], ['BASE', 'b']].forEach((r, i) => { const s = line(r[1]); if (s) g.fillText(r[0] + '  ' + s, w / 2, 236 + i * 20); });
    if (tg.sign !== false && sign) { g.fillStyle = '#6b4a58'; g.font = 'italic 600 22px ' + FONTF.script; g.fillText('pour ' + sign, w / 2, h - 30); }
  });
}

// ---------- 組一只瓶子 ----------
function hitZ(m, x, y) { RC.set(new T.Vector3(X(x), Y(y), 5), new T.Vector3(0, 0, -1)); const h = RC.intersectObject(m, false)[0]; return h ? h.point.z / S : null; }
function hitTop(m, x) { RC.set(new T.Vector3(X(x), 8, 0), new T.Vector3(0, -1, 0)); const h = RC.intersectObject(m, false)[0]; return h ? 120 - h.point.y / S : null; }
function bodyGeo(b, inset) {
  if (b.t === 'ext' || b.t === 'disc') {
    const sh = b.t === 'disc' ? circleShape(b.c, b.r) : shapeOf(b.d), bs = b.t === 'disc' ? 4 : b.bs, curve = b.curve || (b.t === 'disc' ? 64 : 40), seg = b.seg || 5;
    if (!inset) return extrude(sh, b.depth, b.bt, bs, seg, curve, 0);
    const bs2 = bs * 0.6; return extrude(sh, b.depth * 0.8, b.bt * 0.55, bs2, seg, curve, bs - 2.4 - bs2);
  }
  if (b.t === 'lathe') {
    const ymax = Math.max.apply(0, b.p.map((q) => q[1])), p = inset ? b.p.map((q) => [Math.max(0, q[0] - 2.4), q[1] >= ymax - 0.5 ? q[1] - 2.4 : q[1]]) : b.p, seg = b.seg || 64;
    return new T.LatheGeometry(p.map((q) => new T.Vector2(L(q[0]), Y(q[1]))), seg, b.flat ? PI / seg : 0);
  }
  const g = new T.SphereGeometry(L(b.r - (inset ? 2.4 : 0)), 64, 44), s = b.s || [1, 1, 1];
  g.scale(s[0], s[1], s[2]); g.translate(X(b.c[0]), Y(b.c[1]), 0); return g;
}
function rims(grp) {
  grp.traverse((o) => { if (o.isMesh && (o.material === MAT.glass || o.material === MAT.glassF) && !o.userData.rim) { o.userData.rim = 1; const r = new T.Mesh(o.geometry, MAT.rim); r.scale.setScalar(1.004); r.renderOrder = 3; o.add(r); } });
}
function build(id) {
  const def = B.DEF[id] || B.DEF.P001, b = def.body, nk = def.neck, info = B.info(id), nx = nk[3] != null ? nk[3] : (b.t === 'sphere' ? b.c[0] : 70);
  const g = new T.Group(); G = g;
  const body = add(new T.Mesh(bodyGeo(b), b.flat || b.curve === 1 ? MAT.glassF : MAT.glass));
  cyl(nk[0], nk[0], nk[2] - nk[1], nx, (nk[1] + nk[2]) / 2, MAT.glass, b.flat ? (b.seg || 8) : 32);
  cyl(nk[0] + 3, nk[0] + 3, 6, nx, nk[1] + 3);
  g.updateMatrixWorld(true);
  const topY = hitTop(body, nx);
  const c = { id, def, b, nk, nx, s: info.s.id, ser: SER[info.s.id], front: (y, x) => hitZ(body, x == null ? nx : x, y) };
  c.ay = Math.max(nk[1] + 10, (topY == null ? nk[2] : Math.min(topY, nk[2])) - 4);
  try { (EX[id] || (() => {}))(c); } catch (e) { console.warn('[ps3d] 裝飾', id, e); }
  const liq = new T.Mesh(bodyGeo(b, true), MAT.liquid); liq.renderOrder = 0; g.add(liq);
  liq.geometry.computeBoundingBox();
  const bb = liq.geometry.boundingBox, bot = bb.min.y, top = Math.min(Y(def.fill), bb.max.y - 0.01);
  rims(g);
  const capG = new T.Group(), decoG = new T.Group(), tagG = new T.Group(); capG.position.set(X(nx), Y(nk[1]), 0); g.add(capG, decoG, tagG);
  G = null;
  return { id, g, c, body, liq, bot, top, capG, decoG, tagG, capBase: capG.position.clone(), capKey: null, decoKey: null, tagKey: null, box: null, tagSwing: null };
}
function clear(grp) { while (grp.children.length) { const o = grp.children.pop(); o.traverse((k) => { if (k.geometry && !k.userData.keep) k.geometry.dispose(); if (k.material && k.material.map && k.userData.ownMap) { k.material.map.dispose(); k.material.dispose(); } }); } }
function setCap(bt, cap) {
  if (bt.capKey === cap) return; bt.capKey = cap; clear(bt.capG);
  const type = cap === 'auto' ? AUTO[bt.id] || 'ball' : cap, k = FIXED[type] ? 1 : Math.max(0.9, Math.min(2.2, bt.c.nk[0] / 7));
  G = bt.capG; try { (CAP[type] || CAP.ball)(bt.c); } catch (e) { console.warn('[ps3d] 瓶蓋', type, e); } G = null;
  bt.capG.scale.setScalar(k); rims(bt.capG); bt.box = null;
}
function setDeco(bt, deco) {
  if (bt.decoKey === deco) return; bt.decoKey = deco; clear(bt.decoG);
  if (DECO[deco]) { G = bt.decoG; try { DECO[deco](bt.c); } catch (e) { console.warn('[ps3d] 裝飾', deco, e); } G = null; }
  bt.box = null;
}
function setTag(bt, rc, opt) {
  const key = opt.tag === false ? '' : JSON.stringify([rc.name, rc.tag, opt.sign || '', rc.finish, P.colorOf(rc), P.notes(rc).t.length + P.notes(rc).h.length]);
  if (bt.tagKey === key) return; bt.tagKey = key; clear(bt.tagG); bt.tagSwing = null; bt.box = null;
  if (!key) return;
  const c = bt.c, hx = c.nx + c.nk[0] + 13, hy = c.ay + 8, fz = c.front(hy + 18, hx), z = (fz == null ? c.nk[0] + 4 : fz) + 4;
  G = bt.tagG; tube([[c.nx + c.nk[0], c.ay, 1], [c.nx + c.nk[0] + 7, c.ay + 3, z * 0.6], [hx, hy, z]], 0.35, tone('matte', '#b48a5a')); G = null;
  const sw = new T.Group(); sw.position.set(X(hx), Y(hy), L(z)); sw.rotation.z = -0.1; bt.tagG.add(sw);
  const W = L(24), H = L(33), geo = new T.PlaneGeometry(W, H); geo.translate(0, -H / 2 + L(1.5), 0);
  const front = new T.Mesh(geo, new T.MeshStandardMaterial({ map: tagTex(rc, opt.sign), roughness: 0.8, side: T.FrontSide })); front.userData.ownMap = 1;
  const back = new T.Mesh(geo, new T.MeshStandardMaterial({ color: '#f3e4d6', roughness: 0.85 })); back.rotation.y = PI; back.userData.keep = 1;
  sw.add(front, back); bt.tagSwing = sw;
}
function boxOf(bt) {
  if (bt.box) return bt.box;
  const g = bt.g, ry = g.rotation.y, rz = g.rotation.z, px = g.position.x; g.rotation.set(0, 0, 0); g.position.x = 0;
  const cp = bt.capG.position.clone(), cr = bt.capG.rotation.z; bt.capG.position.copy(bt.capBase); bt.capG.rotation.z = 0;
  g.updateMatrixWorld(true); bt.box = new T.Box3().setFromObject(g);
  g.rotation.set(0, ry, rz); g.position.x = px; bt.capG.position.copy(cp); bt.capG.rotation.z = cr; g.updateMatrixWorld(true);
  return bt.box;
}

// ---------- 換配方 ----------
function layerColors(rc) {
  const lay = B.layers(P, rc), u = MAT.liquid.uniforms, tot = lay.reduce((s, x) => s + x.pct, 0) || 1;
  if (!lay.length) { u.uCol.value[0].set(B.BASE_TINT); u.uN.value = 1; return; }
  if (rc.liq === 'mix') {
    const c = new T.Color(0, 0, 0); lay.forEach((x) => { const k = new T.Color(x.c); c.r += k.r * x.pct / tot; c.g += k.g * x.pct / tot; c.b += k.b * x.pct / tot; });
    u.uCol.value[0].copy(c); u.uN.value = 1; return;
  }
  let acc = 0; lay.slice(0, 8).forEach((x, i) => { u.uCol.value[i].set(x.c); u.uStop.value[i] = acc / tot; acc += x.pct; });
  u.uN.value = Math.max(1, Math.min(8, lay.length));
}
function paint(rc) {
  setGlass(rc.glass); setFinish(rc.finish); layerColors(rc);
  const u = MAT.liquid.uniforms; u.uEdgeW.value = rc.liq === 'layer' ? 0.006 : rc.liq === 'grad' ? 0.1 : 0.07; u.uMode.value = { pearl: 1, glitter: 2, stars: 3 }[rc.liq] || 0;
  const tint = new T.Color(P.colorOf(rc) || '#e8c8d8').lerp(new T.Color('#ffffff'), 0.25);
  [MAT.tint, MAT.tintF].forEach((m) => { m.color.copy(tint); m.attenuationColor.copy(tint); });
}
function show(rc, opt, snap) {
  let bt = BUILT.get(rc.bottle);
  if (!bt) { bt = build(rc.bottle); BUILT.set(rc.bottle, bt); }
  const changed = cur !== bt;
  if (changed) { if (cur) scene.remove(cur.g); scene.add(bt.g); cur = bt; }
  setCap(bt, rc.cap); setDeco(bt, rc.deco); setTag(bt, rc, opt || {});
  paint(rc);
  const box = boxOf(bt); shadow.position.set((box.min.x + box.max.x) / 2, box.min.y - 0.005, 0); shadow.scale.setScalar(Math.max(0.6, (box.max.x - box.min.x) / 2.2));
  return changed;
}
function liquidLevel(bt, rc) { return bt.bot + (bt.top - bt.bot) * Math.max(0, Math.min(1, P.fillOf(rc))); }

// ---------- 鏡頭 ----------
function frameFor(box, aspect) {
  const c = new T.Vector3(), sz = new T.Vector3(); box.getCenter(c); box.getSize(sz);
  const rad = Math.max(Math.abs(box.min.x), Math.abs(box.max.x), Math.abs(box.min.z), Math.abs(box.max.z)), tan = Math.tan(cam.fov * PI / 360);
  return { c, d: Math.max((sz.y / 2) / tan, (rad * 1.05) / (tan * aspect)) * 1.06 + rad * 0.9 };
}
function place(p, z, c, d) { const dd = d / z; cam.position.set(0, c.y + Math.sin(p) * dd, Math.cos(p) * dd); cam.lookAt(0, c.y, 0); }
function fit() {
  if (!host || !cur) return;
  const w = host.clientWidth || 150, h = host.clientHeight || 210;
  R.setSize(w, h, false); canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  cam.aspect = w / h; cam.updateProjectionMatrix();
  const f = frameFor(boxOf(cur), cam.aspect); camC = f.c; camD = f.d;
}

// ---------- 粒子特效 ----------
function spriteTex(kind) {
  return cv(64, 64, (g) => {
    g.translate(32, 32);
    if (kind === 'petals') { const gr = g.createRadialGradient(0, 4, 2, 0, 0, 28); gr.addColorStop(0, '#fff0f5'); gr.addColorStop(1, '#f191b0'); g.fillStyle = gr; g.beginPath(); g.moveTo(0, 26); g.bezierCurveTo(-26, 10, -18, -24, -4, -22); g.lineTo(0, -16); g.lineTo(4, -22); g.bezierCurveTo(18, -24, 26, 10, 0, 26); g.fill(); }
    else if (kind === 'stars') { const gr = g.createRadialGradient(0, 0, 0, 0, 0, 30); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,240,200,.9)'); gr.addColorStop(1, 'rgba(255,220,160,0)'); g.fillStyle = gr; g.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 5 : 30, a = i * PI / 4; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); }
    else if (kind === 'bubbles') { g.fillStyle = 'rgba(210,235,255,.18)'; g.beginPath(); g.arc(0, 0, 26, 0, PI * 2); g.fill(); g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 3; g.stroke(); g.beginPath(); g.arc(-8, -9, 7, PI, PI * 1.6); g.lineWidth = 4; g.stroke(); }
    else if (kind === 'butterfly') {
      [[-1, '#c9b6f2'], [1, '#f6b3cf']].forEach((w) => { g.fillStyle = w[1]; g.beginPath(); g.ellipse(w[0] * 13, -8, 13, 16, w[0] * 0.5, 0, PI * 2); g.fill(); g.beginPath(); g.ellipse(w[0] * 10, 12, 9, 11, -w[0] * 0.4, 0, PI * 2); g.fill(); });
      g.fillStyle = '#4a3446'; g.fillRect(-2, -16, 4, 32);
    } else { const gr = g.createRadialGradient(0, 0, 0, 0, 0, 30); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(-32, -32, 64, 64); }
  });
}
const PV = `attribute float aSeed; uniform float uTime; uniform float uSize; uniform float uScale; uniform float uTw; uniform float uSpin; varying float vA; varying float vR;
  void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); float tw = mix(1.0, 0.35 + 0.65 * abs(sin(uTime * 2.2 + aSeed * 37.0)), uTw); vA = tw;
    vR = aSeed * 6.2831 + uTime * uSpin * (aSeed - 0.5) * 2.0; gl_PointSize = uSize * (0.6 + 0.8 * fract(aSeed * 7.31)) * tw * uScale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }`;
const PF = `uniform sampler2D uTex; uniform vec3 uTint; uniform float uAlpha; varying float vA; varying float vR;
  void main() { vec2 p = gl_PointCoord - 0.5; float c = cos(vR), s = sin(vR); p = vec2(c * p.x - s * p.y, s * p.x + c * p.y) + 0.5; vec4 t = texture2D(uTex, p); if (t.a < 0.02) discard;
    gl_FragColor = vec4(t.rgb * uTint, t.a * vA * uAlpha);
    #include <colorspace_fragment>
  }`;
function points(n, kind, size, tw, spin, additive) {
  const geo = new T.BufferGeometry(), pos = new Float32Array(n * 3), seed = new Float32Array(n);
  for (let i = 0; i < n; i++) seed[i] = Math.random();
  geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('aSeed', new T.BufferAttribute(seed, 1));
  const mat = new T.ShaderMaterial({ uniforms: { uTex: { value: spriteTex(kind) }, uTime: { value: 0 }, uSize: { value: size }, uScale: { value: 600 }, uTw: { value: tw }, uSpin: { value: spin }, uTint: { value: new T.Color(1, 1, 1) }, uAlpha: { value: 1 } }, vertexShader: PV, fragmentShader: PF, transparent: true, depthWrite: false, blending: additive ? T.AdditiveBlending : T.NormalBlending });
  const pt = new T.Points(geo, mat); pt.frustumCulled = false; return { pt, pos, seed, n };
}
const fxG = new T.Group();
function fxSys(kind) {
  if (FXS[kind]) return FXS[kind];
  let s;
  if (kind === 'butterfly') { const grp = new T.Group(), tex = spriteTex('butterfly'), list = []; for (let i = 0; i < 3; i++) { const sp = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false })); grp.add(sp); list.push({ sp, ph: i * 2.1, r: 1 + i * 0.18, sp0: 0.45 + i * 0.12 }); } s = { kind, obj: grp, list }; }
  else {
    const cfg = { petals: [26, 0.11, 0, 1.2, false], stars: [36, 0.12, 1, 0, true], bubbles: [28, 0.08, 0, 0, false], magic: [64, 0.07, 0.6, 0, true] }[kind];
    const p = points(cfg[0], kind, cfg[1], cfg[2], cfg[3], cfg[4]); s = Object.assign({ kind, obj: p.pt, init: false }, p);
  }
  FXS[kind] = s; fxG.add(s.obj); return s;
}
function fxStep(kind, dt, t, box) {
  Object.keys(FXS).forEach((k) => { FXS[k].obj.visible = k === kind; });
  if (!kind || kind === 'none' || !box) return;
  const s = fxSys(kind), H = (box.max.y - box.min.y) / 2 + 0.25, Rr = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2 + 0.35, rnd = Math.random;
  if (kind === 'butterfly') { s.list.forEach((b) => { const a = t * b.sp0 + b.ph; b.sp.position.set(Math.cos(a) * b.r * Rr * 0.9, Math.sin(t * 0.7 + b.ph) * H * 0.6, Math.sin(a) * b.r * 0.8); const fl = Math.abs(Math.cos(t * 12 + b.ph)); b.sp.scale.set(0.3 * (0.25 + 0.75 * fl), 0.26, 1); }); return; }
  const pos = s.pos, u = s.obj.material.uniforms; u.uTime.value = t; u.uScale.value = R.getDrawingBufferSize(new T.Vector2()).y / (2 * Math.tan(cam.fov * PI / 360));
  if (kind === 'magic') u.uTint.value.set(P.colorOf(rcCur) || '#ffffff').lerp(new T.Color('#ffffff'), 0.35);
  for (let i = 0; i < s.n; i++) {
    const sd = s.seed[i], j = i * 3;
    if (!s.init) { pos[j] = (rnd() * 2 - 1) * Rr; pos[j + 1] = (rnd() * 2 - 1) * H; pos[j + 2] = (rnd() * 2 - 1) * Rr * 0.8; if (kind === 'stars') { const a = rnd() * PI * 2, r = Rr * (0.8 + rnd() * 0.45); pos[j] = Math.cos(a) * r; pos[j + 2] = Math.sin(a) * r; } }
    if (kind === 'petals') { pos[j + 1] -= (0.2 + sd * 0.22) * dt; pos[j] += Math.sin(t * 1.3 + sd * 20) * 0.16 * dt; if (pos[j + 1] < -H) { pos[j + 1] = H; pos[j] = (rnd() * 2 - 1) * Rr; pos[j + 2] = (rnd() * 1.6 - 0.6) * Rr; } }
    else if (kind === 'bubbles') { pos[j + 1] += (0.16 + sd * 0.24) * dt; pos[j] += Math.sin(t * 2 + sd * 30) * 0.08 * dt; if (pos[j + 1] > H) { pos[j + 1] = -H; pos[j] = (rnd() * 2 - 1) * Rr; pos[j + 2] = (rnd() * 1.6 - 0.6) * Rr; } }
    else if (kind === 'magic') { const a = sd * PI * 6 + t * (0.4 + sd * 0.5), r = Rr * (0.72 + 0.28 * Math.sin(t + sd * 9)); pos[j] = Math.cos(a) * r; pos[j + 2] = Math.sin(a) * r; pos[j + 1] = (((sd * 7 + t * 0.12) % 1) * 2 - 1) * H; }
  }
  if (kind === 'stars') s.obj.rotation.y += dt * 0.08;
  s.init = true; s.obj.geometry.attributes.position.needsUpdate = true;
}
let spray = null;
function sprayStep(dt) {
  if (!spray) return;
  const live = sprayT < 1.4; spray.pt.visible = live; if (!live) return;
  const u = spray.pt.material.uniforms; u.uAlpha.value = Math.max(0, 1 - sprayT / 1.4); u.uScale.value = R.getDrawingBufferSize(new T.Vector2()).y / (2 * Math.tan(cam.fov * PI / 360));
  for (let i = 0; i < spray.n; i++) { const j = i * 3; spray.pos[j] += spray.vel[j] * dt; spray.pos[j + 1] += spray.vel[j + 1] * dt; spray.pos[j + 2] += spray.vel[j + 2] * dt; spray.vel[j] *= 0.96; spray.vel[j + 1] *= 0.96; spray.vel[j + 2] *= 0.96; }
  spray.pt.geometry.attributes.position.needsUpdate = true;
}

// ---------- 滴管 ----------
let pip = null; const drops = [], dq = [];
function makePipette() {
  const g = new T.Group(), glass = new T.CylinderGeometry(L(3), L(3), L(40), 20, 1, true);
  g.add(mesh(glass, MAT.pipGlass, 0, L(26), 0));
  const tip = mesh(new T.ConeGeometry(L(3), L(10), 20, 1, true), MAT.pipGlass, 0, L(1), 0); tip.rotation.x = PI; g.add(tip);
  g.add(mesh(new T.CylinderGeometry(L(2.1), L(2.1), L(16), 14), MAT.pipLiq, 0, L(14), 0));
  g.add(mesh(new T.CylinderGeometry(L(3.8), L(3.8), L(3), 20), MAT.metal, 0, L(46), 0));
  const bulb = mesh(SPH(5, 20, 14), tone('gloss', '#d98ba5'), 0, L(54), 0); bulb.scale.y = 1.5; g.add(bulb);
  g.visible = false; g.rotation.z = 0.12; return g;
}
function neckWorld(out) { const c = cur.c; return out.set(X(c.nx), Y(c.nk[1]), 0).applyMatrix4(cur.g.matrixWorld); }
const _v = new T.Vector3(), _w = new T.Vector3();
function dripStep(dt, now) {
  if (!cur || !pip) return;
  const want = hoverOn || dq.length || drops.length || now - pipAt < 700;
  pip.visible = !!want && !RM;
  neckWorld(_v);
  if (pip.visible) pip.position.set(_v.x + 0.02, _v.y + L(14) + Math.sin(now / 300) * 0.015, _v.z);
  while (dq.length && dq[0].at <= now) {
    const d = dq.shift(), m = new T.Mesh(SPH(2.4, 14, 10), MAT.drop.clone()); m.material.color.set(d.c); m.scale.y = 1.25;
    m.position.set(_v.x, _v.y + L(12), _v.z); m.userData.v = 0; m.userData.c = d.c; scene.add(m); drops.push(m); pipAt = now;
  }
  const surf = MAT.liquid.uniforms.uFill.value;
  for (let i = drops.length - 1; i >= 0; i--) {
    const m = drops[i]; m.userData.v += 7 * dt; m.position.y -= m.userData.v * dt; m.position.x = _v.x; m.position.z = _v.z;
    if (m.position.y <= surf) {
      scene.remove(m); m.geometry.dispose(); m.material.dispose(); drops.splice(i, 1);
      ripT = 0; plume = 1; MAT.liquid.uniforms.uPlumeC.value.set(m.userData.c);
      document.dispatchEvent(new CustomEvent('ps3d-drop', { detail: { c: m.userData.c } }));
    }
  }
  if (hoverOn || dq.length || drops.length) { corkTo = 1; }
  else if (!corkManual && now - pipAt > 1400) corkTo = 0;
}

// ---------- 手勢 ----------
function orbitFull() { return !!(host && host.getAttribute('data-orbit') === 'full'); }
function down(e) {
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size === 2 && orbitFull()) { const a = [...ptrs.values()]; pinch = { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), z: zoom }; drag = null; return; }
  drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), t0: performance.now() }; vel = 0;
  try { canvas.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ }
}
function move(e) {
  if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && ptrs.size >= 2) { const a = [...ptrs.values()], d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); zoom = Math.max(0.7, Math.min(1.9, pinch.z * d / (pinch.d || 1))); e.preventDefault(); return; }
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y, now = performance.now(), dt = Math.max(1, now - drag.t);
  yaw += dx * 0.012; vel = dx * 0.012 / (dt / 1000);
  if (orbitFull()) pitch = Math.max(-0.3, Math.min(0.55, pitch + dy * 0.006));
  drag.x = e.clientX; drag.y = e.clientY; drag.t = now; e.preventDefault();
}
function up(e) {
  ptrs.delete(e.pointerId);
  if (pinch) { if (ptrs.size < 2) pinch = null; return; }
  if (!drag) return;
  const tap = Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 6 && performance.now() - drag.t0 < 350;
  drag = null; idleAt = performance.now(); vel = Math.max(-8, Math.min(8, vel));
  if (tap && e.type === 'pointerup' && cur) {
    const r = canvas.getBoundingClientRect(), nd = new T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    RC.setFromCamera(nd, cam); if (RC.intersectObject(cur.capG, true).length) { vel = 0; PS3D.cork(corkTo < 0.5); }
  }
}
function wheel(e) { if (!orbitFull() || !e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoom = Math.max(0.7, Math.min(1.9, zoom * Math.exp(-e.deltaY * 0.002))); }

// ---------- 每一格 ----------
function frame() {
  raf = 0;
  if (!host || !host.isConnected || document.hidden || !cur) return;
  const now = performance.now(), dt = Math.min((now - (tPrev || now)) / 1000, 0.05); tPrev = now; tAll += dt; const t = tAll;
  if (!drag) { yaw += vel * dt; vel *= Math.pow(0.04, dt); if (!RM && Math.abs(vel) < 0.3 && now - idleAt > 1600 && !hoverOn) yaw += 0.3 * dt; }
  shakeT = Math.max(0, shakeT - dt); const env = shakeT > 0 ? Math.sin(Math.min(1, shakeT / 1.4) * PI) : 0;
  cur.g.rotation.y = yaw; cur.g.rotation.z = RM ? 0 : Math.sin(t * 0.9) * 0.025 + Math.sin(t * 24) * 0.2 * env; cur.g.position.x = Math.sin(t * 17) * 0.05 * env;
  cur.g.updateMatrixWorld(true);
  corkT += (corkTo - corkT) * Math.min(1, dt * 7); const lf = corkT * corkT * (3 - 2 * corkT), k = cur.capG.scale.x;
  cur.capG.position.set(cur.capBase.x + lf * L(18), cur.capBase.y + lf * L(30) * Math.max(1, k * 0.8), lf * L(6)); cur.capG.rotation.z = -lf * 0.55;
  fillCur += (fillTo - fillCur) * Math.min(1, dt * 3.5);
  const u = MAT.liquid.uniforms; u.uFill.value = fillCur; u.uBot.value = cur.bot; u.uTime.value = RM ? 0 : t;
  plume = Math.max(0, plume - dt * 0.45); ripT += dt; sprayT += dt;
  u.uPlume.value = plume; u.uRipT.value = ripT; u.uRip.value = ripT < 2.5 ? 1 : 0; u.uSwirl.value = Math.max(env, u.uSwirl.value * Math.pow(0.2, dt));
  neckWorld(_w); u.uC.value.set(_w.x, _w.z);
  MAT.rim.uniforms.uTime.value = t;
  if (cur.tagSwing) cur.tagSwing.rotation.z = -0.1 + (RM ? 0 : Math.sin(t * 1.6) * 0.06 + env * Math.sin(t * 20) * 0.3);
  dripStep(dt, now); sprayStep(dt);
  const box = boxOf(cur); fxG.position.set(0, (box.min.y + box.max.y) / 2, 0); fxStep(RM ? 'none' : rcCur && rcCur.fx, dt, t, box);
  _v.copy(camC); _v.y += L(12) * lf; place(pitch, zoom, _v, camD * (1 + 0.14 * lf));   // 拔開瓶塞時鏡頭稍微退後、抬高，瓶塞不會出畫面
  R.render(scene, cam);
  loop();
}
function loop() { if (!raf && host) raf = requestAnimationFrame(frame); }
function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; }

// ---------- 拍小圖 ----------
function snap(rc, w, h, opt) {
  if (!PS3D.ok) return '';
  rc = P.norm(rc); opt = opt || {};
  const keepCur = cur, sz = R.getSize(new T.Vector2()), pr = R.getPixelRatio(), vis = { fx: fxG.visible, pip: pip && pip.visible, sp: spray && spray.pt.visible };
  try {
    show(rc, { tag: !!opt.tag, sign: opt.sign }, true);
    const bt = cur; bt.g.rotation.set(0, opt.yaw == null ? -0.45 : opt.yaw, 0); bt.g.position.x = 0; bt.capG.position.copy(bt.capBase); bt.capG.rotation.z = 0;
    const u = MAT.liquid.uniforms; u.uFill.value = liquidLevel(bt, rc); u.uBot.value = bt.bot; u.uPlume.value = 0; u.uRip.value = 0; u.uSwirl.value = 0;
    fxG.visible = false; if (pip) pip.visible = false; if (spray) spray.pt.visible = false;
    R.setPixelRatio(1); R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    const f = frameFor(boxOf(bt), cam.aspect); place(0.1, 1, f.c, f.d);
    bt.g.updateMatrixWorld(true); R.render(scene, cam);
    return canvas.toDataURL('image/png');
  } finally {
    fxG.visible = vis.fx; if (pip) pip.visible = !!vis.pip; if (spray) spray.pt.visible = !!vis.sp;
    R.setPixelRatio(pr); R.setSize(sz.x, sz.y, false);
    if (rcCur) show(rcCur, optCur); else if (keepCur && keepCur !== cur) { scene.remove(cur.g); scene.add(keepCur.g); cur = keepCur; }
    if (host) fit(); else if (cur) cam.aspect = sz.x / (sz.y || 1);
  }
}
let qT = 0;
function pump() {
  if (qT || !Q.length) return;
  qT = setTimeout(() => {
    qT = 0; const it = Q.shift();
    if (!THUMB.has(it.key)) { let url = ''; try { url = snap(it.rc, it.w || 160, it.h || 210, it.opt); } catch (e) { console.warn('[ps3d] 小圖', e); } THUMB.set(it.key, url); }
    try { it.cb(it.key, THUMB.get(it.key)); } catch (e) { /* 略過 */ }
    pump();
  }, 24);
}

// ---------- 開始 ----------
async function init() {
  const gpu = await detectGPU();
  if (!gpu.ok) return false;
  let pixels = gpu.soft && await loadLight(new URL('./w3d-perfume.bin', import.meta.url));
  if (gpu.soft && !pixels) pixels = await perfumeFallback();
  canvas = document.createElement('canvas'); canvas.className = 'ps-3d';
  try { R = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'default', preserveDrawingBuffer: false }); } catch (e) { return false; }
  if (!R.getContext()) return false;
  R.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); R.setClearColor(0x000000, 0);
  R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.05; R.outputColorSpace = T.SRGBColorSpace;
  scene = new T.Scene();
  if (pixels) {
    scene.environment = lightTexture(T, pixels);
    R.initTexture(scene.environment);
  } else {
    const pm = new T.PMREMGenerator(R), room = new T.RoomEnvironment();
    try { scene.environment = pm.fromScene(room, 0.04).texture; }
    finally { pm.dispose(); room.dispose(); }
  }
  scene.environmentIntensity = 0.9;
  const key = new T.DirectionalLight(0xfff1e6, 1.6); key.position.set(-2, 4, 3); scene.add(key);
  const rim = new T.DirectionalLight(0xffd6e6, 1.2); rim.position.set(3, 1.5, -2.5); scene.add(rim);
  scene.add(new T.HemisphereLight(0xfff6f0, 0xe8c9d4, 0.5));
  cam = new T.PerspectiveCamera(26, 1, 0.1, 50);
  materials();
  const sc = cv(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62); gr.addColorStop(0, 'rgba(110,60,80,.42)'); gr.addColorStop(1, 'rgba(110,60,80,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); });
  shadow = new T.Mesh(new T.PlaneGeometry(2.4, 0.9), new T.MeshBasicMaterial({ map: sc, transparent: true, depthWrite: false })); shadow.rotation.x = -PI / 2; shadow.renderOrder = -1; scene.add(shadow);
  scene.add(fxG); pip = makePipette(); scene.add(pip);
  spray = points(56, 'magic', 0.06, 0, 0, true); spray.vel = new Float32Array(56 * 3); spray.pt.visible = false; scene.add(spray.pt);
  canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('wheel', wheel, { passive: false });
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); stop(); PS3D.ok = false; document.dispatchEvent(new CustomEvent('ps3d-lost')); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) loop(); });
  return true;
}

const PS3D = {
  ok: false,
  attach(el) {
    if (!PS3D.ok || !el) return false;
    host = el; if (canvas.parentNode !== el) { el.textContent = ''; el.appendChild(canvas); } el.classList.add('is3d');
    canvas.style.touchAction = orbitFull() ? 'none' : 'pan-y';
    if (rcCur) PS3D.set(rcCur, optCur); fit(); tPrev = 0; loop();
    return true;
  },
  detach() { stop(); if (canvas.parentNode) canvas.parentNode.removeChild(canvas); host = null; hoverOn = false; },
  set(rc, opt) {
    if (!PS3D.ok) return; rcCur = P.norm(rc); optCur = Object.assign({}, opt || optCur);
    const changed = show(rcCur, optCur), lv = liquidLevel(cur, rcCur);
    fillTo = lv; if (changed) { fillCur = lv; corkT = corkTo = 0; corkManual = false; }
    if (host) fit(); loop();
  },
  spin(v) { vel = v || 6; idleAt = performance.now(); loop(); },
  shake() { shakeT = 1.4; MAT.liquid.uniforms.uSwirl.value = 1; loop(); },
  cork(open) { corkManual = !!open; corkTo = open ? 1 : 0; document.dispatchEvent(new CustomEvent('ps3d-cork', { detail: { open: !!open } })); loop(); },
  isOpen() { return corkTo > 0.5; },
  hover(on, c) { hoverOn = !!on; if (c) { hoverC = c; MAT.pipLiq.color.set(c); } if (on) corkTo = 1; loop(); },
  drip(c, n) { const now = performance.now(); MAT.pipLiq.color.set(c || hoverC); corkTo = 1; for (let i = 0; i < (n || 1); i++) dq.push({ c: c || hoverC, at: now + (corkT > 0.6 ? 80 : 320) + i * 170 }); loop(); },
  spray() {
    if (!cur || !spray) return; neckWorld(_v); const top = new T.Vector3().copy(_v); top.y += L(26);
    for (let i = 0; i < spray.n; i++) { const j = i * 3, a = Math.random() * PI * 2, sp = 0.6 + Math.random() * 1.2; spray.pos[j] = top.x; spray.pos[j + 1] = top.y; spray.pos[j + 2] = top.z; spray.vel[j] = Math.cos(a) * 0.35 + 0.5; spray.vel[j + 1] = 0.25 + Math.random() * 0.5; spray.vel[j + 2] = Math.sin(a) * 0.35 + sp * 0.6; }
    spray.pt.material.uniforms.uTint.value.set(P.colorOf(rcCur) || '#ffffff').lerp(new T.Color('#ffffff'), 0.5); sprayT = 0; loop();
  },
  zoom(f) { zoom = Math.max(0.7, Math.min(1.9, f == null ? 1 : zoom * f)); loop(); },
  reset() { zoom = 1; pitch = 0.12; loop(); },
  snap,
  cached(key) { return THUMB.get(key); },
  thumbs(items, cb) { (items || []).forEach((it) => { if (THUMB.has(it.key)) cb(it.key, THUMB.get(it.key)); else Q.push(Object.assign({ cb }, it)); }); pump(); }
};
window.PS3D = PS3D;
PS3D.ok = !!(P && B && B.DEF && await init());
if (PS3D.ok) { try { show(P.blank(), {}); } catch (e) { PS3D.ok = false; console.warn('[ps3d]', e); } }
addEventListener('resize', () => { if (host) fit(); });
document.dispatchEvent(new CustomEvent('ps3d-ready'));

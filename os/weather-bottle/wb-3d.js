/* WEATHER BOTTLE｜天氣瓶 — 3D 引擎（os/weather-bottle/wb-3d.js，ES module；由 wb.js 需要時才 import）
   window.WB3D.create({ skin, biome, residents, tier:'high'|'eco', dark }) → 一顆瓶子：
     .size(寬, 高)                      這顆瓶子要畫成幾個像素（已經乘過螢幕倍率）
     .frame(ctx2d, look, S)             畫一格到那個 2D 畫布（look＝WBCore.lookFor 的那組數值，S＝wb.js 每格給的動態：時間、轉角、傾斜、搖晃、閃電、流星…）
     .setSkin(id) .setWorld(biome, residents) .setDark(bool) .dispose()
   整個視窗只有「一個」WebGL context：所有瓶子（App 裡的大瓶、雙城的兩顆、主畫面的小組件）輪流畫在同一張隱藏的畫布上，
   再貼到各自的 2D 畫布，所以再多顆也不會把瀏覽器的 WebGL context 用完。
   玻璃的做法：瓶內的小世界先畫到一張圖，玻璃再照法線偏移取樣（見 wb-3d-glsl.js 的 GLASS_F）。 */
// 由 wb.js 並行載入四個模組，各自可重試，共用同一份 Three。
let T, G, PT, initialCanvas;
export function initialize(three, shaders, parts, canvas) {
  initialCanvas = canvas;
  parts.initialize(three);
  T = three; G = shaders; PT = parts;
  globalThis.WB3D = WB3D;
  return WB3D;
}

const C = globalThis.WBCore, SH = globalThis.WBShapes;
const clamp = C.clamp, lerp = C.lerp, sstep = C.sstep;
const V3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const FOV = 24, TAN = Math.tan(FOV * Math.PI / 360);

export const TIERS = {
  high: { name: 'high', dpr: 2, rt: 1, msaa: 4, rain: 300, snow: 230, leaves: 28, dust: 170, seg: 80, blur: 0.022 },
  eco: { name: 'eco', dpr: 1.5, rt: 0.75, msaa: 0, rain: 150, snow: 110, leaves: 16, dust: 80, seg: 48, blur: 0.02 }
};

/* ───────── 共用的 renderer（整個視窗一個） ───────── */
let R = null, glc = null, dead = false, had = false, drops = null, cloudGeos = null, blank = null, blank0 = null;
const live = new Set(), lostCbs = new Set();
function engine() {
  if (R || dead) return R;
  try {
    glc = initialCanvas || document.createElement('canvas');
    initialCanvas = null; glc.width = 2; glc.height = 2;
    R = new T.WebGLRenderer({ canvas: glc, antialias: true, alpha: true, premultipliedAlpha: true, stencil: false, powerPreference: 'default' });
  } catch (e) { R = null; dead = true; if (had) setTimeout(() => { dead = false; }, 8000); return null; }
  had = true;
  R.autoClear = false; R.setPixelRatio(1); R.setClearColor(0x000000, 0); R.sortObjects = true;
  glc.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); dead = true;
    const L = Array.from(live); L.forEach((b) => { try { b.dispose(); } catch (er) { /* 略過 */ } });
    try { R.dispose(); } catch (er) { /* 略過 */ }
    R = null; drops = null; cloudGeos = null; blank = null; blank0 = null;
    lostCbs.forEach((fn) => { try { fn(); } catch (er) { /* 略過 */ } });
    // 過一陣子再允許重新建立（瀏覽器通常幾秒內就會把顯示卡還回來）
    setTimeout(() => { dead = false; }, 4000);
  });
  drops = PT.dropsTexture(256); cloudGeos = PT.buildClouds();
  const bd = new Uint8Array([0, 0, 0, 255]); blank = new T.DataTexture(bd, 1, 1, T.RGBAFormat, T.UnsignedByteType); blank.needsUpdate = true;
  blank0 = new T.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1, T.RGBAFormat, T.UnsignedByteType); blank0.needsUpdate = true;
  return R;
}
function ensureCanvas(w, h) {
  if (w > glc.width || h > glc.height) R.setSize(Math.max(glc.width, w), Math.max(glc.height, h), false);
}
function mat(v, f, uniforms, o = {}) {
  return new T.ShaderMaterial(Object.assign({ vertexShader: v, fragmentShader: f, uniforms, premultipliedAlpha: true }, o));
}

/* ───────── 一群粒子 ───────── */
class Flock {
  constructor(n) { this.n = n; this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.r = new Float32Array(n); for (let i = 0; i < n; i++) this.r[i] = Math.random(); this.ready = false; }
}

class Bottle {
  constructor(o) {
    this.tier = TIERS[o.tier] || TIERS.eco; this.skin = ''; this.biome = o.biome || 'meadow'; this.residents = (o.residents || []).slice(); this.dark = !!o.dark;
    this.w = 2; this.h = 2; this.rt = null; this.cam = new T.PerspectiveCamera(FOV, 1, 0.4, 40);
    this.inner = new T.Scene(); this.outer = new T.Scene(); this.own = []; this.worldOwn = [];
    this.t = 0; this.cover = 0; this.tilt = [0, 0, 0, 0]; this.cloudA = []; this.hop = 0; this.swing = 0;
    const u = (v) => ({ value: v });
    // 瓶內共用的 uniform
    this.u = { uTime: u(0), uWind: u(0.1), uWindDir: u(new T.Vector2(1, 0)), uCover: u(0), uLightDir: u(V3(-0.4, 0.8, 0.5)), uLightC: u(V3(1, 1, 1)), uAmbC: u(V3(1, 1, 1)), uFogC: u(V3(1, 1, 1)), uRimC: u(V3(1, 1, 1)),
      uLightI: u(1), uAmbI: u(0.6), uFog: u(0), uWet: u(0), uGlow: u(0), uFlash: u(0), uBaseY: u(0), uSpec: u(0), uView: u(V3()),
      uTop: u(V3()), uMid: u(V3()), uHor: u(V3()), uRain: u(0), uRipple: u(0) };
    // 瓶外配件用的（攝影棚的光，不跟天氣走）
    this.uo = { uTime: this.u.uTime, uWind: u(0), uWindDir: u(new T.Vector2(1, 0)), uCover: u(0), uLightDir: u(V3(-0.5, 0.8, 0.6)), uLightC: u(V3(1, 0.98, 0.95)), uAmbC: u(V3(0.9, 0.93, 1)), uFogC: u(V3(1, 1, 1)), uRimC: u(V3(1, 1, 1)),
      uLightI: u(0.78), uAmbI: u(0.62), uFog: u(0), uWet: u(0), uGlow: u(0), uFlash: u(0), uBaseY: u(-9), uSpec: u(0.08), uView: this.u.uView };
    live.add(this);
    this.setSkin(o.skin || 'classic');
  }
  keep(x) { this.own.push(x); return x; }
  /* ── 瓶身 ── */
  setSkin(id) {
    if (this.skin === id && this.shape) return;
    this.skin = id; this.shape = SH.get(id);
    this.clearAll();
    this.buildOuter(); this.buildSky(); this.buildWorld(); this.buildWeather();
    this.fit();
  }
  setWorld(biome, residents) {
    // Power policy and theme changes can reapply an unchanged scene.
    if (this.biome === (biome || 'meadow') && Array.isArray(residents) &&
        residents.length === this.residents.length &&
        residents.every((id,i) => id === this.residents[i])) return;
    this.biome = biome || 'meadow'; this.residents = (residents || []).slice();
    this.worldOwn.forEach((x) => { if (x.parent) x.parent.remove(x); if (x.geometry) x.geometry.dispose(); }); this.worldOwn = [];
    this.buildWorld();
  }
  setDark(d) { this.dark = !!d; }
  clearAll() {
    [this.inner, this.outer].forEach((s) => { while (s.children.length) s.remove(s.children[0]); });
    this.own.concat(this.worldOwn).forEach((x) => { if (x.geometry && cloudGeos.indexOf(x.geometry) < 0) x.geometry.dispose(); if (x.material) x.material.dispose(); if (x.isTexture) x.dispose(); });
    this.own = []; this.worldOwn = [];
  }
  buildOuter() {
    const sh = this.shape, pts = sh.prof.map((p) => new T.Vector2(Math.max(p[0], 0.0005), p[1]));
    let len = 0; for (let i = 1; i < sh.prof.length; i++) len += Math.hypot(sh.prof[i][0] - sh.prof[i - 1][0], sh.prof[i][1] - sh.prof[i - 1][1]);
    const geo = new T.LatheGeometry(pts, this.tier.seg);
    this.gu = { tInner: { value: blank }, tDrops: { value: drops }, tMask: { value: blank0 }, uVp: { value: new T.Vector4(0, 0, 2, 2) }, uTint: { value: V3(sh.tint[0], sh.tint[1], sh.tint[2]) }, uEnvHi: { value: V3(1, 1, 1) }, uEnvLo: { value: V3(0.6, 0.66, 0.74) }, uLightC: { value: V3(1, 1, 1) },
      uTintA: { value: sh.tintA }, uTime: this.u.uTime, uBeads: { value: 0 }, uRun: { value: 0 }, uGFog: { value: 0 }, uDark: { value: 0 }, uFlash: this.u.uFlash, uRefr: { value: 0.085 }, uDropU: { value: Math.PI * 2 * sh.rMax / 1.15 }, uDropV: { value: len / 1.15 }, uLightI: { value: 1 }, uBlur: { value: this.tier.blur } };
    // 影子
    this.shadowU = { uSky: { value: V3(1, 1, 1) }, uDark: this.gu.uDark, uSoft: { value: sh.hangs ? 0.45 : 1 }, uLightI: { value: 1 } };
    const shg = new T.PlaneGeometry(2, 2), shm = this.keep(new T.Mesh(shg, mat(G.SHADOW_V, G.SHADOW_F, this.shadowU, { transparent: true, depthWrite: false })));
    const br = Math.max(sh.rIn(sh.bottom + 0.06) + 0.2, sh.rMax * 0.8);
    shm.rotation.x = -Math.PI / 2; shm.scale.set(br * (sh.hangs ? 1.0 : 1.5), br * 1.1, 1); shm.position.y = sh.bottom - 0.004; shm.renderOrder = -5; this.outer.add(shm);
    // 玻璃背面、配件、玻璃正面
    const back = this.keep(new T.Mesh(geo, mat(G.GLASS_V, G.GBACK_F, { uTint: this.gu.uTint, uDark: this.gu.uDark }, { transparent: true, depthWrite: false, side: T.BackSide })));
    back.renderOrder = -2; this.outer.add(back);
    const cap = PT.buildCap(sh);
    this.capMat = this.keep(mat(G.SURF_V, G.SURF_F, this.uo));
    if (cap.geo) { const m = this.keep(new T.Mesh(cap.geo, this.capMat)); this.outer.add(m); }
    this.charm = null; this.paper = null;
    if (cap.charm) {
      const cu = Object.assign({}, this.uo, { uSpec: { value: cap.charm.spec } });
      const m = this.keep(new T.Mesh(cap.charm.geo, mat(G.SURF_V, G.SURF_F, cu, { side: T.DoubleSide })));
      // 掛在瓶頸上、順著瓶肩躺著：往外傾到整條都在玻璃外面為止
      const r0 = Math.hypot(cap.charm.pos[0], cap.charm.pos[2]), y0 = cap.charm.pos[1], phi = 0.5; let lean = 0;
      for (; lean < 1.3; lean += 0.04) { let ok = true; for (let d = 0.1; d <= 0.5; d += 0.05) { if (r0 + Math.sin(lean) * d < sh.rIn(y0 - Math.cos(lean) * d) + sh.wall + 0.035) { ok = false; break; } } if (ok) break; }
      m.rotation.order = 'YXZ'; m.rotation.y = phi; m.rotation.x = -lean; this.charmLean = lean; this.charmPhi = phi;
      m.position.set(Math.sin(phi) * r0, y0, Math.cos(phi) * r0); this.outer.add(m); this.charm = m;
    }
    if (cap.paper) {
      this.paperU = { uTime: this.u.uTime, uWind: this.u.uWind, uSwing: { value: 0 }, uA: { value: V3(0.99, 0.97, 0.93) }, uB: { value: V3(0.72, 0.86, 0.95) }, uInk: { value: V3(0.36, 0.56, 0.78) }, uDark: this.gu.uDark };
      const m = this.keep(new T.Mesh(cap.paper.geo, mat(G.PAPER_V, G.PAPER_F, this.paperU, { side: T.DoubleSide })));
      m.position.set(cap.paper.pos[0], cap.paper.pos[1], cap.paper.pos[2]); this.outer.add(m); this.paper = m;
    }
    const glass = this.keep(new T.Mesh(geo, mat(G.GLASS_V, G.GLASS_F, this.gu, { transparent: true, depthWrite: false, side: T.FrontSide })));
    glass.renderOrder = 5; this.outer.add(glass); this.glass = glass;
  }
  buildSky() {
    const sh = this.shape, g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.su = { uMap: { value: new T.Vector4(0, 0, 1, 1) }, uTop: this.u.uTop, uMid: this.u.uMid, uHor: this.u.uHor, uSunC: { value: V3(1, 1, 1) }, uY: { value: new T.Vector4(sh.waterY, sh.skyTop, sh.fade[0], sh.fade[1]) },
      uSun: { value: new T.Vector4(0, 0, 0, 0) }, uMoon: { value: new T.Vector4(0, 0, 0, 0.5) }, uStars: { value: 0 }, uTime: this.u.uTime, uFlash: this.u.uFlash, uRainbow: { value: 0 }, uGlow: { value: 0 },
      uRad: { value: clamp(sh.rIn(sh.sun[1]) / 0.85, 0.5, 1) }, uMet: { value: new T.Vector4(0, 0, 0, -1) }, uBow: { value: new T.Vector4(0, 0, 0.5, 0.1) },
      uBolt: { value: Array.from({ length: 8 }, () => new T.Vector2()) }, uBoltA: { value: 0 } };
    const m = this.keep(new T.Mesh(g, mat(G.SKY_V, G.SKY_F, this.su, { depthTest: false, depthWrite: false })));
    m.frustumCulled = false; m.renderOrder = -10; this.inner.add(m);
    // 水：側面的一截＋水面
    const wp = []; const y0 = sh.bottom + sh.wall, y1 = sh.waterY;
    wp.push(new T.Vector2(0.0005, y0)); for (let i = 0; i <= 10; i++) { const y = lerp(y0, y1, i / 10); wp.push(new T.Vector2(Math.max(0.001, sh.rIn(y) - 0.004), y)); }
    this.wbU = { uMid: this.u.uMid, uTop: this.u.uTop, uView: this.u.uView, uY0: { value: y0 }, uY1: { value: y1 }, uCover: this.u.uCover, uLightI: this.u.uLightI, uTime: this.u.uTime };
    const wb = this.keep(new T.Mesh(new T.LatheGeometry(wp, 40), mat(G.WBODY_V, G.WBODY_F, this.wbU, { transparent: true, depthWrite: false })));
    wb.renderOrder = 1; this.inner.add(wb);
    const wr = sh.rIn(sh.waterY) - 0.004;
    this.wU = { uHor: this.u.uHor, uMid: this.u.uMid, uTop: this.u.uTop, uLightDir: this.u.uLightDir, uLightC: this.u.uLightC, uView: this.u.uView, uFogC: this.u.uFogC, uTime: this.u.uTime, uRipple: this.u.uRipple, uRain: this.u.uRain,
      uCover: this.u.uCover, uLightI: this.u.uLightI, uFlash: this.u.uFlash, uShore: { value: sh.ground.r / wr }, uRad: { value: wr }, uFog: this.u.uFog, uSun: { value: 1 } };
    const water = this.keep(new T.Mesh(new T.CircleGeometry(wr, 56), mat(G.WATER_V, G.WATER_F, this.wU, { transparent: true, depthWrite: false })));
    water.rotation.x = -Math.PI / 2;
    this.waterG = new T.Group(); this.waterG.position.y = sh.waterY; this.waterG.add(water); water.renderOrder = 2; this.inner.add(this.waterG);
    this.u.uBaseY.value = sh.waterY;
  }
  buildWorld() {
    const sh = this.shape, add = (m) => { this.worldOwn.push(m); this.inner.add(m); return m; };
    if (!this.surf) this.surf = mat(G.SURF_V, G.SURF_F, this.u);
    if (!this.surf2) this.surf2 = mat(G.SURF_V, G.SURF_F, this.u, { side: T.DoubleSide });
    const ter = PT.buildTerrain(sh, this.biome); add(new T.Mesh(ter.geo, this.surf));
    const w = PT.buildWorld(sh, this.biome, this.residents, this.tier.name);
    this.hAt = w.hAt;
    if (w.statics) add(new T.Mesh(w.statics, this.surf));
    add(new T.Mesh(w.grass, this.surf2));
    this.animals = w.animals.map((a) => { const m = add(new T.Mesh(a.geo, this.surf)); m.position.set(a.pos[0], a.pos[1], a.pos[2]); m.rotation.y = a.yaw; return { m, kind: a.kind, y: a.pos[1], ph: Math.random() * 6 }; });
  }
  buildWeather() {
    const sh = this.shape, tr = this.tier;
    // 雲
    this.clouds = [];
    const N = 9;
    for (let i = 0; i < N; i++) {
      const layer = i % 3, y = lerp(sh.clouds[0], sh.clouds[1], layer / 2) + ((i * 0.37) % 1 - 0.5) * 0.05, ri = sh.rIn(y);
      const cu = { uLit: { value: V3(1, 1, 1) }, uShade: { value: V3(0.8, 0.85, 0.92) }, uLightDir: this.u.uLightDir, uLightC: this.u.uLightC, uView: this.u.uView, uFogC: this.u.uFogC, uAlpha: { value: 0 }, uFlash: this.u.uFlash, uLightI: this.u.uLightI, uFog: this.u.uFog };
      const m = this.keep(new T.Mesh(cloudGeos[i % 3], mat(G.CLOUD_V, G.CLOUD_F, cu, { transparent: true })));
      m.renderOrder = 3; this.inner.add(m);
      const sc = clamp(ri, 0.3, 1) * (0.42 + ((i * 0.61) % 1) * 0.26);
      this.clouds.push({ m, cu, y, a: i * 2.4 + 0.6, orbit: Math.max(0, ri - 0.46 * sc) * (0.34 + ((i * 0.53) % 1) * 0.6), sc, sp: (0.05 + layer * 0.03) * (i % 2 ? 1 : -0.6), th: [0.06, 0.3, 0.52, 0.16, 0.7, 0.4, 0.82, 0.24, 0.6][i] });
    }
    // 陰天、雷雨的雲頂：幾大團雲併成一整片，壓在上面（底面是暗的，才有「厚重」的感覺）
    const cy = sh.clouds[1] + 0.06, cr = Math.max(sh.rIn(cy), 0.2);
    this.ceilU = { uLit: { value: V3(1, 1, 1) }, uShade: { value: V3(0.6, 0.65, 0.7) }, uLightDir: this.u.uLightDir, uLightC: this.u.uLightC, uView: this.u.uView, uFogC: this.u.uFogC, uAlpha: { value: 0 }, uFlash: this.u.uFlash, uLightI: this.u.uLightI, uFog: this.u.uFog };
    const cm = this.keep(mat(G.CLOUD_V, G.CLOUD_F, this.ceilU, { transparent: true }));
    this.ceil = new T.Group(); this.ceil.position.y = cy; this.inner.add(this.ceil);
    for (let i = 0; i < 6; i++) {
      const m = new T.Mesh(cloudGeos[i % 3], cm), a = i * 1.2566 + 0.4, rr = i === 0 ? 0 : cr * 0.5, k = cr * (i === 0 ? 2.1 : 1.5);
      m.position.set(Math.cos(a) * rr, (i % 2) * 0.03, Math.sin(a) * rr); m.rotation.y = a * 1.7; m.scale.set(k, k * 0.74, k); m.renderOrder = 3; this.ceil.add(m);
    }
    // 粒子能活動的範圍：每個高度的瓶內半徑
    this.y0 = sh.waterY; this.y1 = sh.skyTop - 0.04; this.lut = new Float32Array(48);
    for (let i = 0; i < 48; i++) this.lut[i] = sh.rIn(lerp(this.y0, this.y1, i / 47));
    // 雨
    const rn = tr.rain, rg = new T.BufferGeometry(), rp = new Float32Array(rn * 12), rc = new Float32Array(rn * 8), ri = new Uint16Array(rn * 6);
    for (let i = 0; i < rn; i++) { rc.set([-1, 0, 1, 0, -1, 1, 1, 1], i * 8); const b = i * 4; ri.set([b, b + 1, b + 2, b + 2, b + 1, b + 3], i * 6); }
    rg.setAttribute('position', new T.BufferAttribute(rp, 3)); rg.setAttribute('aCorner', new T.BufferAttribute(rc, 2)); rg.setIndex(new T.BufferAttribute(ri, 1));
    this.rainU = { uVel: { value: V3(0, -1, 0) }, uLen: { value: 0.12 }, uWidth: { value: 0.0045 }, uColor: { value: V3(0.86, 0.92, 1) }, uAlpha: { value: 0 } };
    this.rain = this.keep(new T.Mesh(rg, mat(G.RAIN_V, G.RAIN_F, this.rainU, { transparent: true, depthWrite: false, side: T.DoubleSide })));
    this.rain.frustumCulled = false; this.rain.renderOrder = 4; this.inner.add(this.rain); this.rainF = new Flock(rn);
    // 雪、葉子、沙塵、（沙漏的）星砂
    const pts = (n, kind, a, b) => {
      const g = new T.BufferGeometry(), p = new Float32Array(n * 3), d = new Float32Array(n * 4);
      g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('aData', new T.BufferAttribute(d, 4));
      const uu = { uPx: { value: 100 }, uColA: { value: V3(a[0], a[1], a[2]) }, uColB: { value: V3(b[0], b[1], b[2]) }, uAlpha: { value: 0 }, uKind: { value: kind } };
      const m = this.keep(new T.Points(g, mat(G.PT_V, G.PT_F, uu, { transparent: true, depthWrite: false })));
      m.frustumCulled = false; m.renderOrder = 4; this.inner.add(m);
      return { m, g, uu, f: new Flock(n), d };
    };
    this.snow = pts(tr.snow, 0, [1, 1, 1], [0.9, 0.95, 1]);
    this.leaves = pts(tr.leaves, 1, C.rgb('#7CC46A'), C.rgb('#F0A85A'));
    this.dustP = pts(tr.dust, 2, C.rgb('#F3D38A'), C.rgb('#FFF0C2'));
    this.sand = sh.id === 'hourglass' ? pts(54, 3, C.rgb('#F2CF6E'), C.rgb('#FFF4C8')) : null;
    // 霧：三片薄片，前後錯開
    this.fogs = [];
    const fh = sh.skyTop - sh.waterY, fw = sh.rMax * 2.1;
    for (let i = 0; i < 3; i++) {
      const fu = { uFogC: this.u.uFogC, uFog: { value: 0 }, uTime: this.u.uTime, uSeed: { value: i * 0.7 + 0.2 }, uY0: { value: sh.waterY - 0.02 }, uY1: { value: sh.skyTop }, uRad: { value: sh.rMax } };
      const pg = new T.PlaneGeometry(fw, fh + 0.2); pg.translate(0, (sh.waterY + sh.skyTop) / 2, 0);
      const m = this.keep(new T.Mesh(pg, mat(G.FOG_V, G.FOG_F, fu, { transparent: true, depthWrite: false })));
      m.renderOrder = 6; this.inner.add(m); this.fogs.push({ m, fu, off: (i - 1) * 0.42 });
    }
  }
  rAt(y) { const t = clamp((y - this.y0) / (this.y1 - this.y0), 0, 1) * 47, i = Math.floor(t), f = t - i; return this.lut[i] * (1 - f) + this.lut[Math.min(47, i + 1)] * f; }
  floorAt(x, z) { const r = Math.hypot(x, z); return r < this.shape.ground.r * 1.05 ? Math.max(this.hAt(x, z), this.shape.waterY) : this.shape.waterY; }
  /* ── 鏡頭 ── */
  fit() {
    const sh = this.shape, top = sh.top + 0.06, bot = sh.bottom - (sh.hangs ? 0.04 : 0.16), H = top - bot, W = sh.rMax * 2.24, asp = this.w / Math.max(1, this.h);
    this.cy = (top + bot) / 2; this.dist = Math.max(H / 2 / TAN, W / 2 / (TAN * asp)) * 1.03 + sh.rMax * 0.75;
    this.cam.aspect = asp; this.cam.updateProjectionMatrix();
  }
  size(w, h) {
    w = Math.max(8, Math.round(w)); h = Math.max(8, Math.round(h));
    if (w === this.w && h === this.h && this.rt) return;
    this.w = w; this.h = h;
    if (this.rt) this.rt.dispose();
    const rw = Math.max(8, Math.round(w * this.tier.rt)), rh = Math.max(8, Math.round(h * this.tier.rt));
    this.rt = new T.WebGLRenderTarget(rw, rh, { samples: this.tier.msaa, depthBuffer: true, stencilBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false });
    this.rtH = rh; this.fit();
  }
  /* ── 一格 ── */
  frame(ctx, look, S) {
    if (!R || !this.rt || R.getContext().isContextLost()) return false;
    const sh = this.shape, u = this.u, dt = Math.min(0.05, S.dt || 0), t = S.t, calm = !!S.reduced;
    u.uTime.value = t;
    const set3 = (v, c, k = 1) => v.set(c[0] * k, c[1] * k, c[2] * k);
    set3(u.uTop.value, look.top); set3(u.uMid.value, look.mid); set3(u.uHor.value, look.hor);
    set3(u.uLightC.value, look.light); set3(u.uAmbC.value, look.amb); set3(u.uFogC.value, look.fogc); set3(u.uRimC.value, look.hor);
    u.uLightI.value = look.lightI; u.uAmbI.value = look.ambI; u.uFog.value = clamp(look.fog, 0, 1); u.uWet.value = look.wet; u.uGlow.value = look.glow; u.uFlash.value = S.flash || 0;
    u.uWind.value = calm ? Math.min(look.wind, 0.1) : look.wind; u.uCover.value = S.cover; u.uRain.value = calm ? look.rain * 0.3 : look.rain; u.uRipple.value = look.ripple;
    // 鏡頭：繞著瓶子轉（yaw），稍微俯視（pitch）
    const yaw = S.yaw || 0, pitch = S.pitch == null ? 0.12 : S.pitch, cp = Math.cos(pitch), cam = this.cam;
    cam.position.set(Math.sin(yaw) * cp * this.dist, this.cy + Math.sin(pitch) * this.dist, Math.cos(yaw) * cp * this.dist);
    cam.lookAt(0, this.cy, 0); cam.updateMatrixWorld();
    u.uView.value.copy(cam.position);
    const right = V3(Math.cos(yaw), 0, -Math.sin(yaw)), toCam = V3(Math.sin(yaw), 0, Math.cos(yaw));
    // 光的方向：太陽（或月亮）那一側的斜上方，稍微偏向鏡頭這一邊，小世界才有立體感
    const lx = look.sun > 0.05 || look.moon < 0.05 ? look.sunX : 0.3, el = clamp(look.sunEl, 4, 62) * Math.PI / 180;
    u.uLightDir.value.copy(right).multiplyScalar(lx * 1.8).addScaledVector(toCam, 0.55).add(V3(0, 0.42 + Math.sin(el) * 0.7, 0)).normalize();
    u.uWindDir.value.set(right.x, right.z);
    // 天空：螢幕座標 → 瓶子平面座標
    const o = V3(0, 0, 0).project(cam), up = V3(0, 1, 0).project(cam), rt = right.clone().project(cam), su = this.su;
    su.uMap.value.set(o.x, o.y, rt.x - o.x, up.y - o.y);
    const ys = lerp(sh.waterY + 0.12, sh.sun[1], clamp(Math.sin(el) / 0.82, 0, 1)), rs = sh.rIn(ys);
    su.uSun.value.set(look.sunX * 1.84 * rs, ys, look.sun, look.halo); set3(su.uSunC.value, look.sunc);
    su.uMoon.value.set((sh.moon ? sh.moon[0] : 0.36) * 1.8 * sh.rIn(sh.moon ? sh.moon[1] : sh.sun[1]) * 0.8, sh.moon ? sh.moon[1] : sh.sun[1], look.moon, look.moonPhase == null ? 0.5 : look.moonPhase);
    su.uStars.value = look.stars; su.uRainbow.value = look.rainbow; su.uGlow.value = look.glow * (look.sun > 0.5 ? 1 : 0.35);
    // 彩虹：一道跨過整個瓶子的大弧，從雲後面穿過去
    const mid = (sh.waterY + sh.skyTop) / 2, bowR = sh.rIn(mid) * 1.03;
    su.uBow.value.set(-0.04 * sh.rIn(mid), sh.clouds[0] + 0.3 - bowR, bowR, Math.min(0.16, bowR * 0.17));
    if (S.met && S.met.p >= 0) { const my = lerp(mid, sh.skyTop - 0.1, S.met.y); su.uMet.value.set(S.met.x * sh.rIn(my) * 0.7, my, S.met.ang, S.met.p); } else su.uMet.value.w = -1;
    if (S.bolt && S.boltA > 0.01) { const yb0 = sh.waterY + 0.04, yb1 = sh.clouds[1]; for (let i = 0; i < 8; i++) { const y = lerp(yb1, yb0, i / 7); su.uBolt.value[i].set(S.bolt[i] * sh.rIn(y) * 0.8, y); } su.uBoltA.value = S.boltA; } else su.uBoltA.value = 0;
    // 雲
    const ca = clamp(look.cloud, 0, 1), lit = look.ccol, shd = look.cshade, cs = look.cspeed * (calm ? 0.2 : 1);
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i]; c.a += dt * c.sp * cs * (0.5 + look.wind);
      const al = sstep(c.th - 0.1, c.th + 0.07, ca) * 0.97, k = c.sc * (1 + 0.36 * ca);
      c.m.visible = al > 0.01; c.cu.uAlpha.value = al; set3(c.cu.uLit.value, lit); set3(c.cu.uShade.value, shd);
      const orb = Math.max(0, Math.min(c.orbit, sh.rIn(c.y) - 0.5 * k));
      c.m.position.set(Math.cos(c.a) * orb, c.y + Math.sin(t * 0.3 + i) * 0.012, Math.sin(c.a) * orb); c.m.rotation.y = -c.a + Math.PI / 2; c.m.scale.set(k, k * (1 + 0.55 * look.thunder), k);
    }
    const ceilA = sstep(0.8, 0.96, ca) * 0.97; this.ceil.visible = ceilA > 0.01; this.ceilU.uAlpha.value = ceilA; set3(this.ceilU.uLit.value, mix(shd, lit, 0.62)); set3(this.ceilU.uShade.value, shd, 0.86); this.ceil.rotation.y += dt * 0.03 * cs;
    // 水面跟著重力傾斜（彈簧）
    const tl = this.tilt, gx = (S.grav ? S.grav[0] : 0), gz = (S.grav ? S.grav[1] : 0);
    tl[2] += ((gx * 0.22 - tl[0]) * 60 - tl[2] * 7) * dt; tl[3] += ((gz * 0.22 - tl[1]) * 60 - tl[3] * 7) * dt; tl[0] += tl[2] * dt; tl[1] += tl[3] * dt;
    this.waterG.rotation.z = -clamp(tl[0], -0.22, 0.22) * Math.cos(yaw) + clamp(tl[1], -0.22, 0.22) * Math.sin(yaw); this.waterG.rotation.x = clamp(tl[1], -0.22, 0.22) * Math.cos(yaw) + clamp(tl[0], -0.22, 0.22) * Math.sin(yaw);
    this.wU.uSun.value = Math.max(look.sun, look.moon * 0.6);
    // 住客的小動作
    for (const a of this.animals) {
      if (calm) { a.m.position.y = a.y; a.m.scale.setScalar(1); continue; }
      if (a.kind === 'rabbit') { const ph = (t * 0.5 + a.ph) % 4, hp = ph < 0.9 ? Math.abs(Math.sin(ph / 0.9 * Math.PI * 2)) : 0; a.m.position.y = a.y + hp * 0.045 * this.shape.ground.r / 0.72; a.m.rotation.z = Math.sin(t * 1.7 + a.ph) * 0.03; }
      else { const b = Math.sin(t * 1.1 + a.ph); a.m.scale.set(1 + b * 0.012, 1 - b * 0.016, 1 + b * 0.012); a.m.rotation.z = Math.sin(t * 0.6 + a.ph) * 0.035; }
    }
    this.particles(look, S, dt, t, right, calm);
    // 霧片：正對鏡頭
    for (const f of this.fogs) { f.m.quaternion.copy(cam.quaternion); f.m.position.copy(toCam).multiplyScalar(f.off); f.fu.uFog.value = clamp(look.fog * (f.off > 0.1 ? 0.3 : 0.5), 0, 1); f.m.visible = look.fog > 0.01; }
    // 瓶外：配件的光、吊飾的擺動、短冊
    this.swing += ((S.kickX || 0) * 3 - this.swing * 3) * dt;
    if (this.charm) { this.charm.rotation.z = calm ? 0 : Math.sin(t * 1.25) * (0.03 + look.wind * 0.1) + this.swing * 0.3; this.charm.rotation.x = -this.charmLean - (calm ? 0 : Math.abs(Math.sin(t * 0.9 + 1)) * 0.02 * (1 + look.wind * 2)); this.charm.renderOrder = Math.cos(yaw - this.charmPhi) > -0.1 ? 7 : -1; }
    if (this.paperU) this.paperU.uSwing.value = this.swing * 0.5;
    const gu = this.gu, dk = this.dark ? 1 : 0;
    gu.uDark.value = dk; gu.uBeads.value = look.beads; gu.uRun.value = clamp(look.rain * 1.1 - 0.25, 0, 1) * (calm ? 0.2 : 1); gu.uGFog.value = look.gfog; gu.uLightI.value = clamp(look.lightI + look.ambI * 0.4, 0.3, 1.1);
    gu.tInner.value = this.rt.texture; gu.uVp.value.set(0, 0, this.w, this.h);
    if (S.mask) { if (!this.maskTex || this.maskTex.image !== S.mask) { if (this.maskTex) this.maskTex.dispose(); this.maskTex = new T.CanvasTexture(S.mask); this.maskTex.minFilter = T.LinearFilter; this.maskTex.generateMipmaps = false; this.maskV = -1; } if (this.maskV !== S.maskV) { this.maskTex.needsUpdate = true; this.maskV = S.maskV; } gu.tMask.value = this.maskTex; } else gu.tMask.value = blank0;
    set3(gu.uEnvHi.value, mix(look.top, [1, 1, 1], this.dark ? 0.35 : 0.72)); set3(gu.uEnvLo.value, mix(look.hor, this.dark ? [0.12, 0.15, 0.22] : [0.62, 0.68, 0.76], 0.6));
    set3(this.shadowU.uSky.value, mix(look.mid, look.sunc, 0.4)); this.shadowU.uLightI.value = look.lightI * (look.sun > 0.3 || look.moon > 0.5 ? 1 : 0.35);
    set3(this.uo.uAmbC.value, mix([0.9, 0.93, 1], look.mid, 0.22)); this.uo.uAmbI.value = this.dark ? 0.5 : 0.64; this.uo.uLightI.value = this.dark ? 0.66 : 0.8;
    this.uo.uLightDir.value.copy(right).multiplyScalar(-0.5).addScaledVector(toCam, 0.62).add(V3(0, 0.8, 0)).normalize();
    // 畫：先瓶內 → 圖，再瓶外 → 畫布 → 貼到 2D 畫布
    ensureCanvas(this.w, this.h);
    this.snow.uu.uPx.value = this.leaves.uu.uPx.value = this.dustP.uu.uPx.value = this.rtH / (2 * TAN); if (this.sand) this.sand.uu.uPx.value = this.rtH / (2 * TAN);
    R.setRenderTarget(this.rt); R.setScissorTest(false); R.setClearColor(0x000000, 0); R.clear(true, true, false); R.render(this.inner, cam);
    R.setRenderTarget(null); R.setViewport(0, 0, this.w, this.h); R.setScissor(0, 0, this.w, this.h); R.setScissorTest(true); R.clear(true, true, false); R.render(this.outer, cam);
    // webglcontextlost 會晚一個事件才送出，別把剛失效的空白畫面貼回去。
    if (R.getContext().isContextLost()) return false;
    if (ctx) { ctx.clearRect(0, 0, this.w, this.h); ctx.drawImage(glc, 0, glc.height - this.h, this.w, this.h, 0, 0, this.w, this.h); }
    return true;
  }
  particles(look, S, dt, t, right, calm) {
    const sh = this.shape, kick = S.kick || null, en = S.energy || 0, gx = (S.grav ? S.grav[0] : 0);
    const spawnTop = (F, i, yLo, yHi) => { const y = lerp(yLo, yHi, Math.random()), a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * this.rAt(y) * 0.86; F.p[i * 3] = Math.cos(a) * r; F.p[i * 3 + 1] = y; F.p[i * 3 + 2] = Math.sin(a) * r; };
    const anywhere = (F, i) => spawnTop(F, i, this.y0 + 0.05, this.y1);
    // 雨
    const rn = this.rainF.n, ract = calm ? Math.round(look.rain * rn * 0.3) : Math.round(clamp(look.rain, 0, 1) * rn);
    this.rain.visible = ract > 0; this.rainU.uAlpha.value = clamp(0.3 + look.rain * 0.4, 0, 0.75) * (look.lightI + 0.55);
    if (ract > 0) {
      const F = this.rainF, wx = (look.wind * 0.55 + gx * 0.8) + (S.shake ? S.shake[0] : 0) * 0.4, dir = this.rainU.uVel.value; dir.copy(right).multiplyScalar(wx).add(V3(0, -1, 0)).normalize();
      this.rainU.uLen.value = lerp(0.07, 0.15, look.rain) * (calm ? 0.6 : 1); this.rainU.uWidth.value = lerp(0.003, 0.005, look.rain);
      const cl0 = sh.clouds[0], cl1 = sh.clouds[1], pa = this.rain.geometry.attributes.position.array, sp = calm ? 0.5 : 1;
      if (!F.ready) { for (let i = 0; i < rn; i++) spawnTop(F, i, this.y0, cl1); F.ready = true; }
      for (let i = 0; i < ract; i++) {
        const v = (2.0 + F.r[i] * 1.2) * sp * dt, j = i * 3; F.p[j] += dir.x * v; F.p[j + 1] += dir.y * v; F.p[j + 2] += dir.z * v;
        const x = F.p[j], y = F.p[j + 1], z = F.p[j + 2];
        if (y < this.y0 + 0.2 ? y < this.floorAt(x, z) : false) spawnTop(F, i, cl0, cl1); else if (Math.hypot(x, z) > this.rAt(y) * 0.95) spawnTop(F, i, cl0, cl1);
        const k = i * 12; for (let c = 0; c < 4; c++) { pa[k + c * 3] = F.p[j]; pa[k + c * 3 + 1] = F.p[j + 1]; pa[k + c * 3 + 2] = F.p[j + 2]; }
      }
      this.rain.geometry.attributes.position.needsUpdate = true; this.rain.geometry.setDrawRange(0, ract * 6);
    }
    // 會被搖動的粒子：雪、葉子、沙塵。搖一下＝每一顆都得到一個往外甩、往上揚的速度，然後慢慢被空氣拖回原本的飄落
    const drift = (P, amount, base, o) => {
      const F = P.f, n = F.n, act = Math.round(clamp(amount, 0, 1) * n), pa = P.g.attributes.position.array, d = P.d;
      P.m.visible = act > 0 || (en > 0.02 && o.linger); P.uu.uAlpha.value = o.alpha;
      if (!P.m.visible) { F.ready = false; return; }
      if (!F.ready) { for (let i = 0; i < n; i++) { anywhere(F, i); F.v[i * 3] = F.v[i * 3 + 1] = F.v[i * 3 + 2] = 0; d[i * 4] = o.size * (0.6 + F.r[i] * 0.8); d[i * 4 + 1] = F.r[i] * 6.28; d[i * 4 + 2] = (F.r[i] * 7.3) % 1; d[i * 4 + 3] = 1; } F.ready = true; }
      const cnt = Math.max(act, 1), drag = o.drag, sp = calm ? 0.35 : 1;
      for (let i = 0; i < cnt; i++) {
        const j = i * 3, r = F.r[i]; let x = F.p[j], y = F.p[j + 1], z = F.p[j + 2];
        const rad = Math.hypot(x, z) + 1e-4, tx = -z / rad, tz = x / rad;
        // 目標速度：自己的飄落＋風（繞著瓶子打轉）
        const sw = Math.sin(t * (0.8 + r) + r * 20) * o.sway;
        const tvx = tx * base.spin + right.x * (base.wx + sw) + gx * 0.3 * right.x, tvy = -base.fall * (0.6 + r * 0.8) + Math.sin(t * 1.3 + r * 30) * o.bob, tvz = tz * base.spin + right.z * (base.wx + sw) + gx * 0.3 * right.z;
        if (kick && !calm) { const k = 0.7 + r * 0.9; F.v[j] += (kick[0] * right.x + tx * kick[2] + (Math.random() - 0.5) * kick[2]) * k; F.v[j + 1] += (Math.abs(kick[1]) + kick[2] * (0.6 + Math.random())) * k * 0.8; F.v[j + 2] += (kick[0] * right.z + tz * kick[2] + (Math.random() - 0.5) * kick[2]) * k; }
        F.v[j] += (tvx - F.v[j]) * drag * dt; F.v[j + 1] += (tvy - F.v[j + 1]) * drag * dt; F.v[j + 2] += (tvz - F.v[j + 2]) * drag * dt;
        x += F.v[j] * dt * sp; y += F.v[j + 1] * dt * sp; z += F.v[j + 2] * dt * sp;
        const lim = this.rAt(y) * 0.93, rr = Math.hypot(x, z);
        if (rr > lim) { const s = lim / rr; x *= s; z *= s; F.v[j] *= -0.2; F.v[j + 2] *= -0.2; }
        if (y > this.y1) { y = this.y1; F.v[j + 1] = -Math.abs(F.v[j + 1]) * 0.3; }
        if (y < this.floorAt(x, z) + 0.01) { if (o.respawn) { spawnTop(F, i, o.top0, o.top1); F.v[j] = F.v[j + 1] = F.v[j + 2] = 0; x = F.p[j]; y = F.p[j + 1]; z = F.p[j + 2]; } else { y = this.floorAt(x, z) + 0.012; F.v[j + 1] = Math.abs(F.v[j + 1]) * 0.25; } }
        F.p[j] = x; F.p[j + 1] = y; F.p[j + 2] = z; pa[j] = x; pa[j + 1] = y; pa[j + 2] = z;
        if (o.rot) d[i * 4 + 1] += dt * (1.5 + r * 3) * (0.4 + Math.hypot(F.v[j], F.v[j + 2]) * 4);
      }
      P.g.attributes.position.needsUpdate = true; if (o.rot) P.g.attributes.aData.needsUpdate = true; else if (!P.sent) { P.g.attributes.aData.needsUpdate = true; P.sent = true; }
      P.g.setDrawRange(0, cnt);
    };
    const wx = look.wind * 0.3;
    drift(this.snow, look.snow, { fall: 0.16 + look.snow * 0.1, wx, spin: look.wind * 0.12 }, { size: 0.03, alpha: clamp(look.snow * 2.2, 0, 0.95), drag: 1.6, sway: 0.06, bob: 0.01, respawn: true, top0: sh.clouds[0], top1: this.y1, linger: false });
    drift(this.leaves, look.leaves, { fall: 0.0, wx: 0.05, spin: 0.5 + look.wind * 0.9 }, { size: 0.05, alpha: clamp(look.leaves * 2, 0, 1), drag: 1.2, sway: 0.25, bob: 0.22, respawn: false, rot: true });
    drift(this.dustP, look.dust, { fall: 0.0, wx: 0.02, spin: 0.12 + look.wind * 0.3 }, { size: 0.02, alpha: clamp(look.dust, 0, 1) * 0.8, drag: 0.9, sway: 0.05, bob: 0.03, respawn: false });
    if (this.sand) {
      const P = this.sand, F = P.f, n = F.n, pa = P.g.attributes.position.array, d = P.d, top = 0.3, bot = sh.ground.y + 0.26;
      P.uu.uAlpha.value = 0.95;
      for (let i = 0; i < n; i++) {
        if (!F.ready) { F.p[i * 3 + 1] = lerp(bot, top, F.r[i]); d[i * 4] = 0.022 + F.r[i] * 0.03; d[i * 4 + 1] = 0; d[i * 4 + 2] = F.r[i]; d[i * 4 + 3] = 1; }
        F.p[i * 3 + 1] -= dt * (0.28 + F.r[i] * 0.2) * (calm ? 0.3 : 1); if (F.p[i * 3 + 1] < bot) F.p[i * 3 + 1] = top;
        const y = F.p[i * 3 + 1], spread = y > 0 ? 0.03 + y * 0.5 : 0.012 + Math.max(0, -y - 0.1) * 0.05, a = F.r[i] * 80;
        pa[i * 3] = Math.cos(a) * spread * F.r[i]; pa[i * 3 + 1] = y; pa[i * 3 + 2] = Math.sin(a) * spread * F.r[i];
        d[i * 4 + 3] = 0.5 + 0.5 * Math.sin(t * 3 + F.r[i] * 50);
      }
      F.ready = true; P.g.attributes.position.needsUpdate = true; P.g.attributes.aData.needsUpdate = true;
    }
  }
  dispose() {
    if (!live.has(this)) return;
    live.delete(this);
    try { this.clearAll(); if (this.surf) this.surf.dispose(); if (this.surf2) this.surf2.dispose(); if (this.rt) this.rt.dispose(); if (this.maskTex) this.maskTex.dispose(); } catch (e) { /* 略過 */ }
    this.rt = null;
  }
}
function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

const WB3D = {
  TIERS,
  /** 這台裝置能不能開 3D（建立得了 WebGL2） */
  get ok() { return !!engine(); },
  /** 從來沒成功過＝這台裝置沒有 3D（被系統暫時收走的不算） */
  get none() { return dead && !had; },
  get soft() { try { const gl = R && R.getContext(), e = gl && gl.getExtension('WEBGL_debug_renderer_info'); return /swiftshader|llvmpipe|software|softpipe|basic render/i.test(String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '')); } catch (er) { return false; } },
  create(o) { if (!engine()) return null; try { return new Bottle(o || {}); } catch (e) { console.warn('[weather-bottle] 3D 建立失敗', e); return null; } },
  /** 顯示卡被系統收走時通知（wb.js 會等它還回來再重建瓶子） */
  onLost(fn) { lostCbs.add(fn); return () => lostCbs.delete(fn); },
  count() { return live.size; },
  info() { return R ? { calls: R.info.render.calls, tris: R.info.render.triangles, geos: R.info.memory.geometries, tex: R.info.memory.textures, canvas: [glc.width, glc.height] } : null; }
};
export default WB3D;

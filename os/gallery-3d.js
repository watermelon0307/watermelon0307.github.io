/* 心象美術館 INNER GALLERY — 3D 展館（three.js）
 * 把 21 項角色模擬數值做成藝術品，後 3 項（愉悅度／喚醒度／穩定度）控制全局：色溫、動態速度、對稱與規律。
 *   midnight 午夜序曲：光學玻璃星芒結晶，由 gallery-midnight.js 的 buildMidnight() 蓋（24 片玻璃、解構、回放、聲音）。
 *   sculpture 黑色雕塑：黑曜石錯位切層，21 層；完整／解構（銘牌）／重組（沙盒，只改排列、不改數值）。
 *   galaxy 液態銀河、conservatory 玻璃花房：各自在 gallery-galaxy.js / gallery-conservatory.js，
 *     由 mount() 交給該館的模組（layout / frame / 指標事件 / set / 銘牌位置），共用這裡的渲染器、相機、時間軸與匯出。
 * 只改呈現，不改數值。
 *   capture(w, h, o)：o.canvas 為真時回傳 2D 畫布（一般的 HTMLCanvasElement，可 drawImage、toDataURL）；否則回傳 PNG data URL。
 *   window.IG3D.mount(el, hall, snap, opts, cb) / update(snap) / set(key, val) / pick / capture(w, h) / unmount()
 */
import * as T from '../vendor/three/three.min.js';
import { buildGalaxy } from './gallery-galaxy.js';
import { buildConservatory } from './gallery-conservatory.js';
import { buildMidnight } from './gallery-midnight.js';
const BUILD = { midnight: buildMidnight, galaxy: buildGalaxy, conservatory: buildConservatory };

const TAU = Math.PI * 2;
const reduceNow = () => { let a = false; try { a = (JSON.parse(localStorage.getItem('warmth.gallery.a11y') || '{}') || {}).reduce === true; } catch (e) { /* 略過 */ } return a || !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); };
let REDUCE = reduceNow();   // 系統的「減少動態效果」或美術館設定裡的開關；每次進館重讀
const C = (h) => new T.Color(h);
let R = null, ctx = null;
let studioLight = null;
function releaseLight() {
  if (!studioLight) return;
  const old = studioLight;
  studioLight=null;
  old.target.dispose();
}

// ---------- 畫質／效能模式（PART 15）：高畫質、標準、節能、靜態＋自動調節；和共用引擎的 W3D.quality 對齊 ----------
//   高畫質＝W3D 'high'、像素比 2、不限幀率；標準＝'mid'、1.5；節能＝'low'、像素比 1、24fps、關掉次要光學效果；
//   靜態＝畫一張藝術快照就停下來，不持續跑 3D；自動＝W3D 'auto'，並依實際幀率降像素比與粒子。
const PERF_KEY = 'warmth.gallery.perf';
const PM = {
  auto: { pr: 2, fps: 0, deg: 0, q: 'auto', zh: '自動' },
  high: { pr: 2, fps: 0, deg: 0, q: 'high', zh: '高畫質' },
  standard: { pr: 1.5, fps: 0, deg: 0, q: 'mid', zh: '標準' },
  eco: { pr: 1, fps: 24, deg: 1, q: 'low', zh: '節能' },
  static: { pr: 2, fps: 0, deg: 0, q: null, zh: '靜態' }
};
const perf = { mode: 'auto', fps: 0, lvl: 0 };
const frameHooks = [];   // 每畫完一格就呼叫（錄影、延時匯出用）
try { const m = localStorage.getItem(PERF_KEY); if (PM[m]) perf.mode = m; } catch (e) { /* 略過 */ }
function setPerfMode(m) {
  if (!PM[m]) return perf.mode;
  perf.mode = m; try { localStorage.setItem(PERF_KEY, m); } catch (e) { /* 略過 */ }
  try { if (PM[m].q && window.W3D && window.W3D.quality !== PM[m].q) window.W3D.quality = PM[m].q; } catch (e) { /* 略過 */ }
  return m;
}
const evt = (type, i) => { try { window.dispatchEvent(new CustomEvent('ig3d-evt', { detail: { type, hall: ctx ? ctx.hall : null, i: i == null ? -1 : i } })); } catch (e) { /* 略過 */ } };
// 釋放一棵場景樹：幾何、材質、材質上的貼圖
function disposeTree(root) {
  root.traverse(o => {
    if (o.isLight && o.shadow) o.shadow.dispose?.();
    if (o.geometry && o.geometry.dispose && !(o.geometry.userData && o.geometry.userData.w3dKeep)) o.geometry.dispose();
    const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    ms.forEach(m => {
      if (!m || (m.userData && m.userData.w3dKeep)) return;
      for (const k in m) { const v = m[k]; if (v && v.isTexture && v !== studioLight?.target.texture && !v.userData?.w3dEnv && !v.userData?.w3dKeep) { try { v.dispose(); } catch (e) { /* 略過 */ } } }
      if (m.dispose) m.dispose();
    });
  });
}

function renderer() {
  if (R) return R;
  try {
    R = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    R.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    R.setClearColor(0x000000, 0);
    R.outputColorSpace = T.SRGBColorSpace;
    R.toneMapping = T.ACESFilmicToneMapping;
    R.toneMappingExposure = 1.05;
    R.shadowMap.enabled = true;
    R.shadowMap.type = T.PCFShadowMap;
  } catch (e) { R = null; }
  return R;
}

// 用一個小場景烘出環境光（水晶與黑曜石的反光都靠它）
function envMap(r, top, bottom, warm) {
  // Only scene lighting is shared. No role settings, geometry or snapshots
  // enter this one-entry cache. Dispose the full target, not just its texture.
  const size=perf.mode==='eco' || (perf.mode==='auto' && window.W3D?.Q?.tier==='low') ? 128 : 256;
  const key=[top,bottom,warm,size].join('/');
  if (studioLight?.renderer===r && studioLight.key===key) return studioLight.target.texture;
  releaseLight();
  const pm = new T.PMREMGenerator(r), sc = new T.Scene();
  sc.add(new T.Mesh(new T.SphereGeometry(10, 32, 16), new T.ShaderMaterial({
    side: T.BackSide, uniforms: { a: { value: C(top) }, b: { value: C(bottom) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 a; uniform vec3 b; varying vec3 vP; void main(){ float h = normalize(vP).y*0.5+0.5; gl_FragColor = vec4(mix(b, a, pow(h, 1.4)), 1.0); }'
  })));
  const panel = (col, x, y, z, w, h) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: C(col), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); sc.add(m); };
  panel('#FFFFFF', 0, 7, -3, 5, 2.4); panel(warm, -7, 2, 3, 3, 4); panel('#9DB8E8', 6, 1, 4, 2, 5);
  try {
    const target = pm.fromScene(sc, 0.03, 0.1, 100, {size});
    studioLight={key,renderer:r,target};
    return target.texture;
  } finally {
    pm.dispose();
    disposeTree(sc);
  }
}
function rng(seed) { let s = seed >>> 0 || 7; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; }; }
function fib(n, i) { const y = 1 - (i + 0.5) / n * 2, r = Math.sqrt(1 - y * y), th = i * 2.399963; return new T.Vector3(Math.cos(th) * r, y, Math.sin(th) * r); }
const tier = (v) => v < 20 ? 0 : v < 40 ? 1 : v < 60 ? 2 : v < 80 ? 3 : 4;

// 六角水晶（車床幾何，平面著色才有切面）
function crystalGeo(len, rad) {
  const pts = [new T.Vector2(0, -0.04), new T.Vector2(rad * 0.85, 0.02), new T.Vector2(rad, len * 0.72), new T.Vector2(0, len)];
  return new T.LatheGeometry(pts, 6);
}
function dustGeo(count, rMin, rMax, seed) {
  const r = rng(seed), P = new Float32Array(count * 3), S = new Float32Array(count);
  for (let i = 0; i < count; i++) { const d = fib(count, i).multiplyScalar(rMin + (rMax - rMin) * Math.pow(r(), 0.6)); d.x += (r() - .5) * .6; d.y += (r() - .5) * .6; P.set([d.x, d.y, d.z], i * 3); S[i] = 0.4 + r(); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('aS', new T.BufferAttribute(S, 1)); return g;
}
const DUST = {
  vertexShader: 'attribute float aS; uniform float uT; uniform float uSize; uniform float uSpeed; varying float vA; void main(){ vec3 p = position; float a = uT*uSpeed*0.25 + aS*6.0; p.y += sin(a)*0.08; vec4 mv = modelViewMatrix*vec4(p,1.0); vA = 0.35 + 0.65*(0.5+0.5*sin(uT*uSpeed + aS*12.0)); gl_PointSize = uSize*aS/ -mv.z; gl_Position = projectionMatrix*mv; }',
  fragmentShader: 'uniform vec3 uC; varying float vA; void main(){ vec2 p = gl_PointCoord*2.0-1.0; float d = length(p); if(d>1.0) discard; gl_FragColor = vec4(uC, smoothstep(1.0,0.0,d)*vA*0.9); }'
};

const HALLS = {
  midnight: { bg: ['#080E1C', '#192D4E'], day: ['#192D4E', '#42699D'], glass: '#95B9E7', hi: '#E2EFFF', gold: '#E8D1A4', deep: '#42699D' },
  sculpture: { bg: ['#101012', '#292B31'], day: ['#484951', '#737781'], stone: '#101012', edge: '#D0C9BD', hi: '#E4E5E8' },
  galaxy: { env: ['#84A5DF', '#090F1D', '#F4E8DC'] },
  conservatory: { env: ['#F4DDBA', '#192522', '#D9C3A0'] }
};

function drawBudget() {
  const quality=window.W3D?.Q, auto=perf.mode==='auto';
  // Respect an explicit setting. Auto shares W3D's existing device assessment.
  // Software GL can saturate even a single 1x canvas before input is dispatched.
  const soft=auto && !!window.W3D?.gpu?.soft && quality?.tier==='low';
  const px=auto ? (soft ? .75 : quality?.pixelRatio || 2) : PM[perf.mode].pr;
  return {
    pr:Math.min(px, window.devicePixelRatio || 1),
    shadows:auto ? quality?.shadows!==false : perf.mode!=='eco',
    transmission:auto ? quality?.transmissionScale || 1 : perf.mode==='eco' ? .5 : 1,
    fps:soft ? 24 : PM[perf.mode].fps,
    level:soft ? 1 : PM[perf.mode].deg
  };
}
function mount(el, hall, snap, opts, cb) {
  retire(true);
  REDUCE = reduceNow();
  const r = renderer(); if (!r) return false;
  // 每次進館都從裝置的像素比開始（上一館可能因為效能自動降過）
  const budget=drawBudget();
  perf.lvl=budget.level;
  perf.fps=0;
  if (r.getPixelRatio() !== budget.pr) r.setPixelRatio(budget.pr);
  r.shadowMap.enabled=budget.shadows;
  r.transmissionResolutionScale=budget.transmission;
  opts = Object.assign({ day: false, material: 0 }, opts || {});
  cb = cb || {};
  const H = HALLS[hall] || HALLS.midnight;
  const w = el.clientWidth || 390, h = el.clientHeight || 460;
  r.setSize(w, h, false);
  el.appendChild(r.domElement);
  const scene = new T.Scene();
  const cam = new T.PerspectiveCamera(34, w / h, 0.1, 100);
  const world = new T.Group(); scene.add(world);
  const env = H.env ? envMap(r, H.env[0], H.env[1], H.env[2]) : hall === 'sculpture' ? envMap(r, '#737781', '#101012', '#E4D4B9') : envMap(r, '#95B9E7', '#080E1C', '#E8D1A4');
  scene.environment = env;
  const vals = () => (ctx && ctx.snap ? ctx.snap.values : snap.values);
  const ax = () => { const v = vals(); return { val: v[21] / 100, aro: v[22] / 100, stab: v[23] / 100 }; };
  const defs = (window.WarmthState && window.WarmthState.DEFS) || [];

  // 燈光：主光的色溫跟著愉悅度
  const key = new T.DirectionalLight(0xffffff, 2.2); key.position.set(3, 5, 4); scene.add(key);
  const rim = new T.DirectionalLight(C('#95B9E7'), 1.2); rim.position.set(-4, 1, -3); scene.add(rim);
  const amb = new T.AmbientLight(0xffffff, 0.25); scene.add(amb);
  let spot = null;
  const items = [];   // { idx, obj, mats, base, dir, sec }
  let dust = null, core = null, base = null, floor = null, mod = null;

  if (BUILD[hall]) {
    // 午夜序曲／液態銀河／玻璃花房：場景在 state 建好之後由模組蓋（見下方）
  } else {
    cam.position.set(0, 0.9, 10.2); cam.lookAt(0, 0.1, 0); world.position.y = -0.15;
    spot = new T.SpotLight(0xffffff, 60, 30, 0.5, 0.6, 1.4); spot.position.set(1.5, 7.5, 3); spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -0.0005; scene.add(spot); scene.add(spot.target);
    key.intensity = 0.5;
    const fc = document.createElement('canvas'); fc.width = fc.height = 256;
    const fx = fc.getContext('2d'), fg = fx.createRadialGradient(128, 128, 8, 128, 128, 128);
    fg.addColorStop(0, '#fff'); fg.addColorStop(0.45, 'rgba(255,255,255,.75)'); fg.addColorStop(1, 'rgba(255,255,255,0)'); fx.fillStyle = fg; fx.fillRect(0, 0, 256, 256);
    floor = new T.Mesh(new T.CircleGeometry(6, 64), new T.MeshStandardMaterial({ color: C('#1C1D22'), roughness: 0.92, metalness: 0, alphaMap: new T.CanvasTexture(fc), transparent: true, depthWrite: false })); floor.rotation.x = -Math.PI / 2; floor.position.y = -2.05; floor.receiveShadow = true; scene.add(floor);
    base = new T.Mesh(new T.CylinderGeometry(1.2, 1.3, 0.34, 64), new T.MeshPhysicalMaterial({ color: C('#1C1D22'), roughness: 0.35, metalness: 0.2, clearcoat: 0.6 })); base.position.y = -1.88; base.castShadow = true; base.receiveShadow = true; world.add(base);
    for (let i = 0; i < 21; i++) {
      const mat = new T.MeshPhysicalMaterial({ color: C(H.stone), roughness: 0.16, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.3, transparent: true, opacity: 1 });
      const mesh = new T.Mesh(new T.BoxGeometry(1, 0.13, 1, 1, 1, 1), mat); mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.idx = i;
      const edges = new T.LineSegments(new T.EdgesGeometry(mesh.geometry), new T.LineBasicMaterial({ color: C(defs[i] ? defs[i].c : H.edge), transparent: true, opacity: 0.35, depthWrite: false }));
      const g = new T.Group(); g.add(mesh); g.add(edges); world.add(g);
      items.push({ idx: i, obj: g, mesh, edges, mats: [mat], order: i, cur: new T.Vector3(), rot: 0 });
    }
    dust = new T.Points(dustGeo(160, 2.4, 6, 5), new T.ShaderMaterial({ uniforms: { uT: { value: 0 }, uSize: { value: 18 * r.getPixelRatio() }, uSpeed: { value: 0.6 }, uC: { value: C('#D0C9BD') } }, ...DUST, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    scene.add(dust);
  }

  // ---------- 依數值算出每件作品的目標形狀 ----------
  const state = { mode: 'whole', auto: true, xray: false, light: false, iso: -1, freeze: false, rx: hall === 'sculpture' ? 0.05 : 0.2, ry: 0.4, vy: 0, dist: cam.position.z, pulse: new Array(21).fill(0), shuffle: null, matIdx: opts.material || 0 };
  const STONES = [
    { name: '黑曜石', color: '#101012', rough: 0.16, metal: 0.15 },
    { name: '玄武岩', color: '#1A1B1F', rough: 0.85, metal: 0.0 },
    { name: '鏡面黑', color: '#0A0A0C', rough: 0.04, metal: 0.65 }
  ];
  // 液態銀河／玻璃花房：交給該館的模組蓋場景，共用上面的相機、燈光、state
  if (BUILD[hall]) {
    mod = BUILD[hall]({ T, r, scene, cam, world, items, lights: { key, rim, amb }, el, H, env, vals, ax, defs, state, cb, opts, REDUCE, TAU, C, rng, fib, dustGeo, DUST, seed: () => ((ctx && ctx.snap ? ctx.snap.generationSeed : snap.generationSeed) || 0), rayAt: (x, y) => rayAt(x, y), setMode: (m) => setMode(m) });
    dust = mod.dust || null; spot = mod.spot || null;
    state.dist = mod.dist || cam.position.z;
  }
  const DMIN = (mod && mod.dmin) || 5.5, DMAX = (mod && mod.dmax) || 14;
  function layout() {
    const v = vals(), A = ax();
    const warm = C('#E8D1A4'), cool = C('#7FA3DA'), tint = cool.clone().lerp(warm, A.val);
    key.color.copy(C('#FFFFFF').lerp(tint, 0.55));
    if (spot) spot.color.copy(C('#FFFFFF').lerp(A.val > 0.5 ? C('#F2DFC0') : C('#B9CBEA'), Math.abs(A.val - 0.5) * 1.6));
    if (mod) mod.layout(v, A);
    else {
      const S = STONES[state.matIdx % STONES.length];
      const order = state.shuffle || items.map((_, i) => i);
      const jit = rng(9 + ((ctx && ctx.snap ? ctx.snap.generationSeed : snap.generationSeed) || 0) % 9973);
      const nv = (k) => (v[k] || 0) / 100;
      const gap = 0.158 - 0.012 * nv(12);                           // 壓力：切層間距縮短
      const asymG = (1 - A.stab) * (1 - 0.55 * nv(4));              // 穩定度與平靜：越高排列越整齊
      items.forEach((it, i) => {
        // 黑色雕塑（PART 05 雕塑欄）：每一層依自己那項數值改變厚度、粗糙度與形態；層與層保留最小間距，不穿插
        const x = v[i] || 0, ni = x / 100, sgn = i % 2 ? -1 : 1;
        let wd = 0.55 + ni * 1.75, dp = 0.5 + ni * 1.0, ty = Math.min(1.14, 0.72 + ni * 0.42), ox = 0, oz = 0, rz = 0, ry = 0, rough = S.rough, dy = 0;
        const slot = order.indexOf(i), j1 = jit() - .5, j2 = jit() - .5, j3 = jit() - .5;
        switch (i) {
          case 0: ox = sgn * ni * 0.5; break;                              // 喜悅：切片展開
          case 1: rz = -ni * 0.24; dy = -ni * 0.03; break;                 // 悲傷：向下傾斜
          case 2: ox = sgn * ni * 0.55; ry = sgn * ni * 0.55; break;       // 憤怒：尖銳錯位
          case 3: oz = ni * 0.7; break;                                    // 驚訝：局部突出
          case 5: ox = ni * 0.6; break;                                    // 分享意願：切層外移
          case 7: ox = -sgn * ni * 0.16; dp *= 1 + ni * 0.12; break;       // 信任：結構嵌合
          case 8: rough = Math.min(0.9, S.rough + ni * 0.3); break;        // 熟悉度：表面紋理
          case 9: wd *= 1 + ni * 0.22; dp *= 1 + ni * 0.25; break;         // 安全感：外層包覆
          case 10: dy = ni * 0.26 * (slot / 20); break;                    // 自信：垂直延伸
          case 11: ry = sgn * ni * 0.75; break;                            // 焦慮：方向偏移
          case 13: ox = j1 * ni * 1.3; oz = j2 * ni * 0.7; break;          // 好奇：往不同方向延展
          case 14: wd *= 1 - ni * 0.18; ry = -ni * 0.55; break;            // 反思：內層折疊
          case 16: wd *= 1 + ni * 0.3; rz = sgn * ni * 0.13; break;        // 創作靈感：新的切面造型
          case 17: dy = -ni * 0.2 * (1 - slot / 20); break;                // 疲倦：重心下移
          case 19: rough = Math.min(0.95, S.rough + ni * 0.5); break;      // 睡意：反光減弱
          case 20: rough = Math.max(0.03, S.rough - ni * 0.1); break;      // 滿足感：平滑曲面
        }
        const pull = 1 - 0.7 * nv(15) * (i === 15 ? 0 : 1);               // 專注：整體向中心聚攏
        it.mesh.scale.set(wd, ty, dp); it.edges.scale.set(wd, ty, dp);
        it.mats[0].color.copy(C(S.color)); it.mats[0].roughness = rough; it.mats[0].metalness = S.metal;
        it.edges.material.opacity = 0.12 + ni * 0.6;
        it.home = new T.Vector3(((j1 + (jit() - .5) * 0.2) * asymG * 0.9 + ox) * pull, -1.58 + slot * gap + dy, ((j2) * asymG * 0.7 + oz) * pull);
        it.homeRot = j3 * asymG * 1.1 + slot * 0.03 + ry; it.homeRz = rz; it.amp = i === 18 ? 1 + ni * 1.6 : 1;
      });
    }
    if (dust) dust.material.uniforms.uSpeed.value = 0.3 + A.aro * 2.4;
  }
  layout();

  // ---------- 互動 ----------
  const ray = new T.Raycaster(), ndc = new T.Vector2();
  function rayAt(cx, cy) {
    const rect = r.domElement.getBoundingClientRect();
    ndc.set(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ndc, cam);
    return ray;
  }
  function hit(cx, cy) {
    rayAt(cx, cy);
    const list = []; items.forEach(it => { list.push(it.mesh); if (it.sec) it.sec.forEach(s => s.visible && list.push(s)); });
    const h0 = ray.intersectObjects(list, false)[0];
    return h0 ? h0.object.userData.idx : -1;
  }
  const dom = r.domElement;
  dom.style.touchAction = 'none';
  // A static snapshot may have hidden this same canvas on its previous mount.
  dom.style.visibility = '';
  // The renderer owns one canvas across mounts. Only the current hall may
  // keep handlers on it; removed nodes can be reinserted during a switch.
  const handlers = [];
  function listen(type, fn, options) {
    handlers.push([type, fn]);
    dom.addEventListener(type, fn, options);
  }
  function cancelDrag(e) {
    clearTimeout(longT);
    const d=drag;
    drag=null;
    if (d?.layer != null && items[d.layer]) items[d.layer].hold=null;
    if (d) mod?.up?.(d,e,true);
  }
  function cancelGesture(e) {
    if (e && !ptrs.has(e.pointerId)) return;
    const ids=[...ptrs.keys()];
    ptrs.clear();
    pinch0=0;
    pinchAcc=1;
    pinchDone=false;
    cancelDrag(e);
    for (const id of ids) {
      try { if (dom.hasPointerCapture?.(id)) dom.releasePointerCapture(id); } catch {}
    }
  }
  const ptrs = new Map(); let drag = null, pinch0 = 0, longT = null, pinchAcc = 1, pinchDist0 = 0, pinchDone = false;
  listen('pointerdown', (e) => {
    if (!canInteract() || ptrs.size >= 2 || ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { dom.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ }
    if (ptrs.size === 2) {
      const [a,b]=ptrs.values();
      pinch0=Math.hypot(a.x - b.x, a.y - b.y);
      pinchAcc=1;
      pinchDist0=state.dist;
      pinchDone=false;
      cancelDrag(e);
      return;
    }
    drag = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, moved: false };
    if (mod && mod.down) mod.down(drag, e);
    // 黑色雕塑「重組」沙盒：按住一層可以拖到別處，放開後依高度換順序，其餘平滑復原（磁力回歸）；只改排列，不改數值
    const i=hit(e.clientX,e.clientY);
    if (hall==='sculpture' && state.mode==='shuffle' && i>=0) {
      drag.layer=i;
      items[i].hold={x:0,y:0};
      clearTimeout(longT);
      evt('tap',i);
      return;
    }
    if (i >= 0 || (mod && mod.long)) longT = setTimeout(() => {
      if (!canInteract() || !drag || drag.moved) return;
      drag.long = true;
      if (mod && mod.long) mod.long(i, drag); else { state.iso = state.iso === i ? -1 : i; cb.iso && cb.iso(state.iso); }
      evt('long', i);
    }, 520);
  });
  listen('pointermove', (e) => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 2 && pinch0) {
      const [a, b] = ptrs.values();
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d < 1) return;
      const k = d / pinch0;
      pinch0 = d;
      if (mod && mod.pinch && mod.pinch(k)) return;
      // 雙指：一般是縮放；累積拉開／捏合超過門檻才算解構／聚合（縮放不再和解構同時發生）
      pinchAcc *= k;
      if (hall === 'midnight' && !pinchDone) {
        if (state.mode === 'whole' && pinchAcc > 1.45) { state.dist = pinchDist0; pinchDone = true; setMode('explode'); return; }
        if (state.mode === 'explode' && pinchAcc < 0.68) { state.dist = pinchDist0; pinchDone = true; setMode('whole'); return; }
      }
      if (pinchDone) return;
      state.dist = Math.max(DMIN, Math.min(DMAX, state.dist / Math.pow(k, 0.8))); return;
    }
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
    if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 6) { drag.moved = true; clearTimeout(longT); }
    if (drag.layer != null) { const hd = items[drag.layer].hold; if (hd) { hd.x += dx * 0.011; hd.y -= dy * 0.011; } drag.moved = true; return; }
    if (mod && mod.drag && mod.drag(drag, dx, dy, e)) return;
    if (state.light) { evt('light'); const p = (spot || key).position; p.x = Math.max(-7, Math.min(7, p.x + dx * 0.03)); p.z = Math.max(-6, Math.min(7, p.z + dy * 0.03)); return; }
    state.ry += dx * 0.009; state.rx = Math.max(-0.9, Math.min(1.0, state.rx + dy * 0.005)); state.vy = dx * 0.0015;
  });
  const up = (e) => {
    if (!ptrs.has(e.pointerId)) return; ptrs.delete(e.pointerId); clearTimeout(longT);
    if (ptrs.size) return; pinch0 = 0;
    const d = drag; drag = null; if (mod && mod.up && d) mod.up(d, e, false);
    if (d && d.layer != null) {
      const it = items[d.layer], hd = it.hold; it.hold = null;
      if (hd && (Math.abs(hd.y) > 0.04 || Math.abs(hd.x) > 0.04)) {
        const gp = 0.158 - 0.012 * ((vals()[12] || 0) / 100), ord = (state.shuffle || items.map((_, k) => k)).slice(), at = ord.indexOf(d.layer);
        const ns = Math.max(0, Math.min(ord.length - 1, Math.round((it.home.y + hd.y + 1.58) / gp)));
        ord.splice(at, 1); ord.splice(ns, 0, d.layer); state.shuffle = ord; layout(); evt('mode');
      }
      return;
    }
    if (!d || d.long) return;
    if (!d.moved) {
      if (mod && mod.tap) { const ti = hit(e.clientX, e.clientY); mod.tap(e, ti); evt('tap', ti); return; }
      const i = hit(e.clientX, e.clientY); if (i >= 0) { state.pulse[i] = 1; evt('tap', i); cb.pick && cb.pick(i); } else if (state.iso >= 0) { state.iso = -1; cb.iso && cb.iso(-1); }
    }
  };
  listen('pointerup', up);
  listen('pointercancel', cancelGesture);
  listen('lostpointercapture', cancelGesture);
  listen('wheel',e=>{
    if (!canInteract()) return;
    e.preventDefault();
    state.dist=Math.max(DMIN,Math.min(DMAX,state.dist*(1+e.deltaY*.001)));
  },{passive:false});
  let width=w,height=h;
  const ro = new ResizeObserver(() => {
    if (!alive) return;
    const x=el.clientWidth,y=el.clientHeight;
    if (!x || !y || (x===width && y===height)) return;
    width=x;
    height=y;
    r.setSize(x,y,false);
    cam.aspect=x/y;
    cam.updateProjectionMatrix();
    mod?.resize?.(x,y);
  });
  ro.observe(el);

  function setMode(m) {
    const prev = state.mode; state.mode = m;
    // 解構時依作品的外接範圍把相機拉遠，作品留在舞台內、不被頂列切掉；回到完整模式再拉回來
    if ((hall === 'midnight' || hall === 'sculpture') && m !== prev) {
      if (m === 'explode' && state.distBase == null) { state.distBase = state.dist; state.dist = Math.min(DMAX, state.dist * (hall === 'sculpture' ? 1.4 : 1.3)); }
      else if (m !== 'explode' && state.distBase != null) { state.dist = state.distBase; state.distBase = null; }
    }
    if (hall === 'sculpture' && m === 'shuffle') { const o = items.map((_, i) => i); const rr = rng(Date.now() & 0xffff); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(rr() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } state.shuffle = o; layout(); }
    if (hall === 'sculpture' && m === 'whole') { state.shuffle = null; layout(); }
    evt('mode'); cb.mode && cb.mode(m);
  }

  // ---------- 動畫 ----------
  let raf=null, launch=null, alive=true, elapsed=0, lastTick=null;
  const tmp = new T.Vector3(), proj = new T.Vector3();
  // Measure visible frame intervals. Paused time is excluded by sync().
  const pw={n:0,t:0,warm:0,slow:0,fn:0,ft:0};
  function reduceEffects(level) {
    if (!mod?.degrade || level<=perf.lvl) return;
    mod.degrade(level);
    perf.lvl=level;
  }
  function downsize(np) {
    const pr=r.getPixelRatio();
    if (np>=pr) return;
    r.setPixelRatio(np);
    const seen=new Set();
    scene.traverse(o => {
      const u=o.material?.uniforms?.uSize;
      if (u && !seen.has(u)) {
        seen.add(u);
        u.value*=np/pr;
      }
    });
    mod?.resize?.(width,height);
  }
  function watchPerf(raw) {
    if (!raw) return;
    pw.fn++;
    pw.ft+=raw;
    if (pw.ft>=1) {
      perf.fps=Math.round(pw.fn/pw.ft);
      pw.fn=pw.ft=0;
    }
    if (perf.mode!=='auto') return;
    pw.slow=raw>.18 ? pw.slow+1 : 0;
    if (pw.slow>=3) {
      // A single shader compile or resume is not sustained overload.
      downsize(.625);
      reduceEffects(2);
      pw.slow=pw.t=pw.n=0;
      return;
    }
    pw.warm+=raw;
    if (pw.warm<2.5) return;
    pw.n++;
    pw.t+=raw;
    if (pw.t<2 || pw.n<4) return;
    const f=pw.n/pw.t, target=budget.fps||60;
    pw.n=pw.t=0;
    if (f>=target*.75) return;
    const pr=r.getPixelRatio();
    if (pr>1.01) return downsize(pr>1.6 ? 1.5 : pr>1.3 ? 1.25 : 1);
    if (f<target*.54 && perf.lvl<2) reduceEffects(perf.lvl+1);
    else if (f<14) downsize(.75);
  }
  let lastDraw=0, paused=true, frozenImg=null, freezeTimer=0, manual=false;
  let compiled=false, compiling=false, active=false, firstPaint=true;
  const capMs=budget.fps ? 1000/budget.fps-2 : 0;
  function schedule() {
    if (alive && !paused && raf===null) raf=requestAnimationFrame(frame);
  }
  function frame(now) {
    raf=null;
    if (!alive || paused) return;
    if (capMs && now-lastDraw<capMs) { schedule(); return; }
    lastDraw=now;
    const raw = lastTick===null ? 0 : Math.max(0,(now-lastTick)/1000);
    lastTick=now;
    elapsed+=raw;
    const dt = Math.min(0.05, raw), t = elapsed, A = ax();
    watchPerf(raw);
    const speed = state.freeze ? 0 : (0.25 + A.aro * 1.4) * (REDUCE ? 0.2 : 1);
    { const sk = mod && mod.spin ? mod.spin() : 1; if (!drag && state.auto) { state.ry += (0.0016 * 60 * dt + state.vy) * speed * sk; state.vy *= Math.pow(0.95, dt * 60); } }
    world.rotation.set(state.rx, state.ry, 0);
    cam.position.z += (state.dist - cam.position.z) * 0.1;
    if (mod) mod.frame(t, dt, A, speed, !!drag);
    else {
      const ex = state.mode === 'explode';
      items.forEach((it, i) => {
        const breath = Math.sin(t * speed * 0.9 + i * 0.4) * 0.012 * (0.4 + A.aro) * (it.amp || 1);
        tmp.copy(it.home);
        if (ex) { tmp.y = -1.62 + (state.shuffle ? state.shuffle.indexOf(i) : i) * 0.205; tmp.x *= 1.6; }
        tmp.y += breath * (i + 1);
        if (it.hold) { tmp.x += it.hold.x; tmp.y += it.hold.y; }
        it.obj.position.lerp(tmp, it.hold ? 0.5 : 0.08);
        it.obj.rotation.y += ((it.homeRot + (ex ? i * 0.05 : 0)) - it.obj.rotation.y) * 0.08;
        it.obj.rotation.z += ((it.homeRz || 0) - it.obj.rotation.z) * 0.08;
        state.pulse[i] *= 0.93;
        const fade = state.iso >= 0 && state.iso !== i;
        it.mats[0].opacity += ((fade ? 0.12 : state.xray ? 0.35 : 1) - it.mats[0].opacity) * 0.12;
        it.mats[0].emissive = it.mats[0].emissive || C('#000000');
        it.mats[0].emissive.copy(C(defs[i] ? defs[i].c : '#ffffff')).multiplyScalar(state.pulse[i] * 0.5);
      });
      if (spot) spot.target.position.set(0, -0.4, 0);
    }
    if (dust) { dust.material.uniforms.uT.value = t; dust.rotation.y = t * 0.02 * (0.3 + A.aro); }
    if (mod && mod.pre) mod.pre();
    r.render(scene, cam);
    if (firstPaint) { dom.style.opacity='1'; firstPaint=false; }
    if (perf.mode==='static' && !freezeTimer) {
      freezeTimer=setTimeout(()=>{
        freezeTimer=0;
        if (alive && !paused) freezeToImage();
      },REDUCE?400:1400);
    }
    if (frameHooks.length) frameHooks.slice().forEach(f => { try { f(r.domElement); } catch (e) { /* 略過 */ } });
    // 銘牌位置（解構模式顯示）
    if (cb.labels) {
      const out = [];
      world.updateMatrixWorld();
      items.forEach((it, i) => {
        if (mod) mod.label(it, i, proj);
        else { proj.set(0, 0, 0).applyMatrix4(it.obj.matrixWorld); proj.x += (it.mesh.scale.x * 0.5); }
        proj.project(cam);
        out.push({ i, x: (proj.x * 0.5 + 0.5), y: (-proj.y * 0.5 + 0.5), z: proj.z });
      });
      cb.labels(out);
    }
    schedule();
  }
  // 先在背景把 shader 編好再開始畫，畫面淡入（不讓第一格卡住主執行緒）
  dom.style.opacity = '0'; dom.style.transition = REDUCE ? 'none' : 'opacity .7s cubic-bezier(.22,1,.36,1)';
  // Conditions are independent. Uncovering a parked frame, opening the
  // tab over another app or finishing compilation cannot start a second
  // loop or override an explicit pause. Keep time on the visible scene.
  const sheet=document.getElementById('igsheet');
  function canInteract() {
    return alive && active && !manual && !frozenImg &&
      (!sheet || sheet.hidden || !sheet.hasAttribute('data-ig-opaque'));
  }
  function sync() {
    const shown=canInteract();
    if (!shown) {
      if (ptrs.size) cancelGesture();
      if (launch!==null) cancelAnimationFrame(launch);
      launch=null;
    } else if (!compiled && !compiling && launch===null) {
      // A newer selection in this frame cancels this scene before submitting
      // any shader work. A hidden tab or opaque sheet cannot start a compile.
      launch=requestAnimationFrame(prepare);
    }
    const run=shown && compiled;
    if (run===!paused) return;
    paused=!run;
    lastTick=null;
    pw.slow=pw.fn=pw.ft=pw.t=pw.n=0;
    if (run) { schedule(); return; }
    if (raf!==null) cancelAnimationFrame(raf);
    raf=null;
    clearTimeout(freezeTimer);
    freezeTimer=0;
    perf.fps=0;
  }
  const pause=()=>{manual=true;sync();};
  const resume=()=>{manual=false;sync();};
  const observer=new MutationObserver(sync);
  if (sheet) observer.observe(sheet,{attributes:true,attributeFilter:['hidden','data-ig-opaque']});
  function watch(change) {
    if (window.WOS?.onVisibility) return WOS.onVisibility(change);
    // Older cached shells may precede the shared visibility subscription.
    const events=['visibilitychange','wos:shown','wos:hidden','wos:covered','wos:uncovered'];
    const update=()=>change(!document.hidden && !document.documentElement.matches('.wos-covered,.wos-parked'));
    events.forEach(name=>document.addEventListener(name,update));
    update();
    return ()=>events.forEach(name=>document.removeEventListener(name,update));
  }
  const unwatch=watch(value=>{active=value;sync();});
  // 靜態模式：畫好一張藝術快照就停下來，用圖片顯示；不持續執行 3D
  const freezeToImage = () => {
    if (!alive || frozenImg) return;
    try {
      r.render(scene, cam);
      const c = document.createElement('canvas'); c.width = r.domElement.width; c.height = r.domElement.height; c.getContext('2d').drawImage(r.domElement, 0, 0);
      c.className = 'ig-staticimg'; c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
      el.appendChild(c); frozenImg=c; dom.style.visibility='hidden'; sync();
    } catch (e) { /* 略過 */ }
  };
  const thaw=()=>{
    if (!frozenImg) return;
    frozenImg.remove();
    frozenImg=null;
    dom.style.visibility='';
    sync();
  };
  const go=()=>{
    launch=null;
    if (!alive || compiled) return;
    compiling=false;
    compiled=true;
    if (budget.level) mod?.degrade?.(budget.level);
    sync();
  };
  function prepare() {
    launch=null;
    if (!alive || compiling || compiled) return;
    compiling=true;
    try {
      if (r.compileAsync && r.extensions?.has('KHR_parallel_shader_compile')) {
        r.compileAsync(scene,cam).then(go,go);
        return;
      }
    } catch { /* first draw compiles as needed */ }
    go();
  }

  ctx = {
    hall, snap, state, r, scene, cam, world, items, lights: { key, rim, amb, spot }, dust, env, el, mod,
    update(s) { ctx.snap = s; layout(); },
    set(k, v) {
      if (mod && mod.set) { const o = mod.set(k, v); if (o !== undefined) return o; }
      if (k === 'freezeComp') { if (hall !== 'sculpture') return; try { localStorage.setItem('warmth.gallery.sculpt.frozen', JSON.stringify(state.shuffle || items.map((_, i) => i))); } catch (e) { /* 略過 */ } return '已凍結目前的構圖：只存排列，之後可以按「還原構圖」'; }
      if (k === 'restoreComp') { if (hall !== 'sculpture') return; let o = null; try { o = JSON.parse(localStorage.getItem('warmth.gallery.sculpt.frozen') || 'null'); } catch (e) { o = null; } if (!Array.isArray(o) || o.length !== items.length) return '還沒有凍結過的構圖'; state.shuffle = o; layout(); return '已還原凍結的構圖'; }
      if (k === 'mode') return setMode(v);
      if (k === 'material') { state.matIdx = v; layout(); return STONES[v % STONES.length].name; }
      state[k] = v;
      if (k === 'day') { amb.intensity = v ? 0.7 : 0.25; key.intensity = hall === 'sculpture' ? (v ? 1.2 : 0.5) : (v ? 3 : 2.2); r.toneMappingExposure = v ? 1.25 : 1.05; }
    },
    stoneName() { return STONES[state.matIdx % STONES.length].name; },
    // 匯出／收藏縮圖：一律用像素比 1 畫成剛好 W2×H2（手機的像素比是 2～3，不能沿用，否則只拿到左上角一塊）
    // o.canvas：回傳一張 2D 畫布（同步、可直接 drawImage）；否則回傳 PNG data URL
    capture(W2,H2,o={}) {
      if (!alive) return null;
      o=o||{};
      const ow=el.clientWidth||width, oh=el.clientHeight||height, pr=r.getPixelRatio();
      const fov=cam.fov, aspect=cam.aspect, view=cam.view && {...cam.view};
      const exposure=r.toneMappingExposure, hidden=[], sized=new Map();
      let restore;
      try {
        r.setPixelRatio(1);
        r.setSize(W2,H2,false);
        cam.aspect=W2/H2;
        cam.updateProjectionMatrix();
        restore=mod?.captureFrame?.(W2,H2,o);
        if (o.fov) { cam.fov=o.fov; cam.updateProjectionMatrix(); }
        if (o.exposure) r.toneMappingExposure=o.exposure;
        if (o.oy) cam.setViewOffset(W2,H2,0,-o.oy*H2,W2,H2);
        if (o.transparent && (hall==='midnight'||hall==='sculpture')) {
          for (const ch of scene.children) if (ch!==world && !ch.isLight && ch.visible) {
            ch.visible=false;
            hidden.push(ch);
          }
        }
        const pk=H2/Math.max(1,oh*pr);
        scene.traverse(q=>{
          const u=q.material?.uniforms?.uSize;
          if (u && !sized.has(u)) {
            sized.set(u,u.value);
            u.value*=pk;
          }
        });
        mod?.pre?.(true);
        r.render(scene,cam);
        if (!o.canvas) return dom.toDataURL('image/png');
        const out=document.createElement('canvas');
        out.width=W2;
        out.height=H2;
        out.getContext('2d').drawImage(dom,0,0,W2,H2);
        return out;
      } finally {
        // Export can throw (e.g. a failed readback or an exhausted canvas
        // budget). Never leave the on-screen camera or pixels at export size.
        for (const [u,v] of sized) u.value=v;
        for (const ch of hidden) ch.visible=true;
        try { restore?.(); } finally {
          cam.fov=fov;
          cam.view=view;
          cam.aspect=aspect;
          cam.updateProjectionMatrix();
          r.toneMappingExposure=exposure;
          r.setPixelRatio(pr);
          r.setSize(ow,oh,false);
          mod?.resize?.(ow,oh);
          mod?.pre?.(true);
          r.render(scene,cam);
        }
      }
    },
    info() { return mod && mod.info ? mod.info() : {}; },
    pause, resume, thaw, freeze: freezeToImage, get paused() { return paused; }, get frozen() { return !!frozenImg; },
    stop() {
      if (!alive) return;
      alive=false;
      for (const [type,fn] of handlers) dom.removeEventListener(type,fn);
      handlers.length=0;
      cancelGesture();
      sync();
      if (launch!==null) cancelAnimationFrame(launch);
      clearTimeout(freezeTimer);
      observer.disconnect();
      unwatch();
      ro.disconnect();
      clearTimeout(longT);
      if (frozenImg) frozenImg.remove();
      if (mod && mod.stop) mod.stop();
      disposeTree(scene);
      r.renderLists?.dispose?.();
      if (dom.parentNode) dom.parentNode.removeChild(dom);
    }
  };
  return true;
}
function retire(changing) {
  if (ctx) { ctx.stop(); ctx = null; }
  if (!changing) {
    releaseLight();
    if (R) window.W3D?.env?.release?.(R);
  }
}
function unmount() { retire(false); }

window.IG3D = {
  mount, unmount,
  update: (s) => ctx && ctx.update(s),
  set: (k, v) => ctx && ctx.set(k, v),
  stoneName: () => ctx && ctx.stoneName(),
  capture: (w, h, o) => ctx ? ctx.capture(w, h, o) : null,
  info: () => ctx ? ctx.info() : {},
  get mode() { return ctx ? ctx.state.mode : 'whole'; },
  // 效能：目前模式、即時幀率、降級層級；setPerf 改模式（之後要重新進館才會套用像素比與模型）
  perf: () => ({ mode: perf.mode, zh: PM[perf.mode].zh, fps: perf.fps, lvl: perf.lvl, pr: R ? R.getPixelRatio() : 0, modes: Object.keys(PM).map(k => [k, PM[k].zh]), paused: ctx ? ctx.paused : false, frozen: ctx ? ctx.frozen : false }),
  setPerf: setPerfMode,
  onFrame: (fn) => { frameHooks.push(fn); return () => { const i = frameHooks.indexOf(fn); if (i >= 0) frameHooks.splice(i, 1); }; },
  memory: () => R ? { geometries: R.info.memory.geometries, textures: R.info.memory.textures, calls: R.info.render.calls, triangles: R.info.render.triangles, programs: R.info.programs ? R.info.programs.length : 0 } : null,
  pause: () => ctx && ctx.pause(), resume: () => ctx && ctx.resume(), thaw: () => ctx && ctx.thaw(),
  // 給美化工坊、平行展館等外掛用：目前展出中的場景（沒有展出時是 null）與 three.js 本身
  ctx: () => ctx,
  T
};
window.dispatchEvent(new Event('ig3d-ready'));

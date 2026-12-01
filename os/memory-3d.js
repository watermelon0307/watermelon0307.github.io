/* 餘溫・記憶館 — 3D 記憶核心與記憶星圖（WARMTH 3D ENGINE 版）
 *
 * core ：一顆真的光學玻璃球，裡面是一枚切面的「記憶的核」，外面套著三道會轉的銀色渾天儀環（Blender 建模）；
 *        每段記憶是一顆繞著核心的展品，材質就是它在記憶展廳裡的材質：
 *        光學水晶（雙尖晶柱）、植物琥珀（包著葉子的水滴）、虹彩玻璃（三稜鏡）、霧面玻璃（海玻璃）、透明膠卷（一格底片）、黑曜石（薄片）。
 * stars：記憶星系。展品飛出去之後收成一顆一顆星，每個分類是一顆主星（十字星標＋引線與名字），這一類的記憶繞著它排成幾圈軌道；
 *        背景是由細小光點組成的旋渦星系、暗色的行星與偶爾劃過的流星；底部是時間星盤，往右拖可以回到過去（還沒發生的記憶會暗下去）。
 *        以下是舊的說明，連線的規則沒有變：同分類的連成星座（彎曲的細線：實線＝內容相關、點線＝同一分類且時間相鄰），
 *        背後是跟著分類顏色走的星雲與兩道軌道環；最重要的記憶多兩圈同心環與刻度。從核心進星圖是同一個場景，不重新載入。
 * shelf：記憶展廳頂端的材質展台——六種材質各一顆，排成一排慢慢轉；被選到的那顆浮起來。只負責畫，點選由 memory.js 的按鈕處理。
 *        背後的光暈沿用原本的視覺編碼：顏色＝分類、大小＝重要程度、透明度＝確認程度、金色描邊＝收藏、虛線外圈＝推測、玻璃圈＝封存。
 *
 * 對外介面和舊版一樣（memory.js 不用管後面是哪一套）：
 *   MM3D.mount(el, 'shelf', { nodes: [], edges: [], sel: 目前選的材質|null }) → 'async'｜false（輕量版沒有展台）
 *   MM3D.mount(el, 'core'|'stars', { nodes:[{ id, mat, size, color, alpha, gold, dashed, glass, cat }], edges:[[a, b, 權重]] },
 *              { pick(id), long(id), flick(±1), pinch(), first() }) → true（舊版已同步掛好）｜'async'（引擎版：自己會在第一幀算好之後拿掉佔位的光球）
 *   MM3D.unmount()   MM3D.fly()（新記憶飛進核心）   MM3D.backend → 'w3d'|'lite'|''
 *
 * 場景是常駐的：memory.js 每次重畫都會換一個新的 #mstage，這裡只把同一塊畫布搬過去、資料沒變就什麼都不重建；
 * 離開 3D 的分區後暫停，45 秒沒回來才真的釋放。
 * 退路：引擎載不起來、沒有 WebGL2、模型載入失敗、或降了解析度還是跑不動 → 改用 memory-3d-lite.js（舊版的點與線）。
 * 模型：assets/models/memory/core.glb、specimens.glb（原始檔在 tools/blender/memory/models.py）。
 */
const TAU = Math.PI * 2;
const MODELS = new URL('../assets/models/memory/', import.meta.url).href;
const MAT_KEYS = ['crystal', 'amber', 'iris', 'fog', 'film', 'obsidian'];
const BG = '#0a101d';
const IDLE_MS = 45000;

let W3D = null, T = null;
let rt = null;                 // 常駐的執行環境（引擎版）
let backend = '';              // ''（還沒決定）｜'w3d'｜'lite'
let seq = 0, last = null, idleT = 0, building = null;

/* ───────────────────────── 小工具 ───────────────────────── */
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; }; }
function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ease = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const sig = (g) => g.nodes.map((n) => [n.id, n.mat, n.size, n.color, n.gold ? 1 : 0, n.dashed ? 1 : 0, n.glass ? 1 : 0, n.alpha].join(',')).join(';') + '|' + g.edges.map((e) => e[0] + '-' + e[1]).join(',');

/* ───────────────────────── 版面 ───────────────────────── */
// 核心模式：記憶排在核心外面的三層殼上（越重要越靠近核心）；渾天儀的環掃過的範圍在半徑 1.5 以內，展品都在外面
function coreLayout(nodes) {
  const n = nodes.length;
  return nodes.map((nd, i) => {
    const r = rng(hash(nd.id)), imp = clamp(Math.round((nd.size - 0.5) / 0.17), 1, 5);
    const shell = 1.62 + (5 - imp) * 0.15 + r() * 0.14;
    const y = 1 - (i + 0.5) / Math.max(1, n) * 2, rad = Math.sqrt(1 - y * y), th = i * 2.39996 + r() * 0.4;
    return [Math.cos(th) * rad * shell, y * shell * 0.8, Math.sin(th) * rad * shell];
  });
}
// 星圖模式：一座星系。每個分類是一顆主星（「核心記憶」在正中央），這一類的記憶繞著主星排成幾圈軌道（越重要越靠內圈）。
// 星系躺在 XZ 平面上，鏡頭斜斜地往下看，所以軌道看起來是橢圓。座標是替直式手機排的：左右窄、前後深。
const CAT_POS = { core: [0, 0], interest: [1.0, -1.5], create: [-1.05, -3.0], daily: [-0.55, 2.3], talk: [-1.25, 0.85], pref: [1.15, 1.45] };
function galaxyLayout(nodes) {
  const by = {}, sys = {}, P = new Array(nodes.length);
  nodes.forEach((nd, i) => { (by[nd.cat] = by[nd.cat] || []).push(i); });
  let extra = 0;
  Object.keys(by).forEach((cat) => {
    let c = CAT_POS[cat];
    if (!c) { const a = 0.9 + extra * 2.1; c = [Math.cos(a) * 1.15, Math.sin(a) * 2.6]; extra++; }      // 沒見過的分類：排在外圍
    const center = cat === 'core', r0 = center ? 0.42 : 0.3, step = center ? 0.2 : 0.17, rings = [];
    const ix = by[cat].slice().sort((a, b) => (nodes[b].size - nodes[a].size) || ((nodes[a].at || 0) - (nodes[b].at || 0)));
    const r = rng(hash('sys' + cat)); let k = 0, used = 0, phase = r() * TAU;
    while (used < ix.length) {
      const rad = r0 + step * k, cap = Math.max(3, Math.floor(TAU * rad / 0.26)), take = Math.min(cap, ix.length - used);
      rings.push({ r: rad, n: take });
      for (let q = 0; q < take; q++) { const a = phase + q / take * TAU; P[ix[used + q]] = [c[0] + Math.cos(a) * rad, (r() - 0.5) * 0.05, c[1] + Math.sin(a) * rad]; }
      used += take; k++; phase += 0.7 + r();
    }
    sys[cat] = { cat, c: new T.Vector3(c[0], 0, c[1]), rings, n: ix.length, color: nodes[ix[0]].color };
  });
  return { P, sys };
}
// 星系本身：幾千到一萬多顆細小的光點，排成兩道對數螺線的旋臂、中間一團核球、盤面上零星的散星
function galaxyPoints(count) {
  const r = rng(4242), P = new Float32Array(count * 3), C = new Float32Array(count * 3), S = new Float32Array(count * 2);
  const gauss = () => { let v = 0; for (let k = 0; k < 4; k++) v += r(); return (v - 2) * 0.86; };
  for (let i = 0; i < count; i++) {
    const pick = r(); let x, y, z, w = 0.55 + r() * 0.45;
    if (pick < 0.7) {
      // 兩道對數螺線的旋臂：主臂又密又亮，另一道淡一些；每一道都有一條細而亮的脊線和一圈鬆散的外緣
      const main = pick < 0.5, tight = r() < 0.6, rad = 0.45 + Math.pow(r(), 0.85) * 3.5, th = 0.75 + Math.log(rad / 0.45) * 2.05 + (main ? 0 : Math.PI), sp = (tight ? 0.035 : 0.12) + rad * (tight ? 0.03 : 0.085);
      x = Math.cos(th) * rad + gauss() * sp; z = Math.sin(th) * rad + gauss() * sp; y = gauss() * (0.03 + 0.02 * rad); w *= main ? (tight ? 1 : 0.75) : (tight ? 0.7 : 0.5);
    } else if (pick < 0.84) { const rad = Math.abs(gauss()) * 0.8, th = r() * TAU; x = Math.cos(th) * rad; z = Math.sin(th) * rad; y = gauss() * 0.12; w *= 0.9; }
    else { const rad = 0.4 + Math.sqrt(r()) * 4.6, th = r() * TAU; x = Math.cos(th) * rad; z = Math.sin(th) * rad; y = gauss() * 0.2; w *= 0.5; }
    x *= 0.82;
    P.set([x, y, z], i * 3);
    const tone = r(); C.set(tone < 0.12 ? [1.0 * w, 0.9 * w, 0.78 * w] : tone < 0.22 ? [0.86 * w, 0.8 * w, 1.0 * w] : [0.8 * w, 0.87 * w, 1.0 * w], i * 3);
    S[i * 2] = 0.75 + Math.pow(r(), 5) * 2.2 + (r() < 0.025 ? 1.6 : 0); S[i * 2 + 1] = r();
    if (pick < 0.84 && r() < 0.07) { S[i * 2] = 9 + r() * 14; const cc = i * 3; C[cc] *= 0.085; C[cc + 1] *= 0.085; C[cc + 2] *= 0.085; }      // 霧氣
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('aC', new T.BufferAttribute(C, 3)); g.setAttribute('aS', new T.BufferAttribute(S, 2));
  const m = new T.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uPx: { value: 1 }, uK: { value: 0 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: 'attribute vec3 aC; attribute vec2 aS; uniform float uT, uPx, uK; varying vec3 vC; varying float vA; void main(){ vec4 mv = modelViewMatrix * vec4( position, 1.0 ); float tw = 0.7 + 0.3 * sin( uT * ( 0.5 + aS.y * 1.9 ) + aS.y * 40.0 ); gl_PointSize = max( 1.0, aS.x * uPx * 1.25 * ( 8.0 / - mv.z ) ); vC = aC; vA = tw * uK; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying vec3 vC; varying float vA; void main(){ float d = length( gl_PointCoord * 2.0 - 1.0 ); if ( d > 1.0 ) discard; float a = smoothstep( 1.0, 0.0, d ); a *= a; gl_FragColor = vec4( vC * a * vA * 1.7, a * vA ); }'
  });
  m.userData.w3dKeep = true;
  const pts = new T.Points(g, m); pts.name = 'mm:galaxy'; pts.frustumCulled = false; pts.renderOrder = 1; pts.userData.noPick = true;
  return pts;
}

/* ───────────────────────── 光暈（沿用原本的視覺編碼） ───────────────────────── */
const PT_V = `attribute float aSize; attribute vec3 aColor; attribute float aAlpha; attribute float aRing; attribute float aHi; attribute float aBig; attribute float aVis;
uniform float uScale; uniform float uT; uniform float uStar; varying vec3 vC; varying float vA; varying float vR; varying float vH; varying float vBig; varying float vVis;
void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); float br = 1.0 + 0.08*sin(uT*0.9 + position.x*3.0 + position.y*2.0);
  vBig = aBig; vVis = aVis;
  gl_PointSize = aSize * br * (1.0 + aHi*0.6) * (1.0 + uStar*vBig*0.5) * (0.4 + 0.6*aVis) * uScale / -mv.z; vC = aColor; vA = aAlpha; vR = aRing; vH = aHi; gl_Position = projectionMatrix*mv; }`;
// aRing：0 一般、1 金色描邊（收藏）、2 虛線外圈（推測）、3 玻璃圈（封存）。中心故意留暗一點：那裡現在是真的展品
const PT_F = `uniform float uGain; uniform float uStar; uniform float uT; varying vec3 vC; varying float vA; varying float vR; varying float vH; varying float vBig; varying float vVis;
void main(){ vec2 p = gl_PointCoord*2.0-1.0; float d = length(p); if(d>1.0) discard;
  float halo = smoothstep(1.0, 0.0, d); halo = halo*halo*(0.42 + 0.5*vH)*uGain;
  vec3 col = vC*halo; float a = min(1.0, halo*vA*0.8);
  if(uStar > 0.003){
    // 星圖：俐落的一顆星——很小的白芯、外面一圈淡淡的分類色；最重要的幾段多一道細環
    float k0 = mix(1.0, 0.8, vBig), core = smoothstep(0.13*k0, 0.0, d), glow = smoothstep(0.58*k0, 0.0, d); glow *= glow;
    col *= 1.0 - uStar*0.7; a *= 1.0 - uStar*0.6;
    col += (mix(vec3(1.0), vC, 0.72)*glow*1.2 + vec3(1.0, 0.99, 0.96)*core*1.9) * uStar * (0.5 + 0.5*vA); a = max(a, min(1.0, (core + glow*0.85)*uStar));
    if(vBig > 0.5){ float r1 = smoothstep(0.018, 0.0, abs(d-0.5)); col += mix(vC, vec3(1.0), 0.45)*r1*uStar*0.85; a = max(a, r1*uStar*0.8); }
  }
  float rk = mix(1.0, 0.5, uStar);
  if(vR > 2.5){ float shell = smoothstep(0.07,0.0,abs(d-0.7*rk)); col += mix(vec3(0.62,0.7,0.82), vC, 0.3)*shell; a = max(a, shell*0.7); }
  else if(vR > 1.5){ float ring = smoothstep(0.05,0.0,abs(d-0.88*rk)); float ang = atan(p.y,p.x); float dash = step(0.0, sin(ang*9.0)); col += vec3(0.75,0.82,0.95)*ring*dash; a = max(a, ring*dash*0.85*vA); }
  else if(vR > 0.5){ float ring = smoothstep(0.05,0.0,abs(d-0.86*rk)); col += vec3(0.86,0.75,0.55)*ring*1.5; a = max(a, ring); }
  float vis = mix(0.05, 1.0, vVis);
  gl_FragColor = vec4(col*vis, a*vis);
}`;
const DUST_F = `varying vec3 vC; varying float vA; varying float vR; varying float vH;
void main(){ vec2 p = gl_PointCoord*2.0-1.0; float d = length(p); if(d>1.0) discard; gl_FragColor = vec4(vC, smoothstep(1.0,0.0,d)*vA); }`;
function pointsMat(frag, overlay) {
  // overlay＝不做深度測試：光暈的中心在展品「裡面」，照深度畫的話整圈都會被展品自己擋掉
  const m = new T.ShaderMaterial({ uniforms: { uScale: { value: 400 }, uT: { value: 0 }, uGain: { value: 1 }, uStar: { value: 0 } }, vertexShader: PT_V, fragmentShader: frag || PT_F, transparent: true, depthWrite: false, depthTest: !overlay, blending: T.AdditiveBlending });
  m.userData.w3dKeep = true; return m;
}
function dustGeo(count, rMin, rMax, seed, size, alpha) {
  const r = rng(seed), P = new Float32Array(count * 3), C = new Float32Array(count * 3), S = new Float32Array(count), A = new Float32Array(count), Z = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const u = r() * 2 - 1, th = r() * TAU, rad = rMin + (rMax - rMin) * Math.pow(r(), 0.7), s = Math.sqrt(1 - u * u);
    P.set([rad * s * Math.cos(th), rad * u, rad * s * Math.sin(th)], i * 3);
    const w = 0.75 + r() * 0.25; C.set([0.82 * w, 0.88 * w, 1.0 * w], i * 3); S[i] = size * (0.4 + r()); A[i] = alpha * (0.4 + r() * 0.6);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('aColor', new T.BufferAttribute(C, 3));
  g.setAttribute('aSize', new T.BufferAttribute(S, 1)); g.setAttribute('aAlpha', new T.BufferAttribute(A, 1));
  g.setAttribute('aRing', new T.BufferAttribute(Z, 1)); g.setAttribute('aHi', new T.BufferAttribute(Z.slice(), 1)); g.setAttribute('aBig', new T.BufferAttribute(Z.slice(), 1));
  g.setAttribute('aVis', new T.BufferAttribute(new Float32Array(count).fill(1), 1));
  return g;
}

/* ───────────────────────── 樣式與環境 ───────────────────────── */
function injectCss() {
  if (document.getElementById('mm3d-css')) return;
  const st = document.createElement('style'); st.id = 'mm3d-css';
  // 畫布是不透明的（玻璃要有東西可以折射），上下緣用遮罩淡出，接回頁面自己的星空
  st.textContent = '.mm3d-host{position:absolute;inset:0;opacity:0;transition:opacity .7s cubic-bezier(.22,1,.36,1)}.mm3d-host.on{opacity:1}' +
    '.mm3d-host canvas{display:block;width:100%!important;height:100%!important;touch-action:none}' +
    '.mm-core .mm3d-host{-webkit-mask-image:linear-gradient(180deg,transparent 0,#000 20%,#000 74%,transparent 100%);mask-image:linear-gradient(180deg,transparent 0,#000 20%,#000 74%,transparent 100%)}' +
    '.mm-starsv .mm3d-host{-webkit-mask-image:linear-gradient(180deg,transparent 40px,#000 190px);mask-image:linear-gradient(180deg,transparent 40px,#000 190px)}' +
    '.mm-shelf .mm3d-host{pointer-events:none;-webkit-mask-image:linear-gradient(180deg,transparent 0,#000 24%,#000 64%,transparent 96%);mask-image:linear-gradient(180deg,transparent 0,#000 24%,#000 64%,transparent 96%)}' +
    '.mm-stage .mm-fallback{transition:opacity .6s}.mm-stage .mm-fallback.out{opacity:0}' +
    '@media (prefers-reduced-motion:reduce){.mm3d-host{transition:none}}';
  document.head.appendChild(st);
}
function defineEnv() {
  if (W3D.env.names().indexOf('mm-space') >= 0) return;
  // 深空裡的儀器：幾道細長的冷白燈帶（玻璃球邊緣的弧形高光）、一點暖光、一大片極弱的柔光（銀環才不會整個黑掉）
  W3D.env.define('mm-space', (h) => {
    h.dome('#0e1832', '#070b16', '#03050a');
    h.panel('#dfeaff', 15, [-3.5, 8.2, 2.5], [7.5, 0.3], 0.5);
    h.panel('#cfe0ff', 10, [5.5, 6.5, -4], [5.5, 0.24], -0.6);
    h.panel('#a9c2f2', 6, [-9, 1.5, -1], [0.34, 7]);
    h.panel('#ffd9a8', 7, [8.5, -1.5, 3], [0.3, 4.5]);
    h.panel('#9db4e2', 2.4, [0, 9.6, 0], [12, 12]);
    h.panel('#4a5f96', 1.7, [0, 2, -9.6], [16, 8]);
    h.panel('#3a4a7c', 1.5, [0, 1, 9.6], [16, 8]);
    h.panel('#52669c', 1.4, [-9.6, 0, 3], [8, 12]);
    h.panel('#04060c', 1, [0, -8, 0], [40, 40]);
  });
}

/* ───────────────────────── 建立常駐場景（只做一次） ───────────────────────── */
async function build(el) {
  const mod = await import('./w3d.js');
  W3D = mod.default; T = W3D.T;
  if (!W3D.supported) throw new Error('no webgl2');
  injectCss(); defineEnv();
  const host = document.createElement('div'); host.className = 'mm3d-host'; el.appendChild(host);
  let stage;
  try { stage = W3D.stage(host, { fov: 38, near: 0.1, far: 160, bg: BG, env: 'mm-space', shadows: false, controls: false, exposure: 1.04 }); }
  catch (e) { host.remove(); throw e; }
  const R = { stage, host, mode: '', cb: {}, nodes: [], edges: [], sig: '', meshes: [], pts: null, lines: null, tr: null, step: 0 };
  try {
    const seedMat = new T.MeshPhysicalMaterial({ color: '#f0c486', emissive: '#ffb45c', emissiveIntensity: 0.85, roughness: 0.22, metalness: 0.2, flatShading: true, clearcoat: 1, clearcoatRoughness: 0.08 });
    seedMat.userData.w3dKeep = true;
    const [core, spec] = await Promise.all([
      W3D.assets.model(MODELS + 'core.glb', { materials: { silver: { roughness: 0.3 }, silver_tick: { color: '#59627a', roughness: 0.5 }, gold_seed: seedMat } }),
      W3D.assets.model(MODELS + 'specimens.glb')
    ]);
    if (stage.disposed) throw new Error('disposed');
    assemble(R, core, spec, seedMat);
  } catch (e) { try { stage.dispose(); } catch (e2) { /* 略過 */ } host.remove(); throw e; }
  gestures(R);
  stage.add((dt, t) => frame(R, dt, t));
  return R;
}

function assemble(R, core, spec, seedMat) {
  const scene = R.stage.scene;
  const world = new T.Group(); world.name = 'mm:world'; scene.add(world); R.world = world;
  // ── 核心儀器：玻璃球＋記憶的核＋三道萬向節的環。整組縮成 0.8，把外面的空間留給展品 ──
  const app = new T.Group(); app.name = 'mm:apparatus'; app.scale.setScalar(0.8); world.add(app); R.app = app;
  // 玻璃球是「薄殼」的折射率：太像實心玻璃的話，裡面那顆核會被放大到塞滿整顆球，看起來像一顆珍珠
  // depthWrite 關掉：球裡面的光粒、光暈是半透明的，要排在玻璃之後畫才看得到。
  // 穿透材質「看不到」其他穿透材質（three.js 的限制），所以玻璃再疊一點透明度：繞到球後面的玻璃展品才不會整顆消失
  const glassMat = () => {
    // 只畫正面、不開色散：這顆球佔的畫面最大，正反兩面＋色散（每個像素取樣三次）會讓整個場景慢一倍以上
    const m = W3D.mat.opticalGlass({ variant: 'clear', tint: '#dfeaff', thickness: 0.32, ior: 1.2, dispersion: 0, sparkle: 0.12, depthWrite: false, side: T.FrontSide });
    m.userData.w3dKeep = true;                                   // 畫質切換時自己重做（見下面的 onQuality），引擎不要自動換
    if (m.transmission > 0) { m.transparent = true; m.opacity = 0.8; }
    m.userData.mmOp = m.opacity;
    return m;
  };
  const glass = new T.Mesh(new T.SphereGeometry(1.18, 96, 64), glassMat()); glass.name = 'mm:glass'; glass.renderOrder = 2; app.add(glass); R.glass = glass;
  glass.userData.onQuality = () => { const old = glass.material; glass.material = glassMat(); old.dispose(); };
  // 邊緣一圈很淡的菲涅耳亮線：深色背景上玻璃球的輪廓才清楚
  const rimMat = new T.ShaderMaterial({
    uniforms: { uK: { value: 1 }, uC: { value: new T.Color('#bcd4ff') } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4( position, 1.0 ); vN = normalize( normalMatrix * normal ); vV = normalize( - mv.xyz ); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float uK; uniform vec3 uC; varying vec3 vN; varying vec3 vV; void main(){ float f = pow( 1.0 - max( dot( normalize( vN ), normalize( vV ) ), 0.0 ), 3.2 ); gl_FragColor = vec4( uC * f * 0.55 * uK, f * uK ); }'
  });
  rimMat.userData.w3dKeep = true;
  const rim = new T.Mesh(new T.SphereGeometry(1.185, 64, 40), rimMat); rim.name = 'mm:rim'; rim.renderOrder = 3; rim.userData.noPick = true; app.add(rim); R.rim = rim;
  const take = (name) => { const o = core.getObjectByName(name); if (!o) throw new Error('core.glb 少了 ' + name); return o; };
  const seed = take('seed'); seed.traverse((o) => { if (o.isMesh) { o.material = seedMat; o.castShadow = false; } }); app.add(seed); R.seed = seed; R.seedMat = seedMat;
  // 萬向節：外環固定一個傾角並慢慢進動；中環繞外環的軸銷（X）轉；內環繞中環的軸銷（Blender 的 Y＝這裡的 Z）轉
  const ro = take('ring_outer'), rm = take('ring_mid'), ri = take('ring_inner');
  [ro, rm, ri].forEach((o) => o.traverse((m) => { if (m.isMesh) { m.castShadow = false; m.receiveShadow = false; } }));
  ro.rotation.set(1.12, 0, 0.2); app.add(ro); ro.add(rm); rm.add(ri); rm.rotation.x = 0.9; ri.rotation.z = 1.1;
  R.rings = [ro, rm, ri];
  const glow = W3D.fx.halo('#ffd2a0', 2.3, 0.3); glow.renderOrder = 3; app.add(glow); R.glow = glow;
  const inner = new T.Points(dustGeo(Math.round(120 + 160 * W3D.Q.density), 0.42, 1.05, 7, 5.5, 0.6), pointsMat(DUST_F)); inner.name = 'mm:dust'; inner.renderOrder = 3; inner.frustumCulled = false; app.add(inner); R.inner = inner;
  const lamp = new T.PointLight('#ffc78a', 5, 7, 2); app.add(lamp); R.lamp = lamp;
  // ── 環境：遠方的星塵、兩盞燈 ──
  const far = new T.Points(dustGeo(Math.round(260 + 440 * W3D.Q.density), 9, 26, 3, 5, 0.55), pointsMat(DUST_F)); far.name = 'mm:far'; far.frustumCulled = false; scene.add(far); R.far = far;
  scene.add(W3D.light.key({ pos: [-4, 6, 5], color: '#dfeaff', intensity: 1.5, shadow: false }), W3D.light.fill({ sky: '#8fa8d8', ground: '#05070c', intensity: 0.35 }));
  // ── 六種展品：幾何來自 Blender，材質用引擎的（玻璃是真的穿透，低畫質自動換便宜版）──
  const geo = {};
  MAT_KEYS.concat('amber_leaf').forEach((k) => { const o = spec.getObjectByName('spec_' + k); if (!o) throw new Error('specimens.glb 少了 spec_' + k); let m = null; o.traverse((x) => { if (x.isMesh && !m) m = x; }); geo[k] = m.geometry; });
  R.geo = geo;
  R.mats = {
    // 展品都是封閉的實心形狀，只畫正面就夠；色散只留給三稜鏡
    crystal: () => W3D.mat.opticalGlass({ variant: 'clear', tint: '#e6f1ff', thickness: 0.5, ior: 1.52, dispersion: 0, emissive: '#9ec2ff', emissiveIntensity: 0.14, side: T.FrontSide }),
    amber: () => W3D.mat.opticalGlass({ variant: 'clear', tint: '#f2a035', thickness: 1.1, ior: 1.54, dispersion: 0, emissive: '#ff9a2e', emissiveIntensity: 0.3, side: T.FrontSide }),
    iris: () => W3D.mat.opticalGlass({ variant: 'coated', tint: '#f0e6ff', thickness: 0.6, ior: 1.6, emissive: '#c79cff', emissiveIntensity: 0.16, side: T.FrontSide }),
    fog: () => W3D.mat.frostedGlass({ tint: '#e6eef7', roughness: 0.62, emissive: '#aebfd6', emissiveIntensity: 0.3, side: T.FrontSide }),      // 霧面玻璃透過去是暗的背景，要自己帶一點乳白的亮度
    film: () => W3D.mat.opticalGlass({ variant: 'clear', tint: '#a8743f', thickness: 0.3, ior: 1.48, dispersion: 0, sparkle: 0.2, emissive: '#b97c40', emissiveIntensity: 0.14, side: T.FrontSide }),
    obsidian: () => W3D.mat.lacquer({ color: '#0d0e14' }),
    amber_leaf: () => { const m = new T.MeshStandardMaterial({ color: '#2b1d0c', roughness: 0.85, side: T.DoubleSide }); return m; }
  };
  R.layer = new T.Group(); R.layer.name = 'mm:nodes'; world.add(R.layer);
  // ── 星圖的佈景：粒子星系、近處的星塵；兩顆暗色的行星與偶爾劃過的流星掛在鏡頭上（不跟著星系轉）──
  R.deco = new T.Group(); R.deco.name = 'mm:deco'; R.deco.visible = false; world.add(R.deco);
  R.near = new T.Points(dustGeo(Math.round(120 + 200 * W3D.Q.density), 3.4, 9, 19, 3.0, 0.6), pointsMat(DUST_F)); R.near.frustumCulled = false; R.deco.add(R.near);
  R.galaxy = galaxyPoints(Math.round(4200 + 14800 * W3D.Q.density)); R.deco.add(R.galaxy);
  scene.add(R.stage.camera);
  R.sky = new T.Group(); R.sky.name = 'mm:sky'; R.sky.visible = false; R.stage.camera.add(R.sky);
  const planetTex = W3D.assets.canvasTex('mm-planet', 128, 128, (x) => {
    x.clearRect(0, 0, 128, 128);
    const g = x.createRadialGradient(46, 42, 4, 64, 64, 62); g.addColorStop(0, '#2b3454'); g.addColorStop(0.55, '#121829'); g.addColorStop(1, '#070a13');
    x.fillStyle = g; x.beginPath(); x.arc(64, 64, 60, 0, TAU); x.fill();
    x.strokeStyle = 'rgba(176,196,244,.5)'; x.lineWidth = 1.6; x.beginPath(); x.arc(64, 64, 59.2, Math.PI * 0.95, Math.PI * 1.72); x.stroke();
  }, { repeat: false });
  R.planets = [[0.84, 0.66, 0.5], [0.8, -0.3, 0.42], [-0.9, -0.52, 0.2]].map(([fx, fy, sc]) => {
    const sp = new T.Sprite(new T.SpriteMaterial({ map: planetTex, transparent: true, opacity: 0, depthWrite: false, depthTest: false })); sp.material.userData.w3dKeep = true;
    sp.userData = { fx, fy, sc, noPick: true }; sp.renderOrder = 0; R.sky.add(sp); return sp;
  });
  const meteorTex = W3D.assets.canvasTex('mm-meteor', 256, 8, (x) => { const g = x.createLinearGradient(0, 0, 256, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.7, 'rgba(200,215,255,.35)'); g.addColorStop(0.97, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.clearRect(0, 0, 256, 8); x.fillStyle = g; x.fillRect(0, 2, 256, 4); }, { repeat: false });
  const mm = new T.MeshBasicMaterial({ map: meteorTex, transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, toneMapped: false }); mm.userData.w3dKeep = true;
  R.meteor = new T.Mesh(new T.PlaneGeometry(1, 0.03), mm); R.meteor.userData.noPick = true; R.meteor.renderOrder = 6; R.sky.add(R.meteor); R.meteorAt = 2.5;
  // ── 材質展台（記憶展廳用）：六種材質各一顆。pose＝擺出最好看的角度，外層慢慢自轉 ──
  const shelf = new T.Group(); shelf.name = 'mm:shelf'; shelf.visible = false; scene.add(shelf); R.shelf = shelf;
  const POSE = { crystal: [0.18, 0, 0.3], amber: [0.1, 0, -0.12], iris: [0.5, 0.5, 0.2], fog: [1.0, 0, 0.2], film: [1.45, 0, 0.12], obsidian: [1.05, 0.4, 0.1] };
  const HALO = { crystal: '#a9c8ff', amber: '#ffb45c', iris: '#c9a6ff', fog: '#b7c9de', film: '#d19a62', obsidian: '#8fa0c4' };
  R.shelfItems = MAT_KEYS.map((k) => {
    const g = new T.Group(), pose = new T.Group(); pose.rotation.set(POSE[k][0], POSE[k][1], POSE[k][2]); g.add(pose);
    pose.add(new T.Mesh(geo[k], R.mats[k]()));
    if (k === 'amber') pose.add(new T.Mesh(geo.amber_leaf, R.mats.amber_leaf()));
    const halo = W3D.fx.halo(HALO[k], 1.7, 0.2); halo.material.depthTest = false; halo.renderOrder = 4; g.add(halo);
    shelf.add(g);
    return { k, g, halo, s: 0, y: 0, a: 0 };
  });
  // 新記憶飛進來時用的那一顆
  const fly = new T.Mesh(geo.crystal, R.mats.crystal()); fly.visible = false; fly.scale.setScalar(0.26); scene.add(fly);
  const flyGlow = W3D.fx.halo('#ffe2b0', 0.9, 0.7); fly.add(flyGlow); R.flyMesh = fly;
  R.st = { rx: 0.18, ry: 0, vx: 0, vy: 0, dist: 8.2, minD: 6, maxD: 10, hi: -1, pulse: 0, fly: null, touched: false, k: 0, kTo: 0, enter: 0, tilted: false };
  R.tCut = Infinity;
  R.cam = { fov: 38, y: 0.35, look: 0.1, wy: 0.35 };
}

/* ───────────────────────── 資料 → 展品 ───────────────────────── */
function setGraph(R, graph, mode, instant) {
  const old = new Map(R.nodes.map((n) => [n.id, n]));
  const gal = mode === 'core' ? null : galaxyLayout(graph.nodes.map((nd) => ({ cat: nd.cat || 'talk', size: nd.size || 1, at: nd.at || 0, color: new T.Color(nd.color || '#a1bfdf') })));
  const layout = gal ? gal.P : coreLayout(graph.nodes);
  R.sys = gal ? gal.sys : null; R.cats = graph.cats || R.cats || [];
  const tmpQ = new T.Quaternion(), e3 = new T.Euler();
  R.nodes = graph.nodes.map((nd, i) => {
    const o = old.get(nd.id), r = rng(hash(nd.id) ^ 0x9e37);
    const n = {
      id: nd.id, mat: MAT_KEYS.indexOf(nd.mat) >= 0 ? nd.mat : nd.glass ? 'obsidian' : nd.gold ? 'amber' : nd.dashed ? 'fog' : 'crystal',
      size: nd.size || 1, color: new T.Color(nd.color || '#a1bfdf'), alpha: nd.alpha == null ? 1 : nd.alpha, ring: nd.glass ? 3 : nd.gold ? 1 : nd.dashed ? 2 : 0,
      pos: o ? o.pos : new T.Vector3(), from: new T.Vector3(), to: new T.Vector3(layout[i][0], layout[i][1], layout[i][2]),
      k: o ? o.k : 0, k0: o ? o.k : 0, quat: o ? o.quat : tmpQ.setFromEuler(e3.set(r() * TAU, r() * TAU, r() * TAU)).clone(),
      axis: new T.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), spin: (0.12 + r() * 0.3) * (r() < 0.5 ? -1 : 1), delay: o ? 0 : 0.1 + (i % 28) * 0.03, hi: 0, im: null, at: 0,
      cat: nd.cat || 'talk', when: +nd.at || 0, vis: o ? o.vis : 1
    };
    n.from.copy(n.pos); return n;
  });
  R.edges = graph.edges.filter((e) => R.nodes[e[0]] && R.nodes[e[1]]);
  R.sig = sig(graph);
  R.tr = { t: instant || W3D.reduced ? 1 : 0, dur: 1.25 };
  rebuild(R);
}
function clearLayer(R) {
  R.meshes.forEach((m) => { R.layer.remove(m); m.material.dispose(); m.dispose(); });
  R.meshes = [];
  [R.pts, R.lines, R.sysLines, R.orbDots].forEach((o) => { if (o) { if (o.parent) o.parent.remove(o); o.geometry.dispose(); o.material.dispose(); } });
  R.pts = null; R.lines = null; R.sysLines = null; R.orbDots = null;
}
function rebuild(R) {
  clearLayer(R);
  const n = R.nodes.length; if (!n) return;
  // 每種材質一個 InstancedMesh：幾百段記憶也只有七、八個 draw call
  const by = {}; R.nodes.forEach((nd, i) => { (by[nd.mat] = by[nd.mat] || []).push(i); });
  Object.keys(by).forEach((k) => {
    const add = (key) => { const im = new T.InstancedMesh(R.geo[key], R.mats[key](), by[k].length); im.name = 'mm:spec:' + key; im.frustumCulled = false; im.userData.idx = by[k]; im.userData.noPick = true; R.layer.add(im); R.meshes.push(im); return im; };
    const im = add(k); by[k].forEach((ni, slot) => { R.nodes[ni].im = im; R.nodes[ni].at = slot; });
    if (k === 'amber') add('amber_leaf');
  });
  // 光暈：一個 Points
  const g = new T.BufferGeometry(), P = new Float32Array(n * 3), C = new Float32Array(n * 3), Sz = new Float32Array(n), A = new Float32Array(n), Rg = new Float32Array(n), H = new Float32Array(n), Bg = new Float32Array(n);
  g.setAttribute('aVis', new T.BufferAttribute(new Float32Array(n).fill(1), 1));
  R.nodes.forEach((nd, i) => { C.set([nd.color.r, nd.color.g, nd.color.b], i * 3); Sz[i] = nd.size; A[i] = nd.alpha; Rg[i] = nd.ring; });
  // 最重要的幾顆（收藏的優先、再看重要程度）：星圖裡多兩圈同心環。最多三顆，太多就不稀奇了
  R.nodes.map((nd, i) => [i, nd.size + (nd.ring === 1 ? 0.5 : 0) - i * 1e-4]).filter((x) => R.nodes[x[0]].size >= 1.3).sort((a, b) => b[1] - a[1]).slice(0, Math.min(3, Math.ceil(n * 0.08))).forEach((x) => { Bg[x[0]] = 1; });
  g.setAttribute('aBig', new T.BufferAttribute(Bg, 1));
  g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('aColor', new T.BufferAttribute(C, 3)); g.setAttribute('aSize', new T.BufferAttribute(Sz, 1));
  g.setAttribute('aAlpha', new T.BufferAttribute(A, 1)); g.setAttribute('aRing', new T.BufferAttribute(Rg, 1)); g.setAttribute('aHi', new T.BufferAttribute(H, 1));
  R.pts = new T.Points(g, pointsMat(null, true)); R.pts.name = 'mm:halos'; R.pts.frustumCulled = false; R.pts.renderOrder = 4; R.layer.add(R.pts);
  if (R.edges.length) {
    // 每條連線是一段彎曲的曲線（SEG 小段）；顏色從一端的分類色漸變到另一端。點線（同分類的星座線）＝隔一段畫一段
    const E = R.edges.length, lg = new T.BufferGeometry(), LP = new Float32Array(E * SEG * 6), LC = new Float32Array(E * SEG * 6), c1 = new T.Color(), c2 = new T.Color(), cc = new T.Color();
    R.edges.forEach((e, i) => {
      const w = e[2] || 0, dotted = e[3] === 1, kk = dotted ? 0.8 : 0.75 + w * 0.5, r = rng(hash(R.nodes[e[0]].id + '~' + R.nodes[e[1]].id));
      e.bend = new T.Vector3(r() - 0.5, r() - 0.5, (r() - 0.5) * 0.4).normalize(); e.amt = (0.12 + r() * 0.2) * (r() < 0.5 ? -1 : 1);
      c1.copy(R.nodes[e[0]].color); c2.copy(R.nodes[e[1]].color);
      for (let q = 0; q < SEG; q++) {
        const hide = dotted && q % 2 === 1, o = (i * SEG + q) * 6;
        for (let v = 0; v < 2; v++) { const t = (q + v) / SEG, fade = hide ? 0 : kk * (0.55 + 0.45 * Math.sin(t * Math.PI)); cc.copy(c1).lerp(c2, t).multiplyScalar(fade); LC[o + v * 3] = cc.r; LC[o + v * 3 + 1] = cc.g; LC[o + v * 3 + 2] = cc.b; }
      }
    });
    lg.setAttribute('position', new T.BufferAttribute(LP, 3)); lg.setAttribute('color', new T.BufferAttribute(LC, 3));
    const lm = new T.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending }); lm.userData.w3dKeep = true;
    R.lines = new T.LineSegments(lg, lm); R.lines.name = 'mm:links'; R.lines.frustumCulled = false; R.lines.renderOrder = 3; R.layer.add(R.lines);
  }
  buildSystems(R); buildOverlay(R);
  R.linesDirty = true;
}
/* ───────────────────────── 星圖：軌道線、主星標記與時間星盤 ───────────────────────── */
// 線條：每個分類的幾圈軌道（最外面多一圈點線）、兩道繞著整座星系的大軌道、從中心連到各主星的細線
function buildSystems(R) {
  if (!R.sys) return;
  const pos = [], col = [], c = new T.Color(), white = new T.Color('#dfe8ff');
  const ring = (cx, cz, rad, color, k, dotted, n) => {
    c.copy(white).lerp(color || white, color ? 0.4 : 0).multiplyScalar(k);
    for (let q = 0; q < n; q++) {
      if (dotted && q % 2) continue;
      const a = q / n * TAU, b = (q + 1) / n * TAU;
      pos.push(cx + Math.cos(a) * rad, 0, cz + Math.sin(a) * rad, cx + Math.cos(b) * rad, 0, cz + Math.sin(b) * rad); col.push(c.r, c.g, c.b, c.r, c.g, c.b);
    }
  };
  Object.keys(R.sys).forEach((k) => {
    const sy = R.sys[k], last = sy.rings[sy.rings.length - 1];
    sy.rings.forEach((rg, i) => ring(sy.c.x, sy.c.z, rg.r, sy.color, i ? 0.42 : 0.6, false, 72));
    ring(sy.c.x, sy.c.z, (last ? last.r : 0.3) + 0.13, sy.color, 0.5, true, 96);
    if (k !== 'core') { c.copy(white).multiplyScalar(0.34); pos.push(0, 0, 0, sy.c.x * 1.16, 0, sy.c.z * 1.16); col.push(c.r * 1.6, c.g * 1.6, c.b * 1.6, c.r * 0.2, c.g * 0.2, c.b * 0.2); }
  });
  ring(0, 0, 2.75, null, 0.34, false, 160); ring(0, 0, 3.95, null, 0.3, true, 220);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  const lm = new T.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending }); lm.userData.w3dKeep = true;
  R.sysLines = new T.LineSegments(g, lm); R.sysLines.name = 'mm:orbits'; R.sysLines.frustumCulled = false; R.sysLines.renderOrder = 2; R.sysLines.userData.noPick = true; R.layer.add(R.sysLines);
  // 大軌道上的幾顆小光點
  const N = 26, dg = dustGeo(N, 1, 1, 91, 4.2, 0.9), DP = dg.attributes.position.array, r = rng(57);
  for (let q = 0; q < N; q++) { const rad = q % 2 ? 2.75 : 3.95, a = r() * TAU; DP[q * 3] = Math.cos(a) * rad; DP[q * 3 + 1] = 0; DP[q * 3 + 2] = Math.sin(a) * rad; }
  R.orbDots = new T.Points(dg, pointsMat(DUST_F)); R.orbDots.frustumCulled = false; R.orbDots.renderOrder = 2; R.orbDots.userData.noPick = true; R.layer.add(R.orbDots);
}
const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const DAY = 86400000, DEG_PER_DAY = 1 / 3, DIAL_R = 560, DIAL_TOP = 46;
// 疊在畫面上的那一層（DOM）：每顆主星的十字星標、引線與名字；底部的時間星盤。樣式在 memory.css（.mm-gx…）
function buildOverlay(R) {
  if (R.ov) { R.ov.remove(); R.ov = null; }
  R.anchors = [];
  if (!R.sys) return;
  const ov = document.createElement('div'); ov.className = 'mm-gx'; R.ov = ov;
  const info = {}; (R.cats || []).forEach((c) => { info[c.k] = c; });
  const list = Object.keys(R.sys); if (list.indexOf('core') < 0) list.unshift('core');
  list.forEach((k) => {
    const sy = R.sys[k], ci = info[k] || { zh: k, en: '' }, el = document.createElement('div');
    el.className = 'mm-gx-a' + (k === 'core' ? ' core' : ''); el.style.setProperty('--c', (sy && '#' + sy.color.getHexString()) || ci.c || '#E8D1A4');
    el.innerHTML = '<i class="x"></i><i class="y"></i><i class="r1"></i><i class="r2"></i><i class="r3"></i><i class="dot"></i>' +
      (sy ? '<div class="lb"><svg class="ld" viewBox="0 0 46 30" aria-hidden="true"><path d="M2 28L24 4H46"/><circle cx="2" cy="28" r="1.8"/></svg><div class="tx"><b>' + esc(ci.zh) + '</b><span class="n">' + sy.n + '</span>' + (ci.en ? '<em>' + esc(ci.en) + '</em>' : '') + '</div></div>' : '');
    ov.appendChild(el);
    R.anchors.push({ k, el, pos: sy ? sy.c : new T.Vector3(), side: 0, nEl: el.querySelector('.n'), n: sy ? sy.n : 0, shown: -1 });
  });
  // 時間星盤：一段很大的圓弧，刻度是時間。往右拖＝回到過去，還沒發生的記憶會暗下去；轉回最右邊＝現在
  const times = R.nodes.map((n) => n.when).filter((t) => t > 0), now = Date.now();
  const t1 = Math.max(now, times.length ? Math.max.apply(null, times) : now), t0 = Math.min(times.length ? Math.min.apply(null, times) : t1, t1 - 30 * DAY);
  R.dial = { t0, t1, t: Math.min(Math.max(R.tCut === Infinity ? t1 : R.tCut, t0), t1) };
  if (R.tCut !== Infinity && R.dial.t >= t1 - DAY / 2) R.tCut = Infinity;
  const cy = DIAL_TOP + DIAL_R, pt = (deg, rad) => { const a = (deg - 90) * Math.PI / 180; return [195 + Math.cos(a) * rad, cy + Math.sin(a) * rad]; };
  let ticks = '';
  const d0 = new Date(t0 - 45 * DAY), end = t1 + 50 * DAY;
  for (let d = new Date(d0.getFullYear(), d0.getMonth(), 1); d.getTime() < end; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
    const a = (d.getTime() - t1) / DAY * DEG_PER_DAY, p1 = pt(a, DIAL_R), p2 = pt(a, DIAL_R - 9), pl = pt(a, DIAL_R - 31), m = d.getMonth();
    ticks += '<line class="mj" x1="' + p1[0].toFixed(1) + '" y1="' + p1[1].toFixed(1) + '" x2="' + p2[0].toFixed(1) + '" y2="' + p2[1].toFixed(1) + '"/><circle class="pin" cx="' + p1[0].toFixed(1) + '" cy="' + p1[1].toFixed(1) + '" r="1.7"/>' +
      '<text x="' + pl[0].toFixed(1) + '" y="' + pl[1].toFixed(1) + '" transform="rotate(' + a.toFixed(2) + ' ' + pl[0].toFixed(1) + ' ' + pl[1].toFixed(1) + ')">' + ROMAN[m] + '</text>' +
      (m === 0 ? (() => { const py = pt(a, DIAL_R + 13); return '<text class="yr" x="' + py[0].toFixed(1) + '" y="' + py[1].toFixed(1) + '" transform="rotate(' + a.toFixed(2) + ' ' + py[0].toFixed(1) + ' ' + py[1].toFixed(1) + ')">' + d.getFullYear() + '</text>'; })() : '');
    const dim = new Date(d.getFullYear(), m + 1, 0).getDate();
    for (let w = 1; w < 4; w++) { const aw = a + (dim * w / 4) * DEG_PER_DAY, q1 = pt(aw, DIAL_R), q2 = pt(aw, DIAL_R - 5); ticks += '<line x1="' + q1[0].toFixed(1) + '" y1="' + q1[1].toFixed(1) + '" x2="' + q2[0].toFixed(1) + '" y2="' + q2[1].toFixed(1) + '"/>'; }
  }
  // 每段記憶在星盤上也有一顆小點（看得出哪段時間記得特別多）
  let marks = ''; R.nodes.forEach((n) => { if (!(n.when > 0)) return; const q = pt((n.when - t1) / DAY * DEG_PER_DAY, DIAL_R - 16); marks += '<circle class="mk" cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="1.25"/>'; });
  const dial = document.createElement('div'); dial.className = 'mm-dial'; dial.setAttribute('role', 'slider'); dial.setAttribute('tabindex', '0'); dial.setAttribute('aria-label', '時間星盤：往右拖回到過去');
  dial.innerHTML = '<svg viewBox="0 0 390 176" preserveAspectRatio="xMidYMin slice" aria-hidden="true">' +
    '<circle class="arc" cx="195" cy="' + cy + '" r="' + DIAL_R + '"/><circle class="arc in" cx="195" cy="' + cy + '" r="' + (DIAL_R - 46) + '"/><circle class="arc in2" cx="195" cy="' + cy + '" r="' + (DIAL_R - 92) + '"/>' +
    '<g class="rot">' + ticks + marks + '</g>' +
    '<line class="ptr" x1="195" y1="' + (DIAL_TOP - 30) + '" x2="195" y2="176"/><circle class="ptr-o" cx="195" cy="' + DIAL_TOP + '" r="5.2"/><circle class="ptr-d" cx="195" cy="' + DIAL_TOP + '" r="1.6"/><path class="ptr-t" d="M195 ' + (DIAL_TOP - 40) + 'l4 7h-8z"/></svg>' +
    '<i class="hit"></i><div class="read"><b></b><span></span></div>';      // .hit＝真正接手勢的範圍（只有圓弧以下那一段，上面的星星還是點得到）
  ov.appendChild(dial); R.dialEl = dial;
  const setT = (t, fromUser) => {
    const D = R.dial; D.t = Math.min(D.t1, Math.max(D.t0, t));
    const live = D.t >= D.t1 - DAY * 0.5; R.tCut = live ? Infinity : D.t;
    dial.querySelector('.rot').setAttribute('transform', 'rotate(' + (-(D.t - D.t1) / DAY * DEG_PER_DAY).toFixed(3) + ' 195 ' + cy + ')');
    const d = new Date(D.t), cnt = R.nodes.filter((n) => !(n.when > D.t) || live).length;
    dial.querySelector('.read b').textContent = live ? '現在' : d.getFullYear() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0');
    dial.querySelector('.read span').textContent = live ? R.nodes.length + ' 段記憶' : '那時候有 ' + cnt + ' 段';
    dial.classList.toggle('past', !live); dial.setAttribute('aria-valuetext', dial.querySelector('.read b').textContent);
    R.anchors.forEach((a) => { a.want = live ? a.n : R.nodes.filter((n) => n.cat === a.k && !(n.when > D.t)).length; });
    if (fromUser && R.boost) R.boost();
  };
  R.setTime = setT; setT(R.dial.t, false);
  let drag = null;
  dial.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, t: R.dial.t, k: (dial.getBoundingClientRect().width || 390) / 390 }; try { dial.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ } dial.classList.add('drag'); e.stopPropagation(); });
  dial.addEventListener('pointermove', (e) => { if (!drag) return; const deg = (e.clientX - drag.x) / drag.k / DIAL_R * 180 / Math.PI; setT(drag.t - deg / DEG_PER_DAY * DAY, true); e.stopPropagation(); });
  const end2 = (e) => { if (!drag) return; drag = null; dial.classList.remove('drag'); if (e) e.stopPropagation(); };
  dial.addEventListener('pointerup', end2); dial.addEventListener('pointercancel', end2);
  dial.addEventListener('dblclick', () => setT(R.dial.t1, true));
  dial.addEventListener('keydown', (e) => { const k = e.key === 'ArrowLeft' ? 7 : e.key === 'ArrowRight' ? -7 : e.key === 'End' ? 1e9 : e.key === 'Home' ? -1e9 : 0; if (!k) return; e.preventDefault(); setT(R.dial.t + k * DAY * (e.key === 'End' ? 1 : e.key === 'Home' ? 1 : -1), true); });
  R.host.appendChild(ov);
}
// 每一幀：主星標記跟著 3D 位置走；名字放在離中心遠的那一側
function frameOverlay(R, sk) {
  const ov = R.ov; if (!ov) return;
  const show = sk > 0.5; ov.classList.toggle('on', show);
  if (sk < 0.05) return;
  const w = R.host.clientWidth || 1, h = R.host.clientHeight || 1, v = scratch().v, cam = R.stage.camera;
  cam.updateMatrixWorld(); R.world.updateMatrixWorld();      // 這一幀的鏡頭剛擺好、還沒畫：矩陣要先更新，投影出來的位置才會和畫面對上
  for (let i = 0; i < R.anchors.length; i++) {
    const a = R.anchors[i];
    v.copy(a.pos).applyMatrix4(R.world.matrixWorld); const dist = v.distanceTo(cam.position); v.project(cam);
    const x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * h, sc = clamp(8.4 / dist, 0.72, 1.18);
    a.el.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) scale(' + sc.toFixed(3) + ')';
    a.el.style.opacity = v.z > 1 ? '0' : String(clamp((sc - 0.5) * 2.4, 0.72, 1));
    const side = a.side === 0 ? (x > w * 0.56 ? -1 : 1) : (a.side > 0 && x > w * 0.66 ? -1 : a.side < 0 && x < w * 0.46 ? 1 : a.side);
    if (side !== a.side) { a.side = side; a.el.classList.toggle('l', side < 0); }
    if (a.nEl && a.want != null && a.want !== a.shown) { a.shown = a.want; a.nEl.textContent = a.want; a.el.classList.toggle('none', a.want === 0); }
  }
}

const SEG = 14;
function updateLinks(R) {
  if (!R.lines) return;
  const LP = R.lines.geometry.attributes.position.array, m = scratch().v, c = new T.Vector3();
  for (let i = 0; i < R.edges.length; i++) {
    const e = R.edges[i], a = R.nodes[e[0]].pos, b = R.nodes[e[1]].pos, len = a.distanceTo(b);
    c.copy(a).add(b).multiplyScalar(0.5).addScaledVector(e.bend, len * e.amt);      // 二次曲線的控制點：中點往旁邊推一點
    let px = a.x, py = a.y, pz = a.z;
    for (let q = 1; q <= SEG; q++) {
      const t = q / SEG, u = 1 - t, o = (i * SEG + q - 1) * 6;
      m.set(u * u * a.x + 2 * u * t * c.x + t * t * b.x, u * u * a.y + 2 * u * t * c.y + t * t * b.y, u * u * a.z + 2 * u * t * c.z + t * t * b.z);
      LP[o] = px; LP[o + 1] = py; LP[o + 2] = pz; LP[o + 3] = m.x; LP[o + 4] = m.y; LP[o + 5] = m.z; px = m.x; py = m.y; pz = m.z;
    }
  }
  R.lines.geometry.attributes.position.needsUpdate = true;
}

/* ───────────────────────── 每一幀 ───────────────────────── */
const _m = { ready: false };
function scratch() { if (_m.ready) return _m; _m.mat = new T.Matrix4(); _m.q = new T.Quaternion(); _m.q2 = new T.Quaternion(); _m.s = new T.Vector3(); _m.v = new T.Vector3(); _m.size = new T.Vector2(); _m.ready = true; return _m; }
// 材質展台：鏡頭固定，六顆展品對齊下面那排按鈕（六等分、左右各留 14px）
function frameShelf(R, dt, t) {
  const cam = R.stage.camera, slow = W3D.reduced ? 0.15 : 1, k = 1 - Math.exp(-dt * 9), S = scratch();
  if (Math.abs(cam.fov - 26) > 0.01) { cam.fov = 26; cam.updateProjectionMatrix(); }
  cam.position.set(0, 0.2, 7); cam.lookAt(0, -0.34, 0);            // 展品放在上半部，下面留給名稱與件數
  const w = Math.max(1, R.host.clientWidth), h = Math.max(1, R.host.clientHeight), unit = h / (2 * 7 * Math.tan(13 * Math.PI / 180)), dx = ((w - 28) / 6) / unit;
  R.shelfItems.forEach((it, i) => {
    const on = R.sel === it.k, dim = R.sel && !on;
    it.s += ((on ? 0.92 : dim ? 0.62 : 0.76) - it.s) * k; it.y += ((on ? 0.2 : 0.02) - it.y) * k; it.a += ((on ? 0.5 : dim ? 0.07 : 0.2) - it.a) * k;
    it.g.position.set((i - 2.5) * dx, it.y + (W3D.reduced ? 0 : Math.sin(t * 0.9 + i * 1.1) * 0.025), 0);
    // 扁的展品（膠卷、黑曜石）整圈轉的話有一半時間只看得到側邊，改成左右擺
    it.g.rotation.y = it.k === 'film' || it.k === 'obsidian' ? Math.sin(t * (on ? 0.9 : 0.5) * slow + i) * 0.75 : t * (on ? 0.7 : 0.32) * slow + i * 0.9;
    it.g.scale.setScalar(Math.max(1e-4, it.s));
    it.halo.material.opacity = it.a;
  });
  R.stage.renderer.getDrawingBufferSize(S.size);
  const px = S.size.y / h;
  R.far.material.uniforms.uT.value = t; R.far.material.uniforms.uScale.value = px * 6;
}
function frame(R, dt, t) {
  if (R.mode === 'shelf') return frameShelf(R, dt, t);
  const st = R.st, S = scratch(), core = R.mode === 'core', slow = W3D.reduced ? 0.15 : 1;
  // 轉動：手放開之後慢慢回到自轉
  // 星圖不自轉（主星的名字才不會一直換邊），只有星系的光點自己慢慢轉；還沒被拖過的話，慢慢擺到俯瞰星系的角度
  if (!R.drag) { st.ry += (st.vy + (core ? 0.13 * slow : 0)) * dt; st.vy *= Math.pow(0.02, dt); st.rx += st.vx * dt; st.vx *= Math.pow(0.004, dt); }
  if (!R.drag && !st.tilted) { const e0 = 1 - Math.exp(-dt * 2.4); st.rx += ((core ? 0.18 : 0.62) - st.rx) * e0; if (!core) { const near0 = Math.round(st.ry / TAU) * TAU; st.ry += (near0 - st.ry) * e0; } }
  R.world.rotation.set(st.rx, st.ry, 0);
  // 鏡頭：核心／星圖兩組設定之間平滑過去
  const C = R.cam, k = 1 - Math.exp(-dt * 4.2), tg = core ? { fov: 38, y: 0.35, look: 0.1, wy: 0.35 } : { fov: 50, y: 0.2, look: 0.2, wy: 0.1 };
  C.fov += (tg.fov - C.fov) * k; C.y += (tg.y - C.y) * k; C.look += (tg.look - C.look) * k; C.wy += (tg.wy - C.wy) * k;
  const cam = R.stage.camera;
  st.z = st.z == null ? st.dist : st.z + (st.dist - st.z) * (1 - Math.exp(-dt * 7));
  if (Math.abs(cam.fov - C.fov) > 0.01) { cam.fov = C.fov; cam.updateProjectionMatrix(); }
  cam.position.set(0, C.y, st.z); cam.lookAt(0, C.look, 0); R.world.position.y = C.wy;
  // 核心儀器：只在核心模式出現（進星圖時縮回去）
  st.kTo = core ? 1 : 0; st.k += (st.kTo - st.k) * (1 - Math.exp(-dt * (core ? 3.2 : 5)));
  const ak = st.k < 0.004 ? 0 : st.k; R.app.visible = ak > 0;
  if (ak > 0) {
    const br = 1 + (W3D.reduced ? 0 : 0.02 * Math.sin(t * TAU / 8));
    R.app.scale.setScalar(0.8 * Math.max(0.002, ak));           // 進星圖時整組收成一個點
    R.glass.scale.setScalar(br + st.pulse * 0.07); R.glass.material.opacity = (R.glass.material.userData.mmOp || 0.8) * ak;
    R.seed.rotation.set(t * 0.11 * slow, t * 0.17 * slow, 0); R.seed.scale.setScalar(1 + st.pulse * 0.22);
    R.seedMat.emissiveIntensity = (0.85 + st.pulse * 1.8 + (W3D.reduced ? 0 : 0.08 * Math.sin(t * 1.3))) * ak;
    R.glow.material.opacity = (0.26 + st.pulse * 0.5) * ak; R.lamp.intensity = (5 + st.pulse * 9) * ak; R.rim.scale.copy(R.glass.scale); R.rim.material.uniforms.uK.value = ak * (1 + st.pulse);
    R.rings[0].rotation.y += dt * 0.05 * slow; R.rings[1].rotation.x += dt * 0.16 * slow; R.rings[2].rotation.z -= dt * 0.23 * slow;
    R.inner.rotation.y = t * 0.12 * slow; R.inner.rotation.x = Math.sin(t * 0.3) * 0.2 * slow;
    st.pulse *= Math.pow(0.03, dt);
  }
  // 展品：從舊位置飛到新位置（核心 ↔ 星圖、換資料、剛進場），各自慢慢翻轉
  const tr = R.tr, moving = tr && tr.t < 1;
  if (moving) tr.t = Math.min(1, tr.t + dt / tr.dur);
  st.sk = (st.sk || 0) + ((core ? 0 : 1) - (st.sk || 0)) * (1 - Math.exp(-dt * 3.2));        // 0＝核心、1＝星圖：展品收成星星的程度
  const count = R.nodes.length, base = core ? clamp(0.31 - count * 0.0012, 0.17, 0.31) : clamp(0.36 - count * 0.001, 0.2, 0.36), specK = Math.max(0, 1 - st.sk * 1.25);
  st.base = st.base == null ? base : st.base + (base - st.base) * k;
  const P = R.pts ? R.pts.geometry.attributes.position : null, H = R.pts ? R.pts.geometry.attributes.aHi : null, V = R.pts ? R.pts.geometry.attributes.aVis : null;
  for (let i = 0; i < count; i++) {
    const n = R.nodes[i];
    if (tr) { const e = ease((tr.t * tr.dur - n.delay) / Math.max(0.2, tr.dur - 0.45)); n.pos.lerpVectors(n.from, n.to, e); n.k = n.k0 + (1 - n.k0) * e; }
    n.hi += ((R.st.hi === i ? 1 : 0) - n.hi) * (1 - Math.exp(-dt * 12));
    n.vis += ((core || !(n.when > R.tCut) ? 1 : 0) - n.vis) * (1 - Math.exp(-dt * 7));
    S.q.setFromAxisAngle(n.axis, t * n.spin * slow).multiply(n.quat);
    const sc = st.base * n.size * n.k * (1 + n.hi * 0.4) * (n.mat === 'film' ? 0.82 : 1) * specK;
    S.mat.compose(n.pos, S.q, S.s.setScalar(Math.max(1e-5, sc)));
    n.im.setMatrixAt(n.at, S.mat);
    if (P) { P.array[i * 3] = n.pos.x; P.array[i * 3 + 1] = n.pos.y; P.array[i * 3 + 2] = n.pos.z; H.array[i] = n.hi; V.array[i] = n.vis; }
  }
  for (let i = 0; i < R.meshes.length; i++) {
    const im = R.meshes[i];
    if (im.name === 'mm:spec:amber_leaf') { const src = R.meshes[i - 1]; im.instanceMatrix.array.set(src.instanceMatrix.array); }
    im.instanceMatrix.needsUpdate = true; im.visible = specK > 0.002;                 // 星圖裡展品整個收掉：少掉全部的穿透材質，也省電
  }
  if (tr && tr.t >= 1 && !R.trDone) { R.trDone = true; R.nodes.forEach((n) => { n.from.copy(n.to); n.k0 = 1; }); }
  R.stage.renderer.getDrawingBufferSize(S.size);
  const px = S.size.y / Math.max(1, R.host.clientHeight);
  if (R.pts) {
    P.needsUpdate = true; H.needsUpdate = true; V.needsUpdate = true;
    const u = R.pts.material.uniforms; u.uT.value = t; u.uScale.value = px * (core ? 270 : 250) * (st.base / 0.3); u.uGain.value += ((core ? 1 : 0.9) - u.uGain.value) * k; u.uStar.value = st.sk;
  }
  if (R.lines) {
    if (!R.trDone || R.linesDirty) { updateLinks(R); R.linesDirty = !R.trDone; }
    R.lines.material.opacity = 0.3 * st.sk * st.sk; R.lines.visible = st.sk > 0.02;                  // 記憶之間的關聯線退到很淡：主角是星系與軌道
  }
  // 星系、軌道線、行星與流星：只在星圖出現
  const deco = st.sk > 0.01; R.deco.visible = deco; R.sky.visible = deco;
  if (R.sysLines) { R.sysLines.visible = deco; R.sysLines.material.opacity = 0.95 * st.sk * st.sk; }
  if (R.orbDots) { R.orbDots.visible = deco; const u = R.orbDots.material.uniforms; u.uT.value = t; u.uScale.value = px * 6 * st.sk; }
  if (deco) {
    R.near.material.uniforms.uT.value = t; R.near.material.uniforms.uScale.value = px * 6;
    const gu = R.galaxy.material.uniforms; gu.uT.value = t; gu.uPx.value = px; gu.uK.value = st.sk * st.sk;
    R.galaxy.rotation.y = -t * 0.012 * slow;
    const hh = Math.tan(cam.fov * Math.PI / 360) * 12, hw = hh * cam.aspect;
    R.planets.forEach((sp, i) => { const d = sp.userData; sp.position.set(d.fx * hw, d.fy * hh + (W3D.reduced ? 0 : Math.sin(t * 0.13 + i * 2.1) * 0.06), -12); sp.scale.setScalar(d.sc * 1.5); sp.material.opacity = st.sk; });
    // 流星：每隔一陣子從上方斜斜劃過
    const M = R.meteor, mt = (t - R.meteorAt) / 1.05;
    if (mt >= 0 && mt <= 1 && !W3D.reduced) {
      const hh2 = Math.tan(cam.fov * Math.PI / 360) * 10, hw2 = hh2 * cam.aspect, e2 = mt * mt * (3 - 2 * mt), ax = -0.1 * hw2, ay = 0.86 * hh2, bx = 0.5 * hw2, by = 0.34 * hh2;
      M.position.set(ax + (bx - ax) * e2, ay + (by - ay) * e2, -10); M.rotation.z = Math.atan2(by - ay, bx - ax); M.scale.set(1.1 + Math.sin(mt * Math.PI) * 1.9, 1, 1); M.material.opacity = Math.sin(mt * Math.PI) * 0.95 * st.sk;
    } else { M.material.opacity = 0; if (mt > 1) R.meteorAt = t + 6 + (hash('m' + Math.floor(t)) % 600) / 100; }
  }
  frameOverlay(R, st.sk);
  R.inner.material.uniforms.uT.value = t; R.inner.material.uniforms.uScale.value = px * 6;
  R.far.material.uniforms.uT.value = t; R.far.material.uniforms.uScale.value = px * 6; R.far.rotation.y = t * 0.004 * slow;
  // 新記憶飛進核心
  if (st.fly) {
    const f = st.fly, kk = Math.min(1, (t - f.t0) / 1.6), e2 = ease(kk);
    R.flyMesh.position.set(f.from.x * (1 - e2), f.from.y * (1 - e2) + Math.sin(kk * Math.PI) * 0.6 + C.wy * e2, f.from.z * (1 - e2));
    R.flyMesh.rotation.set(t * 2.1, t * 1.4, 0); R.flyMesh.scale.setScalar(0.26 * (1 - e2 * 0.7));
    if (kk >= 1) { R.flyMesh.visible = false; st.fly = null; st.pulse = 1; }
  }
  govern(R, dt);
}
// 跑不動的時候（只在畫質設成「自動」時）：先降解析度，再關掉核心裡的光粒，最後退回輕量版
function govern(R, dt) {
  if (W3D.quality !== 'auto' || R.step >= 3 || document.hidden) return;
  R.gt = (R.gt || 0) + dt; R.gn = (R.gn || 0) + 1;
  if (R.gt < 2.5) return;
  const avg = R.gt / R.gn; R.gt = 0; R.gn = 0;
  if (!R.warm) { R.warm = true; return; }                        // 第一段包含編譯著色器，不算
  if (avg < 1 / 22) { R.bad = 0; return; }
  R.bad = (R.bad || 0) + 1; if (R.bad < 2) return;
  R.bad = 0; R.step++;
  if (R.step === 1) { R.stage.opts.resolution = 0.8; R.stage.resize(); }
  else if (R.step === 2) { R.stage.opts.resolution = 0.62; R.stage.resize(); R.inner.visible = false; }
  else setTimeout(() => toLite('slow'), 0);
}

/* ───────────────────────── 手勢（和舊版同一套規則） ───────────────────────── */
function nearest(R, cx, cy) {
  if (!R.nodes.length) return -1;
  const rect = R.host.getBoundingClientRect(), sx = rect.width / (R.host.clientWidth || rect.width), v = scratch().v;
  let best = -1, bd = 32 * sx;
  R.world.updateMatrixWorld();
  for (let i = 0; i < R.nodes.length; i++) {
    v.copy(R.nodes[i].pos).applyMatrix4(R.world.matrixWorld).project(R.stage.camera);
    if (v.z > 1) continue;
    const x = rect.left + (v.x * 0.5 + 0.5) * rect.width, y = rect.top + (-v.y * 0.5 + 0.5) * rect.height, d = Math.hypot(x - cx, y - cy) + (v.z > 0.9925 ? 6 * sx : 0);   // 後面的讓前面的
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}
function gestures(R) {
  const dom = R.host, st = R.st, ptrs = new Map();
  let pinch0 = 0, longT = 0;
  const hi = (i) => { st.hi = i; };
  const boost = () => { R.stage.fps = 0; clearTimeout(R.calmT); R.calmT = setTimeout(() => { if (rt === R) R.stage.fps = 30; }, 2600); };
  R.boost = boost;
  dom.addEventListener('pointerdown', (e) => {
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); boost();
    try { dom.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ }
    if (!st.touched) { st.touched = true; if (R.cb.first) R.cb.first(); }
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); R.drag = null; clearTimeout(longT); return; }
    R.drag = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now(), moved: false };
    const i = nearest(R, e.clientX, e.clientY);
    if (i >= 0) { hi(i); const id = R.nodes[i].id; longT = setTimeout(() => { if (R.drag && !R.drag.moved) { R.drag.long = true; if (R.cb.long) R.cb.long(id); } }, 520); }
  });
  dom.addEventListener('pointermove', (e) => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); boost();
    if (ptrs.size === 2 && pinch0) {
      const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y), k = d / pinch0;
      if (R.mode === 'core' && k > 1.45) { pinch0 = 0; if (R.cb.pinch) R.cb.pinch(); return; }
      st.dist = clamp(st.dist / Math.pow(k, 0.6), st.minD, st.maxD); pinch0 = d; return;
    }
    const d = R.drag; if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY;
    if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 6) { d.moved = true; clearTimeout(longT); if (st.hi >= 0) hi(-1); }
    st.ry += dx * 0.008; st.rx = clamp(st.rx + dy * 0.006, -1.1, 1.3); st.vy = dx * 0.1; st.vx = dy * 0.06; st.tilted = true;
  });
  const up = (e) => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId); clearTimeout(longT);
    if (ptrs.size) return;
    pinch0 = 0;
    const d = R.drag; if (!d) return; R.drag = null;
    const dt = performance.now() - d.t0, dx = e.clientX - d.x0, dy = e.clientY - d.y0;
    if (d.long) { hi(-1); return; }
    if (!d.moved) { const i = nearest(R, e.clientX, e.clientY); if (i >= 0) { hi(i); if (R.cb.pick) R.cb.pick(R.nodes[i].id); } else hi(-1); return; }
    if (R.mode === 'core' && dt < 280 && Math.abs(dx) > 110 && Math.abs(dy) < 50) { st.vy = 0; if (R.cb.flick) R.cb.flick(dx < 0 ? 1 : -1); }
  };
  dom.addEventListener('pointerup', up); dom.addEventListener('pointercancel', up);
  dom.addEventListener('wheel', (e) => {
    e.preventDefault(); boost();
    st.dist = clamp(st.dist * (1 + e.deltaY * 0.001), st.minD, st.maxD);
    if (R.mode === 'core' && st.dist <= st.minD + 0.01 && e.deltaY < 0 && R.cb.pinch) R.cb.pinch();
  }, { passive: false });
}

/* ───────────────────────── 掛上去／拿下來 ───────────────────────── */
function attach(R, el, mode, graph, cb) {
  const first = !R.mode, modeChanged = R.mode !== mode;
  if (R.host.parentNode !== el) { el.appendChild(R.host); R.st.touched = false; }      // 換了一個新的 #mstage＝頁面重畫過，提示文字也是新的
  R.cb = cb || {};
  R.sel = graph.sel || null;
  const shelfMode = mode === 'shelf';
  R.world.visible = !shelfMode; R.shelf.visible = shelfMode; R.host.style.pointerEvents = shelfMode ? 'none' : '';
  if (mode !== 'stars' && R.ov) { R.ov.remove(); R.ov = null; R.anchors = []; }
  if (shelfMode) {
    if (modeChanged) { R.mode = mode; R.shelfItems.forEach((it) => { it.s = 0; it.a = 0; }); }
    R.stage.resize(); R.stage.start(); R.stage.fps = 30;
    requestAnimationFrame(() => requestAnimationFrame(() => R.host.classList.add('on')));
    return;
  }
  if (modeChanged) {
    const fromShelf = R.mode === 'shelf';
    R.mode = mode; const st = R.st;
    if (fromShelf) { st.z = null; R.tr = null; R.nodes.forEach((n) => { n.k = 0; }); }       // 從展台回來：鏡頭直接就位，展品重新散開
    st.minD = mode === 'core' ? 6 : 4.2; st.maxD = mode === 'core' ? 10 : 14; st.dist = mode === 'core' ? 8.2 : 8.6; st.hi = -1; st.touched = false; st.tilted = false; st.vx = 0; st.vy = 0;
    if (mode === 'core') R.tCut = Infinity;
    if (first) { st.z = st.dist; st.k = mode === 'core' ? 0.2 : 0; const C = R.cam; if (mode !== 'core') { C.fov = 50; C.y = 0.2; C.look = 0.2; C.wy = 0.1; st.rx = 0.62; } }
  }
  const s2 = sig(graph);
  if (modeChanged || s2 !== R.sig) { R.trDone = false; setGraph(R, graph, mode, false); }
  R.stage.resize(); R.stage.start(); R.boost();
  // 佔位的光球：等真的畫出一幀再淡掉
  const fb = el.querySelector('.mm-fallback');
  requestAnimationFrame(() => requestAnimationFrame(() => {
    R.host.classList.add('on');
    if (fb) { fb.classList.add('out'); setTimeout(() => { if (fb.parentNode) fb.remove(); }, 700); }
  }));
}
function mount(el, mode, graph, cb) {
  const my = ++seq; clearTimeout(idleT);
  last = { el, mode, graph, cb };
  if (backend === 'lite') return mode === 'shelf' ? false : liteMount(my);
  if (rt) { try { attach(rt, el, mode, graph, cb); return 'async'; } catch (e) { console.warn('[MM3D]', e); return toLite('attach') && 'async'; } }
  if (!building) building = build(el).then((R) => { rt = R; backend = 'w3d'; building = null; return R; }, (e) => { building = null; throw e; });
  building.then((R) => {
    if (my !== seq || !last || !last.el.isConnected) { parkSoon(); return; }
    attach(R, last.el, last.mode, last.graph, last.cb);
  }).catch((e) => { console.warn('[MM3D] 改用輕量版：', e && e.message); if (backend !== 'lite') toLite('build'); });
  return 'async';
}
function parkSoon() { clearTimeout(idleT); idleT = setTimeout(destroy, IDLE_MS); }
function unmount() {
  seq++;
  if (backend === 'lite') { if (window.MM3DLite) window.MM3DLite.unmount(); return; }
  if (!rt) return;
  rt.stage.stop(); rt.host.classList.remove('on');
  if (rt.host.parentNode) rt.host.parentNode.removeChild(rt.host);
  parkSoon();
}
function destroy() {
  if (!rt) return;
  const R = rt; rt = null; clearTimeout(R.calmT);
  if (R.ov) { R.ov.remove(); R.ov = null; }
  try { clearLayer(R); R.stage.dispose(); } catch (e) { /* 略過 */ }
  if (R.host.parentNode) R.host.parentNode.removeChild(R.host);
}
function fly() {
  if (backend === 'lite') { if (window.MM3DLite) window.MM3DLite.fly(); return; }
  const R = rt; if (!R || R.mode !== 'core') return;
  R.flyMesh.visible = true; R.st.fly = { t0: R.stage.time, from: new T.Vector3(3.2, 3.6, 1.5) }; R.boost();
}

/* ───────────────────────── 退路：輕量版 ───────────────────────── */
function toLite(why) {
  backend = 'lite'; destroy();
  try { document.documentElement.setAttribute('data-mm3d', 'lite:' + why); } catch (e) { /* 略過 */ }
  if (last && last.el && last.el.isConnected) liteMount(seq);
  return true;
}
function liteMount(my) {
  if (last && last.mode === 'shelf') { const sh = last.el.closest && last.el.closest('.mm-shelf'); if (sh) sh.classList.add('no3d'); return false; }   // 輕量版沒有材質展台：收成只剩文字按鈕
  const go = () => {
    if (my !== seq || !last || !last.el.isConnected || !window.MM3DLite) return false;
    const ok = window.MM3DLite.mount(last.el, last.mode, last.graph, last.cb);
    if (ok) { const fb = last.el.querySelector('.mm-fallback'); if (fb) fb.remove(); }
    return ok;
  };
  if (window.MM3DLite) return go() ? true : false;
  import('./memory-3d-lite.js').then(go, (e) => console.warn('[MM3D] 輕量版也載不起來', e));
  return 'async';
}

window.MM3D = {
  mount, unmount, fly,
  get backend() { return backend; },
  /** 測試與除錯用：目前的場景 */
  get rt() { return rt; },
  /** 強制改用輕量版（測試退路用） */
  useLite() { toLite('forced'); }
};
window.dispatchEvent(new Event('mm3d-ready'));

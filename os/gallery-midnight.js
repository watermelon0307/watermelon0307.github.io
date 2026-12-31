/* 心象美術館 — 午夜序曲 MIDNIGHT OVERTURE（EXHIBITION 01，3D 重製 V2.0）
 * 大型光學玻璃裝置：中央一顆穩定的透明核心（切面十二面體），周圍 21 簇情緒晶體，外側三件光學構件
 * （愉悅度＝稜鏡、喚醒度＝透鏡、穩定度＝八面體），共 24 片各自獨立的光學玻璃。
 *   每片玻璃：自己的網格（W3D.geo.convex 以不規則平面切出六稜柱＋錐尖、倒角，每片 seed 不同）、
 *             自己的材質（W3D.mat.opticalGlass：透明／色散／磨砂／鍍膜，八種質感）、自己的動畫速率與相位。
 *   空間：Blender 建的古典立柱、扁圓拱與黑色鏡面石材展台＋環形玻璃基座（assets/models/gallery/*.glb，tools/blender/gallery/build.py），
 *         深藍黑牆面、拱門後的柔光壁龕、黑色鏡面地板（真實倒影）、體積光錐、地面焦散。
 * 數值連動（PART 05 午夜序曲欄）：
 *   愉悅度→展開幅度、色溫、折射；喚醒度→自轉速度、切面傾斜、星塵活動；穩定度→排列規律、動畫平滑、對稱。
 *   每一項情緒各有自己的形態參數（外展／下垂／傾斜／聚合／疊層／碎晶），分五段：<20 短小透明 … 80–100 大型＋次級晶簇（限制最大尺寸）。
 * 互動：點晶體（光學共鳴、聚焦、展覽牌）、長按單一情緒觀察、解構（爆炸）／聚合、拖曳光源（光錐與焦散跟著走）、
 *       滑動星塵（光粒軌跡）、透視、慢動作、凍結、情緒時間軸回放、聲音（WebAudio 合成，預設關）。
 * 只改呈現，不改數值。由 gallery-3d.js 的 mount() 呼叫 buildMidnight(K)，沿用共用的渲染器、相機、時間軸與匯出。
 */
import W3D from './w3d.js';

(function () {
  try {
    if (!document.querySelector('link[data-mid-css]')) {
      const l = document.createElement('link');
      l.rel = 'stylesheet'; l.href = 'gallery-midnight.css'; l.setAttribute('data-mid-css', '1');
      document.head.appendChild(l);
    }
  } catch (e) { /* 略過 */ }
})();

const PHI = (1 + Math.sqrt(5)) / 2, TAU = Math.PI * 2;
/* 晶體外形（單位空間：軸沿 +Y，y∈[-1,1]；sides 側面數、zr 截面扁度、taper 向尖端收斂、tip 錐尖面數、tipE 錐面的法線仰角、b 倒角） */
const SHAPE = {
  fin: { sides: 6, zr: 0.8, taper: 0.06, tip: 3, tipE: 0.98, b: 0.045 },
  sharp: { sides: 4, zr: 0.66, taper: 0.14, tip: 4, tipE: 0.88, b: 0.022 },
  round: { sides: 8, zr: 0.95, taper: 0.03, tip: 5, tipE: 1.28, b: 0.12 },
  shard: { sides: 4, zr: 0.32, taper: 0.09, tip: 2, tipE: 0.98, b: 0.03 },
  prism: { sides: 3, zr: 1, taper: 0, tip: 0, tipE: 0, b: 0.06, ys: 1 },
  lens: { lens: true, ys: 0.42 },
  octa: { octa: true, ys: 1 }
};
// 每一項情緒的藝術形態參數（PART 03 藝術形態、PART 05 午夜序曲欄）。o 外展、d 下垂、u 上揚、t 切面傾斜、p 向中心聚合、
// c 色溫（負＝冷、正＝暖）、w 寬度、s 對稱、sh 外形、sp 分岔碎晶、stack 疊層、squash 壓縮、asym 不對稱、ior 折射加成
const P = [
  { o: 1, d: 0, u: 0.25, t: 0.2, p: 0, c: 1, w: 1, s: 0, sh: 'fin', sp: 0, ior: 0.1 },         // 喜悅 晶體外展
  { o: 0, d: 1, u: 0, t: 0.1, p: 0, c: -1, w: 1.1, s: 0, sh: 'fin', sp: 0 },                  // 悲傷 藍晶下垂
  { o: 0.3, d: 0, u: 0, t: 1, p: 0, c: 0, w: 0.7, s: 0, sh: 'sharp', sp: 0 },                 // 憤怒 銳利切面
  { o: 0.8, d: 0, u: 0, t: 0.3, p: 0, c: 0, w: 0.6, s: 0, sh: 'shard', sp: 1 },               // 驚訝 碎晶分散
  { o: 0, d: 0, u: 0, t: 0, p: 0, c: 0, w: 1.05, s: 1, sh: 'round', sp: 0 },                  // 平靜 規律排列
  { o: 0.9, d: 0, u: 0, t: 0.1, p: 0, c: 0, w: 0.6, s: 0, sh: 'shard', sp: 0.6 },             // 分享意願 晶枝伸展
  { o: 0.2, d: 0, u: 0, t: 0.7, p: 0, c: 0, w: 0.8, s: 0, sh: 'fin', sp: 0 },                 // 交流意願 結晶共鳴
  { o: 0, d: 0, u: 0, t: 0.2, p: 0.4, c: 0, w: 1, s: 0.4, sh: 'fin', sp: 0 },                 // 信任 晶簇相連
  { o: 0, d: 0, u: 0, t: 0.1, p: 0, c: 0, w: 0.9, s: 0, sh: 'fin', sp: 0, stack: 1 },         // 熟悉度 晶體沉積
  { o: 0, d: 0, u: 0, t: 0, p: 0, c: 0, w: 1.2, s: 0, sh: 'round', sp: 0 },                   // 安全感 透明包層
  { o: 0, d: 0, u: 1, t: 0, p: 0, c: 0, w: 0.9, s: 0, sh: 'fin', sp: 0 },                     // 自信 晶柱生長
  { o: 0, d: 0, u: 0, t: 0.8, p: 0, c: 0, w: 0.8, s: 0, sh: 'sharp', sp: 0 },                 // 焦慮 切面交疊
  { o: 0, d: 0, u: 0, t: 0, p: 0, c: 0, w: 0.8, s: 0, sh: 'fin', sp: 0, stack: 0.6, squash: 0.7 }, // 壓力 結晶密集
  { o: 0.5, d: 0, u: 0, t: 0.3, p: 0, c: 0, w: 0.7, s: 0, sh: 'shard', sp: 0.8 },             // 好奇 晶枝分岔
  { o: 0, d: 0, u: 0, t: 0.2, p: 0.6, c: -0.3, w: 0.9, s: 0.5, sh: 'sharp', sp: 0 },          // 反思 多重折射
  { o: 0, d: 0, u: 0, t: 0, p: 1, c: 0, w: 0.9, s: 0, sh: 'fin', sp: 0 },                     // 專注 核心聚光
  { o: 0.2, d: 0, u: 0, t: 0.6, p: 0, c: 0.6, w: 1, s: 0, sh: 'shard', sp: 0, asym: 1 },      // 創作靈感 虹彩晶簇
  { o: 0, d: 0.7, u: 0, t: 0, p: 0, c: -0.4, w: 1.1, s: 0, sh: 'round', sp: 0, fog: 1 },      // 疲倦 霧面結晶
  { o: 0.4, d: 0, u: 0.6, t: 0.4, p: 0, c: 0.3, w: 0.9, s: 0, sh: 'fin', sp: 0 },             // 活力 星芒擴散
  { o: 0, d: 0.3, u: 0, t: 0, p: 0, c: -0.5, w: 1, s: 0, sh: 'round', sp: 0, fog: 1 },        // 睡意 晶體霧化
  { o: 0, d: 0, u: 0, t: 0, p: 0, c: 0.3, w: 1.25, s: 0.8, sh: 'round', sp: 0 }               // 滿足感 圓潤晶面
];
// 展覽牌上的一句話：這一項在裝置上長成什麼樣子
const FORM_TXT = [
  '晶體向外舒展，折射隨之增加。', '藍色晶體向下垂落，色澤轉冷。', '切面銳利，角度尖銳。', '晶體碎裂成分散的小片。', '晶體整齊排列，緩慢對稱。',
  '晶枝向外伸展。', '晶體之間產生共鳴。', '晶簇彼此相連。', '晶體一層層沉積。', '透明包層將核心包住。', '晶柱向上生長。',
  '切面彼此交疊。', '結晶密集而壓縮。', '晶枝分岔，探索四方。', '多重折射，光路反覆。', '全部向核心聚合，光聚在中央。',
  '虹彩晶簇，形成不對稱的新結構。', '結晶蒙上一層霧面。', '星芒向外擴散。', '晶體逐漸霧化。', '晶面圓潤飽滿。',
  '稜鏡：折射的色溫與展開的幅度。', '透鏡：旋轉的速度、切面的角度與星塵的活動。', '八面體：結晶的對稱與運動的規律。'
];
const BAND = ['初現', '成形', '漸盛', '豐盈', '滿溢'];
const FINISH = {
  clear: { name: '透明水晶', tint: '#E6EEFF', rough: 0.012 },
  frost: { name: '磨砂冰晶', tint: '#DCE8FF', rough: 0.42 },
  smoke: { name: '煙霧玻璃', tint: '#7E8496', rough: 0.16 },
  iris: { name: '虹彩玻璃', tint: '#F4F0FF', rough: 0.012, coat: 1 },
  champagne: { name: '香檳玻璃', tint: '#E8D1A4', rough: 0.02 },
  sapphire: { name: '藍寶石玻璃', tint: '#3A63D8', rough: 0.02 },
  amber: { name: '琥珀玻璃', tint: '#D9902F', rough: 0.02 },
  black: { name: '黑玻璃', tint: '#0A0C14', rough: 0.05 }
};
const GLASS_TYPE = { clear: 'clear', disp: 'dispersive', frost: 'frosted', coat: 'coated' };
const GROUP_TYPE = { basic: 'clear', social: 'disp', mind: 'frost', think: 'coat', life: 'clear', axis: 'coat' };
const PACE = { calm: 0.6, normal: 1, fast: 1.6 };
const TIER = (v) => (v < 20 ? 0 : v < 40 ? 1 : v < 60 ? 2 : v < 80 ? 3 : 4);
const hash1 = (n) => { const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };
const SM = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const pad = (n) => (n < 10 ? '0' : '') + n;
function mulberry(seed) { let a = (seed * 2654435761) >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* 一片玻璃的網格：用平面切出不規則的凸多面體（單位空間），平面著色＋倒角 */
function crystalGeo(seed, S) {
  const r = mulberry(seed), planes = [];
  if (S.octa) {
    for (let a = 0; a < 8; a++) planes.push({ n: [a & 1 ? 1 : -1, a & 2 ? 1 : -1, a & 4 ? 1 : -1], d: 0.6 * (0.94 + r() * 0.12) });
    return W3D.geo.convex(planes, 0.028);
  }
  if (S.lens) {
    for (let i = 0; i < 12; i++) { const a = ((i + (r() - 0.5) * 0.25) / 12) * TAU; planes.push({ n: [Math.cos(a), 0, Math.sin(a)], d: 1 * (0.94 + r() * 0.08) }); }
    const E = 1.31;
    for (let j = 0; j < 6; j++) {
      const b = ((j + (r() - 0.5) * 0.3) / 6) * TAU;
      planes.push({ n: [Math.cos(b) * Math.cos(E), Math.sin(E), Math.sin(b) * Math.cos(E)], d: Math.sin(E) * 0.3 });
      planes.push({ n: [Math.cos(b + 0.5) * Math.cos(E), -Math.sin(E), Math.sin(b + 0.5) * Math.cos(E)], d: Math.sin(E) * 0.3 });
    }
    return W3D.geo.convex(planes, 0.03);
  }
  const phi = r() * TAU, n = S.sides, sup = (a) => Math.hypot(Math.cos(a), S.zr * Math.sin(a));
  for (let i = 0; i < n; i++) {
    const a = phi + ((i + (r() - 0.5) * 0.4) / n) * TAU;
    planes.push({ n: [Math.cos(a), S.taper + (r() - 0.5) * 0.03, Math.sin(a)], d: sup(a) * (0.9 + r() * 0.2) });
  }
  const tipY = 0.92 + (r() - 0.5) * 0.08, ph2 = r() * TAU;
  if (S.tip) {
    for (let j = 0; j < S.tip; j++) {
      const b = ph2 + ((j + (r() - 0.5) * 0.3) / S.tip) * TAU, E = S.tipE * (1 + (r() - 0.5) * 0.14);
      planes.push({ n: [Math.cos(b) * Math.cos(E), Math.sin(E), Math.sin(b) * Math.cos(E)], d: Math.sin(E) * tipY * (1 + (r() - 0.5) * 0.05) });
    }
  } else planes.push({ n: [(r() - 0.5) * 0.2, 1, (r() - 0.5) * 0.2], d: 0.92 });
  const nb = 2 + ((r() * 2) | 0), ph3 = r() * TAU;     // 底部：像從母岩折斷的斜面
  for (let j = 0; j < nb; j++) {
    const b = ph3 + ((j + (r() - 0.5) * 0.4) / nb) * TAU, E = 0.9 + r() * 0.4;
    planes.push({ n: [Math.cos(b) * Math.cos(E), -Math.sin(E), Math.sin(b) * Math.cos(E)], d: Math.sin(E) * (0.86 + r() * 0.1) });
  }
  return W3D.geo.convex(planes, S.b);
}

export function buildMidnight(K) {
  const { T, r, scene, cam, world, items, el, state, cb, opts, REDUCE, fib, dustGeo, DUST, rayAt, defs, lights } = K;
  const UP = new T.Vector3(0, 1, 0), V = new T.Vector3(), V2 = new T.Vector3(), Q = new T.Quaternion(), Q2 = new T.Quaternion();
  const vals = () => K.vals();
  const shadows = !!(W3D.Q && W3D.Q.shadows);
  const dens = () => (W3D.Q && W3D.Q.density != null ? W3D.Q.density : 1);
  state.glass = state.glass || 'auto';
  state.finish = state.finish || 'clear';
  state.form = state.form || 'radial';
  state.pace = state.pace || 'normal';
  state.iso = state.iso == null ? -1 : state.iso;
  state.pulse = new Array(24).fill(0);
  let focus = -1, tA = 0, alive = true;
  const disp = [];                          // 要在 stop() 時釋放的東西

  // 釋放材質連同它的貼圖（引擎做的材質標了 w3dKeep，gallery-3d 的 disposeTree 不會碰，要自己釋放，否則每次進出展館貼圖會累加）
  const killMat = (m) => { if (!m) return; try { for (const k in m) { const v = m[k]; if (v && v.isTexture) v.dispose(); } m.dispose(); } catch (e) { /* 略過 */ } };
  /* ───────── 環境與燈光 ───────── */
  // The atelier synchronously assigns either the built-in reflection map or
  // the user's lighting on attach. Only a standalone viewer needs this map.
  if (!window.IG3D?.__atl) {
    try { const e2 = W3D.env('gallery', r); if (e2) scene.environment = e2; } catch (e) { /* 沿用 gallery-3d 的環境 */ }
  }
  scene.environmentIntensity = 0.72;
  scene.fog = new T.Fog(new T.Color('#050A16'), 12, 28);
  if (lights) {
    lights.key.intensity = 1.35; lights.key.position.set(3.2, 5.5, 4.2);
    lights.rim.color.set('#9C93D8'); lights.rim.intensity = 1.9; lights.rim.position.set(-5, 2.2, -3.5);
    lights.amb.intensity = 0.05;
  }
  // 逆光：晶簇後上方一道冷白，讓每片玻璃的邊緣有亮線
  const back = new T.DirectionalLight('#DCE8FF', 2.6); back.position.set(2.2, 4.2, -5.5); scene.add(back);
  const warmBack = new T.DirectionalLight('#FFD9A0', 0.9); warmBack.position.set(-3.5, 1.5, -4.5); scene.add(warmBack);

  /* ───────── 空間：牆、壁龕、立柱、拱門、展台 ───────── */
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512;
  const cx = cv.getContext('2d');
  const g1 = cx.createLinearGradient(0, 0, 0, 512);
  g1.addColorStop(0, '#010208'); g1.addColorStop(0.5, '#050B1C'); g1.addColorStop(1, '#070F26');
  cx.fillStyle = g1; cx.fillRect(0, 0, 1024, 512);
  const g2 = cx.createRadialGradient(512, 300, 10, 512, 300, 360);
  g2.addColorStop(0, 'rgba(52,80,150,.2)'); g2.addColorStop(1, 'rgba(60,92,170,0)');
  cx.fillStyle = g2; cx.fillRect(0, 0, 1024, 512);
  cx.strokeStyle = 'rgba(140,170,235,.07)'; cx.lineWidth = 1.5;                       // 牆板接縫
  for (let x = 32; x < 1024; x += 64) { cx.beginPath(); cx.moveTo(x, 0); cx.lineTo(x, 512); cx.stroke(); }
  cx.strokeStyle = 'rgba(140,170,235,.05)'; for (let y = 90; y < 512; y += 130) { cx.beginPath(); cx.moveTo(0, y); cx.lineTo(1024, y); cx.stroke(); }
  const wallTex = new T.CanvasTexture(cv); wallTex.colorSpace = T.SRGBColorSpace; disp.push(wallTex);
  const wall = new T.Mesh(new T.PlaneGeometry(56, 28), new T.MeshStandardMaterial({ map: wallTex, roughness: 0.94, metalness: 0 }));
  wall.position.set(0, 5.5, -8.2); scene.add(wall); disp.push(wall.geometry, wall.material);
  // 拱門後的壁龕：拱形的冷藍柔光（由下往上漸暗，邊緣羽化）
  const nc = document.createElement('canvas'); nc.width = 256; nc.height = 320;
  const nx = nc.getContext('2d');
  nx.filter = 'blur(10px)';
  const ng = nx.createLinearGradient(0, 320, 0, 0);
  ng.addColorStop(0, 'rgba(58,92,176,.85)'); ng.addColorStop(0.5, 'rgba(26,44,104,.7)'); ng.addColorStop(1, 'rgba(8,14,40,.35)');
  nx.fillStyle = ng; nx.beginPath(); nx.moveTo(30, 320); nx.lineTo(30, 150); nx.ellipse(128, 150, 98, 110, 0, Math.PI, 0); nx.lineTo(226, 320); nx.closePath(); nx.fill();
  const nicheTex = new T.CanvasTexture(nc); nicheTex.colorSpace = T.SRGBColorSpace; disp.push(nicheTex);
  const niche = new T.Mesh(new T.PlaneGeometry(6.4, 8), new T.MeshBasicMaterial({ map: nicheTex, transparent: true, depthWrite: false, toneMapped: false, opacity: 0.4 }));
  niche.position.set(0, 1.5, -8.1); niche.userData.noReflect = true; scene.add(niche); disp.push(niche.geometry, niche.material);
  // 天花的細長燈槽（很淡），讓牆面有高度感
  const slot = new T.Mesh(new T.BoxGeometry(18, 0.04, 0.05), new T.MeshBasicMaterial({ color: new T.Color('#CFE3FF'), transparent: true, opacity: 0.4 }));
  slot.position.set(0, 7.4, -6.2); slot.userData.noReflect = true; scene.add(slot); disp.push(slot.geometry, slot.material);

  // 晨光：牆面泛起冷藍的亮，光錐與壁龕轉暖（日夜鈕在這一館也看得出差異）
  const dawn = new T.Mesh(new T.PlaneGeometry(56, 28), new T.MeshBasicMaterial({ color: new T.Color('#7C9CD8'), transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }));
  dawn.position.set(0, 5.5, -8.1); dawn.userData.noReflect = true; dawn.userData.noPick = true; scene.add(dawn); disp.push(dawn.geometry, dawn.material);
  let dayT = state.day ? 1 : 0, dayK = dayT;
  const FLOOR_Y = -2.05;
  const floor = W3D.fx.mirrorFloor(30, { shape: 'circle', strength: 0.62, blur: 0.22, polish: 0.95, color: '#030409' });
  floor.position.y = FLOOR_Y; scene.add(floor);

  // 展台周圍地面的一圈冷光（讓展台落在地上，也讓鏡面地板有東西可以反射）
  const pc = document.createElement('canvas'); pc.width = pc.height = 256;
  const px = pc.getContext('2d'), pg = px.createRadialGradient(128, 128, 20, 128, 128, 128);
  pg.addColorStop(0, 'rgba(110,150,235,.5)'); pg.addColorStop(0.45, 'rgba(60,92,190,.2)'); pg.addColorStop(1, 'rgba(40,60,140,0)');
  px.fillStyle = pg; px.fillRect(0, 0, 256, 256);
  const poolTex = new T.CanvasTexture(pc); poolTex.colorSpace = T.SRGBColorSpace; disp.push(poolTex);
  const pool = new T.Mesh(new T.PlaneGeometry(10, 10), new T.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false, opacity: 0.34 }));
  pool.rotation.x = -Math.PI / 2; pool.position.y = FLOOR_Y + 0.004; pool.userData.noReflect = true; pool.userData.noPick = true; scene.add(pool); disp.push(pool.geometry, pool.material);

  // Blender 建的模型：載入後依材質名稱換成引擎材質（畫質切換時重套）
  const MAT = {
    plaster: () => W3D.mat.plaster({ color: '#1A2744', roughness: 0.55 }),
    silver: () => W3D.mat.silver({ polish: 0.9 }),
    blackStone: () => W3D.mat.blackStone({ polish: 0.93, color: '#05070D' }),
    opticalGlass: () => W3D.mat.opticalGlass({ variant: 'clear', tint: '#CFE2FF', thickness: 0.3, ior: 1.58 })
  };
  const modelRoots = [], modelMats = new Map(), hallRoots = [];
  let stageOn = true;      // 美化工坊換成別的背景時，午夜序曲自己的牆、立柱、拱門讓位
  function dressModel(root) {
    root.traverse((o) => {
      if (!o.isMesh) return;
      if (o.userData.matName == null) o.userData.matName = (o.material && o.material.name) || '';
      const k = (o.userData.matName || '').split('_')[0], f = MAT[k];
      if (f) {
        if (!modelMats.has(k)) modelMats.set(k, f());
        o.material = modelMats.get(k);
      }
      o.castShadow = false; o.receiveShadow = true; o.userData.noPick = true;
    });
  }
  function redressModels() {
    modelMats.forEach((m) => { try { m.dispose(); } catch (e) { /* 略過 */ } }); modelMats.clear();
    modelRoots.forEach(dressModel);
  }
  // 展台放在 scene（不跟著作品傾斜）；另做一個看不見的圓柱放進 world，讓美化工坊換展台時能一起把它隱藏
  const WY = -0.1;                                   // 作品中心高度
  world.position.y = WY;
  const plinthG = new T.Group(); plinthG.position.y = FLOOR_Y; scene.add(plinthG);
  const plinthProxy = new T.Mesh(new T.CylinderGeometry(1.5, 1.5, 0.36, 8), new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  plinthProxy.position.y = FLOOR_Y + 0.18 - WY; plinthProxy.userData.noPick = true; plinthProxy.frustumCulled = false;
  let proxyVis = true;
  Object.defineProperty(plinthProxy, 'visible', { get() { return proxyVis; }, set(v) { proxyVis = !!v; plinthG.visible = proxyVis; }, configurable: true });
  world.add(plinthProxy);
  disp.push(plinthProxy.geometry, plinthProxy.material);
  let plinthOk = false;
  const base = (u) => '../assets/models/gallery/' + u + '.glb';
  function fallbackPlinth() {
    if (plinthOk || !alive) return; plinthOk = true;
    const m = new T.Mesh(new T.CylinderGeometry(1.7, 1.86, 0.36, 96), W3D.mat.blackStone({ polish: 0.9 }));
    m.position.y = 0.18; plinthG.add(m); disp.push(m.geometry, m.material);
    const ring = new T.Mesh(new T.TorusGeometry(1.32, 0.05, 16, 128), W3D.mat.opticalGlass({ variant: 'clear', tint: '#CFE2FF', thickness: 0.2 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.4; plinthG.add(ring); disp.push(ring.geometry, ring.material);
  }
  W3D.assets.model(base('plinth')).then((m) => { if (!alive) return; plinthOk = true; dressModel(m); modelRoots.push(m); plinthG.add(m); }, fallbackPlinth);
  W3D.assets.model(base('hall_pillar')).then((m0) => {
    if (!alive) return;
    // 一列古典立柱（寬 5.8 一跨）：近的一對框住作品，遠的往兩側退
    [[-2.9, -5.4, 1], [2.9, -5.4, 1], [-8.7, -6.4, 1.06], [8.7, -6.4, 1.06]].forEach(([x, z, s]) => {
      const m = m0.clone(true); m.position.set(x, FLOOR_Y, z); m.scale.setScalar(s); dressModel(m); modelRoots.push(m); hallRoots.push(m); m.visible = stageOn; scene.add(m);
    });
  }).catch(() => {});
  W3D.assets.model(base('hall_arch')).then((m0) => {
    if (!alive) return;
    const H = 4.4;
    [[0, -5.4, 1], [-5.8, -6.4, 1.03], [5.8, -6.4, 1.03]].forEach(([x, z, s]) => {
      const m = m0.clone(true); m.position.set(x, FLOOR_Y + H * s, z); m.scale.setScalar(s); dressModel(m); modelRoots.push(m); hallRoots.push(m); m.visible = stageOn; scene.add(m);
    });
  }).catch(() => {});

  /* ───────── 光：聚光燈（焦散投影）、體積光錐、展台上的焦散 ───────── */
  const spot = new T.SpotLight('#ffffff', 80, 34, 0.5, 0.7, 1.2);
  spot.position.set(1.6, 6.6, 3.8); spot.target.position.set(0, -0.3, 0);
  spot.castShadow = shadows; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -0.0006;
  scene.add(spot, spot.target);
  let caustic = null;
  try { caustic = W3D.fx.caustics(spot, { color: '#bfe3ff', speed: 0.35, scale: 3.4, intensity: 0.85 }); } catch (e) { caustic = null; }
  if (caustic && caustic.dispose) disp.push({ dispose: caustic.dispose });
  let shaft = null;
  try {
    shaft = W3D.fx.lightShaft({ length: 9, radius: 2.4, top: 0.1, color: '#CFE0FF', intensity: 0.07 });
    scene.add(shaft); disp.push(shaft.geometry, shaft.material);
  } catch (e) { shaft = null; }
  let floorCaustic = null;
  try {
    floorCaustic = W3D.fx.caustics(3.3, { color: '#9CC4FF', speed: 0.25, scale: 2.4, intensity: 0.15, radial: true });
    floorCaustic.position.y = PL_TOP_Y();
    scene.add(floorCaustic); disp.push(floorCaustic.geometry, floorCaustic.material);
  } catch (e) { floorCaustic = null; }
  function PL_TOP_Y() { return FLOOR_Y + 0.42; }

  // 玻璃要「透」：整體近乎無色，色相只留在邊緣、折射與厚度吸收；邊緣有一圈細亮的菲涅耳線，切面各自反光
  const calm = (c, sat, lit) => { const h = {}; c.getHSL(h); return c.setHSL(h.h, Math.min(h.s, sat), lit); };
  const RIM = { clear: [0, '#CFE2FF', 0.62], dispersive: [1, '#FFFFFF', 0.56], frosted: [2, '#E8F0FF', 0.4], coated: [3, '#FFFFFF', 0.56] };
  function styleGlass(m, t, finish) {
    const U = m.userData.glass;
    if (U) { U.uGBody.value *= finish === 'black' ? 0.12 : t === 'frosted' ? 0.75 : 0.5; if (U.uGThru) U.uGThru.value *= 0.75; }
    m.envMapIntensity = finish === 'black' ? 2.6 : 2.0;
    const cheapM = !m.transmission, R0 = RIM[t] || RIM.clear;
    const RU = { uRimC: { value: new T.Color(R0[1]) }, uRimK: { value: R0[2] * (finish === 'black' ? 0.75 : 1) }, uRimMode: { value: R0[0] }, uRimA: { value: cheapM ? 1 : 0 } };
    m.userData.rim = RU;
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh, rr) => {
      if (prev) prev.call(m, sh, rr);
      Object.assign(sh.uniforms, RU);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uRimC; uniform float uRimK; uniform float uRimMode; uniform float uRimA;')
        .replace('#include <opaque_fragment>', `{
          float rNV = clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 );
          float rE = pow( 1.0 - rNV, 2.3 ), rF = pow( 1.0 - rNV, 0.9 );
          vec3 rc = uRimC;
          if ( uRimMode > 0.5 && uRimMode < 1.5 ) rc = 0.55 + 0.45 * cos( 6.2831 * ( rNV * 1.6 + vec3( 0.0, 0.33, 0.67 ) ) );
          else if ( uRimMode > 1.5 && uRimMode < 2.5 ) rc = vec3( 0.86, 0.92, 1.0 );
          else if ( uRimMode > 2.5 ) rc = mix( vec3( 0.95, 0.78, 0.42 ), vec3( 0.55, 0.5, 1.0 ), rNV );
          outgoingLight += rc * ( rE * uRimK + ( uRimMode > 1.5 && uRimMode < 2.5 ? rF * 0.1 : 0.0 ) );
          diffuseColor.a = min( 1.0, diffuseColor.a + rE * uRimA * 0.55 );
        }
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'mid-glass-' + (cheapM ? 'c' : 't');
  }
  /* ───────── 中央核心：十二面體的透明玻璃＋內部的小寶石 ───────── */
  const dodeca = [[0, 1, PHI], [0, 1, -PHI], [0, -1, PHI], [0, -1, -PHI], [1, PHI, 0], [1, -PHI, 0], [-1, PHI, 0], [-1, -PHI, 0], [PHI, 0, 1], [PHI, 0, -1], [-PHI, 0, 1], [-PHI, 0, -1]]
    .map((p) => { const n = new T.Vector3(p[0], p[1], p[2]).normalize(); return { n: [n.x, n.y, n.z], d: 0.3 }; });
  const coreGeo = W3D.geo.convex(dodeca, 0.014);
  const mkCore = () => { const m = W3D.mat.opticalGlass({ variant: 'coated', tint: '#E2EFFF', coatingThickness: 380, thickness: 0.5, ior: 1.6 }); styleGlass(m, 'coated', 'clear'); return m; };
  const mkHalo = () => { const m = W3D.mat.opticalGlass({ variant: 'clear', tint: '#CFE0FF', thickness: 0.3, ior: 1.58 }); styleGlass(m, 'clear', 'clear'); return m; };
  let coreMat = mkCore();
  const core = new T.Mesh(coreGeo, coreMat); world.add(core);
  const gem = new T.Mesh(new T.IcosahedronGeometry(0.1, 1), new T.MeshBasicMaterial({ color: new T.Color('#EAF5FF'), toneMapped: false }));
  world.add(gem); disp.push(coreGeo, gem.geometry, gem.material);

  /* ───────── 24 片玻璃 ───────── */
  function glassFor(i) {
    const grp = i >= 21 ? 'axis' : defs[i].g;
    const t = state.glass !== 'auto' && GLASS_TYPE[state.glass] ? GLASS_TYPE[state.glass] : GROUP_TYPE[grp];
    const F = FINISH[state.finish] || FINISH.clear;
    const base0 = new T.Color(F.tint);
    const em = calm(new T.Color(i >= 21 ? (i === 21 ? '#E8D1A4' : i === 22 ? '#95B9E7' : '#CBD5E5') : defs[i].c), 0.5, 0.68);
    const tint = base0.clone().lerp(em, state.finish === 'black' ? 0.06 : state.finish === 'clear' || state.finish === 'frost' ? 0.24 : 0.12);
    const m = W3D.mat.opticalGlass({
      variant: t, tint, roughness: F.rough, coating: F.coat, ior: 1.54 + (i % 4) * 0.03, thickness: 0.9 + (i % 3) * 0.25
    });
    m.userData.glassT = t; m.userData.finish = state.finish; m.userData.baseIor = m.ior || 1.6;
    styleGlass(m, t, state.finish);
    return { m, base: tint.clone(), em };
  }
  items.length = 0;
  const shapeOf = (i) => (i === 21 ? SHAPE.prism : i === 22 ? SHAPE.lens : i === 23 ? SHAPE.octa : SHAPE[P[i].sh] || SHAPE.fin);
  for (let i = 0; i < 24; i++) {
    const isAxis = i >= 21, S = shapeOf(i);
    const geo = crystalGeo(4100 + i * 37 + ((K.seed ? K.seed() : 0) % 9973) * 101, S);
    const g = glassFor(i);
    const group = new T.Group(); world.add(group);
    const body = new T.Group(); group.add(body);
    const mesh = new T.Mesh(geo, g.m); mesh.userData.idx = i; body.add(mesh);
    const sec = [], secW = [];
    if (!isAxis) {
      for (let k = 0; k < 3; k++) {
        const w = new T.Group(); group.add(w);
        const s2 = new T.Mesh(geo, g.m); s2.userData.idx = i; s2.visible = false; w.add(s2); sec.push(s2); secW.push(w);
      }
    }
    items.push({
      idx: i, obj: group, body, mesh, edges: null, mats: [g.m], sec, secW, target: new T.Vector3(), len: 1, off: 0, wob: hash1(i + 1) * 6,
      cu: { dir: new T.Vector3(0, 1, 0), len: 0.5, wid: 0.4, th: 0.2, R: 0.6 },
      tg: { dir: new T.Vector3(0, 1, 0), len: 0.5, wid: 0.4, th: 0.2, R: 0.6, tier: 0, cool: 0, sp: 0, stack: 0, x: 0 },
      exp: 0, dim: 1, foc: 0, res: 0, phi: hash1(i + 1) * Math.PI * 2, rate: 0.75 + hash1(i * 7 + 3) * 0.6, base: g.base, em: g.em,
      P: isAxis ? null : P[i], iAxis: isAxis, geo, S
    });
    disp.push(geo);
  }

  /* ───────── 外圍細碎水晶（一個 InstancedMesh，一次畫完） ───────── */
  const HALO_N = 72;
  const haloGeo = crystalGeo(9001, SHAPE.shard);
  let haloMat = mkHalo();
  const halo = new T.InstancedMesh(haloGeo, haloMat, HALO_N);
  halo.frustumCulled = false; halo.userData.noPick = true; halo.count = Math.max(24, Math.round(HALO_N * dens()));
  world.add(halo); disp.push(haloGeo);
  const hp = [];
  for (let i = 0; i < HALO_N; i++) hp.push({ a: hash1(i * 5 + 1) * TAU, r: 2.3 + hash1(i * 5 + 2) * 1.1, y: (hash1(i * 5 + 3) - 0.5) * 2.6, s: 0.04 + hash1(i * 5 + 4) * 0.075, w: (0.3 + hash1(i * 5 + 5)) * (i % 2 ? 1 : -1), sp: hash1(i * 5 + 6) * TAU });
  const hm = new T.Matrix4(), hq = new T.Quaternion(), he = new T.Euler(), hs = new T.Vector3(), hv = new T.Vector3();
  function haloTick(stab, aro, ex) {
    const jit = 1 - stab;
    for (let i = 0; i < halo.count; i++) {
      const p = hp[i], a = p.a + tA * (0.03 + aro * 0.1) * p.w, rr = (p.r + ex * 0.9) * (1 + 0.1 * Math.sin(tA * 0.4 + p.sp) * (0.3 + jit));
      hv.set(Math.cos(a) * rr, p.y + Math.sin(tA * 0.25 + p.sp) * 0.15 * (0.4 + jit), Math.sin(a) * rr);
      he.set(tA * 0.4 * p.w + p.sp, a + tA * 0.2, p.sp * 2); hq.setFromEuler(he);
      const sc = p.s * (1 + 0.15 * Math.sin(tA + p.sp * 3)); hs.set(sc * 0.5, sc * 1.25, sc * 0.5);
      hm.compose(hv, hq, hs); halo.setMatrixAt(i, hm);
    }
    halo.instanceMatrix.needsUpdate = true;
  }

  /* ───────── 星塵與光粒軌跡 ───────── */
  const dust = new T.Points(dustGeo(150, 1.8, 4.8, 11), new T.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uSize: { value: 22 * r.getPixelRatio() }, uSpeed: { value: 1 }, uC: { value: new T.Color('#E2EFFF') } },
    ...DUST, transparent: true, depthWrite: false, blending: T.AdditiveBlending
  }));
  dust.userData.noReflect = true; scene.add(dust);
  const TR = 140, trPos = new Float32Array(TR * 3), trA = new Float32Array(TR);
  let trHead = 0;
  const trGeo = new T.BufferGeometry();
  trGeo.setAttribute('position', new T.BufferAttribute(trPos, 3));
  trGeo.setAttribute('aA', new T.BufferAttribute(trA, 1));
  const trMat = new T.ShaderMaterial({
    uniforms: { uSize: { value: 30 * r.getPixelRatio() }, uC: { value: new T.Color('#F2F7FF') } },
    vertexShader: 'attribute float aA; uniform float uSize; varying float vA; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); gl_PointSize = uSize*(0.3+aA)/max(0.1,-mv.z); vA = aA; gl_Position = projectionMatrix*mv; }',
    fragmentShader: 'uniform vec3 uC; varying float vA; void main(){ vec2 p = gl_PointCoord*2.0-1.0; float d = dot(p,p); if (d>1.0) discard; gl_FragColor = vec4(uC, (1.0-d)*vA); }',
    transparent: true, depthWrite: false, blending: T.AdditiveBlending
  });
  const trail = new T.Points(trGeo, trMat); trail.frustumCulled = false; trail.userData.noReflect = true; scene.add(trail);
  disp.push(trGeo, trMat);
  const plane0 = new T.Plane(new T.Vector3(0, 0, 1), 0), hitP = new T.Vector3();
  let trLast = 0;
  function spawnTrail(cx2, cy2, n) {
    const rc = rayAt(cx2, cy2);
    if (!rc || !rc.ray.intersectPlane(plane0, hitP)) return;
    for (let k = 0; k < (n || 2); k++) {
      const j = trHead; trHead = (trHead + 1) % TR;
      trPos[j * 3] = hitP.x + (Math.random() - 0.5) * 0.25; trPos[j * 3 + 1] = hitP.y + (Math.random() - 0.5) * 0.25; trPos[j * 3 + 2] = 0.2;
      trA[j] = 1;
    }
    const now = performance.now();
    if (now - trLast > 140) { trLast = now; sparkle(); }
  }
  function trailTick(dt) {
    let any = false;
    for (let j = 0; j < TR; j++) {
      if (trA[j] > 0) { trA[j] = Math.max(0, trA[j] - dt * 0.7); trPos[j * 3 + 1] += dt * 0.06; any = true; }
    }
    if (any) { trGeo.attributes.aA.needsUpdate = true; trGeo.attributes.position.needsUpdate = true; }
  }

  /* ───────── 目標形態（依數值） ───────── */
  const h3 = (i) => new T.Vector3(hash1(i * 3 + 1) - 0.5, hash1(i * 3 + 2) - 0.5, hash1(i * 3 + 3) - 0.5);
  function formDir(i, form, out) {
    const base0 = fib(24, i);
    switch (form) {
      case 'asym': out.copy(base0).add(h3(i).multiplyScalar(1.1)).normalize(); return 1.06;
      case 'cluster': out.copy(base0).add(V.set(0, 0.42, 0)).normalize(); return 0.62;
      case 'ring': { const a = (i / 21) * TAU; out.set(Math.cos(a), 0.15 * Math.sin(3 * a) + 0.12, Math.sin(a)).normalize(); return 1.12; }
      case 'float': out.copy(base0).add(h3(i).multiplyScalar(0.4)).normalize(); return 1.5;
      case 'vertical': out.set(base0.x * 0.32, 1, base0.z * 0.32).normalize(); return 0.95;
      default: out.copy(base0); return 1;
    }
  }
  const EXT = 2.05;
  const warmC = new T.Color('#FFD08A'), coldC = new T.Color('#8DB4FF');
  let gTemp = 0.5;
  function layout(v) {
    const val = clamp01(v[21] / 100), aro = clamp01(v[22] / 100), stab = clamp01(v[23] / 100);
    gTemp = val;
    const outK = 0.9 + 0.35 * val;          // 愉悅度 → 展開幅度
    const jit = 1 - stab;                   // 穩定度 → 規律（低＝不規則、偏移）
    const tiltK = 0.6 + aro * 0.8;          // 喚醒度 → 切面角度
    items.forEach((it) => {
      const tg = it.tg, x = clamp01(v[it.idx] / 100);
      tg.x = x;
      if (it.iAxis) {
        const k = it.idx - 21;
        tg.len = 0.62 + 0.42 * x; tg.wid = 0.34 + 0.3 * x; tg.th = 0.3;
        tg.R = 1.95 * (k === 0 ? 0.9 + 0.15 * val : 1); tg.tier = TIER(v[it.idx]); tg.cool = 0; tg.sp = 0; tg.stack = 0;
        return;
      }
      const tier = TIER(v[it.idx]), P0 = it.P;
      let len = 0.4 + 1.62 * SM(0, 1, x);
      if (P0.squash) len *= P0.squash;
      if (tier >= 4) len = Math.min(len, 2.0);
      const wid = (0.2 + 0.4 * x) * P0.w * (it.S === SHAPE.sharp ? 0.85 : 1);
      let rr = formDir(it.idx, state.form, tg.dir);
      const d = tg.dir;
      if (P0.o) { d.x *= 1 + 0.8 * P0.o * x; d.z *= 1 + 0.8 * P0.o * x; }
      if (P0.d) d.y -= 0.9 * P0.d * x;
      if (P0.u) d.y += 0.9 * P0.u * x;
      if (P0.t) {
        const ax = V.crossVectors(d, UP); if (ax.lengthSq() < 1e-6) ax.set(1, 0, 0); ax.normalize();
        Q.setFromAxisAngle(ax, P0.t * x * 0.6 * tiltK * (it.idx % 2 ? 1 : -1));
        d.applyQuaternion(Q);
      }
      if (jit > 0.001) d.addScaledVector(h3(it.idx + 50), jit * 0.9);
      if (P0.s) { V2.set(-d.x, d.y, d.z); d.lerp(V2, P0.s * stab * 0.35); }
      if (P0.asym) d.addScaledVector(h3(it.idx + 90), 0.5 * x);
      d.normalize();
      rr *= outK;
      if (P0.p) rr *= 1 - 0.5 * P0.p * x;
      tg.len = len; tg.wid = wid; tg.th = wid; tg.R = (0.28 + len * 0.5) * rr;
      // 整件作品收在畫面內：晶簇中心到尖端不超過 EXT（不被畫面兩側裁掉）
      const ext = tg.R + tg.len * 0.5;
      if (ext > EXT) { const sc = EXT / ext; tg.R *= sc; tg.len = Math.max(0.34, tg.len * (0.45 + 0.55 * sc)); }
      tg.tier = tier; tg.cool = P0.c * x + (val - 0.5) * 0.5; tg.sp = P0.sp * x; tg.stack = (P0.stack || 0) * x;
    });
    tintItems();
  }
  // 色溫：愉悅度高偏暖、低偏冷；悲傷與冷的情緒再轉冷。密度（衰減距離）依數值：越高越飽和
  function tintItems() {
    items.forEach((it) => {
      const m = it.mats[0]; if (!m || !m.attenuationColor) return;
      const c = it.tg.cool, w = c >= 0 ? warmC : coldC;
      m.attenuationColor.copy(it.base).lerp(w, Math.min(0.55, Math.abs(c) * 0.5));
      m.attenuationDistance = state.finish === 'black' ? 0.2 : 2.9 - 1.5 * it.tg.x;
    });
  }

  /* ───────── 材質（依玻璃類型與質感重建） ───────── */
  function rebuildMats() {
    items.forEach((it) => {
      const old = it.mats[0];
      const g = glassFor(it.idx);
      it.mats = [g.m]; it.base = g.base; it.em = g.em;
      it.mesh.material = g.m; it.sec.forEach((s) => { s.material = g.m; });
      if (old) old.dispose();
    });
    tintItems();
  }
  let qOff = null;
  try {
    qOff = W3D.onQuality ? W3D.onQuality(() => {
      rebuildMats();
      try { const m2 = mkCore(); core.material = m2; coreMat.dispose(); coreMat = m2; } catch (e) { /* 略過 */ }
      try { const m3 = mkHalo(); halo.material = m3; haloMat.dispose(); haloMat = m3; } catch (e) { /* 略過 */ }
      redressModels();
      halo.count = Math.max(24, Math.round(HALO_N * dens()));
    }) : null;
  } catch (e) { qOff = null; }

  /* ───────── 聲音（交給共用的 IGAudio：WebAudio 合成、預設關，設定與環境音在 gallery-audio.js） ───────── */
  const AU = () => window.IGAudio || null;
  const chime = (idx) => { const a = AU(); if (a) a.play('midnight', 'chime', idx); };       // 輕觸：水晶泛音
  const resonance = (idx) => { const a = AU(); if (a) a.play('midnight', 'resonance', idx); }; // 共鳴：鄰近晶體依序輕響
  const sparkle = () => { const a = AU(); if (a) a.play('midnight', 'sparkle'); };            // 星塵：極輕的高音
  const glassTick = () => { const a = AU(); if (a) a.play('midnight', 'mode'); };             // 拆解／聚合：玻璃輕響

  /* ───────── 展覽牌（單片選取時的極簡 HUD） ───────── */
  const plaque = document.createElement('div');
  plaque.className = 'mid-plaque'; plaque.hidden = true;
  plaque.innerHTML = '<div class="mid-pq-no"></div><div class="mid-pq-name"></div><div class="mid-pq-val"><b></b><span></span></div><p class="mid-pq-txt"></p><button type="button" class="mid-pq-more">看詳細數值</button>';
  el.appendChild(plaque);
  const pq = { no: plaque.querySelector('.mid-pq-no'), name: plaque.querySelector('.mid-pq-name'), val: plaque.querySelector('.mid-pq-val b'), band: plaque.querySelector('.mid-pq-val span'), txt: plaque.querySelector('.mid-pq-txt'), more: plaque.querySelector('.mid-pq-more') };
  let plaqueFor = -1;
  pq.more.addEventListener('click', () => { if (plaqueFor >= 0 && cb.pick) cb.pick(plaqueFor); });
  function showPlaque(i) {
    plaqueFor = i;
    if (i < 0 || RP.on) { plaque.hidden = true; plaque.classList.remove('on'); return; }
    const d = defs[i], v = (RP.on && RP.cur ? RP.cur : vals())[i] || 0;
    pq.no.textContent = 'No. ' + pad(i + 1) + ' · ' + d.en;
    pq.name.textContent = d.zh;
    pq.val.textContent = (v / 100).toFixed(2);
    pq.band.textContent = BAND[TIER(v)] + ' · ' + (v < 20 ? '短小透明' : v < 40 ? '初步切面' : v < 60 ? '結構漸完整' : v < 80 ? '向外延伸' : '大型結晶');
    pq.txt.textContent = FORM_TXT[i] || '';
    plaque.hidden = false; requestAnimationFrame(() => plaque.classList.add('on'));
  }

  /* ───────── 情緒時間軸回放（資料來自 CHRONICLE 的快照） ───────── */
  const RP = { on: false, frames: [], pos: 0, playing: true, hud: null, lastUi: 0, cur: null };
  const hud = document.createElement('div');
  hud.className = 'mid-rp'; hud.hidden = true;
  hud.innerHTML = '<button class="mid-rp-b" data-a="play" aria-label="播放或暫停"><svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg></button>' +
    '<div class="mid-rp-m"><div class="mid-rp-t" aria-live="polite">情緒回放</div><input type="range" min="0" max="1" step="0.01" value="0" aria-label="回放進度"></div>' +
    '<button class="mid-rp-x" data-a="close" aria-label="結束回放">結束</button>';
  el.appendChild(hud); RP.hud = hud;
  const hudBtn = hud.querySelector('[data-a="play"]'), hudRange = hud.querySelector('input'), hudT = hud.querySelector('.mid-rp-t');
  const playIco = '<path d="M8 5l11 7-11 7z"/>', pauseIco = '<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>';
  function rpMsg(s) { hudT.textContent = s; }
  function rpSetPlaying(p) { RP.playing = p; hudBtn.querySelector('svg').innerHTML = p ? pauseIco : playIco; hudBtn.setAttribute('aria-label', p ? '暫停回放' : '播放回放'); }
  hudBtn.addEventListener('click', () => { if (RP.frames.length) rpSetPlaying(!RP.playing); });
  hudRange.addEventListener('input', () => { if (!RP.frames.length) return; RP.pos = Number(hudRange.value) * (RP.frames.length - 1); rpSetPlaying(false); });
  hud.querySelector('[data-a="close"]').addEventListener('click', () => { setReplay(false); if (cb.replayEnd) cb.replayEnd(); });
  rpSetPlaying(true);
  function setReplay(on) {
    on = !!on; if (RP.on === on) return;
    RP.on = on; state.replay = on; hud.hidden = !on;
    if (on) { showPlaque(-1); loadReplay(); } else { RP.frames = []; RP.cur = null; layout(vals()); if (cb.replayVals) cb.replayVals(null); }
  }
  function thin(arr, n) { const out = []; for (let i = 0; i < n; i++) out.push(arr[Math.round((i * (arr.length - 1)) / (n - 1))]); return out; }
  function loadReplay() {
    RP.frames = []; RP.pos = 0; rpSetPlaying(true);
    const fn = opts && opts.history;
    if (!fn) { rpMsg('這裡沒有歷史資料'); return; }
    rpMsg('讀取情緒歷史…');
    const now = Date.now();
    Promise.resolve().then(() => fn(now - 7 * 864e5, now)).then((list) => {
      if (!RP.on) return;
      const arr = (list || []).map((s) => { const vv = s && (s.values || s.v); return vv && vv.length >= 24 ? { at: s.at, values: vv } : null; }).filter(Boolean).sort((a, b) => a.at - b.at);
      if (!arr.length) { rpMsg('這段時間還沒有快照，多聊幾次再來看'); return; }
      RP.frames = arr.length > 160 ? thin(arr, 160) : arr;
      hudRange.value = arr.length > 1 ? '0' : '1';
      rpMsg(arr.length + ' 份快照');
    }).catch(() => { if (RP.on) rpMsg('讀取歷史失敗'); });
  }
  const rpV = new Array(24).fill(0);
  function replayTick(dt) {
    if (!RP.on || !RP.frames.length) return;
    const n = RP.frames.length;
    if (RP.playing && n > 1) { RP.pos += dt * 1.4 * (REDUCE ? 2 : 1); if (RP.pos >= n - 1) { RP.pos = 0; } }
    const i = Math.min(n - 1, Math.floor(RP.pos)), f = RP.pos - i;
    const a = RP.frames[i], b = RP.frames[Math.min(n - 1, i + 1)];
    for (let k = 0; k < 24; k++) { const x0 = a.values[k] || 0; rpV[k] = x0 + ((b.values[k] || 0) - x0) * f; }
    RP.cur = rpV;
    layout(rpV);
    const now = performance.now();
    if (now - RP.lastUi > 180) {
      RP.lastUi = now;
      hudRange.value = String(n > 1 ? RP.pos / (n - 1) : 1);
      if (cb.replayVals) cb.replayVals(rpV);
      const d = new Date(a.at);
      hudT.textContent = (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ' · ' + (i + 1) + '/' + n;
    }
  }

  /* ───────── 每幀 ───────── */
  const DIM = { iso: 0.5, focus: 0.62 };
  const ripples = [];
  let lastMode = state.mode;
  const WARM_D = new T.Color('#FFE2B0');
  const wq = new T.Quaternion(), wOff = new T.Vector3(), WHITE = new T.Color('#ffffff'), DOWN = new T.Vector3(0, -1, 0);
  function frame(t, dt, A, speed, drag) {
    if (state.mode === 'explode' && plaqueFor >= 0) { focus = -1; showPlaque(-1); }
    const slow = state.slow ? 0.25 : 1, pace = (PACE[state.pace] || 1) * (REDUCE ? 0.25 : 1);
    if (!state.freeze) tA += dt * slow * pace;
    const kk = REDUCE ? 40 : 4.2 * (state.slow ? 0.5 : 1);
    const cur = RP.on && RP.cur ? RP.cur : vals();
    const stab = clamp01(cur[23] / 100), aro = clamp01(cur[22] / 100);
    const ex = state.mode === 'explode' ? 1 : 0;
    if (state.mode !== lastMode) { lastMode = state.mode; glassTick(); }
    const xA = state.xray ? 0.26 : 1;
    replayTick(dt);
    trailTick(dt);
    world.updateMatrixWorld();
    wq.copy(world.quaternion).invert(); wOff.set(0, 0.2, 0.75).applyQuaternion(wq);
    for (let q = ripples.length - 1; q >= 0; q--) if (tA - ripples[q].t > 3.2) ripples.splice(q, 1);
    items.forEach((it) => {
      const tg = it.tg, cu = it.cu, k = 1 - Math.exp(-dt * kk * it.rate);
      cu.dir.lerp(tg.dir, k).normalize();
      cu.len += (tg.len - cu.len) * k; cu.wid += (tg.wid - cu.wid) * k; cu.th += (tg.th - cu.th) * k; cu.R += (tg.R - cu.R) * k;
      it.exp += (ex - it.exp) * (1 - Math.exp(-dt * kk * 0.8 * it.rate));
      const m = it.mats[0], i = it.idx;
      // 光學狀態：脈衝（輕觸的共鳴）、共鳴波、透視、淡出
      let res = 0;
      for (let q = 0; q < ripples.length; q++) {
        const rp = ripples[q], src = items[rp.i];
        if (src === it) continue;
        const dd = src.obj.position.distanceTo(it.obj.position), tt = tA - rp.t - dd * 0.22;
        if (tt > 0) res = Math.max(res, Math.exp(-tt * 2.6) * Math.min(1, 1.2 / (0.6 + dd)) * 0.7);
      }
      it.res = res;
      state.pulse[i] *= Math.exp(-dt * 2.4);
      const pl = Math.max(state.pulse[i], it.res);
      if (m.emissive) m.emissive.copy(it.em).multiplyScalar(0.008 + pl * 0.85 + it.tg.x * 0.02);
      if (m.opacity != null && !m.userData.noXray) {
        const xo = xA * (state.iso >= 0 && i !== state.iso ? 0.16 : 1);
        m.opacity += (xo - m.opacity) * (1 - Math.exp(-dt * 4)); m.transparent = m.opacity < 0.999; m.depthWrite = !m.transparent;
      }
      if (m.ior) m.ior = m.userData.baseIor + (it.P && it.P.ior ? it.P.ior * tg.x : 0);
      // 專注與孤立：其他片退後；被選的那片往前
      let td = 1, fo = 0;
      if (state.iso >= 0) { td = i === state.iso ? 1.55 : DIM.iso; fo = i === state.iso ? 1 : 0; }
      else if (focus >= 0) { td = i === focus ? 1.14 : DIM.focus; fo = i === focus ? 1 : 0; }
      it.dim += (td - it.dim) * (1 - Math.exp(-dt * 5)); it.foc += (fo - it.foc) * (1 - Math.exp(-dt * 3.2));
      const wob = (1 - stab) * 0.05 * Math.sin(tA * (0.6 + aro * 1.4) + it.phi * 3);
      const off = it.exp * (0.9 + 0.35 * cu.len);
      it.off = off; it.len = cu.len;
      const body = it.body, spin = it.phi + tA * (0.05 + aro * 0.2) * (i % 2 ? 1 : -1) * (it.iAxis ? 0.5 : 1);
      if (it.iAxis) {
        const kx = i - 21;
        const ang = it.phi + tA * (0.045 + aro * 0.2) * (kx === 1 ? -1 : 1) + kx * (TAU / 3);
        const rad = cu.R + off * 0.7;
        it.obj.position.set(Math.cos(ang) * rad * 0.82, -0.1 + (0.2 + (1 - stab) * 0.4) * Math.sin(ang * 2 + tA * 0.4), Math.sin(ang) * rad);
        it.obj.quaternion.setFromEuler(he.set(0.5 * Math.sin(tA * 0.2 + it.phi), ang + Math.PI / 2, 0.35 * Math.cos(tA * 0.17 + it.phi)));
        body.scale.set(cu.wid * 0.5, cu.len * 0.5 * it.S.ys, cu.wid * 0.5);
      } else {
        it.obj.position.copy(cu.dir).multiplyScalar(cu.R + off + wob);
        Q.setFromUnitVectors(UP, cu.dir); it.obj.quaternion.copy(Q);
        body.scale.set(cu.wid * 0.5, cu.len * 0.5, cu.wid * 0.5);
      }
      body.rotation.y = spin;
      if (it.foc > 0.001) { if (state.iso === i) { V.copy(it.obj.position).multiplyScalar(-0.75); it.obj.position.addScaledVector(V, it.foc); } it.obj.position.addScaledVector(wOff, it.foc * (state.iso === i ? 1.5 : 1)); }
      it.obj.scale.setScalar(it.dim * (1 + pl * 0.06));
      it.target.copy(it.obj.position).multiplyScalar(1 / 0.32);
      // 次級晶簇：60 以上出現一枚、80 以上再加兩枚（低畫質只留第一枚）；分岔／疊層依情緒形態
      const lvl = it.tg.tier;
      it.sec.forEach((s, j) => {
        s.visible = !it.iAxis && (j === 0 ? lvl >= 3 : lvl >= 4) && !(K.lowLevel && j > 0);
        const w = it.secW[j]; if (!s.visible) return;
        const sg = j === 1 ? -1 : 1, spr = 0.55 + 0.5 * tg.sp;
        w.position.set(sg * cu.wid * spr * (j === 2 ? 0.3 : 0.7), -cu.len * (j === 2 ? 0.02 : 0.24), j === 2 ? cu.wid * 0.45 : 0);
        w.rotation.set(j === 2 ? 0.5 : 0, spin * 0.5 + j * 2, sg * (0.48 + tg.stack * 0.15 + tg.sp * 0.25) * (j === 2 ? 0.7 : 1));
        const sk = j === 2 ? 0.46 : 0.4;
        w.scale.set(cu.wid * 0.5 * (0.7 - tg.stack * 0.1), cu.len * 0.5 * sk, cu.wid * 0.5 * 0.7);
      });
    });
    // 核心：呼吸，穩定度越高越規律
    const br = 1 + (0.035 + (1 - stab) * 0.03) * Math.sin(tA * (0.7 + aro * 1.2));
    core.scale.setScalar(br); gem.scale.setScalar(0.9 + 0.12 * Math.sin(tA * 1.1));
    gem.rotation.y = tA * 0.25; gem.rotation.x = tA * 0.13; core.rotation.y = tA * 0.04;
    gem.material.color.copy(coldC).lerp(warmC, gTemp * 0.7).lerp(WHITE, 0.55);
    haloTick(stab, aro, ex);
    dust.material.uniforms.uT.value = t;
    // 光：光錐與焦散跟著聚光燈走（拖曳光源時看得見）
    if (lights) lights.key.position.set(spot.position.x * 1.15, 5.5, spot.position.z * 1.1 + 0.4);   // 拖曳光源：主光跟著走，切面的高光與反射一起移動
    dayK += (dayT - dayK) * (1 - Math.exp(-dt * 3));
    dawn.material.opacity = 0.2 * dayK; niche.material.opacity = 0.4 + 0.45 * dayK;
    if (shaft) { shaft.material.uniforms && shaft.material.uniforms.uColor && shaft.material.uniforms.uColor.value.set('#CFE0FF').lerp(WARM_D, dayK * 0.8); }
    if (shaft) {
      shaft.position.copy(spot.position);
      V.copy(spot.target.position).sub(spot.position); const L = V.length(); V.divideScalar(L);
      shaft.quaternion.setFromUnitVectors(DOWN, V); shaft.scale.set(1, L / 9, 1);
    }
    if (floorCaustic) { const u = floorCaustic.userData.uniforms; if (u && u.uColor) u.uColor.value.copy(coldC).lerp(warmC, gTemp * 0.6).lerp(WHITE, 0.4); }
  }
  function labelTip(it, proj) {
    proj.set(0, it.body.scale.y, 0).applyMatrix4(it.obj.matrixWorld);
  }

  /* ───────── 介面與互動 ───────── */
  layout(K.vals());
  cam.position.set(0, 0.5, 11.2);
  cam.lookAt(0, -0.25, 0);
  // 讓 cu 初始貼近目標，避免第一幀從原點飛出
  items.forEach((it) => { it.cu.dir.copy(it.tg.dir); it.cu.len = it.tg.len; it.cu.wid = it.tg.wid; it.cu.th = it.tg.th; it.cu.R = it.tg.R; });

  const api = {
    spot, dust, dmin: 6.4, dmax: 16, dist: 11.2,
    layout(v) { if (!RP.on) layout(v); },
    frame,
    label(it, i, proj) { labelTip(it, proj); },
    info() { return { glass: state.glass, finish: state.finish, form: state.form, pace: state.pace }; },
    set(k, v) {
      if (k === 'glass' || k === 'finish') { if (state[k] !== v) { state[k] = v; rebuildMats(); } return; }
      if (k === 'form') { state.form = v; layout(vals()); return; }
      if (k === 'pace') { state.pace = v; return; }
      if (k === 'sound') { const a = AU(); if (a) { a.enable(!!v); if (v) chime(2); } return; }
      if (k === 'replay') { setReplay(v); return; }
      if (k === 'day') { dayT = v ? 1 : 0; if (REDUCE) dayK = dayT; return undefined; }
      if (k === 'freeze' || k === 'slow' || k === 'xray') { state[k] = !!v; return; }
    },
    stage(on) { on = !!on; if (on === stageOn) return; stageOn = on; hallRoots.forEach((m) => { m.visible = on; }); [wall, niche, slot, shaft, floorCaustic, pool, dawn].forEach((o) => { if (o) o.visible = on; }); },
    spin() { return (state.slow ? 0.25 : 1) * (PACE[state.pace] || 1); },
    down() {},
    up() {},
    drag(d, dx, dy, e) { if (e && !state.light) spawnTrail(e.clientX, e.clientY, 2); return false; },
    tap(e, i) {
      if (i >= 0) {
        state.pulse[i] = 1; ripples.push({ i, t: tA });
        const same = focus === i; focus = same ? -1 : i;
        chime(i); resonance(i);
        showPlaque(focus);
      } else if (focus >= 0 || state.iso >= 0) {
        focus = -1; state.iso = -1; showPlaque(-1); if (cb.iso) cb.iso(-1);
      }
      if (e) spawnTrail(e.clientX, e.clientY, 4);
    },
    long(i) {
      if (i >= 0) {
        state.iso = state.iso === i ? -1 : i;
        state.pulse[i] = 0.6; chime(i);
        showPlaque(state.iso >= 0 ? i : -1);
      } else { state.iso = -1; showPlaque(-1); }
      focus = -1;
      if (cb.iso) cb.iso(state.iso);
    },
    resize() {},
    degrade(lvl) {
      K.lowLevel = lvl >= 1;
      dust.visible = lvl < 2;
      halo.count = Math.max(16, Math.round(HALO_N * dens() * (lvl >= 1 ? 0.5 : 1)));
      floor.visible = lvl < 2;
    },
    pre() {},
    captureFrame() { return null; },
    stop() {
      alive = false;
      try { hud.remove(); plaque.remove(); } catch (e) { /* 略過 */ }
      try { if (qOff) qOff(); } catch (e) { /* 略過 */ }
      items.forEach((it) => { killMat(it.mats[0]); });
      [coreMat, haloMat].forEach(killMat);
      modelMats.forEach(killMat);
      modelRoots.forEach((m) => { m.traverse((o) => { if (o.isMesh && o.geometry) { /* 幾何由模型快取持有，不在這裡釋放 */ } }); });
      disp.forEach((d) => { try { if (d && d.dispose) d.dispose(); } catch (e) { /* 略過 */ } });
      try { floor.geometry.dispose(); killMat(floor.material); if (floor.userData.dispose) floor.userData.dispose(); } catch (e) { /* 略過 */ }
    }
  };
  return api;
}

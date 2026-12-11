/* 餘溫棋藝俱樂部 · 西洋棋 CHESS CLUB —— 3D 棋盤（os/chess-3d.js，ES module，建在 os/w3d.js 上）
 *
 * chess.js 用 import('./chess-3d.js') 延遲載入；不支援 WebGL2、載入失敗或跑不動時，chess.js 改用平面棋盤，規則與流程完全一樣。
 * 這個檔案只負責畫面：不判斷規則。落子是否合法、輪到誰，全部由 chess-engine.js 決定，這裡只收結果來演。
 * 棋子：程式車出來的斯湯頓（Staunton）造型——兵、城堡、騎士（擠出的馬頭輪廓）、主教（主教冠與斜切口）、皇后（冠珠）、國王（十字）。
 * 六款棋盤：C01 古典胡桃木｜C02 薔薇庭院｜C03 午夜教堂｜C04 新霓市｜C05 白兔夢境｜C06 星月之間（只換材質、光與氛圍）。
 *
 * CC3D.mount(host, { skin, side:'w'|'b', pieces:[{ sq, type, color }], captured:{ w:[type], b:[type] }, onSlow() }) → ctl
 *   ctl.ready                          Promise（第一幀畫好；失敗 reject，呼叫端改用平面棋盤）
 *   ctl.set(pieces, { captured, last:[from,to], check:sq })   直接擺好（悔棋、復盤、讀檔）
 *   ctl.select(sq|null, targets:[{ sq, capture }])            選中的棋子浮起＋合法落點（圓點／吃子圓環）
 *   ctl.move(mv) → Promise             mv＝引擎的 Move（from、to、flags、captured、promotion、rookFrom、rookTo、epCapture、color）
 *   ctl.mark({ last:[from,to]|null, check:sq|null })           上一步、將軍的紅色呼吸光
 *   ctl.hint(from, to)                 提示：兩格發光一陣子
 *   ctl.sparkle(sq)                    精彩落子：星光
 *   ctl.flip(side) → Promise           換邊（鏡頭繞到另一側、座標字跟著轉）
 *   ctl.mate(kingSq) → Promise         將死：鏡頭聚焦國王、國王倒下
 *   ctl.home(ms) → Promise             回到預設視角
 *   ctl.on('tap'|'layout'|'land', cb)  點到某一格（sq 或 null）／鏡頭動了／棋子落下（給音效：{ capture, castle, promotion }）
 *   ctl.pause(bool)  ctl.resize()  ctl.stats()  ctl.dispose()  ctl.stage  ctl.userMoved
 */
import W3D from './w3d.js';

const T = W3D.T, U = W3D.util, MAT = W3D.mat, GEO = W3D.geo, FX = W3D.fx, AN = W3D.anim;
const TAU = Math.PI * 2, PI = Math.PI, D2R = PI / 180;
const clamp = U.clamp, lerp = U.lerp;
const S = 0.1;                         // 一格 10 公分
const BORDER = 0.07, BH = 0.036;       // 棋盤邊框寬、厚
const BT = BH;                         // 棋盤面的高度（桌面在 y＝0）
const FILES = 'abcdefgh';

/* ───────────────────────── 六款棋盤 ───────────────────────── */
const SKINS = {
  walnut: {
    code: 'C01', zh: '古典胡桃木', en: 'Classic Walnut', note: '胡桃木與楓木鑲嵌、黃楊木與黑檀棋子（預設，免費）',
    bg: '#120c08', fog: [3.2, 9], env: 'warm-room', envK: 0.75, exposure: 1.05,
    light: () => MAT.oak({ color: '#fff3dc' }), dark: () => MAT.walnut({}),
    frame: () => MAT.darkWood({}), table: () => MAT.velvet({ color: '#2a1a12' }),
    w: () => MAT.lacquer({ color: '#f1dfbd', roughness: 0.28 }), b: () => MAT.lacquer({ color: '#23150f', roughness: 0.26 }),
    accent: '#ffd98a', label: '#e8cf9e', key: ['#ffe2bd', 3.2], fill: ['#a08470', '#20140c', 0.55], rim: ['#ffb36a', 1.4], dust: '#ffd9a0'
  },
  rose: {
    code: 'C02', zh: '薔薇庭院', en: 'Rose Garden', note: '玫瑰與白色大理石、粉白水晶棋子、飄落的花瓣',
    bg: '#1d0f14', fog: [3.2, 9], env: 'studio', envK: 0.9, exposure: 1.08, glass: true,
    light: () => MAT.marble({ tone: 'white', polish: 0.7 }), dark: () => MAT.marble({ tone: 'rose', color: '#d9909f', polish: 0.7 }),
    frame: () => MAT.brass({ color: '#e6b39c', polish: 0.75 }), table: () => MAT.marble({ tone: 'cream', polish: 0.4 }),
    w: () => MAT.opticalGlass({ variant: 'clear', tint: '#ffffff', roughness: 0.04 }), b: () => MAT.opticalGlass({ variant: 'frosted', tint: '#e0708f', roughness: 0.24 }),
    accent: '#ffc2d6', label: '#9a4a64', key: ['#fff0f2', 3.0], fill: ['#f2c6d2', '#3a1a22', 0.7], rim: ['#ff9ec0', 1.2], dust: '#ffb6cc', petals: true
  },
  cathedral: {
    code: 'C03', zh: '午夜教堂', en: 'Midnight Cathedral', note: '哥德式黑紫棋盤、黑曜石與珍珠棋子、燭光與彩繪玻璃',
    bg: '#0b0710', fog: [3.0, 8.5], env: 'candle', envK: 0.7, exposure: 1.1,
    light: () => MAT.marble({ tone: 'white', color: '#a597bd', polish: 0.6 }), dark: () => MAT.blackStone({ polish: 0.7, color: '#3a2c48' }),
    frame: () => MAT.darkWood({ color: '#2a1832' }), table: () => MAT.velvet({ color: '#2b1238' }),
    w: () => MAT.pearl({ color: '#f1ecff' }), b: () => MAT.lacquer({ color: '#5a3c78', roughness: 0.2 }),
    accent: '#c9a6ff', label: '#c8b4e6', key: ['#e6d4ff', 2.8], fill: ['#6a5684', '#120a18', 0.6], rim: ['#ffb27a', 1.0], dust: '#d8c0ff', candles: true, windows: true
  },
  neon: {
    code: 'C04', zh: '新霓市', en: 'Neon City', note: '全息投影棋子、霓虹格線、夜色裡的城市光',
    bg: '#05060c', fog: [3.0, 9], env: 'neon', envK: 0.8, exposure: 1.05,
    light: () => MAT.lacquer({ color: '#1d2338' }), dark: () => MAT.lacquer({ color: '#06070c' }),
    frame: () => MAT.lacquer({ color: '#10142a', roughness: 0.22 }), table: () => MAT.blackStone({ polish: 0.9, color: '#090a12' }),
    w: () => MAT.hologram({ color: '#43f2ff', lines: 520, opacity: 1 }), b: () => MAT.hologram({ color: '#ff4fa8', lines: 520, opacity: 1 }),
    holo: true, accent: '#43f2ff', label: '#7ff6ff', key: ['#c8e8ff', 2.0], fill: ['#3a4a7a', '#06060c', 0.5], rim: ['#ff4fa8', 1.8], dust: '#43f2ff', grid: true
  },
  rabbit: {
    code: 'C05', zh: '白兔夢境', en: 'Rabbit Dream', note: '奶油與薄荷色的童話棋盤、白瓷與夜藍瓷棋子',
    bg: '#2a2236', fog: [3.4, 10], env: 'studio', envK: 1.0, exposure: 1.1,
    light: () => MAT.ceramic({ color: '#fff6ea' }), dark: () => MAT.ceramic({ color: '#a9dccd' }),
    frame: () => MAT.lacquer({ color: '#f0b3c6', roughness: 0.3 }), table: () => MAT.plaster({ color: '#f3e9f0' }),
    w: () => MAT.ceramic({ color: '#fffaf3' }), b: () => MAT.ceramic({ color: '#343062' }),
    accent: '#ffd36e', label: '#8a5a7a', key: ['#fff4ea', 3.2], fill: ['#f6d8ea', '#6a5a8a', 0.9], rim: ['#c9b6ff', 1.2], dust: '#ffe7a8', sparkle: true
  },
  stars: {
    code: 'C06', zh: '星月之間', en: 'Between Stars', note: '深藍星空棋盤、透明與煙燻玻璃棋子、星塵',
    bg: '#04060f', fog: [3.2, 9.5], env: 'gallery', envK: 0.9, exposure: 1.08, glass: true,
    light: () => MAT.pearl({ color: '#c8d0f4' }), dark: () => MAT.lacquer({ color: '#0c1440' }),
    frame: () => MAT.silver({}), table: () => MAT.blackStone({ polish: 0.95, color: '#05070f' }),
    w: () => MAT.opticalGlass({ variant: 'dispersive', tint: '#f2f6ff', roughness: 0.03 }), b: () => MAT.opticalGlass({ variant: 'frosted', tint: '#24307a', roughness: 0.26 }),
    accent: '#b8c8ff', label: '#2e3a78', key: ['#e4ecff', 2.6], fill: ['#4a5a9a', '#05060c', 0.55], rim: ['#9fb4ff', 1.5], dust: '#dfe8ff', starfield: true
  }
};
const SKIN_IDS = Object.keys(SKINS);

/* ───────────────────────── 棋子造型（單位：格） ───────────────────────── */
function arc(cx, cy, r, a0, a1, n) { const out = []; for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n); out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return out; }
const BASE = [[0, 0], [0.36, 0], [0.375, 0.012], [0.378, 0.04], [0.366, 0.058], [0.33, 0.07], [0.33, 0.09], [0.345, 0.104], [0.33, 0.12], [0.28, 0.135]];
const PROF = {
  p: BASE.concat([[0.235, 0.16], [0.19, 0.22], [0.15, 0.32], [0.13, 0.42], [0.2, 0.455], [0.215, 0.48], [0.2, 0.5], [0.12, 0.52]], arc(0, 0.66, 0.155, -PI / 2 + 0.72, PI / 2, 10)),
  r: BASE.concat([[0.28, 0.16], [0.235, 0.24], [0.215, 0.4], [0.212, 0.66], [0.235, 0.7], [0.29, 0.73], [0.295, 0.76], [0.27, 0.78], [0.275, 0.94], [0.2, 0.94], [0.2, 0.89], [0, 0.89]]),
  n: BASE.concat([[0.27, 0.16], [0.24, 0.2], [0.22, 0.24], [0, 0.24]]),
  b: BASE.concat([[0.255, 0.16], [0.2, 0.26], [0.15, 0.46], [0.12, 0.66], [0.2, 0.7], [0.215, 0.725], [0.2, 0.75], [0.12, 0.765], [0.13, 0.8]], arc(0, 0.95, 0.175, -PI / 2 + 0.95, 0.05, 6), [[0.15, 1.06], [0.1, 1.14], [0.04, 1.18], [0, 1.19]]),
  q: BASE.map((p) => [p[0] * 1.06, p[1]]).concat([[0.28, 0.17], [0.22, 0.3], [0.165, 0.55], [0.14, 0.86], [0.23, 0.9], [0.245, 0.93], [0.225, 0.955], [0.145, 0.975], [0.16, 1.02], [0.21, 1.18], [0.24, 1.25], [0.235, 1.27], [0.17, 1.27], [0.12, 1.3], [0.07, 1.35], [0, 1.36]]),
  k: BASE.map((p) => [p[0] * 1.08, p[1]]).concat([[0.29, 0.17], [0.225, 0.32], [0.17, 0.6], [0.15, 0.94], [0.245, 0.98], [0.26, 1.01], [0.24, 1.035], [0.155, 1.055], [0.17, 1.1], [0.215, 1.26], [0.225, 1.3], [0.16, 1.32], [0.11, 1.36], [0.06, 1.39], [0, 1.4]])
};
function latheOf(prof, seg) {
  const pts = prof.map((p) => new T.Vector2(Math.max(0, p[0]) * S, p[1] * S));
  const g = new T.LatheGeometry(pts, seg);
  return g;
}
// 馬頭：側面輪廓擠出＋倒角，面向 +Z
function knightHead(seg) {
  const P = [[-0.26, 0.2], [-0.3, 0.46], [-0.26, 0.74], [-0.17, 0.96], [-0.08, 1.1], [-0.05, 1.2], [0.0, 1.13], [0.08, 1.1], [0.17, 1.02], [0.27, 0.9], [0.36, 0.75], [0.4, 0.64], [0.36, 0.585], [0.27, 0.6], [0.17, 0.64], [0.08, 0.64], [0.03, 0.56], [0.1, 0.42], [0.2, 0.3], [0.25, 0.2]];
  const sh = new T.Shape(); P.forEach((p, i) => { const x = p[0] * S, y = p[1] * S; if (i) sh.lineTo(x, y); else sh.moveTo(x, y); }); sh.closePath();
  const depth = 0.2 * S;
  const g = new T.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: 0.05 * S, bevelSize: 0.045 * S, bevelSegments: seg > 20 ? 3 : 2, curveSegments: 4 });
  g.translate(0, 0, -depth / 2);
  g.rotateY(-PI / 2);              // 輪廓的 +X（鼻子）轉到 +Z
  g.computeVertexNormals();
  return g;
}
function boxAt(w, h, d, x, y, z, ry) { const g = new T.BoxGeometry(w * S, h * S, d * S); if (ry) g.rotateY(ry); g.translate(x * S, y * S, z * S); return g; }
function ballAt(r, x, y, z, seg) { const g = new T.SphereGeometry(r * S, seg, Math.max(6, seg >> 1)); g.translate(x * S, y * S, z * S); return g; }
function strip(g) { const n = g.index ? g.toNonIndexed() : g; if (n !== g) g.dispose(); ['uv1', 'uv2'].forEach((k) => { if (n.getAttribute(k)) n.deleteAttribute(k); }); if (!n.getAttribute('uv')) n.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2)); return n; }
function pieceGeometry(type, lowQ) {
  const seg = lowQ ? 20 : 32, parts = [latheOf(PROF[type], seg)];
  if (type === 'r') { for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; parts.push(boxAt(0.12, 0.13, 0.085, Math.sin(a) * 0.235, 0.945, Math.cos(a) * 0.235, a)); } }
  if (type === 'n') {
    const h = knightHead(seg); h.translate(0, 0.03 * S, 0); parts.push(h);
    for (let i = 0; i < 5; i++) parts.push(boxAt(0.06, 0.05, 0.11, 0, 0.5 + i * 0.13, -0.2 - (i < 2 ? 0.05 : 0) + i * 0.035));   // 鬃毛
  }
  if (type === 'b') parts.push(ballAt(0.058, 0, 1.235, 0, lowQ ? 8 : 12));
  if (type === 'q') { for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; parts.push(ballAt(0.042, Math.sin(a) * 0.215, 1.285, Math.cos(a) * 0.215, lowQ ? 6 : 8)); } parts.push(ballAt(0.065, 0, 1.415, 0, lowQ ? 8 : 12)); }
  if (type === 'k') { parts.push(boxAt(0.06, 0.26, 0.06, 0, 1.52, 0)); parts.push(boxAt(0.2, 0.06, 0.06, 0, 1.55, 0)); parts.push(ballAt(0.05, 0, 1.41, 0, 8)); }
  const g = T.mergeGeometries(parts.map(strip), false); parts.forEach((p) => p.dispose && p.dispose());
  g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}
// 主教冠的斜切口（深色細條）
function mitreCut() { const g = new T.BoxGeometry(0.02 * S, 0.2 * S, 0.37 * S); g.rotateX(0.0); g.rotateZ(0.62); g.translate(0.03 * S, 1.02 * S, 0); return g; }

/* ───────────────────────── 小工具 ───────────────────────── */
function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; }
function texOf(c, o) { const t = new T.CanvasTexture(c); t.colorSpace = o && o.data ? T.NoColorSpace : T.SRGBColorSpace; t.anisotropy = 4; if (o && o.repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(o.repeat[0], o.repeat[1]); } return t; }
const sqXZ = (sq) => { const f = FILES.indexOf(sq[0]), r = +sq[1] - 1; return [(f - 3.5) * S, (3.5 - r) * S]; };
const xzSq = (x, z) => { const f = Math.floor(x / S + 4), r = Math.floor(4 - z / S); return f >= 0 && f < 8 && r >= 0 && r < 8 ? FILES[f] + (r + 1) : null; };
function radial(c0, c1, n) { const c = cv(n || 128), x = c.getContext('2d'), g = x.createRadialGradient(c.width / 2, c.height / 2, 0, c.width / 2, c.height / 2, c.width / 2); g.addColorStop(0, c0); g.addColorStop(1, c1); x.fillStyle = g; x.fillRect(0, 0, c.width, c.height); return c; }

/* 座標字：棋盤邊框上的 a–h、1–8（從玩家那一側看是正的） */
function drawLabels(color, side, px) {
  const W = px, c = cv(W, W), x = c.getContext('2d'), tot = 8 * S + BORDER * 2, k = W / tot, b = BORDER * k, sq = S * k;
  x.clearRect(0, 0, W, W); x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '600 ' + Math.round(b * 0.46) + 'px "Cinzel","Noto Serif TC",serif';
  const put = (t, cx, cy, rot) => { x.save(); x.translate(cx, cy); x.rotate(rot); x.fillText(t, 0, 0); x.restore(); };
  const rot = side === 'b' ? PI : 0;
  for (let i = 0; i < 8; i++) {
    const cx = b + (i + 0.5) * sq;
    put(FILES[i], cx, W - b / 2, rot); put(FILES[i], cx, b / 2, rot);
    const cy = b + (7 - i + 0.5) * sq;
    put(String(i + 1), b / 2, cy, rot); put(String(i + 1), W - b / 2, cy, rot);
  }
  // 細金線
  x.strokeStyle = color; x.globalAlpha = 0.55; x.lineWidth = Math.max(1, W / 600); x.strokeRect(b - 3, b - 3, W - 2 * b + 6, W - 2 * b + 6);
  x.globalAlpha = 0.25; x.strokeRect(6, 6, W - 12, W - 12);
  return c;
}
function drawGrid(px) {
  const c = cv(px), x = c.getContext('2d'), k = px / 8;
  x.clearRect(0, 0, px, px); x.lineWidth = Math.max(1.5, px / 300);
  for (let i = 0; i <= 8; i++) {
    x.strokeStyle = i % 2 ? 'rgba(255,79,168,.85)' : 'rgba(67,242,255,.9)';
    x.beginPath(); x.moveTo(i * k, 0); x.lineTo(i * k, px); x.stroke();
    x.beginPath(); x.moveTo(0, i * k); x.lineTo(px, i * k); x.stroke();
  }
  return c;
}
function drawStars(px, seed) {
  const c = cv(px), x = c.getContext('2d'), r = U.rng(seed || 3);
  x.clearRect(0, 0, px, px);
  for (let i = 0; i < 260; i++) { const s = r() < 0.08 ? 2.2 : 0.8 + r() * 0.9; x.fillStyle = 'rgba(230,236,255,' + (0.35 + r() * 0.6).toFixed(2) + ')'; x.beginPath(); x.arc(r() * px, r() * px, s * px / 512, 0, TAU); x.fill(); }
  return c;
}
function drawWindow(w, h) {
  const c = cv(w, h), x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#3a2a78'); g.addColorStop(0.5, '#7a2a5a'); g.addColorStop(1, '#2a1a40'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  const cols = ['#c94b6e', '#4b6ec9', '#d9a64b', '#6a4bc9', '#4bc9a6'], r = U.rng(5);
  for (let j = 0; j < 14; j++) for (let i = 0; i < 4; i++) { x.fillStyle = cols[Math.floor(r() * cols.length)]; x.globalAlpha = 0.35 + r() * 0.4; x.fillRect(i * w / 4 + 2, j * h / 14 + 2, w / 4 - 4, h / 14 - 4); }
  x.globalAlpha = 1; x.strokeStyle = '#120a18'; x.lineWidth = 4;
  for (let i = 1; i < 4; i++) { x.beginPath(); x.moveTo(i * w / 4, 0); x.lineTo(i * w / 4, h); x.stroke(); }
  x.beginPath(); x.arc(w / 2, h * 0.28, w * 0.3, 0, TAU); x.stroke();
  return c;
}

/* ───────────────────────── 掛載 ───────────────────────── */
function mount(host, opts) {
  opts = opts || {};
  const sk = SKINS[opts.skin] || SKINS.walnut;
  const listeners = { tap: new Set(), layout: new Set(), land: new Set() };
  const emit = (t, a) => listeners[t] && listeners[t].forEach((f) => { try { f(a); } catch (e) { /* 略過 */ } });
  const fail = (msg) => { const e = new Error(msg); e.code = 'W3D_NO_WEBGL'; return { ready: Promise.reject(e), dispose() {}, on() { return () => {}; } }; };
  if (!W3D.supported) return fail('這個裝置無法顯示立體棋盤');

  let dead = false, side = opts.side === 'b' ? 'b' : 'w';
  const stage = W3D.stage(host, { fov: 40, near: 0.02, far: 30, bg: sk.bg, shadows: true, exposure: sk.exposure, controls: { rotate: true, zoom: true, pan: false, rotateSpeed: 0.5, zoomSpeed: 0.6 }, autoStart: false });
  const scene = stage.scene, rig = stage.rig, cam = stage.camera;
  stage.canvas.style.opacity = '0'; stage.canvas.style.transition = 'opacity .8s cubic-bezier(.22,1,.36,1)';
  stage.fog(sk.bg, sk.fog[0], sk.fog[1]);
  const own = [], ownGeo = [], ownMat = [];
  const keepT = (t) => { own.push(t); return t; }, keepG = (g) => { ownGeo.push(g); return g; }, keepM = (m) => { m.userData.w3dKeep = true; ownMat.push(m); return m; };   // 畫質切換時不讓 W3D 換掉材質（棋子會一直新增，要用同一份）
  const lowQ = () => W3D.Q.tier === 'low';
  const world = new T.Group(); scene.add(world);

  // ── 解析度預算（iPad 上 bridge.js 會放大整頁，照實際顯示的大小算圖） ──
  let resK = 1;
  const BUDGET = { high: 1.6e6, mid: 1.0e6, low: 0.45e6 }, PRMAX = { high: 3, mid: 2.4, low: 1.6 };
  function applyPR() {
    if (dead) return;
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight), want = (window.devicePixelRatio || 1) * (stage.scale || 1);
    const pr = clamp(Math.min(want, Math.sqrt((BUDGET[W3D.Q.tier] || 1e6) / (w * h)), PRMAX[W3D.Q.tier] || 2) * resK, 0.75, 3);
    if (Math.abs(stage.renderer.getPixelRatio() - pr) > 0.01) { stage.renderer.setPixelRatio(pr); stage.renderer.setSize(w, h, false); }
  }

  // ── 燈 ──
  const fill = W3D.light.fill({ sky: sk.fill[0], ground: sk.fill[1], intensity: sk.fill[2] }); scene.add(fill);
  const key = W3D.light.key({ pos: [-0.9, 1.9, 1.1], target: [0, 0, 0], color: sk.key[0], intensity: sk.key[1], area: 0.75, far: 5, shadowSize: 2048, soft: 2, bias: -0.0004, normalBias: 0.01 });
  scene.add(key, key.target);
  const rim = W3D.light.point({ pos: [0.9, 0.7, -1.1], color: sk.rim[0], intensity: sk.rim[1], distance: 4, decay: 1.5 }); scene.add(rim);
  const spot = W3D.light.spot({ pos: [0, 1.4, 0], target: [0, 0, 0], color: '#fff2d8', intensity: 0, angle: 0.22, penumbra: 0.8, distance: 4, decay: 1.4, shadow: false });
  scene.add(spot, spot.target);
  stage.setEnv(sk.env, { intensity: sk.envK });

  // ── 桌面與棋盤 ──
  const table = new T.Mesh(keepG(new T.CylinderGeometry(1.35, 1.35, 0.04, 96)), keepM(sk.table())); table.position.y = -0.02; table.receiveShadow = true; world.add(table);
  const tot = 8 * S + BORDER * 2;
  const frame = new T.Mesh(keepG(GEO.roundedBox(tot, BH, tot, 0.012, 3)), keepM(sk.frame())); frame.position.y = BH / 2; frame.castShadow = true; frame.receiveShadow = true; world.add(frame);
  // 格子：淺色、深色各一個合併的 mesh；相鄰的格子木紋轉 90 度
  function squaresGeo(darkSq) {
    const pos = [], uv = [], nrm = [], idx = [];
    let n = 0;
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
      if (((f + r) % 2 === 0) !== darkSq) continue;   // a1 是深色格
      const x0 = (f - 4) * S, z0 = (3 - r) * S, rot = (f + r) % 4 < 2;
      const P = [[x0, z0 + S], [x0 + S, z0 + S], [x0 + S, z0], [x0, z0]];
      const UV = rot ? [[0, 0], [1, 0], [1, 1], [0, 1]] : [[0, 1], [0, 0], [1, 0], [1, 1]];
      const o = ((f * 7 + r * 3) % 5) * 0.17;   // 每格取不同的一段紋路
      P.forEach((p, i) => { pos.push(p[0], BT + 0.0006, p[1]); uv.push(UV[i][0] * 0.5 + o, UV[i][1] * 0.5 + o * 0.6); nrm.push(0, 1, 0); });
      idx.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4;   // 逆時針朝上（從上面看得到）
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nrm, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeBoundingSphere();
    return keepG(g);
  }
  const lightSq = new T.Mesh(squaresGeo(false), keepM(sk.light())), darkSq = new T.Mesh(squaresGeo(true), keepM(sk.dark()));
  lightSq.receiveShadow = darkSq.receiveShadow = true; world.add(lightSq, darkSq);
  // 邊框上的座標字
  const labPx = lowQ() ? 1024 : 2048, labTex = keepT(texOf(drawLabels(sk.label, side, labPx)));
  const labels = new T.Mesh(keepG(new T.PlaneGeometry(tot, tot).rotateX(-PI / 2)), keepM(new T.MeshBasicMaterial({ map: labTex, transparent: true, depthWrite: false, fog: false })));
  labels.position.y = BT + 0.0012; labels.renderOrder = 1; world.add(labels);
  if (sk.grid) {
    const gm = keepM(new T.MeshBasicMaterial({ map: keepT(texOf(drawGrid(lowQ() ? 512 : 1024))), transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false }));
    const grid = new T.Mesh(keepG(new T.PlaneGeometry(8 * S, 8 * S).rotateX(-PI / 2)), gm); grid.position.y = BT + 0.0014; grid.renderOrder = 2; world.add(grid);
    const edge = new T.Mesh(keepG(new T.TorusGeometry(0.62, 0.003, 6, 120)), keepM(new T.MeshBasicMaterial({ color: '#43f2ff', transparent: true, opacity: 0.8, blending: T.AdditiveBlending })));
    edge.rotation.x = PI / 2; edge.position.y = 0.002; world.add(edge);
  }
  if (sk.starfield) {
    const sm = keepM(new T.MeshBasicMaterial({ map: keepT(texOf(drawStars(lowQ() ? 512 : 1024, 9))), transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false }));
    const st = new T.Mesh(keepG(new T.PlaneGeometry(8 * S, 8 * S).rotateX(-PI / 2)), sm); st.position.y = BT + 0.0013; st.renderOrder = 2; world.add(st);
  }

  // ── 氛圍 ──
  const tickers = [];
  if (sk.candles) {
    [[-0.62, -0.42], [0.62, -0.42]].forEach((p, i) => {
      const c = FX.candle({ height: 0.16, radius: 0.018, wax: '#efe6d6', light: i === 0 && !lowQ(), intensity: 1.6, distance: 3, seed: i + 3 }); c.position.set(p[0], 0, p[1]); world.add(c);
    });
  }
  if (sk.windows) {
    const wt = keepT(texOf(drawWindow(128, 320))), wg = keepG(new T.ShapeGeometry(GEO.shape.arch(0.9, 2.3, 0.9), 16));
    { const uv = wg.attributes.uv, p = wg.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 0.9 + 0.5, p.getY(i) / 2.3); }
    const wm = keepM(new T.MeshBasicMaterial({ map: wt, fog: true }));
    [-1.6, 0, 1.6].forEach((x, i) => { const w = new T.Mesh(wg, wm); w.position.set(x, -0.4, -4.2 + (i === 1 ? -0.3 : 0)); world.add(w); });
  }
  let dust = null;
  if (!lowQ()) {
    dust = FX.dust(sk.petals ? 90 : 140, [2.6, 1.2, 2.6], { color: sk.dust, size: sk.petals ? 0.03 : 0.012, opacity: sk.petals ? 0.7 : 0.5, speed: 0.35 });
    dust.position.y = 0.6; world.add(dust);
  }

  // ── 棋子 ──
  const GEOS = {}; ['p', 'r', 'n', 'b', 'q', 'k'].forEach((t) => { GEOS[t] = keepG(pieceGeometry(t, lowQ())); });
  const cutG = keepG(mitreCut());
  const PM = { w: keepM(sk.w()), b: keepM(sk.b()) };
  const cutM = keepM(new T.MeshStandardMaterial({ color: '#0b0808', roughness: 0.6 }));
  const shadowM = keepM(new T.MeshBasicMaterial({ map: keepT(texOf(radial('rgba(0,0,0,.55)', 'rgba(0,0,0,0)', 64))), transparent: true, depthWrite: false }));
  const shadowG = keepG(new T.PlaneGeometry(0.9 * S, 0.9 * S).rotateX(-PI / 2));
  const coreM = sk.holo ? { w: keepM(new T.MeshBasicMaterial({ color: '#06262c', transparent: true, opacity: 0.55, depthWrite: false })), b: keepM(new T.MeshBasicMaterial({ color: '#2c0618', transparent: true, opacity: 0.55, depthWrite: false })) } : null;
  const pieces = [];     // { obj, sq, type, color }
  function makePiece(type, color) {
    const g = new T.Group();
    const m = new T.Mesh(GEOS[type], PM[color]); m.castShadow = !sk.glass && !sk.holo; m.receiveShadow = !sk.holo; g.add(m);
    if (type === 'b' && !sk.holo && !sk.glass) { const c = new T.Mesh(cutG, cutM); g.add(c); }
    if (sk.glass || sk.holo) { const s = new T.Mesh(shadowG, shadowM); s.position.y = 0.0008; s.renderOrder = 1; g.add(s); }
    if (coreM) { const c = new T.Mesh(GEOS[type], coreM[color]); c.scale.setScalar(0.9); c.position.y = 0.002; c.renderOrder = -1; g.add(c); }
    if (type === 'n') g.rotation.y = color === 'w' ? PI + 0.95 : 0.95;   // 騎士斜向對手，從玩家這邊看得到馬頭側面
    if (type === 'b') g.rotation.y = color === 'w' ? PI : 0;
    g.userData.piece = true;
    return g;
  }
  function place(p, sq) { const [x, z] = sqXZ(sq); p.obj.position.set(x, BT, z); p.sq = sq; }
  function clearPieces() { pieces.forEach((p) => world.remove(p.obj)); pieces.length = 0; capW.length = 0; capB.length = 0; }
  // 吃下來的棋子：排在棋盤兩側的桌面上
  const capW = [], capB = [];   // capW＝白方吃掉的（黑子），放在白方右手邊
  function capPose(byColor, i) {
    const sgn = byColor === 'w' ? 1 : -1, col = Math.floor(i / 8), row = i % 8;
    const x = sgn * (4 * S + BORDER + 0.07 + col * 0.075), z = sgn * (3.5 - row) * S * 0.92;
    return new T.Vector3(x, 0, z);
  }
  function addCaptured(byColor, type, from) {
    const list = byColor === 'w' ? capW : capB, p = { obj: makePiece(type, byColor === 'w' ? 'b' : 'w'), type, color: byColor === 'w' ? 'b' : 'w', sq: null };
    p.obj.scale.setScalar(0.72); list.push(p); world.add(p.obj);
    const to = capPose(byColor, list.length - 1);
    if (from) { p.obj.position.copy(from); return AN.tween(p.obj.position, to.toArray(), 520, { ease: 'inOut' }); }
    p.obj.position.copy(to); return Promise.resolve();
  }
  function set(list, o) {
    o = o || {};
    clearPieces();
    (list || []).forEach((q) => { const p = { obj: makePiece(q.type, q.color), type: q.type, color: q.color, sq: q.sq }; place(p, q.sq); world.add(p.obj); pieces.push(p); });
    const cap = o.captured || {};
    (cap.w || []).forEach((t) => addCaptured('w', t)); (cap.b || []).forEach((t) => addCaptured('b', t));
    select(null); mark({ last: o.last || null, check: o.check || null });
  }
  const at = (sq) => pieces.find((p) => p.sq === sq) || null;

  // ── 標記：選中、合法落點、上一步、將軍、提示 ──
  const acc = new T.Color(sk.accent);
  const sqG = keepG(new T.PlaneGeometry(S, S).rotateX(-PI / 2));
  const dotG = keepG(new T.CircleGeometry(0.15 * S, 24).rotateX(-PI / 2)), ringG = keepG(new T.RingGeometry(0.38 * S, 0.47 * S, 32).rotateX(-PI / 2));
  const mk = (color, op, blend) => keepM(new T.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, fog: false, blending: blend ? T.AdditiveBlending : T.NormalBlending }));
  const selM = mk(acc, 0.32), dotM = mk(acc, 0.62), ringM = mk(acc, 0.7), lastM = mk('#f2d16b', 0.26), hintM = mk('#7af0b4', 0.0, true);
  const checkTex = keepT(texOf(radial('rgba(255,60,60,1)', 'rgba(255,0,0,0)', 128)));
  const checkM = keepM(new T.MeshBasicMaterial({ map: checkTex, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, fog: false }));
  const ov = (g, m, y) => { const o = new T.Mesh(g, m); o.position.y = BT + (y || 0.0016); o.renderOrder = 3; o.visible = false; world.add(o); return o; };
  const selSq = ov(sqG, selM), lastA = ov(sqG, lastM), lastB = ov(sqG, lastM), hintA = ov(sqG, hintM), hintB = ov(sqG, hintM);
  const checkO = ov(keepG(new T.PlaneGeometry(1.5 * S, 1.5 * S).rotateX(-PI / 2)), checkM, 0.0018);
  const dots = []; for (let i = 0; i < 28; i++) { dots.push(ov(dotG, dotM, 0.002)); dots.push(ov(ringG, ringM, 0.002)); }
  const putOv = (o, sq) => { if (!sq) { o.visible = false; return; } const [x, z] = sqXZ(sq); o.position.x = x; o.position.z = z; o.visible = true; };
  let lifted = null;
  function select(sq, targets) {
    if (lifted) { const p = lifted; AN.tween(p.obj.position, { y: BT }, 160, { ease: 'outCubic' }); lifted = null; }
    dots.forEach((d) => { d.visible = false; });
    putOv(selSq, sq || null);
    if (!sq) return;
    const p = at(sq); if (p) { lifted = p; AN.tween(p.obj.position, { y: BT + 0.018 }, 200, { ease: 'outBack' }); }
    let di = 0, ri = 1;
    (targets || []).forEach((t) => { const o = t.capture ? dots[ri] : dots[di]; if (!o) return; if (t.capture) ri += 2; else di += 2; putOv(o, t.sq); });
  }
  let checkOn = false;
  function mark(o) {
    o = o || {};
    if ('last' in o) { putOv(lastA, o.last ? o.last[0] : null); putOv(lastB, o.last ? o.last[1] : null); }
    if ('check' in o) { putOv(checkO, o.check || null); checkOn = !!o.check; if (!checkOn) checkM.opacity = 0; }
  }
  let hintT = 0;
  function hint(from, to) { putOv(hintA, from); putOv(hintB, to); hintT = 2.6; }
  function sparkle(sq) {
    if (lowQ() || !sq) return;
    const [x, z] = sqXZ(sq);
    const d = FX.dust(46, 0.16, { color: '#ffe7a0', size: 0.012, opacity: 0, speed: 1.4, fixed: true }); d.position.set(x, BT + 0.08, z); world.add(d);
    const u = d.material.uniforms.uK; AN.tween(u, { value: 1 }, 260).then(() => AN.tween(u, { value: 0 }, 1300, { delay: 500 })).then(() => { world.remove(d); d.geometry.dispose(); d.material.dispose(); });
  }

  // ── 走棋動畫 ──
  function slide(p, to, ms, hop) {
    const [x, z] = sqXZ(to), from = p.obj.position.clone(), st = { k: 0 };
    p.sq = to;
    return AN.tween(st, { k: 1 }, ms, { ease: 'inOut', onUpdate: () => {
      const k = st.k; p.obj.position.set(lerp(from.x, x, k), BT + Math.sin(k * PI) * hop + (1 - k) * Math.max(0, from.y - BT), lerp(from.z, z, k));
    } });
  }
  function move(mv) {
    if (!mv) return Promise.resolve();
    const p = at(mv.from);
    if (lifted === p) lifted = null;      // 浮起的那顆直接從空中滑過去，不要先落回去
    select(null);
    if (!p) return Promise.resolve();
    const f0 = FILES.indexOf(mv.from[0]), r0 = +mv.from[1], f1 = FILES.indexOf(mv.to[0]), r1 = +mv.to[1];
    const dist = Math.hypot(f1 - f0, r1 - r0), ms = W3D.reduced ? 120 : clamp(240 + dist * 55, 260, 560);
    const hop = p.type === 'n' ? 0.05 : 0.012 + dist * 0.002;
    const flags = mv.flags || '', jobs = [];
    const capSq = flags.indexOf('e') >= 0 ? mv.epCapture : (flags.indexOf('c') >= 0 ? mv.to : null);
    const victim = capSq ? at(capSq) : null;
    if (victim) {
      victim.sq = null;
      const vi = pieces.indexOf(victim); if (vi >= 0) pieces.splice(vi, 1);
      // 被吃的子：等落子那一刻淡出、移到旁邊
      jobs.push(new Promise((res) => AN.tween({}, {}, 0, { delay: ms * 0.82, onDone: () => {
        world.remove(victim.obj);
        addCaptured(mv.color, victim.type, victim.obj.position.clone().setY(0.02)).then(res, res);
      } })));
    }
    jobs.push(slide(p, mv.to, ms, hop).then(() => emit('land', { capture: !!victim, castle: /[kq]/.test(flags), promotion: !!mv.promotion, check: !!mv.check })));
    if (flags.indexOf('k') >= 0 || flags.indexOf('q') >= 0) { const r = at(mv.rookFrom); if (r) jobs.push(new Promise((res) => AN.tween({}, {}, 0, { delay: ms * 0.35, onDone: () => slide(r, mv.rookTo, ms, 0.03).then(res, res) }))); }
    return Promise.all(jobs).then(() => {
      if (mv.promotion) {
        const i = pieces.indexOf(p); world.remove(p.obj);
        const np = { obj: makePiece(mv.promotion, mv.color), type: mv.promotion, color: mv.color, sq: mv.to }; place(np, mv.to); np.obj.scale.setScalar(0.4); world.add(np.obj);
        if (i >= 0) pieces[i] = np; else pieces.push(np);
        sparkle(mv.to);
        return AN.tween(np.obj.scale, 1, 420, { ease: 'outBack' });
      }
    }).then(() => { mark({ last: [mv.from, mv.to] }); });
  }

  // ── 鏡頭 ──
  // 取景：找最近的距離，讓整個棋盤（含邊框與後排棋子的高度）剛好放進畫面
  function homePose(sd) {
    const w = host.clientWidth || 1, h = host.clientHeight || 1, asp = w / h;
    const fov = asp < 0.75 ? 44 : asp < 1.1 ? 40 : 36, el = (asp < 0.75 ? 66 : asp < 1.1 ? 58 : 50) * D2R;
    const sgn = (sd || side) === 'b' ? -1 : 1, hw = tot / 2, t = Math.tan(fov * D2R / 2), look = [0, 0.02, 0];
    const pts = [[-hw, BT, hw], [hw, BT, hw], [-hw, BT, -hw], [hw, BT, -hw], [-hw + 0.06, 0.12, -hw + 0.06], [hw - 0.06, 0.12, -hw + 0.06]].map((q) => [q[0] * sgn, q[1], q[2] * sgn]);
    const mx = asp < 0.75 ? 0.965 : 0.93, my = 0.93;
    const at = (dist) => [look[0], look[1] + Math.sin(el) * dist, look[2] + sgn * Math.cos(el) * dist];
    const over = (dist) => {
      const P = at(dist), f = [look[0] - P[0], look[1] - P[1], look[2] - P[2]], fl = Math.hypot(f[0], f[1], f[2]);
      f[0] /= fl; f[1] /= fl; f[2] /= fl;
      const r = [-f[2], 0, f[0]], rl = Math.hypot(r[0], r[2]) || 1; r[0] /= rl; r[2] /= rl;
      const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
      let m = 0;
      pts.forEach((q) => {
        const d = [q[0] - P[0], q[1] - P[1], q[2] - P[2]], z = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
        if (z <= 0.01) { m = 9; return; }
        const x = d[0] * r[0] + d[2] * r[2], y = d[0] * u[0] + d[1] * u[1] + d[2] * u[2];
        m = Math.max(m, Math.abs(x) / (z * t * asp) / mx, Math.abs(y) / (z * t) / my);
      });
      return m;
    };
    let lo = 0.4, hi = 4;
    for (let i = 0; i < 26; i++) { const mid = (lo + hi) / 2; if (over(mid) > 1) lo = mid; else hi = mid; }
    return { pos: at(clamp(hi, 0.6, 3.4)), look, fov };
  }
  let userMoved = false, camBusy = false;
  rig.on('start', () => { if (!camBusy) userMoved = true; });
  function shot(pose, ms) { camBusy = true; return rig.flyTo(pose, ms == null ? 900 : ms).then(() => { camBusy = false; }, () => { camBusy = false; }); }
  rig.set({ minDist: 0.45, maxDist: 3.4, minPolar: 0.12, maxPolar: 1.32, rotate: true, zoom: true, pan: false });
  function home(ms) { userMoved = false; return shot(homePose(), ms == null ? 800 : ms); }
  function flip(sd) {
    side = sd === 'b' ? 'b' : 'w';
    labTex.image = drawLabels(sk.label, side, labPx); labTex.needsUpdate = true;
    // 繞著棋盤轉過去，不要穿過棋盤
    const p0 = cam.position.clone(), target = homePose(side), st = { k: 0 }, r0 = Math.hypot(p0.x, p0.z), a0 = Math.atan2(p0.x, p0.z), a1 = a0 + PI;
    camBusy = true;
    return AN.tween(st, { k: 1 }, W3D.reduced ? 10 : 1100, { ease: 'inOut', onUpdate: () => {
      const a = lerp(a0, a1, st.k), r = lerp(r0, Math.hypot(target.pos[0], target.pos[2] - target.look[2]), st.k);
      rig.jump({ pos: [Math.sin(a) * r, lerp(p0.y, target.pos[1], st.k), Math.cos(a) * r], look: [0, 0.02, lerp(-target.look[2], target.look[2], st.k)], fov: target.fov });
    } }).then(() => { camBusy = false; userMoved = false; rig.jump(homePose()); });
  }
  function mate(kingSq) {
    const p = at(kingSq); if (!p) return Promise.resolve();
    const [x, z] = sqXZ(kingSq), sgn = side === 'b' ? -1 : 1;
    spot.position.set(x, 1.2, z + 0.2 * sgn); spot.target.position.set(x, BT, z); spot.target.updateMatrixWorld(); AN.tween(spot, { intensity: 22 }, 700);
    const j1 = shot({ pos: [x + 0.28, BT + 0.32, z + 0.42 * sgn], look: [x, BT + 0.08, z], fov: 34 }, 1300);
    const dir = p.color === 'w' ? -1 : 1;
    const j2 = new Promise((res) => AN.tween({}, {}, 0, { delay: 900, onDone: () => {
      AN.tween(p.obj.rotation, { x: dir * 1.48 }, 900, { ease: 'in' }).then(() => AN.tween(p.obj.position, { y: BT + 0.02 }, 120)).then(res, res);
      AN.tween(p.obj.position, { z: p.obj.position.z + dir * 0.06 }, 900, { ease: 'in' });
    } }));
    return Promise.all([j1, j2]);
  }

  // ── 點選：先看有沒有點到棋子，沒有再看棋盤上的格子 ──
  stage.on('tap', (ev) => {
    let sq = null;
    const hit = ev.pick(pieces.map((p) => p.obj));
    if (hit) { let o = hit.object; while (o && !o.userData.piece) o = o.parent; const p = pieces.find((q) => q.obj === o); if (p) sq = p.sq; }
    if (!sq) { const pt = stage.pointOnPlane(ev.x, ev.y, BT); if (pt) sq = xzSq(pt.x, pt.z); }
    emit('tap', sq);
  });

  // ── 每幀 ──
  let lastCam = '', clk = 0, slowT = 0, slowAcc = 0, slowN = 0, slowStep = 0;
  stage.add((dt) => {
    clk += dt;
    if (checkOn) checkM.opacity = 0.5 + 0.35 * Math.sin(clk * 4.2);
    if (hintT > 0) { hintT -= dt; hintM.opacity = hintT > 0 ? 0.5 * Math.min(1, hintT) * (0.6 + 0.4 * Math.sin(clk * 7)) : 0; if (hintT <= 0) { hintA.visible = hintB.visible = false; } }
    tickers.forEach((f) => f(dt));
    const e = cam.matrixWorld.elements, sig = (e[12] * 1000 | 0) + ',' + (e[13] * 1000 | 0) + ',' + (e[14] * 1000 | 0) + ',' + (host.clientWidth | 0) + 'x' + (host.clientHeight | 0);
    if (sig !== lastCam) { lastCam = sig; emit('layout'); }
    if (W3D.quality !== 'auto' || slowStep > 2) return;
    slowT += dt; if (slowT < 3) return;
    slowAcc += dt; slowN++; if (slowN < 45) return;
    const avg = slowAcc / slowN; slowAcc = 0; slowN = 0;
    if (avg < 1 / 26) return;
    slowStep++; slowT = 1.5;
    if (slowStep === 1) { resK = 0.8; applyPR(); }
    else if (slowStep === 2) { stage.renderer.shadowMap.enabled = false; scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); }); resK = 0.66; applyPR(); }
    else if (opts.onSlow) opts.onSlow();
  });
  stage.on('quality', applyPR);
  stage.on('resize', () => { applyPR(); if (!userMoved && !camBusy) rig.jump(homePose()); });

  set(opts.pieces || [], { captured: opts.captured });
  rig.jump(homePose());
  applyPR();
  const ready = (async () => {
    await W3D.preload(['walnut', 'oak', 'lacquer', 'leather', 'marble', 'blackStone', 'velvet', 'ceramic', 'pearl', 'darkWood', 'plaster', 'brass', 'silver', 'chrome'].filter((k) => MAT[k]), () => {}).catch(() => {});
    if (dead) throw new Error('disposed');
    stage.start();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    if (dead) throw new Error('disposed');
    stage.canvas.style.opacity = '1';
    return true;
  })();
  ready.catch(() => { /* 呼叫端處理 */ });

  return {
    ready, stage,
    get userMoved() { return userMoved; },
    get side() { return side; },
    set, select, move, mark, hint, sparkle, flip, mate, home,
    toScreen(sq) { const [x, z] = sqXZ(sq); return stage.toScreen(new T.Vector3(x, BT + 0.05, z)); },
    on(t, cb) { if (!listeners[t]) return () => {}; listeners[t].add(cb); return () => listeners[t].delete(cb); },
    pause(on) { stage.timeScale = on ? 0 : 1; },
    resize() { stage.resize(); },
    stats() { const s = stage.stats; return { calls: s.calls, triangles: s.triangles, fps: s.fps, tier: W3D.Q.tier, pr: stage.renderer.getPixelRatio() }; },
    dispose() {
      if (dead) return; dead = true;
      try { stage.dispose(); } catch (e) { /* 略過 */ }
      own.forEach((t) => { try { t.dispose(); } catch (e) { /* 略過 */ } });
      ownGeo.forEach((g) => { try { g.dispose(); } catch (e) { /* 略過 */ } });
      ownMat.forEach((m) => { try { m.dispose(); } catch (e) { /* 略過 */ } });
      Object.keys(listeners).forEach((k) => listeners[k].clear());
    }
  };
}

const CC3D = {
  mount,
  get supported() { return W3D.supported; },
  SKINS: SKIN_IDS.map((id) => ({ id, code: SKINS[id].code, zh: SKINS[id].zh, en: SKINS[id].en, note: SKINS[id].note }))
};
if (typeof window !== 'undefined') window.CC3D = CC3D;
export default CC3D;

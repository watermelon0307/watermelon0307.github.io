/* 餘溫棋藝俱樂部 · 中國象棋 XIANGQI CLUB —— 3D 棋盤（os/xq-3d.js，ES module，建在 os/w3d.js 上）
 *
 * xq.js 用 import('./xq-3d.js') 延遲載入；不支援 WebGL2、載入失敗或跑不動時，xq.js 改用平面棋盤，規則與流程完全一樣。
 * 這個檔案只負責畫面：不判斷規則。合法與否、輪到誰，全部由 xq-engine.js 決定，這裡只收結果來演。
 * 棋盤：九路十線、楚河漢界、九宮斜線、炮兵位記號、兩邊的路數，畫在棋盤面上；棋子：有厚度、有倒角與刻線的圓形棋子，字是霞鶩文楷。
 * 六款棋盤：X01 楚河漢界｜X02 白玉青山｜X03 玄金帝都｜X04 水墨江山｜X05 落櫻棋夢｜X06 新霓戰局（只換材質、光與氛圍）。
 *
 * XQ3D.mount(host, { skin, side:'w'|'b', pieces:[{ sq, type, color }], captured:{ w:[type], b:[type] }, onSlow() }) → ctl
 *   ctl.ready  ctl.set(pieces, { captured, last, check })  ctl.select(sq, targets)  ctl.move(mv) → Promise
 *   ctl.mark({ last, check })  ctl.hint(from, to)  ctl.sparkle(sq)  ctl.flip(side)  ctl.mate(kingSq)  ctl.home(ms)
 *   ctl.on('tap'|'layout'|'land', cb)  ctl.pause(b)  ctl.resize()  ctl.stats()  ctl.dispose()  ctl.toScreen(sq)  ctl.userMoved  ctl.side
 *   座標：a0～i9（a～i 是紅方由左到右的直線，0 是紅方底線）。
 */
import W3D from './w3d.js';

const T = W3D.T, U = W3D.util, MAT = W3D.mat, GEO = W3D.geo, FX = W3D.fx, AN = W3D.anim;
const TAU = Math.PI * 2, PI = Math.PI, D2R = PI / 180;
const clamp = U.clamp, lerp = U.lerp;
const S = 0.1;                              // 交叉點間距 10 公分
const MG = 0.68 * S, FR = 0.06, BH = 0.045; // 外線到棋盤邊的留白、外框寬、厚
const HX = 4 * S + MG, HZ = 4.5 * S + MG;   // 棋盤面半寬、半深
const BT = BH + 0.002;                       // 棋盤面高度
const PR = 0.445, PH = 0.3;                  // 棋子半徑、厚（單位：格）
const FILES = 'abcdefghi';
const FONT = '"LXGW WenKai TC","Kaiti TC","STKaiti","BiauKai","Noto Serif TC",serif';
const FACE = { w: { k: '帥', a: '仕', b: '相', n: '傌', r: '俥', c: '炮', p: '兵' }, b: { k: '將', a: '士', b: '象', n: '馬', r: '車', c: '砲', p: '卒' } };

/* ───────────────────────── 六款棋盤 ───────────────────────── */
const SKINS = {
  wood: {
    code: 'X01', zh: '楚河漢界', en: 'River Border', bg: '#140d08', fog: [3.4, 9], env: 'warm-room', envK: 0.75, exposure: 1.05,
    board: () => MAT.oak({ color: '#f3d8a6' }), frame: () => MAT.walnut({}), table: () => MAT.velvet({ color: '#2a1a12' }),
    w: () => MAT.oak({ color: '#f7e3ba' }), b: () => MAT.oak({ color: '#f7e3ba' }),
    line: '#4a2c14', ink: { w: '#b0150c', b: '#120d0a' }, ring: { w: 'rgba(160,30,20,.7)', b: 'rgba(30,20,14,.65)' }, faceBg: ['#fff4da', '#efd6a2'],
    accent: '#ffd98a', key: ['#ffe2bd', 3.1], fill: ['#a08470', '#20140c', 0.6], rim: ['#ffb36a', 1.2], dust: '#ffd9a0'
  },
  jade: {
    code: 'X02', zh: '白玉青山', en: 'Jade Mountains', bg: '#cfdcd5', fog: [2.6, 7.5], env: 'studio', envK: 0.95, exposure: 1.06,
    board: () => MAT.marble({ tone: 'white', color: '#e6eee4', polish: 0.75 }), frame: () => MAT.lacquer({ color: '#2f5a4a', roughness: 0.25 }), table: () => MAT.marble({ tone: 'green', polish: 0.55 }),
    w: () => MAT.marble({ tone: 'white', color: '#f7f3e8', polish: 0.85 }), b: () => MAT.opticalGlass({ variant: 'frosted', tint: '#2f9a72', roughness: 0.28 }),
    line: '#3f6a5a', ink: { w: '#b01a10', b: '#f4fff9' }, ring: { w: 'rgba(176,36,24,.6)', b: 'rgba(240,255,248,.6)' }, glassB: true,
    faceBg: { w: ['#fffdf7', '#e9e3d2'], b: ['#2f8d69', '#14513b'] },
    accent: '#a4e3c4', key: ['#fbfff8', 2.8], fill: ['#dfeee6', '#2a3a34', 0.8], rim: ['#c8ffe6', 1.0], dust: '#e8fff4', mountains: ['#7fa596', '#a9c4b8', '#cfdcd5']
  },
  gold: {
    code: 'X03', zh: '玄金帝都', en: 'Gilded Ebony', bg: '#0a0706', fog: [3.0, 8.5], env: 'candle', envK: 0.8, exposure: 1.12,
    board: () => MAT.darkWood({ color: '#2a1d16' }), frame: () => MAT.brass({ polish: 0.7 }), table: () => MAT.blackStone({ polish: 0.9, color: '#08070a' }),
    w: () => MAT.lacquer({ color: '#2c1f18', roughness: 0.22 }), b: () => MAT.lacquer({ color: '#2c1f18', roughness: 0.22 }),
    line: '#e0bb66', goldLines: true, ink: { w: '#ff5a45', b: '#f0cf7a' }, ring: { w: 'rgba(240,200,110,.7)', b: 'rgba(240,200,110,.7)' }, rimGold: true,
    faceBg: { w: ['#3a1a12', '#1c0b07'], b: ['#30251a', '#140f0a'] },
    accent: '#e9c46a', key: ['#ffe6bf', 2.8], fill: ['#6a5040', '#0a0706', 0.55], rim: ['#ffb070', 1.3], dust: '#ffd98a', candles: true
  },
  ink: {
    code: 'X04', zh: '水墨江山', en: 'Ink Landscape', bg: '#d8d2c6', fog: [2.6, 7], env: 'studio', envK: 0.85, exposure: 1.04,
    board: () => MAT.paper({ color: '#efe7d4' }), frame: () => MAT.darkWood({ color: '#2b2622' }), table: () => MAT.plaster({ color: '#cfc7b8' }),
    w: () => MAT.ceramic({ color: '#f8f4ea' }), b: () => MAT.ceramic({ color: '#2a2724' }),
    line: '#1e1d1b', inkLines: true, ink: { w: '#ad140b', b: '#f6f1e6' }, ring: { w: 'rgba(173,20,11,.6)', b: 'rgba(246,241,230,.55)' },
    faceBg: { w: ['#fffcf3', '#e9e1cd'], b: ['#3a3530', '#181513'] },
    accent: '#e8a27a', key: ['#fffaf0', 2.9], fill: ['#f2ede2', '#5a5550', 0.85], rim: ['#ffffff', 0.8], dust: '#ffffff', mountains: ['#5a5a58', '#8d8b86', '#bdb8ae'], noDust: true
  },
  sakura: {
    code: 'X05', zh: '落櫻棋夢', en: 'Sakura Dream', bg: '#2d1520', fog: [3.2, 9.5], env: 'studio', envK: 0.95, exposure: 1.08,
    board: () => MAT.ceramic({ color: '#fae6ea' }), frame: () => MAT.lacquer({ color: '#e3a6b8', roughness: 0.3 }), table: () => MAT.plaster({ color: '#f3e2e8' }),
    w: () => MAT.ceramic({ color: '#fff8f8' }), b: () => MAT.ceramic({ color: '#5a3a5c' }),
    line: '#a8627a', ink: { w: '#c41d4c', b: '#ffe6ee' }, ring: { w: 'rgba(196,29,76,.6)', b: 'rgba(255,214,228,.6)' },
    faceBg: { w: ['#fffafb', '#f7dfe6'], b: ['#6c4870', '#3b2341'] },
    accent: '#ffb7cb', key: ['#fff2f4', 3.0], fill: ['#f6d8e2', '#6a4a5a', 0.85], rim: ['#ffc0d4', 1.1], dust: '#ffb6cc', petals: true
  },
  neon: {
    code: 'X06', zh: '新霓戰局', en: 'Neon Battle', bg: '#05060c', fog: [3.0, 9], env: 'neon', envK: 0.8, exposure: 1.05,
    board: () => MAT.lacquer({ color: '#070b18' }), frame: () => MAT.lacquer({ color: '#10142a', roughness: 0.22 }), table: () => MAT.blackStone({ polish: 0.9, color: '#090a12' }),
    w: () => MAT.hologram({ color: '#ff4f7a', lines: 420, opacity: 1 }), b: () => MAT.hologram({ color: '#43f2ff', lines: 420, opacity: 1 }),
    line: '#43f2ff', neon: true, holo: true, ink: { w: '#ff8aa8', b: '#8ff9ff' }, ring: { w: 'rgba(255,79,122,.9)', b: 'rgba(67,242,255,.9)' },
    faceBg: { w: ['#2a0918', '#0c020a'], b: ['#06202a', '#020a10'] },
    accent: '#43f2ff', key: ['#c8e8ff', 2.0], fill: ['#3a4a7a', '#06060c', 0.5], rim: ['#ff4fa8', 1.6], dust: '#43f2ff'
  }
};
const SKIN_IDS = Object.keys(SKINS);

/* ───────────────────────── 小工具 ───────────────────────── */
function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; }
function texOf(c) { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; }
function radial(c0, c1, n) { const c = cv(n || 128), x = c.getContext('2d'), g = x.createRadialGradient(c.width / 2, c.height / 2, 0, c.width / 2, c.height / 2, c.width / 2); g.addColorStop(0, c0); g.addColorStop(1, c1); x.fillStyle = g; x.fillRect(0, 0, c.width, c.height); return c; }
const sqXZ = (sq) => { const f = FILES.indexOf(sq[0]), r = +sq.slice(1); return [(f - 4) * S, (4.5 - r) * S]; };
const xzSq = (x, z) => {
  const f = Math.round(x / S + 4), r = Math.round(4.5 - z / S);
  if (f < 0 || f > 8 || r < 0 || r > 9) return null;
  if (Math.hypot(x - (f - 4) * S, z - (4.5 - r) * S) > 0.56 * S) return null;
  return FILES[f] + r;
};

/* 棋盤面的線、楚河漢界、路數（畫在透明畫布上，疊在棋盤材質上面） */
function drawBoard(sk, px) {
  const W = px, H = Math.round(px * HZ / HX), c = cv(W, H), x = c.getContext('2d'), k = W / (2 * HX);
  const P = (f, r) => [W / 2 + (f - 4) * S * k, H / 2 - (r - 4.5) * S * k];
  x.clearRect(0, 0, W, H);
  const lw = Math.max(2, W / 380);
  x.strokeStyle = sk.line; x.fillStyle = sk.line; x.lineCap = 'round';
  if (sk.neon) { x.shadowColor = sk.line; x.shadowBlur = W / 120; }
  if (sk.inkLines) { x.globalAlpha = 0.92; }
  const seg = (a, b, w) => { x.lineWidth = w || lw; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke(); };
  for (let r = 0; r <= 9; r++) seg(P(0, r), P(8, r));
  for (let f = 0; f <= 8; f++) { if (f === 0 || f === 8) seg(P(f, 0), P(f, 9)); else { seg(P(f, 0), P(f, 4)); seg(P(f, 5), P(f, 9)); } }
  seg(P(3, 0), P(5, 2)); seg(P(5, 0), P(3, 2)); seg(P(3, 7), P(5, 9)); seg(P(5, 7), P(3, 9));
  // 外框雙線
  const o = 0.24 * S * k, a = P(0, 9), b = P(8, 0);
  x.lineWidth = lw * 2.2; x.strokeRect(a[0] - o, a[1] - o, b[0] - a[0] + 2 * o, b[1] - a[1] + 2 * o);
  // 炮位、兵位記號
  const g = 0.09 * S * k, l = 0.2 * S * k;
  [[1, 2], [7, 2], [1, 7], [7, 7], [0, 3], [2, 3], [4, 3], [6, 3], [8, 3], [0, 6], [2, 6], [4, 6], [6, 6], [8, 6]].forEach((m) => {
    const p = P(m[0], m[1]);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach((d) => {
      const ff = m[0] + d[0]; if (ff < 0 || ff > 8) return;
      const px0 = p[0] + d[0] * g, py0 = p[1] + d[1] * g;
      x.lineWidth = lw * 0.9; x.beginPath(); x.moveTo(px0 + d[0] * l, py0); x.lineTo(px0, py0); x.lineTo(px0, py0 + d[1] * l); x.stroke();
    });
  });
  // 楚河漢界（楚河朝紅方、漢界朝黑方）
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '700 ' + Math.round(0.62 * S * k) + 'px ' + FONT;
  const yR = H / 2, put = (t, cx, cy, rot) => { x.save(); x.translate(cx, cy); x.rotate(rot); x.fillText(t, 0, 0); x.restore(); };
  if (sk.inkLines) x.globalAlpha = 0.8;
  put('楚', P(1.6, 0)[0], yR, 0); put('河', P(2.6, 0)[0], yR, 0); put('漢', P(6.4, 0)[0], yR, PI); put('界', P(5.4, 0)[0], yR, PI);
  // 兩邊的路數：紅方（下）一～九由右到左，黑方（上）1～9 由黑方的右到左
  x.globalAlpha = sk.inkLines ? 0.75 : 0.85; x.shadowBlur = 0;
  x.font = '700 ' + Math.round(0.26 * S * k) + 'px ' + FONT;
  const CN = '一二三四五六七八九';
  for (let f = 0; f <= 8; f++) {
    const pb = P(f, 0), pt = P(f, 9);
    put(CN[8 - f], pb[0], pb[1] + 0.5 * S * k, 0);
    put(String(f + 1), pt[0], pt[1] - 0.5 * S * k, PI);
  }
  return c;
}
/* 棋子正面的字（加一圈細線，讓字和刻槽的顏色呼應） */
function drawFace(sk, color, type, px, c) {
  c = c || cv(px); const x = c.getContext('2d'), m = px / 2;
  x.clearRect(0, 0, px, px);
  // 不透明的底：透明貼圖縮小時字會被稀釋變淡，所以每款都鋪一層和棋子同色系的底
  const fb = sk.faceBg && (Array.isArray(sk.faceBg) ? sk.faceBg : sk.faceBg[color]);
  if (fb) { const g = x.createRadialGradient(m * 0.8, m * 0.75, 0, m, m, m); g.addColorStop(0, fb[0]); g.addColorStop(1, fb[1]); x.fillStyle = g; x.beginPath(); x.arc(m, m, m, 0, TAU); x.fill(); }
  x.strokeStyle = sk.ring[color]; x.lineWidth = px * 0.018; x.beginPath(); x.arc(m, m, px * 0.455, 0, TAU); x.stroke();
  x.fillStyle = sk.ink[color]; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '700 ' + Math.round(px * 0.62) + 'px ' + FONT;
  if (sk.neon) { x.shadowColor = sk.ink[color]; x.shadowBlur = px * 0.06; }
  x.fillText(FACE[color][type], m, m + px * 0.03);
  if (sk.neon) x.fillText(FACE[color][type], m, m + px * 0.03);
  else { x.lineJoin = 'round'; x.strokeStyle = sk.ink[color]; x.lineWidth = px * 0.014; x.strokeText(FACE[color][type], m, m + px * 0.03); } // 筆畫加粗一點，遠看才不會糊
  return c;
}
/* 遠山（水墨或青山）：幾層山脊，由近到遠越來越淡 */
function drawMountains(cols, w, h, seed) {
  const c = cv(w, h), x = c.getContext('2d'), r = U.rng(seed || 7);
  x.clearRect(0, 0, w, h);
  cols.slice().reverse().forEach((col, li) => {
    const base = h * (0.55 + li * 0.13), amp = h * (0.32 - li * 0.06), ph = r() * 10, ph2 = r() * 10;
    x.beginPath(); x.moveTo(0, h);
    for (let i = 0; i <= 160; i++) {
      const u = i / 160, y = base - amp * (0.55 * Math.pow(Math.abs(Math.sin(u * 3.1 + ph)), 1.6) + 0.3 * Math.abs(Math.sin(u * 7.3 + ph2)) + 0.15 * Math.sin(u * 23 + li));
      x.lineTo(u * w, y);
    }
    x.lineTo(w, h); x.closePath();
    const g = x.createLinearGradient(0, base - amp, 0, h); g.addColorStop(0, col); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.globalAlpha = 0.85 - li * 0.18; x.fill();
  });
  return c;
}

/* 棋子：圓形、有倒角、頂面外圈一道刻槽 */
function discGeometry(seg) {
  const P = [[0, 0], [0.4, 0], [0.43, 0.012], [0.445, 0.042], [0.445, 0.25], [0.436, 0.282], [0.412, 0.3], [0.376, 0.3], [0.366, 0.291], [0.354, 0.3], [0, 0.3]];
  const g = new T.LatheGeometry(P.map((p) => new T.Vector2(p[0] * S, p[1] * S)), seg);
  g.computeVertexNormals();
  return g;
}

/* ───────────────────────── 掛載 ───────────────────────── */
function mount(host, opts) {
  opts = opts || {};
  const sk = SKINS[opts.skin] || SKINS.wood;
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
  const keepT = (t) => { own.push(t); return t; }, keepG = (g) => { ownGeo.push(g); return g; }, keepM = (m) => { m.userData.w3dKeep = true; ownMat.push(m); return m; };
  const lowQ = () => W3D.Q.tier === 'low';
  const world = new T.Group(); scene.add(world);

  let resK = 1;
  const BUDGET = { high: 1.6e6, mid: 1.0e6, low: 0.45e6 }, PRMAX = { high: 3, mid: 2.4, low: 1.6 };
  function applyPR() {
    if (dead) return;
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight), want = (window.devicePixelRatio || 1) * (stage.scale || 1);
    const pr = clamp(Math.min(want, Math.sqrt((BUDGET[W3D.Q.tier] || 1e6) / (w * h)), PRMAX[W3D.Q.tier] || 2) * resK, 0.75, 3);
    if (Math.abs(stage.renderer.getPixelRatio() - pr) > 0.01) { stage.renderer.setPixelRatio(pr); stage.renderer.setSize(w, h, false); }
  }

  // ── 燈 ──
  scene.add(W3D.light.fill({ sky: sk.fill[0], ground: sk.fill[1], intensity: sk.fill[2] }));
  const key = W3D.light.key({ pos: [-0.9, 2.0, 1.2], target: [0, 0, 0], color: sk.key[0], intensity: sk.key[1], area: 0.8, far: 5, shadowSize: 2048, soft: 2, bias: -0.0004, normalBias: 0.01 });
  scene.add(key, key.target);
  scene.add(W3D.light.point({ pos: [0.9, 0.7, -1.2], color: sk.rim[0], intensity: sk.rim[1], distance: 4, decay: 1.5 }));
  const spot = W3D.light.spot({ pos: [0, 1.4, 0], target: [0, 0, 0], color: '#fff2d8', intensity: 0, angle: 0.22, penumbra: 0.8, distance: 4, decay: 1.4, shadow: false });
  scene.add(spot, spot.target);
  stage.setEnv(sk.env, { intensity: sk.envK });

  // ── 桌面與棋盤 ──
  const table = new T.Mesh(keepG(new T.CylinderGeometry(1.5, 1.5, 0.04, 96)), keepM(sk.table())); table.position.y = -0.02; table.receiveShadow = true; world.add(table);
  const TW = 2 * HX + 2 * FR, TD = 2 * HZ + 2 * FR;
  const frame = new T.Mesh(keepG(GEO.roundedBox(TW, BH, TD, 0.014, 3)), keepM(sk.frame())); frame.position.y = BH / 2; frame.castShadow = true; frame.receiveShadow = true; world.add(frame);
  const inlay = new T.Mesh(keepG(GEO.roundedBox(2 * HX, 0.006, 2 * HZ, 0.002, 2, { uv: 'world', uvUnit: 0.6 })), keepM(sk.board())); inlay.position.y = BT - 0.003; inlay.receiveShadow = true; world.add(inlay);
  const boardPx = lowQ() ? 1024 : 2048, boardTex = keepT(texOf(drawBoard(sk, boardPx)));
  const lineMat = sk.goldLines ? new T.MeshStandardMaterial({ map: boardTex, transparent: true, depthWrite: false, metalness: 0.85, roughness: 0.32, envMapIntensity: 1.3 })
    : new T.MeshBasicMaterial({ map: boardTex, transparent: true, depthWrite: false, fog: false, blending: sk.neon ? T.AdditiveBlending : T.NormalBlending });
  const lines = new T.Mesh(keepG(new T.PlaneGeometry(2 * HX, 2 * HZ).rotateX(-PI / 2)), keepM(lineMat)); lines.position.y = BT + 0.0006; lines.renderOrder = 1; world.add(lines);

  // ── 氛圍 ──
  if (sk.candles) {
    [[-0.66, -0.5], [0.66, -0.5]].forEach((p, i) => {
      const c = FX.candle({ height: 0.16, radius: 0.018, wax: '#efe6d6', light: i === 0 && !lowQ(), intensity: 1.6, distance: 3, seed: i + 3 }); c.position.set(p[0], 0, p[1]); world.add(c);
    });
  }
  if (sk.mountains) {
    const mt = keepT(texOf(drawMountains(sk.mountains, 1024, 384, 11)));
    const m = new T.Mesh(keepG(new T.PlaneGeometry(9, 3.4)), keepM(new T.MeshBasicMaterial({ map: mt, transparent: true, depthWrite: false, fog: false, opacity: 0.9 })));
    m.position.set(0, 0.2, -4.4); world.add(m);
  }
  if (sk.neon) {
    const edge = new T.Mesh(keepG(new T.TorusGeometry(0.74, 0.003, 6, 120)), keepM(new T.MeshBasicMaterial({ color: '#43f2ff', transparent: true, opacity: 0.8, blending: T.AdditiveBlending })));
    edge.rotation.x = PI / 2; edge.position.y = 0.002; world.add(edge);
  }
  let dust = null;
  if (!lowQ() && !sk.noDust) {
    dust = FX.dust(sk.petals ? 90 : 120, [2.8, 1.2, 2.8], { color: sk.dust, size: sk.petals ? 0.03 : 0.012, opacity: sk.petals ? 0.7 : 0.45, speed: 0.35 });
    dust.position.y = 0.6; world.add(dust);
  }

  // ── 棋子 ──
  const discG = keepG(discGeometry(lowQ() ? 28 : 44));
  const faceG = keepG(new T.CircleGeometry(0.352 * S, lowQ() ? 28 : 44).rotateX(-PI / 2));
  const rimG = sk.rimGold ? keepG(new T.TorusGeometry(0.438 * S, 0.012 * S, 8, lowQ() ? 32 : 56).rotateX(PI / 2)) : null;
  const rimM = sk.rimGold ? keepM(MAT.brass({ polish: 0.85 })) : null;
  const PM = { w: keepM(sk.w()), b: keepM(sk.b()) };
  const facePx = lowQ() ? 160 : 256, FACES = { w: {}, b: {} }, FACE_C = { w: {}, b: {} };
  ['w', 'b'].forEach((c) => ['k', 'a', 'b', 'n', 'r', 'c', 'p'].forEach((t) => {
    const can = drawFace(sk, c, t, facePx); FACE_C[c][t] = can;
    const tex = keepT(texOf(can));
    FACES[c][t] = keepM(sk.neon ? new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2 })
      : new T.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.86, metalness: sk.goldLines && c === 'b' ? 0.55 : 0, envMapIntensity: sk.goldLines ? 0.8 : 0.3, polygonOffset: true, polygonOffsetFactor: -2,
        emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: sk.glassB && c === 'b' ? 0.2 : 0.06 })); // 字面做霧面，亮色棋盤的反光才不會把紅字洗成粉紅
  }));
  // 字型載入完再重畫一次字（第一次可能還是系統字）
  try {
    if (document.fonts && document.fonts.load) {
      document.fonts.load('700 64px "LXGW WenKai TC"', '帥仕相傌俥炮兵將士象馬車砲卒楚河漢界一二三').then(() => {
        if (dead) return;
        ['w', 'b'].forEach((c) => Object.keys(FACE_C[c]).forEach((t) => { drawFace(sk, c, t, facePx, FACE_C[c][t]); FACES[c][t].map.needsUpdate = true; }));
        boardTex.image = drawBoard(sk, boardPx); boardTex.needsUpdate = true;
      }, () => {});
    }
  } catch (e) { /* 略過 */ }
  const shadowM = keepM(new T.MeshBasicMaterial({ map: keepT(texOf(radial('rgba(0,0,0,.5)', 'rgba(0,0,0,0)', 64))), transparent: true, depthWrite: false }));
  const shadowG = keepG(new T.PlaneGeometry(1.05 * S, 1.05 * S).rotateX(-PI / 2));
  const pieces = [];
  function makePiece(type, color) {
    const g = new T.Group();
    const m = new T.Mesh(discG, PM[color]); m.castShadow = !sk.holo && !(sk.glassB && color === 'b'); m.receiveShadow = !sk.holo; g.add(m);
    const face = new T.Group(); face.position.y = PH * S + 0.0005; face.rotation.y = side === 'b' ? PI : 0;
    const f = new T.Mesh(faceG, FACES[color][type]); f.renderOrder = 2; face.add(f); g.add(face);
    if (rimG) { const r = new T.Mesh(rimG, rimM); r.position.y = PH * S - 0.004; g.add(r); }
    if (sk.holo || (sk.glassB && color === 'b')) { const s = new T.Mesh(shadowG, shadowM); s.position.y = 0.0008; s.renderOrder = 1; g.add(s); }
    g.userData.piece = true; g.userData.face = face;
    return g;
  }
  function place(p, sq) { const [x, z] = sqXZ(sq); p.obj.position.set(x, BT, z); p.sq = sq; }
  function clearPieces() { pieces.forEach((p) => world.remove(p.obj)); pieces.length = 0; capList.w.forEach((p) => world.remove(p.obj)); capList.b.forEach((p) => world.remove(p.obj)); capList.w.length = 0; capList.b.length = 0; }
  // 吃下來的棋子：疊在棋盤兩側的桌面上（紅方吃的放紅方右手邊）
  const capList = { w: [], b: [] };
  function capPose(byColor, i) {
    const sgn = byColor === 'w' ? 1 : -1, col = Math.floor(i / 8), row = i % 8;
    return new T.Vector3(sgn * (HX + FR + 0.06 + col * 0.075), 0, sgn * (3.5 - row) * S * 0.9);
  }
  function addCaptured(byColor, type, from) {
    const list = capList[byColor], vc = byColor === 'w' ? 'b' : 'w', p = { obj: makePiece(type, vc), type, color: vc, sq: null };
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

  // ── 標記 ──
  const acc = new T.Color(sk.accent);
  const mk = (color, op, blend) => keepM(new T.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, fog: false, blending: blend ? T.AdditiveBlending : T.NormalBlending }));
  const dotG = keepG(new T.CircleGeometry(0.13 * S, 24).rotateX(-PI / 2)), ringG = keepG(new T.RingGeometry(0.47 * S, 0.56 * S, 40).rotateX(-PI / 2));
  const haloG = keepG(new T.RingGeometry(0.46 * S, 0.62 * S, 40).rotateX(-PI / 2)), lastG = keepG(new T.CircleGeometry(0.5 * S, 32).rotateX(-PI / 2));
  const selM = mk(acc, 0.6, true), dotM = mk(sk.neon ? acc : '#d9a441', 0.8), ringM = mk(acc, 0.75), lastM = mk(sk.neon ? '#43f2ff' : '#f2c14e', 0.2), hintM = mk('#7af0b4', 0.0, true);
  const checkM = keepM(new T.MeshBasicMaterial({ map: keepT(texOf(radial('rgba(255,60,60,1)', 'rgba(255,0,0,0)', 128))), transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, fog: false }));
  const ov = (g, m, y) => { const o = new T.Mesh(g, m); o.position.y = BT + (y || 0.0016); o.renderOrder = 3; o.visible = false; world.add(o); return o; };
  const selO = ov(haloG, selM), lastA = ov(lastG, lastM), lastB = ov(lastG, lastM), hintA = ov(lastG, hintM), hintB = ov(lastG, hintM);
  const checkO = ov(keepG(new T.PlaneGeometry(1.7 * S, 1.7 * S).rotateX(-PI / 2)), checkM, 0.0018);
  const dots = []; for (let i = 0; i < 20; i++) { dots.push(ov(dotG, dotM, 0.002)); dots.push(ov(ringG, ringM, 0.002)); }
  const putOv = (o, sq) => { if (!sq) { o.visible = false; return; } const [x, z] = sqXZ(sq); o.position.x = x; o.position.z = z; o.visible = true; };
  let lifted = null;
  function select(sq, targets) {
    if (lifted) { const p = lifted; AN.tween(p.obj.position, { y: BT }, 160, { ease: 'outCubic' }); lifted = null; }
    dots.forEach((d) => { d.visible = false; });
    putOv(selO, sq || null);
    if (!sq) return;
    const p = at(sq); if (p) { lifted = p; AN.tween(p.obj.position, { y: BT + 0.02 }, 200, { ease: 'outBack' }); }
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
    if (lifted === p) lifted = null;
    select(null);
    if (!p) return Promise.resolve();
    const a = sqXZ(mv.from), b = sqXZ(mv.to), dist = Math.hypot(b[0] - a[0], b[1] - a[1]) / S;
    const ms = W3D.reduced ? 120 : clamp(240 + dist * 50, 260, 560);
    const hop = p.type === 'n' || p.type === 'b' ? 0.035 : p.type === 'c' && mv.captured ? 0.05 : 0.01 + dist * 0.0015;
    const victim = mv.captured ? at(mv.to) : null, jobs = [];
    if (victim) {
      victim.sq = null;
      const vi = pieces.indexOf(victim); if (vi >= 0) pieces.splice(vi, 1);
      jobs.push(new Promise((res) => AN.tween({}, {}, 0, { delay: ms * 0.82, onDone: () => {
        world.remove(victim.obj);
        addCaptured(mv.color, victim.type, victim.obj.position.clone().setY(0.03)).then(res, res);
      } })));
    }
    jobs.push(slide(p, mv.to, ms, hop).then(() => emit('land', { capture: !!victim, check: !!mv.check })));
    return Promise.all(jobs).then(() => { mark({ last: [mv.from, mv.to] }); });
  }

  // ── 鏡頭 ──
  function homePose(sd) {
    const w = host.clientWidth || 1, h = host.clientHeight || 1, asp = w / h;
    const fov = asp < 0.75 ? 44 : asp < 1.1 ? 40 : 36, el = (asp < 0.75 ? 70 : asp < 1.1 ? 62 : 55) * D2R;
    const sgn = (sd || side) === 'b' ? -1 : 1, hw = TW / 2, hd = TD / 2, t = Math.tan(fov * D2R / 2), look = [0, 0.02, 0];
    const pts = [[-hw, BH, hd], [hw, BH, hd], [-hw, BH, -hd], [hw, BH, -hd], [-4 * S, BT + PH * S, -4.5 * S], [4 * S, BT + PH * S, -4.5 * S]].map((q) => [q[0] * sgn, q[1], q[2] * sgn]);
    const mx = asp < 0.75 ? 0.97 : 0.93, my = 0.94;
    const atD = (dist) => [look[0], look[1] + Math.sin(el) * dist, look[2] + sgn * Math.cos(el) * dist];
    const over = (dist) => {
      const P = atD(dist), f = [look[0] - P[0], look[1] - P[1], look[2] - P[2]], fl = Math.hypot(f[0], f[1], f[2]);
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
    let lo = 0.4, hi = 4.5;
    for (let i = 0; i < 26; i++) { const mid = (lo + hi) / 2; if (over(mid) > 1) lo = mid; else hi = mid; }
    return { pos: atD(clamp(hi, 0.6, 3.8)), look, fov };
  }
  let userMoved = false, camBusy = false;
  rig.on('start', () => { if (!camBusy) userMoved = true; });
  function shot(pose, ms) { camBusy = true; return rig.flyTo(pose, ms == null ? 900 : ms).then(() => { camBusy = false; }, () => { camBusy = false; }); }
  rig.set({ minDist: 0.45, maxDist: 3.8, minPolar: 0.1, maxPolar: 1.32, rotate: true, zoom: true, pan: false });
  function home(ms) { userMoved = false; return shot(homePose(), ms == null ? 800 : ms); }
  function flip(sd) {
    side = sd === 'b' ? 'b' : 'w';
    const faceRot = side === 'b' ? PI : 0;
    pieces.concat(capList.w, capList.b).forEach((p) => { const f = p.obj.userData.face; if (f) AN.tween(f.rotation, { y: faceRot }, W3D.reduced ? 10 : 700, { ease: 'inOut' }); });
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
    const j1 = shot({ pos: [x + 0.22, BT + 0.38, z + 0.4 * sgn], look: [x, BT, z], fov: 34 }, 1300);
    // 將帥被將死：棋子翻倒
    const j2 = new Promise((res) => AN.tween({}, {}, 0, { delay: 900, onDone: () => {
      AN.tween(p.obj.position, { y: BT + 0.05 }, 260, { ease: 'outCubic' }).then(() => AN.tween(p.obj.rotation, { x: PI * 0.92 }, 520, { ease: 'inOut' })).then(() => AN.tween(p.obj.position, { y: BT + PH * S }, 200)).then(res, res);
    } }));
    return Promise.all([j1, j2]);
  }

  // ── 點選：先看點到哪顆棋子，沒有再找最近的交叉點 ──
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
    if (lifted) selM.opacity = 0.45 + 0.25 * Math.sin(clk * 5);
    if (hintT > 0) { hintT -= dt; hintM.opacity = hintT > 0 ? 0.5 * Math.min(1, hintT) * (0.6 + 0.4 * Math.sin(clk * 7)) : 0; if (hintT <= 0) { hintA.visible = hintB.visible = false; } }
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
    await W3D.preload(['oak', 'walnut', 'velvet', 'marble', 'lacquer', 'darkWood', 'brass', 'blackStone', 'paper', 'plaster', 'ceramic'].filter((k) => MAT[k]), () => {}).catch(() => {});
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
    toScreen(sq) { const [x, z] = sqXZ(sq); return stage.toScreen(new T.Vector3(x, BT + 0.03, z)); },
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

const XQ3D = {
  mount,
  get supported() { return W3D.supported; },
  SKINS: SKIN_IDS.map((id) => ({ id, code: SKINS[id].code, zh: SKINS[id].zh, en: SKINS[id].en }))
};
if (typeof window !== 'undefined') window.XQ3D = XQ3D;
export default XQ3D;

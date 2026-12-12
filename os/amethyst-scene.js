/* 紫晶之心 AMETHYST HEART：開場與動態桌布的 3D 場景（three.js r187，vendor/three/three.min.js，原生 ES module）
   畫面：淡紫白的紙、一道墨色潑痕（墨裡有星）、中央一顆心形明亮式切工的水晶心（裡面亮著一點餘溫）、
   環繞的記憶卡（有厚度的塔羅卡：珍珠紙、拱形夜空窗、燙邊；每一張是一個 App 的入口）、細線 HUD、
   髮絲細的紫色光環（三顆光點繞著走）、漂浮的玻璃細片、景深光斑、底部的薰衣草霧。
   全部是程式畫的：沒有外部圖片、模型或字型以外的資源。

   效能：背景的墨與紙先「烤」成一張貼圖（換方向時才重烤），每格只取樣兩三次；碎片、星點用一個 draw call；
   沒有後製（bloom 用加法混色的光暈貼圖代替），iPad／手機都能穩在 60 格。畫不動時自己降解析度。

   用法（amethyst.js）：
     const S = await createScene(canvas, { quality, reduce });
     S.go('reveal')          換一個鏡頭（見 SHOTS）；S.on('cue', fn) 收時間點（音效、字幕）
     S.frame(dt)             每格呼叫；S.resize() 換尺寸；S.pick(x, y) 點到哪一張卡；S.ripple(x, y) 漣漪 */
import * as T from '../vendor/three/three.min.js';

const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, k) => a + (b - a) * k;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const E = {
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  out: (t) => 1 - Math.pow(1 - t, 3),
  out5: (t) => 1 - Math.pow(1 - t, 5),
  in: (t) => t * t * t,
  in2: (t) => t * t,
  sine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
  back: (t) => { const c = 1.4; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
};
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- 卡片：每一張是一個 App（名字跟主畫面一樣） ----------
export const APPS = [
  { id: 'companion', page: 'Main', zh: '聊天', la: 'LA VOIX', num: 'I', em: 'voice' },
  { id: 'letters', page: 'Letters', zh: '信箱', la: 'LES LETTRES', num: 'II', em: 'letter' },
  { id: 'memories', page: 'Photos', zh: '相簿', la: 'MÉMOIRE', num: 'III', em: 'eye' },
  { id: 'music', page: 'Music', zh: '音樂', la: 'LA MÉLODIE', num: 'IV', em: 'lyre' },
  { id: 'mood', page: 'Mood', zh: '心情日曆', la: "L'HUMEUR", num: 'V', em: 'moons' },
  { id: 'moments', page: 'Moments', zh: '朋友圈', la: 'LES INSTANTS', num: 'VI', em: 'star' },
  { id: 'closet', page: 'Closet', zh: '衣間', la: "L'ATELIER", num: 'VII', em: 'hanger' },
  { id: 'clock', page: 'Clock', zh: '時鐘', la: 'LE TEMPS', num: 'VIII', em: 'hourglass' },
  { id: 'city', page: 'NeonCity', zh: '新霓市', la: 'LA CITÉ', num: 'IX', em: 'tower' },
  { id: 'settings', page: 'Settings', zh: '設定', la: 'LA CLÉ', num: 'X', em: 'key' },
];

const FONT_LATIN = "'WarmthLatin', 'Cormorant Garamond', 'Times New Roman', serif";
const FONT_SERIF = "'Songti TC', 'STSong', 'Noto Serif TC', 'Source Han Serif TC', 'Noto Serif CJK TC', 'PMingLiU', serif";

// ======================================================================================
// 貼圖：雜訊、光暈、霧、卡片、文字環（全部在這台裝置上畫）
// ======================================================================================
function noiseTexture(N = 256) {
  const data = new Uint8Array(N * N * 4), periods = [4, 8, 16, 32], rnd = rng(1207);
  const lats = periods.map((P) => { const a = new Float32Array(P * P); for (let i = 0; i < a.length; i++) a[i] = rnd(); return a; });
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      for (let c = 0; c < 4; c++) {
        const P = periods[c], L = lats[c], fx = (x / N) * P, fy = (y / N) * P, ix = Math.floor(fx), iy = Math.floor(fy);
        let tx = fx - ix, ty = fy - iy;
        tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
        const x0 = ix % P, x1 = (ix + 1) % P, y0 = iy % P, y1 = (iy + 1) % P;
        const a = L[y0 * P + x0], b = L[y0 * P + x1], c2 = L[y1 * P + x0], d = L[y1 * P + x1];
        const top = a + (b - a) * tx, bot = c2 + (d - c2) * tx;
        data[(y * N + x) * 4 + c] = Math.round((top + (bot - top) * ty) * 255);
      }
    }
  }
  const tex = new T.DataTexture(data, N, N, T.RGBAFormat);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.magFilter = T.LinearFilter; tex.minFilter = T.LinearMipmapLinearFilter; tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function canvasTex(c, mip = true) {
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.NoColorSpace;
  t.anisotropy = 4;
  if (!mip) { t.generateMipmaps = false; t.minFilter = T.LinearFilter; }
  return t;
}
function glowTexture() {   // 柔光：中心亮、往外很快淡掉（加法混色用）
  const c = canvas(128, 128), g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(255,255,255,.55)'); r.addColorStop(0.45, 'rgba(255,255,255,.14)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return canvasTex(c);
}
function mistTexture() {   // 霧：一團一團柔軟的雲，左右可以接起來
  const W = 512, H = 192, c = canvas(W, H), g = c.getContext('2d'), rnd = rng(77);
  for (let i = 0; i < 70; i++) {
    const x = rnd() * W, y = H * (0.42 + rnd() * 0.45), r = 30 + rnd() * 70, a = 0.05 + rnd() * 0.08;
    for (const dx of [-W, 0, W]) {
      const rg = g.createRadialGradient(x + dx, y, 0, x + dx, y, r);
      rg.addColorStop(0, `rgba(255,255,255,${a})`); rg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = rg; g.beginPath(); g.arc(x + dx, y, r, 0, TAU); g.fill();
    }
  }
  const fade = g.createLinearGradient(0, 0, 0, H);   // 上緣淡出
  fade.addColorStop(0, 'rgba(0,0,0,1)'); fade.addColorStop(0.45, 'rgba(0,0,0,0)');
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = fade; g.fillRect(0, 0, W, H);
  const t = canvasTex(c); t.wrapS = T.RepeatWrapping;
  return t;
}
function spaced(g, text, x, y, sp) {   // 手動字距（Safari 舊版沒有 ctx.letterSpacing）
  const chars = Array.from(text), ws = chars.map((ch) => g.measureText(ch).width), tot = ws.reduce((a, b) => a + b, 0) + sp * (chars.length - 1);
  let cx = x - tot / 2;
  const al = g.textAlign; g.textAlign = 'left';
  chars.forEach((ch, i) => { g.fillText(ch, cx, y); cx += ws[i] + sp; });
  g.textAlign = al;
}
function rrect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h - r);
  g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
}
function diamond(g, x, y, s) { g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s, y); g.lineTo(x, y + s); g.lineTo(x - s, y); g.closePath(); }
function star4(g, x, y, r, k = 0.28) {
  g.beginPath();
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU - Math.PI / 2, rr = i % 2 ? r * k : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  g.closePath();
}

// 卡片中央的線稿（100×100 的框，中心 50,50）
const EMBLEM = {
  voice(g) {   // 新月托著一顆星，旁邊三個小點：夜裡的聲音
    g.beginPath(); g.arc(50, 50, 25, 0.35 * Math.PI, 1.65 * Math.PI, false); g.arc(60, 46, 21, 1.52 * Math.PI, 0.46 * Math.PI, true); g.closePath(); g.stroke();
    star4(g, 70, 34, 9); g.fill();
    for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(30 + i * 7, 79, 1.8, 0, TAU); g.fill(); }
  },
  letter(g) {   // 信封與封蠟
    rrect(g, 22, 33, 56, 38, 3); g.stroke();
    g.beginPath(); g.moveTo(22, 35); g.lineTo(50, 56); g.lineTo(78, 35); g.stroke();
    g.beginPath(); g.moveTo(22, 70); g.lineTo(42, 52); g.moveTo(78, 70); g.lineTo(58, 52); g.stroke();
    g.beginPath(); g.arc(50, 56, 8, 0, TAU); g.fill();
    g.save(); g.globalCompositeOperation = 'destination-out';
    g.beginPath(); g.moveTo(50, 60); g.bezierCurveTo(44, 55, 46, 50.5, 50, 53); g.bezierCurveTo(54, 50.5, 56, 55, 50, 60); g.fill(); g.restore();
  },
  eye(g) {   // 會記得的眼睛
    g.beginPath(); g.moveTo(18, 52); g.quadraticCurveTo(50, 22, 82, 52); g.quadraticCurveTo(50, 80, 18, 52); g.closePath(); g.stroke();
    g.beginPath(); g.arc(50, 51, 12, 0, TAU); g.stroke();
    g.beginPath(); g.arc(50, 51, 5, 0, TAU); g.fill();
    for (let i = 0; i < 7; i++) { const a = Math.PI * (1.12 + i * 0.127); g.beginPath(); g.moveTo(50 + Math.cos(a) * 30, 54 + Math.sin(a) * 27); g.lineTo(50 + Math.cos(a) * 38, 54 + Math.sin(a) * 35); g.stroke(); }
    g.beginPath(); g.arc(50, 86, 2, 0, TAU); g.fill();
  },
  lyre(g) {   // 豎琴
    g.beginPath(); g.moveTo(30, 26); g.bezierCurveTo(20, 50, 30, 74, 50, 78); g.bezierCurveTo(70, 74, 80, 50, 70, 26); g.stroke();
    g.beginPath(); g.moveTo(27, 30); g.lineTo(73, 30); g.stroke();
    for (let i = 0; i < 4; i++) { const x = 40 + i * 6.7; g.beginPath(); g.moveTo(x, 30); g.lineTo(x, 70 + Math.abs(i - 1.5) * 1.5); g.stroke(); }
    g.beginPath(); g.arc(30, 22, 4, 0, TAU); g.arc(70, 22, 4, 0, TAU); g.fill();
  },
  moons(g) {   // 三個月相：心情的盈缺
    const ph = [[28, 0.55], [50, 1], [72, -0.55]];
    ph.forEach(([x, k]) => {
      g.beginPath(); g.arc(x, 50, 9, 0, TAU); g.stroke();
      if (k === 1) { g.beginPath(); g.arc(x, 50, 9, 0, TAU); g.fill(); return; }
      g.beginPath(); g.arc(x, 50, 9, -Math.PI / 2, Math.PI / 2, k < 0); g.ellipse(x, 50, Math.abs(k) * 9, 9, 0, Math.PI / 2, -Math.PI / 2, k < 0); g.fill();
    });
    g.beginPath(); g.moveTo(16, 68); g.lineTo(84, 68); g.stroke();
    diamond(g, 50, 68, 2.5); g.fill();
  },
  star(g) {   // 光芒：片刻
    g.beginPath();
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU - Math.PI / 2, r = i % 2 ? 9 : i % 4 === 0 ? 30 : 19; g.lineTo(50 + Math.cos(a) * r, 50 + Math.sin(a) * r); }
    g.closePath(); g.stroke();
    g.beginPath(); g.arc(50, 50, 5, 0, TAU); g.fill();
    star4(g, 24, 26, 5); g.fill(); star4(g, 79, 72, 4); g.fill(); star4(g, 78, 28, 3); g.fill();
  },
  hanger(g) {   // 衣架與緞帶
    g.beginPath(); g.arc(50, 28, 6, Math.PI, 0.25 * Math.PI); g.lineTo(50, 40); g.lineTo(20, 66); g.lineTo(80, 66); g.closePath(); g.stroke();
    g.beginPath(); g.moveTo(50, 44); g.bezierCurveTo(40, 36, 38, 52, 50, 46); g.bezierCurveTo(62, 52, 60, 36, 50, 44); g.fill();
    g.beginPath(); g.moveTo(48, 47); g.lineTo(43, 58); g.moveTo(52, 47); g.lineTo(57, 58); g.stroke();
    g.beginPath(); g.moveTo(26, 74); g.lineTo(74, 74); g.stroke();
  },
  hourglass(g) {   // 沙漏
    g.beginPath(); g.moveTo(30, 22); g.lineTo(70, 22); g.moveTo(30, 78); g.lineTo(70, 78); g.stroke();
    g.beginPath(); g.moveTo(34, 24); g.bezierCurveTo(34, 44, 48, 46, 48, 50); g.bezierCurveTo(48, 54, 34, 56, 34, 76);
    g.lineTo(66, 76); g.bezierCurveTo(66, 56, 52, 54, 52, 50); g.bezierCurveTo(52, 46, 66, 44, 66, 24); g.closePath(); g.stroke();
    g.beginPath(); g.moveTo(40, 76); g.quadraticCurveTo(50, 64, 60, 76); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(42, 34); g.quadraticCurveTo(50, 42, 58, 34); g.closePath(); g.fill();
    for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(50, 55 + i * 4, 0.9, 0, TAU); g.fill(); }
  },
  tower(g) {   // 城：拱窗的塔與天際線
    g.beginPath(); g.moveTo(42, 78); g.lineTo(42, 40); g.lineTo(50, 26); g.lineTo(58, 40); g.lineTo(58, 78); g.stroke();
    g.beginPath(); g.moveTo(47, 60); g.lineTo(47, 52); g.arc(50, 52, 3, Math.PI, 0); g.lineTo(53, 60); g.stroke();
    g.beginPath(); g.moveTo(18, 78); g.lineTo(18, 64); g.lineTo(28, 64); g.lineTo(28, 56); g.lineTo(36, 56); g.lineTo(36, 78); g.moveTo(64, 78); g.lineTo(64, 60); g.lineTo(72, 60); g.lineTo(72, 66); g.lineTo(82, 66); g.lineTo(82, 78); g.stroke();
    g.beginPath(); g.moveTo(12, 78); g.lineTo(88, 78); g.stroke();
    star4(g, 50, 15, 6); g.fill();
  },
  key(g) {   // 鑰匙
    g.beginPath(); g.arc(50, 30, 12, 0, TAU); g.stroke();
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; g.beginPath(); g.arc(50 + Math.cos(a) * 5, 30 + Math.sin(a) * 5, 3.5, 0, TAU); g.stroke(); }
    g.beginPath(); g.moveTo(50, 42); g.lineTo(50, 82); g.stroke();
    g.beginPath(); g.moveTo(50, 70); g.lineTo(60, 70); g.lineTo(60, 75); g.moveTo(50, 78); g.lineTo(57, 78); g.lineTo(57, 82); g.stroke();
    diamond(g, 50, 50, 3); g.fill();
  },
};

// 卡片的設計稿是 300×480（畫的時候再放大到實際貼圖大小）；圓角 18，跟卡片的立體外形一樣
const CARD_R = 18;
function spacedW(g, text, sp) { const ch = Array.from(text); return ch.reduce((a, c) => a + g.measureText(c).width, 0) + sp * (ch.length - 1); }
function cornerOrn(g, col, line) {   // 四個角：四芒星、小圓點、一道四分之一圓弧
  [[14.5, 14.5, 1, 1], [285.5, 14.5, -1, 1], [14.5, 465.5, 1, -1], [285.5, 465.5, -1, -1]].forEach(([cx, cy, sx, sy]) => {
    g.fillStyle = col; star4(g, cx, cy, 7.5, 0.22); g.fill();
    g.beginPath(); g.arc(cx + sx * 14, cy + sy * 14, 1.5, 0, TAU); g.fill();
    const a0 = sx > 0 ? (sy > 0 ? 0 : -Math.PI / 2) : (sy > 0 ? Math.PI / 2 : Math.PI);
    g.strokeStyle = line; g.lineWidth = 0.8; g.beginPath(); g.arc(cx, cy, 22, a0 + 0.12, a0 + Math.PI / 2 - 0.12); g.stroke();
  });
}
// 一張卡（正面）：珍珠紙（淡淡的虹彩）、銀紫的雙框與角花、拱形的夜空窗（星、光芒、線稿）、羅馬數字、名字與一行法文小字
function drawCardFace(g, x, y, w, h, app, seed) {
  const r = rng(seed), s = w / 300;
  g.save(); g.translate(x, y); g.scale(s, h / 480);
  // 紙
  rrect(g, 0, 0, 300, 480, CARD_R); g.save(); g.clip();
  const bg = g.createLinearGradient(0, 0, 130, 480);
  bg.addColorStop(0, '#FEFCFF'); bg.addColorStop(0.5, '#F2ECFB'); bg.addColorStop(1, '#E4DAF6');
  g.fillStyle = bg; g.fillRect(0, 0, 300, 480);
  const ir = g.createLinearGradient(0, 0, 300, 480);   // 珍珠的虹彩（很淡；轉動時 shader 再讓它流動）
  ir.addColorStop(0, 'rgba(255,214,240,0)'); ir.addColorStop(0.28, 'rgba(255,214,240,0.2)'); ir.addColorStop(0.5, 'rgba(204,230,255,0.18)'); ir.addColorStop(0.72, 'rgba(228,210,255,0.2)'); ir.addColorStop(1, 'rgba(255,230,246,0)');
  g.fillStyle = ir; g.fillRect(0, 0, 300, 480);
  for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '112,92,164'},${0.025 + r() * 0.045})`; g.fillRect(r() * 300, r() * 480, 1, 1); }   // 紙紋
  g.restore();
  // 框
  const LINE = 'rgba(124,100,186,', ORN = 'rgba(116,92,178,0.78)';
  g.lineWidth = 1.6; g.strokeStyle = LINE + '0.6)'; rrect(g, 9, 9, 282, 462, 12); g.stroke();
  g.lineWidth = 0.8; g.strokeStyle = LINE + '0.36)'; rrect(g, 14.5, 14.5, 271, 451, 8); g.stroke();
  cornerOrn(g, ORN, LINE + '0.4)');
  // 羅馬數字（兩邊細線、線頭一顆菱形）
  g.fillStyle = '#4C3D7A'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `400 26px ${FONT_LATIN}`;
  const nw = spacedW(g, app.num, 3.5);
  spaced(g, app.num, 150, 41, 3.5);
  g.strokeStyle = LINE + '0.5)'; g.lineWidth = 0.9;
  g.beginPath(); g.moveTo(44, 41); g.lineTo(150 - nw / 2 - 13, 41); g.moveTo(150 + nw / 2 + 13, 41); g.lineTo(256, 41); g.stroke();
  g.fillStyle = ORN; diamond(g, 44, 41, 2.6); g.fill(); diamond(g, 256, 41, 2.6); g.fill();
  // 拱形的窗：夜空、星、光芒、線稿
  const wx = 52, wy = 66, ww = 196, wh = 252, ar = ww / 2, ex = 150, ey = wy + wh * 0.57;
  const arch = (o) => { g.beginPath(); g.moveTo(wx - o, wy + wh + o); g.lineTo(wx - o, wy + ar); g.arc(wx + ar, wy + ar, ar + o, Math.PI, 0); g.lineTo(wx + ww + o, wy + wh + o); g.closePath(); };
  g.save(); arch(0); g.clip();
  const sky = g.createLinearGradient(0, wy, 0, wy + wh);
  sky.addColorStop(0, '#0F0A20'); sky.addColorStop(0.55, '#1E1540'); sky.addColorStop(1, '#3A2767');
  g.fillStyle = sky; g.fillRect(wx, wy, ww, wh);
  const glow = g.createRadialGradient(ex, ey, 0, ex, ey, ww * 0.6);
  glow.addColorStop(0, 'rgba(200,164,255,0.46)'); glow.addColorStop(0.45, 'rgba(150,108,240,0.16)'); glow.addColorStop(1, 'rgba(120,80,220,0)');
  g.fillStyle = glow; g.fillRect(wx, wy, ww, wh);
  for (let i = 0; i < 80; i++) { const sx = wx + r() * ww, sy = wy + r() * wh * 0.92, sr = 0.4 + Math.pow(r(), 3) * 1.5; g.fillStyle = `rgba(236,228,255,${0.25 + r() * 0.6})`; g.beginPath(); g.arc(sx, sy, sr, 0, TAU); g.fill(); }
  g.fillStyle = 'rgba(246,240,255,0.9)';
  for (let i = 0; i < 4; i++) { const a = r() * TAU, d = 70 + r() * 18; star4(g, ex + Math.cos(a) * d * 0.95, ey - 30 + Math.sin(a) * d * 0.7, 2.6 + r() * 2.6, 0.2); g.fill(); }
  const mist = g.createLinearGradient(0, wy + wh - 70, 0, wy + wh);   // 窗底的霧
  mist.addColorStop(0, 'rgba(196,166,255,0)'); mist.addColorStop(1, 'rgba(196,166,255,0.32)');
  g.fillStyle = mist; g.fillRect(wx, wy + wh - 70, ww, 70);
  g.save(); g.translate(ex, ey); g.strokeStyle = 'rgba(220,202,255,0.2)'; g.lineWidth = 0.9;   // 光芒
  for (let i = 0; i < 32; i++) { const a = (i / 32) * TAU, l = i % 4 === 0 ? 98 : i % 2 ? 72 : 84; g.beginPath(); g.moveTo(Math.cos(a) * 54, Math.sin(a) * 54); g.lineTo(Math.cos(a) * l, Math.sin(a) * l); g.stroke(); }
  g.strokeStyle = 'rgba(220,202,255,0.26)'; g.beginPath(); g.arc(0, 0, 50, 0, TAU); g.stroke();
  g.restore();
  g.save(); g.translate(ex - 50 * 1.22, ey - 50 * 1.22); g.scale(1.22, 1.22);
  g.strokeStyle = '#F3EEFF'; g.fillStyle = '#F3EEFF'; g.lineWidth = 2; g.lineCap = 'round'; g.lineJoin = 'round';
  g.shadowColor = 'rgba(200,166,255,0.95)'; g.shadowBlur = 10 * s;
  (EMBLEM[app.em] || EMBLEM.star)(g);
  g.restore();
  g.restore();
  g.lineWidth = 1.5; g.strokeStyle = LINE + '0.78)'; arch(0); g.stroke();
  g.lineWidth = 0.8; g.strokeStyle = LINE + '0.4)'; arch(5); g.stroke();
  g.fillStyle = ORN; diamond(g, 150, wy - 5, 3.6); g.fill();
  star4(g, wx - 5, wy + wh + 5, 5.5, 0.24); g.fill(); star4(g, wx + ww + 5, wy + wh + 5, 5.5, 0.24); g.fill();
  // 名字
  g.strokeStyle = LINE + '0.45)'; g.lineWidth = 0.9;
  g.beginPath(); g.moveTo(74, 343); g.lineTo(140, 343); g.moveTo(160, 343); g.lineTo(226, 343); g.stroke();
  g.fillStyle = ORN; diamond(g, 150, 343, 3.2); g.fill();
  g.fillStyle = '#291F45'; g.font = `600 ${app.zh.length > 3 ? 31 : 37}px ${FONT_SERIF}`;
  spaced(g, app.zh, 150, 379, app.zh.length > 3 ? 3 : 7);
  g.fillStyle = '#67589C'; g.font = `400 16.5px ${FONT_LATIN}`;
  spaced(g, app.la, 150, 417, 3);
  g.fillStyle = ORN; [-12, 0, 12].forEach((dx, i) => { g.beginPath(); g.arc(150 + dx, 445, i === 1 ? 2.1 : 1.4, 0, TAU); g.fill(); });
  g.restore();
}
function drawCardBack(g, w, h) {   // 卡背：墨夜、銀紫的星盤（十二芒星、光芒、一圈小點）與一顆心
  g.save(); g.scale(w / 300, h / 480);
  rrect(g, 0, 0, 300, 480, CARD_R); g.save(); g.clip();
  const bg = g.createLinearGradient(0, 0, 0, 480); bg.addColorStop(0, '#231A44'); bg.addColorStop(0.5, '#150F2B'); bg.addColorStop(1, '#0B0818');
  g.fillStyle = bg; g.fillRect(0, 0, 300, 480);
  const gl = g.createRadialGradient(150, 240, 0, 150, 240, 160); gl.addColorStop(0, 'rgba(176,136,255,0.3)'); gl.addColorStop(1, 'rgba(176,136,255,0)');
  g.fillStyle = gl; g.fillRect(0, 0, 300, 480);
  const r = rng(5);
  for (let i = 0; i < 170; i++) { g.fillStyle = `rgba(222,212,255,${0.1 + r() * 0.45})`; g.beginPath(); g.arc(r() * 300, r() * 480, 0.35 + r() * 0.85, 0, TAU); g.fill(); }
  g.restore();
  const L = 'rgba(216,200,255,';
  g.lineWidth = 1.6; g.strokeStyle = L + '0.7)'; rrect(g, 9, 9, 282, 462, 12); g.stroke();
  g.lineWidth = 0.8; g.strokeStyle = L + '0.38)'; rrect(g, 14.5, 14.5, 271, 451, 8); g.stroke();
  cornerOrn(g, L + '0.8)', L + '0.38)');
  const cx = 150, cy = 240;
  g.strokeStyle = L + '0.5)'; g.lineWidth = 1;
  [94, 80, 40].forEach((rr) => { g.beginPath(); g.arc(cx, cy, rr, 0, TAU); g.stroke(); });
  g.fillStyle = L + '0.75)';
  for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; g.beginPath(); g.arc(cx + Math.cos(a) * 87, cy + Math.sin(a) * 87, i % 6 === 0 ? 2 : 1.05, 0, TAU); g.fill(); }
  g.strokeStyle = L + '0.48)'; g.beginPath();
  for (let i = 0; i <= 12; i++) { const a = (((i * 5) % 12) / 12) * TAU - Math.PI / 2; g.lineTo(cx + Math.cos(a) * 80, cy + Math.sin(a) * 80); }
  g.stroke();
  for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU, l = i % 4 ? 110 : 126; g.strokeStyle = L + (i % 4 ? '0.26)' : '0.5)'); g.beginPath(); g.moveTo(cx + Math.cos(a) * 100, cy + Math.sin(a) * 100); g.lineTo(cx + Math.cos(a) * l, cy + Math.sin(a) * l); g.stroke(); }
  g.fillStyle = L + '0.95)'; g.shadowColor = 'rgba(190,150,255,0.9)'; g.shadowBlur = 8;
  g.beginPath(); g.moveTo(cx, cy + 20); g.bezierCurveTo(cx - 30, cy, cx - 17, cy - 24, cx, cy - 9); g.bezierCurveTo(cx + 17, cy - 24, cx + 30, cy, cx, cy + 20); g.fill();
  g.shadowBlur = 0;
  g.font = `400 14px ${FONT_LATIN}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = L + '0.75)';
  spaced(g, 'WARMTH', cx, 434, 6); spaced(g, 'N° VI', cx, 46, 4);
  g.restore();
}
function shadowTexture() {   // 卡片落在紙上的影子
  const c = canvas(64, 96), g = c.getContext('2d');
  g.filter = 'blur(7px)'; g.fillStyle = 'rgba(40,24,70,1)'; rrect(g, 14, 14, 36, 68, 6); g.fill();
  return canvasTex(c);
}
function ringTextTexture() {   // 繞著心的一圈小字（原創字句）
  const N = 1024, c = canvas(N, N), g = c.getContext('2d'), cx = N / 2, cy = N / 2;
  const txt = "CŒUR D'AMÉTHYSTE  ·  CE QUI RESTE DE LA CHALEUR  ·  N° VI  ·  WARMTH  ·  LINGERING  ·  ";
  g.fillStyle = 'rgba(255,255,255,1)'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `400 26px ${FONT_LATIN}`;
  const R = 448, chars = Array.from(txt), widths = chars.map((ch) => g.measureText(ch).width + 5), tot = widths.reduce((a, b) => a + b, 0);
  let a = -Math.PI / 2;
  const k = TAU / tot;
  chars.forEach((ch, i) => {
    const aw = widths[i] * k;
    g.save(); g.translate(cx + Math.cos(a + aw / 2) * R, cy + Math.sin(a + aw / 2) * R); g.rotate(a + aw / 2 + Math.PI / 2); g.fillText(ch, 0, 0); g.restore();
    a += aw;
  });
  g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 1.5;
  for (let i = 0; i < 180; i++) { const t = (i / 180) * TAU, l = i % 15 === 0 ? 16 : 7; g.beginPath(); g.moveTo(cx + Math.cos(t) * 410, cy + Math.sin(t) * 410); g.lineTo(cx + Math.cos(t) * (410 - l), cy + Math.sin(t) * (410 - l)); g.stroke(); }
  g.beginPath(); g.arc(cx, cy, 478, 0, TAU); g.stroke();
  return canvasTex(c);
}

// ======================================================================================
// GLSL 共用
// ======================================================================================
const GL_HASH = `
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float hash13(vec3 p3){ p3 = fract(p3 * .1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
`;
const GL_FBM = `
uniform sampler2D uNoise;
float fbm(vec2 p){
  vec4 n = texture2D(uNoise, p);
  vec4 m = texture2D(uNoise, rot(0.61) * p * 2.03 + 0.37);
  return (dot(n, vec4(.5, .25, .125, .0625)) + 0.5 * dot(m, vec4(.5, .25, .125, .0625))) / 1.40625;
}
`;

// ---------- 背景：先烤墨的形狀（r＝墨的濃度場、g＝細節、b＝墨裡的雲、a＝噴濺的墨點） ----------
const BAKE_FS = `
precision highp float;
varying vec2 vUv;
uniform float uAspect, uPortrait, uM;
${GL_HASH}
${GL_FBM}
float band(vec2 s, float ang, vec2 c, float L, float W, float wav, float ph, float sharp){
  vec2 p = rot(ang) * (s - c);
  float cy = wav * (sin(p.x * 1.9 + ph) + 0.45 * sin(p.x * 4.3 + ph * 1.7));
  float ay = abs(p.y - cy), ax = abs(p.x);
  float hw = W * pow(1.0 - clamp(ax / L, 0.0, 1.0), sharp);
  return ax < L ? ay - hw : length(vec2(ax - L, ay));
}
float smin(float a, float b, float k){ float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
float comp(vec2 s){
  vec2 w = vec2(fbm(s * 0.21 + 3.1), fbm(s * 0.21 + 8.7)) - 0.5;
  vec2 q = s + w * 0.6;
  float d;
  if (uPortrait > 0.5) {
    d = band(q, -1.05, vec2(0.0, 0.0), 1.7, 0.47, 0.09, 0.7, 0.55);
    d = smin(d, band(q, -0.55, vec2(-0.22, 0.66), 0.62, 0.15, 0.05, 2.1, 0.9), 0.14);
    d = smin(d, band(q, -1.42, vec2(0.24, -0.78), 0.62, 0.13, 0.04, 4.0, 0.9), 0.14);
    d = smin(d, length(q * vec2(1.0, 0.82)) - 0.40, 0.25);
  } else {
    d = band(q, -0.13, vec2(-0.08, 0.0), uAspect * 1.1, 0.44, 0.08, 0.4, 0.5);
    d = smin(d, band(q, 0.2, vec2(-uAspect * 0.56, 0.36), 0.6, 0.11, 0.05, 1.3, 0.9), 0.15);
    d = smin(d, band(q, -0.36, vec2(uAspect * 0.62, -0.24), 0.66, 0.12, 0.04, 2.9, 0.9), 0.15);
    d = smin(d, length(q * vec2(0.8, 1.0)) - 0.48, 0.3);
  }
  return d;
}
void main(){
  vec2 s = (vUv - 0.5) * 2.0 * vec2(uAspect, 1.0) * uM;
  float d = comp(s);
  vec2 br = rot(uPortrait > 0.5 ? -1.05 : -0.13) * s;
  d += (fbm(br * vec2(0.06, 1.1) + 1.3) - 0.5) * 0.16;    // 乾筆的刷痕（沿著墨的方向拉長）
  d += (fbm(s * 0.9 + 5.0) - 0.5) * 0.13 + (fbm(s * 2.9 + 2.0) - 0.5) * 0.05;
  float D = 0.5 - 0.5 * tanh(d * 2.3);
  float det = fbm(s * 3.6 + 11.0);
  float wash = fbm(s * 0.55 + 21.0);
  float sp = 0.0;
  vec2 g = s * 13.0, id = floor(g);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = id + vec2(float(i), float(j));
    vec2 h2 = hash22(c * 1.37 + 0.5);
    float h = hash12(c * 3.1 + 2.0);
    vec2 cp = (c + h2) / 13.0;
    float dd = comp(cp);
    float prob = dd > 0.03 ? 0.62 * exp(-dd * 5.5) : 0.0;
    if (h < prob) {
      float r = mix(0.004, 0.026, pow(hash12(c + 9.1), 3.0));
      vec2 dv = s - cp;
      float wob = 1.0 + (fbm(dv / max(r, 0.004) * 0.18 + h2 * 7.0) - 0.5) * 0.7;   // 墨點的邊不是正圓（紙吸墨）
      sp = max(sp, smoothstep(r, r * 0.6, length(dv) * wob));
      vec2 tc = cp + normalize(cp + 1e-4) * r * 2.6;   // 有些墨點拖一顆小的
      if (hash12(c + 4.4) > 0.6) sp = max(sp, smoothstep(r * 0.42, r * 0.2, length(s - tc)));
    }
  }
  gl_FragColor = vec4(D, det, wash, sp);
}
`;
const QUAD_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// ---------- 背景（每一格）：紙、墨、墨暈、星、漣漪 ----------
const BG_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const BG_FS = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uField;
uniform vec2 uSize;
uniform float uTime, uTh, uSoft, uSpat, uStars, uNight, uAspect, uGlow;
uniform vec4 uRip[4];
uniform vec2 uCenter;
${GL_HASH}
${GL_FBM}
float starLayer(vec2 p, float dens, float sz, float t){
  vec2 id = floor(p), f = fract(p) - 0.5;
  float h = hash12(id);
  vec2 o = (hash22(id + 7.0) - 0.5) * 0.7;
  float tw = 0.5 + 0.5 * sin(t * (0.8 + h * 2.6) + h * 50.0);
  return step(1.0 - dens, h) * smoothstep(sz, 0.0, length(f - o)) * (0.35 + 0.65 * tw);
}
void main(){
  vec2 uv = vUv;
  float rip = 0.0;
  for (int i = 0; i < 4; i++) {
    vec4 R = uRip[i];
    if (R.z < 0.0 || R.z > 2.6) continue;
    vec2 d = (uv - R.xy) * uSize;
    float r = length(d), front = R.z * 1.25, w = 0.05 + R.z * 0.05;
    float a = exp(-pow((r - front) / w, 2.0)) * (1.0 - R.z / 2.6) * R.w;
    rip += a;
    uv -= (d / max(r, 1e-3)) * a * 0.012 / uSize;
  }
  vec4 F = texture2D(uField, uv);
  vec2 wp = uv * uSize;
  float n1 = texture2D(uNoise, wp * 0.09 + vec2(uTime * 0.004, -uTime * 0.003)).g;
  float n2 = texture2D(uNoise, wp * 0.32 + vec2(-uTime * 0.008, uTime * 0.006)).b;
  float D = F.r + (n1 - 0.5) * 0.045 + (n2 - 0.5) * 0.022 + (F.g - 0.5) * 0.07;
  float m = smoothstep(uTh - uSoft, uTh + uSoft, D);
  m = max(m, smoothstep(0.32, 0.62, F.a) * uSpat);
  m = max(m, uNight);
  vec2 sq = (vUv - 0.5) * vec2(uAspect, 1.0);
  // 紙：淡紫白、上亮下暗一點點、纖維
  float fib = texture2D(uNoise, wp * 1.7).a * 0.6 + texture2D(uNoise, wp * vec2(0.4, 3.2)).r * 0.4;
  vec3 paper = mix(vec3(0.885, 0.862, 0.932), vec3(0.972, 0.962, 0.99), smoothstep(-0.55, 0.6, sq.y + (n1 - 0.5) * 0.35));
  paper *= 0.965 + fib * 0.06;
  paper *= 1.0 - dot(sq, sq) * 0.22;
  float halo = smoothstep(uTh - uSoft * 6.0, uTh - uSoft * 0.6, D) * (1.0 - m);
  paper = mix(paper, vec3(0.70, 0.66, 0.80), halo * 0.38);
  // 墨：近黑的紫、裡面有慢慢流動的紫雲
  float neb = F.b * 0.85 + n1 * 0.3;
  vec3 ink = mix(vec3(0.03, 0.022, 0.055), vec3(0.10, 0.068, 0.17), neb);
  ink += vec3(0.20, 0.11, 0.33) * pow(clamp(neb, 0.0, 1.0), 3.0) * 0.9;
  float edge = m * (1.0 - m) * 4.0;
  ink = mix(ink, vec3(0.012, 0.008, 0.025), edge * 0.7 * (1.0 - uNight));
  float st = starLayer(wp * 7.0, 0.09, 0.09, uTime) + starLayer(wp * 16.0 + 3.7, 0.12, 0.12, uTime * 1.3) * 0.7;
  ink += vec3(0.86, 0.82, 1.0) * st * uStars;
  // 中心的紫色光暈（光環、心在亮的時候）
  vec2 cc = (vUv - 0.5) * uSize - uCenter;
  ink += vec3(0.42, 0.22, 0.62) * exp(-dot(cc, cc) * 0.28) * uGlow;
  vec3 col = mix(paper, ink, m);
  col += mix(vec3(0.55, 0.45, 0.8), vec3(0.85, 0.75, 1.0), m) * rip * 0.4;
  // 暗角（夜裡深一點）＋一層很細的顆粒（像相紙，也順便消掉暗紫漸層的色階）
  col *= 1.0 - dot(sq, sq) * mix(0.08, 0.6, m);
  col += (hash12(gl_FragCoord.xy * 0.731 + 17.0) - 0.5) * mix(0.016, 0.024, m);
  gl_FragColor = vec4(col, 1.0);
}
`;

// ---------- 水晶心 ----------
const HEART_VS = `
attribute vec3 aCenter;
attribute vec3 aRand;
attribute vec3 aBary;
attribute vec3 aW;
uniform float uBurst, uSpread, uFly, uBeat;
varying vec3 vN; varying vec3 vP; varying vec3 vBary; varying vec3 vW; varying float vR; varying float vK;
vec3 rotA(vec3 v, vec3 ax, float a){ return v * cos(a) + cross(ax, v) * sin(a) + ax * dot(ax, v) * (1.0 - cos(a)); }
void main(){
  float k = clamp(uBurst * 1.55 - aRand.x * 0.55, 0.0, 1.0);
  k = k * k * (3.0 - 2.0 * k);
  vec3 dir = normalize(aCenter + (aRand - 0.5) * 0.9);
  vec3 ax = normalize(aRand * 2.0 - 1.0 + vec3(0.001, 0.002, 0.003));
  float ang = k * (2.5 + aRand.y * 5.0);
  vec3 p = rotA(position - aCenter, ax, ang) + aCenter + dir * k * (0.6 + aRand.z * 1.8) * uSpread + vec3(0.0, 0.0, uFly * k * (2.0 + aRand.y * 4.0));
  vec3 n = rotA(normal, ax, ang);
  p *= 1.0 + uBeat * 0.035;
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vP = wp.xyz; vN = normalize(mat3(modelMatrix) * n); vBary = aBary; vW = aW; vR = aRand.x; vK = k;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;
const HEART_FS = `
precision highp float;
uniform vec3 uCam;
uniform float uTime, uGlow, uOpacity, uBeat, uBack, uPaper;
varying vec3 vN; varying vec3 vP; varying vec3 vBary; varying vec3 vW; varying float vR; varying float vK;
${GL_HASH}
vec3 env(vec3 r){
  vec3 c = mix(vec3(0.05, 0.035, 0.10), mix(vec3(0.62, 0.56, 0.82), vec3(0.93, 0.91, 0.99), uPaper), smoothstep(-0.4, 0.7, r.y));
  c += vec3(1.0, 0.98, 1.0) * pow(max(dot(r, normalize(vec3(-0.55, 0.65, 0.55))), 0.0), 16.0) * 1.7;
  c += vec3(0.80, 0.62, 1.0) * pow(max(dot(r, normalize(vec3(0.75, 0.15, 0.45))), 0.0), 9.0) * 0.9;
  c += vec3(1.0, 0.75, 0.95) * pow(max(dot(r, normalize(vec3(0.15, -0.45, -1.0))), 0.0), 5.0) * 0.55;
  c += vec3(0.9, 0.88, 1.0) * smoothstep(0.93, 1.0, sin(r.y * 14.0 + r.x * 4.0) * 0.5 + 0.5) * 0.45;
  return c;
}
void main(){
  vec3 N = normalize(vN);
  vec3 V = normalize(uCam - vP);
  if (!gl_FrontFacing) N = -N;
  // 每片刻面的明暗：跟著刻面轉的角度「慢慢」變（以前是把法線量化後亂數，轉動時一秒跳十幾次，像雜訊）
  float h = 0.5 + 0.5 * sin(vR * 37.0 + dot(normalize(vN), vec3(2.1, 1.4, 1.1)) * 2.2);
  float ct = clamp(dot(N, V), 0.0, 1.0);
  float F = 0.05 + 0.95 * pow(1.0 - ct, 4.0);
  vec3 R = reflect(-V, N);
  vec3 refl = env(R);
  vec3 tr = vec3(env(refract(-V, N, 0.64)).r, env(refract(-V, N, 0.655)).g, env(refract(-V, N, 0.675)).b);
  // 切面：深紫到淺紫，明暗對比大一點才像寶石（圖案靠刻面的明暗，不靠線）
  // 正對鏡頭的刻面（主要是中間的大桌面）是「看進寶石裡」：顏色深一點、透一點，看得到裡面亭部的刻面；
  // 折射到的亮光也壓一壓，不然整片桌面會變成一塊灰白
  float face = smoothstep(0.8, 1.0, ct);
  float hh = h * h;
  vec3 tint = mix(vec3(0.28, 0.15, 0.64), vec3(0.94, 0.86, 1.0), hh * (1.0 - 0.55 * face));
  vec3 trc = tr / (1.0 + tr * 0.45);
  vec3 body = pow(trc * tint * (0.6 + h * 0.65), vec3(1.18)) * 1.3;
  vec3 col = mix(body, refl, F);
  // 平的刻面轉到迎光的角度：整片亮起來（寶石一閃一閃的那種光）
  float plate = pow(max(dot(R, normalize(vec3(-0.45, 0.6, 0.66))), 0.0), 30.0) + pow(max(dot(R, normalize(vec3(0.62, 0.28, 0.73))), 0.0), 44.0) * 0.6 + pow(max(dot(R, normalize(vec3(-0.2, -0.55, 0.81))), 0.0), 36.0) * 0.4;
  float sheen = 0.5 + 0.5 * sin(dot(vP, vec3(2.3, 3.1, 1.7)) * 2.4 + h * 9.0 + uTime * 0.25);   // 光在刻面上是一道漸層（滑過去），不是一整片灰白
  col += vec3(0.95, 0.9, 1.0) * min(plate, 1.2) * sheen * (uBack > 0.5 ? 0.28 : 0.85);
  // （平的刻面不再加一道很窄的白光：整片同時打白，看起來是一塊灰白的磁磚；閃光改由「星芒」那一層畫）
  // 火彩：轉到某個角度時，個別切面閃一下粉、藍
  float fire = pow(max(0.0, sin(dot(R, vec3(7.0, 3.0, 5.0)) + h * 40.0 + uTime * 0.4)), 28.0);
  col += mix(vec3(1.0, 0.55, 0.85), vec3(0.55, 0.8, 1.0), fract(h * 7.0)) * fire * 0.7 * smoothstep(0.5, 0.66, h);
  // 稜線：只畫真的刻面交界（同一個刻面裡切三角形的那幾條不畫），很細，只有迎光（或邊緣）的亮
  vec3 fw = fwidth(vBary);
  vec3 l3 = (1.0 - smoothstep(fw * 0.3, fw * 1.25, vBary)) * vW;
  float edge = max(max(l3.x, l3.y), l3.z);
  float lit = 0.08 + 0.5 * pow(F, 0.6) + 0.42 * smoothstep(0.2, 0.9, dot(N, normalize(vec3(-0.5, 0.6, 0.62))));
  col = mix(col, vec3(0.98, 0.95, 1.0), edge * lit * (uBack > 0.5 ? 0.12 : 0.62));
  vec3 warm = mix(vec3(0.72, 0.40, 1.0), vec3(1.0, 0.62, 0.86), 0.35 + 0.3 * sin(uTime * 0.7 + h * 6.0));
  col += warm * (0.3 + 0.7 * uBeat) * uGlow * pow(ct, 1.6) * (uBack > 0.5 ? 1.15 : 0.45);
  if (uBack > 0.5) col *= vec3(0.5, 0.4, 0.78);
  float a = uBack > 0.5 ? 0.92 : mix(mix(0.5, 0.36, face), 0.96, F) + edge * lit * 0.2 + min(plate, 1.0) * sheen * 0.35;
  a *= 1.0 - smoothstep(0.75, 1.0, vK) * 0.8;
  gl_FragColor = vec4(col, clamp(a, 0.0, 1.0) * uOpacity);
}
`;

// ---------- 卡片 ----------
// 卡片是有厚度的（圓角的薄板）：正面＝卡面、背面＝卡背、側邊＝珍珠銀的燙邊
const CARD_VS = `
varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vLN;
void main(){
  vUv = position.xy / vec2(0.625, 1.0) + 0.5;
  vLN = normal;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * normal);
  vV = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;
const CARD_FS = `
precision highp float;
uniform sampler2D uFront, uBack;
uniform vec4 uRect;
uniform float uOpacity, uGlow, uHover, uTime, uSeed, uDark;
varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vLN;
vec3 iri(float x){ return 0.5 + 0.5 * cos(6.2831853 * (x + vec3(0.0, 0.33, 0.67))); }
void main(){
  vec3 N = normalize(vN), V = normalize(vV), R = reflect(-V, N);
  vec3 Lk = normalize(vec3(-0.6, 0.8, 0.3));
  float sweep = dot(Lk, R);
  vec4 c;
  if (abs(vLN.z) < 0.5) {   // 燙邊
    float sp = pow(max(sweep, 0.0), 10.0);
    c = vec4(mix(vec3(0.58, 0.5, 0.8), vec3(0.98, 0.96, 1.0), 0.35 + 0.65 * sp) + iri(vUv.y * 1.5 + uSeed) * 0.06, 1.0);
  } else if (vLN.z > 0.0) {
    c = texture2D(uFront, uRect.xy + vUv * uRect.zw);
    // 珍珠紙的虹彩：跟著角度流動，只在淺色的紙上（夜空窗不染）
    float lum = dot(c.rgb, vec3(0.299, 0.587, 0.114));
    float hv = dot(V, vec3(0.45, 0.62, 0.0)) * 1.8 + vUv.x * 0.55 + vUv.y * 0.8 + uSeed;
    c.rgb += (iri(hv) - 0.5) * 0.085 * smoothstep(0.6, 0.88, lum);
    c.rgb += vec3(1.0, 0.97, 1.0) * smoothstep(0.88, 0.995, sweep) * 0.38;
  } else {
    c = texture2D(uBack, vec2(1.0 - vUv.x, vUv.y));
    c.rgb += vec3(0.85, 0.78, 1.0) * smoothstep(0.9, 0.995, sweep) * 0.25;
  }
  vec2 q = abs(vUv - 0.5);
  float rim = smoothstep(0.465, 0.5, max(q.x, q.y)) * step(0.5, abs(vLN.z));
  c.rgb = mix(c.rgb, vec3(1.0, 0.95, 1.0), rim * (uGlow * 0.22 + uHover * 0.45));
  c.rgb *= mix(1.0, 0.86, uDark);
  gl_FragColor = vec4(c.rgb + vec3(0.55, 0.35, 0.95) * uHover * 0.1, c.a * uOpacity);
}
`;

// ---------- 光環（紫色的門） ----------
const RING_FS = `
precision highp float;
varying vec2 vUv;
uniform float uTime, uIgnite, uGlow, uVoid, uR;
${GL_HASH}
void main(){
  vec2 p = (vUv - 0.5) * 2.0;
  float r = length(p) / uR;
  float a = atan(p.y, p.x);
  float ang = fract(0.25 - a / 6.2831853);
  float show = 1.0 - smoothstep(uIgnite - 0.02, uIgnite + 0.002, ang) * (1.0 - smoothstep(0.96, 0.995, uIgnite));   // 點亮完成：整圈補滿（不然正上方會留一道縫）
  float head = exp(-pow((ang - uIgnite) / 0.012, 2.0)) * step(0.001, uIgnite) * (1.0 - step(0.999, uIgnite));
  float fl = 0.88 + 0.12 * sin(a * 7.0 + uTime * 1.7) * sin(a * 3.0 - uTime * 1.1);
  float d = r - 1.0, px = max(fwidth(r), 1e-4);
  if (d < -0.5 || d > 0.6) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }   // 離光環很遠的地方什麼都不加（省下大半個畫面的計算）
  // 一條髮絲細的亮線＋貼著它的窄光＋很淡的大光暈；外圈、內圈各一道更細更淡的線（像星盤）
  float core = exp(-pow(d / max(0.0045, px * 0.85), 2.0));
  float glow = exp(-pow(d / 0.038, 2.0)) * 0.5 + exp(-pow(d / 0.15, 2.0)) * 0.15;
  float fine = exp(-pow((r - 1.085) / max(0.0026, px * 0.7), 2.0)) * 0.34 + exp(-pow((r - 0.925) / max(0.0026, px * 0.7), 2.0)) * 0.2;
  vec3 cc = mix(vec3(0.62, 0.36, 1.0), vec3(1.0, 0.62, 0.92), 0.5 + 0.5 * sin(a * 2.0 + uTime * 0.4));
  vec3 col = vec3(1.0, 0.95, 1.0) * core * 1.05 + cc * glow * fl * 1.15 + vec3(0.86, 0.78, 1.0) * fine;
  // 三顆沿著光環慢慢走的光點（拖著短短的尾巴）
  float sp = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float ph = fract(uTime * (0.021 + fi * 0.007) * (mod(fi, 2.0) > 0.5 ? -1.0 : 1.0) + fi * 0.37);
    float da = fract(ang - ph + 0.5) - 0.5;
    float tail = mod(fi, 2.0) > 0.5 ? da : -da;   // 尾巴在走過的那一側
    sp += exp(-pow(da / 0.0035, 2.0)) * 1.6 + (tail > 0.0 ? exp(-tail / 0.035) * 0.35 : 0.0);
  }
  col += vec3(1.0, 0.95, 1.0) * sp * exp(-pow(d / 0.012, 2.0)) * smoothstep(0.98, 1.0, uIgnite);
  col *= show * uGlow;
  col += vec3(1.0, 0.9, 1.0) * head * exp(-pow(d / 0.04, 2.0)) * 2.0;
  gl_FragColor = vec4(col, 1.0);
}
`;
const VOID_FS = `
precision highp float;
varying vec2 vUv;
uniform float uVoid, uR, uTime;
${GL_HASH}
void main(){
  vec2 p = (vUv - 0.5) * 2.0;
  float r = length(p) / uR;
  float m = (1.0 - smoothstep(0.86, 1.0, r)) * uVoid;
  vec2 sp = p * 18.0 + vec2(uTime * 0.05, 0.0);
  vec2 id = floor(sp); float h = hash12(id);
  float st = step(0.93, h) * smoothstep(0.12, 0.0, length(fract(sp) - 0.5 - (hash22(id) - 0.5) * 0.6)) * (0.5 + 0.5 * sin(uTime * 2.0 + h * 30.0));
  vec3 col = mix(vec3(0.02, 0.012, 0.04), vec3(0.09, 0.05, 0.16), smoothstep(1.0, 0.2, r)) + vec3(0.9, 0.85, 1.0) * st * 0.8;
  gl_FragColor = vec4(col, m * 0.78);
}
`;
const PLANE_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

// ---------- 漂浮的玻璃碎片（一個 draw call） ----------
const SHARD_VS = `
attribute vec4 aSeed;   // xyz＝基本位置（-1..1）、w＝亂數
attribute vec4 aSpin;   // xyz＝旋轉軸、w＝速度
attribute vec3 aBary;
uniform float uTime, uBurst, uVis, uScale;
uniform vec3 uBox, uC;
uniform vec4 uPoke;
varying vec3 vN; varying vec3 vP; varying vec3 vBary; varying float vT; varying float vA;
vec3 rotA(vec3 v, vec3 ax, float a){ return v * cos(a) + cross(ax, v) * sin(a) + ax * dot(ax, v) * (1.0 - cos(a)); }
void main(){
  vec3 ax = normalize(aSpin.xyz + 0.001);
  float ang = uTime * aSpin.w + aSeed.w * 40.0;
  vec3 base = aSeed.xyz * uBox + uC;
  base.y += sin(uTime * 0.25 + aSeed.w * 20.0) * 0.12;
  base.x += cos(uTime * 0.18 + aSeed.w * 13.0) * 0.1;
  vec3 dirO = normalize(base - uC + vec3(0.0, 0.0, 0.6));
  base += dirO * uBurst * (2.0 + aSeed.w * 5.0);
  ang += uBurst * 6.0 * aSeed.w;
  vec2 pd = base.xy - uPoke.xy;
  float pk = exp(-dot(pd, pd) * 3.0) * exp(-uPoke.z * 1.6) * step(0.0, uPoke.z) * uPoke.w;
  base.xy += normalize(pd + 1e-4) * pk * 0.6;
  ang += pk * 4.0;
  float sc = uScale * (0.45 + aSeed.w * 0.9);
  vec3 sh = vec3(0.5 + fract(aSeed.w * 13.7) * 0.6, 0.85 + fract(aSeed.w * 5.31) * 0.9, 1.0);   // 每一片長得不一樣（細長的、短的）
  vec3 p = rotA(position * sc * sh, ax, ang) + base;
  vN = rotA(normal, ax, ang);
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vP = wp.xyz; vBary = aBary; vT = step(0.6, fract(aSeed.w * 7.31));
  vA = clamp((uVis - aSeed.w) * 14.0 + 1.0, 0.0, 1.0) * (1.0 - smoothstep(0.85, 1.0, uBurst)) * (1.0 - smoothstep(1.0, 2.8, p.z) * 0.55);   // 離鏡頭太近的淡一點（像失焦）
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;
const SHARD_FS = `
precision highp float;
uniform vec3 uCam;
varying vec3 vN; varying vec3 vP; varying vec3 vBary; varying float vT; varying float vA;
void main(){
  if (vA < 0.01) discard;
  vec3 N = normalize(vN); vec3 V = normalize(uCam - vP);
  if (dot(N, V) < 0.0) N = -N;
  vec3 R = reflect(-V, N);
  float sky = smoothstep(-0.3, 0.8, R.y);
  float gl = pow(max(dot(R, normalize(vec3(-0.4, 0.7, 0.6))), 0.0), 40.0) * 2.0 + pow(max(dot(R, normalize(vec3(0.7, 0.2, 0.5))), 0.0), 14.0) * 0.6;
  float F = 0.1 + 0.9 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
  // 深色的是墨色玻璃、淺色的是透明玻璃：身體幾乎看不見，只有轉到迎光的角度才閃一下（不畫成三角形的框）
  vec3 dark = mix(vec3(0.05, 0.03, 0.1), vec3(0.42, 0.33, 0.64), sky * F) + gl * vec3(0.9, 0.85, 1.0);
  vec3 lite = mix(vec3(0.72, 0.66, 0.92), vec3(0.98, 0.96, 1.0), sky) + gl * vec3(1.0);
  vec3 col = mix(dark, lite, vT);
  float e = min(min(vBary.x, vBary.y), vBary.z), ew = fwidth(e);
  float edge = 1.0 - smoothstep(ew * 0.4, ew * 1.4, e);
  float core = smoothstep(0.0, 0.28, e);   // 中間亮、邊緣淡：看起來是一點閃光，不是一個三角形
  col = mix(col, vec3(0.97, 0.95, 1.0), edge * 0.25);
  float g1 = min(gl, 1.0);
  float body = mix(0.2 + 0.4 * F + g1 * 0.65, 0.08 + 0.42 * F + g1 * 0.7, vT);
  gl_FragColor = vec4(col, vA * clamp(body * mix(0.3, 1.0, core) + edge * (0.08 + g1 * 0.2), 0.0, 1.0));
}
`;

// ---------- 星點（四芒的閃光） ----------
const SPARK_VS = `
attribute vec4 aSeed;
uniform float uTime, uPx, uVis, uBox;
uniform vec3 uC;
varying float vTw; varying float vBig;
void main(){
  vec3 p = aSeed.xyz * vec3(uBox * 1.6, uBox, 3.0) + uC;
  p.y += mod(uTime * 0.03 * (0.4 + aSeed.w), 0.6) - 0.3;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vTw = (0.5 + 0.5 * sin(uTime * (1.2 + aSeed.w * 3.0) + aSeed.w * 90.0)) * step(aSeed.w, uVis);
  vBig = step(0.86, aSeed.w);
  gl_PointSize = uPx * (vBig > 0.5 ? 13.0 : 3.2 + aSeed.w * 2.5) * (6.0 / -mv.z);
  gl_Position = projectionMatrix * mv;
}
`;
const SPARK_FS = `
precision highp float;
varying float vTw; varying float vBig;
void main(){
  vec2 p = gl_PointCoord - 0.5;
  float d = length(p);
  float a = smoothstep(0.5, 0.0, d);
  if (vBig > 0.5) { float cr = max(smoothstep(0.06, 0.0, abs(p.x)) * smoothstep(0.5, 0.0, abs(p.y)), smoothstep(0.06, 0.0, abs(p.y)) * smoothstep(0.5, 0.0, abs(p.x))); a = cr * 0.9 + smoothstep(0.18, 0.0, d); }
  else a = pow(a, 2.0);
  gl_FragColor = vec4(vec3(0.95, 0.9, 1.0) * a * vTw, 1.0);
}
`;

// ---------- 景深的光斑（離對焦面越遠越大、越淡；夜裡才看得到） ----------
const BOKEH_VS = `
attribute vec4 aSeed;
uniform float uTime, uPx, uVis, uBox;
uniform vec3 uC;
varying float vA; varying vec3 vCol;
void main(){
  vec3 p = vec3(aSeed.x * uBox * 1.25, aSeed.y * uBox * 1.05, mix(-5.5, 3.6, aSeed.z)) + uC;
  p.x += sin(uTime * 0.05 + aSeed.w * 30.0) * 0.35;
  p.y += cos(uTime * 0.04 + aSeed.w * 17.0) * 0.28;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float dof = abs(p.z - uC.z);
  gl_PointSize = uPx * (16.0 + dof * 15.0 + aSeed.w * 14.0) * (6.0 / -mv.z);
  float tw = 0.6 + 0.4 * sin(uTime * (0.25 + aSeed.w * 0.3) + aSeed.w * 12.0);
  vA = uVis * tw * mix(0.05, 0.13, fract(aSeed.w * 7.0)) / (1.0 + dof * 0.18);
  vCol = mix(vec3(0.6, 0.44, 1.0), vec3(1.0, 0.62, 0.9), step(0.72, fract(aSeed.w * 3.7)));
  gl_Position = projectionMatrix * mv;
}
`;
const BOKEH_FS = `
precision highp float;
varying float vA; varying vec3 vCol;
void main(){
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  float disc = smoothstep(1.0, 0.84, d);
  float rim = smoothstep(0.62, 0.93, d) * disc;   // 鏡頭光斑：邊緣亮一點、中間平
  gl_FragColor = vec4(vCol * (disc * 0.55 + rim * 0.5) * vA, 1.0);
}
`;

// ---------- 星芒（心的刻面交界上，輪流亮起一顆十字星光） ----------
const GLINT_VS = `
attribute vec4 aG;   // x 週期（秒）、y 相位、z 大小、w 角度
uniform float uTime, uPx, uVis, uSize;
varying float vA; varying float vRot;
void main(){
  float u = fract(uTime / aG.x + aG.y), w = 1.15 / aG.x;   // 每個週期只亮 1.15 秒
  float e = u < w ? sin(3.14159265 * u / w) : 0.0;
  e *= e;
  vA = e * uVis;
  vRot = aG.w + e * 0.35;   // 亮起來時順手轉一點點
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = vA > 0.003 ? uPx * uSize * aG.z * (0.45 + 0.55 * e) * (10.0 / -mv.z) : 0.0;
  gl_Position = projectionMatrix * mv;
}
`;
const GLINT_FS = `
precision highp float;
varying float vA; varying float vRot;
void main(){
  vec2 p = (gl_PointCoord - 0.5) * 2.0;
  float c = cos(vRot), s = sin(vRot);
  p = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  float r = length(p);
  vec2 q = abs(p);
  // 長的直十字＋短而淡的斜十字＋一點小小的亮心
  float ray = exp(-q.y * 30.0) * pow(max(1.0 - q.x * 1.18, 0.0), 1.9) + exp(-q.x * 30.0) * pow(max(1.0 - q.y, 0.0), 1.9);
  vec2 d = abs(vec2(p.x + p.y, p.x - p.y)) * 0.7071;
  ray += (exp(-d.y * 42.0) * pow(max(1.0 - d.x * 2.3, 0.0), 2.0) + exp(-d.x * 42.0) * pow(max(1.0 - d.y * 2.3, 0.0), 2.0)) * 0.32;
  float core = exp(-r * r * 90.0) * 1.15 + exp(-r * 7.5) * 0.2;
  vec3 col = mix(vec3(0.80, 0.66, 1.0), vec3(1.0, 0.97, 1.0), clamp(core, 0.0, 1.0));
  gl_FragColor = vec4(col * (ray * 0.85 + core) * vA, 1.0);
}
`;

// ---------- 碎裂的玻璃面（把那一格畫面切成碎片往鏡頭飛） ----------
const PANE_VS = `
attribute vec2 aC;
attribute vec3 aRand;
attribute vec3 aBary;
attribute vec3 aW;
uniform float uFly, uCrack, uAspect, uMaxR;
uniform vec2 uHit;
varying vec2 vUv; varying vec3 vBary; varying float vK; varying float vD; varying vec3 vW; varying vec3 vRand;
vec3 rotA(vec3 v, vec3 ax, float a){ return v * cos(a) + cross(ax, v) * sin(a) + ax * dot(ax, v) * (1.0 - cos(a)); }
void main(){
  vUv = position.xy * 0.5 + 0.5;
  vec2 dc = (aC - uHit) * vec2(uAspect, 1.0);
  float dist = length(dc) / uMaxR;
  vD = dist;
  float k = clamp((uFly - dist * 0.42 - aRand.x * 0.12) / 0.6, 0.0, 1.0);
  k = k * k;
  vK = k;
  vec3 c = vec3(aC * vec2(uAspect, 1.0), 0.0);
  vec3 p = vec3(position.xy * vec2(uAspect, 1.0), 0.0) - c;
  vec3 ax = normalize(aRand * 2.0 - 1.0 + 0.001);
  p = rotA(p, ax, k * (2.0 + aRand.y * 4.0));
  vec2 dir = normalize(dc + (aRand.xy - 0.5) * 0.3 + 1e-4);
  p += c + vec3(dir * k * (0.8 + aRand.z * 1.5), 0.0);
  float z = min(-1.0 + p.z * 0.5 + k * (0.55 + aRand.y * 0.3), -0.16);
  gl_Position = vec4(p.x / uAspect / -z, p.y / -z, 0.0, 1.0);
  vBary = aBary; vW = aW; vRand = aRand;
}
`;
const PANE_FS = `
precision highp float;
uniform sampler2D uImg;
uniform float uCrack, uFly, uAspect, uMaxR;
uniform vec2 uHit;
varying vec2 vUv; varying vec3 vBary; varying float vK; varying float vD; varying vec3 vW; varying vec3 vRand;
void main(){
  // 裂紋只走放射線與部分同心圈（vW＝這個三角形三條邊各自要不要畫），從撞擊點一路長出去
  vec3 fw = fwidth(vBary);
  vec3 l3 = 1.0 - smoothstep(fw * 0.22, fw * 1.0, vBary);
  vec3 h3 = 1.0 - smoothstep(vec3(0.0), fw * 5.0, vBary);
  float line = max(max(l3.x * vW.x, l3.y * vW.y), l3.z * vW.z);
  float halo = max(max(h3.x * vW.x, h3.y * vW.y), h3.z * vW.z);
  float lineAll = max(max(l3.x, l3.y), l3.z);
  vec2 q = (vUv * 2.0 - 1.0 - uHit) * vec2(uAspect, 1.0);
  float r = length(q) / uMaxR;
  float front = uCrack * 1.12;
  float grown = smoothstep(front, front - 0.05, r + (vRand.x - 0.5) * 0.06);
  // 裂開的每一片微微錯位、亮度不一（像玻璃的折射）
  vec2 off = (vRand.xy - 0.5) * 0.008 * grown;
  vec3 c = texture2D(uImg, vUv + off).rgb;
  c *= 1.0 + (vRand.z - 0.5) * 0.16 * grown;
  // 裂紋：靠近撞擊點亮、越往外越細越淡；旁邊一點點稜鏡的彩色（每條偏一點粉或藍）
  float fade = mix(1.0, 0.5, smoothstep(0.08, 0.95, r));
  c = mix(c, vec3(1.0, 0.98, 1.0), line * grown * 0.9 * fade);
  c += mix(vec3(0.55, 0.85, 1.0), vec3(1.0, 0.6, 0.92), vRand.y) * halo * grown * 0.14 * fade;
  c += vec3(1.0, 0.95, 1.0) * exp(-length(q) * 38.0) * min(1.0, uCrack * 3.0) * 0.9;   // 撞擊點
  c += vec3(0.8, 0.7, 1.0) * max(line, lineAll * 0.3) * vK * 0.5;
  c *= 1.0 - vK * 0.25;
  gl_FragColor = vec4(c, 1.0 - smoothstep(0.55, 1.0, vK));
}
`;
const FLASH_FS = `
precision highp float;
varying vec2 vUv;
uniform float uA;
uniform vec3 uC;
void main(){
  vec2 p = vUv - 0.5;
  float v = 1.0 - smoothstep(0.1, 0.85, length(p));
  gl_FragColor = vec4(uC * (0.55 + 0.45 * v), uA * (0.6 + 0.4 * v));
}
`;

// ======================================================================================
// 形狀
// ======================================================================================
// 心：心形的明亮式切工（真的寶石那樣排刻面，不是把球切成碎三角形）
//   冠部：一大片桌面、一圈星刻面、風箏面、上腰面；一圈薄薄的腰；亭部：下腰面、主刻面收到底尖。
//   每個刻面一個法線（平的才像寶石）、一組重心與亂數（碎開／拼起來時整片一起動）；aW＝三條邊要不要畫成稜線
//   K＝外形上的主刻面數（偶數，底尖剛好落在桌面的頂點上）
function heartCut(K = 16) {
  const H = (t) => [16 * Math.pow(Math.sin(t), 3), 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)];
  // 右半邊（上面的凹口 → 底尖）依弧長取 K+1 點，左半邊鏡射：腰圍一圈 2K 點（順時針；偶數點對桌面、奇數點對星刻面）
  const M = 1600, raw = [], acc = [0];
  for (let i = 0; i <= M; i++) raw.push(H((i / M) * Math.PI));
  for (let i = 1; i <= M; i++) acc.push(acc[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
  const half = [];
  for (let k = 0, j = 0; k <= K; k++) {
    const want = (acc[M] * k) / K;
    while (j < M - 1 && acc[j + 1] < want) j++;
    const f = clamp((want - acc[j]) / Math.max(1e-9, acc[j + 1] - acc[j]));
    half.push([lerp(raw[j][0], raw[j + 1][0], f), lerp(raw[j][1], raw[j + 1][1], f)]);
  }
  half[0] = [0, raw[0][1]]; half[K] = [0, raw[M][1]];
  const ring2 = half.slice();
  for (let k = K - 1; k >= 1; k--) ring2.push([-half[k][0], half[k][1]]);
  let y0 = Infinity, y1 = -Infinity;
  ring2.forEach((p) => { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
  const sc = 2 / (y1 - y0), my = (y0 + y1) / 2;
  const O = ring2.map(([x, y]) => [x * sc * 0.94, (y - my) * sc]);   // 高 2（y：-1..1），寬約 2.1
  const N2 = 2 * K, C = [0, -0.06];   // 刻面往這一點收（心的視覺重心，比幾何中心低一點）
  const ring = (s, z, odd) => { const a = []; for (let i = 0; i < K; i++) { const p = O[2 * i + (odd ? 1 : 0)]; a.push([C[0] + (p[0] - C[0]) * s, C[1] + (p[1] - C[1]) * s, z]); } return a; };
  const zT = 0.3, zS = 0.215, zG = 0.032, zP = -0.36, zC = -0.6;
  const Tt = ring(0.5, zT, false), S = ring(0.77, zS, true), P = ring(0.5, zP, false);
  const G = O.map(([x, y]) => [x, y, zG]), Gb = O.map(([x, y]) => [x, y, -zG]);
  const Tc = [C[0], C[1], zT], Cu = [C[0], C[1] - 0.04, zC];
  const UP = [0, 0, 1], DOWN = [0, 0, -1];
  const facets = [];   // { tris: [[a, b, c, [對著 a、b、c 的邊權重]], ...], hint: 朝外的方向 }
  const face = (tris, hint) => facets.push({ tris, hint });
  const table = [];
  for (let i = 0; i < K; i++) {
    const i1 = (i + 1) % K, im = (i + K - 1) % K, g0 = 2 * i, g1 = 2 * i + 1, g2 = (2 * i + 2) % N2;
    table.push([Tc, Tt[i], Tt[i1], [1, 0, 0]]);                                            // 桌面（扇形；裡面的線不畫）
    face([[Tt[i], S[i], Tt[i1], [1, 1, 1]]], UP);                                         // 星刻面
    face([[Tt[i], S[i], G[g0], [1, 0, 1]], [Tt[i], G[g0], S[im], [1, 1, 0]]], UP);        // 風箏面（兩個三角形是同一面）
    face([[S[i], G[g0], G[g1], [1, 1, 1]]], UP);                                          // 上腰面
    face([[S[i], G[g1], G[g2], [1, 1, 1]]], UP);
    face([[Gb[g0], Gb[g1], P[i], [1, 1, 1]]], DOWN);                                      // 下腰面
    face([[Gb[g1], Gb[g2], P[i1], [1, 1, 1]]], DOWN);
    face([[Gb[g1], P[i1], P[i], [1, 1, 1]]], DOWN);                                       // 亭部主刻面
    face([[P[i], P[i1], Cu, [1, 1, 1]]], DOWN);
  }
  face(table, UP);
  for (let j = 0; j < N2; j++) {   // 腰：一圈窄窄的帶子
    const j1 = (j + 1) % N2;
    face([[G[j], G[j1], Gb[j1], [0.5, 0, 1]], [G[j], Gb[j1], Gb[j], [1, 0.5, 0]]], [-(O[j1][1] - O[j][1]), O[j1][0] - O[j][0], 0]);
  }
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const pos = [], nor = [], cen = [], rnd3 = [], bary = [], wts = [], rr = rng(31);
  facets.forEach(({ tris, hint }) => {
    const n = [0, 0, 0], c = [0, 0, 0];
    tris.forEach(([a, b, d]) => { const x = cross(sub(b, a), sub(d, a)); for (let k = 0; k < 3; k++) { n[k] += x[k]; c[k] += (a[k] + b[k] + d[k]) / (3 * tris.length); } });
    const flip = n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0;
    const len = Math.hypot(n[0], n[1], n[2]) || 1, nn = n.map((v) => (flip ? -v : v) / len);
    const r3 = [rr(), rr(), rr()];
    tris.forEach(([a, b, d, w]) => {
      const vs = flip ? [a, d, b] : [a, b, d], ws = flip ? [w[0], w[2], w[1]] : w;
      vs.forEach((p, k) => { pos.push(p[0], p[1], p[2]); nor.push(...nn); cen.push(...c); rnd3.push(...r3); bary.push(k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0); wts.push(...ws); });
    });
  });
  const crown = [...Tt, ...S, ...G.filter((p, j) => j % 2 === 0 && p[1] > -0.35)];   // 星芒可以出現的地方：桌面、星刻面的頂點、上半圈的腰
  return { pos, nor, cen, rnd: rnd3, bary, wts, crown, facets: facets.length };
}
function heartGeometry(K = 16) {
  const h = heartCut(K), g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(h.pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(h.nor, 3));
  g.setAttribute('aCenter', new T.Float32BufferAttribute(h.cen, 3));
  g.setAttribute('aRand', new T.Float32BufferAttribute(h.rnd, 3));
  g.setAttribute('aBary', new T.Float32BufferAttribute(h.bary, 3));
  g.setAttribute('aW', new T.Float32BufferAttribute(h.wts, 3));
  g.userData.crown = h.crown;
  return g;
}
// 卡片的立體外形：圓角的薄板（寬 0.625、高 1、厚 0.016），正面朝 +z
function cardGeometry() {
  const w = 0.625, h = 1, r = (CARD_R / 300) * w, d = 0.016, s = new T.Shape();
  s.moveTo(-w / 2 + r, -h / 2); s.lineTo(w / 2 - r, -h / 2); s.absarc(w / 2 - r, -h / 2 + r, r, -Math.PI / 2, 0, false);
  s.lineTo(w / 2, h / 2 - r); s.absarc(w / 2 - r, h / 2 - r, r, 0, Math.PI / 2, false);
  s.lineTo(-w / 2 + r, h / 2); s.absarc(-w / 2 + r, h / 2 - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-w / 2, -h / 2 + r); s.absarc(-w / 2 + r, -h / 2 + r, r, Math.PI, Math.PI * 1.5, false);
  const g = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 6 });
  g.translate(0, 0, -d / 2);
  return g;
}
function shardGeometry() {   // 一片不規則的薄三角玻璃（兩面）
  const g = new T.BufferGeometry();
  const p = [0, 0.55, 0, -0.32, -0.4, 0.04, 0.42, -0.22, -0.03];
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('aBary', new T.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1], 3));
  g.computeVertexNormals();
  return g;
}
// 碎裂面：以撞擊點為中心的蛛網狀裂紋（同心圈＋放射線，再打散一點）
function paneGeometry(hit, aspect, quality) {
  const rnd = rng(99), K = quality === 'low' ? 7 : 10, S = quality === 'low' ? 14 : 22;
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => Math.hypot((x - hit[0]) * aspect, y - hit[1]));
  const maxR = Math.max(...corners) * 1.05;
  const rings = [];
  for (let k = 0; k <= K; k++) {
    const r = k === 0 ? 0 : maxR * Math.pow(k / K, 1.55), row = [];
    for (let s = 0; s < S; s++) {
      const a = ((s + (k ? (rnd() - 0.5) * 0.55 : 0)) / S) * TAU, rr = k === 0 ? 0 : r * (1 + (rnd() - 0.5) * 0.16);
      row.push([hit[0] + (Math.cos(a) * rr) / aspect, hit[1] + Math.sin(a) * rr]);
    }
    rings.push(row);
  }
  // 每條邊要不要畫成裂紋：放射線大多畫（有的長、有的短），同心圈越外面越稀疏，三角形的對角線幾乎不畫
  const len = []; for (let s = 0; s < S; s++) len.push(rnd() < 0.35 ? K : Math.floor(K * (0.45 + rnd() * 0.55)));
  const rwT = []; for (let k = 0; k < K; k++) { const row = []; for (let s = 0; s < S; s++) row.push(k < len[s] ? 0.75 + rnd() * 0.25 : 0.08); rwT.push(row); }
  const rw = (k, s) => rwT[k][(s + S) % S];
  const cwT = []; for (let k = 0; k <= K; k++) { const row = []; for (let s = 0; s < S; s++) row.push(k > 0 && rnd() < 0.6 - 0.42 * (k / K) ? 0.35 + rnd() * 0.45 : 0); cwT.push(row); }   // 同心的裂紋稀一點（不要像蜘蛛網）
  const cw = (k, s) => cwT[k][(s + S) % S];
  const dg = () => (rnd() < 0.12 ? 0.35 : 0);
  const P = [], C = [], R = [], B = [], W = [];
  const add = (a, b, c, w) => {   // w：對著 a、b、c 那三條邊的權重
    const cx = (a[0] + b[0] + c[0]) / 3, cy = (a[1] + b[1] + c[1]) / 3, r3 = [rnd(), rnd(), rnd()];
    [a, b, c].forEach((v, i) => { P.push(v[0], v[1], 0); C.push(cx, cy); R.push(...r3); B.push(i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0); W.push(...w); });
  };
  for (let k = 0; k < K; k++) {
    for (let s = 0; s < S; s++) {
      const a = rings[k][s], b = rings[k][(s + 1) % S], c = rings[k + 1][s], d = rings[k + 1][(s + 1) % S];
      if (k === 0) { add(a, d, c, [cw(1, s), rw(0, s), rw(0, s + 1)]); continue; }
      const dw = dg();
      if (rnd() < 0.5) { add(a, b, d, [rw(k, s + 1), dw, cw(k, s)]); add(a, d, c, [cw(k + 1, s), rw(k, s), dw]); }
      else { add(a, b, c, [dw, rw(k, s), cw(k, s)]); add(b, d, c, [cw(k + 1, s), dw, rw(k, s + 1)]); }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  g.setAttribute('aC', new T.Float32BufferAttribute(C, 2));
  g.setAttribute('aRand', new T.Float32BufferAttribute(R, 3));
  g.setAttribute('aBary', new T.Float32BufferAttribute(B, 3));
  g.setAttribute('aW', new T.Float32BufferAttribute(W, 3));
  return { g, maxR };
}
function circlePts(r, n = 160, y = 0) { const a = []; for (let i = 0; i <= n; i++) { const t = (i / n) * TAU; a.push(Math.cos(t) * r, Math.sin(t) * r + y, 0); } return a; }
function lineObj(pts, color, opacity) {
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  const m = new T.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false, depthTest: false });
  const l = new T.Line(g, m); l.userData.n = pts.length / 3; l.frustumCulled = false;
  return l;
}
function segObj(pts, color, opacity) {
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  const m = new T.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false, depthTest: false });
  const l = new T.LineSegments(g, m); l.userData.n = pts.length / 3; l.frustumCulled = false;
  return l;
}

// ======================================================================================
// 鏡頭（導演）：每個鏡頭給出這一刻所有參數的目標值；換鏡頭時從當下的值平滑過去
// ======================================================================================
const BASE = {
  inkTh: -0.7, inkSoft: 0.05, spat: 0, night: 1, stars: 0.5, glow: 0,
  heart: 0, burst: 1, spread: 1, fly: 0, hScale: 1, hGlow: 0.3, beat: 1, hY: 0, paper: 0,
  ember: 0, emberS: 1,
  ring: 0, ignite: 0, rVoid: 0, rScale: 1,
  hud: 0, hudDraw: 0, txt: 0,
  cards: 0, cIn: 0, cMode: 0, cOut: 0, cSpin: 0.035, cDark: 0,
  shards: 0, sBurst: 0, mist: 0, spark: 0, bokeh: 0, streak: 1,
  camZ: 10, camX: 0, camY: 0, roll: 0,
  flash: 0, cy: 0,
};
function heartbeat(t) {   // 一長一短的心跳（每 1.15 秒）
  const p = t % 1.15;
  return Math.exp(-Math.pow(p / 0.07, 2)) + 0.62 * Math.exp(-Math.pow((p - 0.25) / 0.065, 2));
}
// 鏡頭：to(t, L) 回傳目標值；blend＝從前一個鏡頭過來花幾秒；dur＋next＝自動接下一個；cues＝時間點
const SHOTS = {
  // 一片墨，中間一點紫光；水晶還是散開的碎片，淡淡地浮著、等人喚醒（閘門與開頭）
  dark: { blend: 0.6, to: () => ({ inkTh: -0.7, night: 1, ember: 1, emberS: 1, heart: 0.55, burst: 0.8, spread: 1.15, hGlow: 0.25, stars: 0.35, hud: 0.6, hudDraw: 0.35, ring: 0, cards: 0, mist: 0, shards: 0.15, spark: 0.4, bokeh: 0.45, streak: 1, camZ: 10.6, flash: 0, glow: 0.15, txt: 0 }) },
  // 墨退開、露出紙；心從碎片拼起來；HUD 一圈圈畫出來
  reveal: {
    dur: 2.7, next: 'cardsIn', blend: 0.25,
    cues: [[0.05, 'beat'], [0.35, 'reveal'], [1.4, 'assemble']],
    to: (t) => {
      const k = E.inOut(clamp(t / 2.5));
      return { night: 0, inkTh: lerp(-0.55, 0.5, k), inkSoft: lerp(0.18, 0.05, k), spat: sstep(0.5, 1, k), stars: 0.55, paper: k,
        ember: lerp(1, 0.55, k), emberS: lerp(1, 1.9, k), heart: lerp(0.55, 1, sstep(0.1, 0.5, k)), burst: 0.8 * (1 - E.out(clamp((t - 0.3) / 2.1))), spread: 1.15,
        hGlow: lerp(0.25, 0.6, k), hud: 1, hudDraw: E.out(clamp((t - 0.4) / 2.2)), txt: sstep(0.5, 1, k), camZ: lerp(10.6, 10, k), shards: 0.3, spark: 0.5, glow: 0, bokeh: lerp(0.45, 0.06, k), streak: lerp(1, 0.25, k) };
    },
  },
  // 記憶卡沿著軌道一張一張就位（翻面）
  cardsIn: {
    dur: 3.0, next: 'tableau', blend: 0.4,
    cues: APPS.map((_, o) => [0.2 + o * 0.137, 'card']),
    to: (t) => ({ night: 0, inkTh: 0.5, inkSoft: 0.05, spat: 1, paper: 1, heart: 1, burst: 0, ember: 0.5, emberS: 1.9, hud: 1, hudDraw: 1, txt: 1,
      cards: 1, cIn: clamp(t / 2.9), cMode: 0, shards: 0.35, spark: 0.5, bokeh: 0.06, streak: 0.25, camZ: 10 - t * 0.08, camX: Math.sin(t * 0.4) * 0.05 }),
  },
  tableau: {
    dur: 1.5, next: 'crack', blend: 0.6, cues: [[0.4, 'beat']],
    to: (t) => ({ night: 0, inkTh: 0.5, spat: 1, paper: 1, heart: 1, burst: 0, hGlow: 0.6 + t * 0.4, cards: 1, cIn: 1, cMode: 0, hud: 1, hudDraw: 1, txt: 1, camZ: 9.76 - t * 0.12, shards: 0.35, spark: 0.5, bokeh: 0.06, streak: 0.25 }),
  },
  // 玻璃裂開：裂紋從心往外爬
  crack: { dur: 0.75, next: 'shatter', blend: 0.2, cues: [[0, 'crack']], to: (t) => ({ hGlow: 1.2, camZ: 9.55 - t * 0.2, flash: 0 }) },
  // 碎開：碎片往鏡頭飛，後面是紫色的門
  shatter: {
    dur: 1.6, next: 'portal', blend: 0,
    cues: [[0, 'shatter'], [0.25, 'ignite']],
    to: (t, L) => ({ night: 1, inkTh: -0.7, stars: 1, paper: 0, glow: 0.8 * E.out(clamp(t / 1.2)), heart: 1, burst: 0, hGlow: 1, ember: 1, emberS: 2.4,
      ring: 1, ignite: E.inOut(clamp((t - 0.15) / 1.3)), rVoid: 1, rScale: lerp(0.86, 1, E.out(clamp(t / 1.4))) * L.wRing, hScale: L.wHeart, hud: 1, hudDraw: 1, txt: 1,
      cards: 1, cIn: 1, cMode: 1, shards: 1, sBurst: 1 - E.out(clamp(t / 1.4)), mist: E.out(clamp(t / 1.5)), spark: 1, bokeh: E.out(clamp(t / 1.5)), streak: 0.45, camZ: lerp(8.6, 10, E.out(clamp(t / 1.5))), flash: Math.max(0, 0.55 - t * 0.9) }),
  },
  portal: {
    dur: 3.2, next: 'welcome', blend: 0.4, cues: [[1.2, 'beat']],
    to: (t, L) => ({ night: 1, inkTh: -0.7, stars: 1, glow: 0.8, heart: 1, burst: 0, hGlow: 1, ember: 1, emberS: 2.4, ring: 1, ignite: 1, rVoid: 1, rScale: L.wRing, hScale: L.wHeart, hud: 1, hudDraw: 1, txt: 1,
      cards: 1, cIn: 1, cMode: 1, shards: lerp(1, 0.55, sstep(0.4, 3.0, t)), sBurst: 0, mist: 1, spark: 1, bokeh: 1, streak: 0.4, camZ: 10 - Math.sin(t * 0.5) * 0.15, flash: 0 }),
  },
  // 歡迎：同一個門，卡片可以點、可以拖著轉
  welcome: {
    blend: 0.9,
    to: (t, L) => ({ night: 1, inkTh: -0.7, stars: 1, glow: 0.7, heart: 1, burst: 0, hGlow: 0.9, ember: 1, emberS: 2.2, ring: 1, ignite: 1, rVoid: 1, rScale: L.wRing, hScale: L.wHeart, hud: 1, hudDraw: 1, txt: 1,
      cards: 1, cIn: 1, cMode: 1, shards: 0.55, sBurst: 0, mist: 1, spark: 1, bokeh: 1, streak: 0.35, camZ: 10, cy: L.welcomeCy, flash: 0 }),
  },
  // 短版：墨裡亮起門、心拼起來、卡片飛進來
  quick: {
    dur: 2.4, next: 'welcome', blend: 0.2,
    cues: [[0.05, 'beat'], [0.3, 'ignite'], [1.1, 'cards']],
    to: (t, L) => ({ night: 1, inkTh: -0.7, stars: lerp(0.3, 1, E.out(clamp(t / 1.5))), glow: 0.7 * E.out(clamp(t / 1.6)), heart: sstep(0.1, 0.6, t), burst: 1 - E.out(clamp((t - 0.1) / 1.3)), spread: 1.4, hGlow: 0.9,
      ember: 1, emberS: lerp(1, 2.2, E.out(clamp(t / 1.4))), ring: 1, ignite: E.inOut(clamp((t - 0.2) / 1.2)), rVoid: E.out(clamp(t / 1.2)), rScale: lerp(0.8, 1, E.out(clamp(t / 1.6))) * L.wRing, hScale: L.wHeart, hud: 1, hudDraw: E.out(clamp((t - 0.2) / 1.6)), txt: sstep(0.6, 1.6, t),
      cards: 1, cIn: E.out(clamp((t - 0.8) / 1.4)), cMode: 1, shards: 0.55, sBurst: 0, mist: E.out(clamp((t - 0.3) / 1.6)), spark: 1, bokeh: E.out(clamp(t / 1.8)), streak: 0.4, camZ: lerp(10.8, 10, E.out(clamp(t / 2.2))), cy: lerp(0, L.welcomeCy, sstep(1.2, 2.4, t)) }),
  },
  // 減少動態效果：直接淡進門的畫面
  calm: {
    dur: 1.1, next: 'welcome', blend: 1.0,
    to: (t, L) => ({ night: 1, inkTh: -0.7, stars: 1, glow: 0.7, heart: 1, burst: 0, hGlow: 0.9, ember: 1, emberS: 2.2, ring: 1, ignite: 1, rVoid: 1, rScale: L.wRing, hScale: L.wHeart, hud: 1, hudDraw: 1, txt: 1, cards: 1, cIn: 1, cMode: 1, shards: 0.55, mist: 1, spark: 1, bokeh: 1, streak: 0.35, camZ: 10, cy: L.welcomeCy }),
  },
  // 穿越：卡片往外飛、門撐大、鏡頭穿進心裡、一片光
  passage: {
    dur: 2.1, next: 'desktop', blend: 0.15,
    cues: [[0, 'passage'], [1.35, 'arrive']],
    to: (t, L) => {
      const k = E.in(clamp(t / 1.5));
      return { night: 1, inkTh: -0.7, stars: 1, glow: 0.8 + k, heart: 1, burst: sstep(0.9, 1.5, t), spread: 2, fly: 1, hGlow: 1.3, ember: 1, emberS: 2.4 + k * 5, ring: 1, ignite: 1, rVoid: 1, rScale: L.wRing * (1 + k * 2.6), hScale: L.wHeart,
        hud: 1 - k, hudDraw: 1, txt: 1 - k, cards: 1, cIn: 1, cMode: 1, cOut: E.in(clamp(t / 1.2)), shards: 1, sBurst: k * 0.8, mist: 1, spark: 1, bokeh: 1, streak: 0.4 + k, camZ: lerp(10, 4.6, k), cy: lerp(L.welcomeCy, 0, E.inOut(clamp(t / 1.1))),
        flash: sstep(1.05, 1.4, t) * (1 - sstep(1.5, 2.1, t)) };
    },
  },
  // 桌面（平板的背景、手機的動態桌布）：安靜的墨夜、心、淡淡的光環與霧，沒有卡片（霧和碎片放淡：上面要放 App 圖示與文字）
  desktop: {
    blend: 0.9,
    to: (t, L) => ({ night: 1, inkTh: -0.7, stars: 1, glow: 0.55, heart: 1, burst: 0, fly: 0, spread: 1, hGlow: 0.85, ember: 0.9, emberS: 2.0, ring: 1, ignite: 1, rVoid: 0.85, rScale: L.deskRing,
      hud: 0.75, hudDraw: 1, txt: 0.8, cards: 0, cIn: 1, cOut: 0, shards: 0.4, sBurst: 0, mist: 0.45, spark: 1, bokeh: 0.75, streak: 0.3, camZ: 10, cy: L.deskCy, flash: 0, hScale: L.deskHeart }),
  },
};

// ======================================================================================
// 場景
// ======================================================================================
export async function createScene(cv, opts = {}) {
  const Q = opts.quality === 'low' ? 'low' : 'high';
  const reduce = !!opts.reduce;
  const ev = {};
  const emit = (k, d) => (ev[k] || []).forEach((f) => { try { f(d); } catch (e) { console.warn('[amethyst]', e); } });

  const renderer = new T.WebGLRenderer({ canvas: cv, antialias: Q === 'high', alpha: false, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: !!opts.preserve });
  renderer.setClearColor(0x07050d, 1);
  renderer.autoClear = true;
  let dprMax = Math.min(window.devicePixelRatio || 1, Q === 'high' ? 2 : 1.5), dpr = dprMax;
  renderer.setPixelRatio(dpr);

  const scene = new T.Scene();
  const cam = new T.PerspectiveCamera(32, 1, 0.1, 80);
  cam.position.set(0, 0, 10);

  const noise = noiseTexture(256), glowT = glowTexture(), mistT = mistTexture(), shadowT = shadowTexture();
  [glowT, mistT, shadowT].forEach((t) => { t.colorSpace = T.SRGBColorSpace; });
  try { await Promise.race([Promise.all([document.fonts.load(`400 30px ${FONT_LATIN}`), document.fonts.load(`600 40px ${FONT_SERIF}`, '聊天信箱')]), new Promise((r) => setTimeout(r, 1500))]); } catch (e) { /* 字型沒載到：用後備字型 */ }
  const ringTxtT = ringTextTexture(); ringTxtT.colorSpace = T.SRGBColorSpace;

  // ---------- 背景 ----------
  const fieldRT = new T.WebGLRenderTarget(16, 16, { depthBuffer: false, stencilBuffer: false });
  fieldRT.texture.colorSpace = T.NoColorSpace;
  fieldRT.texture.minFilter = T.LinearFilter; fieldRT.texture.magFilter = T.LinearFilter; fieldRT.texture.generateMipmaps = false;
  const bakeMat = new T.ShaderMaterial({ vertexShader: QUAD_VS, fragmentShader: BAKE_FS, uniforms: { uNoise: { value: noise }, uAspect: { value: 1 }, uPortrait: { value: 0 }, uM: { value: 1.3 } }, depthTest: false, depthWrite: false });
  const bakeScene = new T.Scene(), bakeCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const bakeQuad = new T.Mesh(new T.PlaneGeometry(2, 2), bakeMat); bakeQuad.frustumCulled = false; bakeScene.add(bakeQuad);

  const bgMat = new T.ShaderMaterial({
    vertexShader: BG_VS, fragmentShader: BG_FS, depthWrite: false, depthTest: false,
    uniforms: { uField: { value: fieldRT.texture }, uNoise: { value: noise }, uSize: { value: new T.Vector2(1, 1) }, uTime: { value: 0 }, uTh: { value: -0.7 }, uSoft: { value: 0.05 }, uSpat: { value: 0 }, uStars: { value: 0 }, uNight: { value: 1 }, uAspect: { value: 1 }, uGlow: { value: 0 }, uCenter: { value: new T.Vector2() },
      uRip: { value: [new T.Vector4(0, 0, -1, 1), new T.Vector4(0, 0, -1, 1), new T.Vector4(0, 0, -1, 1), new T.Vector4(0, 0, -1, 1)] } },
  });
  const bg = new T.Mesh(new T.PlaneGeometry(1, 1), bgMat);
  bg.renderOrder = -100; bg.frustumCulled = false; bg.position.z = -8;
  scene.add(bg);

  // ---------- 構圖中心（心、光環、HUD、卡片都繞著它） ----------
  const center = new T.Group(); scene.add(center);

  // HUD：細圓、刻度、文字環、卡片軌道
  const hud = new T.Group(); center.add(hud);
  const HC = 0xA898D8;
  const hudLines = [];
  const mkHud = () => {
    hudLines.forEach((l) => { hud.remove(l); l.geometry.dispose(); l.material.dispose(); });
    hudLines.length = 0;
    const add = (o, base) => { o.userData.base = base; o.renderOrder = -50; hud.add(o); hudLines.push(o); };
    add(lineObj(circlePts(L.hr * 1.32), HC, 0.55), 0.55);
    add(lineObj(circlePts(L.hr * 1.46, 220), HC, 0.25), 0.25);
    add(lineObj(circlePts(L.big, 260), HC, 0.3), 0.3);
    add(lineObj(circlePts(L.big * 1.18, 260), HC, 0.16), 0.16);
    const tk = [];
    for (let i = 0; i < 120; i++) { const a = (i / 120) * TAU, l = i % 10 === 0 ? 0.09 : 0.035, r = L.rr * 1.1; tk.push(Math.cos(a) * r, Math.sin(a) * r, 0, Math.cos(a) * (r + l), Math.sin(a) * (r + l), 0); }
    add(segObj(tk, HC, 0.5), 0.5);
    const cross = [-L.big * 1.25, 0, 0, -L.hr * 1.6, 0, 0, L.hr * 1.6, 0, 0, L.big * 1.25, 0, 0, 0, L.big * 0.9, 0, 0, L.hr * 1.6, 0, 0, -L.hr * 1.6, 0, 0, -L.big * 0.9, 0];
    add(segObj(cross, HC, 0.22), 0.22);
    // 卡片軌道（傾斜的橢圓，跟卡片在桌面鏡頭的軌道一樣）
    const orb = [];
    for (let i = 0; i <= 200; i++) { const a = (i / 200) * TAU, p = orbitPos(a, 0); orb.push(p.x, p.y, p.z); }
    add(lineObj(orb, HC, 0.32), 0.32);
  };
  const txtMat = new T.MeshBasicMaterial({ map: ringTxtT, color: 0xB6A6E6, transparent: true, opacity: 0, depthWrite: false, depthTest: false });
  const txtRing = new T.Mesh(new T.PlaneGeometry(1, 1), txtMat); txtRing.renderOrder = -49; center.add(txtRing);

  // 光環與門裡的暗
  const voidMat = new T.ShaderMaterial({ vertexShader: PLANE_VS, fragmentShader: VOID_FS, transparent: true, depthWrite: false, depthTest: false, uniforms: { uVoid: { value: 0 }, uR: { value: 0.8 }, uTime: { value: 0 } } });
  const voidM = new T.Mesh(new T.PlaneGeometry(1, 1), voidMat); voidM.renderOrder = -60; center.add(voidM);
  const ringMat = new T.ShaderMaterial({ vertexShader: PLANE_VS, fragmentShader: RING_FS, transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, uniforms: { uTime: { value: 0 }, uIgnite: { value: 0 }, uGlow: { value: 0 }, uVoid: { value: 0 }, uR: { value: 0.8 } } });
  const ring = new T.Mesh(new T.PlaneGeometry(1, 1), ringMat); ring.renderOrder = -40; center.add(ring);

  // 心後面的光（餘溫）＋一道橫向的光
  const emberMat = new T.SpriteMaterial({ map: glowT, color: 0xC89BFF, transparent: true, blending: T.AdditiveBlending, depthWrite: false, depthTest: false });
  const ember = new T.Sprite(emberMat); ember.renderOrder = -30; center.add(ember);
  const streakMat = new T.SpriteMaterial({ map: glowT, color: 0xE6CCFF, transparent: true, blending: T.AdditiveBlending, depthWrite: false, depthTest: false });
  const streak = new T.Sprite(streakMat); streak.renderOrder = -29; center.add(streak);

  // 心
  const hGeo = heartGeometry(Q === 'low' ? 12 : 16);
  const hUni = { uCam: { value: cam.position }, uTime: { value: 0 }, uGlow: { value: 0 }, uOpacity: { value: 0 }, uBeat: { value: 0 }, uBack: { value: 1 }, uPaper: { value: 0 }, uBurst: { value: 1 }, uSpread: { value: 1 }, uFly: { value: 0 } };
  const heartBackMat = new T.ShaderMaterial({ vertexShader: HEART_VS, fragmentShader: HEART_FS, uniforms: hUni, transparent: true, side: T.BackSide, depthWrite: false });
  const hUniF = Object.assign({}, hUni, { uBack: { value: 0 } });
  const heartFrontMat = new T.ShaderMaterial({ vertexShader: HEART_VS, fragmentShader: HEART_FS, uniforms: hUniF, transparent: true, side: T.FrontSide, depthWrite: false });
  const heart = new T.Group(); center.add(heart);
  const hBack = new T.Mesh(hGeo, heartBackMat); hBack.renderOrder = 10; hBack.frustumCulled = false;
  const hFront = new T.Mesh(hGeo, heartFrontMat); hFront.renderOrder = 11; hFront.frustumCulled = false;
  heart.add(hBack, hFront);
  // 星芒：掛在心上（跟著心轉），從刻面交界的頂點裡挑幾個，各自隔一陣子亮一下
  const crown = hGeo.userData.crown.slice(), NGL = Q === 'low' ? 14 : 20, rg = rng(77);
  const glP = new Float32Array(NGL * 3), glA = new Float32Array(NGL * 4);
  for (let i = 0; i < NGL && crown.length; i++) {
    const c = crown.splice(Math.floor(rg() * crown.length), 1)[0];
    glP.set([c[0], c[1], c[2] + 0.02], i * 3);
    glA.set([8 + rg() * 6, rg(), 0.7 + rg() * 0.5, (rg() - 0.5) * 0.5], i * 4);
  }
  const glG = new T.BufferGeometry();
  glG.setAttribute('position', new T.BufferAttribute(glP, 3));
  glG.setAttribute('aG', new T.BufferAttribute(glA, 4));
  const glMat = new T.ShaderMaterial({ vertexShader: GLINT_VS, fragmentShader: GLINT_FS, transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uPx: { value: dpr }, uVis: { value: 0 }, uSize: { value: 30 } } });
  const glints = new T.Points(glG, glMat); glints.frustumCulled = false; glints.renderOrder = 12;
  heart.add(glints);

  // 卡片
  const CW = Q === 'low' ? 300 : 340, CH = Math.round(CW * 1.6), cols = 5, rows = 2;
  const atlas = canvas(CW * cols, CH * rows), ag = atlas.getContext('2d');
  APPS.forEach((a, i) => drawCardFace(ag, (i % cols) * CW, Math.floor(i / cols) * CH, CW, CH, a, 40 + i));
  const atlasT = canvasTex(atlas);
  const backC = canvas(CW, CH); drawCardBack(backC.getContext('2d'), CW, CH);
  const backT = canvasTex(backC);
  const cardGeo = cardGeometry();
  const cards = APPS.map((app, i) => {
    const mat = new T.ShaderMaterial({
      vertexShader: CARD_VS, fragmentShader: CARD_FS, transparent: true, side: T.FrontSide, depthWrite: false,
      uniforms: { uFront: { value: atlasT }, uBack: { value: backT }, uRect: { value: new T.Vector4((i % cols) / cols, 1 - (Math.floor(i / cols) + 1) / rows, 1 / cols, 1 / rows) }, uOpacity: { value: 0 }, uGlow: { value: 0 }, uHover: { value: 0 }, uTime: { value: 0 }, uSeed: { value: i * 0.13 }, uDark: { value: 0 } },
    });
    const m = new T.Mesh(cardGeo, mat); m.renderOrder = 20; m.userData.i = i; m.frustumCulled = false;
    const sh = new T.Mesh(new T.PlaneGeometry(0.625 * 1.25, 1.18), new T.MeshBasicMaterial({ map: shadowT, transparent: true, opacity: 0, depthWrite: false }));
    sh.renderOrder = 5; sh.frustumCulled = false;
    center.add(sh, m);
    return { app, m, mat, sh, hover: 0, tilt: (rng(i + 3)() - 0.5) * 0.22 };
  });

  // 碎片
  const NS = Q === 'low' ? 70 : 150;
  const shGeo = shardGeometry();
  const seeds = new Float32Array(NS * 4), spins = new Float32Array(NS * 4), r0 = rng(17);
  for (let i = 0; i < NS; i++) {
    let x = r0() * 2 - 1, y = r0() * 2 - 1;
    if (Math.hypot(x, y) < 0.3) { x *= 2.6; y *= 2.6; }
    seeds.set([x, y, r0() * 2 - 1, r0()], i * 4);
    spins.set([r0() * 2 - 1, r0() * 2 - 1, r0() * 2 - 1, 0.1 + r0() * 0.5], i * 4);
  }
  shGeo.setAttribute('aSeed', new T.InstancedBufferAttribute(seeds, 4));
  shGeo.setAttribute('aSpin', new T.InstancedBufferAttribute(spins, 4));
  const shMat = new T.ShaderMaterial({ vertexShader: SHARD_VS, fragmentShader: SHARD_FS, transparent: true, depthWrite: false, side: T.DoubleSide,
    uniforms: { uTime: { value: 0 }, uBurst: { value: 0 }, uVis: { value: 0 }, uScale: { value: 0.12 }, uBox: { value: new T.Vector3(3, 2, 2.5) }, uC: { value: new T.Vector3() }, uCam: { value: cam.position }, uPoke: { value: new T.Vector4(0, 0, -1, 0) } } });
  const shards = new T.InstancedMesh(shGeo, shMat, NS); shards.frustumCulled = false; shards.renderOrder = 15;
  scene.add(shards);

  // 星點
  const NP = Q === 'low' ? 110 : 260;
  const spG = new T.BufferGeometry(), spA = new Float32Array(NP * 4), spP = new Float32Array(NP * 3), r1 = rng(23);
  for (let i = 0; i < NP; i++) spA.set([r1() * 2 - 1, r1() * 2 - 1, r1() * 2 - 1, r1()], i * 4);
  spG.setAttribute('position', new T.BufferAttribute(spP, 3));
  spG.setAttribute('aSeed', new T.BufferAttribute(spA, 4));
  const spMat = new T.ShaderMaterial({ vertexShader: SPARK_VS, fragmentShader: SPARK_FS, transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uPx: { value: dpr }, uVis: { value: 0 }, uBox: { value: 3 }, uC: { value: new T.Vector3() } } });
  const sparks = new T.Points(spG, spMat); sparks.frustumCulled = false; sparks.renderOrder = 30;
  scene.add(sparks);

  // 景深的光斑
  const NB = Q === 'low' ? 14 : 26;
  const bkG = new T.BufferGeometry(), bkA = new Float32Array(NB * 4), r2 = rng(61);
  for (let i = 0; i < NB; i++) { let x = r2() * 2 - 1, y = r2() * 2 - 1; if (Math.hypot(x, y) < 0.35) { x *= 2.2; y *= 2.2; } bkA.set([x, y, r2(), r2()], i * 4); }
  bkG.setAttribute('position', new T.BufferAttribute(new Float32Array(NB * 3), 3));
  bkG.setAttribute('aSeed', new T.BufferAttribute(bkA, 4));
  const bkMat = new T.ShaderMaterial({ vertexShader: BOKEH_VS, fragmentShader: BOKEH_FS, transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uPx: { value: dpr }, uVis: { value: 0 }, uBox: { value: 3 }, uC: { value: new T.Vector3() } } });
  const bokeh = new T.Points(bkG, bkMat); bokeh.frustumCulled = false; bokeh.renderOrder = -25;
  scene.add(bokeh);

  // 霧
  const mists = [];
  for (let i = 0; i < 4; i++) {
    const mt = mistT.clone(); mt.needsUpdate = true;
    const mm = new T.MeshBasicMaterial({ map: mt, color: i % 2 ? 0xB9A0F2 : 0xD8C8FB, transparent: true, opacity: 0, depthWrite: false, depthTest: false });   // 薰衣草色的霧（不要灰）
    const m = new T.Mesh(new T.PlaneGeometry(1, 1), mm); m.renderOrder = i < 2 ? -20 : 40; m.frustumCulled = false;
    m.userData = { z: [-3, -1, 1.5, 3.2][i], sp: [0.006, -0.009, 0.012, -0.015][i], off: i * 0.27 };
    scene.add(m); mists.push(m);
  }

  // 閃光（整個畫面）
  const flashMat = new T.ShaderMaterial({ vertexShader: QUAD_VS, fragmentShader: FLASH_FS, transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, uniforms: { uA: { value: 0 }, uC: { value: new T.Color(0.85, 0.72, 1.0) } } });
  const flash = new T.Mesh(new T.PlaneGeometry(2, 2), flashMat); flash.frustumCulled = false; flash.renderOrder = 200; flash.visible = false;
  scene.add(flash);

  // 碎裂面（需要時才建；shader 先編好，碎開那一刻不會頓）
  let pane = null, paneRT = null;
  const paneScene = new T.Scene();
  const paneMat = new T.ShaderMaterial({ vertexShader: PANE_VS, fragmentShader: PANE_FS, transparent: true, depthWrite: false, depthTest: false, side: T.DoubleSide,
    uniforms: { uImg: { value: null }, uFly: { value: 0 }, uCrack: { value: 0 }, uAspect: { value: 1 }, uMaxR: { value: 1 }, uHit: { value: new T.Vector2() } } });
  { const d = new T.Mesh(paneGeometry([0, 0], 1, 'low').g, paneMat); d.frustumCulled = false; paneScene.add(d); try { renderer.compile(paneScene, cam); } catch (e) { /* 略過 */ } paneScene.remove(d); d.geometry.dispose(); }

  // ---------- 版面（依螢幕比例） ----------
  const L = {};
  function orbitPos(a, cy, out) {   // 紙的鏡頭的卡片軌道：傾斜的橢圓，上面在後、下面在前
    return (out || new T.Vector3()).set(L.ox * Math.cos(a), L.oy * Math.sin(a) + (cy || 0), L.oz * Math.sin(a));
  }
  function layout() {
    const w = cv.clientWidth || innerWidth, h = cv.clientHeight || innerHeight;
    const asp = w / Math.max(1, h), portrait = asp < 0.9;
    const halfH = Math.tan((cam.fov / 2) * Math.PI / 180) * 10, halfW = halfH * asp;
    Object.assign(L, { w, h, asp, portrait, halfH, halfW });
    L.hr = portrait ? Math.min(halfW * 0.34, 0.7) : Math.min(halfH * 0.3, halfW * 0.2, 0.95);   // 心的半高
    L.cardH = portrait ? Math.min(halfW * 0.6, halfH * 0.3) : Math.min(halfH * 0.38, halfW * 0.24);
    L.ox = portrait ? halfW * 0.7 : Math.min(halfW * 0.64, halfH * 1.25);
    L.oy = portrait ? halfH * 0.44 : halfH * 0.36;
    L.oz = portrait ? -1.0 : -1.6;
    L.rr = portrait ? halfW * 0.62 : halfH * 0.62;   // 光環半徑
    L.cx = portrait ? halfW * 0.68 : Math.min(halfW * 0.66, halfH * 1.18);   // 鐘面（門）鏡頭的卡片橢圓
    L.cyR = portrait ? halfH * 0.46 : halfH * 0.68;
    L.big = Math.max(halfW, halfH) * 0.98;
    L.welcomeCy = 0;   // fitClock() 依介面留白算
    L.deskCy = portrait ? halfH * 0.08 : 0;
    L.deskRing = portrait ? 1.0 : 0.92;
    L.deskHeart = 1.0;
    // 背景平面：蓋住預設鏡頭看到的範圍再多 30%
    const zb = 8, dist = 10 + zb, M = 1.3;
    const bh = Math.tan((cam.fov / 2) * Math.PI / 180) * dist * 2 * M, bw = bh * asp;
    bg.scale.set(bw, bh, 1);
    bgMat.uniforms.uSize.value.set(bw, bh);
    bgMat.uniforms.uAspect.value = asp;
    L.bw = bw; L.bh = bh; L.zb = zb;
    const fw = Math.round(clamp(w * Math.min(dpr, 1.5) * 0.7, 480, 1280)), fh = Math.round(fw / asp);
    fieldRT.setSize(fw, Math.min(2048, fh));
    bakeMat.uniforms.uAspect.value = asp; bakeMat.uniforms.uPortrait.value = portrait ? 1 : 0; bakeMat.uniforms.uM.value = M;
    renderer.setRenderTarget(fieldRT); renderer.render(bakeScene, bakeCam); renderer.setRenderTarget(null);
    // 大小
    heart.scale.setScalar(L.hr);
    const rs = L.rr * 2.9; ring.scale.set(rs, rs, 1); voidM.scale.set(rs, rs, 1);
    ringMat.uniforms.uR.value = (L.rr * 2) / rs; voidMat.uniforms.uR.value = (L.rr * 2) / rs;
    const ts = L.hr * 3.3; txtRing.scale.set(ts, ts, 1);
    cards.forEach((c) => { c.m.scale.setScalar(L.cardH); c.sh.scale.setScalar(L.cardH); });
    fitClock();
    shMat.uniforms.uBox.value.set(halfW * 1.25, halfH * 1.15, 2.6);
    shMat.uniforms.uScale.value = Math.min(halfW, halfH) * 0.048;
    spMat.uniforms.uBox.value = Math.max(halfW, halfH) * 1.1;
    bkMat.uniforms.uBox.value = Math.max(halfW, halfH);
    mists.forEach((m, i) => { const d = 10 - m.userData.z, hh = Math.tan((cam.fov / 2) * Math.PI / 180) * d; m.scale.set(hh * asp * 2.6, hh * 0.9, 1); m.position.set(0, -hh * 0.72 + i * 0.05, m.userData.z); });
    mkHud();
  }

  // 鐘面（門）鏡頭的構圖：卡片橢圓、光環、心都放進介面留下來的那塊（上面是時鐘與天數、下面是歡迎卡）
  function fitClock() {
    const { w, h, halfH, portrait } = L, u = (2 * halfH) / h;   // z＝0 平面上每 px 的長度
    const top = L.box ? L.box.t : h * (portrait ? 0.13 : 0.07);
    const bot = L.box ? L.box.b : h * (portrait ? 0.3 : 0.22);
    const avail = Math.max(h * 0.4, h - top - bot);
    // 鏡頭看向 cy×0.35：要讓構圖中心落在留白的中間，cy 要放大回去
    L.welcomeCy = ((h / 2 - (top + avail / 2)) * u) / 0.65;
    let card = clamp(avail * 0.25, 78, 150);
    card = Math.min(card, (w * (portrait ? 0.19 : 0.12)) / 0.625);
    const vR = Math.max(avail / 2 - card * 0.56, card * 0.95);
    const hR = portrait ? Math.min(w / 2 - card * 0.3125 - 12, Math.max(vR * 0.9, w * 0.3)) : Math.min(vR * 1.6, w / 2 - card * 0.3125 - 28);
    L.cx = hR * u; L.cyR = vR * u; L.cardHC = card * u;
    const ringPx = portrait ? Math.min(hR - card * 0.22, vR - card * 0.35) : vR * 0.8;
    L.wRing = clamp((ringPx * u) / L.rr, 0.45, 1.3);
    L.wHeart = clamp((ringPx * 0.6 * u) / L.hr, 0.45, 1.3);
  }

  function resize() {
    const w = cv.clientWidth || innerWidth, h = cv.clientHeight || innerHeight;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    cam.aspect = w / Math.max(1, h); cam.updateProjectionMatrix();
    spMat.uniforms.uPx.value = dpr; bkMat.uniforms.uPx.value = dpr; glMat.uniforms.uPx.value = dpr;
    layout();
  }
  resize();

  // ---------- 導演 ----------
  const P = Object.assign({}, BASE);
  let shot = null, shotName = '', st = 0, snap = null, firedCues = new Set(), time = 0;
  let spin = 0, spinVel = 0, drag = null;
  function go(name, instant) {
    const s = SHOTS[name];
    if (!s) return;
    shot = s; shotName = name; st = 0; snap = Object.assign({}, P); firedCues = new Set();
    if (instant) { Object.assign(P, s.to(0, L)); snap = Object.assign({}, P); }   // 直接就位，不從上一個鏡頭（或全黑）慢慢過來
    if (name === 'crack') capturePane();
    if (name === 'shatter' && !pane) capturePane();
    if (name !== 'crack' && name !== 'shatter') dropPane();
    emit('shot', name);
  }
  function direct(dt) {
    if (!shot) return;
    st += dt;
    if (shot.cues) shot.cues.forEach(([t, k], i) => { if (st >= t && !firedCues.has(i)) { firedCues.add(i); emit('cue', k); } });
    const tgt = shot.to(st, L);
    const k = shot.blend > 0 ? E.sine(clamp(st / shot.blend)) : 1;
    for (const key in tgt) P[key] = lerp(snap[key] !== undefined ? snap[key] : BASE[key], tgt[key], k);
    if (shot.dur !== undefined && st >= shot.dur && shot.next) go(shot.next);
  }

  // ---------- 碎裂 ----------
  function capturePane() {
    dropPane();
    const w = renderer.domElement.width, h = renderer.domElement.height;
    paneRT = new T.WebGLRenderTarget(w, h, { depthBuffer: true, stencilBuffer: false });
    paneRT.texture.colorSpace = T.NoColorSpace;
    renderer.setRenderTarget(paneRT); renderer.render(scene, cam); renderer.setRenderTarget(null);
    const v = new T.Vector3(0, P.cy, 0).project(cam);
    const { g, maxR } = paneGeometry([v.x, v.y], L.asp, Q);
    const u = paneMat.uniforms;
    u.uImg.value = paneRT.texture; u.uFly.value = 0; u.uCrack.value = 0; u.uAspect.value = L.asp; u.uMaxR.value = maxR; u.uHit.value.set(v.x, v.y);
    pane = new T.Mesh(g, paneMat); pane.frustumCulled = false;
    paneScene.add(pane);
  }
  function dropPane() {
    if (!pane) return;
    paneScene.remove(pane); pane.geometry.dispose(); pane = null;
    if (paneRT) { paneRT.dispose(); paneRT = null; }
    paneMat.uniforms.uImg.value = null;
  }

  // ---------- 漣漪與觸碰 ----------
  const rips = bgMat.uniforms.uRip.value;
  let ripI = 0, pokeT = -1;
  const ray = new T.Raycaster(), ndc = new T.Vector2();
  function toNdc(x, y) { ndc.set((x / L.w) * 2 - 1, -(y / L.h) * 2 + 1); return ndc; }
  function ripple(x, y, strong = 1) {
    toNdc(x, y);
    ray.setFromCamera(ndc, cam);
    const t = (bg.position.z - ray.ray.origin.z) / ray.ray.direction.z, p = ray.ray.origin.clone().addScaledVector(ray.ray.direction, t);
    const u = p.x / L.bw + 0.5, v = p.y / L.bh + 0.5;
    rips[ripI].set(u, v, 0, strong); ripI = (ripI + 1) % 4;
    const t2 = (0 - ray.ray.origin.z) / ray.ray.direction.z, p2 = ray.ray.origin.clone().addScaledVector(ray.ray.direction, t2);
    shMat.uniforms.uPoke.value.set(p2.x, p2.y, 0, strong); pokeT = 0;
    const hc = new T.Vector3(0, P.cy, 0);
    if (p2.distanceTo(hc) < L.hr * 1.3 * P.hScale) { kick = 1; emit('heart'); }
  }
  let kick = 0;
  function pick(x, y) {
    if (P.cards < 0.5 || P.cOut > 0.05) return -1;
    toNdc(x, y); ray.setFromCamera(ndc, cam);
    const hit = ray.intersectObjects(cards.map((c) => c.m), false)[0];
    return hit ? hit.object.userData.i : -1;
  }
  function hover(i) { cards.forEach((c, j) => { c.hoverT = j === i ? 1 : 0; }); }
  function dragStart(x) { drag = { x, s: spin, t: performance.now(), v: 0, lx: x }; spinVel = 0; }
  function dragMove(x) {
    if (!drag) return;
    const now = performance.now(), dx = x - drag.lx;
    drag.v = (dx / Math.max(1, now - drag.t)) * 16; drag.t = now; drag.lx = x;
    spin = drag.s + ((x - drag.x) / L.w) * 2.4;
  }
  function dragEnd() { if (!drag) return; spinVel = (drag.v / L.w) * 2.4 * 60; drag = null; }

  // ---------- 每一格 ----------
  const tmpE = new T.Euler(), tmpA = new T.Vector3(), tmpB = new T.Vector3();
  let frames = 0, slowT = 0, fpsT = 0, fpsN = 0;
  function update(dt) {
    time += dt;
    direct(dt);
    const t = time;
    const beat = heartbeat(t) * P.beat + kick * 0.8;
    kick = Math.max(0, kick - dt * 2.2);
    // 鏡頭
    cam.position.set(P.camX + Math.sin(t * 0.13) * 0.06, P.camY + Math.cos(t * 0.11) * 0.05, P.camZ);
    cam.lookAt(P.camX * 0.6, P.cy * 0.35, 0);
    cam.rotation.z += P.roll;
    // 背景
    const bu = bgMat.uniforms;
    bu.uTime.value = t; bu.uTh.value = P.inkTh; bu.uSoft.value = P.inkSoft; bu.uSpat.value = P.spat; bu.uStars.value = P.stars; bu.uNight.value = P.night; bu.uGlow.value = P.glow * (0.85 + 0.15 * beat);
    bu.uCenter.value.set(0, P.cy * (10 + L.zb) / 10);
    rips.forEach((r) => { if (r.z >= 0) r.z += dt; });
    // 構圖中心
    center.position.y = P.cy;
    // 心
    heart.visible = P.heart > 0.002;
    heart.rotation.y = Math.sin(t * 0.33) * 0.62 + Math.sin(t * 0.17 + 1.3) * 0.2;   // 左右擺，永遠看得出是心
    heart.rotation.x = Math.sin(t * 0.17) * 0.08;
    heart.rotation.z = Math.sin(t * 0.23) * 0.05;
    heart.position.y = Math.sin(t * 0.6) * L.hr * 0.03;
    heart.scale.setScalar(L.hr * P.hScale);
    hUni.uTime.value = t; hUni.uGlow.value = P.hGlow; hUni.uOpacity.value = P.heart; hUni.uBeat.value = beat; hUni.uPaper.value = P.paper;
    hUni.uBurst.value = P.burst; hUni.uSpread.value = P.spread; hUni.uFly.value = P.fly;
    glMat.uniforms.uTime.value = t;
    glMat.uniforms.uVis.value = P.heart * (1 - sstep(0, 0.12, P.burst)) * (1 - P.paper * 0.5);
    glMat.uniforms.uSize.value = (0.8 * L.hr * P.hScale / L.halfH) * (L.h / 2);   // 星芒（含光芒）大約是心半高的八成
    glints.visible = glMat.uniforms.uVis.value > 0.003;
    // 餘溫的光
    const es = L.hr * 2.6 * P.emberS * (1 + beat * 0.08);
    ember.scale.set(es, es, 1); emberMat.opacity = Math.min(1, P.ember * (0.55 + 0.25 * beat)); ember.visible = emberMat.opacity > 0.003;
    streak.scale.set(es * 2.8, es * 0.07, 1); streakMat.opacity = P.ember * 0.5 * P.streak * (1 - P.paper * 0.7); streak.visible = streakMat.opacity > 0.003;
    // 光環
    ringMat.uniforms.uTime.value = t; ringMat.uniforms.uIgnite.value = P.ignite; ringMat.uniforms.uGlow.value = P.ring * (0.85 + 0.15 * beat);
    voidMat.uniforms.uVoid.value = P.rVoid * P.ring; voidMat.uniforms.uTime.value = t;
    const rsc = L.rr * 2.9 * P.rScale; ring.scale.set(rsc, rsc, 1); voidM.scale.set(rsc, rsc, 1);
    ring.visible = P.ring > 0.003; voidM.visible = ring.visible && P.rVoid > 0.003;
    // HUD
    hud.visible = P.hud > 0.003;
    hudLines.forEach((l, i) => {
      l.material.opacity = l.userData.base * P.hud * (P.paper > 0.5 ? 1.25 : 1);
      const n = l.userData.n, dk = clamp(P.hudDraw * 1.25 - i * 0.04);
      l.geometry.setDrawRange(0, Math.max(0, Math.floor(n * dk)));
      if (i === 6) l.visible = P.cMode < 0.5 && P.cards > 0.01;   // 軌道只在紙的鏡頭
    });
    hud.rotation.z = t * 0.004;
    hud.scale.setScalar(P.hScale);
    txtRing.scale.setScalar(L.hr * 3.3 * P.hScale);
    txtRing.rotation.z = -t * 0.035; txtMat.opacity = P.txt * 0.75; txtRing.visible = txtMat.opacity > 0.003;
    txtMat.color.setHex(P.paper > 0.5 ? 0x7A68B0 : 0xB6A6E6);
    hudLines.forEach((l) => l.material.color.setHex(P.paper > 0.5 ? 0x8A7AC0 : HC));
    // 卡片
    if (!drag) { spinVel *= Math.pow(0.05, dt); spin += spinVel * dt; }
    spin += P.cSpin * dt * (P.cMode > 0.5 ? 1 : 1.4);
    const N = cards.length;
    cards.forEach((c, i) => {
      const order = (i * 7) % N, inK = E.out(clamp(P.cIn * 1.9 - order * 0.09)), flip = 1 - E.out(clamp(P.cIn * 1.9 - order * 0.09 - 0.05));
      const a = spin + (i / N) * TAU + Math.PI / 2;
      // 紙：傾斜的軌道；門：鐘面
      const po = orbitPos(a, 0, tmpA);
      const pc = tmpB.set(L.cx * Math.cos(a), L.cyR * Math.sin(a), -0.3 + 0.35 * Math.sin(a));
      const m = E.inOut(clamp(P.cMode));
      const p = po.lerp(pc, m);
      // 進場：從遠處飛進來
      p.z -= (1 - inK) * 6; p.y += (1 - inK) * 0.6;
      // 穿越：往外、往鏡頭飛
      const o = P.cOut;
      p.x *= 1 + o * 1.8; p.y *= 1 + o * 1.5; p.z += o * 7.5;
      p.y += Math.sin(t * 0.8 + i * 1.7) * 0.012 * m * (1 - o);   // 門的鏡頭：每張卡輕輕浮著（不同步）
      c.hover += ((c.hoverT || 0) - c.hover) * Math.min(1, dt * 10);
      p.z += c.hover * 0.35;
      c.m.position.copy(p);
      const yaw = -Math.cos(a) * lerp(0.38, 0.5, m) + flip * Math.PI * (1 - (order % 2) * 2) * 0.999;
      const roll = lerp(c.tilt + Math.sin(a * 2) * 0.08, 0, m) + o * (order % 2 ? 0.5 : -0.5);
      tmpE.set(lerp(-0.12, 0, m) + Math.sin(t * 0.5 + i) * 0.03, yaw, roll);
      c.m.quaternion.setFromEuler(tmpE);
      c.m.scale.setScalar(lerp(L.cardH, L.cardHC, m) * (0.55 + 0.45 * inK) * (1 + c.hover * 0.08));
      const vis = P.cards * inK * (1 - clamp((o - 0.55) / 0.45));
      c.mat.uniforms.uOpacity.value = vis; c.mat.uniforms.uTime.value = t; c.mat.uniforms.uHover.value = c.hover;
      c.mat.uniforms.uGlow.value = 1 - P.paper; c.mat.uniforms.uDark.value = P.cDark;
      c.m.visible = vis > 0.003;
      // 影子（只在紙上）
      c.sh.position.set(p.x + 0.06 * L.cardH, p.y - 0.09 * L.cardH, p.z - 0.05);
      c.sh.quaternion.copy(c.m.quaternion);
      c.sh.material.opacity = vis * P.paper * 0.32; c.sh.visible = c.sh.material.opacity > 0.003;
    });
    // 碎片、星點、霧
    shMat.uniforms.uTime.value = t; shMat.uniforms.uBurst.value = P.sBurst; shMat.uniforms.uVis.value = P.shards;
    shMat.uniforms.uC.value.set(0, P.cy, 0);
    const pk = shMat.uniforms.uPoke.value; if (pokeT >= 0) { pokeT += dt; pk.z = pokeT; if (pokeT > 3) { pokeT = -1; pk.z = -1; } }
    shards.visible = P.shards > 0.003;
    spMat.uniforms.uTime.value = t; spMat.uniforms.uVis.value = P.spark; spMat.uniforms.uC.value.set(0, P.cy, 0); sparks.visible = P.spark > 0.003;
    bkMat.uniforms.uTime.value = t; bkMat.uniforms.uVis.value = P.bokeh * (1 - P.paper * 0.8); bkMat.uniforms.uC.value.set(0, P.cy, 0); bokeh.visible = bkMat.uniforms.uVis.value > 0.003;
    mists.forEach((m, i) => { m.material.opacity = P.mist * (i < 2 ? 0.4 : 0.3); m.visible = m.material.opacity > 0.003; m.material.map.offset.x = t * m.userData.sp + m.userData.off; });
    // 閃光
    flashMat.uniforms.uA.value = P.flash; flash.visible = P.flash > 0.003;
    // 碎裂面
    if (pane) {
      const u = pane.material.uniforms;
      if (shotName === 'crack') { u.uCrack.value = E.out(clamp(st / 0.7)); u.uFly.value = 0; }
      else if (shotName === 'shatter') { u.uCrack.value = 1; u.uFly.value = st / 1.25; if (st > 1.3) dropPane(); }
    }
  }
  function render() {
    if (pane && shotName === 'crack') {   // 裂開的時候：整個畫面就是那片玻璃
      renderer.setRenderTarget(paneRT); renderer.render(scene, cam); renderer.setRenderTarget(null);
      renderer.autoClear = true; renderer.render(paneScene, cam);
      return;
    }
    renderer.render(scene, cam);
    if (pane) { renderer.autoClear = false; renderer.render(paneScene, cam); renderer.autoClear = true; }
  }
  function frame(dt) {
    dt = Math.min(0.05, Math.max(0, dt));
    update(dt);
    render();
    frames++;
    // 畫不動就降解析度（每 2 秒看一次）
    fpsT += dt; fpsN++;
    if (fpsT >= 2) {
      const fps = fpsN / fpsT; fpsT = 0; fpsN = 0;
      if (fps < 40 && dpr > 1) { slowT++; if (slowT >= 1) { dpr = Math.max(1, dpr * 0.82); slowT = 0; resize(); } }
      else slowT = 0;
    }
  }
  // 一開始先把所有 shader 編好（不然第一次出現時會頓一下）
  try { renderer.compile(scene, cam); } catch (e) { /* 舊瀏覽器 */ }

  return {
    renderer, cam, P, L, APPS, scene,
    get shot() { return shotName; },
    get time() { return time; },
    seek(v) { time = Math.max(0, +v || 0); },   // 把場景的時鐘撥到某一刻（心轉的角度、光環上的光點都跟著）
    go, frame, resize, ripple, pick, hover, dragStart, dragMove, dragEnd,
    on(k, f) { (ev[k] = ev[k] || []).push(f); },
    cardRect(i) {   // 卡片在畫面上的位置（給外殼的打開動畫）
      const c = cards[i]; if (!c) return null;
      c.m.updateMatrixWorld(true);
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      [[-0.3125, -0.5], [0.3125, -0.5], [0.3125, 0.5], [-0.3125, 0.5]].forEach(([x, y]) => {
        const v = new T.Vector3(x, y, 0).applyMatrix4(c.m.matrixWorld).project(cam);
        const px = (v.x * 0.5 + 0.5) * L.w, py = (-v.y * 0.5 + 0.5) * L.h;
        x0 = Math.min(x0, px); y0 = Math.min(y0, py); x1 = Math.max(x1, px); y1 = Math.max(y1, py);
      });
      return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    },
    setBox(b) { L.box = b && b.t >= 0 && b.b >= 0 ? { t: b.t, b: b.b } : null; fitClock(); },   // 介面留白（px）：上方 HUD 底、下方歡迎卡頂到畫面底
    dispose() { renderer.dispose(); },
  };
}

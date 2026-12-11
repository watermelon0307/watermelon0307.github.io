/* 餘溫桌遊俱樂部 · 謊言公館 LIAR'S MANOR —— 3D 公館牌桌（os/liar-3d.js，ES module，建在 os/w3d.js 上）
 *
 * liar.js 用 import('./liar-3d.js') 延遲載入；不支援 WebGL2、載入失敗或跑不動時，liar.js 改用平面牌桌，規則與流程完全一樣。
 * 場景：午夜公館的圓桌（絲絨桌面、木頭桌緣、金色占星嵌線、中央的黃銅牌盤）、哥德式高背椅、戴著面具的半身像（角色頭像在胸前徽章上）、
 *       每個座位前桌緣上的信譽燭火、窗外的月光、兩座落地燭台。四個主題（午夜公館／白兔茶會／新霓市地下俱樂部／黑金假面宴）只換材質與光色。
 * 公平：這個檔案只收到公開的事：誰坐哪裡、手上剩幾張、誰打出幾張、揭曉後的牌面、信譽數。任何人還沒翻開的牌都不會進來。
 *
 * LM3D.mount(host, { theme, seats:[{ name, avatar, color }], badges, onPick(p), onSlow() }) → ctl
 *   ctl.ready                         Promise（材質、場景、第一幀都好了；失敗會 reject，呼叫端改用平面牌桌）
 *   ctl.setTarget(k, intro) → Promise 本輪指定天體（sun｜moon｜star）；intro＝播放開場（金光／銀霧／星塵）
 *   ctl.deal(counts, from) → Promise  發牌：counts[p]＝每個人拿幾張；from＝從誰開始
 *   ctl.hands(counts)                 直接擺好每個人的手牌數（讀檔接續時）
 *   ctl.play(p, n) → Promise          p 打出 n 張蓋著的牌，飛到中央牌盤
 *   ctl.reveal({ p, cards:[k], target, by }, onFlip(i, k)) → Promise   把最上面那一手拿起來，一張一張翻開（幻象會扭轉成指定天體）
 *   ctl.verdict(lie)                  揭曉結果的光（紅光／銀光）
 *   ctl.settle() → Promise            翻開的牌放回牌盤（正面朝上）
 *   ctl.badge(p, left) → Promise      信譽燭火熄滅到剩 left 根
 *   ctl.badges(list)                  直接設定每個人亮著幾根（讀檔接續時）
 *   ctl.out(p, style) → Promise       淘汰演出：'candle' 燭火熄滅｜'mask' 假面破碎｜'crystal' 靈魂結晶
 *   ctl.clear() → Promise             收走桌上所有的牌
 *   ctl.turn(p)                       輪到誰：桌緣的光弧、聚光燈、其他人看向他
 *   ctl.mood(p, m)                    'think'｜'speak'｜'listen'｜'idle'｜'nod'｜'away'；react(p, 'jolt'|'sink'|'rise')
 *   ctl.focus(p) / ctl.home() → Promise   鏡頭
 *   ctl.win(p) → Promise              勝利：金色聚光燈與金粉
 *   ctl.layout() → { seats:[{ x, y, visible }], pile:{ x, y } }   畫布內的像素（擺 HTML 名牌、對話泡泡）
 *   ctl.on('layout'|'pick', cb)       鏡頭動了／點到某個座位
 *   ctl.pause(bool)  ctl.resize()  ctl.stats()  ctl.dispose()
 */
import W3D from './w3d.js';

const T = W3D.T, U = W3D.util, MAT = W3D.mat, GEO = W3D.geo, FX = W3D.fx, AN = W3D.anim;
const TAU = Math.PI * 2, PI = Math.PI, D2R = PI / 180;
const clamp = U.clamp, lerp = U.lerp;
const TOP = 0.76, FELT_R = 1.0, RIM_R = 1.17, RIM_Y = TOP + 0.022, SEAT_R = 1.52, SEAT_Y = 0.565;
const CW = 0.12, CH = 0.168, CT = 0.0036;
const ALTAR_Y = TOP + 0.009;
const SERIF = '"Noto Serif TC","Songti TC","Source Han Serif TC","PMingLiU",serif';
const SANS = '-apple-system,"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
const SYMC = { sun: '#F6C95C', moon: '#C9DAFF', star: '#D4AEFF', ill: '#8FF3E6' };
const EN = { sun: 'SOL', moon: 'LUNA', star: 'ASTRA', ill: 'ILLUSIO' };

/* ───────────────────────── 主題（只改材質與光色） ───────────────────────── */
const THEMES = {
  manor: {
    bg: '#0b0609', fog: [6.5, 17], felt: '#6a1426', inlay: '#d9b26a', rim: () => MAT.walnut({ color: '#7a4628' }), trim: () => MAT.brass({ polish: 0.75 }),
    wall: '#1c0d13', wallInk: '#2e141c', wain: () => MAT.darkWood({ repeat: [24, 1] }), floor: () => MAT.darkWood({ repeat: [9, 9] }), rug: ['#3c0b15', '#c8a060', '#1d0509'],
    glass: ['#070c1c', '#3a5694'], glow: '#a9c2ff', fill: ['#4a3a58', '#1a0a0a', 0.55], key: ['#9fb8ff', 1.25], warm: ['#ffbd78', 7.5], env: 'candle', envK: 0.55,
    bust: 'plaster', mask: () => MAT.gold({ color: '#e0b25a' }), wax: '#efe4cc', velvet: '#5a0f1f', wood: () => MAT.darkWood({}), exposure: 1.05,
    card: { gold: '#D9B26A', back: '#0B0709', back2: '#22161B', bg: '#17101A', ink: '#F2E6D2' }
  },
  rabbit: {
    bg: '#0f0b1b', fog: [6.5, 17], felt: '#2d5f4f', inlay: '#e8c27a', rim: () => MAT.lacquer({ color: '#ebe3f3' }), trim: () => MAT.gold({ color: '#e8c27a' }),
    wall: '#1f1833', wallInk: '#2c2347', wain: () => MAT.lacquer({ color: '#2a2245' }), floor: 'checker', rug: ['#3d2e62', '#e8c27a', '#231a3c'],
    glass: ['#120e28', '#6a58b8'], glow: '#cbb8ff', fill: ['#5a4c80', '#1a1230', 0.6], key: ['#c8b8ff', 1.15], warm: ['#ffd9a0', 7], env: 'warm-room', envK: 0.45,
    bust: 'resin', mask: () => MAT.ceramic({ color: '#f4f0fa' }), wax: '#f6eedf', velvet: '#3b2d66', wood: () => MAT.lacquer({ color: '#ece4f4' }), exposure: 1.05,
    card: { gold: '#E8C27A', back: '#1A1530', back2: '#2D2550', bg: '#1D1830', ink: '#F6F1FF' }
  },
  neon: {
    bg: '#03050b', fog: [6, 16], felt: '#0b2a38', inlay: '#2ef2dc', rim: () => MAT.lacquer({ color: '#0d131c' }), trim: () => MAT.emissive({ color: '#21e6d2', intensity: 1.4 }),
    wall: '#060a12', wallInk: '#0c1a2a', wain: () => MAT.lacquer({ color: '#080c14' }), floor: () => MAT.blackStone({ polish: 0.9, repeat: [6, 6] }), rug: ['#061722', '#2ef2dc', '#03080c'],
    glass: ['#04040c', '#ff3d8b'], glow: '#ff7ab8', fill: ['#1d3a52', '#0a0410', 0.6], key: ['#7fe9ff', 1.1], warm: ['#ff8fc4', 6], env: 'neon', envK: 0.6,
    bust: 'obsidian', mask: () => MAT.chrome({}), wax: '#e6fbff', velvet: '#0f2234', wood: () => MAT.lacquer({ color: '#0d131c' }), exposure: 1.1,
    card: { gold: '#2EF2DC', back: '#060A12', back2: '#0E1C2C', bg: '#08121C', ink: '#E6FBFF' }
  },
  noir: {
    bg: '#060606', fog: [6.5, 17], felt: '#18181b', inlay: '#e2c075', rim: () => MAT.marble({ tone: 'black', polish: 0.85 }), trim: () => MAT.gold({ color: '#e2c075' }),
    wall: '#0e0d0b', wallInk: '#1c1912', wain: () => MAT.marble({ tone: 'black', polish: 0.6 }), floor: () => MAT.marble({ tone: 'black', polish: 0.75, repeat: [4, 4] }), rug: ['#0f0e0c', '#e2c075', '#070707'],
    glass: ['#08080a', '#6c6048'], glow: '#ffe3a8', fill: ['#4a4436', '#0a0806', 0.5], key: ['#fff0d0', 1.1], warm: ['#ffd59a', 7.5], env: 'candle', envK: 0.6,
    bust: 'bronze', mask: () => MAT.gold({ color: '#e8c27a' }), wax: '#f3ecdc', velvet: '#141416', wood: () => MAT.lacquer({ color: '#0c0c0d' }), exposure: 1.08,
    card: { gold: '#E2C075', back: '#080808', back2: '#1A1812', bg: '#0F0E0C', ink: '#F5EEDC' }
  }
};

/* ───────────────────────── 畫布小工具 ───────────────────────── */
function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function texOf(c, o) {
  o = o || {};
  const t = new T.CanvasTexture(c); t.colorSpace = o.data ? T.NoColorSpace : T.SRGBColorSpace;
  t.anisotropy = Math.min(8, W3D.Q.anisotropy || 4);
  if (o.repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(o.repeat[0], o.repeat[1]); }
  return t;
}
function alphaHex(hex, a) { const c = new T.Color(hex); return 'rgba(' + Math.round(c.r * 255) + ',' + Math.round(c.g * 255) + ',' + Math.round(c.b * 255) + ',' + a + ')'; }
function svgsOf(markup) { return String(markup || '').match(/<svg\b[^>]*>[\s\S]*?<\/svg>/g) || []; }
function rrPath(p, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  p.moveTo(x + r, y); p.lineTo(x + w - r, y); p.arcTo(x + w, y, x + w, y + r, r); p.lineTo(x + w, y + h - r); p.arcTo(x + w, y + h, x + w - r, y + h, r);
  p.lineTo(x + r, y + h); p.arcTo(x, y + h, x, y + h - r, r); p.lineTo(x, y + r); p.arcTo(x, y, x + r, y, r); p.closePath();
}
/** 把 LMArt 的 SVG（只用到 path／circle／rect）畫進 canvas；box＝[x, y, w, h]；o：{ color（currentColor）, vars（CSS 變數）, alpha } */
function paint(x, svg, box, o) {
  o = o || {};
  const vb = (svg.match(/viewBox="([^"]+)"/) || [])[1], v = vb ? vb.trim().split(/[\s,]+/).map(Number) : [0, 0, 64, 64];
  const res = (c) => {
    if (c == null || c === 'none') return null;
    if (c === 'currentColor') return o.color || '#fff';
    const m = c.match(/^var\((--[\w-]+)(?:\s*,\s*([^)]+))?\)$/); if (m) return (o.vars && o.vars[m[1]]) || m[2] || o.color || '#fff';
    if (/^url\(/.test(c)) return o.color || '#fff';
    return c;
  };
  x.save(); x.translate(box[0], box[1]); x.scale(box[2] / v[2], box[3] / v[3]); x.translate(-v[0], -v[1]);
  const re = /<(path|circle|rect)\b([^>]*?)\/?>/g; let m;
  while ((m = re.exec(svg))) {
    const at = {}; m[2].replace(/([\w-]+)="([^"]*)"/g, (_, k, val) => { at[k] = val; return ''; });
    let p;
    try {
      if (m[1] === 'path') p = new Path2D(at.d || '');
      else if (m[1] === 'circle') { p = new Path2D(); p.arc(+at.cx || 0, +at.cy || 0, +at.r || 0, 0, TAU); }
      else { p = new Path2D(); rrPath(p, +at.x || 0, +at.y || 0, +at.width || 0, +at.height || 0, +at.rx || 0); }
    } catch (e) { continue; }
    x.globalAlpha = (at.opacity == null ? 1 : +at.opacity) * (o.alpha == null ? 1 : o.alpha);
    const fill = at.fill == null ? (at.stroke ? null : '#000') : res(at.fill);
    if (fill) { x.fillStyle = fill; x.fill(p); }
    const st = at.stroke ? res(at.stroke) : null;
    if (st) {
      x.strokeStyle = st; x.lineWidth = +(at['stroke-width'] || 1); x.lineCap = at['stroke-linecap'] || 'butt'; x.lineJoin = at['stroke-linejoin'] || 'miter';
      try { x.setLineDash(at['stroke-dasharray'] ? at['stroke-dasharray'].split(/[\s,]+/).map(Number) : []); } catch (e) { /* 略過 */ }
      x.stroke(p);
    }
  }
  x.restore();
}
function spaced(x, str, cx, y, gap) {
  const w = [...str].map((ch) => x.measureText(ch).width), total = w.reduce((a, b) => a + b, 0) + gap * (str.length - 1);
  let px = cx - total / 2; x.textAlign = 'left';
  [...str].forEach((ch, i) => { x.fillText(ch, px, y); px += w[i] + gap; });
}
function softDot(color, inner) {
  const c = cv(64, 64), x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, color || 'rgba(255,255,255,1)'); g.addColorStop(inner || 0.3, alphaHex(color && color[0] === '#' ? color : '#ffffff', 0.45)); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return c;
}

/* ───────────────────────── 牌面與卡背 ───────────────────────── */
function drawBack(cs, W, H) {
  const c = cv(W, H), x = c.getContext('2d');
  const g = x.createRadialGradient(W / 2, H * 0.5, 0, W / 2, H * 0.5, H * 0.66); g.addColorStop(0, cs.back2); g.addColorStop(1, cs.back);
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  // 細細的斜格紋
  x.save(); x.strokeStyle = alphaHex(cs.gold, 0.07); x.lineWidth = Math.max(1, W / 300);
  for (let i = -H; i < W + H; i += W / 14) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + H, H); x.stroke(); x.beginPath(); x.moveTo(i + H, 0); x.lineTo(i, H); x.stroke(); }
  x.restore();
  const A = window.LMArt;
  if (A) svgsOf(A.back()).forEach((s) => paint(x, s, [0, 0, W, H], { color: cs.gold, vars: { '--lm-gold': cs.gold, '--lm-back': cs.back, '--lm-back2': cs.back2 } }));
  // 中央的眼睛帶一點光
  const eg = x.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W * 0.32); eg.addColorStop(0, alphaHex(cs.gold, 0.18)); eg.addColorStop(1, alphaHex(cs.gold, 0));
  x.globalCompositeOperation = 'lighter'; x.fillStyle = eg; x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'source-over';
  return c;
}
function drawFace(cs, k, W, H, as) {
  const c = cv(W, H), x = c.getContext('2d'), show = as || k, col = SYMC[show] || '#fff', A = window.LMArt;
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, cs.bg); g.addColorStop(0.5, '#000'); g.addColorStop(1, cs.bg);
  x.fillStyle = cs.bg; x.fillRect(0, 0, W, H); x.globalAlpha = 0.5; x.fillStyle = g; x.fillRect(0, 0, W, H); x.globalAlpha = 1;
  const gl = x.createRadialGradient(W / 2, H * 0.44, 0, W / 2, H * 0.44, W * 0.62); gl.addColorStop(0, alphaHex(col, 0.42)); gl.addColorStop(0.55, alphaHex(col, 0.1)); gl.addColorStop(1, alphaHex(col, 0));
  x.fillStyle = gl; x.fillRect(0, 0, W, H);
  if (A) {
    const parts = svgsOf(A.card(show));
    if (parts[0]) paint(x, parts[0], [0, 0, W, H], { color: cs.gold, vars: { '--lm-gold': cs.gold } });
    if (parts[1]) {
      x.save(); x.shadowColor = col; x.shadowBlur = W * 0.07;
      const s = W * 0.5; paint(x, parts[1], [W / 2 - s / 2, H * 0.44 - s / 2, s, s], { color: col, vars: { '--lm-card-bg': cs.bg } });
      x.restore();
    }
  }
  if (as) {
    // 幻象化身：虹彩的內框＋角落的小眼睛
    const ir = x.createLinearGradient(0, 0, W, H); ['#ff8fd8', '#ffd36a', '#8ff3e6', '#9fb2ff', '#e39bff'].forEach((cc, i) => ir.addColorStop(i / 4, cc));
    x.save(); x.strokeStyle = ir; x.lineWidth = W * 0.022; x.globalAlpha = 0.9; const p = new Path2D(); rrPath(p, W * 0.1, H * 0.072, W * 0.8, H * 0.856, W * 0.05); x.stroke(p); x.restore();
    if (A) { const e = svgsOf(A.sym('ill'))[0]; if (e) paint(x, e, [W * 0.73, H * 0.04, W * 0.2, W * 0.2], { color: '#8ff3e6', vars: { '--lm-card-bg': cs.bg } }); }
  }
  x.fillStyle = cs.ink; x.textBaseline = 'alphabetic';
  x.font = '700 ' + Math.round(W * 0.135) + 'px ' + SERIF; x.textAlign = 'center';
  const ZH = (A && A.ZH) || { sun: '太陽', moon: '月亮', star: '星辰', ill: '幻象' };
  x.fillText(ZH[show] || '', W / 2, H * 0.765);
  x.fillStyle = col; x.font = '600 ' + Math.round(W * 0.058) + 'px ' + SANS;
  spaced(x, as ? 'ILLUSIO · ' + EN[show] : EN[show], W / 2, H * 0.845, W * 0.018);
  return c;
}
// 浮在桌子正上方的天體符號（自帶光暈）
function drawGlyph(k, S) {
  const c = cv(S, S), x = c.getContext('2d'), col = SYMC[k], A = window.LMArt;
  const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2); g.addColorStop(0, alphaHex(col, 0.5)); g.addColorStop(0.35, alphaHex(col, 0.16)); g.addColorStop(1, alphaHex(col, 0));
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  if (A) { const s = svgsOf(A.sym(k))[0]; if (s) { x.save(); x.shadowColor = col; x.shadowBlur = S * 0.08; paint(x, s, [S * 0.2, S * 0.2, S * 0.6, S * 0.6], { color: col, vars: { '--lm-card-bg': 'rgba(0,0,0,0)' } }); x.restore(); } }
  return c;
}
// 太陽的光芒
function drawRays(S) {
  const c = cv(S, S), x = c.getContext('2d');
  x.translate(S / 2, S / 2);
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * TAU, w = i % 2 ? 0.035 : 0.06, l = i % 2 ? 0.36 : 0.48;
    const g = x.createLinearGradient(0, 0, Math.cos(a) * S * l, Math.sin(a) * S * l); g.addColorStop(0, 'rgba(255,230,160,0.9)'); g.addColorStop(1, 'rgba(255,200,90,0)');
    x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(a - w) * S * l, Math.sin(a - w) * S * l); x.lineTo(Math.cos(a + w) * S * l, Math.sin(a + w) * S * l); x.closePath(); x.fill();
  }
  return c;
}
// 桌面的金色占星嵌線（白色＝不透明；當作 alphaMap）
function drawInlay(S) {
  const c = cv(S, S), x = c.getContext('2d'), R = S / 2, A = window.LMArt;
  x.fillStyle = '#000'; x.fillRect(0, 0, S, S); x.translate(R, R); x.strokeStyle = '#fff'; x.fillStyle = '#fff';
  const ring = (r, w, dash) => { x.lineWidth = w; x.setLineDash(dash || []); x.beginPath(); x.arc(0, 0, r * R, 0, TAU); x.stroke(); x.setLineDash([]); };
  ring(0.975, S * 0.004); ring(0.955, S * 0.0016); ring(0.62, S * 0.003); ring(0.6, S * 0.0012); ring(0.36, S * 0.0018); ring(0.88, S * 0.0012, [S * 0.004, S * 0.008]);
  for (let i = 0; i < 72; i++) { const a = i / 72 * TAU, r1 = i % 6 ? 0.935 : 0.9, r2 = 0.955; x.lineWidth = i % 6 ? S * 0.0012 : S * 0.0022; x.beginPath(); x.moveTo(Math.cos(a) * r1 * R, Math.sin(a) * r1 * R); x.lineTo(Math.cos(a) * r2 * R, Math.sin(a) * r2 * R); x.stroke(); }
  // 六芒（兩個三角形）＋放射線
  x.lineWidth = S * 0.0014;
  [-PI / 2, PI / 2].forEach((rot) => { x.beginPath(); for (let k = 0; k <= 3; k++) { const a = rot + k * TAU / 3; const px = Math.cos(a) * 0.6 * R, py = Math.sin(a) * 0.6 * R; if (k) x.lineTo(px, py); else x.moveTo(px, py); } x.stroke(); });
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + PI / 12; x.beginPath(); x.moveTo(Math.cos(a) * 0.63 * R, Math.sin(a) * 0.63 * R); x.lineTo(Math.cos(a) * 0.86 * R, Math.sin(a) * 0.86 * R); x.stroke(); }
  // 小星點
  for (let i = 0; i < 36; i++) { const a = i / 36 * TAU + 0.05, r = (0.7 + (i % 3) * 0.05) * R; x.beginPath(); x.arc(Math.cos(a) * r, Math.sin(a) * r, S * (i % 4 ? 0.0018 : 0.003), 0, TAU); x.fill(); }
  // 三個天體的位置空著（另外有會發光的平面）：畫外圈小圓
  [-90, 30, 150].forEach((d) => { const a = d * D2R; x.lineWidth = S * 0.0016; x.beginPath(); x.arc(Math.cos(a) * 0.75 * R, Math.sin(a) * 0.75 * R, 0.1 * R, 0, TAU); x.stroke(); });
  if (A) { /* 中央留給牌盤 */ }
  return c;
}
function drawRug(cols, S) {
  const c = cv(S, S), x = c.getContext('2d'), R = S / 2;
  x.fillStyle = cols[2]; x.fillRect(0, 0, S, S); x.translate(R, R);
  const disc = (r, f) => { x.fillStyle = f; x.beginPath(); x.arc(0, 0, r * R, 0, TAU); x.fill(); };
  disc(0.99, cols[2]); disc(0.94, cols[1]); disc(0.925, cols[2]); disc(0.88, cols[0]);
  x.strokeStyle = alphaHex(cols[1], 0.55); x.lineWidth = S * 0.003;
  for (let i = 0; i < 48; i++) { const a = i / 48 * TAU; x.save(); x.rotate(a); x.beginPath(); x.moveTo(0.8 * R, 0); x.quadraticCurveTo(0.86 * R, 0.03 * R, 0.9 * R, 0); x.quadraticCurveTo(0.86 * R, -0.03 * R, 0.8 * R, 0); x.stroke(); x.restore(); }
  for (let k = 0; k < 3; k++) { x.beginPath(); x.arc(0, 0, (0.74 - k * 0.02) * R, 0, TAU); x.lineWidth = S * (k === 1 ? 0.004 : 0.0015); x.stroke(); }
  // 毛料雜訊
  const img = x.getImageData(0, 0, 1, 1); void img;
  x.globalAlpha = 0.06; for (let i = 0; i < 2400; i++) { x.fillStyle = i % 2 ? '#000' : '#fff'; x.fillRect((Math.random() - 0.5) * S, (Math.random() - 0.5) * S, 2, 2); }
  return c;
}
function drawWall(th, W, H) {
  const c = cv(W, H), x = c.getContext('2d');
  x.fillStyle = th.wall; x.fillRect(0, 0, W, H);
  x.strokeStyle = th.wallInk; x.fillStyle = th.wallInk; x.lineWidth = 3;
  // 大馬士革花紋（簡化）：菱格＋花苞
  for (let j = 0; j < 4; j++) for (let i = 0; i < 2; i++) {
    const cx = (i + (j % 2) * 0.5) * W / 2 + W / 4, cy = j * H / 4 + H / 8;
    x.beginPath(); x.ellipse(cx, cy, W * 0.08, H * 0.07, 0, 0, TAU); x.stroke();
    x.beginPath(); x.moveTo(cx, cy - H * 0.1); x.quadraticCurveTo(cx + W * 0.12, cy, cx, cy + H * 0.1); x.quadraticCurveTo(cx - W * 0.12, cy, cx, cy - H * 0.1); x.stroke();
    x.beginPath(); x.arc(cx, cy, W * 0.018, 0, TAU); x.fill();
  }
  return c;
}
function drawWindow(th, W, H) {
  const c = cv(W, H), x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, th.glass[1]); g.addColorStop(1, th.glass[0]);
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = 'rgba(255,255,255,0.7)';
  for (let i = 0; i < 40; i++) { const r = Math.random() * 1.6 + 0.4; x.globalAlpha = Math.random() * 0.7 + 0.2; x.beginPath(); x.arc(Math.random() * W, Math.random() * H * 0.7, r, 0, TAU); x.fill(); }
  x.globalAlpha = 1;
  // 窗櫺：直櫺兩道、橫檔、上方的玫瑰窗圈
  x.strokeStyle = 'rgba(8,6,10,0.92)'; x.lineWidth = W * 0.035;
  [W / 3, W * 2 / 3].forEach((px) => { x.beginPath(); x.moveTo(px, H * 0.3); x.lineTo(px, H); x.stroke(); });
  [0.55, 0.8].forEach((py) => { x.beginPath(); x.moveTo(0, H * py); x.lineTo(W, H * py); x.stroke(); });
  x.lineWidth = W * 0.03; x.beginPath(); x.arc(W / 2, H * 0.2, W * 0.22, 0, TAU); x.stroke();
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; x.beginPath(); x.moveTo(W / 2, H * 0.2); x.lineTo(W / 2 + Math.cos(a) * W * 0.22, H * 0.2 + Math.sin(a) * W * 0.22); x.stroke(); }
  return c;
}

/* ───────────────────────── 幾何 ───────────────────────── */
function cardGeometry() {
  const sh = GEO.shape.roundRect(CW, CH, 0.011);
  const remap = (g, flip) => { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) { const x = p.getX(i), y = p.getY(i); uv.setXY(i, flip ? 0.5 - x / CW : 0.5 + x / CW, flip ? 0.5 - y / CH : 0.5 + y / CH); } };
  const top = new T.ShapeGeometry(sh, 5); remap(top, false); top.rotateX(-PI / 2); top.translate(0, CT / 2, 0);
  const bot = new T.ShapeGeometry(sh, 5); remap(bot, true); bot.rotateX(PI / 2); bot.translate(0, -CT / 2, 0);
  const ex = new T.ExtrudeGeometry(sh, { depth: CT, bevelEnabled: false, curveSegments: 5 });
  const gr = ex.groups.filter((x) => x.materialIndex === 1)[0] || ex.groups[1];
  const side = new T.BufferGeometry();
  ['position', 'normal', 'uv'].forEach((n) => { const a = ex.attributes[n]; side.setAttribute(n, new T.BufferAttribute(a.array.slice(gr.start * a.itemSize, (gr.start + gr.count) * a.itemSize), a.itemSize)); });
  ex.dispose(); side.rotateX(-PI / 2); side.translate(0, -CT / 2, 0);
  const t2 = top.toNonIndexed(), b2 = bot.toNonIndexed(); top.dispose(); bot.dispose();
  const g = T.mergeGeometries([t2, b2, side], true); t2.dispose(); b2.dispose(); side.dispose();
  g.computeBoundingSphere();
  return g;
}
// 只認 M／C／L／Z（絕對座標）的小 SVG 路徑解析：給面具用
function pathPts(d, k, ox, oy, into) {
  const tok = d.match(/[MCLZ]|-?\d*\.?\d+/gi); let i = 0, cmd = '';
  const P = () => { const x = +tok[i++], y = +tok[i++]; return [(x - ox) * k, -(y - oy) * k]; };
  while (i < tok.length) {
    if (/^[MCLZ]$/i.test(tok[i])) cmd = tok[i++].toUpperCase();
    if (cmd === 'M') { const p = P(); into.moveTo(p[0], p[1]); cmd = 'L'; }
    else if (cmd === 'C') { const a = P(), b = P(), c = P(); into.bezierCurveTo(a[0], a[1], b[0], b[1], c[0], c[1]); }
    else if (cmd === 'L') { const p = P(); into.lineTo(p[0], p[1]); }
    else if (cmd === 'Z') { into.closePath(); }
    else i++;
  }
  return into;
}
function maskGeometry() {
  const k = 0.0052, ox = 20, oy = 13.2;
  const s = pathPts('M3 7C9 3.5 15 4 20 8C25 4 31 3.5 37 7C38 15 34 23 27 23C23 23 21.5 20 20 18C18.5 20 17 23 13 23C6 23 2 15 3 7Z', k, ox, oy, new T.Shape());
  s.holes.push(pathPts('M9.5 12.5C11.5 10.5 14.5 10.5 16 12.6C14 14.6 11.2 14.6 9.5 12.5Z', k, ox, oy, new T.Path()));
  s.holes.push(pathPts('M30.5 12.5C28.5 10.5 25.5 10.5 24 12.6C26 14.6 28.8 14.6 30.5 12.5Z', k, ox, oy, new T.Path()));
  const g = GEO.bevel(s, 0.007, 0.0018, { segments: 2, curve: 12 });
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, p.getZ(i) - 5.4 * x * x - 1.6 * y * y); }
  g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}
// 把面具沿中線切成兩半（碎裂用）：依三角形的重心分邊
function splitHalves(g) {
  const src = g.index ? g.toNonIndexed() : g, P = src.attributes.position, N = src.attributes.normal, out = [[], []], nrm = [[], []];
  for (let t = 0; t < P.count; t += 3) {
    const cx = (P.getX(t) + P.getX(t + 1) + P.getX(t + 2)) / 3 + Math.sin((P.getY(t) + 0.02) * 90) * 0.006, side = cx < 0 ? 0 : 1;
    for (let j = 0; j < 3; j++) { out[side].push(P.getX(t + j), P.getY(t + j), P.getZ(t + j)); nrm[side].push(N.getX(t + j), N.getY(t + j), N.getZ(t + j)); }
  }
  return out.map((arr, i) => { const b = new T.BufferGeometry(); b.setAttribute('position', new T.Float32BufferAttribute(arr, 3)); b.setAttribute('normal', new T.Float32BufferAttribute(nrm[i], 3)); b.computeBoundingSphere(); return b; });
}
function chairGeometries() {
  const wood = [], soft = [];
  const back = GEO.bevel(GEO.shape.arch(0.66, 1.34, 0.8), 0.07, 0.012, { segments: 2, curve: 14 }); back.translate(0, 0.5, -0.27); wood.push(back);
  const inner = GEO.bevel(GEO.shape.arch(0.5, 1.14, 0.8), 0.03, 0.008, { segments: 2, curve: 14 }); inner.translate(0, 0.6, -0.225); soft.push(inner);
  const fin = GEO.lathe([[0, 0], [0.03, 0.01], [0.04, 0.04], [0.022, 0.07], [0.03, 0.1], [0, 0.13]], 12); fin.translate(0, 0.5 + 1.34, -0.27); wood.push(fin);
  const base = GEO.roundedBox(0.62, 0.11, 0.58, 0.02, 2); base.translate(0, 0.445, 0); wood.push(base);
  const cush = GEO.roundedBox(0.55, 0.08, 0.52, 0.035, 3); cush.translate(0, 0.525, 0.01); soft.push(cush);
  [[-0.26, -0.24], [0.26, -0.24], [-0.26, 0.24], [0.26, 0.24]].forEach((q) => { const l = new T.CylinderGeometry(0.026, 0.02, 0.4, 10); l.translate(q[0], 0.2, q[1]); wood.push(l); });
  const ni = (a) => a.map((g) => { const n = g.index ? g.toNonIndexed() : g; if (n !== g) g.dispose(); ['uv1', 'uv2'].forEach((k) => n.deleteAttribute && n.deleteAttribute(k)); return n; });
  const w = T.mergeGeometries(ni(wood)), s = T.mergeGeometries(ni(soft));
  return { wood: w, soft: s };
}

/* ───────────────────────── 掛載 ───────────────────────── */
function mount(host, opts) {
  opts = opts || {};
  const th = THEMES[opts.theme] || THEMES.manor, cs = th.card;
  const seatsIn = Array.isArray(opts.seats) ? opts.seats : [];
  const N = clamp(seatsIn.length || 4, 2, 6), BADGES = clamp(opts.badges | 0 || 3, 1, 5);
  const listeners = { layout: new Set(), pick: new Set() };
  const emit = (t, a) => listeners[t] && listeners[t].forEach((f) => { try { f(a); } catch (e) { /* 略過 */ } });
  const fail = (msg) => { const e = new Error(msg); e.code = 'W3D_NO_WEBGL'; return { ready: Promise.reject(e), dispose() {}, on() { return () => {}; } }; };
  if (!W3D.supported) return fail('這個裝置無法顯示立體牌桌');

  let dead = false;
  const stage = W3D.stage(host, { fov: 44, near: 0.08, far: 40, bg: th.bg, shadows: true, exposure: th.exposure, controls: { rotate: true, zoom: true, pan: false, rotateSpeed: 0.5, zoomSpeed: 0.6 }, autoStart: false });
  const scene = stage.scene, rig = stage.rig, cam = stage.camera;
  stage.canvas.style.opacity = '0'; stage.canvas.style.transition = 'opacity .8s cubic-bezier(.22,1,.36,1)';
  stage.fog(th.bg, th.fog[0], th.fog[1]);
  const own = [], ownGeo = [], ownMat = [];
  const keepT = (t) => { own.push(t); return t; }, keepG = (g) => { ownGeo.push(g); return g; }, keepM = (m) => { ownMat.push(m); return m; };
  const std = (p) => keepM(new T.MeshStandardMaterial(p));
  const basic = (p) => keepM(new T.MeshBasicMaterial(p));
  const world = new T.Group(); world.name = 'lm3d'; scene.add(world);
  const lowQ = () => W3D.Q.tier === 'low';

  // ── 解析度預算（同辯論社）：iPad 上 bridge.js 會放大整頁，照實際顯示的大小算圖 ──
  let resK = 1;
  const BUDGET = { high: 1.6e6, mid: 1.0e6, low: 0.45e6 }, PRMAX = { high: 3, mid: 2.4, low: 1.6 };
  function applyPR() {
    if (dead) return;
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight), want = (window.devicePixelRatio || 1) * (stage.scale || 1);
    const pr = clamp(Math.min(want, Math.sqrt((BUDGET[W3D.Q.tier] || 1e6) / (w * h)), PRMAX[W3D.Q.tier] || 2) * resK, 0.75, 3);
    if (Math.abs(stage.renderer.getPixelRatio() - pr) > 0.01) { stage.renderer.setPixelRatio(pr); stage.renderer.setSize(w, h, false); }
  }

  // ── 燈 ──
  const fill = W3D.light.fill({ sky: th.fill[0], ground: th.fill[1], intensity: th.fill[2] }); scene.add(fill);
  const key = W3D.light.key({ pos: [-3.2, 6.4, -4.6], target: [0, TOP, 0], color: th.key[0], intensity: th.key[1], area: 2.4, far: 16, shadowSize: 1024, soft: 2.5, bias: -0.0005, normalBias: 0.02 });
  scene.add(key, key.target);
  const warm = W3D.light.point({ pos: [0.2, 2.7, 0.5], color: th.warm[0], intensity: th.warm[1], distance: 7, decay: 1.6 }); scene.add(warm);
  const tgtLight = W3D.light.point({ pos: [0, TOP + 0.5, 0], color: '#ffffff', intensity: 0, distance: 3.2, decay: 1.8 }); scene.add(tgtLight);
  const spot = W3D.light.spot({ pos: [0, 4.4, 0.6], target: [0, TOP, 0], color: '#ffe8c4', intensity: 0, angle: 0.3, penumbra: 0.85, distance: 10, decay: 1.4, shadow: false });
  scene.add(spot, spot.target);
  stage.setEnv(th.env, { intensity: th.envK });

  // ── 牌（貼圖、材質、幾何） ──
  const CWpx = lowQ() ? 200 : 300, CHpx = Math.round(CWpx * 1.4);
  const backTex = keepT(texOf(drawBack(cs, CWpx, CHpx)));
  const faceTex = {}; ['sun', 'moon', 'star', 'ill'].forEach((k) => { faceTex[k] = keepT(texOf(drawFace(cs, k, CWpx, CHpx))); });
  const asTex = {}; ['sun', 'moon', 'star'].forEach((k) => { asTex[k] = keepT(texOf(drawFace(cs, 'ill', CWpx, CHpx, k))); });
  const backMat = std({ map: backTex, roughness: 0.42, metalness: 0.1, emissive: new T.Color('#ffffff'), emissiveMap: backTex, emissiveIntensity: 0.07 });
  const plainMat = std({ color: cs.back, roughness: 0.6 });
  const edgeMat = std({ color: cs.gold, metalness: 0.9, roughness: 0.32 });
  const faceMat = {}; Object.keys(faceTex).forEach((k) => { faceMat[k] = std({ map: faceTex[k], roughness: 0.4, emissive: new T.Color('#ffffff'), emissiveMap: faceTex[k], emissiveIntensity: 0.2 }); });
  const asMat = {}; Object.keys(asTex).forEach((k) => { asMat[k] = std({ map: asTex[k], roughness: 0.4, emissive: new T.Color('#ffffff'), emissiveMap: asTex[k], emissiveIntensity: 0.26 }); });
  const cardGeo = keepG(cardGeometry());
  // 字型載完後重畫牌面（第一次可能還是系統字）
  try { if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (dead) return; Object.keys(faceTex).forEach((k) => { faceTex[k].image = drawFace(cs, k, CWpx, CHpx); faceTex[k].needsUpdate = true; }); Object.keys(asTex).forEach((k) => { asTex[k].image = drawFace(cs, 'ill', CWpx, CHpx, k); asTex[k].needsUpdate = true; }); }); } catch (e) { /* 略過 */ }

  // ── 座位的角度：我在正前方（+Z），其他人沿著桌子對面排成一道弧；直的螢幕弧度收窄 ──
  const ang = new Array(N).fill(0);
  let aspK = '';
  function seatAngles() {
    const asp = (host.clientWidth || 1) / (host.clientHeight || 1), kind = asp < 0.95 ? 'p' : asp < 1.3 ? 'm' : 'l';
    if (kind === aspK) return false; aspK = kind;
    const span = (kind === 'p' ? 122 : kind === 'm' ? 164 : 200) * D2R, n1 = N - 1;
    ang[0] = PI / 2;
    for (let k = 1; k < N; k++) ang[k] = n1 === 1 ? PI * 1.5 : PI * 1.5 - span / 2 + (k - 1) * span / (n1 - 1);
    return true;
  }
  seatAngles();
  const dirOf = (p) => new T.Vector3(Math.cos(ang[p]), 0, Math.sin(ang[p]));
  const tanOf = (p) => new T.Vector3(-Math.sin(ang[p]), 0, Math.cos(ang[p]));   // 從座位往桌子看時的「右手邊」相反（給排列用）
  const headOf = (p) => (p === 0 ? new T.Vector3(0, TOP + 0.35, RIM_R + 0.25) : dirOf(p).multiplyScalar(SEAT_R).setY(SEAT_Y + 1.06));

  // ── 房間：地板、地毯、牆、窗、落地燭台 ──
  const floorMat = th.floor === 'checker'
    ? std({ map: keepT(texOf((() => { const c = cv(256, 256), x = c.getContext('2d'); for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { x.fillStyle = (i + j) % 2 ? '#1c1630' : '#4d4470'; x.fillRect(i * 32, j * 32, 32, 32); } return c; })(), { repeat: [10, 10] })), roughness: 0.35, metalness: 0.05 })
    : th.floor();
  const floor = new T.Mesh(keepG(new T.CircleGeometry(9, 64).rotateX(-PI / 2)), floorMat); floor.receiveShadow = true; world.add(floor);
  const rug = new T.Mesh(keepG(new T.CircleGeometry(2.75, 96).rotateX(-PI / 2)), std({ map: keepT(texOf(drawRug(th.rug, lowQ() ? 512 : 1024))), roughness: 0.95 }));
  rug.position.y = 0.006; rug.receiveShadow = true; world.add(rug);
  const wall = new T.Mesh(keepG(new T.CylinderGeometry(7.2, 7.2, 7, 64, 1, true)), std({ map: keepT(texOf(drawWall(th, 256, 512), { repeat: [16, 1.6] })), roughness: 0.9, side: T.BackSide }));
  wall.position.y = 3.5; world.add(wall);
  const wain = new T.Mesh(keepG(new T.CylinderGeometry(7.15, 7.15, 1.15, 64, 1, true)), th.wain()); wain.material.side = T.BackSide; wain.position.y = 0.575; world.add(wain);
  // 窗：三扇哥德尖拱窗在遠處的牆上
  const winTex = keepT(texOf(drawWindow(th, 192, 480)));
  const archS = GEO.shape.arch(1.25, 3.3, 0.9), archG = keepG(new T.ShapeGeometry(archS, 18));
  { const uv = archG.attributes.uv, p = archG.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 1.25 + 0.5, p.getY(i) / 3.3); }
  const glassMat = basic({ map: winTex, color: '#ffffff', fog: true });
  const frameS = GEO.shape.arch(1.48, 3.48, 0.9); frameS.holes.push(new T.Path(GEO.shape.arch(1.25, 3.3, 0.9).getPoints(18).reverse()));
  const frameG = keepG(GEO.bevel(frameS, 0.16, 0.025, { segments: 2, curve: 18 })), frameMat = th.wood();
  const shafts = [];
  [-90, -62, -118].forEach((deg, i) => {
    const a = deg * D2R, r = 7.0, g = new T.Group();
    g.position.set(Math.cos(a) * r, 1.0, Math.sin(a) * r); g.lookAt(0, 1.0, 0);
    const gl = new T.Mesh(archG, glassMat); gl.position.z = -0.04; g.add(gl);
    const fr = new T.Mesh(frameG, frameMat); g.add(fr);
    world.add(g);
    if (!lowQ()) {
      const s = FX.lightShaft({ length: 7.5, radius: 1.5, top: 0.55, color: th.glow, intensity: i ? 0.06 : 0.1, speed: 0.6 });
      const from = new T.Vector3(Math.cos(a) * 6.8, 3.6, Math.sin(a) * 6.8), to = new T.Vector3(Math.cos(a) * 1.4, 0, Math.sin(a) * 1.4);
      s.position.copy(from); s.quaternion.setFromUnitVectors(new T.Vector3(0, -1, 0), to.sub(from).normalize()); world.add(s); shafts.push(s);
    }
  });
  // 落地燭台（遠處兩側）
  const standG = keepG(GEO.lathe([[0, 0], [0.24, 0], [0.22, 0.04], [0.08, 0.1], [0.045, 0.3], [0.06, 0.34], [0.035, 0.38], [0.03, 1.2], [0.05, 1.24], [0.035, 1.3], [0, 1.31]], 20));
  const armG = keepG(new T.TorusGeometry(0.2, 0.012, 8, 24, PI)); const cupG = keepG(GEO.lathe([[0, 0], [0.035, 0], [0.045, 0.03], [0.03, 0.04], [0, 0.04]], 14));
  const brass = th.trim();
  const candelabras = [];
  [[-2.45, -1.7], [2.45, -1.7]].forEach((q) => {
    const g = new T.Group(); g.position.set(q[0], 0, q[1]);
    const st = new T.Mesh(standG, brass); st.castShadow = true; g.add(st);
    const arm = new T.Mesh(armG, brass); arm.position.y = 1.3; arm.rotation.z = PI; arm.rotation.y = Math.atan2(q[1], q[0]) + PI / 2; g.add(arm);
    [-0.2, 0, 0.2].forEach((dx, i) => {
      const c = FX.candle({ height: 0.2, radius: 0.022, wax: th.wax, light: i === 1 && !lowQ(), intensity: 2.2, distance: 5, seed: q[0] + i });
      const v = new T.Vector3(dx, 0, 0).applyAxisAngle(new T.Vector3(0, 1, 0), arm.rotation.y);
      c.position.set(v.x, i === 1 ? 1.34 : 1.32, v.z);
      const cup = new T.Mesh(cupG, brass); cup.position.copy(c.position).y -= 0.03; g.add(cup, c);
    });
    world.add(g); candelabras.push(g);
  });
  const dust = lowQ() ? null : FX.dust(160, [7, 3.2, 7], { color: th.glow, size: 0.02, opacity: 0.35, speed: 0.5 });
  if (dust) { dust.position.y = 1.7; world.add(dust); }

  // ── 桌子 ──
  const feltMat = MAT.velvet({ color: th.felt });
  const felt = new T.Mesh(keepG(new T.CylinderGeometry(FELT_R, FELT_R, 0.05, 96)), feltMat); felt.position.y = TOP - 0.025; felt.receiveShadow = true; world.add(felt);
  const inlayTex = keepT(texOf(drawInlay(lowQ() ? 1024 : 2048), { data: true }));
  const inlay = new T.Mesh(keepG(new T.CircleGeometry(FELT_R * 0.99, 96).rotateX(-PI / 2)), std({ color: th.inlay, metalness: 0.85, roughness: 0.3, alphaMap: inlayTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, emissive: new T.Color(th.inlay), emissiveIntensity: 0.12 }));
  inlay.position.y = TOP + 0.0006; inlay.receiveShadow = true; inlay.renderOrder = 1; world.add(inlay);
  const rimG = GEO.lathe([[0.985, TOP - 0.004], [1.0, TOP + 0.004], [1.035, RIM_Y], [1.15, RIM_Y], [RIM_R, TOP + 0.002], [RIM_R + 0.004, TOP - 0.03], [RIM_R - 0.01, TOP - 0.06], [1.1, TOP - 0.075], [1.08, TOP - 0.2], [0.94, TOP - 0.2], [0.93, TOP - 0.05]], 128);
  const pedG = GEO.lathe([[0, 0.002], [0.56, 0.002], [0.55, 0.04], [0.42, 0.07], [0.2, 0.12], [0.14, 0.24], [0.17, 0.34], [0.12, 0.42], [0.1, 0.5], [0.13, 0.54], [0.14, TOP - 0.2], [0, TOP - 0.2]], 40);
  const tableG = keepG(T.mergeGeometries([rimG, pedG])); rimG.dispose(); pedG.dispose();
  const rim = new T.Mesh(tableG, th.rim()); rim.castShadow = true; rim.receiveShadow = true; world.add(rim);
  const trimG = keepG(T.mergeGeometries([new T.TorusGeometry(1.092, 0.0045, 6, 160).rotateX(PI / 2).translate(0, RIM_Y + 0.001, 0), new T.TorusGeometry(RIM_R + 0.003, 0.007, 8, 160).rotateX(PI / 2).translate(0, TOP - 0.03, 0)]));
  world.add(new T.Mesh(trimG, brass));
  // 中央的黃銅牌盤
  const altar = new T.Mesh(keepG(GEO.lathe([[0, TOP + 0.004], [0.3, TOP + 0.004], [0.305, TOP + 0.012], [0.33, TOP + 0.016], [0.345, TOP + 0.01], [0.34, TOP], [0, TOP]], 72)), brass);
  altar.receiveShadow = true; world.add(altar);
  const altarIn = new T.Mesh(keepG(new T.CircleGeometry(0.298, 72).rotateX(-PI / 2)), MAT.velvet({ color: cs.back2 })); altarIn.position.y = ALTAR_Y - 0.004; altarIn.receiveShadow = true; world.add(altarIn);
  // 指定天體：桌面上三個發光的符號＋光圈
  const glyphTex = {}; ['sun', 'moon', 'star'].forEach((k) => { glyphTex[k] = keepT(texOf(drawGlyph(k, 256))); });
  const symPlanes = {};
  [['sun', -90], ['moon', 30], ['star', 150]].forEach((q) => {
    const a = q[1] * D2R, m = basic({ map: glyphTex[q[0]], transparent: true, opacity: 0.1, blending: T.AdditiveBlending, depthWrite: false });
    const pl = new T.Mesh(keepG(new T.PlaneGeometry(0.24, 0.24).rotateX(-PI / 2)), m);
    pl.position.set(Math.cos(a) * 0.75, TOP + 0.003, Math.sin(a) * 0.75); pl.rotation.y = -a - PI / 2; pl.renderOrder = 2; world.add(pl);
    symPlanes[q[0]] = pl;
  });
  const ringMat = basic({ color: '#ffffff', transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false });
  const tgtRing = new T.Mesh(keepG(new T.RingGeometry(0.595, 0.612, 128).rotateX(-PI / 2)), ringMat); tgtRing.position.y = TOP + 0.002; tgtRing.renderOrder = 2; world.add(tgtRing);
  // 桌緣的「輪到誰」光弧
  const arcMat = basic({ color: th.inlay, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false });
  const arcG = keepG(new T.RingGeometry(1.04, 1.145, 48, 1, -0.34, 0.68).rotateX(-PI / 2));
  const turnArc = new T.Group(); const arcM = new T.Mesh(arcG, arcMat); arcM.position.y = RIM_Y + 0.002; arcM.renderOrder = 2; turnArc.add(arcM); world.add(turnArc);
  // 浮在牌盤上方的天體
  const glyph = new T.Group(); glyph.position.set(0, TOP + 0.4, 0); glyph.visible = false; world.add(glyph);
  const glyphMat = basic({ map: glyphTex.sun, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
  const glyphPl = new T.Mesh(keepG(new T.PlaneGeometry(0.34, 0.34)), glyphMat); glyphPl.renderOrder = 4; glyph.add(glyphPl);
  const raysMat = basic({ map: keepT(texOf(drawRays(256))), transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
  const rays = new T.Mesh(keepG(new T.PlaneGeometry(0.9, 0.9)), raysMat); rays.position.z = -0.01; rays.renderOrder = 3; glyph.add(rays);

  // ── 椅子（一個 InstancedMesh 包全部） ──
  const chairG = chairGeometries(); keepG(chairG.wood); keepG(chairG.soft);
  const chairWood = new T.InstancedMesh(chairG.wood, th.wood(), 6), chairSoft = new T.InstancedMesh(chairG.soft, MAT.velvet({ color: th.velvet }), 6);
  chairWood.castShadow = chairSoft.castShadow = true; chairWood.receiveShadow = chairSoft.receiveShadow = true;
  world.add(chairWood, chairSoft);

  // ── 半身像＋面具 ──
  const maskG = keepG(maskGeometry()), halves = splitHalves(maskG).map(keepG), maskMat = th.mask();
  const figs = new Array(N).fill(null), masks = new Array(N).fill(null);
  for (let p = 1; p < N; p++) {
    const s = seatsIn[p] || {};
    const f = W3D.figure({ kind: 'bust', finish: th.bust, avatar: s.avatar || '', name: s.name || '', color: s.color || '#c8a070' });
    f.userData.seat = p; world.add(f); figs[p] = f;
    const m = new T.Mesh(maskG, maskMat); m.position.set(0, 0.158, 0.156); m.castShadow = true; f.head.add(m); masks[p] = m;
  }
  // ── 信譽燭火：每個座位前的桌緣上一排 ──
  const waxG = keepG(GEO.lathe([[0, 0], [0.016, 0], [0.016, 0.092], [0.013, 0.098], [0.005, 0.094], [0, 0.093]], 14));
  const waxIM = new T.InstancedMesh(waxG, MAT.wax({ color: th.wax }), N * BADGES); waxIM.castShadow = true; world.add(waxIM);
  const trayG = keepG(GEO.roundedBox(1, 0.012, 0.05, 0.005, 2)); const trayIM = new T.InstancedMesh(trayG, brass, N); world.add(trayIM);
  const candles = [];
  for (let p = 0; p < N; p++) {
    candles[p] = [];
    for (let k = 0; k < BADGES; k++) { const c = FX.candle({ height: 0.098, body: false, light: false, color: '#ffb14a', seed: p * 7 + k }); c.scale.setScalar(0.78); world.add(c); candles[p].push(c); }
  }

  // ── 牌（所有蓋著的牌用一個 InstancedMesh） ──
  const CAP = 120;
  const deckIM = new T.InstancedMesh(cardGeo, [backMat, plainMat, edgeMat], CAP);
  deckIM.frustumCulled = false; deckIM.receiveShadow = true; deckIM.castShadow = false; world.add(deckIM);
  const dum = new T.Object3D(), ZERO = new T.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < CAP; i++) deckIM.setMatrixAt(i, ZERO);
  deckIM.instanceMatrix.needsUpdate = true;
  const free = []; for (let i = CAP - 1; i >= 0; i--) free.push(i);
  const hands = new Array(N).fill(0).map(() => []);       // 每個人的手牌（record）
  let pile = [];                                          // [{ p, recs }]（一手一組）
  let revealed = [];                                      // 翻開的 Mesh
  let dirty = false;
  function rec() { const i = free.pop(); if (i == null) return null; return { i, pos: new T.Vector3(), quat: new T.Quaternion(), s: 1 }; }
  function write(r) { dum.position.copy(r.pos); dum.quaternion.copy(r.quat); dum.scale.setScalar(r.s); dum.updateMatrix(); deckIM.setMatrixAt(r.i, r.s <= 0.0001 ? ZERO : dum.matrix); dirty = true; }
  function drop(r) { deckIM.setMatrixAt(r.i, ZERO); dirty = true; free.push(r.i); }
  // 動畫：任何有 pos／quat／s（或 Object3D）的東西
  const qTmp = new T.Quaternion();
  function moveTo(o, to, ms, op) {
    op = op || {};
    const isObj = !!o.isObject3D, pos0 = (isObj ? o.position : o.pos).clone(), q0 = (isObj ? o.quaternion : o.quat).clone(), s0 = isObj ? o.scale.x : o.s;
    const pos1 = to.pos || pos0, q1 = to.quat || q0, s1 = to.s == null ? s0 : to.s, arc = op.arc || 0;
    const h = { e: 0 };
    const apply = () => {
      const e = h.e, P = isObj ? o.position : o.pos;
      P.copy(pos0).lerp(pos1, e); P.y += Math.sin(e * PI) * arc;
      qTmp.copy(q0).slerp(q1, e); (isObj ? o.quaternion : o.quat).copy(qTmp);
      const s = lerp(s0, s1, e); if (isObj) o.scale.setScalar(s); else { o.s = s; write(o); }
    };
    return new Promise((res) => { AN.tween(h, { e: 1 }, ms, { ease: op.ease || 'outExpo', delay: op.delay || 0, onUpdate: apply }).then(() => { h.e = 1; apply(); res(); }); });
  }
  const flatQ = (yaw) => new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), yaw);
  // 手牌的位置：座位前面一把扇形
  function handPose(p, j, n) {
    if (p === 0) return { pos: new T.Vector3((j - (n - 1) / 2) * 0.09, TOP + 0.55, RIM_R + 0.55), quat: flatQ(0), s: 0 };
    const d = dirOf(p), t = tanOf(p), off = (j - (n - 1) / 2) * 0.05;
    const pos = d.clone().multiplyScalar(0.79).addScaledVector(t, off); pos.y = TOP + 0.003 + j * CT * 1.05;
    const yaw = -ang[p] + PI / 2 + PI + (j - (n - 1) / 2) * 0.12;
    return { pos, quat: flatQ(yaw), s: 1 };
  }
  function layHands(p, ms) {
    const L = hands[p], n = L.length;
    return Promise.all(L.map((r, j) => { const P = handPose(p, j, n); return ms ? moveTo(r, P, ms) : (r.pos.copy(P.pos), r.quat.copy(P.quat), r.s = P.s, write(r), Promise.resolve()); }));
  }
  let pileH = 0;
  const rand = U.rng(7 + N * 13);
  function pilePose() {
    const a = rand() * TAU, r = Math.sqrt(rand()) * 0.06;
    pileH += CT * 1.08;
    return { pos: new T.Vector3(Math.cos(a) * r, ALTAR_Y + pileH, Math.sin(a) * r), quat: flatQ(rand() * TAU), s: 1 };
  }

  // ── 擺位（換方向時重排） ──
  function place() {
    for (let p = 0; p < N; p++) {
      const d = dirOf(p), yaw = Math.atan2(-d.x, -d.z);
      if (p > 0) {
        dum.position.copy(d).multiplyScalar(SEAT_R + 0.02); dum.position.y = 0; dum.rotation.set(0, yaw, 0); dum.scale.setScalar(1); dum.updateMatrix();
        chairWood.setMatrixAt(p - 1, dum.matrix); chairSoft.setMatrixAt(p - 1, dum.matrix);
        const f = figs[p]; f.position.copy(d).multiplyScalar(SEAT_R); f.position.y = SEAT_Y; f.rotation.set(0, yaw, 0);
      }
      // 燭火：桌緣上，切線方向排開
      const t = tanOf(p), base = d.clone().multiplyScalar(1.093);
      for (let k = 0; k < BADGES; k++) {
        const off = (k - (BADGES - 1) / 2) * 0.046, pos = base.clone().addScaledVector(t, off); pos.y = RIM_Y + 0.006;
        candles[p][k].position.copy(pos);
        dum.position.copy(pos); dum.rotation.set(0, 0, 0); dum.scale.setScalar(0.78); dum.updateMatrix(); waxIM.setMatrixAt(p * BADGES + k, dum.matrix);
      }
      dum.position.copy(base); dum.position.y = RIM_Y + 0.004; dum.rotation.set(0, yaw, 0); dum.scale.set(BADGES * 0.046 + 0.03, 1, 1); dum.updateMatrix(); trayIM.setMatrixAt(p, dum.matrix);
      layHands(p, 0);
    }
    chairWood.count = chairSoft.count = N - 1;
    chairWood.instanceMatrix.needsUpdate = chairSoft.instanceMatrix.needsUpdate = waxIM.instanceMatrix.needsUpdate = trayIM.instanceMatrix.needsUpdate = true;
    chairWood.computeBoundingSphere(); chairSoft.computeBoundingSphere(); waxIM.computeBoundingSphere(); trayIM.computeBoundingSphere();
    turnArc.rotation.y = -ang[curTurn < 0 ? 0 : curTurn];
  }

  // ── 鏡頭 ──
  function homePose() {
    const w = host.clientWidth || 1, h = host.clientHeight || 1, asp = w / h;
    const fov = asp < 0.75 ? 50 : asp < 1.1 ? 46 : 40, el = asp < 0.75 ? 0.98 : asp < 1.1 ? 0.86 : 0.64;
    // 兩側的半身像（含頭上的名牌）都要留在畫面裡；直式畫面再多留一點邊
    const edge = asp < 0.75 ? 0.5 : asp < 1.1 ? 0.42 : 0.34;
    let half = 0; for (let p = 1; p < N; p++) half = Math.max(half, Math.abs(Math.cos(ang[p])) * SEAT_R + edge);
    half = Math.max(half, RIM_R + 0.08);
    const tanH = Math.tan(fov * D2R / 2) * asp, dist = clamp(half / tanH * 1.06, 3.1, 9.5);
    // 直式畫面：看向桌子偏遠的一側，牌桌和對面的客人往畫面中間移，近處的桌緣交給下方的手牌區
    const look = new T.Vector3(0, TOP + 0.2, asp < 0.75 ? -0.52 : asp < 1.1 ? -0.3 : -0.16);
    return { pos: [0, look.y + Math.sin(el) * dist, look.z + Math.cos(el) * dist], look: look.toArray(), fov };
  }
  function focusPose(p) {
    const asp = (host.clientWidth || 1) / (host.clientHeight || 1), k = clamp(1.25 / asp, 1, 1.75);
    if (p === 0) return { pos: [0, TOP + 1.2 * k, 0.75 + 1.05 * k], look: [0, TOP + 0.05, 0.75], fov: 44 };   // 自己：看清楚桌緣上自己的燭火
    const d = dirOf(p);
    const look = d.clone().multiplyScalar(0.62); look.y = TOP + 0.42;
    const pos = d.clone().multiplyScalar(-1.18 * k); pos.y = TOP + 1.02 * k + 0.2;
    return { pos: pos.toArray(), look: look.toArray(), fov: 42 };
  }
  let userMoved = false, camBusy = false;
  rig.on('start', () => { if (!camBusy) userMoved = true; });
  function shot(pose, ms) { camBusy = true; return rig.flyTo(pose, ms == null ? 1000 : ms).then(() => { camBusy = false; }, () => { camBusy = false; }); }
  rig.set({ minDist: 1.6, maxDist: 10, minPolar: 0.2, maxPolar: 1.38, minAzimuth: -Infinity, maxAzimuth: Infinity, rotate: true, zoom: true, pan: false });

  // ── 每幀：版面事件、慢裝置偵測、浮在上方的天體 ──
  let lastCam = '', clk = 0, slowT = 0, slowAcc = 0, slowN = 0, slowStep = 0;
  stage.add((dt) => {
    clk += dt;
    if (dirty) { deckIM.instanceMatrix.needsUpdate = true; dirty = false; }
    if (glyph.visible) { glyph.quaternion.copy(cam.quaternion); glyphPl.rotation.z = Math.sin(clk * 0.6) * 0.08; rays.rotation.z -= dt * 0.25; glyph.position.y = glyphBase + Math.sin(clk * 1.3) * 0.012; }
    const e = cam.matrixWorld.elements, sig = (e[12] * 1000 | 0) + ',' + (e[13] * 1000 | 0) + ',' + (e[14] * 1000 | 0) + ',' + (e[8] * 1000 | 0) + ',' + (e[10] * 1000 | 0) + ',' + (host.clientWidth | 0) + 'x' + (host.clientHeight | 0);
    if (sig !== lastCam) { lastCam = sig; emit('layout'); }
    // 慢：先降解析度，再關陰影，最後告訴呼叫端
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
  let glyphBase = TOP + 0.4;
  stage.on('quality', applyPR);
  stage.on('resize', () => { applyPR(); if (seatAngles()) place(); if (!userMoved && !camBusy) rig.jump(homePose()); if (shown) try { stage.render(); } catch (e) { /* 略過 */ } });
  stage.on('tap', (ev) => {
    const hit = ev.pick(figs.filter(Boolean)); if (!hit) return;
    let o = hit.object; while (o && o.userData.seat == null) o = o.parent;
    if (o) emit('pick', o.userData.seat);
  });

  // ── 狀態 ──
  let curTurn = -1, target = 'sun', shown = false;
  place();
  rig.jump(homePose());
  applyPR();

  const ready = (async () => {
    await W3D.preload(['walnut', 'darkWood', 'velvet', 'brass', 'wax', 'plaster'].filter((k) => MAT[k]), () => {}).catch(() => {});
    if (dead) throw new Error('disposed');
    stage.start();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    if (dead) throw new Error('disposed');
    stage.canvas.style.opacity = '1'; shown = true;
    return true;
  })();
  ready.catch(() => { /* 呼叫端處理 */ });

  /* ───────── 動作 ───────── */
  function setTarget(k, intro) {
    target = k; const col = new T.Color(SYMC[k]);
    glyphMat.map = glyphTex[k]; glyphMat.needsUpdate = true;
    Object.keys(symPlanes).forEach((s) => AN.tween(symPlanes[s].material, { opacity: s === k ? 0.95 : 0.08 }, 700));
    ringMat.color.copy(col); AN.tween(ringMat, { opacity: 0.55 }, 700);
    tgtLight.color.copy(col);
    glyph.visible = true;
    if (!intro) { glyphBase = TOP + 0.4; glyph.scale.setScalar(0.62); glyphMat.opacity = 0.9; raysMat.opacity = k === 'sun' ? 0.25 : 0; tgtLight.intensity = 1.2; return Promise.resolve(); }
    glyph.scale.setScalar(0.01); glyphMat.opacity = 0; glyphBase = TOP + 0.62; raysMat.opacity = 0;
    const tl = [];
    tl.push(AN.tween(glyph.scale, 1.9, 900, { ease: 'outBack' }), AN.tween(glyphMat, { opacity: 1 }, 500), AN.tween(tgtLight, { intensity: 4.5 }, 600));
    if (k === 'sun') { tl.push(AN.tween(raysMat, { opacity: 0.85 }, 700)); AN.tween(warm.color, '#ffd08a', 700); }
    if (k === 'moon') mist(col);
    if (k === 'star') starfall(col);
    return Promise.all(tl).then(() => new Promise((r) => AN.tween({}, {}, 0, { delay: 700, onDone: r }))).then(() => {
      glyphBase = TOP + 0.4;
      AN.tween(raysMat, { opacity: k === 'sun' ? 0.25 : 0 }, 800); AN.tween(warm.color, th.warm[0], 900); AN.tween(tgtLight, { intensity: 1.2 }, 900);
      return AN.tween(glyph.scale, 0.62, 800, { ease: 'inOut' });
    });
  }
  // 月：銀藍色的霧在桌面上散開
  const puffTex = keepT(new T.CanvasTexture(softDot('#ffffff', 0.25))); puffTex.colorSpace = T.SRGBColorSpace;
  function mist(col) {
    for (let i = 0; i < 7; i++) {
      const m = new T.SpriteMaterial({ map: puffTex, color: col.clone().lerp(new T.Color('#ffffff'), 0.3), transparent: true, opacity: 0, depthWrite: false });
      const s = new T.Sprite(m), a = i / 7 * TAU; s.position.set(Math.cos(a) * 0.1, TOP + 0.12, Math.sin(a) * 0.1); s.scale.setScalar(0.3); world.add(s);
      const to = new T.Vector3(Math.cos(a) * 1.05, TOP + 0.22, Math.sin(a) * 1.05);
      AN.tween(s.position, to.toArray(), 2600, { ease: 'outCubic' }); AN.tween(s.scale, 1.5, 2600, { ease: 'outCubic' });
      AN.tween(m, { opacity: 0.34 }, 700).then(() => AN.tween(m, { opacity: 0 }, 1900, { ease: 'inOut' })).then(() => { world.remove(s); m.dispose(); });
    }
  }
  // 星：紫色星塵＋連起來的星座線
  function starfall(col) {
    const d = FX.dust(90, 1.0, { color: '#' + col.getHexString(), size: 0.03, opacity: 0, speed: 1.4, fixed: true }); d.position.set(0, TOP + 0.55, 0); world.add(d);
    const u = d.material.uniforms.uK;
    AN.tween(u, { value: 0.95 }, 600).then(() => AN.tween(u, { value: 0 }, 1800, { delay: 900 })).then(() => { world.remove(d); d.geometry.dispose(); d.material.dispose(); });
    const pts = [], r = U.rng(Math.floor(clk * 1000) + 3); for (let i = 0; i < 8; i++) pts.push(new T.Vector3((r() - 0.5) * 1.3, TOP + 0.5 + r() * 0.35, (r() - 0.5) * 1.0));
    const segs = []; for (let i = 0; i < pts.length - 1; i++) segs.push(pts[i], pts[i + 1]);
    const lg = new T.BufferGeometry().setFromPoints(segs), lm = new T.LineBasicMaterial({ color: col, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false });
    const lines = new T.LineSegments(lg, lm); world.add(lines); lg.setDrawRange(0, 0);
    const h = { n: 0 };
    AN.tween(lm, { opacity: 0.8 }, 300);
    AN.tween(h, { n: segs.length }, 1100, { ease: 'linear', onUpdate: () => lg.setDrawRange(0, Math.floor(h.n / 2) * 2) }).then(() => AN.tween(lm, { opacity: 0 }, 1200, { delay: 500 })).then(() => { world.remove(lines); lg.dispose(); lm.dispose(); });
  }

  function hands_(counts) {
    for (let p = 0; p < N; p++) {
      const want = Math.max(0, (counts && counts[p]) | 0), L = hands[p];
      while (L.length > want) drop(L.pop());
      while (L.length < want) { const r = rec(); if (!r) break; L.push(r); }
      layHands(p, 0);
    }
  }
  function deal(counts, from) {
    const order = []; const start = from | 0;
    const max = Math.max.apply(null, counts.concat([0]));
    for (let j = 0; j < max; j++) for (let q = 0; q < N; q++) { const p = (start + q) % N; if ((counts[p] | 0) > j) order.push(p); }
    const jobs = [];
    order.forEach((p, i) => {
      const r = rec(); if (!r) return;
      r.pos.set(0, TOP + 0.06, 0); r.quat.copy(flatQ(rand() * TAU)); r.s = 1; write(r);
      hands[p].push(r);
      const n = counts[p] | 0, j = hands[p].length - 1, P = handPose(p, j, n);
      jobs.push(moveTo(r, p === 0 ? { pos: P.pos, quat: P.quat, s: 0.4 } : P, 460, { delay: i * 55, arc: 0.12, ease: 'outCubic' }).then(() => { if (p === 0) { r.s = 0; write(r); } }));
    });
    return Promise.all(jobs);
  }
  function play(p, n) {
    const L = hands[p], take = L.splice(Math.max(0, L.length - n), n);
    while (take.length < n) { const r = rec(); if (!r) break; const P = handPose(p, 0, 1); r.pos.copy(P.pos); r.quat.copy(P.quat); r.s = P.s; write(r); take.push(r); }
    const group = { p, recs: take }; pile.push(group);
    const jobs = take.map((r, i) => {
      if (p === 0) { const st = handPose(0, i, n); r.pos.copy(st.pos); r.quat.copy(st.quat); r.s = 1; write(r); }
      return moveTo(r, pilePose(), 520, { delay: i * 90, arc: 0.16, ease: 'outCubic' });
    });
    if (L.length) jobs.push(layHands(p, 320));
    return Promise.all(jobs);
  }
  function reveal(info, onFlip) {
    const grp = pile.length ? pile[pile.length - 1] : null;
    const kinds = (info && info.cards) || [], tgt = (info && info.target) || target;
    rig.lock(true);
    figs.forEach((f) => { if (f) f.lookAt(new T.Vector3(0, TOP + 0.3, 0)); });
    const rp = info ? info.p : 0, kk = clamp(1.25 / ((host.clientWidth || 1) / (host.clientHeight || 1)), 1, 1.75);
    // 揭開自己的牌：鏡頭從自己身後看向桌心（立起來的牌在畫面中央）；別人的牌：看向那個人
    const pose = rp === 0 ? { pos: [0, TOP + 1.35 * kk, 1.25 * kk], look: [0, TOP + 0.1, 0.1], fov: 44 } : focusPose(rp);
    const camPos = new T.Vector3().fromArray(pose.pos);
    return shot(pose, 900).then(() => {
      const toCam = camPos.clone().sub(new T.Vector3(0, TOP, 0)); toCam.y = 0; toCam.normalize();
      const right = new T.Vector3(0, 1, 0).cross(toCam).normalize().negate();
      // 翻開的牌立在被揭穿的人胸前、放大一點，畫面正中央看得清楚（不會掉到下方手牌區後面）
      const RS = 1.6, center = toCam.clone().multiplyScalar(0.04); center.y = TOP + 0.4;
      const meshes = kinds.map((k, i) => {
        const r = grp && grp.recs[i];
        const m = new T.Mesh(cardGeo, [backMat, faceMat[k] || faceMat.sun, edgeMat]); m.castShadow = true;
        if (r) { m.position.copy(r.pos); m.quaternion.copy(r.quat); drop(r); } else { m.position.set(0, ALTAR_Y + pileH, 0); }
        world.add(m); return m;
      });
      if (grp) { pile.pop(); }
      revealed = meshes;
      const n = meshes.length, stand = [];
      const rise = meshes.map((m, i) => {
        const pos = center.clone().addScaledVector(right, (i - (n - 1) / 2) * 0.155 * RS);
        const d = camPos.clone().sub(pos).normalize(), up = new T.Vector3(0, 1, 0), zAxis = up.clone().addScaledVector(d, -up.dot(d)).normalize().negate();
        const xAxis = new T.Vector3().crossVectors(d, zAxis).normalize();
        const q = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(xAxis, d, zAxis));
        stand.push(q);
        m.userData.rs = RS;
        return moveTo(m, { pos, quat: q, s: RS }, 620, { delay: i * 90, ease: 'outCubic' });
      });
      return Promise.all(rise).then(() => {
        let chain = Promise.resolve();
        meshes.forEach((m, i) => {
          chain = chain.then(() => {
            const h = { a: 0 }, ax = new T.Vector3(0, 0, 1);
            if (onFlip) try { onFlip(i, kinds[i], 'start'); } catch (e) { /* 略過 */ }
            return new Promise((res) => AN.tween(h, { a: PI }, 420, { ease: 'inOut', onUpdate: () => { m.quaternion.copy(stand[i]).multiply(qTmp.setFromAxisAngle(ax, h.a)); m.position.y = center.y + Math.sin(h.a) * 0.04; } }).then(res))
              .then(() => {
                if (onFlip) try { onFlip(i, kinds[i], 'done'); } catch (e) { /* 略過 */ }
                if (kinds[i] === 'ill' && asMat[tgt]) return morph(m, tgt, stand[i]);
                return null;
              })
              .then(() => new Promise((r) => AN.tween({}, {}, 0, { delay: 260, onDone: r })));
          });
        });
        return chain;
      });
    });
  }
  // 幻象：扭轉一圈變成指定天體
  function morph(m, tgt, q0) {
    const h = { a: 0 }, ax = new T.Vector3(0, 1, 0), flipQ = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), PI);
    const flash = FX.halo('#bff8f0', 0.5, 0); flash.position.copy(m.position); world.add(flash);
    AN.tween(flash.material, { opacity: 0.9 }, 220).then(() => AN.tween(flash.material, { opacity: 0 }, 600)).then(() => { world.remove(flash); flash.material.dispose(); });
    let swapped = false;
    return new Promise((res) => AN.tween(h, { a: TAU }, 760, { ease: 'inOut', onUpdate: () => {
      m.quaternion.copy(q0).multiply(flipQ).multiply(qTmp.setFromAxisAngle(ax, h.a));
      const b = m.userData.rs || 1, sc = 1 + Math.sin(h.a / 2) * 0.18; m.scale.set(b * sc, b, b * sc);
      if (!swapped && h.a > PI) { swapped = true; m.material = [backMat, asMat[tgt], edgeMat]; }
    } }).then(() => { m.scale.setScalar(m.userData.rs || 1); res(); }));
  }
  function verdict(lie) {
    const col = new T.Color(lie ? '#ff3a3a' : '#dfe9ff');
    const old = tgtLight.color.clone();
    tgtLight.color.copy(col); AN.tween(tgtLight, { intensity: 7 }, 120).then(() => AN.tween(tgtLight, { intensity: 1.2 }, 1100)).then(() => AN.tween(tgtLight.color, '#' + old.getHexString(), 400));
    if (lie) rig.shake(0.035, 420);
  }
  function settle() {
    const ms = revealed;
    revealed = [];
    const flipQ = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), PI);
    const jobs = ms.map((m, i) => { const P = pilePose(); const q = P.quat.clone().multiply(flipQ); m.userData.rs = 1; return moveTo(m, { pos: P.pos, quat: q, s: 1 }, 520, { delay: i * 70, ease: 'outCubic' }); });
    pile.push({ p: -1, open: ms });
    rig.lock(false);
    figs.forEach((f) => { if (f) f.lookAt(null); });
    return Promise.all(jobs);
  }
  function smoke(pos, big) {
    const n = big ? 6 : 3;
    for (let i = 0; i < n; i++) {
      const m = new T.SpriteMaterial({ map: puffTex, color: '#8f8a86', transparent: true, opacity: 0, depthWrite: false });
      const s = new T.Sprite(m); s.position.copy(pos); s.position.y += 0.06; s.scale.setScalar(big ? 0.08 : 0.04); world.add(s);
      const to = s.position.clone(); to.y += (big ? 0.7 : 0.32) + i * 0.05; to.x += (Math.random() - 0.5) * 0.12; to.z += (Math.random() - 0.5) * 0.12;
      AN.tween(m, { opacity: big ? 0.38 : 0.45 }, 200, { delay: i * 140 }).then(() => AN.tween(m, { opacity: 0 }, 1500, { ease: 'inOut' })).then(() => { world.remove(s); m.dispose(); });
      AN.tween(s.position, to.toArray(), 1700, { delay: i * 140, ease: 'outCubic' }); AN.tween(s.scale, big ? 0.55 : 0.22, 1700, { delay: i * 140, ease: 'outCubic' });
    }
  }
  function badge(p, left) {
    const L = candles[p] || [], jobs = [];
    L.forEach((c, k) => {
      if (k >= left && c.lit) {
        c.setLit(false, 900); smoke(c.position, false);
        jobs.push(new Promise((r) => AN.tween({}, {}, 0, { delay: 1000, onDone: r })));
      }
    });
    return Promise.all(jobs);
  }
  function badges(list) { (list || []).forEach((n, p) => { (candles[p] || []).forEach((c, k) => { c.setLit(k < n, 0); }); }); }
  function out(p, style) {
    const f = figs[p], jobs = [];
    const at = headOf(p);
    if (style === 'mask' && masks[p] && f) {
      const m = masks[p]; m.updateMatrixWorld(true);
      const parts = halves.map((g, i) => { const h = new T.Mesh(g, maskMat); h.castShadow = true; m.matrixWorld.decompose(h.position, h.quaternion, h.scale); world.add(h); return { h, i }; });
      m.visible = false;
      parts.forEach((o) => {
        const d = dirOf(p), side = (o.i ? 1 : -1);
        const to = d.clone().multiplyScalar(0.86).addScaledVector(tanOf(p), side * 0.09); to.y = TOP + 0.01;
        const q = new T.Quaternion().setFromEuler(new T.Euler(-PI / 2 + (Math.random() - 0.5) * 0.4, Math.random() * TAU, (Math.random() - 0.5) * 0.3));
        jobs.push(moveTo(o.h, { pos: o.h.position.clone().add(new T.Vector3(0, 0.04, 0)).addScaledVector(tanOf(p), side * 0.05) }, 160).then(() => moveTo(o.h, { pos: to, quat: q }, 640, { ease: 'in' })));
      });
    } else if (style === 'crystal' && f) {
      f.traverse((o) => {
        if (!o.isMesh || !o.material || o.material.blending === T.AdditiveBlending) return;
        const mm = new T.MeshStandardMaterial({ color: '#bfe6ff', emissive: new T.Color('#5fb8ff'), emissiveIntensity: 0.0, roughness: 0.12, metalness: 0.2, transparent: true, opacity: 1 });
        ownMat.push(mm); o.material = mm;
        AN.tween(mm, { emissiveIntensity: 0.6, opacity: 0.4 }, 1600, { ease: 'inOut' });
      });
      const d = FX.dust(70, 0.45, { color: '#bfe6ff', size: 0.025, opacity: 0, speed: 1.6, fixed: true }); d.position.copy(at).y -= 0.25; world.add(d);
      const u = d.material.uniforms.uK; AN.tween(u, { value: 0.9 }, 500).then(() => AN.tween(u, { value: 0 }, 1600, { delay: 600 })).then(() => { world.remove(d); d.geometry.dispose(); d.material.dispose(); });
      jobs.push(new Promise((r) => AN.tween({}, {}, 0, { delay: 1700, onDone: r })));
    } else {
      smoke(at.clone().setY(TOP + 0.4), true);
      jobs.push(new Promise((r) => AN.tween({}, {}, 0, { delay: 1300, onDone: r })));
    }
    if (f) { f.setState('away'); }
    (candles[p] || []).forEach((c) => c.setLit(false, 600));
    return Promise.all(jobs);
  }
  function clear() {
    const jobs = [];
    pile.forEach((g) => {
      (g.recs || []).forEach((r, i) => { jobs.push(moveTo(r, { pos: new T.Vector3(0, ALTAR_Y, 0), s: 0 }, 520, { delay: i * 20, ease: 'in' }).then(() => drop(r))); });
      (g.open || []).forEach((m) => { jobs.push(moveTo(m, { pos: new T.Vector3(0, ALTAR_Y, 0), s: 0.001 }, 520, { ease: 'in' }).then(() => { world.remove(m); })); });
    });
    revealed.forEach((m) => { jobs.push(moveTo(m, { pos: new T.Vector3(0, ALTAR_Y, 0), s: 0.001 }, 520, { ease: 'in' }).then(() => { world.remove(m); })); });
    revealed = [];
    hands.forEach((L, p) => { L.splice(0).forEach((r) => { jobs.push(moveTo(r, { pos: new T.Vector3(0, ALTAR_Y, 0), s: 0 }, 460, { ease: 'in' }).then(() => drop(r))); }); void p; });
    pile = []; pileH = 0;
    return Promise.all(jobs);
  }
  function turn(p) {
    curTurn = p;
    if (p < 0) { AN.tween(arcMat, { opacity: 0 }, 400); AN.tween(spot, { intensity: 0 }, 500); return; }
    const want = -ang[p]; let cur = turnArc.rotation.y; while (want - cur > PI) cur += TAU; while (want - cur < -PI) cur -= TAU; turnArc.rotation.y = cur;
    AN.tween(turnArc.rotation, { y: want }, 650, { ease: 'inOut' }); AN.tween(arcMat, { opacity: 0.85 }, 400);
    const at = headOf(p); at.y = p ? SEAT_Y + 0.6 : TOP;
    AN.tween(spot.target.position, at.toArray(), 700, { ease: 'inOut', onUpdate: () => spot.target.updateMatrixWorld() });
    if (!lowQ()) AN.tween(spot, { intensity: p === 0 ? 18 : 30 }, 500);
    const look = headOf(p);
    figs.forEach((f, i) => { if (f && i !== p && f.state !== 'away') f.lookAt(look); });
  }
  function mood(p, m) {
    const f = figs[p]; if (!f || f.state === 'away') return;
    const map = { think: 'think', speak: 'speak', listen: 'listen', idle: 'idle', nod: 'nod', away: 'away' };
    if (map[m]) f.setState(map[m]);
  }
  function react(p, kind) {
    const f = figs[p]; if (!f) return;
    const y0 = SEAT_Y;
    if (kind === 'jolt') AN.tween(f.position, { y: y0 + 0.035 }, 110, { ease: 'outCubic' }).then(() => AN.tween(f.position, { y: y0 }, 380, { ease: 'outBack' }));
    else if (kind === 'sink') AN.tween(f.position, { y: y0 - 0.03 }, 500, { ease: 'inOut' }).then(() => AN.tween(f.position, { y: y0 }, 900, { ease: 'inOut', delay: 400 }));
    else if (kind === 'rise') AN.tween(f.scale, 1.05, 260, { ease: 'outCubic' }).then(() => AN.tween(f.scale, 1, 600, { ease: 'inOut' }));
  }
  function home(ms) { userMoved = false; rig.lock(false); return shot(homePose(), ms == null ? 900 : ms); }
  function focus(p) { return shot(focusPose(p), 900); }
  function win(p) {
    const at = headOf(p);
    const gold = FX.dust(140, 0.7, { color: '#ffd77a', size: 0.03, opacity: 0, speed: 1.2, fixed: true }); gold.position.copy(at).y -= 0.1; if (p === 0) gold.position.set(0, TOP + 0.5, 0.5); world.add(gold);
    const u = gold.material.uniforms.uK; AN.tween(u, { value: 1 }, 700);
    spot.color.set('#ffd98a'); spot.angle = 0.26;
    spot.target.position.copy(at).setY(p ? SEAT_Y + 0.5 : TOP); spot.target.updateMatrixWorld();
    AN.tween(spot, { intensity: 60 }, 800); AN.tween(arcMat, { opacity: 0 }, 400);
    AN.tween(fill, { intensity: th.fill[2] * 0.5 }, 900);
    if (figs[p]) { figs[p].setState('speak'); figs.forEach((f, i) => { if (f && i !== p && f.state !== 'away') f.lookAt(at); }); }
    const pose = p === 0 ? { pos: [0, TOP + 2.4, 1.7], look: [0, TOP, 0.1], fov: 44 } : (() => { const d = dirOf(p); const pos = d.clone().multiplyScalar(-0.2); pos.y = TOP + 0.95; const look = d.clone().multiplyScalar(SEAT_R); look.y = SEAT_Y + 0.82; return { pos: pos.toArray(), look: look.toArray(), fov: 40 }; })();
    return shot(pose, 1300);
  }
  function layout() {
    const seats = [];
    for (let p = 0; p < N; p++) {
      if (p === 0) { const c = candles[0][0]; const pos = c ? c.position.clone() : new T.Vector3(0, TOP, RIM_R); pos.x = 0; seats.push(Object.assign({ me: true }, stage.toScreen(pos))); continue; }
      // 在鏡頭前方、左右沒有離太遠就顯示（超出上緣時由介面把名牌往下夾住，不要整個消失）
      const w = headOf(p).add(new T.Vector3(0, 0.2, 0)), q = stage.toScreen(w), pv = w.project(stage.camera);
      q.visible = pv.z > -1 && pv.z < 1 && Math.abs(pv.x) < 1.25 && pv.y > -1.05 && pv.y < 2.2;
      seats.push(q);
    }
    return { seats, pile: stage.toScreen(new T.Vector3(0, TOP + 0.14, 0)), w: host.clientWidth, h: host.clientHeight };
  }

  return {
    ready, stage,
    get userMoved() { return userMoved; },
    setTarget, deal, hands: hands_, play, reveal, verdict, settle, badge, badges, out, clear, turn, mood, react, focus, home, win, layout,
    on(t, cb) { if (!listeners[t]) return () => {}; listeners[t].add(cb); return () => listeners[t].delete(cb); },
    pause(on) { stage.timeScale = on ? 0 : 1; },
    resize() { stage.resize(); },
    stats() { const s = stage.stats; return { calls: s.calls, triangles: s.triangles, fps: s.fps, tier: W3D.Q.tier, pr: stage.renderer.getPixelRatio() }; },
    dispose() {
      if (dead) return; dead = true;
      [...candles.flat(), ...candelabras].forEach((c) => c.traverse && c.traverse((o) => { if (o.userData && o.userData.dispose) try { o.userData.dispose(); } catch (e) { /* 略過 */ } }));
      try { stage.dispose(); } catch (e) { /* 略過 */ }
      own.forEach((t) => { try { t.dispose(); } catch (e) { /* 略過 */ } });
      ownGeo.forEach((g) => { try { g.dispose(); } catch (e) { /* 略過 */ } });
      ownMat.forEach((m) => { try { m.dispose(); } catch (e) { /* 略過 */ } });
      Object.keys(listeners).forEach((k) => listeners[k].clear());
    }
  };
}

const LM3D = { mount, get supported() { return W3D.supported; }, THEMES: Object.keys(THEMES) };
if (typeof window !== 'undefined') window.LM3D = LM3D;
export default LM3D;

/* 餘溫・桌遊俱樂部 — 「餘燼接龍」的 3D 牌桌（os/bg-games/cards-view.js，ES module）
 * 由 emberline.js 的 mountTable 用 import() 延遲載入：mount(container, port, ctx) → ctl
 * 只拿 port：自己的手牌來自 port.observe().private；別人只有張數（畫成牌背，連 id 都沒有）。
 *   圓形絨布牌桌、對手是壓克力立牌坐在對面，面前一排牌背；桌心左邊牌庫、右邊是「燈」（棄牌堆），外圈一道光環是目前的燈色。
 *   你的手牌是立在桌緣、朝向你的 3D 卡：點一下抬起來（能出的牌本來就微微浮起、不能出的變暗），再點一次打出；換燭／燎原會跳出選色。
 *   打出的牌要等引擎接受（事件回來）才飛到桌心；被拒絕就落回手上並說明原因。
 * 牌面、牌背都是這裡用 canvas 畫的原創設計（四種燈色各有自己的紋章：爐火、葉、霧、薔薇）。
 */
import W3D from '../w3d.js';
import TT from '../w3d-tabletop.js';

const T = W3D.T, A = W3D.anim, M = W3D.mat;
const PI = Math.PI, TAU = PI * 2;
const SERIF = '"Noto Serif TC", "Songti TC", "Source Han Serif TC", "PMingLiU", Georgia, serif';
const LATIN = '"WarmthLatin", "Cormorant Garamond", Georgia, serif';
const HUE = { amber: '#C2843A', moss: '#5F7F55', mist: '#56789A', rose: '#AE5763' };
const HUE_LIGHT = { amber: '#E8B26A', moss: '#9DBB8B', mist: '#9DB8D4', rose: '#DE97A0' };
const ZH = { amber: '琥珀', moss: '苔綠', mist: '霧藍', rose: '薔薇' };
const KIND = { skip: '熄燈', rev: '回風', draw2: '添柴', wild: '換燭', wild4: '燎原' };
const CODE_ZH = { STALE_STATE: '局面剛變了，再看一次。', WRONG_TURN: '還沒輪到你。', ILLEGAL_ACTION: '這張接不上。', UNAUTHORIZED: '你的席位現在交給 AI 託管中。', MATCH_ENDED: '這局已經結束了。', INVALID_PAYLOAD: '這一步的內容不對。', BUDGET_EXCEEDED: '步數到上限了。' };
const CW = 0.2, CH = 0.28;
const keep = (m) => { m.userData.w3dKeep = true; return m; };

// ═══════════════════ 牌面 ═══════════════════
function rr(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
function paper(x, W, H, seed, tone) {
  x.fillStyle = tone || '#F1E9D6'; x.fillRect(0, 0, W, H);
  let s = seed >>> 0 || 7; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 900; i++) { x.fillStyle = 'rgba(90,70,40,' + (r() * 0.05).toFixed(3) + ')'; x.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 2); }
  const g = x.createRadialGradient(W / 2, H * 0.45, H * 0.2, W / 2, H / 2, H * 0.75); g.addColorStop(0, 'rgba(255,250,236,0)'); g.addColorStop(1, 'rgba(120,90,50,.16)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
}
/** 四種紋章：爐火、葉、霧、薔薇。(cx, cy) 中心、s 大小 */
function emblem(x, c, cx, cy, s, col) {
  x.save(); const ga = x.globalAlpha; x.translate(cx, cy); x.fillStyle = col; x.strokeStyle = col; x.lineCap = 'round'; x.lineJoin = 'round';
  if (c === 'amber') {           // 一盞爐火：外焰＋內焰＋燈座
    x.beginPath(); x.moveTo(0, -s); x.bezierCurveTo(s * 0.62, -s * 0.35, s * 0.62, s * 0.32, 0, s * 0.55); x.bezierCurveTo(-s * 0.62, s * 0.32, -s * 0.62, -s * 0.35, 0, -s); x.fill();
    x.globalCompositeOperation = ga < 1 ? 'source-over' : 'destination-out'; if (ga < 1) x.fillStyle = 'rgba(241,233,214,1)'; x.beginPath(); x.moveTo(0, -s * 0.28); x.bezierCurveTo(s * 0.3, 0, s * 0.28, s * 0.3, 0, s * 0.42); x.bezierCurveTo(-s * 0.28, s * 0.3, -s * 0.3, 0, 0, -s * 0.28); x.fill();
    x.globalCompositeOperation = 'source-over'; x.fillStyle = col; x.globalAlpha = ga * 0.55; x.beginPath(); x.moveTo(0, -s * 0.16); x.bezierCurveTo(s * 0.18, s * 0.05, s * 0.16, s * 0.28, 0, s * 0.36); x.bezierCurveTo(-s * 0.16, s * 0.28, -s * 0.18, s * 0.05, 0, -s * 0.16); x.fill(); x.globalAlpha = ga;
    x.lineWidth = s * 0.07; x.beginPath(); x.moveTo(-s * 0.42, s * 0.72); x.lineTo(s * 0.42, s * 0.72); x.stroke();
  } else if (c === 'moss') {     // 一片葉子＋葉脈
    x.rotate(-0.5); x.beginPath(); x.moveTo(0, -s); x.bezierCurveTo(s * 0.7, -s * 0.5, s * 0.7, s * 0.45, 0, s * 0.8); x.bezierCurveTo(-s * 0.7, s * 0.45, -s * 0.7, -s * 0.5, 0, -s); x.fill();
    x.globalCompositeOperation = ga < 1 ? 'source-over' : 'destination-out'; if (ga < 1) x.strokeStyle = 'rgba(241,233,214,1)'; x.lineWidth = s * 0.06; x.beginPath(); x.moveTo(0, -s * 0.8); x.lineTo(0, s * 0.95); x.stroke();
    for (let i = -2; i <= 2; i++) { x.beginPath(); x.moveTo(0, i * s * 0.26); x.lineTo(s * 0.4, i * s * 0.26 - s * 0.24); x.moveTo(0, i * s * 0.26); x.lineTo(-s * 0.4, i * s * 0.26 - s * 0.24); x.stroke(); }
    x.globalCompositeOperation = 'source-over'; x.strokeStyle = col; x.lineWidth = s * 0.07; x.beginPath(); x.moveTo(0, s * 0.75); x.quadraticCurveTo(s * 0.06, s * 1.0, -s * 0.12, s * 1.1); x.stroke();
  } else if (c === 'mist') {     // 窗外的霧：一朵雲＋兩道霧線
    x.beginPath(); x.arc(-s * 0.35, -s * 0.05, s * 0.36, PI * 0.9, PI * 1.95); x.arc(s * 0.08, -s * 0.28, s * 0.46, PI * 1.1, PI * 1.95); x.arc(s * 0.5, 0, s * 0.32, PI * 1.4, PI * 0.45); x.lineTo(-s * 0.68, s * 0.27); x.closePath(); x.fill();
    x.lineWidth = s * 0.1;
    [[0.55, 0.7], [0.82, 0.45]].forEach(([y, k]) => { x.beginPath(); x.moveTo(-s * k, s * y); x.bezierCurveTo(-s * k * 0.4, s * (y - 0.12), s * k * 0.2, s * (y + 0.12), s * k, s * y); x.stroke(); });
  } else if (c === 'rose') {     // 一朵薔薇：層層花瓣
    for (let k = 0; k < 3; k++) { const rad = s * (0.82 - k * 0.26); x.globalAlpha = ga * (0.45 + k * 0.25); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + k * 0.6; x.beginPath(); x.ellipse(Math.cos(a) * rad * 0.42, Math.sin(a) * rad * 0.42, rad * 0.55, rad * 0.4, a, 0, TAU); x.fill(); } }
    x.globalAlpha = ga; x.fillStyle = '#F6EEDD'; x.lineWidth = s * 0.05; x.strokeStyle = '#F6EEDD'; x.beginPath(); x.arc(0, 0, s * 0.16, 0, PI * 1.6); x.stroke();
  }
  x.restore();
}
/** 功能牌的圖：熄燈＝罩上的燈、回風＝兩道回旋的風、添柴＝兩根柴、換燭＝四色燭火、燎原＝一片火 */
function actionGlyph(x, k, cx, cy, s, col, c) {
  x.save(); x.translate(cx, cy); x.strokeStyle = col; x.fillStyle = col; x.lineWidth = s * 0.09; x.lineCap = 'round'; x.lineJoin = 'round';
  if (k === 'skip') { x.beginPath(); x.moveTo(-s * 0.45, s * 0.6); x.lineTo(-s * 0.35, -s * 0.4); x.quadraticCurveTo(0, -s * 0.85, s * 0.35, -s * 0.4); x.lineTo(s * 0.45, s * 0.6); x.closePath(); x.stroke(); x.beginPath(); x.moveTo(-s * 0.75, s * 0.75); x.lineTo(s * 0.75, -s * 0.75); x.stroke(); x.globalAlpha = 0.35; emblem(x, 'amber', 0, s * 0.05, s * 0.32, col); }
  else if (k === 'rev') { for (let d = -1; d <= 1; d += 2) { x.save(); x.rotate(d < 0 ? PI : 0); x.beginPath(); x.arc(0, 0, s * 0.62, PI * 1.08, PI * 1.92); x.stroke(); x.beginPath(); x.moveTo(s * 0.6, -s * 0.38); x.lineTo(s * 0.64, -s * 0.06); x.lineTo(s * 0.36, -s * 0.18); x.stroke(); x.restore(); } }
  else if (k === 'draw2') { [-0.22, 0.22].forEach((o, i) => { x.save(); x.translate(0, s * o); x.rotate(i ? 0.18 : -0.18); rr(x, -s * 0.7, -s * 0.13, s * 1.4, s * 0.26, s * 0.13); x.stroke(); x.beginPath(); x.arc(s * 0.57, 0, s * 0.07, 0, TAU); x.fill(); x.restore(); }); x.font = '700 ' + Math.round(s * 0.62) + 'px ' + LATIN; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('+2', 0, -s * 0.78); }
  else if (k === 'wild' || k === 'wild4') {
    const cs = ['amber', 'moss', 'mist', 'rose'];
    cs.forEach((h, i) => { x.save(); x.rotate(i * PI / 2 + PI / 4); x.fillStyle = HUE_LIGHT[h]; x.beginPath(); x.moveTo(0, -s * 0.12); x.bezierCurveTo(s * 0.3, -s * 0.4, s * 0.22, -s * 0.85, 0, -s * 0.98); x.bezierCurveTo(-s * 0.22, -s * 0.85, -s * 0.3, -s * 0.4, 0, -s * 0.12); x.fill(); x.restore(); });
    x.fillStyle = '#F4E9D0'; x.beginPath(); x.arc(0, 0, s * 0.16, 0, TAU); x.fill();
    if (k === 'wild4') { x.fillStyle = '#F4E9D0'; x.font = '700 ' + Math.round(s * 0.5) + 'px ' + LATIN; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('+4', 0, s * 1.22); }
  }
  void c; x.restore();
}
function faceKey(f) { return 'emb:' + (f.c || 'x') + ':' + f.k + ':' + f.n; }
function faceTex(f) {
  return TT.face.paint(faceKey(f), (x, W, H) => {
    const wild = f.k === 'wild' || f.k === 'wild4', col = wild ? '#C9AE7C' : HUE[f.c];
    if (wild) { x.fillStyle = '#18221E'; x.fillRect(0, 0, W, H); const g = x.createRadialGradient(W / 2, H * 0.46, 10, W / 2, H * 0.46, H * 0.6); g.addColorStop(0, 'rgba(227,204,154,.22)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H); }
    else paper(x, W, H, (f.n + 3) * 977 + f.c.length * 131 + f.k.length * 17);
    // 外框：一圈燈色＋一道細線
    x.lineWidth = 20; x.strokeStyle = col; rr(x, 22, 22, W - 44, H - 44, 30); x.stroke();
    x.lineWidth = 2; x.strokeStyle = wild ? 'rgba(227,204,154,.6)' : 'rgba(60,44,24,.35)'; rr(x, 44, 44, W - 88, H - 88, 18); x.stroke();
    const ink = wild ? '#EFE3C6' : col, label = f.k === 'num' ? String(f.n) : KIND[f.k];
    // 角標
    x.fillStyle = ink; x.textAlign = 'center'; x.textBaseline = 'middle';
    const corner = (tx, ty, rot) => {
      x.save(); x.translate(tx, ty); x.rotate(rot);
      if (f.k === 'num') { x.font = '600 72px ' + SERIF; x.fillText(label, 0, 0); emblem(x, f.c, 0, 62, 20, col); }
      else { x.font = '600 40px ' + SERIF; x.fillText(label[0], 0, -22); x.fillText(label[1], 0, 22); if (!wild) emblem(x, f.c, 0, 78, 16, col); }
      x.restore();
    };
    corner(86, 104, 0); corner(W - 86, H - 104, PI);
    // 中央
    const cx = W / 2, cy = H * 0.5;
    if (f.k === 'num') {
      x.globalAlpha = 0.14; emblem(x, f.c, cx, cy, 170, col); x.globalAlpha = 1;
      x.fillStyle = col; x.font = '500 236px ' + SERIF; x.fillText(String(f.n), cx, cy + 10);
      if (f.n === 6 || f.n === 9) { x.fillRect(cx - 44, cy + 118, 88, 7); }   // 6／9 加底線分辨
    } else {
      x.fillStyle = wild ? 'rgba(227,204,154,.08)' : 'rgba(255,255,255,.35)'; x.beginPath(); x.arc(cx, cy - 30, 148, 0, TAU); x.fill();
      x.strokeStyle = col; x.lineWidth = 2; x.beginPath(); x.arc(cx, cy - 30, 148, 0, TAU); x.stroke();
      if (wild) actionGlyph(x, f.k, cx, cy - 30, 104, col, f.c); else actionGlyph(x, f.k, cx, cy - 30, 96, col, f.c);
      x.fillStyle = ink; x.font = '600 52px ' + SERIF; x.fillText(label, cx, cy + 172);
    }
    x.fillStyle = wild ? 'rgba(227,204,154,.55)' : 'rgba(60,44,24,.45)'; x.font = '500 17px ' + LATIN; x.fillText('E M B E R L I N E', cx, H - 64);
  });
}
function backTex() {
  return TT.face.paint('emb:back', (x, W, H) => {
    const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#1E3129'); g.addColorStop(1, '#122019'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(201,174,124,.85)'; x.lineWidth = 8; rr(x, 24, 24, W - 48, H - 48, 28); x.stroke();
    x.lineWidth = 1.5; rr(x, 42, 42, W - 84, H - 84, 16); x.stroke();
    // 黃銅格紋
    x.save(); rr(x, 46, 46, W - 92, H - 92, 14); x.clip();
    x.strokeStyle = 'rgba(201,174,124,.16)'; x.lineWidth = 1.4;
    for (let i = -H; i < W + H; i += 34) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + H, H); x.stroke(); x.beginPath(); x.moveTo(i, H); x.lineTo(i + H, 0); x.stroke(); }
    x.restore();
    // 中央的燈
    x.fillStyle = '#18221E'; x.beginPath(); x.ellipse(W / 2, H / 2, 128, 170, 0, 0, TAU); x.fill();
    x.strokeStyle = 'rgba(227,204,154,.9)'; x.lineWidth = 3; x.beginPath(); x.ellipse(W / 2, H / 2, 128, 170, 0, 0, TAU); x.stroke();
    emblem(x, 'amber', W / 2, H / 2 - 18, 82, '#E3B56E');
    x.fillStyle = 'rgba(227,204,154,.92)'; x.font = '600 30px ' + SERIF; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('餘燼接龍', W / 2, H / 2 + 108);
    x.font = '500 16px ' + LATIN; x.fillText('E M B E R L I N E', W / 2, H - 76);
  });
}

// ═══════════════════ 牌桌 ═══════════════════
export function mount(container, port, ctx) {
  ctx = ctx || {};
  const reduced = () => !!(ctx.reduced || W3D.reduced);
  let speed = 1, obs = port.observe();
  const me = port.seatId;
  const order = obs.public.order, n = order.length;
  const front = me || order[0];
  const seatName = (id) => { const s = (ctx.seats || []).find((x) => x.seatId === id) || obs.seats.find((x) => x.seatId === id); return s ? s.name : id; };

  const host = document.createElement('div');
  host.className = 'bgp-3d'; host.style.cssText = 'position:absolute;inset:0';
  container.appendChild(host);
  const stage = W3D.stage(host, { fov: 34, near: 0.05, far: 60, bg: '#0b0f0d', shadows: true, controls: { minDist: 1.6, maxDist: 7, minPolar: 0.2, maxPolar: 1.25, pan: false } });
  const sc = stage.scene;
  const table = TT.table({ shape: 'round', radius: 1.18, top: 'felt', color: '#1a3129', rail: 'leather', railColor: '#3b2418', trim: 'brass', wood: 'walnut' });
  sc.add(table, TT.floor({ rug: { radius: 2.3, color: '#2c1d16', border: '#a8895c' } }));
  const lights = TT.lights(stage, { preset: 'parlor', table });
  const top = table.top;
  const L = TT.labels(stage, { className: 'bgp-tags' });

  // 座位：自己（或觀戰時的 s1）在最前面
  const fi = order.indexOf(front);
  // 對手排在後半圈（從畫面左邊到右邊），自己在最前面
  const opp = [];
  for (let j = 0; j < n - 1; j++) {
    // 對手排成收窄的弧（三人 ±33°、四人以上 ±36°），兩側的人不貼著畫面邊緣
    const span = n <= 3 ? 66 : 72, deg = n === 2 ? 270 : 270 - span / 2 + (span / (n - 2)) * j, a = deg * PI / 180, R = 1.2;
    const pos = new T.Vector3(Math.cos(a) * R, 0, Math.sin(a) * R);
    opp.push({ pos, out: pos.clone().normalize() });
  }
  const seatOf = {};
  order.forEach((id, k) => { const j = (k - fi + n) % n; seatOf[id] = j === 0 ? { pos: new T.Vector3(0, 0, 1.3), out: new T.Vector3(0, 0, 1) } : opp[j - 1]; });
  const players = {}, tags = {};
  order.forEach((id) => {
    if (id === front) return;
    const s = seatOf[id], sp = (ctx.seats || []).find((x) => x.seatId === id) || {};
    const person = sp.person || {};
    const p = TT.player({ name: seatName(id), avatar: person.avatar && window.BGAI ? window.BGAI.avatarSrc(person.avatar) : '', color: '#c9ae7c', kind: 'standee', scale: 1.3 });
    p.position.set(s.pos.x, top, s.pos.z); p.face(new T.Vector3(0, top, 1.2));
    sc.add(p); players[id] = p;
    tags[id] = L.add(p, { html: '', cls: 'bgp-tag3d', dy: 6 });
  });

  // 牌庫、燈（棄牌堆）、燈色光環、方向
  const back = backTex();
  const deck = TT.deck({ count: obs.public.deckCount, back, w: CW, h: CH });
  deck.position.set(-0.24, top, 0.02); deck.rotation.y = 0.08; sc.add(deck);
  const pileBase = TT.deck({ count: Math.max(0, obs.public.discardCount - 1), back, w: CW, h: CH });
  pileBase.position.set(0.22, top, 0.02); pileBase.rotation.y = -0.05; sc.add(pileBase);
  const ring = new T.Mesh(new T.TorusGeometry(0.34, 0.009, 10, 72), keep(new T.MeshStandardMaterial({ color: '#C2843A', emissive: '#C2843A', emissiveIntensity: 1.6, roughness: 0.4, metalness: 0.2 })));
  ring.rotation.x = -PI / 2; ring.position.set(0.22, top + 0.004, 0.02); sc.add(ring);
  const glow = new T.Mesh(new T.CircleGeometry(0.42, 48), keep(new T.MeshBasicMaterial({ color: '#C2843A', transparent: true, opacity: 0.16, depthWrite: false, blending: T.AdditiveBlending })));
  glow.visible = false;
  const dirG = new T.Group(); dirG.position.set(0, top + 0.003, 0.02); sc.add(dirG);
  for (let i = 0; i < 3; i++) { const t = TT.token({ shape: 'drop', color: '#c9ae7c', material: 'brass', size: 0.03 }); const a = i / 3 * TAU; t.position.set(Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62); t.rotation.set(PI / 2, 0, -a); dirG.add(t); }

  // 對手的牌背（全部對手共用一個 InstancedMesh）
  const backGeo = W3D.geo.roundedBox(CW, 0.003, CH, 0.012, 2);
  const backMats = [keep(new T.MeshStandardMaterial({ map: back, roughness: 0.6 }))];
  const backs = new T.InstancedMesh(backGeo, backMats[0], 96); backs.castShadow = true; backs.count = 0; backs.frustumCulled = false; sc.add(backs);

  // ───────── 卡牌物件 ─────────
  const myCards = new Map();       // id → TT.card
  let pile = [];                   // 桌心最上面幾張（TT.card）
  const dummy = new T.Object3D();
  function card(face, up) { const c = TT.card({ w: CW, h: CH, front: face ? faceTex(face) : back, back, faceUp: !!up }); c.userData.face = face ? faceKey(face) : ''; c.mesh.material[0].color.set('#cfc5b1'); sc.add(c); return c; }
  function disposeCard(c) { if (!c) return; sc.remove(c); if (c.userData.dispose) c.userData.dispose(); }

  // 版面：手牌掛在鏡頭前面（跟著鏡頭走、永遠正對你），大小以螢幕像素算，手機上讀得清楚
  sc.add(stage.camera);
  const handG = new T.Group(); stage.camera.add(handG);
  const HD = 0.9;
  function handFrame() {
    const w = host.clientWidth || 390, h = host.clientHeight || 760, ins = ctx.insets || { top: 118, bottom: 124 };
    const pxu = (h / 2) / (HD * Math.tan(stage.camera.fov * PI / 360));
    const cardPx = Math.min(150, Math.max(104, h * 0.16));
    const yPx = h - ins.bottom - cardPx * 0.5 - 6;
    const v = new T.Vector3(0, -(yPx / h) * 2 + 1, 0.5).applyMatrix4(stage.camera.projectionMatrixInverse);
    v.multiplyScalar(HD / -v.z);
    return { center: v, k: cardPx / (CH * pxu), pxu, w };
  }
  function handSlots(k) {
    const F = handFrame(), out = [], cw = CW * F.k, maxW = (F.w - 36) / F.pxu;
    const step = k > 1 ? Math.min(cw * 0.82, (maxW - cw) / (k - 1)) : 0, x0 = -step * (k - 1) / 2;
    for (let i = 0; i < k; i++) {
      const t = k > 1 ? i / (k - 1) - 0.5 : 0, x = x0 + step * i;
      const pos = new T.Vector3(F.center.x + x, F.center.y - t * t * cw * 0.5, F.center.z + i * 0.0008);
      out.push({ pos, quat: new T.Quaternion().setFromEuler(new T.Euler(PI / 2 - 0.16, 0, -t * Math.min(0.32, k * 0.035), 'ZXY')), k: F.k, lift: cw * 0.22 });
    }
    return out;
  }
  function fanSlots(id, k) {
    const s = seatOf[id], inward = s.out.clone().multiplyScalar(-1), out = [];
    const c = s.pos.clone().addScaledVector(inward, 0.3), side = new T.Vector3(-inward.z, 0, inward.x), spread = Math.min(0.075, 0.6 / Math.max(1, k));
    const yaw = Math.atan2(inward.x, inward.z);
    for (let i = 0; i < k; i++) { const o = (i - (k - 1) / 2) * spread; const p = c.clone().addScaledVector(side, o); p.y = top + 0.12; out.push({ pos: p, yaw, roll: (i - (k - 1) / 2) * 0.05 }); }
    return out;
  }
  function drawBacks() {
    let k = 0;
    const pub = obs.public;
    order.forEach((id) => {
      if (id === me) return;
      if (pub.revealed) return;
      const cnt = Math.min(pub.handCounts[id] - (flying[id] || 0), 16);
      fanSlots(id, Math.max(0, cnt)).forEach((sl) => {
        dummy.position.copy(sl.pos); dummy.rotation.set(0, 0, 0); dummy.rotateY(sl.yaw + PI); dummy.rotateX(-1.05); dummy.rotateZ(sl.roll); dummy.scale.setScalar(1); dummy.updateMatrix();
        backs.setMatrixAt(k++, dummy.matrix);
      });
    });
    backs.count = k; backs.instanceMatrix.needsUpdate = true;
  }
  const flying = {};

  function handCard(cd) { const c = TT.card({ w: CW, h: CH, front: faceTex(cd), back, faceUp: true, glow: 0.16 }); c.userData.face = faceKey(cd); c.userData.id = cd.id; c.traverse((m) => { m.castShadow = false; }); return c; }
  function layoutHand(anim) {
    if (!me) return;
    const hand = (obs.private && obs.private.hand) || [];
    const legalIds = new Set(legal.filter((a) => a.type === 'PLAY_CARD').map((a) => a.payload.cardId));
    const slots = handSlots(hand.length);
    hand.forEach((cd, i) => {
      let c = myCards.get(cd.id), fresh = false;
      if (!c) {
        c = handCard(cd); myCards.set(cd.id, c); fresh = true;
        if (anim && !reduced()) { sc.add(c); c.position.copy(deck.topPos()); c.faceUp = false; c.updateMatrixWorld(true); handG.attach(c); setTimeout(() => c.flip(320 / speed, { lift: 0.02 }), 200 / speed); }
        else handG.add(c);
      }
      const sl = slots[i], ok = legalIds.has(cd.id), isSel = sel === cd.id;
      const p = sl.pos.clone(); if (mineTurn && ok) p.y += sl.lift * 0.35; if (isSel) { p.y += sl.lift; p.z += 0.02; }
      dim(c, mineTurn && !ok);
      c.highlight(isSel ? '#e3cc9a' : null);
      if (anim && !reduced()) TT.move(c, { pos: p, quat: sl.quat, scale: sl.k, ms: (fresh ? 520 : 300) / speed, arc: 0 });
      else { c.position.copy(p); c.quaternion.copy(sl.quat); c.scale.setScalar(sl.k); }
    });
    myCards.forEach((c, id) => { if (!hand.some((x) => x.id === id) && !c.userData.leaving) { handG.remove(c); if (c.userData.dispose) c.userData.dispose(); myCards.delete(id); } });
  }
  function dim(c, on) { const m = c.mesh.material[0]; m.color.set(on ? '#6d6a62' : '#ffffff'); }

  // 桌心的「燈」是整局最重要的資訊：放大 1.6 倍、斜靠著朝向鏡頭（下面幾張平躺），在手機上看得出燈色與數字
  const PK = 1.6, LEAN = 0.62;
  function pileSlot(k) { return { pos: new T.Vector3(0.22 + Math.sin(k * 2.1) * 0.015, top + 0.004 + pileBase.count * 0.003 + k * 0.0032, 0.02 + Math.cos(k * 1.7) * 0.015), yaw: Math.sin(k * 3.3) * 0.12 }; }
  function topPose(sl) { return { pos: new T.Vector3(sl.pos.x, sl.pos.y + CH * PK * 0.3, sl.pos.z), rot: [LEAN, sl.yaw, 0] }; }
  function layFlat(c, k) { const s = pileSlot(k); c.position.copy(s.pos); c.rotation.set(0, s.yaw, 0); c.scale.setScalar(PK); }
  function initPile() {
    pile.forEach(disposeCard); pile = [];
    const c = card(obs.public.top, true); const s = pileSlot(0), tp = topPose(s); c.position.copy(tp.pos); c.rotation.set(tp.rot[0], tp.rot[1], tp.rot[2]); c.scale.setScalar(PK); pile.push(c);
  }
  function pushPile(c) {
    if (pile.length) layFlat(pile[pile.length - 1], pile.length - 1);   // 上一張燈躺下來
    pile.push(c);
    while (pile.length > 5) { disposeCard(pile.shift()); }
  }

  function syncTable(anim) {
    const pub = obs.public;
    deck.count = pub.deckCount;
    pileBase.count = Math.max(0, pub.discardCount - pile.length);
    const hc = HUE[pub.color] || '#C9AE7C';
    A.tween(ring.material.color, hc, reduced() ? 0 : 500); A.tween(ring.material.emissive, hc, reduced() ? 0 : 500); A.tween(glow.material.color, hc, reduced() ? 0 : 500);
    order.forEach((id) => {
      if (players[id]) players[id].turn(!obs.over && obs.current.indexOf(id) >= 0);
      if (tags[id]) tags[id].html(esc(seatName(id)) + '<small>' + pub.handCounts[id] + ' 張</small>');
    });
    drawBacks();
    layoutHand(anim);
    if (pub.revealed && !revealed) reveal();
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  let revealed = false;
  function reveal() {
    revealed = true; backs.count = 0;
    order.forEach((id) => {
      if (id === me) return;
      const cards = obs.public.revealed[id] || [];
      const sl = fanSlots(id, Math.min(cards.length, 9));
      cards.slice(0, 9).forEach((f, i) => { const c = card(f, true); c.position.copy(sl[i].pos).setY(top + 0.004 + i * 0.002); c.rotation.set(0, sl[i].yaw + PI, 0); c.scale.setScalar(0.8); });
    });
  }

  // ───────── 合法行動與點選 ─────────
  let legal = [], mineTurn = false, sel = null;
  function refresh(anim) {
    obs = port.observe();
    const Lg = me ? port.legal() : { actions: [] };
    legal = Lg.actions; mineTurn = !obs.over && !obs.paused && legal.length > 0 && (!port.valid || port.valid());
    if (sel && !legal.some((a) => a.payload && a.payload.cardId === sel)) sel = null;
    syncTable(anim);
    bar();
    status();
  }
  const barEl = document.createElement('div'); barEl.className = 'bgp-hand-bar'; barEl.hidden = true; container.appendChild(barEl);
  const pickEl = document.createElement('div'); pickEl.className = 'bgp-colors'; pickEl.hidden = true; pickEl.setAttribute('role', 'dialog'); pickEl.setAttribute('aria-label', '指定燈色'); container.appendChild(pickEl);
  function bar() {
    const ins = (ctx.insets && ctx.insets.bottom) || 136, hh = host.clientHeight || 760, pos = ins + Math.min(150, Math.max(104, hh * 0.16)) * 1.12 + 6;
    barEl.style.bottom = pos + 'px'; pickEl.style.bottom = (ins + 14) + 'px';   // 選色面板蓋在手牌下半（選色時不用看手牌），不擋桌心的牌堆
    if (!mineTurn) { barEl.hidden = true; return; }
    const draw = legal.find((a) => a.type === 'DRAW_CARD'), end = legal.find((a) => a.type === 'END_TURN');
    let h = '';
    if (sel) h += '<button class="bg-btn is-primary" type="button" data-b="play">打出這張</button>';
    if (draw) h += '<button class="bg-btn" type="button" data-b="draw">' + esc(draw.label) + '</button>';
    if (end) h += '<button class="bg-btn" type="button" data-b="end">留著、結束回合</button>';
    barEl.innerHTML = h; barEl.hidden = !h;
  }
  barEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-b]'); if (!b) return;
    if (b.dataset.b === 'draw') act(legal.find((a) => a.type === 'DRAW_CARD'));
    if (b.dataset.b === 'end') act(legal.find((a) => a.type === 'END_TURN'));
    if (b.dataset.b === 'play' && sel) playSel();
  });
  function status() {
    if (!ctx.status) return;
    if (!mineTurn) { ctx.status(''); return; }
    const top = obs.public.top, need = ZH[obs.public.color] + '色' + (top.k === 'num' ? '或數字 ' + top.n : '或「' + KIND[top.k] + '」');
    if (obs.public.phase === 'drawn') ctx.status('抽到能接的牌：可以馬上打出，或留著結束回合');
    else ctx.status(sel ? '再點一次這張（或按「打出這張」）' : '輪到你・要接' + need + '，浮起來的牌可以出');
  }
  stage.on('tap', (e) => {
    const list = [...myCards.values()];
    const h = e.pick(list.concat([deck]));
    if (!h) { if (sel) { sel = null; refresh(true); } return; }
    let o = h.object; while (o && !o.userData.id && o !== deck) o = o.parent;
    if (o === deck) { const d = legal.find((a) => a.type === 'DRAW_CARD'); if (d && mineTurn) act(d); else say(mineTurn ? '現在不能抽牌。' : '還沒輪到你。'); return; }
    if (!o) return;
    tapCard(o.userData.id);
  });
  function tapCard(id) {
    if (!me) return;
    if (port.valid && !port.valid()) { say('你的席位現在交給 AI 託管中，按「接回」再出牌。'); return; }
    if (!mineTurn) { say(obs.over ? '這局已經結束了。' : obs.paused ? '暫停中。' : '還沒輪到你。'); return; }
    const plays = legal.filter((a) => a.type === 'PLAY_CARD' && a.payload.cardId === id);
    if (!plays.length) { shake(myCards.get(id)); const t = obs.public.top; say('這張接不上：要' + ZH[obs.public.color] + '色' + (t.k === 'num' ? '或數字 ' + t.n : '或「' + KIND[t.k] + '」') + (obs.public.phase === 'drawn' ? '；抽牌後只能出剛抽到的那張' : '')); return; }
    if (sel === id) { playSel(); return; }
    sel = id; refresh(true);
  }
  function playSel() {
    const plays = legal.filter((a) => a.type === 'PLAY_CARD' && a.payload.cardId === sel);
    if (!plays.length) return;
    if (plays.length === 1) { act(plays[0]); return; }
    // 換燭／燎原：選色
    pickEl.innerHTML = plays.map((a) => '<button type="button" data-c="' + a.legalActionId + '"><i style="background:' + HUE[a.payload.color] + '"></i>' + ZH[a.payload.color] + '</button>').join('') + '<button type="button" class="bgp-x" data-c="" aria-label="取消">✕</button>';
    pickEl.hidden = false;
    const f = pickEl.querySelector('button'); if (f) f.focus({ preventScroll: true });
  }
  pickEl.addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (!b) return; pickEl.hidden = true; if (b.dataset.c) act(legal.find((a) => a.legalActionId === b.dataset.c)); });
  function shake(c) { if (!c || reduced()) return; const x = c.position.x; A.timeline().to(c.position, { x: x + 0.015 }, 60).to(c.position, { x: x - 0.015 }, 90).to(c.position, { x }, 70).play(); }
  let pendingId = null;
  function act(a) {
    if (!a) return;
    pendingId = a.type === 'PLAY_CARD' ? a.payload.cardId : null;
    const r = port.act(a.legalActionId);
    if (!r.accepted) { pendingId = null; const t = CODE_ZH[r.code] || '這一步沒有被接受。'; say(t); if (ctx.toast) ctx.toast(t); sel = null; refresh(true); }
  }
  let sayT = 0;
  function say(t) { if (ctx.status) ctx.status(t); clearTimeout(sayT); sayT = setTimeout(status, 3200); }

  // ───────── 事件 → 動畫 ─────────
  const off = port.on((list) => {
    let reshuffled = false;
    list.forEach((e) => {
      const p = e.payload || {};
      if (e.type === 'CARD_PLAYED') onPlayed(p);
      else if (e.type === 'CARD_DRAWN') { /* 自己抽到的：refresh 會把新牌從牌庫拉進手牌 */ }
      else if (e.type === 'HAND_COUNT' && p.seatId !== me && p.drew && p.drew < 7) flyBacks(p.seatId, p.drew);
      else if (e.type === 'TURN_SKIPPED') floatAt(p.seatId, (p.by === 'skip' || p.by === 'rev' ? '熄燈・跳過' : '抽 ' + p.drew + ' 張・跳過'));
      else if (e.type === 'DIRECTION_CHANGED') { dirSign = p.dir; floatAt(null, '回風・方向反轉'); }
      else if (e.type === 'COLOR_CHOSEN') floatAt(null, '燈色換成' + ZH[p.color]);
      else if (e.type === 'LAST_EMBER') floatAt(p.seatId, '最後一盞');
      else if (e.type === 'DECK_RESHUFFLED') reshuffled = true;
      else if (e.type === 'TURN_PASSED') floatAt(p.seatId, '牌庫空了・略過');
    });
    if (reshuffled && ctx.toast) ctx.toast('牌庫抽完了，把燈洗回去');
    refresh(true);
  });
  function seatAnchor(id) { if (players[id]) return players[id].anchor(0.02); return new T.Vector3(0, top + 0.3, 0.9); }
  function floatAt(id, text) { L.float(id ? seatAnchor(id) : new T.Vector3(0.22, top + 0.52, -0.08), text, { cls: 'bgp-float', ms: 1500 / speed }); }
  function onPlayed(p) {
    sel = null;
    const k = pile.length, sl = pileSlot(Math.min(k, 5));
    let c;
    if (p.seatId === me && pendingId && myCards.get(pendingId)) { c = myCards.get(pendingId); myCards.delete(pendingId); }
    else if (p.seatId === me && !pendingId) {
      // 託管中由 AI 出的牌：從手上找一張一樣的
      const prev = [...myCards.entries()].find(([, v]) => v.userData.face && v.userData.face === faceKey(p.card));
      if (prev) { c = prev[1]; myCards.delete(prev[0]); }
    }
    pendingId = null;
    if (!c) {
      c = card(p.card, false);
      const from = players[p.seatId] ? fanSlots(p.seatId, 1)[0].pos : new T.Vector3(0, top + 0.15, 0.95);
      c.position.copy(from);
      if (!reduced()) setTimeout(() => c.flip(300 / speed, { lift: 0.04 }), 120 / speed); else c.faceUp = true;
    }
    c.userData.leaving = true; c.highlight(null); c.mesh.material[0].color.set('#cfc5b1');
    [c.mesh.material[0], c.mesh.material[1]].forEach((m) => { m.emissiveIntensity = 0; });
    if (c.parent === handG) { c.updateMatrixWorld(true); sc.attach(c); }
    pushPile(c);
    const tp = topPose(sl);
    if (reduced()) { c.position.copy(tp.pos); c.rotation.set(tp.rot[0], tp.rot[1], tp.rot[2]); c.scale.setScalar(PK); c.faceUp = true; }
    else TT.move(c, { pos: tp.pos, rot: tp.rot, scale: PK, ms: 520 / speed, arc: 0.16 }).then(() => { c.faceUp = true; });
  }
  function flyBacks(id, k) {
    if (reduced() || !players[id]) return;
    flying[id] = (flying[id] || 0) + Math.min(k, 4);
    for (let i = 0; i < Math.min(k, 4); i++) {
      const c = card(null, false); c.position.copy(deck.topPos());
      const to = fanSlots(id, 1)[0].pos;
      setTimeout(() => { TT.move(c, { pos: to, ms: 420 / speed, arc: 0.12 }).then(() => { disposeCard(c); flying[id] = Math.max(0, (flying[id] || 0) - 1); drawBacks(); }); }, i * 110 / speed);
    }
  }
  let dirSign = obs.public.dir;
  stage.add((dt) => { dirG.rotation.y -= dirSign * dt * 0.25 * speed; });

  // ───────── 鏡頭 ─────────
  function fit(first) {
    const w = host.clientWidth || 390, h = host.clientHeight || 760, ins = ctx.insets || { top: 118, bottom: 124 };
    const shift = (ins.top - ins.bottom) / 2; stage.camera.setViewOffset(w, h, 0, -shift, w, h); stage.camera.updateProjectionMatrix();
    const look = new T.Vector3(0, top + 0.05, 0.12), elev = 0.86, dir = new T.Vector3(0, Math.sin(elev), Math.cos(elev));
    const cam = stage.camera.clone(); cam.aspect = w / h; cam.clearViewOffset(); cam.updateProjectionMatrix();
    const R = 1.25, pts = [[-R, 0], [R, 0], [0, -R - 0.05], [0, 1.05]].map(([x, z]) => new T.Vector3(x, top, z)); pts.push(new T.Vector3(0, top + 0.78, -1.3));
    const availW = w - 8, availH = Math.max(200, h - ins.top - ins.bottom - 4);
    let lo = 1, hi = 12;
    for (let i = 0; i < 24; i++) {
      const d = (lo + hi) / 2; cam.position.copy(look).addScaledVector(dir, d); cam.lookAt(look); cam.updateMatrixWorld();
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; pts.forEach((p) => { const q = p.clone().project(cam); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); });
      if ((x1 - x0) / 2 * w <= availW && (y1 - y0) / 2 * h <= availH) hi = d; else lo = d;
    }
    const pos = look.clone().addScaledVector(dir, hi);
    stage.rig.define('table', { pos: pos.toArray(), look: look.toArray(), fov: 34 });
    stage.rig.set({ minDist: hi * 0.6, maxDist: hi * 1.5 });
    if (first) stage.rig.jump({ pos: pos.toArray(), look: look.toArray(), fov: 34 }); else stage.rig.shot('table', 500);
  }
  stage.on('resize', () => { fit(false); layoutHand(false); });
  fit(true);

  // ───────── 2D 平面圖（輔助：清楚列出桌面與手牌，鍵盤可操作） ─────────
  const flat = document.createElement('div'); flat.className = 'bgp-2d bgp-2d-cards'; flat.hidden = true; container.appendChild(flat);
  function draw2d() {
    if (flat.hidden) return;
    const pub = obs.public, ins = ctx.insets || { top: 118, bottom: 124 };
    const chip = (f) => '<span class="bgp-c2" style="--c:' + (HUE[f.c] || '#C9AE7C') + '">' + (f.k === 'num' ? f.n : KIND[f.k]) + '</span>';
    let h = '<div class="bgp-2d-wrap" style="padding-top:' + ins.top + 'px;padding-bottom:' + (ins.bottom + 8) + 'px">';
    h += '<p class="bgp-2d-line">桌心：' + chip(pub.top) + '・燈色 <b style="color:' + (HUE_LIGHT[pub.color]) + '">' + ZH[pub.color] + '</b>・牌庫 ' + pub.deckCount + ' 張・' + (pub.dir > 0 ? '順時針' : '逆時針') + '</p>';
    h += '<ul class="bgp-2d-seats">' + order.map((id) => '<li' + (obs.current.indexOf(id) >= 0 ? ' class="is-turn"' : '') + '><b>' + esc(seatName(id)) + '</b><span>' + pub.handCounts[id] + ' 張</span></li>').join('') + '</ul>';
    if (me) {
      const hand = (obs.private && obs.private.hand) || [], ok = new Set(legal.filter((a) => a.type === 'PLAY_CARD').map((a) => a.payload.cardId));
      h += '<p class="bgp-2d-line">你的手牌（' + hand.length + '）</p><div class="bgp-2d-hand">' + hand.map((c) => '<button type="button" class="bgp-c2b" data-id="' + c.id + '" aria-label="' + (c.k === 'num' ? ZH[c.c] + ' ' + c.n : (c.c ? ZH[c.c] + ' ' : '') + KIND[c.k]) + (ok.has(c.id) && mineTurn ? '，可以出' : '') + '"' + (mineTurn && !ok.has(c.id) ? ' aria-disabled="true"' : '') + (sel === c.id ? ' aria-pressed="true"' : '') + '>' + chip(c) + '</button>').join('') + '</div>';
    }
    h += '</div>';
    flat.innerHTML = h;
  }
  flat.addEventListener('click', (e) => { const b = e.target.closest('[data-id]'); if (b) tapCard(b.dataset.id); });
  let show2d = !!ctx.view2d;
  const css = document.createElement('style');
  css.textContent = '.bgp-2d-cards{display:block;overflow:auto}.bgp-2d-wrap{padding-left:22px;padding-right:16px}.bgp-2d-line{margin:14px 0 8px;font-size:14px;color:var(--bg-sub)}.bgp-2d-seats{list-style:none;margin:0;padding:0;display:grid;gap:6px}.bgp-2d-seats li{display:flex;justify-content:space-between;padding:10px 12px;border-radius:var(--bg-r1);box-shadow:inset 0 0 0 1px var(--bg-line)}.bgp-2d-seats li.is-turn{box-shadow:inset 0 0 0 1px var(--bg-brass)}.bgp-2d-hand{display:flex;flex-wrap:wrap;gap:8px}.bgp-c2{display:inline-grid;place-items:center;min-width:34px;height:46px;padding:0 6px;border-radius:6px;background:#F1E9D6;color:var(--c);font:600 18px var(--bg-serif);box-shadow:inset 0 0 0 3px var(--c)}.bgp-c2b{min-width:46px;min-height:52px;border-radius:8px}.bgp-c2b[aria-disabled="true"]{opacity:.45}.bgp-c2b[aria-pressed="true"] .bgp-c2{transform:translateY(-6px);box-shadow:inset 0 0 0 3px var(--c),0 0 0 2px var(--bg-brass2)}';
  container.appendChild(css);
  function set2d(on) { show2d = !!on; flat.hidden = !show2d; if (show2d) stage.stop(); else stage.start(); draw2d(); }

  initPile();
  refresh(false);
  set2d(show2d);
  const origRefresh = refresh;
  refresh = function (anim) { origRefresh(anim); draw2d(); };   // eslint-disable-line no-func-assign
  void lights;

  return {
    park() { stage.stop(); },
    unpark() { if (!show2d) stage.start(); refresh(false); },
    resize() { stage.resize(); fit(false); draw2d(); },
    speed(x) { speed = x || 1; },
    view2d: set2d,
    dispose() { off(); clearTimeout(sayT); stage.dispose(); host.remove(); flat.remove(); barEl.remove(); pickEl.remove(); css.remove(); },
    stats() { return { calls: stage.stats.calls, triangles: stage.stats.triangles, quality: W3D.quality }; },
    _stage: stage,
    /** 測試用：自己某張手牌、牌庫在螢幕上的位置（client 座標） */
    _screen(what) { const o = what === 'deck' ? deck : myCards.get(what); if (!o) return null; const v = o.getWorldPosition(new T.Vector3()); if (what !== 'deck') v.add(new T.Vector3(-0.065 * o.scale.x, 0, -0.09 * o.scale.x).applyQuaternion(o.getWorldQuaternion(new T.Quaternion()))); const p = stage.toScreen(v), r = host.getBoundingClientRect(); return { x: r.left + p.x, y: r.top + p.y }; }
  };
}
export default { mount };
export { faceTex, backTex };

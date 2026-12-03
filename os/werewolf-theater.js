/* ═══════════════════════════════════════════════════════════════════════════════════════════════
   月夜狼人 · 3D 哥德劇場 — os/werewolf-theater.js（原生 ES module；建在 os/w3d.js 與 os/w3d-tabletop.js 上）
   由 os/werewolf.js 的 3D 段落延遲載入，和 os/werewolf-3d.js（黑荊棘村莊）二選一；載不起來、裝置不支援、跑不動就退回平面畫面。

   場景：雕花圓桌、每個座位一張高背椅、黑石地板（淡淡的倒影）、半圈哥德式尖拱窗（夜裡月光、白天日光從窗外斜射進來）、
         紅絲絨布幕、兩座立式燭台（會閃、會照亮）、後牆的機械鐘（時針跟著階段走、紅色計時針跟著發言倒數）、
         桌上每個座位一面座號銅牌、一支蠟燭、一張身份牌（背面朝上）；每個玩家是一張頭像立牌，坐在自己的椅子上。
         家具都是 Blender 建模的量化 GLB（assets/models/werewolf/，腳本在 tools/blender/werewolf/）。

   資訊隔離（最重要）——這個模組只拿得到「這位觀看者看得到的東西」：
     · sync() 只有座位的公開狀態與這位觀看者自己的介面狀態（發言、選取、警上、PK…），不帶任何身份；
     · event() 只會收到 werewolf.js 用 canSee() 過濾過的事件，而且只帶白名單欄位；
     · 身份只在公開揭曉時出現：reveal／idiot_flip／shoot（開槍的人）、遊戲結束的 finale、以及發牌時觀看者自己的那一張；
     · 出局、警徽都等「演到那一刻」才改（引擎的狀態比畫面早一步，直接照狀態畫會提早暴雷）：出局看 sync 的 dying、警徽看事件。
     純裝飾（燭光閃爍、鏡頭呼吸、窗光）對每一位觀看者都一樣，跟夜裡誰在行動無關。

   用法
     import './werewolf-theater.js';   → window.WWTheater = { supported, mount, W3D }
     const ctl = WWTheater.mount(host, {
       phase: 'night'|'day',
       seats: [{ id, seat, name, avatar, me }],     // 只有公開資料
       viewer: 自己的 id | null（觀戰）, cards: window.WWCards, roles: [這個板子有哪些身份（公開的板子配置）],
       revealed: { id: role }（已經公開翻牌的人，續玩用）, cam: 'theater'|'first'|'top', follow: true,
       onLayout(), onProgress(0…1, 文字), onSlow(), onTap(id)
     });
     ctl.ready → Promise（模型、材質都好了才 resolve；失敗就 reject，呼叫端退回平面）
     ctl.phase('night'|'day', ms)         白天／夜晚（燈光、窗光、月光／日光、霧）
     ctl.sync([{ id, alive, sheriff, speaking, thinking, sel, dim, picked, wolfPick, target, awake, dying, cand, pk, wolfaim }])
     ctl.event(e, { rate, close }) → Promise|null   已過濾的事件（技能、警徽、揭曉、時鐘）；rate＝時間倍率、close＝可以用特寫鏡頭
     ctl.voteBegin({ sheriff, pk })  ctl.voteCast(voter, target|null, weight)  ctl.voteEnd({ counts, top })  ctl.voteClear()
     ctl.deal({ mode:'full'|'fast'|'skip', mine:{ id, role }|null, onLit(i), onStep(name) }) → Promise   開場發牌（企劃 4.1）
     ctl.dealSkip()   ctl.dealEnd() → Promise（自己的牌放回桌上、燈光轉暗）
     ctl.finale({ roles:[{ id, role }], winner }) → Promise   結局：全部身份牌依座號翻開
     ctl.timer(0…1|null)   ctl.camera('theater'|'first'|'top')   ctl.focus(id|null)   ctl.follow(bool)   ctl.tempo(k)
     ctl.seatScreen() → [{ id, x, y, w, h, vis, dead }]（host 內的像素：立牌的外框，給 DOM 名牌與點擊範圍）
     ctl.clockScreen() → { x, y, r, vis }    ctl.relayout()   ctl.dispose()
     ctl.trace（收到過的呼叫紀錄，測試用）   ctl.debug()（目前場景的摘要，測試用）
   ═══════════════════════════════════════════════════════════════════════════════════════════════ */
import W3D from './w3d.js';
import TT from './w3d-tabletop.js';

const T = W3D.T, A = W3D.anim, M = W3D.mat, FX = W3D.fx, G = W3D.geo, U = W3D.util;
const PI = Math.PI, TAU = PI * 2, D2R = PI / 180;
const clamp = U.clamp, lerp = U.lerp;
const DYN = 35048;                                                 // DynamicDrawUsage（vendor 的 three 沒有匯出這個常數）
const BASE = new URL('../assets/models/werewolf/', import.meta.url).href;
const FILES = { table: 'ww_table.glb', chair: 'ww_chair.glb', standee: 'ww_standee.glb', hall: 'ww_hall.glb', clock: 'ww_clock.glb', candelabra: 'ww_candelabra.glb', curtain: 'ww_curtain.glb' };
const KINDS = ['darkWood', 'brass', 'leather', 'velvet', 'gold', 'lacquer', 'concrete', 'iron', 'wax', 'blackStone'];
const SERIF = '"Noto Serif TC", "Songti TC", "Source Han Serif TC", "PMingLiU", serif';
const LATIN = '"Cormorant Garamond", "Cormorant", Didot, "Bodoni 72", Georgia, "Times New Roman", serif';
const HS = 0.8;                                                    // 建築的縮放：窗與鐘落在後排椅背上方，手機直式也看得到
const SW = 0.34, SH = 0.586;                                       // 立牌（未縮放）的寬與高
const CW = 0.15, CH = 0.243;                                       // 桌上身份牌的寬與高（600×972 的比例）
const yawMix = (a, b, t) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return a + d * t; };
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const outBack = (k) => { const c = 1.25; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
const sleep = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms || 0)));
const tick = () => new Promise((r) => setTimeout(r, 0));
const hueOf = (s) => U.hashStr(String(s || '')) % 360;
const col = (c) => new T.Color(c);
const C = {
  gold: col('#e0bc78'), goldHi: col('#ffd98e'), red: col('#ff3d55'), crimson: col('#d0203f'), violet: col('#b25cff'), warm: col('#ffc77a'),
  moon: col('#9fb6ff'), sun: col('#ffd7a0'), heal: col('#9dffb8'), poison: col('#b45cff'), shield: col('#8fd8ff'), seerGood: col('#ffe3a0'), seerWolf: col('#ff3048')
};

/* ───────────────────────── 量化 GLB 還原（與 os/space-merge.js 的 dequant 相同的格式）─────────────────────────
   node.userData.extras.wq = { p: [[cx,cy,cz,sx,sy,sz]…], t: [[u0,v0,su,sv] | 0…] }（依 primitive 順序）；幾何是引擎快取共用的，每個只轉一次 */
function dequant(root) {
  root.traverse((n) => {
    const q = n.userData && n.userData.extras && n.userData.extras.wq; if (!q || !q.p) return;
    const prims = n.isMesh ? [n] : n.children.slice(0, q.p.length);
    prims.forEach((m, i) => {
      const g = m.geometry; if (!g || g.userData.deq) return; g.userData.deq = true;
      const P = g.attributes.position, c = q.p[i];
      if (P && c && !(P.array instanceof Float32Array)) {
        const a = P.array, out = new Float32Array(P.count * 3), k = 1 / 32767;
        for (let j = 0, e = P.count * 3; j < e; j += 3) { out[j] = c[0] + a[j] * k * c[3]; out[j + 1] = c[1] + a[j + 1] * k * c[4]; out[j + 2] = c[2] + a[j + 2] * k * c[5]; }
        g.setAttribute('position', new T.BufferAttribute(out, 3));
      }
      const N = g.attributes.normal;
      if (N && !(N.array instanceof Float32Array)) {
        const a = N.array, out = new Float32Array(N.count * 3);
        for (let j = 0, e = N.count * 3; j < e; j += 3) { const x = a[j], y = a[j + 1], z = a[j + 2], l = 1 / (Math.hypot(x, y, z) || 1); out[j] = x * l; out[j + 1] = y * l; out[j + 2] = z * l; }
        g.setAttribute('normal', new T.BufferAttribute(out, 3));
      }
      const UV = g.attributes.uv, t = q.t && q.t[i];
      if (UV && t && !(UV.array instanceof Float32Array)) {
        const a = UV.array, out = new Float32Array(UV.count * 2), k = 1 / 65535;
        for (let j = 0, e = UV.count * 2; j < e; j += 2) { out[j] = t[0] + a[j] * k * t[2]; out[j + 1] = t[1] + a[j + 1] * k * t[3]; }
        g.setAttribute('uv', new T.BufferAttribute(out, 2));
      }
      g.boundingBox = null; g.boundingSphere = null;
    });
  });
  return root;
}
async function loadGLB(name) {
  let m;
  try { m = await W3D.assets.model(BASE + name); }
  catch (e) { await sleep(700); m = await W3D.assets.model(BASE + name); }       // 網路不穩：等一下再抓一次
  dequant(m); m.updateMatrixWorld(true);
  return m;
}
// 模型裡每個 primitive → { geo（已經套上節點變換、相對於模型根）, mat（材質名稱）, node（節點名稱）}
function partsOf(root) {
  const out = [], inv = new T.Matrix4().copy(root.matrixWorld).invert(), m = new T.Matrix4();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.clone(); m.multiplyMatrices(inv, o.matrixWorld); g.applyMatrix4(m);
    out.push({ geo: g, mat: (o.material && o.material.name) || '', node: o.name || (o.parent && o.parent.name) || '' });
  });
  return out;
}
// 合併同一種材質的幾何（屬性不一致時補齊：沒有 UV 的補 0）
function mergeSafe(geos) {
  if (!geos.length) return null;
  if (geos.length === 1) return geos[0];
  const hasUv = geos.some((g) => g.attributes.uv), idx = geos.every((g) => g.index);
  const list = geos.map((g) => {
    let h = g;
    if (!idx && h.index) h = h.toNonIndexed();
    if (hasUv && !h.attributes.uv) h.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(h.attributes.position.count * 2), 2));
    Object.keys(h.attributes).forEach((k) => { if (k !== 'position' && k !== 'normal' && k !== 'uv') h.deleteAttribute(k); });
    return h;
  });
  return T.mergeGeometries(list, false) || geos[0];
}
function byMaterial(parts, filter) {
  const map = new Map();
  parts.forEach((p) => { if (filter && !filter(p)) return; if (!map.has(p.mat)) map.set(p.mat, []); map.get(p.mat).push(p.geo); });
  const out = new Map(); map.forEach((g, k) => out.set(k, mergeSafe(g))); return out;
}

/* ───────────────────────── 貼圖（全部程式畫的）───────────────────────── */
const dotTex = () => W3D.assets.canvasTex('ww-th-dot', 128, 128, (x) => {
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.22, 'rgba(255,255,255,.6)'); g.addColorStop(0.55, 'rgba(255,255,255,.14)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
}, { repeat: false });
// 座位光圈：一圈亮邊＋淡淡的內光
const auraTex = () => W3D.assets.canvasTex('ww-th-aura', 256, 256, (x) => {
  const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,255,255,.42)'); g.addColorStop(0.5, 'rgba(255,255,255,.2)'); g.addColorStop(0.74, 'rgba(255,255,255,.95)'); g.addColorStop(0.83, 'rgba(255,255,255,.3)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
}, { repeat: false });
// 彩繪玻璃：菱格（quarry）＋中間一面月亮圓窗＋邊框；夜裡由 shader 染成月光色、白天是飽和的暖色
const glassTex = () => W3D.assets.canvasTex('ww-th-glass', 256, 512, (x, w, h) => {
  const R = U.rng(19), pal = ['#2a4cb4', '#1a3488', '#6e1430', '#9c2440', '#c0923a', '#2c7560', '#55308c', '#3a60c6', '#1f2f72'];
  x.fillStyle = '#07050a'; x.fillRect(0, 0, w, h);
  const cs = 30;
  for (let j = -1; j < (h / cs) * 2 + 2; j++) {
    for (let i = -1; i < w / cs + 2; i++) {
      const cx = i * cs + (j % 2 ? cs / 2 : 0), cy = j * cs / 2;
      x.beginPath(); x.moveTo(cx, cy - cs / 2); x.lineTo(cx + cs / 2, cy); x.lineTo(cx, cy + cs / 2); x.lineTo(cx - cs / 2, cy); x.closePath();
      const d = Math.abs(cx - w / 2) / (w / 2);
      x.fillStyle = pal[(R() * (d < 0.35 ? 4 : pal.length)) | 0]; x.globalAlpha = 0.5 + R() * 0.5; x.fill(); x.globalAlpha = 1;
      x.strokeStyle = '#070509'; x.lineWidth = 3.2; x.stroke();
    }
  }
  // 月亮圓窗（窗的上半部）與底下的直條光帶
  const mx = w / 2, my = h * 0.3, mr = w * 0.3;
  const g = x.createRadialGradient(mx, my, 0, mx, my, mr);
  g.addColorStop(0, '#f4ead0'); g.addColorStop(0.55, '#d8c48e'); g.addColorStop(1, '#3b4fa0');
  x.fillStyle = g; x.beginPath(); x.arc(mx, my, mr, 0, TAU); x.fill();
  x.fillStyle = '#16123a'; x.beginPath(); x.arc(mx + mr * 0.36, my - mr * 0.12, mr * 0.82, 0, TAU); x.fill();
  x.strokeStyle = '#070509'; x.lineWidth = 6; x.beginPath(); x.arc(mx, my, mr, 0, TAU); x.stroke();
  for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; x.lineWidth = 2.5; x.beginPath(); x.moveTo(mx + Math.cos(a) * mr, my + Math.sin(a) * mr); x.lineTo(mx + Math.cos(a) * mr * 1.35, my + Math.sin(a) * mr * 1.35); x.stroke(); }
  x.lineWidth = 10; x.strokeRect(5, 5, w - 10, h - 10);
  x.fillStyle = '#7a1530'; x.globalAlpha = 0.9; x.fillRect(10, 10, 9, h - 20); x.fillRect(w - 19, 10, 9, h - 20); x.globalAlpha = 1;
}, { repeat: false, mip: true });
// 鐘面：深藍琺瑯、金色羅馬數字、分刻度、下半圈一個月相窗
const clockTex = () => W3D.assets.canvasTex('ww-th-clock', 1024, 1024, (x, w) => {
  const c = w / 2;
  const g = x.createRadialGradient(c, c * 0.9, 0, c, c, c);
  g.addColorStop(0, '#22203c'); g.addColorStop(0.7, '#121022'); g.addColorStop(1, '#06050b');
  x.fillStyle = g; x.fillRect(0, 0, w, w);
  x.strokeStyle = '#d4ad62'; x.lineWidth = 12; x.beginPath(); x.arc(c, c, c * 0.95, 0, TAU); x.stroke();
  x.lineWidth = 4; x.beginPath(); x.arc(c, c, c * 0.8, 0, TAU); x.stroke();
  for (let i = 0; i < 60; i++) {
    const a = i / 60 * TAU, big = i % 5 === 0, r0 = c * (big ? 0.82 : 0.86), r1 = c * 0.92;
    x.lineWidth = big ? 9 : 3.5; x.beginPath(); x.moveTo(c + Math.sin(a) * r0, c - Math.cos(a) * r0); x.lineTo(c + Math.sin(a) * r1, c - Math.cos(a) * r1); x.stroke();
  }
  const RN = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  x.fillStyle = '#ecd08c'; x.font = '600 ' + Math.round(w * 0.085) + 'px ' + LATIN; x.textAlign = 'center'; x.textBaseline = 'middle';
  RN.forEach((s, i) => { const a = i / 12 * TAU, r = c * 0.66; x.save(); x.translate(c + Math.sin(a) * r, c - Math.cos(a) * r); x.rotate(a); x.fillText(s, 0, 0); x.restore(); });
  // 月相窗：一彎金色月亮＋星點
  x.save(); x.beginPath(); x.arc(c, c + c * 0.34, c * 0.2, PI, TAU); x.closePath(); x.clip();
  x.fillStyle = '#0a1438'; x.fillRect(0, 0, w, w);
  x.fillStyle = '#f0d898'; x.beginPath(); x.arc(c, c + c * 0.27, c * 0.08, 0, TAU); x.fill();
  x.fillStyle = '#0a1438'; x.beginPath(); x.arc(c + c * 0.035, c + c * 0.255, c * 0.072, 0, TAU); x.fill();
  x.fillStyle = '#e8dcb0'; [[-0.12, 0.25], [0.11, 0.21], [0.15, 0.3], [-0.06, 0.19]].forEach((p) => { x.beginPath(); x.arc(c + p[0] * c, c + p[1] * c, 4, 0, TAU); x.fill(); });
  x.restore();
  x.strokeStyle = '#d4ad62'; x.lineWidth = 4; x.beginPath(); x.arc(c, c + c * 0.34, c * 0.2, PI, TAU); x.stroke();
  x.fillStyle = '#d4ad62'; x.beginPath(); x.arc(c, c, c * 0.05, 0, TAU); x.fill();
}, { repeat: false });
// 座號：4×4 格，每格一面深紅琺瑯牌、金色羅馬體數字
const numTex = () => W3D.assets.canvasTex('ww-th-nums', 512, 512, (x) => {
  for (let k = 0; k < 16; k++) {
    const X = (k % 4) * 128, Y = ((k / 4) | 0) * 128;
    const g = x.createLinearGradient(X, Y, X, Y + 128); g.addColorStop(0, '#3a0f1c'); g.addColorStop(1, '#16060c');
    x.fillStyle = g; x.fillRect(X + 2, Y + 26, 124, 76);
    x.strokeStyle = '#e0bd74'; x.lineWidth = 3; x.strokeRect(X + 7, Y + 31, 114, 66);
    x.fillStyle = '#f3dc9e'; x.font = '600 58px ' + LATIN; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(String(k + 1), X + 64, Y + 67);
  }
}, { repeat: false });
// 查驗結果的徽記：好人＝金色的眼、狼人＝血紅的月與爪痕
function sigilTex(kind) {
  return W3D.assets.canvasTex('ww-th-sigil-' + kind, 256, 256, (x) => {
    const c = 128, wolf = kind === 'wolf';
    const g = x.createRadialGradient(c, c, 0, c, c, c);
    g.addColorStop(0, wolf ? 'rgba(255,60,80,.85)' : 'rgba(255,230,160,.85)'); g.addColorStop(0.5, wolf ? 'rgba(160,10,30,.35)' : 'rgba(255,200,110,.3)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    x.strokeStyle = wolf ? '#ffd0d6' : '#fff4d6'; x.fillStyle = x.strokeStyle; x.lineWidth = 7; x.lineCap = 'round';
    if (wolf) {
      x.beginPath(); x.arc(c, c, 52, 0.25 * PI, 1.75 * PI); x.arc(c + 26, c, 44, 1.6 * PI, 0.4 * PI, true); x.closePath(); x.fill();
      for (let k = -1; k <= 1; k++) { x.beginPath(); x.moveTo(c - 70 + k * 22, c + 70); x.quadraticCurveTo(c + k * 18, c, c + 60 + k * 22, c - 76); x.stroke(); }
    } else {
      x.beginPath(); x.moveTo(c - 70, c); x.quadraticCurveTo(c, c - 56, c + 70, c); x.quadraticCurveTo(c, c + 56, c - 70, c); x.closePath(); x.stroke();
      x.beginPath(); x.arc(c, c, 20, 0, TAU); x.fill();
      for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; x.beginPath(); x.moveTo(c + Math.cos(a) * 84, c + Math.sin(a) * 84); x.lineTo(c + Math.cos(a) * 104, c + Math.sin(a) * 104); x.stroke(); }
    }
  }, { repeat: false });
}
// 狼爪：三道弧形的血痕
const clawTex = () => W3D.assets.canvasTex('ww-th-claw', 256, 256, (x) => {
  x.lineCap = 'round';
  for (let k = -1; k <= 1; k++) {
    const g = x.createLinearGradient(40, 220, 220, 30); g.addColorStop(0, 'rgba(255,40,60,0)'); g.addColorStop(0.35, 'rgba(255,60,80,1)'); g.addColorStop(1, 'rgba(255,200,200,0)');
    x.strokeStyle = g; x.lineWidth = 18 - Math.abs(k) * 4;
    x.beginPath(); x.moveTo(50 + k * 44, 222); x.quadraticCurveTo(110 + k * 36, 120, 200 + k * 40, 30); x.stroke();
  }
}, { repeat: false });
// 光芒（開槍的槍口火光、白痴翻牌的金光）
const rayTex = () => W3D.assets.canvasTex('ww-th-rays', 256, 256, (x) => {
  const c = 128;
  for (let k = 0; k < 14; k++) {
    const a = k / 14 * TAU, l = k % 2 ? 80 : 124;
    const g = x.createLinearGradient(c, c, c + Math.cos(a) * l, c + Math.sin(a) * l); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.strokeStyle = g; x.lineWidth = k % 2 ? 5 : 9; x.beginPath(); x.moveTo(c, c); x.lineTo(c + Math.cos(a) * l, c + Math.sin(a) * l); x.stroke();
  }
  const g2 = x.createRadialGradient(c, c, 0, c, c, 60); g2.addColorStop(0, 'rgba(255,255,255,1)'); g2.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g2; x.fillRect(0, 0, 256, 256);
}, { repeat: false });
// 卡背（WWCards 還沒畫好之前先用這張）
const backTexFallback = () => W3D.assets.canvasTex('ww-th-back', 256, 416, (x, w, h) => {
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#2a1422'); g.addColorStop(1, '#0d0710');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.strokeStyle = '#c9a35a'; x.lineWidth = 6; x.strokeRect(12, 12, w - 24, h - 24);
  x.fillStyle = '#e2c27a'; x.beginPath(); x.arc(w / 2, h / 2, 44, 0, TAU); x.fill();
  x.fillStyle = '#1b0d16'; x.beginPath(); x.arc(w / 2 + 18, h / 2 - 8, 40, 0, TAU); x.fill();
}, { repeat: false });
function loadTex(url) {
  return new Promise((res) => {
    if (!url) return res(null);
    const img = new Image(); img.decoding = 'async';
    img.onload = () => { const t = new T.Texture(img); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; res(t); };
    img.onerror = () => res(null);
    img.src = url;
  });
}

/* ───────────────────────── 幾何 ───────────────────────── */
// 平放的卡片：正面 +Y、牌的上緣朝 −Z；三個 group（正面、背面、側邊）
function cardGeometry(w, h, r, th) {
  const shape = G.shape.roundRect(w, h, r), front = new T.ShapeGeometry(shape, 4), fuv = front.attributes.uv;
  for (let i = 0; i < fuv.count; i++) fuv.setXY(i, fuv.getX(i) / w + 0.5, fuv.getY(i) / h + 0.5);
  const back = front.clone().rotateY(PI); front.translate(0, 0, th / 2); back.translate(0, 0, -th / 2);
  const pts = shape.getPoints(4), sp = [], su = [], si = [], sn = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], nx = b.y - a.y, ny = -(b.x - a.x), nl = Math.hypot(nx, ny) || 1, o = sp.length / 3;
    sp.push(a.x, a.y, th / 2, b.x, b.y, th / 2, b.x, b.y, -th / 2, a.x, a.y, -th / 2);
    for (let k = 0; k < 4; k++) { sn.push(nx / nl, ny / nl, 0); su.push(0.5, 0.5); }
    si.push(o, o + 2, o + 1, o, o + 3, o + 2);
  }
  const side = new T.BufferGeometry();
  side.setAttribute('position', new T.Float32BufferAttribute(sp, 3)); side.setAttribute('normal', new T.Float32BufferAttribute(sn, 3)); side.setAttribute('uv', new T.Float32BufferAttribute(su, 2)); side.setIndex(si);
  const g = T.mergeGeometries([front.toNonIndexed(), back.toNonIndexed(), side.toNonIndexed()], true);
  g.rotateX(-PI / 2);
  front.dispose(); back.dispose(); side.dispose();
  return g;
}
const coinGeometry = (r, h) => G.lathe([[0, 0], [r * 0.92, 0], [r, h * 0.16], [r, h * 0.84], [r * 0.92, h], [r * 0.62, h * 0.9], [0, h * 0.9]], 26);
function starCoinGeometry(r, h) {
  const disc = coinGeometry(r, h);
  const star = G.bevel(G.shape.star(5, r * 0.78, r * 0.36), h * 0.7, h * 0.12, { segments: 1, curve: 4 });
  star.rotateX(-PI / 2); star.translate(0, h * 0.95, 0);
  const a = disc.toNonIndexed(), b = star.index ? star.toNonIndexed() : star;
  [a, b].forEach((g) => { if (!g.attributes.uv) g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); });
  const m = T.mergeGeometries([a, b], false); disc.dispose(); star.dispose(); return m;
}

/* ───────────────────────── 材質 ───────────────────────── */
// 黃銅不要各向異性：鏡面地板的倒影那一趟（鏡射的投影矩陣）會算出 NaN，模糊之後變成一塊塊白色方格
const noAniso = (m) => { if (m && m.anisotropy) m.anisotropy = 0; return m; };
const brassM = (p) => noAniso(M.brass(p));
function materialTable() {
  const cache = new Map();
  const mk = {
    darkWood: () => M.darkWood({ repeat: 1.3 }),
    brass: () => brassM({ polish: 0.62 }),
    leather_inlay: () => M.leather({ color: '#43101e', repeat: 2 }),
    velvet_red: () => M.velvet({ color: '#74102a' }),
    velvet_curtain: () => M.velvet({ color: '#6a0c22', side: T.DoubleSide }),
    gold_frame: () => M.gold({ color: '#d9ad5c' }),
    gold_tassel: () => M.gold({ color: '#c99a45' }),
    gold_hand: () => M.gold({ color: '#ecc879' }),
    lacquer_base: () => M.lacquer({ color: '#150f15' }),
    concrete_stone: () => M.concrete({ color: '#6a6470', repeat: 0.6 }),
    darkWood_panel: () => M.darkWood({ color: '#7a5038', repeat: 0.9 }),
    brass_clock: () => brassM({ polish: 0.78 }),
    iron_candelabra: () => M.iron({}),
    wax: () => M.wax({ color: '#efe3c8' })
  };
  return (name) => {
    if (!cache.has(name)) cache.set(name, (mk[name] || (() => new T.MeshStandardMaterial({ color: 0x77706a, roughness: 0.7 })))());
    return cache.get(name);
  };
}
// 頭像立牌的畫面：圖集＋每個實例自己的格子（aCell）與狀態（aState：x 變暗、y 去飽和、z 發光）
function atlasMaterial(atlas, opts) {
  const m = new T.MeshStandardMaterial(Object.assign({ map: atlas, roughness: 0.5, metalness: 0 }, opts && opts.glow ? { emissive: new T.Color(0xffffff), emissiveMap: atlas, emissiveIntensity: 1 } : {}));
  m.userData.w3dKeep = true;
  const uGlow = { value: (opts && opts.glow) || 0 };
  m.userData.uGlow = uGlow;
  const state = !!(opts && opts.state);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGlowK = uGlow;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aCell;' + (state ? ' attribute vec4 aState; varying vec4 vWwS;' : ''))
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv = aCell.xy + vMapUv * aCell.zw;\n#endif\n#ifdef USE_EMISSIVEMAP\n vEmissiveMapUv = aCell.xy + vEmissiveMapUv * aCell.zw;\n#endif\n' + (state ? 'vWwS = aState;' : ''));
    if (state) {
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlowK; varying vec4 vWwS;')
        .replace('#include <map_fragment>', '#include <map_fragment>\n{ float l = dot( diffuseColor.rgb, vec3( 0.299, 0.587, 0.114 ) ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( l ) * vec3( 0.86, 0.9, 1.0 ), vWwS.y ) * ( 1.0 - vWwS.x ); }')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float l2 = dot( totalEmissiveRadiance, vec3( 0.299, 0.587, 0.114 ) ); totalEmissiveRadiance = mix( totalEmissiveRadiance, vec3( l2 ), vWwS.y ) * ( uGlowK * ( 1.0 - vWwS.x ) + vWwS.z ); }');
    }
  };
  m.customProgramCacheKey = () => 'ww-atlas-' + (state ? 's' : 'p');
  return m;
}
// 加法混合的發光材質（窗光、舞台光錐、光圈）；instanceColor 決定每個實例的顏色與亮度
function coneMaterial() {
  return new T.ShaderMaterial({
    uniforms: { uTime: W3D.time },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vC;
      void main(){ vUv = uv; vC = vec3( 1.0 );
        #ifdef USE_INSTANCING_COLOR
          vC = instanceColor;
        #endif
        vec4 p = vec4( position, 1.0 );
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
        #endif
        vec4 mv = modelViewMatrix * p; vN = normalize( normalMatrix * mat3( instanceMatrix ) * normal ); vV = normalize( - mv.xyz ); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uTime; varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vC;
      void main(){ float facing = pow( abs( dot( normalize( vN ), normalize( vV ) ) ), 2.2 );
        float along = smoothstep( 0.0, 0.25, vUv.y ) * smoothstep( 1.0, 0.7, vUv.y ) * ( 0.35 + 0.65 * vUv.y );
        float s = 0.8 + 0.2 * sin( vUv.x * 37.0 + uTime * 0.6 );
        gl_FragColor = vec4( vC * facing * along * s * 0.55, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide
  });
}

/* ═══════════════════════════════════════ mount ═══════════════════════════════════════ */
function mount(host, opts) {
  opts = opts || {};
  const trace = [];
  const rec = (k, o) => { trace.push(Object.assign({ k, t: Math.round(performance.now()) }, o || {})); if (trace.length > 600) trace.splice(0, 200); };
  let dead = false, built = false, phase = opts.phase === 'day' ? 'day' : 'night', camMode = opts.cam === 'first' || opts.cam === 'top' ? opts.cam : 'theater';
  let follow = opts.follow !== false, tempo = 1, focusId = null, lastProgress = 0;
  const reduced = () => W3D.reduced;
  const progress = (f, label) => { f = Math.max(lastProgress, f); lastProgress = f; if (opts.onProgress) try { opts.onProgress(f, label || ''); } catch (e) { /* 略過 */ } };

  const S = W3D.stage(host, { fov: 34, near: 0.1, far: 70, bg: '#06050a', shadows: true, fps: 30, exposure: 1, controls: { rotate: true, zoom: true, pan: false, rotateSpeed: 0.5, zoomSpeed: 0.6, damping: 7 } });
  const sc = S.scene, cam = S.camera, rig = S.rig, Q = W3D.Q, tier = Q.tier;
  sc.add(cam);
  S.fog('#06050a', 13, 30);
  rig.set({ minDist: 3, maxDist: 16 });

  // 座位：只有公開資料
  const seats = (opts.seats || []).map((p, i) => ({
    i, id: String(p.id), seat: p.seat || i + 1, name: String(p.name || ''), avatar: p.avatar || null, me: !!p.me,
    ang: 0, pos: new T.Vector3(), out: new T.Vector3(), yawC: 0, yawChair: 0, base: new T.Vector3(),
    plaque: new T.Vector3(), candle: new T.Vector3(), card: new T.Vector3(), stack: new T.Vector3(), aura: new T.Vector3(), cardYaw: 0,
    st: { alive: true, deadK: 0, deadT: 0, appear: 1, appearT: 1, lit: 1, litT: 1, speak: 0, speakT: 0, think: 0, thinkT: 0, sel: 0, selT: 0, pick: 0, pickT: 0, wolfPick: false,
      target: 0, targetT: 0, awake: 0, awakeT: 0, aim: 0, aimT: 0, cand: 0, candT: 0, pk: 0, pkT: 0, dim: 0, dimT: 0, flash: 0, flashC: new T.Color(), glow: 0, hidden: false, dyingAt: 0 }
  }));
  const n = seats.length, byId = new Map(seats.map((s) => [s.id, s]));
  const seatOf = (id) => byId.get(String(id));
  const viewer = opts.viewer != null ? seatOf(opts.viewer) : null;
  let synced = false, sheriffId = null, pendingSync = null;

  // 版面參數（依人數）
  const LAY = {
    gap: n <= 6 ? 128 : n <= 9 ? 96 : n <= 12 ? 74 : 58,
    rc: n <= 6 ? 1.5 : n <= 9 ? 1.52 : n <= 12 ? 1.56 : 1.64,
    sx: n <= 6 ? 1 : n <= 9 ? 1.05 : n <= 12 ? 1.1 : 1.14,        // 座位圈左右拉寬一點（人多時兩側的人才不會互相擋住）
    phi: n <= 6 ? 1.12 : n <= 9 ? 1.05 : 0.94,                    // 劇場鏡頭的俯角（離天頂的弧度）：人多時看得高一點，橢圓才不會太扁
    eq: n <= 6 ? 0.15 : n <= 9 ? 0.5 : 0.9,                       // 前排縮小的程度（0＝照透視、1＝跟最後排一樣大）
    ss: 1.4, rt: 1, top: 0.78
  };

  // 場景物件（建好之後才有）
  const R = {};
  const live = new Set();                                         // 進行中的特效：{ update(dt, t) → false 就結束 }
  let fpsUntil = 0;
  const busy = (ms) => { fpsUntil = Math.max(fpsUntil, performance.now() + (ms || 1200)); S.fps = 0; };

  /* ───────── 建景 ───────── */
  const matFor = materialTable();
  const instanced = (geo, mat, count, o) => {
    const m = new T.InstancedMesh(geo, mat, count);
    m.castShadow = !!(o && o.cast); m.receiveShadow = !(o && o.receive === false);
    m.frustumCulled = false; m.instanceMatrix.setUsage(DYN);
    const id = new T.Matrix4(); for (let i = 0; i < count; i++) m.setMatrixAt(i, id);
    if (o && o.color) { const c = new T.Color(1, 1, 1); for (let i = 0; i < count; i++) m.setColorAt(i, c); m.instanceColor.setUsage(DYN); }
    return m;
  };

  // 地板的環境反射：材質沒有自己的 envMap 時，three.js 會忽略材質的 envMapIntensity、一律用場景的強度，
  // 鏡面地板就整片反成藍白色（低角度看過去最明顯）。把場景的環境貼圖直接指定給地板，引擎原本調低的強度才會生效；
  // 沒有倒影的畫質再壓低一半
  function tameFloor() {
    const m = R.floor && R.floor.material;
    if (!m || !sc.environment) return;
    if (m.envMap !== sc.environment) { m.envMap = sc.environment; m.needsUpdate = true; }
    if (!Q.reflect && !m.userData.wwTamed) { m.envMapIntensity *= 0.5; m.userData.wwTamed = true; }
  }
  function buildRoom() {
    // 黑石地板（高、中畫質有柔和的倒影；低畫質是高拋光＋環境反射）
    const floor = FX.mirrorFloor(16, { shape: 'circle', color: '#16131a', strength: 0.24, blur: 0.6, polish: 0.78, repeat: [3, 3] });
    floor.userData.noPick = true; sc.add(floor); R.floor = floor;
    tameFloor();
    // 環境：暗的石廳、後方窗光、上方暖光（金屬才有東西可反射）
    W3D.env.define('ww-theater', (h) => {
      h.dome('#0e0c16', '#100d16', '#050407');
      h.panel('#a9bdf2', 2.6, [0, 4.6, -9], [14, 5.5]);
      h.panel('#ffd6a0', 6, [0, 9, 0], [3.5, 3.5]);
      h.panel('#ffdcae', 2.4, [0, 6.5, -7.5], [12, 4]);
      h.panel('#ffd2a0', 1.4, [0, 5, 8], [10, 4]);
      h.panel('#5c1426', 1.5, [-8.5, 3, 1], [6, 7]);
      h.panel('#5c1426', 1.5, [8.5, 3, 1], [6, 7]);
      h.panel('#0a0809', 1, [0, -7, 0], [40, 40]);
    });
    S.setEnv('ww-theater', { intensity: 0.5 });
  }

  function buildHall(root) {
    const parts = partsOf(root), nodes = {};
    parts.forEach((p) => { (nodes[p.node] = nodes[p.node] || []).push(p); });
    const lists = new Map(), put = (mat, g) => { if (!lists.has(mat)) lists.set(mat, []); lists.get(mat).push(g); };
    const sc4 = new T.Matrix4().makeScale(HS, HS, HS), m4 = new T.Matrix4();
    const socks = []; root.traverse((o) => { if (/^SOCKET_bay_\d+$/.test(o.name)) socks.push(o); });
    socks.sort((a, b) => +a.name.slice(11) - +b.name.slice(11));
    // 兩間之間的柱子（多邊形後殿的頂點）：布幕掛在第 4／5 間（左）與第 1／2 間（右）的柱子前面
    const bayC = socks.map((s) => new T.Vector3().setFromMatrixPosition(s.matrixWorld));
    const pillar = (i) => { const a = bayC[i], b = bayC[i + 1]; if (!a || !b) return new T.Vector3(i < 3 ? 2 : -2, 0, -3); const d = a.clone().add(b).setY(0).normalize(); return d.multiplyScalar(a.length() / Math.cos(a.angleTo(b) / 2) * HS - 0.34); };
    R.curtainAt = [pillar(4), pillar(1)];
    const winPos = [];
    socks.forEach((s) => {
      const kind = s.userData.extras && s.userData.extras.kind;
      const src = nodes[kind === 'clock' ? 'SM_BayClock' : 'SM_BayWindow'] || [];
      m4.multiplyMatrices(sc4, s.matrixWorld);
      src.forEach((p) => put(p.mat, p.geo.clone().applyMatrix4(m4)));
      if (kind !== 'clock') winPos.push({ pos: new T.Vector3().setFromMatrixPosition(s.matrixWorld).multiplyScalar(HS), quat: new T.Quaternion().setFromRotationMatrix(s.matrixWorld) });
    });
    (nodes.SM_HallEnds || []).forEach((p) => put(p.mat, p.geo.clone().applyMatrix4(sc4)));
    parts.forEach((p) => p.geo.dispose());
    const g = new T.Group(); g.name = 'ww:hall';
    lists.forEach((geos, mat) => {
      const geo = mergeSafe(geos);
      let mesh;
      if (mat === 'canvas_glass') {
        const gm = new T.ShaderMaterial({
          uniforms: { uMap: { value: (() => { const gt = glassTex(); gt.flipY = false; return gt; })() }, uDay: { value: phase === 'day' ? 1 : 0 }, uK: { value: 1 }, uTime: W3D.time },
          vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
          fragmentShader: `uniform sampler2D uMap; uniform float uDay; uniform float uK; uniform float uTime; varying vec2 vUv; varying vec3 vW;
            void main(){ vec3 c = texture2D( uMap, vUv ).rgb; float l = dot( c, vec3( 0.299, 0.587, 0.114 ) );
              vec3 night = mix( vec3( l ) * vec3( 0.5, 0.66, 1.3 ), c * vec3( 0.5, 0.62, 1.25 ), 0.6 ) * 1.25;
              vec3 day = c * vec3( 1.35, 1.15, 0.92 ) * 1.9;
              vec3 o = mix( night, day, uDay );
              float sh = 0.9 + 0.1 * sin( uTime * 0.5 + vW.x * 2.7 + vUv.y * 4.0 );
              gl_FragColor = vec4( o * uK * sh, 1.0 );
              #include <tonemapping_fragment>
              #include <colorspace_fragment>
            }`
        });
        gm.userData.w3dKeep = true;
        mesh = new T.Mesh(geo, gm); mesh.userData.noPick = true; R.glass = gm;
      } else {
        mesh = new T.Mesh(geo, matFor(mat));
        mesh.castShadow = mat === 'concrete_stone'; mesh.receiveShadow = true;
      }
      mesh.name = 'ww:hall:' + mat; g.add(mesh);
    });
    sc.add(g); R.hall = g; R.windows = winPos;
    const ck = root.getObjectByName('SOCKET_clock');
    R.clockAt = ck ? new T.Vector3().setFromMatrixPosition(ck.matrixWorld).multiplyScalar(HS) : new T.Vector3(0, 3.2 * HS, -4.37 * HS);
  }

  function buildTable(root) {
    root.traverse((o) => { if (o.isMesh) { o.material = matFor(o.material && o.material.name); o.castShadow = true; o.receiveShadow = true; } });
    const box = new T.Box3().setFromObject(root);
    LAY.rt = Math.max(0.6, Math.min(box.max.x, -box.min.x, box.max.z, -box.min.z));
    const tc = root.getObjectByName('SOCKET_table_center'); if (tc) LAY.top = tc.getWorldPosition(new T.Vector3()).y;
    root.name = 'ww:table'; sc.add(root); R.table = root;
  }

  // 一個 GLB → 每種材質一個 InstancedMesh（count 個實例）
  function instancedModel(root, count, o) {
    const parts = partsOf(root), mats = byMaterial(parts), list = [];
    mats.forEach((geo, mat) => {
      const mm = o && o.material && o.material(mat) ? o.material(mat) : matFor(mat);
      const im = instanced(geo, mm, count, { cast: !(o && o.cast === false), color: !(o && o.color === false) });
      im.name = (o && o.name || 'ww') + ':' + mat; im.userData.mat = mat; list.push(im);
    });
    return list;
  }

  function buildChairs(root) {
    const sock = root.getObjectByName('SOCKET_seat');
    R.seatSock = sock ? sock.getWorldPosition(new T.Vector3()) : new T.Vector3(0, 0.535, 0.03);
    R.chairs = instancedModel(root, Math.max(1, n), { name: 'ww:chair' });
    R.chairs.forEach((m) => sc.add(m));
  }

  function buildStandees(root) {
    // 頭像圖集：4 欄，每格是立牌畫面的比例（寬：高≈0.707）
    const cols = 4, rows = Math.max(1, Math.ceil(n / cols)), cw = tier === 'low' ? 160 : 224, ch = Math.round(cw / 0.707);
    const cv = document.createElement('canvas'); cv.width = cols * cw; cv.height = rows * ch;
    const cx = cv.getContext('2d');
    const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.flipY = false; tex.anisotropy = 4;
    R.portraitCanvas = cv; R.portraitTex = tex;
    const cell = (i) => ({ X: (i % cols) * cw, Y: ((i / cols) | 0) * ch, W: cw, H: ch });
    const drawCell = (i, img) => {
      const s = seats[i], c = cell(i), hue = hueOf(s.name);
      cx.save(); cx.beginPath(); cx.rect(c.X, c.Y, c.W, c.H); cx.clip();
      const g = cx.createLinearGradient(c.X, c.Y, c.X, c.Y + c.H);
      g.addColorStop(0, 'hsl(' + hue + ',34%,30%)'); g.addColorStop(1, 'hsl(' + hue + ',40%,10%)');
      cx.fillStyle = g; cx.fillRect(c.X, c.Y, c.W, c.H);
      if (img) {
        const w = img.width || img.naturalWidth || 1, h = img.height || img.naturalHeight || 1, k = Math.max(c.W / w, c.H * 0.9 / h);
        cx.drawImage(img, c.X + (c.W - w * k) / 2, c.Y + c.H * 0.06, w * k, h * k);
      } else {
        cx.fillStyle = 'rgba(240,215,160,.9)'; cx.font = '600 ' + Math.round(c.W * 0.46) + 'px ' + SERIF; cx.textAlign = 'center'; cx.textBaseline = 'middle';
        cx.fillText(Array.from(s.name || '?')[0] || '?', c.X + c.W / 2, c.Y + c.H * 0.5);
      }
      // 暗角與底部的金色座號帶
      const v = cx.createRadialGradient(c.X + c.W / 2, c.Y + c.H * 0.42, c.W * 0.3, c.X + c.W / 2, c.Y + c.H * 0.5, c.H * 0.72);
      v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(8,4,10,.62)');
      cx.fillStyle = v; cx.fillRect(c.X, c.Y, c.W, c.H);
      const b = cx.createLinearGradient(c.X, c.Y + c.H * 0.8, c.X, c.Y + c.H); b.addColorStop(0, 'rgba(10,6,12,0)'); b.addColorStop(1, 'rgba(10,6,12,.85)');
      cx.fillStyle = b; cx.fillRect(c.X, c.Y + c.H * 0.78, c.W, c.H * 0.22);
      cx.fillStyle = '#f0d696'; cx.font = '600 ' + Math.round(c.W * 0.15) + 'px ' + LATIN; cx.textAlign = 'center'; cx.textBaseline = 'middle';
      cx.fillText(String(s.seat), c.X + c.W / 2, c.Y + c.H * 0.9);
      cx.restore();
      tex.needsUpdate = true;
    };
    seats.forEach((s, i) => {
      drawCell(i, null);
      if (s.avatar) {
        const t = W3D.assets.avatar(s.avatar, s.name, { size: 256 });
        const ok = t && t.userData && t.userData.ready;
        if (ok && ok.then) ok.then((has) => { if (has && !dead && t.image) drawCell(i, t.image); });
      }
    });
    const pm = atlasMaterial(tex, { glow: 0.42, state: true });
    R.portraitMat = pm;
    R.standees = instancedModel(root, Math.max(1, n), { name: 'ww:standee', material: (mat) => (mat === 'canvas_portrait' ? pm : null) });
    const pmesh = R.standees.find((m) => m.userData.mat === 'canvas_portrait');
    if (pmesh) {
      const aCell = new Float32Array(Math.max(1, n) * 4), aState = new Float32Array(Math.max(1, n) * 4);
      seats.forEach((s, i) => { const c = cell(i); aCell.set([c.X / cv.width, c.Y / cv.height, c.W / cv.width, c.H / cv.height], i * 4); });
      pmesh.geometry.setAttribute('aCell', new T.InstancedBufferAttribute(aCell, 4));
      const st = new T.InstancedBufferAttribute(aState, 4); st.setUsage(DYN); pmesh.geometry.setAttribute('aState', st);
      R.portraitMesh = pmesh;
    }
    R.standees.forEach((m) => sc.add(m));
  }

  function buildClock(root) {
    const g = new T.Group(); g.name = 'ww:clock';
    const hands = {};
    [...root.children].forEach((o) => {
      if (!/^SM_Clock/.test(o.name)) return;
      o.traverse((m) => {
        if (!m.isMesh) return;
        const nm = m.material && m.material.name;
        if (nm === 'canvas_clockFace') {
          const t = clockTex(); t.flipY = false;
          m.material = new T.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: new T.Color(0xffffff), emissiveIntensity: 0.32, roughness: 0.45, metalness: 0.1 });
          m.material.userData.w3dKeep = true; R.clockFace = m.material;
        } else m.material = matFor(nm);
        m.castShadow = false; m.receiveShadow = true;
      });
      if (o.name === 'SM_ClockHour') hands.hour = o; else if (o.name === 'SM_ClockMinute') hands.minute = o; else if (o.name === 'SM_ClockTimer') hands.timer = o;
    });
    if (hands.timer) hands.timer.traverse((m) => { if (m.isMesh) m.material = M.lacquer({ color: '#b0182e' }); });
    g.add(root); root.scale.setScalar(HS); g.position.copy(R.clockAt);
    sc.add(g); R.clock = g; R.hands = hands;
  }

  function buildCandelabras(root) {
    const flames = []; root.traverse((o) => { if (/^SOCKET_flame_/.test(o.name)) flames.push(o.getWorldPosition(new T.Vector3())); });
    R.cbFlames = flames;
    R.candelabras = instancedModel(root, 4, { name: 'ww:candelabra', color: false });     // 第 3、4 座只在開場的門口出現
    R.candelabras.forEach((m) => { m.count = 2; sc.add(m); });
  }

  function buildCurtains(root) {
    R.curtains = instancedModel(root, 2, { name: 'ww:curtain', color: false, cast: false });
    R.curtains.forEach((m) => sc.add(m));
  }

  // 桌上的小東西：座號牌、蠟燭、身份牌、光圈、票、警徽、棄票盤；還有燭火、光暈、舞台光錐
  function buildTabletop() {
    const N = Math.max(1, n);
    // 座號牌：黃銅底板＋琺瑯數字面
    R.plates = instanced(G.roundedBox(0.13, 0.08, 0.016, 0.006, 2), brassM({ polish: 0.7 }), N, { cast: false });
    const numGeo = new T.PlaneGeometry(0.104, 0.064);
    const aNum = new Float32Array(N * 4);
    seats.forEach((s, i) => { const k = (s.seat - 1) % 16; aNum.set([(k % 4) / 4, 1 - (((k / 4) | 0) + 1) / 4, 0.8, 0], i * 4); });
    const numAttr = new T.InstancedBufferAttribute(aNum, 4); numAttr.setUsage(DYN);
    numGeo.setAttribute('aNum', numAttr);
    const numMat = new T.ShaderMaterial({
      uniforms: { uMap: { value: numTex() }, uLight: { value: 0.5 } },
      vertexShader: 'attribute vec4 aNum; varying vec2 vUv; varying vec2 vG; void main(){ vUv = aNum.xy + vec2( 0.0039 + uv.x * 0.2422, 0.0508 + uv.y * 0.1484 ); vG = aNum.zw; vec4 p = vec4( position, 1.0 ); \n#ifdef USE_INSTANCING\n p = instanceMatrix * p; \n#endif\n gl_Position = projectionMatrix * modelViewMatrix * p; }',
      fragmentShader: 'uniform sampler2D uMap; uniform float uLight; varying vec2 vUv; varying vec2 vG; void main(){ vec4 t = texture2D( uMap, vUv ); vec3 c = t.rgb * ( uLight + vG.x * 1.15 ) * ( 1.0 - vG.y * 0.72 ); gl_FragColor = vec4( c, 1.0 );\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'
    });
    numMat.userData.w3dKeep = true;
    R.nums = instanced(numGeo, numMat, N, { receive: false }); R.numAttr = numAttr;
    // 每個座位一支矮蠟燭（燭台＋蠟）
    R.waxes = instanced(G.lathe([[0, 0], [0.026, 0], [0.026, 0.1], [0.022, 0.106], [0.008, 0.1], [0, 0.098]], 16), M.wax({ color: '#ece0c4' }), N, { cast: false });
    R.dishes = instanced(G.lathe([[0, 0], [0.05, 0], [0.056, 0.008], [0.05, 0.012], [0.03, 0.01], [0.03, 0.02], [0, 0.02]], 20), brassM({ polish: 0.7 }), N, { cast: false });
    // 燭火（座位 n 支＋兩座燭台各 5 支＋開場門口兩座各 5 支）
    const NF = N + 20;
    const flameGeo = G.lathe([[0, 0], [0.0075, 0.006], [0.0105, 0.018], [0.008, 0.034], [0.0035, 0.052], [0, 0.066]], 12, { smooth: 14 });
    const fl = new Float32Array(NF * 2); for (let i = 0; i < NF; i++) { fl[i * 2] = i * 2.7 + 0.4; fl[i * 2 + 1] = 1; }
    const flAttr = new T.InstancedBufferAttribute(fl, 2); flAttr.setUsage(DYN); flameGeo.setAttribute('aFl', flAttr);
    const flameMat = new T.ShaderMaterial({
      uniforms: { uTime: W3D.time, uColor: { value: col('#ffb14a') } },
      vertexShader: `attribute vec2 aFl; uniform float uTime; varying float vH; varying float vK;
        void main(){ vH = position.y / 0.066; vK = aFl.y; vec3 p = position; float w = vH * vH, ph = aFl.x;
          p.x += sin( uTime * 9.0 + ph ) * 0.004 * w + sin( uTime * 23.0 + ph * 2.0 ) * 0.0015 * w; p.z += cos( uTime * 7.3 + ph ) * 0.003 * w; p.y *= 1.0 + sin( uTime * 13.0 + ph ) * 0.06;
          vec4 q = vec4( p, 1.0 );
          #ifdef USE_INSTANCING
            q = instanceMatrix * q;
          #endif
          gl_Position = projectionMatrix * modelViewMatrix * q; }`,
      fragmentShader: `uniform vec3 uColor; varying float vH; varying float vK;
        void main(){ vec3 core = vec3( 1.0, 0.96, 0.82 ), blue = vec3( 0.25, 0.42, 1.0 );
          vec3 c = mix( blue * 0.9, core, smoothstep( 0.0, 0.22, vH ) ); c = mix( c, uColor, smoothstep( 0.35, 1.0, vH ) );
          float a = smoothstep( 0.0, 0.06, vH ) * ( 1.0 - smoothstep( 0.72, 1.0, vH ) );
          gl_FragColor = vec4( c * 2.6 * vK * a, 1.0 );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, blending: T.AdditiveBlending
    });
    flameMat.userData.w3dKeep = true;
    R.flames = instanced(flameGeo, flameMat, NF, { receive: false }); R.flames.userData.noReflect = false; R.flAttr = flAttr; R.NF = NF;
    // 光暈：面向鏡頭的柔光點（每支燭火一個，燭台再加一個大的）
    const NH = NF + 4;
    const haloGeo = new T.PlaneGeometry(1, 1);
    const ha = new Float32Array(NH * 3); for (let i = 0; i < NH; i++) ha.set([0.26, 1, i * 1.7], i * 3);
    const haAttr = new T.InstancedBufferAttribute(ha, 3); haAttr.setUsage(DYN); haloGeo.setAttribute('aHalo', haAttr);
    const haloMat = new T.ShaderMaterial({
      uniforms: { uTime: W3D.time, uColor: { value: col('#ffbe6e') } },
      vertexShader: `attribute vec3 aHalo; uniform float uTime; varying vec2 vUv; varying float vK;
        void main(){ vUv = uv; float ph = aHalo.z; float f = 0.86 + 0.09 * sin( uTime * 11.0 + ph ) + 0.05 * sin( uTime * 23.7 + ph * 2.3 );
          vK = aHalo.y * f; vec4 c = vec4( 0.0, 0.0, 0.0, 1.0 );
          #ifdef USE_INSTANCING
            c = instanceMatrix * c;
          #endif
          vec4 mv = modelViewMatrix * c; mv.xy += position.xy * aHalo.x * ( 0.94 + 0.06 * f ); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uColor; varying vec2 vUv; varying float vK;
        void main(){ float d = length( vUv * 2.0 - 1.0 ); float a = 1.0 - smoothstep( 0.0, 1.0, d ); a = a * a * 0.62;
          gl_FragColor = vec4( uColor * a * vK, 1.0 );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, blending: T.AdditiveBlending
    });
    haloMat.userData.w3dKeep = true;
    R.halos = instanced(haloGeo, haloMat, NH, { receive: false }); R.haAttr = haAttr; R.NH = NH;
    R.halos.userData.noReflect = true;
    // 座位光圈（選取、目標、警上、PK…）：平貼在桌面，加法混合
    const auraGeo = new T.PlaneGeometry(1, 1); auraGeo.rotateX(-PI / 2);
    R.auras = instanced(auraGeo, new T.MeshBasicMaterial({ map: auraTex(), transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }), N, { receive: false, color: true });
    R.auras.material.userData.w3dKeep = true; R.auras.userData.noReflect = true;
    // 舞台光錐（發言、警上、PK、選定）
    const coneGeo = new T.CylinderGeometry(0.05, 0.5, 1, 28, 1, true); coneGeo.translate(0, -0.5, 0);
    const cm = coneMaterial(); cm.userData.w3dKeep = true;
    R.cones = instanced(coneGeo, cm, N, { receive: false, color: true }); R.cones.userData.noReflect = true;
    // 身份牌（背面朝上；正面是公開揭曉時才指定的圖集格子）
    const cardGeo = cardGeometry(CW, CH, 0.012, 0.0035);
    const faceCv = document.createElement('canvas'); faceCv.width = 8; faceCv.height = 8;
    const faceTex = new T.CanvasTexture(faceCv); faceTex.colorSpace = T.SRGBColorSpace; faceTex.anisotropy = 4;
    const frontMat = atlasMaterial(faceTex, {});
    const backMat = new T.MeshStandardMaterial({ map: backTexFallback(), roughness: 0.55 }); backMat.userData.w3dKeep = true;
    const edgeMat = new T.MeshStandardMaterial({ color: 0xe6dcc6, roughness: 0.8 }); edgeMat.userData.w3dKeep = true;
    R.cards = instanced(cardGeo, [frontMat, backMat, edgeMat], N, { cast: true });
    const aCell = new Float32Array(N * 4); for (let i = 0; i < N; i++) aCell.set([0, 0, 1, 1], i * 4);
    const cellAttr = new T.InstancedBufferAttribute(aCell, 4); cellAttr.setUsage(DYN); cardGeo.setAttribute('aCell', cellAttr);
    R.cardCell = cellAttr; R.faceCv = faceCv; R.faceTex = faceTex; R.backMat = backMat; R.frontMat = frontMat;
    R.cardState = seats.map((s) => ({ s, pos: new T.Vector3(), yaw: 0, flip: 0, raise: 0, lift: 0, scale: 0, spin: 0, role: null }));
    // 票：黃銅硬幣、警長的金星（1.5 票）、狼隊夜裡的紅幣
    R.tok = {
      coin: { mesh: instanced(coinGeometry(0.05, 0.014), brassM({ polish: 0.8 }), 40, { cast: true }), cap: 40, used: [] },
      star: { mesh: instanced(starCoinGeometry(0.066, 0.018), M.gold({ color: '#f1c76a' }), 6, { cast: true }), cap: 6, used: [] },
      wolf: { mesh: instanced(coinGeometry(0.05, 0.014), M.lacquer({ color: '#9e1028' }), 10, { cast: true }), cap: 10, used: [] }
    };
    Object.values(R.tok).forEach((t) => { t.mesh.count = 0; });
    // 棄票盤
    const dish = new T.Mesh(G.lathe([[0, 0], [0.09, 0], [0.105, 0.009], [0.112, 0.024], [0.105, 0.027], [0.094, 0.012], [0, 0.01]], 36), brassM({ polish: 0.45 }));
    dish.castShadow = true; dish.receiveShadow = true; dish.name = 'ww:abstain'; R.dish = dish;
    // 警徽：金色星章
    const badge = new T.Mesh(starCoinGeometry(0.09, 0.024), M.gold({ color: '#f3c96c' }));
    badge.visible = false; badge.castShadow = true; badge.name = 'ww:badge'; R.badge = badge; R.badgeState = { holder: null, pos: new T.Vector3(), k: 0, kT: 0, fly: null };
    sc.add(R.plates, R.nums, R.waxes, R.dishes, R.flames, R.halos, R.auras, R.cones, R.cards, R.tok.coin.mesh, R.tok.star.mesh, R.tok.wolf.mesh, dish, badge);
  }

  function buildLights() {
    const hemi = new T.HemisphereLight('#7d8cc4', '#1e130c', 0.4); sc.add(hemi);
    // 月光／日光：從後牆外斜射進來（牆會投影，窗的形狀落在地上）
    const key = W3D.light.key({ color: '#a4b8ff', intensity: 1.6, pos: [-2.2, 8.5, -9.5], target: [0, 0, 0.6], area: 6.2, far: 30, shadowSize: 2048, bias: -0.0005, normalBias: 0.035, soft: 4 });
    sc.add(key, key.target);
    const tableLight = W3D.light.point({ color: '#ffb36a', intensity: 5, distance: 7, pos: [0, 1.55, 0.1] }); sc.add(tableLight);
    const fill = W3D.light.point({ color: '#ffc48a', intensity: 0, distance: 9, pos: [0, 3.9, 2.6] }); sc.add(fill);     // 開場時的「場燈」
    const cbLights = [];
    const nCb = tier === 'high' ? 2 : tier === 'mid' ? 1 : 0;
    for (let i = 0; i < nCb; i++) { const l = W3D.light.point({ color: '#ffad5c', intensity: 4, distance: 5.5, pos: [0, 1.7, 0] }); sc.add(l); cbLights.push(l); }
    const spot = W3D.light.spot({ color: '#ffe0b0', intensity: 0, angle: 0.3, penumbra: 0.75, pos: [0, 4.6, 1.5], target: [0, 1, 0], distance: 12, shadow: false });
    sc.add(spot, spot.target);
    const fxl = W3D.light.point({ color: '#ffffff', intensity: 0, distance: 4.5, pos: [0, 1.4, 0] }); sc.add(fxl);
    R.L = { hemi, key, tableLight, fill, cbLights, spot, fxl };
    // 窗光：每扇窗一道斜射的光柱（數量看畫質）
    const ws = (R.windows || []).slice().sort((a, b) => Math.abs(a.pos.x) - Math.abs(b.pos.x));
    const nShaft = tier === 'high' ? 4 : tier === 'mid' ? 2 : 1;
    const dir = new T.Vector3().subVectors(key.target.position, key.position).normalize();
    R.shafts = ws.slice(0, nShaft).map((w) => {
      const s = FX.lightShaft({ length: 5.2, radius: 0.95, top: 0.34, color: '#9db8ff', intensity: 0.16 });
      s.position.copy(w.pos).setY((1.4 + 1.6) * HS + 0.45); s.position.addScaledVector(dir, 0.2);
      s.quaternion.setFromUnitVectors(new T.Vector3(0, -1, 0), dir);
      s.material.userData.w3dKeep = true; sc.add(s); return s;
    });
    // 浮塵
    R.dust = FX.dust(150, [7, 4.2, 6], { color: '#d8c8ff', size: 0.022, opacity: 0.45 });
    R.dust.position.set(0, 2.2, -0.8); sc.add(R.dust);
  }

  /* ───────── 版面：座位圈、桌上的位置、椅子與燭台 ───────── */
  const tmpM = new T.Matrix4(), tmpQ = new T.Quaternion(), tmpE = new T.Euler(0, 0, 0, 'YXZ'), tmpP = new T.Vector3(), tmpS = new T.Vector3(), tmpC = new T.Color(), ONE = new T.Vector3(1, 1, 1), UP = new T.Vector3(0, 1, 0);
  let homeCam = new T.Vector3(0, 4, 8);                            // 預設鏡頭的位置（椅子朝它偏一點）
  function layout() {
    if (!R.chairs) return;
    const ring = TT.ring(n, { radius: LAY.rc, gap: LAY.gap, dir: 1, even: 'screen', pitch: 0.5 });
    LAY.ss = clamp((ring.room || 1) * 0.8 / SW, 1.12, 1.62);
    const rt = LAY.rt, top = LAY.top;
    // 人多的時候，靠鏡頭的座位（透視上本來就比較大）縮小一點，跟後排在畫面上差不多大，前排才不會把旁邊的人擋住
    const dists = ring.map((r) => homeCam.distanceTo(tmpP.copy(r.pos).setX(r.pos.x * LAY.sx))), dMax = Math.max.apply(null, dists.concat([1e-3]));
    seats.forEach((s, i) => {
      const r = ring[i]; s.ang = r.deg; s.pos.copy(r.pos); s.pos.x *= LAY.sx; s.out.copy(s.pos).setY(0).normalize(); s.yawC = Math.atan2(-s.pos.x, -s.pos.z);
      s.k = lerp(1, clamp(dists[i] / dMax, 0.72, 1), LAY.eq);
      const front = clamp(Math.sin(r.deg * D2R) + 0.25, 0, 1);       // 越靠鏡頭的座位越要朝向鏡頭（立牌與椅背才不會被擋）
      const toCam = Math.atan2(homeCam.x - s.pos.x, homeCam.z - s.pos.z);
      s.yawChair = yawMix(s.yawC, toCam, 0.18 + 0.5 * front);
      tmpQ.setFromAxisAngle(UP, s.yawChair);
      s.base.copy(R.seatSock).multiplyScalar(s.k).applyQuaternion(tmpQ).add(s.pos); s.base.y = R.seatSock.y * s.k + 0.004;
      s.base.addScaledVector(new T.Vector3(Math.sin(s.yawChair), 0, Math.cos(s.yawChair)), 0.03 * s.k);
      const a = r.deg * D2R, ca = Math.cos(a), sa = Math.sin(a), tan = new T.Vector3(-sa, 0, ca);
      s.plaque.set(ca * rt * 0.9, top, sa * rt * 0.9);
      s.candle.set(ca * rt * 0.84, top, sa * rt * 0.84).addScaledVector(tan, 0.15);
      s.card.set(ca * rt * 0.66, top + 0.002, sa * rt * 0.66);
      s.cardYaw = Math.atan2(ca, sa);
      s.stack.set(ca * rt * 0.42, top, sa * rt * 0.42);
      s.aura.set(ca * rt * 0.82, top + 0.004, sa * rt * 0.82);
      // 椅子
      tmpM.compose(s.pos, tmpQ, tmpS.set(s.k, s.k, s.k));
      R.chairs.forEach((m) => m.setMatrixAt(i, tmpM));
      // 座號牌：立在桌緣、面向鏡頭、往後仰一點
      const py = Math.atan2(homeCam.x - s.plaque.x, homeCam.z - s.plaque.z);
      tmpE.set(-0.32, py, 0); tmpQ.setFromEuler(tmpE);
      tmpP.copy(s.plaque).setY(top + 0.042);
      R.plates.setMatrixAt(i, tmpM.compose(tmpP, tmpQ, ONE));
      tmpP.add(new T.Vector3(0, 0, 0.0085).applyQuaternion(tmpQ));
      R.nums.setMatrixAt(i, tmpM.compose(tmpP, tmpQ, ONE));
      // 蠟燭
      R.dishes.setMatrixAt(i, tmpM.compose(s.candle, tmpQ.identity(), ONE));
      tmpP.copy(s.candle).setY(top + 0.018);
      R.waxes.setMatrixAt(i, tmpM.compose(tmpP, tmpQ, ONE));
      tmpP.setY(top + 0.018 + 0.106);
      R.flames.setMatrixAt(i, tmpM.compose(tmpP, tmpQ, ONE));
      R.halos.setMatrixAt(i, tmpM.makeTranslation(tmpP.x, tmpP.y + 0.035, tmpP.z));
      R.auras.setMatrixAt(i, tmpM.compose(s.aura, tmpQ.identity(), tmpS.set(0.56, 1, 0.56)));
      const cs = R.cardState[i];
      if (!cs.placed) { cs.pos.copy(s.card); cs.yaw = s.cardYaw; }
    });
    // 兩座燭台：後方兩側，在座位圈外面
    const cbR = LAY.rc + 0.98, cbA = [231, 309].map((d) => d * D2R);
    R.cbPos = cbA.map((a) => new T.Vector3(Math.cos(a) * cbR, 0, Math.sin(a) * cbR));
    R.cbPos.forEach((p, k) => {
      tmpQ.setFromAxisAngle(UP, k ? -0.6 : 0.6);
      R.candelabras.forEach((m) => m.setMatrixAt(k, tmpM.compose(p, tmpQ, ONE)));
      R.cbFlames.forEach((f, j) => {
        tmpP.copy(f).applyQuaternion(tmpQ).add(p);
        R.flames.setMatrixAt(n + k * 5 + j, tmpM.compose(tmpP, tmpQ.identity(), tmpS.set(1.7, 1.7, 1.7)));
        R.halos.setMatrixAt(n + k * 5 + j, tmpM.makeTranslation(tmpP.x, tmpP.y + 0.06, tmpP.z));
        tmpQ.setFromAxisAngle(UP, k ? -0.6 : 0.6);
      });
      R.halos.setMatrixAt(R.NF + k, tmpM.makeTranslation(p.x, 1.62, p.z));
      if (R.L && R.L.cbLights[k]) R.L.cbLights[k].position.set(p.x, 1.72, p.z);
    });
    const ha = R.haAttr.array;
    for (let i = 0; i < n; i++) { ha[i * 3] = 0.24; }
    for (let i = n; i < n + 10; i++) ha[i * 3] = 0.3;
    ha[R.NF * 3] = 0.8; ha[(R.NF + 1) * 3] = 0.8;
    R.haAttr.needsUpdate = true;
    doorProps(null);
    // 布幕：掛在兩側窗與窗之間的柱子前（後殿第 1／2 間、第 4／5 間的交界），把鐘和兩扇窗框成一個舞台；
    // 右邊那一幅轉 180°（絲絨是雙面材質）看起來就像左右對稱
    R.curtainAt.forEach((p, k) => {
      const yaw = Math.atan2(-p.x, -p.z) + (k ? PI : 0);
      tmpQ.setFromAxisAngle(UP, yaw);
      R.curtains.forEach((m) => m.setMatrixAt(k, tmpM.compose(p, tmpQ, tmpS.set(HS * 0.96, HS * 0.98, HS * 0.96))));
    });
    R.dish.position.set(0, top, rt * 0.56);
    [R.chairs, R.candelabras, R.curtains].forEach((list) => list.forEach((m) => { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); }));
    [R.plates, R.nums, R.dishes, R.waxes, R.flames, R.halos, R.auras].forEach((m) => { m.instanceMatrix.needsUpdate = true; });
    homeCam = framePose('theater').pos.clone();
    layoutDirty = true;
  }

  /* ───────── 鏡頭 ───────── */
  const fitCam = new T.PerspectiveCamera(34, 1, 0.1, 80), pv = new T.Vector3();
  let poses = {}, layoutDirty = true, idleAt = 0, userCam = false, followSeat = null, camTween = null, layoutN = 0;
  const camLast = [NaN, NaN, NaN, NaN, NaN, NaN, NaN, NaN];
  function safeRect() {
    const W = Math.max(1, host.clientWidth), H = Math.max(1, host.clientHeight);
    const topInset = Math.min(60, H * 0.1) + 4;
    return { W, H, x0: 6, x1: W - 6, y0: topInset, y1: H - 52 };
  }
  // 把一組點放進畫面的安全範圍：固定俯角與方位，調整距離與注視點
  function fit(points, phi, theta, fov, safe) {
    const W = safe.W, H = safe.H;
    fitCam.fov = fov; fitCam.aspect = W / H; fitCam.updateProjectionMatrix();
    const dir = new T.Vector3(Math.sin(phi) * Math.sin(theta), Math.cos(phi), Math.sin(phi) * Math.cos(theta));
    const L = new T.Vector3(); points.forEach((p) => L.add(p)); L.multiplyScalar(1 / Math.max(1, points.length));
    let d = 9;
    const right = new T.Vector3(), up = new T.Vector3();
    for (let it = 0; it < 48; it++) {
      fitCam.position.copy(L).addScaledVector(dir, d); fitCam.lookAt(L); fitCam.updateMatrixWorld();
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      points.forEach((p) => { pv.copy(p).project(fitCam); const x = (pv.x * 0.5 + 0.5) * W, y = (-pv.y * 0.5 + 0.5) * H; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; });
      const sx = (x1 - x0) / (safe.x1 - safe.x0), sy = (y1 - y0) / (safe.y1 - safe.y0), s = Math.max(sx, sy);
      const wpp = 2 * d * Math.tan(fov * D2R / 2) / H;
      right.setFromMatrixColumn(fitCam.matrixWorld, 0); up.setFromMatrixColumn(fitCam.matrixWorld, 1);
      const ox = ((x0 + x1) / 2 - (safe.x0 + safe.x1) / 2) * wpp, oy = ((y0 + y1) / 2 - (safe.y0 + safe.y1) / 2) * wpp;
      L.addScaledVector(right, ox * 0.9).addScaledVector(up, -oy * 0.9);
      d *= 1 + (s - 1) * 0.8;
      if (Math.abs(s - 1) < 0.003 && Math.abs(ox) + Math.abs(oy) < wpp * 0.6) break;
    }
    return { pos: L.clone().addScaledVector(dir, d), look: L.clone(), fov, dist: d };
  }
  const ssOf = (s) => LAY.ss * (s.k || 1);
  function standeeTop(s, k) { return s.base.clone().setY(s.base.y + SH * ssOf(s) * (k == null ? 1 : k)); }
  function framePose(kind) {
    const safe = safeRect();
    if (kind === 'top') {
      const pts = [];
      seats.forEach((s) => { pts.push(s.pos.clone().addScaledVector(s.out, 0.32).setY(0.6), s.base.clone().setY(s.base.y + 0.3)); });
      pts.push(new T.Vector3(0, LAY.top, LAY.rt), new T.Vector3(0, LAY.top, -LAY.rt));
      return fit(pts, 0.16, 0, 38, { W: safe.W, H: safe.H, x0: safe.x0 + 8, x1: safe.x1 - 8, y0: safe.y0 + 16, y1: safe.y1 - 14 });
    }
    if (kind === 'first') {
      const s = viewer && viewer.st.alive !== false ? viewer : null;
      if (s) {
        const eye = s.base.clone().setY(s.base.y + SH * ssOf(s) * 0.82).addScaledVector(s.out, 0.08);
        return { pos: eye, look: new T.Vector3(-s.out.x * 0.35, LAY.top + 0.06, -s.out.z * 0.35), fov: 60 };
      }
      return { pos: new T.Vector3(0, 1.36, LAY.rc + 0.55), look: new T.Vector3(0, LAY.top + 0.05, -0.2), fov: 58 };
    }
    if (kind === 'finale') {
      const pts = [];
      seats.forEach((s) => { pts.push(s.card.clone().setY(LAY.top + 0.22), s.card.clone().setY(LAY.top)); pts.push(s.pos.clone().addScaledVector(s.out, 0.2).setY(0.9)); });
      return fit(pts, 0.62, 0, 36, { W: safe.W, H: safe.H, x0: safe.x0 + 6, x1: safe.x1 - 6, y0: safe.y0 + 10, y1: safe.y1 - 10 });
    }
    // 劇場：鐘、窗、所有立牌、桌子前緣
    const pts = [];
    seats.forEach((s) => {
      const t = standeeTop(s); pts.push(t, s.base.clone().setY(s.base.y - 0.06));
      pts.push(t.clone().addScaledVector(new T.Vector3(Math.cos(s.ang * D2R + PI / 2), 0, Math.sin(s.ang * D2R + PI / 2)), SW * ssOf(s) * 0.5));
      pts.push(t.clone().addScaledVector(new T.Vector3(Math.cos(s.ang * D2R + PI / 2), 0, Math.sin(s.ang * D2R + PI / 2)), -SW * ssOf(s) * 0.5));
    });
    pts.push(new T.Vector3(0, LAY.top, LAY.rt + 0.05));
    if (R.clockAt) pts.push(R.clockAt.clone().setY(R.clockAt.y + 0.82 * HS));
    return fit(pts, LAY.phi, 0, 34, safe);
  }
  function setLimits() {
    const p = poses.theater; if (!p) return;
    const off = p.pos.clone().sub(p.look), phi = Math.acos(clamp(off.y / off.length(), -1, 1));
    if (camMode === 'theater') rig.set({ minPolar: phi - 0.16, maxPolar: phi + 0.12, minAzimuth: -0.42, maxAzimuth: 0.42, minDist: p.dist * 0.8, maxDist: p.dist * 1.14, rotate: true, zoom: true });
    else if (camMode === 'top') rig.set({ minPolar: 0.02, maxPolar: 0.5, minAzimuth: -0.6, maxAzimuth: 0.6, minDist: poses.top.dist * 0.8, maxDist: poses.top.dist * 1.15, rotate: true, zoom: true });
    else rig.set({ minPolar: 0.6, maxPolar: 2.2, minAzimuth: -Infinity, maxAzimuth: Infinity, minDist: 0.4, maxDist: 6, rotate: false, zoom: false });
  }
  function computePoses() { poses = { theater: framePose('theater'), top: framePose('top'), first: framePose('first'), finale: framePose('finale') }; setLimits(); }
  function modePose() {
    if (focusId && seatOf(focusId)) return focusPose(seatOf(focusId));
    if (camMode === 'theater' && follow && followSeat && !userCam) return followPose(followSeat);
    return poses[camMode] || poses.theater;
  }
  function followPose(s) {
    const p = poses.theater, k = 0.22;
    const look = p.look.clone().lerp(new T.Vector3(s.base.x, p.look.y, s.base.z), k);
    const off = p.pos.clone().sub(p.look).multiplyScalar(0.93);
    const az = clamp(Math.atan2(s.base.x, s.base.z + 3) * 0.16, -0.14, 0.14);
    off.applyAxisAngle(UP, az);
    return { pos: look.clone().add(off), look, fov: p.fov };
  }
  // 靠近某個人：前排（面向鏡頭那一側）從外面、正前方看；其他人從桌心那一側看過去（稍微偏向平常鏡頭的方向），
  // 前排與鄰座的立牌都不會擋在中間，背景也會是大廳裡有光的那一面
  function nearPose(s, dist, up, fov, at) {
    const c = standeeTop(s, at == null ? 0.55 : at);
    const out = s.out.clone().setY(0).normalize(), home = homeCam.clone().sub(c).setY(0).normalize();
    const dir = out.dot(home) > 0.3 ? home.multiplyScalar(0.7).addScaledVector(out, 0.3).normalize() : out.negate().multiplyScalar(0.65).addScaledVector(home, 0.35).normalize();
    return { pos: c.clone().addScaledVector(dir, dist).setY(c.y + up), look: c, fov };
  }
  function pairPose(a, b) {
    const pts = [a, b].reduce((l, s) => l.concat([standeeTop(s, 1.2), s.base.clone().setY(LAY.top), chest(s)]), []);
    const safe = safeRect();
    const p = fit(pts, LAY.phi, 0, 38, { W: safe.W, H: safe.H, x0: safe.x0 + 40, x1: safe.x1 - 40, y0: safe.y0 + 50, y1: safe.y1 - 50 });
    if (p.dist < 2.2) p.pos.copy(p.look).addScaledVector(p.pos.clone().sub(p.look).normalize(), 2.2);
    return p;
  }
  function focusPose(s) {
    const p = nearPose(s, 1.75, 0.55, 36);
    p.look = p.look.clone(); p.look.y -= 0.38;                      // 抽屜會蓋住下半個畫面：人放在上半部
    return p;
  }
  function goCam(ms, how) {
    if (!poses.theater) return Promise.resolve(false);
    const p = how || modePose();
    busy((ms || 0) + 400);
    if (!ms || reduced()) { rig.jump({ pos: p.pos.toArray(), look: p.look.toArray(), fov: p.fov }); layoutDirty = true; return Promise.resolve(true); }
    return rig.flyTo({ pos: p.pos.toArray(), look: p.look.toArray(), fov: p.fov }, ms, { ease: 'inOut' });
  }
  rig.on('change', () => { layoutDirty = true; });
  rig.on('start', () => { userCam = true; busy(8000); });
  rig.on('end', () => { idleAt = performance.now(); busy(2000); });
  function onResize() { if (!built) return; computePoses(); goCam(0); layoutDirty = true; }
  const offResize = S.on('resize', onResize);
  // 畫質切換時引擎會換掉材質：新的黃銅一樣關掉各向異性
  const offQuality = S.on('quality', () => { sc.traverse((o) => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(noAniso); }); tameFloor(); });

  /* ───────── 白天／夜晚 ───────── */
  const PH = {
    night: { exposure: 1.0, env: 0.44, hemi: 0.34, hemiSky: col('#6f80c0'), hemiGround: col('#1c120c'), key: 1.25, keyC: col('#a7bbff'), table: 5.2, cb: 4.2, glass: 0, glassK: 1.05, shaftC: col('#9fb8ff'), shaftK: 0.17, portrait: 0.46, num: 0.42, fog: col('#06050a'), bg: col('#06050a'), dust: col('#c9d4ff') },
    day: { exposure: 1.06, env: 0.82, hemi: 0.62, hemiSky: col('#d8d2c6'), hemiGround: col('#3b2a1c'), key: 3.4, keyC: col('#ffe2b4'), table: 3.2, cb: 2.6, glass: 1, glassK: 1.15, shaftC: col('#ffdca0'), shaftK: 0.26, portrait: 0.3, num: 0.62, fog: col('#0f0c10'), bg: col('#0f0c10'), dust: col('#ffe8c0') }
  };
  const blend = { day: phase === 'day' ? 1 : 0, house: 0 };
  let blendTw = null, houseTw = null;
  function applyPhase() {
    if (!R.L) return;
    const a = PH.night, b = PH.day, k = blend.day, h = blend.house, L = R.L;
    S.exposure = lerp(a.exposure, b.exposure, k) + h * 0.04;
    sc.environmentIntensity = lerp(a.env, b.env, k) + h * 0.1;
    L.hemi.intensity = lerp(a.hemi, b.hemi, k) + h * 0.26; L.hemi.color.copy(a.hemiSky).lerp(b.hemiSky, k); L.hemi.groundColor.copy(a.hemiGround).lerp(b.hemiGround, k);
    L.key.intensity = lerp(a.key, b.key, k) * (tier === 'low' ? 0.22 : 1);       // 低畫質沒有陰影：牆擋不住月光，主光要弱很多
    L.key.color.copy(a.keyC).lerp(b.keyC, k);
    L.fill.intensity = h * (tier === 'low' ? 9 : 17);
    const alive = seats.length ? seats.reduce((m, s) => m + (1 - s.st.deadK) * s.st.appear, 0) / seats.length : 1;
    L.tableLight.intensity = lerp(a.table, b.table, k) * (0.45 + 0.55 * alive);
    L.cbLights.forEach((l) => { l.intensity = lerp(a.cb, b.cb, k); });
    if (R.glass) { R.glass.uniforms.uDay.value = k; R.glass.uniforms.uK.value = lerp(a.glassK, b.glassK, k); }
    (R.shafts || []).forEach((s) => { s.material.uniforms.uColor.value.copy(a.shaftC).lerp(b.shaftC, k); s.material.uniforms.uK.value = lerp(a.shaftK, b.shaftK, k) * (1 - h * 0.4); });
    if (R.portraitMat) R.portraitMat.userData.uGlow.value = lerp(a.portrait, b.portrait, k);
    if (R.nums) R.nums.material.uniforms.uLight.value = lerp(a.num, b.num, k);
    if (sc.fog) sc.fog.color.copy(a.fog).lerp(b.fog, k);
    if (sc.background && sc.background.isColor) sc.background.copy(a.bg).lerp(b.bg, k);
    if (R.dust) R.dust.material.uniforms.uColor.value.copy(a.dust).lerp(b.dust, k);
  }
  function setPhase(name, ms) {
    if (name !== 'day' && name !== 'night') return;
    phase = name;
    const to = name === 'day' ? 1 : 0;
    if (blendTw) blendTw.cancel();
    ms = reduced() || !built ? 0 : (ms == null ? 2400 : ms);
    busy(ms + 300);
    if (!ms) { blend.day = to; applyPhase(); return; }
    blendTw = A.tween(blend, { day: to }, ms, { ease: 'inOut', onUpdate: applyPhase });
  }
  function setHouse(v, ms) {
    if (houseTw) houseTw.cancel();
    ms = reduced() ? 0 : ms || 0;
    if (!ms) { blend.house = v; applyPhase(); return Promise.resolve(true); }
    busy(ms + 200);
    houseTw = A.tween(blend, { house: v }, ms, { ease: 'inOut', onUpdate: applyPhase });
    return Promise.resolve(houseTw);
  }

  /* ───────── 時鐘 ───────── */
  const clockSt = { h: phase === 'day' ? 10 : 0, hT: phase === 'day' ? 10 : 0, timer: null, timerShow: 0 };
  function setHour(h) { if (h > clockSt.hT) { clockSt.hT = h; busy(2200); } if (reduced()) clockSt.h = clockSt.hT; }

  /* ───────── 每幀 ───────── */
  const sm = (cur, to, dt, rate) => cur + (to - cur) * (1 - Math.exp(-dt * rate));
  let tAcc = 0;
  function update(dt, t) {
    if (!built || dead) return;
    tAcc += dt;
    if (R.floor && sc.environment && R.floor.material.envMap !== sc.environment) tameFloor();
    const nowMs = performance.now();
    S.fps = nowMs < fpsUntil || live.size ? 0 : 30;
    // 鏡頭：使用者轉完一段時間後自己回到原位
    if (userCam && !rig.interacting && idleAt && nowMs - idleAt > 6000) { userCam = false; idleAt = 0; goCam(1400); }
    // 時鐘
    if (R.hands) {
      clockSt.h = sm(clockSt.h, clockSt.hT, dt, 1.6);
      if (Math.abs(clockSt.h - clockSt.hT) < 0.002) clockSt.h = clockSt.hT;
      const hh = clockSt.h;
      if (R.hands.hour) R.hands.hour.rotation.z = -(hh % 12) / 12 * TAU;
      if (R.hands.minute) R.hands.minute.rotation.z = -(hh % 1) * TAU;
      clockSt.timerShow = sm(clockSt.timerShow, clockSt.timer == null ? 0 : 1, dt, 6);
      if (R.hands.timer) { R.hands.timer.visible = clockSt.timerShow > 0.02; R.hands.timer.scale.setScalar(Math.max(0.001, clockSt.timerShow)); if (clockSt.timer != null) R.hands.timer.rotation.z = -clamp(clockSt.timer, 0, 1) * TAU; }
    }
    // 座位
    const camP = cam.position, pulse = 0.5 + 0.5 * Math.sin(t * 3.4), pulse2 = 0.5 + 0.5 * Math.sin(t * 5.1);
    const aState = R.portraitMesh ? R.portraitMesh.geometry.attributes.aState : null, num = R.numAttr.array, fl = R.flAttr.array, ha = R.haAttr.array;
    let spotBest = null, spotK = 0;
    seats.forEach((s, i) => {
      const st = s.st;
      const dk0 = st.deadK, ap0 = st.appear;
      st.deadK = sm(st.deadK, st.alive ? 0 : 1, dt, 2.6); if (Math.abs(st.deadK - (st.alive ? 0 : 1)) < 0.002) st.deadK = st.alive ? 0 : 1;
      st.appear = sm(st.appear, st.appearT, dt, 7); if (Math.abs(st.appear - st.appearT) < 0.002) st.appear = st.appearT;
      if (st.deadK !== dk0 || st.appear !== ap0) layoutDirty = true;
      st.lit = sm(st.lit, st.litT, dt, 6);
      ['speak', 'think', 'sel', 'pick', 'target', 'awake', 'aim', 'cand', 'pk', 'dim'].forEach((k) => { st[k] = sm(st[k], st[k + 'T'], dt, 6); });
      st.flash = Math.max(0, st.flash - dt * 1.4); st.glow = Math.max(0, st.glow - dt * 0.9);
      // 立牌：面向鏡頭（紙劇場的做法），越往上看越往後仰
      const yawCam = Math.atan2(camP.x - s.base.x, camP.z - s.base.z);
      const yaw = yawMix(s.yawChair, yawCam, 0.86);
      const elev = Math.atan2(camP.y - (s.base.y + 0.3), Math.hypot(camP.x - s.base.x, camP.z - s.base.z));
      const lean = clamp((elev - 0.2) * 0.62, 0, 0.9) + st.deadK * 0.42;
      const mot = reduced() ? 0 : 1;
      const sway = st.speak * Math.sin(t * 2.1 + i) * 0.05 * mot;
      const bob = st.speak * (0.5 + 0.5 * Math.sin(t * 5.3 + i * 1.7)) * 0.014 * mot;
      tmpE.set(-lean, yaw, sway); tmpQ.setFromEuler(tmpE);
      const k = ssOf(s) * st.appear * (st.hidden ? 0 : 1) * (1 + st.pick * 0.05);
      tmpP.copy(s.base); tmpP.y += bob - st.deadK * 0.06 - (1 - st.appear) * 0.2;
      tmpM.compose(tmpP, tmpQ, tmpS.set(k, k, k));
      R.standees.forEach((m) => m.setMatrixAt(i, tmpM));
      s.mat = s.mat || new T.Matrix4(); s.mat.copy(tmpM);
      if (aState) aState.array.set([clamp(st.deadK * 0.55 + st.dim * 0.5, 0, 0.9), st.deadK * 0.92, st.speak * 0.3 + st.pick * 0.42 + st.sel * (0.06 + 0.1 * pulse) + st.glow, 0], i * 4);
      const cc = 1 - st.deadK * 0.55 - st.dim * 0.25;
      tmpC.setRGB(cc, cc, cc); R.chairs.forEach((m) => m.setColorAt(i, tmpC));
      tmpC.setRGB(cc, cc * (1 - st.target * 0.25), cc * (1 - st.target * 0.25)); R.standees.forEach((m) => { if (m !== R.portraitMesh) m.setColorAt(i, tmpC); });
      num[i * 4 + 2] = st.lit * (0.55 + st.speak * 0.5 + st.pick * 0.6 + st.sel * 0.3 * pulse);
      num[i * 4 + 3] = st.deadK;
      const fk = st.appear * (1 - st.deadK) * (st.hidden ? 0.6 : 1);
      fl[i * 2 + 1] = fk; ha[i * 3 + 1] = fk * (phase === 'day' ? 0.55 : 0.85);
      // 光圈
      tmpC.setRGB(0, 0, 0);
      const add = (c, v) => { if (v > 0.002) { tmpC.r += c.r * v; tmpC.g += c.g * v; tmpC.b += c.b * v; } };
      add(C.gold, st.sel * (0.22 + 0.16 * pulse));
      add(st.wolfPick ? C.red : C.goldHi, st.pick * 0.85);
      add(C.red, st.target * (0.5 + 0.3 * pulse2));
      add(C.violet, st.awake * 0.4);
      add(C.red, st.aim * (0.35 + 0.25 * pulse));
      add(C.gold, st.cand * 0.32);
      add(C.crimson, st.pk * (0.5 + 0.15 * pulse));
      add(C.warm, st.speak * 0.38);
      add(st.flashC, st.flash);
      R.auras.setColorAt(i, tmpC);
      // 舞台光錐
      const ck = Math.max(st.speak * 0.85, st.cand * 0.42, st.pk * 0.7, st.pick * 0.5, st.flash * 0.6, st.target * 0.35);
      tmpC.setRGB(0, 0, 0);
      add(C.warm, st.speak * 0.85); add(C.gold, st.cand * 0.42); add(C.crimson, st.pk * 0.7); add(st.wolfPick ? C.red : C.goldHi, st.pick * 0.5); add(st.flashC, st.flash * 0.6); add(C.red, st.target * 0.35);
      R.cones.setColorAt(i, tmpC);
      if (ck > 0.01) {
        tmpP.copy(s.base).setY(4.2 * HS + 0.9);
        const len = tmpP.y - s.base.y + 0.1;
        R.cones.setMatrixAt(i, tmpM.compose(tmpP, tmpQ.identity(), tmpS.set(0.7 * ssOf(s) / 1.4, len, 0.7 * ssOf(s) / 1.4)));
      } else R.cones.setMatrixAt(i, tmpM.makeScale(0, 0, 0));
      if (ck > spotK) { spotK = ck; spotBest = s; }
    });
    [R.standees, R.chairs].forEach((list) => list.forEach((m) => { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }));
    if (aState) aState.needsUpdate = true;
    R.numAttr.needsUpdate = true; R.flAttr.needsUpdate = true; R.haAttr.needsUpdate = true;
    R.auras.instanceColor.needsUpdate = true; R.cones.instanceColor.needsUpdate = true; R.cones.instanceMatrix.needsUpdate = true;
    // 真的聚光燈：給最需要被照亮的那個人（通常是發言者）
    const L = R.L;
    if (spotBest) { L.spot.position.lerp(tmpP.copy(spotBest.base).setY(4.4).addScaledVector(spotBest.out, -0.2).add(new T.Vector3(0, 0, 0.6)), 1 - Math.exp(-dt * 5)); L.spot.target.position.lerp(standeeTop(spotBest, 0.45), 1 - Math.exp(-dt * 6)); L.spot.target.updateMatrixWorld(); }
    L.spot.intensity = sm(L.spot.intensity, spotK * 55, dt, 5);
    applyPhaseLights(t);
    updateCards(dt, t); updateTokens(dt, t); updateBadge(dt, t);
    live.forEach((fx) => { if (fx.update(dt, t) === false) { live.delete(fx); if (fx.done) fx.done(); } });
    // 鏡頭動了就重新對位名牌：W3D 鏡頭的 change 事件拿 NaN 當初始值、比較永遠不成立，所以這裡每幀自己比對
    const cp = cam.position, cq = cam.quaternion, cl = camLast;
    if (!(Math.abs(cp.x - cl[0]) + Math.abs(cp.y - cl[1]) + Math.abs(cp.z - cl[2]) + Math.abs(cq.x - cl[3]) + Math.abs(cq.y - cl[4]) + Math.abs(cq.z - cl[5]) + Math.abs(cq.w - cl[6]) + Math.abs(cam.fov - cl[7]) < 1e-5)) {
      cl[0] = cp.x; cl[1] = cp.y; cl[2] = cp.z; cl[3] = cq.x; cl[4] = cq.y; cl[5] = cq.z; cl[6] = cq.w; cl[7] = cam.fov; layoutDirty = true;
    }
    if (layoutDirty) { layoutDirty = false; screenCache = null; layoutN++; if (opts.onLayout) try { opts.onLayout(); } catch (e) { /* 略過 */ } }
    slowCheck(dt);
  }
  function applyPhaseLights(t) {
    const L = R.L, a = PH.night, b = PH.day, k = blend.day;
    const alive = seats.length ? seats.reduce((m, s) => m + (1 - s.st.deadK) * s.st.appear, 0) / seats.length : 1;
    L.tableLight.intensity = lerp(a.table, b.table, k) * (0.4 + 0.6 * alive) * (1 + blend.house * 0.4);
    // 燭台的光跟著火焰閃（純裝飾：每位觀看者都一樣）
    L.cbLights.forEach((l, j) => { const f = reduced() || t == null ? 1 : 0.86 + 0.09 * Math.sin(t * 11 + j * 3.1) + 0.05 * Math.sin(t * 23.7 + j); l.intensity = lerp(a.cb, b.cb, k) * f; });
  }
  S.add(update);

  /* ───────── 身份牌 ───────── */
  const cardsLive = new Set();
  function cardMatrix(cs) {
    const k = cs.scale;
    tmpE.set(cs.raise, cs.yaw, PI * (1 - cs.flip) + cs.spin, 'YXZ'); tmpQ.setFromEuler(tmpE);
    tmpP.copy(cs.pos); tmpP.y += cs.lift + Math.sin(cs.flip * PI) * 0.05 * (cs.flipping ? 1 : 0) + Math.sin(cs.raise) * CH * 0.5 * k;
    return tmpM.compose(tmpP, tmpQ, tmpS.set(k, k, k));
  }
  function updateCards() {
    if (!R.cardState) return;
    R.cardState.forEach((cs, i) => R.cards.setMatrixAt(i, cardMatrix(cs)));
    R.cards.instanceMatrix.needsUpdate = true;
  }
  function cardTween(cs, to, ms, o) {
    busy(ms + 300);
    if (reduced() || !ms) { Object.assign(cs, to); return Promise.resolve(true); }
    return Promise.resolve(A.tween(cs, to, ms, Object.assign({ ease: 'inOut' }, o || {})));
  }
  // 正面的圖集（只放「已經公開」的身份）
  const faces = { cells: new Map(), order: [], cols: 5, cw: 0, ch: 0, loading: new Map() };
  function faceCell(role) {
    if (faces.cells.has(role)) return Promise.resolve(faces.cells.get(role));
    if (faces.loading.has(role)) return faces.loading.get(role);
    const WC = opts.cards || window.WWCards;
    const p = (WC && WC.url ? WC.url(role) : Promise.resolve(null)).then((url) => new Promise((res) => {
      if (!url) return res(null);
      const img = new Image(); img.onload = () => res(img); img.onerror = () => res(null); img.src = url;
    })).then((img) => {
      if (dead) return null;
      const idx = faces.order.length; faces.order.push(role);
      const cw = tier === 'low' ? 180 : 256, ch = Math.round(cw * 972 / 600), cols = faces.cols, rows = Math.ceil(faces.order.length / cols);
      const cv = R.faceCv;
      if (cv.width !== cols * cw || cv.height < rows * ch) {
        const old = document.createElement('canvas'); old.width = cv.width; old.height = cv.height; old.getContext('2d').drawImage(cv, 0, 0);
        cv.width = cols * cw; cv.height = Math.max(2, Math.ceil(Math.max(rows, 2) / 1) * ch);
        cv.getContext('2d').drawImage(old, 0, 0);
        R.faceTex.dispose();
      }
      faces.cw = cw; faces.ch = ch;
      const x = cv.getContext('2d'), X = (idx % cols) * cw, Y = ((idx / cols) | 0) * ch;
      if (img) x.drawImage(img, X, Y, cw, ch);
      else { x.fillStyle = '#20141c'; x.fillRect(X, Y, cw, ch); x.fillStyle = '#e8cf96'; x.font = '600 ' + (cw * 0.2) + 'px ' + SERIF; x.textAlign = 'center'; x.fillText(role, X + cw / 2, Y + ch / 2); }
      R.faceTex.needsUpdate = true;
      // 所有格子的 UV 都要重算（畫布可能長大了）
      faces.cells.set(role, idx);
      refreshCells();
      return idx;
    });
    faces.loading.set(role, p);
    return p;
  }
  function refreshCells() {
    const cv = R.faceCv, arr = R.cardCell.array;
    R.cardState.forEach((cs, i) => {
      const idx = cs.role != null ? faces.cells.get(cs.role) : null;
      if (idx == null) { arr.set([0, 0, 0.001, 0.001], i * 4); return; }
      const X = (idx % faces.cols) * faces.cw, Y = ((idx / faces.cols) | 0) * faces.ch;
      arr.set([X / cv.width, 1 - (Y + faces.ch) / cv.height, faces.cw / cv.width, faces.ch / cv.height], i * 4);
    });
    R.cardCell.needsUpdate = true;
  }
  async function revealCard(id, role, o) {
    const s = seatOf(id); if (!s || !role || !R.cardState) return;
    const cs = R.cardState[s.i];
    await faceCell(role);
    if (dead) return;
    cs.role = role; refreshCells();
    if (cs.scale < 0.5) { cs.scale = 1; cs.pos.copy(s.card); cs.yaw = s.cardYaw; }
    cs.flipping = true;
    const ms = (o && o.ms) || 760;
    const yawCam = Math.atan2(cam.position.x - cs.pos.x, cam.position.z - cs.pos.z);
    await cardTween(cs, { flip: 1, lift: 0.004, yaw: yawMix(cs.yaw, yawCam, 0.8), raise: (o && o.raise) || 0.5 }, ms, { ease: 'inOut' });
    cs.flipping = false;
  }

  /* ───────── 票 ───────── */
  const tokens = [];
  const stackN = new Map();
  let vote = null;
  function tokenAlloc(kind) {
    const t = R.tok[kind]; if (!t) return -1;
    for (let i = 0; i < t.cap; i++) if (!t.used[i]) { t.used[i] = true; t.mesh.count = Math.max(t.mesh.count, i + 1); return i; }
    return -1;
  }
  function tokenFree(tk) { const t = R.tok[tk.kind]; t.used[tk.idx] = false; t.mesh.setMatrixAt(tk.idx, tmpM.makeScale(0, 0, 0)); t.mesh.instanceMatrix.needsUpdate = true; let c = t.cap; while (c > 0 && !t.used[c - 1]) c--; t.mesh.count = c; }
  function addToken(kind, from, to, o) {
    const idx = tokenAlloc(kind); if (idx < 0) return null;
    const tk = { kind, idx, from: from.clone(), to: to.clone(), t: 0, dur: (o && o.ms) || 620, delay: (o && o.delay) || 0, arc: (o && o.arc) || 0.4, spin: (o && o.spin) || 0, scale: 1, fade: null, landed: false, onLand: o && o.onLand };
    if (reduced()) { tk.t = tk.dur; }
    tokens.push(tk); busy(tk.dur + tk.delay + 400);
    return tk;
  }
  function updateTokens(dt) {
    if (!tokens.length) return;
    const touched = new Set();
    for (let k = tokens.length - 1; k >= 0; k--) {
      const tk = tokens[k];
      if (tk.delay > 0) { tk.delay -= dt * 1000; continue; }
      tk.t = Math.min(tk.dur, tk.t + dt * 1000);
      const e = ease(tk.t / tk.dur);
      tmpP.lerpVectors(tk.from, tk.to, e); tmpP.y += Math.sin(e * PI) * tk.arc;
      if (tk.t >= tk.dur && !tk.landed) { tk.landed = true; if (tk.onLand) try { tk.onLand(); } catch (er) { /* 略過 */ } }
      if (tk.fade != null) { tk.fade -= dt * 2.2; if (tk.fade <= 0) { tokenFree(tk); tokens.splice(k, 1); continue; } }
      const sc2 = tk.fade != null ? Math.max(0.001, tk.fade) : 1;
      tmpE.set(tk.landed ? 0 : (1 - e) * 2.2, tk.spin + (tk.landed ? 0 : e * 6.0), 0, 'YXZ'); tmpQ.setFromEuler(tmpE);
      R.tok[tk.kind].mesh.setMatrixAt(tk.idx, tmpM.compose(tmpP, tmpQ, tmpS.set(sc2, sc2, sc2)));
      touched.add(tk.kind);
    }
    touched.forEach((k) => { R.tok[k].mesh.instanceMatrix.needsUpdate = true; });
  }
  function chest(s) { return s.base.clone().setY(s.base.y + SH * ssOf(s) * 0.45).addScaledVector(s.out, -0.12); }
  function stackSpot(id, h) { const s = seatOf(id); return s.stack.clone().setY(LAY.top + 0.002 + h); }
  function dishSpot(k) { const a = k * 2.399, r = 0.035 + (k % 3) * 0.028; return new T.Vector3(R.dish.position.x + Math.cos(a) * r, LAY.top + 0.016 + Math.floor(k / 6) * 0.015, R.dish.position.z + Math.sin(a) * r); }
  function clearTokens(ms) {
    tokens.forEach((tk) => { if (tk.fade == null) tk.fade = 1; });
    stackN.clear();
    if (!ms) tokens.slice().forEach((tk) => { tokenFree(tk); });
    if (!ms) tokens.length = 0;
    busy(800);
  }

  /* ───────── 警徽 ───────── */
  function badgeSpot(s) { return standeeTop(s, 1).add(new T.Vector3(0, 0.1 * ssOf(s), 0)); }
  function updateBadge(dt, t) {
    const b = R.badgeState; if (!R.badge) return;
    b.k = sm(b.k, b.kT, dt, 6);
    R.badge.visible = b.k > 0.01;
    if (!R.badge.visible) return;
    if (b.fly) {
      b.fly.t = Math.min(1, b.fly.t + dt * 1000 / b.fly.ms);
      const e = ease(b.fly.t);
      b.pos.lerpVectors(b.fly.from, b.fly.to(), e); b.pos.y += Math.sin(e * PI) * 0.5;
      if (b.fly.t >= 1) { const r = b.fly.res; b.fly = null; r(true); }
    } else if (b.holder) b.pos.copy(badgeSpot(b.holder));
    R.badge.position.copy(b.pos); R.badge.position.y += Math.sin(t * 2) * 0.012;
    const yawCam = Math.atan2(cam.position.x - b.pos.x, cam.position.z - b.pos.z);
    tmpE.set(PI / 2 - 0.25, yawCam + Math.sin(t * 1.3) * 0.25, 0, 'YXZ'); R.badge.quaternion.setFromEuler(tmpE);
    R.badge.scale.setScalar(b.k * (b.holder ? ssOf(b.holder) : LAY.ss) / 1.3);
  }
  function badgeTo(id, fromId, ms) {
    const s = seatOf(id); if (!s || !R.badgeState) return Promise.resolve();
    const b = R.badgeState;
    const from = fromId && seatOf(fromId) ? badgeSpot(seatOf(fromId)) : b.holder && b.k > 0.5 ? b.pos.clone() : new T.Vector3(0, LAY.top + 0.25, 0);
    b.kT = 1; if (!b.holder && !fromId) b.k = 0.01;
    b.holder = s; sheriffId = s.id;
    ms = reduced() ? 0 : ms || 1100;
    busy(ms + 500);
    if (!ms) { b.fly = null; b.k = 1; return Promise.resolve(); }
    return new Promise((res) => { b.fly = { from, to: () => badgeSpot(s), t: 0, ms, res }; });
  }
  function badgeGone() { const b = R.badgeState; if (!b) return; b.kT = 0; b.holder = null; b.fly = null; sheriffId = null; busy(1000); }

  /* ───────── 特效 ───────── */
  function seatFlash(s, c, v) { if (!s) return; s.st.flashC.copy(c); s.st.flash = Math.max(s.st.flash, v == null ? 1 : v); busy(1600); }
  function sprite(tex, color, size, pos) {
    const m = new T.Sprite(new T.SpriteMaterial({ map: tex, color, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0 }));
    m.material.userData.w3dKeep = true; m.scale.setScalar(size); m.position.copy(pos); m.userData.noReflect = true; m.renderOrder = 5;
    sc.add(m); return m;
  }
  function killObj(o) { if (!o) return; sc.remove(o); W3D.disposeTree(o); }
  // 一段特效：dur 毫秒內呼叫 f(k, dt, t)；k 從 0 到 1
  function fxRun(dur, f, done) {
    return new Promise((res) => {
      const fx = { t: 0, update(dt, t) { this.t += dt * 1000; const k = Math.min(1, this.t / dur); f(k, dt, t); return k < 1; }, done() { if (done) done(); res(true); } };
      if (reduced()) { f(1, 0, 0); if (done) done(); res(true); return; }
      live.add(fx); busy(dur + 300);
    });
  }
  function beam(a, b, color, ms, width) {
    const len = a.distanceTo(b);
    const g = new T.CylinderGeometry(width || 0.012, width || 0.012, 1, 8, 1, true); g.translate(0, 0.5, 0);
    const m = new T.Mesh(g, new T.MeshBasicMaterial({ color, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }));
    m.material.userData.w3dKeep = true; m.userData.noReflect = true;
    m.position.copy(a); m.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize()); m.scale.set(1, len, 1);
    sc.add(m);
    return fxRun(ms, (k) => { m.material.opacity = Math.sin(k * PI) * 0.9; m.scale.y = len * Math.min(1, k * 2.2); }, () => killObj(m));
  }
  function particles(center, color, o) {
    o = o || {};
    const N = Math.round((o.count || 70) * (tier === 'low' ? 0.5 : 1)), P = new Float32Array(N * 3), V = new Float32Array(N * 4), r = U.rng(o.seed || 3);
    for (let i = 0; i < N; i++) { const a = r() * TAU, rr = (o.radius || 0.25) * Math.sqrt(r()); P.set([Math.cos(a) * rr, (r() - 0.2) * (o.h || 0.4), Math.sin(a) * rr], i * 3); V.set([(r() - 0.5) * 0.2, (o.rise || 0.6) * (0.5 + r()), (r() - 0.5) * 0.2, r()], i * 4); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('aV', new T.BufferAttribute(V, 4));
    const mat = new T.ShaderMaterial({
      uniforms: { uK: { value: 0 }, uC: { value: col(color) }, uPx: { value: 600 }, uSize: { value: o.size || 0.05 } },
      vertexShader: 'attribute vec4 aV; uniform float uK; uniform float uPx; uniform float uSize; varying float vA; void main(){ vec3 p = position + aV.xyz * uK * 1.6 + vec3( sin( uK * 9.0 + aV.w * 20.0 ), 0.0, cos( uK * 7.0 + aV.w * 13.0 ) ) * 0.05 * uK; vec4 mv = modelViewMatrix * vec4( p, 1.0 ); vA = sin( clamp( uK * 1.3 - aV.w * 0.3, 0.0, 1.0 ) * 3.14159 ); gl_PointSize = max( 1.0, uSize * ( 0.5 + aV.w ) * uPx * projectionMatrix[1][1] / - mv.z ); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform vec3 uC; varying float vA; void main(){ float d = length( gl_PointCoord * 2.0 - 1.0 ); if ( d > 1.0 ) discard; gl_FragColor = vec4( uC * ( 1.0 - d ) * vA * 1.6, 1.0 );\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
      transparent: true, depthWrite: false, blending: T.AdditiveBlending
    });
    mat.userData.w3dKeep = true;
    const pts = new T.Points(g, mat); pts.position.copy(center); pts.frustumCulled = false; pts.userData.noReflect = true; pts.renderOrder = 6;
    pts.onBeforeRender = (rd) => { const v = new T.Vector2(); rd.getDrawingBufferSize(v); mat.uniforms.uPx.value = v.y * 0.5; };
    sc.add(pts);
    return fxRun(o.ms || 1400, (k) => { mat.uniforms.uK.value = k; }, () => killObj(pts));
  }
  function fxLightFlash(pos, color, peak, ms) {
    const l = R.L.fxl; l.position.copy(pos); l.color.copy(color);
    return fxRun(ms, (k) => { l.intensity = peak * Math.pow(1 - k, 2) * Math.min(1, k * 8); }, () => { l.intensity = 0; });
  }
  function closeUp(s, ms) {
    if (!s) return Promise.resolve(false);
    return goCam(ms, nearPose(s, 2.45, 0.62, 40, 0.8));
  }
  const back = (ms) => goCam(ms);

  // 夜間：預言家查驗（只有預言家自己、或上帝視角會收到這個事件）
  async function fxSeer(e, o) {
    const s = seatOf(e.target), a = seatOf(e.actor); if (!s) return;
    const rate = o.rate, cu = o.close && !reduced();
    if (cu) await closeUp(s, 700 * rate);
    const color = e.wolf ? C.seerWolf : C.seerGood;
    const top = standeeTop(s, 1.15);
    const sg = sprite(sigilTex(e.wolf ? 'wolf' : 'good'), color, 0.5 * LAY.ss, top);
    if (a && a !== s) beam(chest(a), chest(s), C.violet, 900 * rate, 0.01);
    seatFlash(s, color, 0.9); s.st.glow = 0.45;
    await fxRun(1500 * rate, (k) => { sg.material.opacity = Math.sin(Math.min(1, k * 1.15) * PI) * 0.95; sg.position.y = top.y + k * 0.12; sg.material.rotation = Math.sin(k * 3) * 0.08; }, () => killObj(sg));
    if (cu) back(800 * rate);
  }
  async function fxGuard(e, o) {
    const s = seatOf(e.target); if (!s) return;
    const rate = o.rate, cu = o.close && !reduced();
    if (cu) await closeUp(s, 650 * rate);
    const g = new T.SphereGeometry(0.5, 40, 20, 0, TAU, 0, PI / 2);
    const m = new T.ShaderMaterial({
      uniforms: { uK: { value: 0 }, uC: { value: C.shield.clone() }, uTime: W3D.time },
      vertexShader: 'varying vec3 vN; varying vec3 vV; varying float vY; void main(){ vY = position.y; vec4 mv = modelViewMatrix * vec4( position, 1.0 ); vN = normalize( normalMatrix * normal ); vV = normalize( - mv.xyz ); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform float uK; uniform vec3 uC; uniform float uTime; varying vec3 vN; varying vec3 vV; varying float vY; void main(){ float f = pow( 1.0 - abs( dot( vN, vV ) ), 2.2 ); float hex = 0.75 + 0.25 * sin( vY * 60.0 - uTime * 3.0 ); gl_FragColor = vec4( uC * ( f * 1.4 + 0.08 ) * hex * uK, 1.0 );\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide
    });
    m.userData.w3dKeep = true;
    const dome = new T.Mesh(g, m); dome.userData.noReflect = true; dome.renderOrder = 4;
    dome.position.copy(s.base).setY(s.base.y - 0.05); sc.add(dome);
    const R0 = SH * ssOf(s) * 0.95;
    seatFlash(s, C.shield, 0.7);
    await fxRun(1500 * o.rate, (k) => { const e2 = outBack(Math.min(1, k * 2.2)); dome.scale.setScalar(Math.max(0.01, R0 * e2)); m.uniforms.uK.value = Math.min(1, k * 4) * (1 - Math.max(0, k - 0.7) / 0.3); }, () => killObj(dome));
    if (cu) back(800 * o.rate);
  }
  async function fxWitch(e, o) {
    const rate = o.rate, list = [];
    if (e.save) list.push({ s: seatOf(e.save), c: C.heal, rise: 0.7 });
    if (e.poison) list.push({ s: seatOf(e.poison), c: C.poison, rise: -0.15 });
    for (const it of list) {
      if (!it.s) continue;
      const cu = o.close && !reduced();
      if (cu) await closeUp(it.s, 600 * rate);
      seatFlash(it.s, it.c, 0.9);
      if (it.c === C.poison) it.s.st.glow = 0;
      fxLightFlash(chest(it.s), it.c, 6, 1300 * rate);
      await particles(chest(it.s).setY(it.s.base.y + 0.15), it.c, { count: 80, rise: it.rise, radius: 0.26, h: 0.5, ms: 1500 * rate, size: 0.05, seed: it.c === C.heal ? 5 : 9 });
      if (cu) back(700 * rate);
    }
  }
  async function fxWolfKill(e, o) {
    const s = seatOf(e.target); if (!s) return;
    const rate = o.rate;
    const votes = e.votes || {};
    const cu = o.close && !reduced();
    if (cu) await closeUp(s, 650 * rate);
    let k2 = 0;
    Object.keys(votes).forEach((w) => {
      const a = seatOf(w), t = seatOf(votes[w]); if (!a || !t) return;
      const h = (stackN.get('w:' + t.id) || 0); stackN.set('w:' + t.id, h + 1);
      addToken('wolf', chest(a), stackSpot(t.id, h * 0.015), { ms: 640 * rate, delay: k2 * 160 * rate, arc: 0.45 }); k2++;
    });
    await sleep((640 + k2 * 160) * rate);
    const top = standeeTop(s, 0.6).addScaledVector(s.out, -0.06);
    const cl = sprite(clawTex(), col('#ff6a7c'), 0.8 * LAY.ss, top), au = sprite(dotTex(), col('#c8102e'), 1.25 * LAY.ss, top.clone().addScaledVector(s.out, 0.04));
    seatFlash(s, C.red, 1);
    fxLightFlash(chest(s), C.red, 11, 1300 * rate);
    await fxRun(1300 * rate, (k) => {
      const v = Math.min(1, k * 5) * (1 - Math.max(0, k - 0.6) / 0.4);
      cl.material.opacity = v; cl.scale.setScalar(0.8 * LAY.ss * (0.7 + 0.3 * Math.min(1, k * 4))); au.material.opacity = v * 0.55;
    }, () => { killObj(cl); killObj(au); });
    if (cu) back(700 * rate);
  }
  async function fxShoot(e, o) {
    const a = seatOf(e.actor), s = seatOf(e.target), rate = o.rate;
    const wk = e.role === 'wolfking', c = wk ? C.red : C.goldHi;
    const cu = !reduced() && a && s;
    if (cu) await goCam(800 * rate, pairPose(a, s));
    if (a && e.role) await revealCard(a.id, e.role, { ms: 650 * rate, raise: 0.7 });
    if (!a || !s) return;
    seatFlash(a, c, 0.8);
    await sleep(250 * rate);
    const p0 = chest(a), p1 = chest(s);
    const fl = sprite(rayTex(), c, 0.9, p0);
    fxLightFlash(p0, c, 16, 900 * rate);
    if (!reduced()) rig.shake(0.035, 420);
    beam(p0, p1, c, 900 * rate, 0.028);
    seatFlash(s, wk ? C.red : C.goldHi, 1);
    await fxRun(900 * rate, (k) => { fl.material.opacity = Math.pow(1 - k, 1.5); fl.scale.setScalar(0.5 + k * 0.7); }, () => killObj(fl));
    await sleep(500 * rate);
    if (cu) back(900 * rate);
  }
  async function fxIdiot(e, o) {
    const s = seatOf(e.actor); if (!s) return;
    const cu = !reduced();
    if (cu) await closeUp(s, 700 * o.rate);
    const flip = revealCard(s.id, 'idiot', { ms: 800 * o.rate, raise: 0.85 });
    const p = s.card.clone().setY(LAY.top + 0.2);
    const r = sprite(rayTex(), C.goldHi, 0.9, p);
    seatFlash(s, C.goldHi, 0.9);
    await fxRun(1500 * o.rate, (k) => { r.material.opacity = Math.sin(k * PI) * 0.9; r.material.rotation = k * 0.8; r.scale.setScalar(0.5 + k * 0.6); }, () => killObj(r));
    await flip;
    if (cu) back(800 * o.rate);
  }

  /* ───────── 同步（介面狀態）───────── */
  function sync(list) {
    if (!Array.isArray(list)) return;
    rec('sync', { n: list.length });
    if (!built) { pendingSync = list; return; }
    const first = !synced; synced = true;
    let speaker = null;
    list.forEach((p) => {
      const s = seatOf(p.id); if (!s) return;
      const st = s.st;
      if (first) { st.alive = p.alive !== false; st.deadK = st.alive ? 0 : 1; if (p.sheriff && R.badgeState && !sheriffId) { badgeTo(s.id, null, 0); } }
      st.speakT = p.speaking ? 1 : 0; st.thinkT = p.thinking ? 1 : 0; st.selT = p.sel ? 1 : 0; st.pickT = p.picked ? 1 : 0; st.wolfPick = !!p.wolfPick;
      st.targetT = p.target ? 1 : 0; st.awakeT = p.awake ? 1 : 0; st.aimT = p.wolfaim ? 1 : 0; st.candT = p.cand ? 1 : 0; st.pkT = p.pk ? 1 : 0; st.dimT = p.dim ? 1 : 0;
      // 出局：等「演到那一刻」（dieAnim 會把 dying 打開）才倒下
      if (p.dying && st.alive) { st.alive = false; seatFlash(s, C.red, 1); st.dyingAt = performance.now(); busy(2500); }
      if (p.speaking) speaker = s;
    });
    if (speaker !== followSeat) {
      followSeat = speaker;
      if (camMode === 'theater' && follow && !focusId && !userCam && built && !dealing) goCam(1600);
    }
    busy(900);
  }

  /* ───────── 事件 ───────── */
  const HOUR = { night: 0, dawn: 6, sheriff_start: 8, discussion: 10, vote: 15, pk: 16, exile: 17, no_exile: 17, idiot_flip: 17 };
  function event(e, o) {
    if (!e || !e.type) return null;
    o = Object.assign({ rate: tempo, close: true }, o || {});
    o.rate = clamp(o.rate || 1, 0.05, 3);
    rec('event', { type: e.type });
    if (!built) return null;
    const day = Math.max(1, e.day || 1);
    if (HOUR[e.type] != null) setHour(24 * (day - 1) + HOUR[e.type]);
    switch (e.type) {
      case 'night': clearTokens(400); if (R.badgeState && R.badgeState.holder && R.badgeState.holder.st.deadK > 0.5) badgeGone(); return null;
      case 'dawn': clearTokens(400); return null;
      case 'seer_result': return fxSeer(e, o);
      case 'guard_act': return e.target ? fxGuard(e, o) : null;
      case 'witch_info': { const s = seatOf(e.target); if (s) seatFlash(s, C.red, 0.8); return null; }
      case 'witch_act': return e.save || e.poison ? fxWitch(e, o) : null;
      case 'wolf_kill': return fxWolfKill(e, o);
      case 'shoot': return fxShoot(e, o);
      case 'idiot_flip': clearTokens(400); return fxIdiot(e, o);
      case 'reveal': return e.role ? revealCard(e.actor, e.role, { ms: 700 * o.rate }) : null;
      case 'exile': case 'no_exile': clearTokens(400); return null;
      case 'sheriff_elected': clearTokens(400); return badgeTo(e.actor, null, 1200 * o.rate);
      case 'badge_pass': return badgeTo(e.target, e.actor, 1100 * o.rate);
      case 'badge_torn': {
        const b = R.badgeState; if (b && b.holder) particles(b.pos.clone(), C.goldHi, { count: 50, rise: 0.2, radius: 0.1, h: 0.1, ms: 900 * o.rate, size: 0.04 });
        badgeGone(); return null;
      }
      case 'sheriff_none': clearTokens(400); return null;
    }
    return null;
  }

  /* ───────── 投票 ───────── */
  function voteBegin(o) {
    o = o || {};
    rec('voteBegin', { sheriff: !!o.sheriff, pk: !!o.pk });
    if (!built) return;
    clearTokens(0);
    vote = { sheriff: !!o.sheriff, pk: !!o.pk, abst: 0 };
    if (!o.sheriff) setHour(clockSt.hT < 15 ? Math.floor(clockSt.hT / 24) * 24 + (o.pk ? 16 : 15) : clockSt.hT);
  }
  function voteCast(voter, target, weight) {
    rec('voteCast', { voter: String(voter), target: target == null ? null : String(target), weight: weight || 1 });
    if (!built || !vote) return;
    const a = seatOf(voter); if (!a) return;
    const kind = weight > 1 ? 'star' : 'coin';
    const rate = tempo;
    if (target == null || !seatOf(target)) {
      addToken(kind, chest(a), dishSpot(vote.abst++), { ms: 560 * rate, arc: 0.3 });
      return;
    }
    const h = stackN.get(String(target)) || 0;
    stackN.set(String(target), h + (kind === 'star' ? 1.4 : 1));
    const t = seatOf(target);
    addToken(kind, chest(a), stackSpot(target, h * 0.0145), { ms: 620 * rate, arc: 0.42, spin: a.i, onLand: () => { t.st.glow = Math.max(t.st.glow, 0.12); } });
  }
  function voteEnd(o) {
    o = o || {};
    rec('voteEnd', { top: (o.top || []).map(String) });
    if (!built) return;
    (o.top || []).forEach((id) => { const s = seatOf(id); if (s) seatFlash(s, (o.top.length > 1 ? C.crimson : C.goldHi), 0.9); });
  }
  function voteClear() { rec('voteClear'); if (built) clearTokens(400); vote = null; }

  /* ───────── 開場發牌（企劃 4.1）───────── */
  let dealing = null, ownCard = null, dealTok = 0;
  async function waitBuilt(ms) { const t0 = performance.now(); while (!built && !dead && performance.now() - t0 < (ms || 15000)) await sleep(60); return built && !dead; }
  // 劇場正門：在預設鏡頭後方 1.6 公尺；尖拱門洞（半寬、直邊高、拱再往上的高度）
  const DOOR = { hw: 0.86, hh: 2.05, rise: 1.45 };
  const doorZ = () => poses.theater.pos.z + 1.6;
  function entrancePose() { const z = doorZ(); return { pos: new T.Vector3(0, 1.62, z + 6.4), look: new T.Vector3(0, 1.85, z), fov: 44 }; }
  // 尖拱輪廓：寬 w、直邊高 h、拱頂再高 r（兩段二次曲線在拱頂交會）
  function archTo(p, w, h, r, y0) { p.moveTo(-w, y0); p.lineTo(-w, h); p.quadraticCurveTo(-w, h + r * 0.74, 0, h + r); p.quadraticCurveTo(w, h + r * 0.74, w, h); p.lineTo(w, y0); p.lineTo(-w, y0); return p; }
  function buildDoors() {
    const z = doorZ(), g = new T.Group(); g.name = 'ww:doors';
    const { hw, hh, rise } = DOOR, y0 = 0.025, gap = 0.006;
    // 門框牆＋兩圈往外凸的拱形線腳（同一個材質，合成一次繪製）
    const wall = new T.Shape(); wall.moveTo(-7, 0); wall.lineTo(7, 0); wall.lineTo(7, 7.5); wall.lineTo(-7, 7.5); wall.lineTo(-7, 0);
    wall.holes.push(archTo(new T.Path(), hw, hh, rise, 0.001));
    const wg = new T.ExtrudeGeometry(wall, { depth: 0.5, bevelEnabled: false, curveSegments: 14 }); wg.translate(0, 0, -0.25);
    const ring = (w0, r0, w1, r1, d) => {
      const sh = archTo(new T.Shape(), w1, hh, r1, 0); sh.holes.push(archTo(new T.Path(), w0, hh, r0, 0.001));
      const eg = new T.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.014, bevelSegments: 1, curveSegments: 14 }); eg.translate(0, 0, 0.25); return eg;
    };
    const wm = new T.Mesh(mergeSafe([wg, ring(hw, rise, hw + 0.13, rise + 0.12, 0.07), ring(hw + 0.13, rise + 0.12, hw + 0.3, rise + 0.27, 0.03)]), matFor('concrete_stone'));
    wm.position.z = z; wm.receiveShadow = true; g.add(wm);
    // 門扇：各是半個尖拱，嵌在門洞裡；兩道鐵條、靠中縫一個黃銅門環
    const wood = matFor('darkWood'), iron = matFor('iron_candelabra'), brass = matFor('brass');
    g.userData.leaves = [-1, 1].map((sg) => {
      const sh = new T.Shape(), w = hw - gap;
      sh.moveTo(0, y0); sh.lineTo(-sg * w, y0); sh.lineTo(-sg * w, hh + rise - 0.012); sh.quadraticCurveTo(0, hh + rise * 0.74, 0, hh); sh.lineTo(0, y0);
      const lg = new T.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: false, curveSegments: 12 });
      const pivot = new T.Group(); pivot.position.set(sg * hw, 0, z + 0.1);
      const l = new T.Mesh(lg, wood); l.castShadow = true; l.receiveShadow = true; pivot.add(l);
      const straps = [0.62, 1.86].map((y) => { const b = new T.BoxGeometry(w * 0.94, 0.075, 0.016); b.translate(-sg * w * 0.5, y, 0.088); return b; });
      const st = new T.Mesh(mergeSafe(straps), iron); pivot.add(st);
      const knock = new T.Mesh(G.ring(0.085, 0.011), brass); knock.position.set(-sg * (w - 0.16), 1.22, 0.1); pivot.add(knock);
      g.add(pivot); return { pivot, sg };
    });
    // 門後的暖光：關著時從門縫透出來（整片暖色板，只有縫隙看得到），開門後換成一團柔光
    const seam = new T.Mesh(new T.PlaneGeometry(hw * 2, hh + rise), new T.MeshBasicMaterial({ color: col('#ffb468'), transparent: true, toneMapped: false }));
    seam.position.set(0, (hh + rise) / 2, z + 0.05); seam.userData.noReflect = true; seam.material.userData.w3dKeep = true; g.add(seam); g.userData.seam = seam;
    const glow = sprite(dotTex(), col('#ffcf8a'), 3.4, new T.Vector3(0, 1.6, z - 0.6)); g.userData.glow = glow;
    // 地上的光：門縫底下一條，開門後拉長成一片
    const spill = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: dotTex(), color: col('#ffb26a'), transparent: true, opacity: 0.55, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }));
    spill.rotation.x = -PI / 2; spill.position.set(0, 0.012, z + 0.42); spill.scale.set(hw * 2.4, 0.5, 1); spill.userData.noReflect = true; spill.material.userData.w3dKeep = true; spill.renderOrder = 4;
    g.add(spill); g.userData.spill = spill;
    sc.add(g); R.doors = g;
    // 門前的燭光（借用特效用的點光）
    const L = R.L; L.fxl.position.set(0, 2.05, z + 2.5); L.fxl.color.set('#ffb070'); L.fxl.distance = 10; L.fxl.intensity = 6.5;
    doorProps(z);
    return g;
  }
  // 門口兩側的落地燭台：共用桌邊燭台的實例、燭火與光暈（z 為 null 時藏起來）
  const ZERO_M = new T.Matrix4().makeScale(0, 0, 0);
  function doorProps(z) {
    if (!R.candelabras || !R.cbFlames || !R.haAttr) return;
    const on = z != null, base = n + 10, ha = R.haAttr.array, q = new T.Quaternion(), p = new T.Vector3(), f2 = new T.Vector3(), m4 = new T.Matrix4(), s3 = new T.Vector3(1.7, 1.7, 1.7);
    R.candelabras.forEach((m) => { m.count = on ? 4 : 2; });
    [-1, 1].forEach((sg, k) => {
      p.set(sg * (DOOR.hw + 0.66), 0, (z || 0) + 0.8);
      q.setFromAxisAngle(UP, sg * 0.5);
      if (on) R.candelabras.forEach((m) => m.setMatrixAt(2 + k, m4.compose(p, q, ONE)));
      R.cbFlames.forEach((f, j) => {
        const i = base + k * 5 + j;
        if (on) { f2.copy(f).applyQuaternion(q).add(p); R.flames.setMatrixAt(i, m4.compose(f2, new T.Quaternion(), s3)); R.halos.setMatrixAt(i, m4.makeTranslation(f2.x, f2.y + 0.06, f2.z)); }
        else { R.flames.setMatrixAt(i, ZERO_M); R.halos.setMatrixAt(i, ZERO_M); }
        ha[i * 3] = on ? 0.3 : 0;
      });
      R.halos.setMatrixAt(R.NF + 2 + k, on ? m4.makeTranslation(p.x, 1.62, p.z) : ZERO_M);
      ha[(R.NF + 2 + k) * 3] = on ? 0.8 : 0;
    });
    R.candelabras.forEach((m) => { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); });
    R.flames.instanceMatrix.needsUpdate = true; R.halos.instanceMatrix.needsUpdate = true; R.haAttr.needsUpdate = true;
  }
  function dropDoors() {
    if (!R.doors) return;
    killObj(R.doors.userData.glow); killObj(R.doors); R.doors = null;
    doorProps(null);
    if (R.L) { R.L.fxl.intensity = 0; R.L.fxl.distance = 4.5; }
  }
  // 開場用的一段動畫：按「跳過」就直接跳到結尾
  function dealRun(ms, f) {
    return new Promise((res) => {
      const fx = { t: 0, update(dt) { this.t += dt * 1000; const k = dealing && dealing.skip ? 1 : Math.min(1, this.t / ms); f(k); return k < 1; }, done() { res(true); } };
      if (reduced() || !ms) { f(1); res(true); return; }
      live.add(fx); busy(ms + 300);
    });
  }
  // 從門外一路推進到桌邊：三次貝茲曲線（先平平地穿過門洞，進門以後才升高、拉到預設的劇場鏡頭）
  function walkIn(ms) {
    const a = entrancePose(), b = poses.theater, z = doorZ();
    const P0 = a.pos, P1 = new T.Vector3(0, 1.66, z + 2.2), P2 = new T.Vector3(0, 1.75, z - 2.4), P3 = b.pos;
    const L0 = a.look, L1 = new T.Vector3(0, 1.45, z - 4.2), L2 = b.look;
    const pos = new T.Vector3(), look = new T.Vector3(), glow = R.doors && R.doors.userData.glow, spill = R.doors && R.doors.userData.spill;
    const pose = { pos: [0, 0, 0], look: [0, 0, 0], fov: a.fov };
    return dealRun(ms, (k) => {
      const t = ease(k), u = 1 - t;
      pos.set(0, 0, 0).addScaledVector(P0, u * u * u).addScaledVector(P1, 3 * u * u * t).addScaledVector(P2, 3 * u * t * t).addScaledVector(P3, t * t * t);
      look.set(0, 0, 0).addScaledVector(L0, u * u).addScaledVector(L1, 2 * u * t).addScaledVector(L2, t * t);
      pose.pos = pos.toArray(); pose.look = look.toArray(); pose.fov = lerp(a.fov, b.fov, t);
      rig.jump(pose);
      if (glow) glow.material.opacity = 0.9 * (1 - smooth(0.12, 0.42, k));
      if (spill) spill.material.opacity = 0.5 * (1 - smooth(0.3, 0.6, k));
    });
  }
  function placeCards(show) {
    R.cardState.forEach((cs) => { cs.pos.copy(cs.s.card); cs.yaw = cs.s.cardYaw; cs.flip = 0; cs.raise = 0; cs.lift = 0; cs.spin = 0; cs.scale = show ? 1 : 0; cs.placed = true; });
  }
  async function deal(o) {
    o = o || {};
    rec('deal', { mode: o.mode || 'full', mine: !!o.mine });
    if (!(await waitBuilt(15000))) return false;
    const mode = o.mode === 'skip' ? 'skip' : o.mode === 'fast' ? 'fast' : 'full';
    const D = dealing = { skip: mode === 'skip' || reduced(), k: mode === 'fast' ? 0.45 : 1, tok: ++dealTok };
    // 自己那張牌的圖先開始準備（卡面要畫、要壓縮），完整開場時走到翻牌那一步早就好了
    const ownTex = o.mine && seatOf(o.mine.id) ? ownCardTex(o.mine.role) : null;
    const step = (name) => { if (o.onStep) try { o.onStep(name); } catch (e) { /* 略過 */ } };
    const W = (ms) => (D.skip ? Promise.resolve() : sleep(ms * D.k));
    const lit = (i) => { const s = seats[i]; s.st.litT = 1; s.st.appearT = 1; if (o.onLit) try { o.onLit(i); } catch (e) { /* 略過 */ } };
    busy(60000);
    if (D.skip) {
      seats.forEach((s, i) => { s.st.appearT = s.st.appear = 1; s.st.litT = 1; lit(i); });
      placeCards(true); setHouse(0.4, 0); goCam(0);
    } else {
      seats.forEach((s) => { s.st.appearT = s.st.appear = 0; s.st.litT = s.st.lit = 0; });
      placeCards(false); setHouse(1, 0);
      // 00–03：劇場的門打開、場景名稱淡入（名稱由 DOM 浮層顯示）
      step('door');
      buildDoors(); goCam(0, entrancePose());
      await W(650);
      if (R.doors) {
        const { leaves, glow, seam, spill } = R.doors.userData, z = doorZ();
        await dealRun(1700 * D.k, (k) => {
          const e = ease(k);
          leaves.forEach((l) => { l.pivot.rotation.y = -l.sg * e * 1.62; });       // 往裡開
          seam.material.opacity = 1 - smooth(0, 0.22, k);
          glow.material.opacity = 0.9 * smooth(0.05, 0.6, k);
          spill.scale.set(DOOR.hw * (2.4 + e * 0.5), 0.5 + e * 4.2, 1); spill.position.z = z + 0.42 + e * 2.1; spill.material.opacity = 0.55 - e * 0.1;
        });
        seam.visible = false;
      }
      await W(500);
      // 03–06：鏡頭穿過門洞、來到桌邊
      step('walk');
      await walkIn(D.skip ? 0 : 3000 * D.k);
      dropDoors();
      // 06–09：角色一個一個入座、座號亮起
      step('seat');
      for (let i = 0; i < n && !D.skip; i++) { lit(i); await W(2600 / n); }
      seats.forEach((s, i) => { if (s.st.appearT < 1) lit(i); });
      await W(400);
      // 09–12：牌從桌心攤開
      step('spread');
      if (!D.skip) {
        const ctr = new T.Vector3(0, LAY.top + 0.003, 0.05);
        R.cardState.forEach((cs, i) => { cs.pos.copy(ctr); cs.pos.y += i * 0.0036; cs.yaw = 0; cs.scale = 1; cs.flip = 0; });
        await W(350);
        const fan = R.cardState.map((cs, i) => { const a = (i / Math.max(1, n - 1) - 0.5) * 2.2; return cardTween(cs, { pos: new T.Vector3(Math.sin(a) * 0.36, LAY.top + 0.003 + i * 0.0006, 0.05 - Math.cos(a) * 0.36 + 0.36), yaw: -a }, 1100 * D.k, { ease: 'inOut', delay: i * 30 * D.k }); });
        await Promise.all(fan); await W(900);
        // 12–15：洗牌（兩疊交錯），再一張一張發到每個人面前
        step('shuffle');
        const half = R.cardState.map((cs, i) => cardTween(cs, { pos: new T.Vector3((i % 2 ? 1 : -1) * 0.13, LAY.top + 0.003 + i * 0.0036, 0.05), yaw: (i % 2 ? 0.12 : -0.12) }, 380 * D.k, { ease: 'inOut' }));
        await Promise.all(half); await W(140);
        const merge = R.cardState.map((cs, i) => cardTween(cs, { pos: new T.Vector3(0, LAY.top + 0.003 + i * 0.0036, 0.05), yaw: 0 }, 380 * D.k, { ease: 'inOut', delay: (i % 2) * 40 }));
        await Promise.all(merge); await W(120);
        step('deal');
        for (let i = 0; i < n && !D.skip; i++) {
          const cs = R.cardState[n - 1 - i], s = seats[i];
          const ci = n - 1 - i;
          R.cardState[ci] = R.cardState[ci];
          cs.s = s; cs.placed = true;
          cardTween(cs, { pos: s.card.clone(), yaw: s.cardYaw }, 520 * D.k, { ease: 'out' });
          await W(2400 / n);
        }
        // 每張牌的「主人」重新對好（發牌時是從最上面那張開始）
        const order = R.cardState.slice(); seats.forEach((s) => { const cs = order.find((c) => c.s === s); if (cs) R.cardState[s.i] = cs; });
        await W(500);
      }
      if (D.skip) { placeCards(true); seats.forEach((s, i) => { s.st.appearT = s.st.appear = 1; lit(i); }); goCam(0, poses.theater); dropDoors(); }
    }
    placeCards(true);
    // 15–18：玩家翻開自己的牌（觀戰沒有這一步）
    if (ownTex) {
      step('mine');
      // 跳過／減少動態：不等卡面，牌準備好就直接出現在面前
      const shown = showOwnCard(o.mine, D, ownTex);
      if (!D.skip) await shown;
    }
    step('done');
    return true;
  }
  function ownCardTex(role) {
    const WC = opts.cards || window.WWCards;
    const get = (id) => (WC && WC.url ? WC.url(id).then(loadTex) : Promise.resolve(null)).catch(() => null);
    return Promise.all([get(role), get('back')]);
  }
  async function showOwnCard(mine, D, texP) {
    const s = seatOf(mine.id);
    const [front, backT] = await texP;
    if (dead || D.tok !== dealTok || ownCard) return;            // 開場已經結束（dealEnd）就不再出現
    if (backT) { R.backMat.map = backT; R.backMat.needsUpdate = true; }
    const card = TT.card({ w: CW, h: CH, front: front || backTexFallback(), back: backT || backTexFallback(), faceUp: false });
    card.traverse((m) => { if (m.isMesh) { m.castShadow = false; m.userData.noReflect = true; } });
    card.renderOrder = 8; sc.add(card); ownCard = { card, s };
    const cs = R.cardState[s.i]; cs.scale = 0;
    card.position.copy(s.card); card.rotation.set(0, s.cardYaw, 0);
    // 鏡頭前方、畫面中間偏上：卡面約佔畫面高度的四成
    const H = Math.max(1, host.clientHeight), d = 1.25, want = 0.42;
    const hWorld = want * 2 * d * Math.tan(cam.fov * D2R / 2), sc2 = hWorld / CH;
    const fwd = new T.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), upv = new T.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    const pos = cam.position.clone().addScaledVector(fwd, d).addScaledVector(upv, 2 * d * Math.tan(cam.fov * D2R / 2) * 0.08);
    const quat = cam.quaternion.clone().multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), PI / 2));
    busy(5000);
    if (D.skip || reduced()) { card.position.copy(pos); card.quaternion.copy(quat); card.scale.setScalar(sc2); card.faceUp = true; return; }
    await TT.move(card, { pos, quat, scale: sc2, ms: 900 * D.k, arc: 0.25, ease: 'inOut' });
    await sleep(160 * D.k);
    await card.flip(700 * D.k, { lift: 0 });
    void H;
  }
  function dealSkip() { rec('dealSkip'); if (dealing) dealing.skip = true; busy(2000); }
  async function dealEnd() {
    rec('dealEnd'); dealTok++;
    if (!built) return;
    busy(4000);
    const own = ownCard; ownCard = null;
    if (own) {
      const s = own.s, cs = R.cardState[s.i];
      if (reduced()) { killObj(own.card); cs.scale = 1; }
      else {
        const flat = new T.Quaternion().setFromAxisAngle(UP, s.cardYaw);
        await Promise.all([TT.move(own.card, { pos: s.card.clone(), quat: flat, scale: 1, ms: 900, arc: 0.3, ease: 'inOut' }), own.card.flip(800, { lift: 0.05 })]);
        killObj(own.card); cs.scale = 1;
      }
    }
    dealing = null;
    // 18–21：燈光轉暗
    await setHouse(0, 1500);
  }

  /* ───────── 結局：身份牌依座號翻開 ───────── */
  async function finale(o) {
    o = o || {};
    rec('finale', { n: (o.roles || []).length });
    if (!built) return;
    busy(30000);
    focusId = null; followSeat = null;
    const roles = new Map((o.roles || []).map((r) => [String(r.id), r.role]));
    await Promise.all([...new Set(roles.values())].map((r) => faceCell(r)));
    if (dead) return;
    goCam(reduced() ? 0 : 1300, poses.finale);
    await sleep(reduced() ? 0 : 900 * tempo);
    const WC = opts.cards || window.WWCards, fac = (r) => (WC && WC.CARDS && WC.CARDS[r] ? WC.CARDS[r].faction : r && r.indexOf('wolf') >= 0 ? 'wolf' : 'good');
    const flips = [];
    for (const s of seats) {
      const r = roles.get(s.id); if (!r) continue;
      const cs = R.cardState[s.i];
      if (cs.role === r && cs.flip > 0.9) continue;
      flips.push(revealCard(s.id, r, { ms: 620 * tempo, raise: 0.85 }));
      seatFlash(s, fac(r) === 'wolf' ? C.crimson : C.goldHi, 0.6);
      await sleep(reduced() ? 0 : 240 * tempo);
    }
    await Promise.all(flips);
    // 勝方亮起來
    seats.forEach((s) => { const r = roles.get(s.id); if (r && o.winner && fac(r) === o.winner) { s.st.glow = 0.5; seatFlash(s, o.winner === 'wolf' ? C.crimson : C.goldHi, 0.8); } });
    await sleep(reduced() ? 0 : 1000 * tempo);
  }

  /* ───────── 畫面座標（DOM 名牌、點擊範圍）───────── */
  let screenCache = null;
  const corners = [new T.Vector3(-SW / 2, 0.02, 0), new T.Vector3(SW / 2, 0.02, 0), new T.Vector3(-SW / 2, SH, 0), new T.Vector3(SW / 2, SH, 0), new T.Vector3(0, SH * 0.5, 0)];
  function seatScreen() {
    if (screenCache) return screenCache;
    const W = host.clientWidth, H = host.clientHeight, out = [];
    cam.updateMatrixWorld();
    seats.forEach((s) => {
      if (!s.mat) { out.push({ id: s.id, x: 0, y: 0, w: 0, h: 0, vis: false, dead: !s.st.alive }); return; }
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, vis = true;
      const kk = ssOf(s), m = new T.Matrix4().compose(new T.Vector3().setFromMatrixPosition(s.mat), new T.Quaternion().setFromRotationMatrix(new T.Matrix4().extractRotation(s.mat)), new T.Vector3(kk, kk, kk));
      corners.forEach((c) => { pv.copy(c).applyMatrix4(m).project(cam); if (pv.z > 1 || pv.z < -1) vis = false; const x = (pv.x * 0.5 + 0.5) * W, y = (-pv.y * 0.5 + 0.5) * H; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
      if (s.st.hidden) vis = false;
      out.push({ id: s.id, x: (x0 + x1) / 2, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0), vis: vis && x1 > 0 && x0 < W && y1 > 0 && y0 < H, dead: !s.st.alive });
    });
    screenCache = out;
    return out;
  }
  function clockScreen() {
    if (!R.clockAt) return null;
    const W = host.clientWidth, H = host.clientHeight;
    pv.copy(R.clockAt).project(cam); const x = (pv.x * 0.5 + 0.5) * W, y = (-pv.y * 0.5 + 0.5) * H;
    pv.copy(R.clockAt).add(new T.Vector3(0.8 * HS, 0, 0)).project(cam); const r = Math.abs((pv.x * 0.5 + 0.5) * W - x);
    return { x, y, r, vis: pv.z < 1 };
  }

  /* ───────── 載入的最後：分批先畫一次 ─────────
     沒有平行編譯著色器的瀏覽器（Safari、軟體繪圖）會在第一次把整個場景畫出來時一口氣連結所有著色器，主執行緒卡住好幾秒，
     而那一刻正是開場動畫的第一秒。趁載入畫面還在，把場景分成幾批、一次只讓一批看得見各畫一張，批與批之間讓出主執行緒。
     燈一直留著（燈的數量會改變著色器），畫布這時還是透明的，看不到半成品。 */
  async function warmShaders() {
    const r = S.renderer, kids = sc.children.slice(), vis = kids.map((o) => o.visible);
    const objs = kids.map((o, j) => j).filter((j) => !kids[j].isLight && vis[j]);
    const per = Math.max(1, Math.ceil(objs.length / 8));
    try {
      for (let i = 0; i < objs.length; i += per) {
        const on = new Set(objs.slice(i, i + per));
        kids.forEach((o, j) => { o.visible = vis[j] && (o.isLight || on.has(j)); });
        r.render(sc, cam);
        progress(0.92 + 0.07 * Math.min(1, (i + per) / objs.length), '點燈');
        await tick();
        if (dead) return;
      }
    } catch (e) { /* 略過：真的畫的時候再編 */ } finally { kids.forEach((o, j) => { o.visible = vis[j]; }); }
    try { r.render(sc, cam); } catch (e) { /* 略過 */ }
    await tick();
  }

  /* ───────── 跑不動：降解析度 → 再降並關掉倒影 → 交給呼叫端退回平面 ───────── */
  let gt = 0, gn = 0, warm = false, bad = 0, lv = 0;
  function slowCheck(dt) {
    if (W3D.quality !== 'auto' || lv >= 3 || document.hidden) return;
    gt += dt; gn++; if (gt < 2.5) return;
    const avg = gt / gn; gt = 0; gn = 0;
    if (!warm) { warm = true; return; }
    if (avg < 1 / 20) { bad = 0; return; }
    if (++bad < 2) return; bad = 0; lv++;
    if (lv === 1) { S.opts.resolution = 0.8; S.resize(); }
    else if (lv === 2) { S.opts.resolution = 0.62; if (R.floor) R.floor.setMirror({ strength: 0 }); if (R.dust) R.dust.visible = false; S.resize(); }
    else if (opts.onSlow) opts.onSlow();
  }

  // 點到立牌（DOM 名牌被藏起來的時候也點得到）
  const offTap = S.on('tap', (e) => {
    if (!built || !R.portraitMesh || !opts.onTap) return;
    R.standees.forEach((m) => { m.boundingSphere = null; });
    const hit = S.pick(e.x, e.y, R.standees, { recursive: false });
    if (hit && hit.instanceId != null && seats[hit.instanceId]) opts.onTap(seats[hit.instanceId].id);
  });

  /* ───────── 建起來 ───────── */
  const ready = (async () => {
    progress(0.02, '佈景');
    const keys = Object.keys(FILES); let got = 0;
    const loads = {};
    keys.forEach((k) => { loads[k] = loadGLB(FILES[k]).then((m) => { got++; progress(0.1 + 0.5 * got / keys.length, '模型'); return m; }); });
    Object.values(loads).forEach((p) => p.catch(() => {}));
    await W3D.preload(KINDS, (p) => progress(0.04 + 0.36 * p, '材質'));
    const mdl = {};
    for (const k of keys) mdl[k] = await loads[k];
    if (dead) throw new Error('disposed');
    const steps = [buildRoom, () => buildHall(mdl.hall), () => buildTable(mdl.table), () => buildChairs(mdl.chair), () => buildStandees(mdl.standee), () => buildClock(mdl.clock), () => buildCandelabras(mdl.candelabra), () => buildCurtains(mdl.curtain), buildTabletop, buildLights];
    for (let i = 0; i < steps.length; i++) { if (dead) throw new Error('disposed'); steps[i](); progress(0.62 + 0.3 * (i + 1) / steps.length, '佈景'); await tick(); }
    homeCam = new T.Vector3(0, 4, 8);
    layout(); computePoses(); layout(); computePoses();
    if (opts.revealed) Object.keys(opts.revealed).forEach((id) => { const s = seatOf(id); if (s) { R.cardState[s.i].role = opts.revealed[id]; faceCell(opts.revealed[id]).then(() => { if (!dead) { const cs = R.cardState[s.i]; cs.flip = 1; cs.raise = 0.5; refreshCells(); } }); } });
    placeCards(true);
    applyPhase();
    goCam(0);
    built = true;
    if (pendingSync) { const p = pendingSync; pendingSync = null; sync(p); }
    update(0, 0);
    try { if (S.renderer.compileAsync) await S.renderer.compileAsync(sc, cam); } catch (e) { /* 略過 */ }
    await warmShaders();
    if (dead) throw new Error('disposed');
    // 卡背換成正式的那一張
    const WC = opts.cards || window.WWCards;
    if (WC && WC.url) WC.url('back').then(loadTex).then((t) => { if (t && !dead) { R.backMat.map = t; R.backMat.needsUpdate = true; } });
    progress(1, '完成');
    busy(1500);
    rec('ready');
    return true;
  })();
  ready.catch(() => {});

  const ctl = {
    ready, stage: S, trace, W3D,
    get phaseName() { return phase; },
    get cameraMode() { return camMode; },
    phase(name, ms) {
      if (name !== 'day' && name !== 'night') return;
      if (name === phase && built) return;                         // 同一個階段重複呼叫（介面常常整個重畫）就不重播漸變
      rec('phase', { name }); setPhase(name, ms); if (name === 'night') setHour(clockSt.hT % 24 === 0 ? clockSt.hT : Math.ceil(clockSt.hT / 24) * 24);
    },
    sync, event, voteBegin, voteCast, voteEnd, voteClear, deal, dealSkip, dealEnd, finale,
    timer(frac) { clockSt.timer = frac == null ? null : clamp(+frac || 0, 0, 1); if (frac != null) busy(1200); },
    camera(mode) {
      if (mode !== 'theater' && mode !== 'first' && mode !== 'top') return camMode;
      rec('camera', { mode });
      camMode = mode; focusId = null; userCam = false; seats.forEach((s) => { s.st.hidden = mode === 'first' && s === viewer && s.st.alive; });
      setLimits(); goCam(reduced() ? 0 : 1100); layoutDirty = true;
      return camMode;
    },
    focus(id) {
      const s = id == null ? null : seatOf(id);
      if ((s ? s.id : null) === focusId) return;
      rec('focus', { id: s ? s.id : null });
      focusId = s ? s.id : null; userCam = false;
      if (built) goCam(reduced() ? 0 : 900);
    },
    follow(v) { follow = !!v; rec('follow', { on: follow }); if (built && !focusId) goCam(1000); },
    tempo(k) { tempo = clamp(+k || 1, 0.05, 3); },
    seatScreen, clockScreen,
    relayout() { if (built) { computePoses(); goCam(0); layoutDirty = true; } },
    // 測試用：目前場景的摘要（不含任何沒有公開的資料，因為這裡本來就拿不到）
    debug() {
      return {
        built, phase, camMode, focus: focusId, follow, layouts: layoutN, day: +blend.day.toFixed(3), house: +blend.house.toFixed(3), hour: clockSt.hT, timer: clockSt.timer,
        cam: cam.position.toArray().map((v) => +v.toFixed(3)), fov: +cam.fov.toFixed(2), objects: sc.children.length, dealing: !!dealing, own: !!ownCard,
        seats: seats.map((s) => ({ id: s.id, alive: s.st.alive, flash: +s.st.flash.toFixed(2), glow: +s.st.glow.toFixed(2), target: s.st.targetT, aim: s.st.aimT, awake: s.st.awakeT, pick: s.st.pickT, sel: s.st.selT, speak: s.st.speakT, card: R.cardState ? { role: R.cardState[s.i].role, up: R.cardState[s.i].flip > 0.5 } : null })),
        fx: live.size, tokens: tokens.map((t) => t.kind), badge: R.badgeState && R.badgeState.holder ? R.badgeState.holder.id : null,
        fxLight: R.L ? +R.L.fxl.intensity.toFixed(3) : 0, spot: R.L ? +R.L.spot.intensity.toFixed(2) : 0,
        stats: Object.assign({}, S.stats), tier, faces: faces.order.slice()
      };
    },
    dispose() {
      if (dead) return; dead = true; rec('dispose');
      try { offResize && offResize(); offTap && offTap(); offQuality && offQuality(); } catch (e) { /* 略過 */ }
      live.clear();
      try { S.dispose(); } catch (e) { /* 略過 */ }
    }
  };
  host.__wwTheater = ctl;
  return ctl;
}

window.WWTheater = { get supported() { return W3D.supported; }, mount, W3D, version: '1.0.0' };
export default window.WWTheater;

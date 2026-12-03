/* WARMTH OS · 辯論社 立體議事廳（os/debate-3d.js，ES module，建在 os/w3d.js 上）
   把正式辯論場上半部的場地插畫換成真的 3D 議事廳：Blender 做的共用道具組（舞台、弧形辯論席、主持講台、評審席、觀眾席、計時看板、隊旗）
   與六個場地各自的建築（assets/models/debate/*.glb，原始腳本在 tools/blender/debate/），辯手、主持人、評審是「玻璃頭像」，觀眾是一排排的剪影。
   debate-stage.js 用 import('./debate-3d.js') 延遲載入；載不到、不支援 WebGL2、跑不動時，舞台維持原本的 2D 插畫，辯論流程完全不受影響。
   說明文件：os/debate-3d.md（API、退回 2D 的條件、效能數字）。

   window.DB3D（也是 default export）
     .supported                      能不能建立 WebGL2
     .preload(venue) → Promise       先把模型抓下來（準備室就可以叫；不建 WebGL）
     .mount(hostEl, opts) → ctl      hostEl：放畫布的容器（舞台區塊）
        opts：{ venue, cast, onProgress(p, label), onPick({ key, name, role, side, x, y } | null), onBoard(), onSlow(), onFirstFrame() }
        cast：{ format:'1v1'|'2v2'|'3v3', seats:{ host|aff1…neg3:{ name, avatar, role, you } }, judges:[{ id, name, mono, role }], motion }
     ctl.ready                       Promise<true>：模型、貼圖、著色器都準備好、第一幀畫完（失敗會 reject，呼叫端維持 2D）
     ctl.state(st)                   跟著辯論走：{ phase, speaker, to, kind, next, states:{座位:狀態}, seg:{ key,label,en,kind,t,index,total },
                                       clock, fclock:{aff,neg}, freeOn, paused, judges:[{ mono, status }], verdict:{ winner, votes, best }, revealed, motion }
     ctl.view(name)                  'stage'（辯論場）｜'judge'（評審席）｜'verdict'（裁決）｜'off'（不在畫面上：停止算圖）
     ctl.cam(mode)                   'auto' 自動運鏡｜'free' 自由看；不給參數＝讀目前的
     ctl.react(kind)                 'applause'（觀眾輕輕鼓掌、燈光回暖）
     ctl.calm(bool)                  減少動態（鏡頭直接切、不漂移、觀眾不動）
     ctl.layout() → { people:[{ key, x, y, r, visible }], board:{ x, y, visible } }（畫布內的像素）
     ctl.resize()                    容器搬家（換頁面）後呼叫
     ctl.stats() → { calls, triangles, fps, tier, pr, ms }
     ctl.dispose()

   座標：Blender 的 (x, y, z) → three 的 (x, z, −y)。舞台在 −Z（遠處），評審席與觀眾在 +Z；正方在左（−X）、反方在右（+X）。 */
import W3D from './w3d.js';

const T = W3D.T, U = W3D.util, MAT = W3D.mat;
const TAU = Math.PI * 2, D2R = Math.PI / 180;
const clamp = U.clamp, lerp = U.lerp;
const DIR = new URL('../assets/models/debate/', import.meta.url).href;
const FILES = { kit: 'debate-kit.glb', oak: 'hall-oak.glb', crimson: 'hall-crimson.glb', moon: 'hall-moon.glb', neon: 'hall-neon.glb', marble: 'hall-marble.glb', glass: 'hall-glass.glb' };
const SIDE = { aff: '#526F92', neg: '#805364', host: '#B7A58A', judge: '#B7A58A' };
const SOFT = { aff: '#A5B9D4', neg: '#D0A6B5', host: '#E6D3AE', judge: '#E6D3AE' };
const SERIF = '"Noto Serif TC", "Songti TC", "Source Han Serif TC", "PMingLiU", serif';
const SANS = '-apple-system, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif';
const MONO = '"SF Mono", "JetBrains Mono", Menlo, Consolas, monospace';
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const easeIO = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const bv = (x, y, z, out) => (out || new T.Vector3()).set(x, z || 0, -y);          // Blender → three

/* ───────────────────────── 量化的 GLB 還原（tools/blender/debate/quantize.py 的反向；抄自 space-merge.js） ───────────────────────── */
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
const byName = (root, name) => { let hit = null; root.traverse((o) => { if (!hit && o.name === name) hit = o; }); return hit; };
const partsOf = (node) => (node.isMesh ? [node] : node.children.filter((c) => c.isMesh));
const matName = (m) => (m && m.material && m.material.name) || '';
function loadModel(key) { return W3D.assets.model(DIR + FILES[key]).then(dequant); }
function preload(venue) { return Promise.all([loadModel('kit'), loadModel(FILES[venue] ? venue : 'oak')]).then(() => true); }

/** 'x,y,z,yaw[,s];…'（Blender 座標、度）→ [Matrix4] */
function parseInst(str) {
  const out = [], d = new T.Object3D();
  String(str || '').split(';').forEach((s) => {
    const a = s.split(',').map(Number); if (a.length < 4 || !isFinite(a[0])) return;
    bv(a[0], a[1], a[2], d.position); d.rotation.set(0, a[3] * D2R, 0); d.scale.setScalar(a[4] || 1); d.updateMatrix(); out.push(d.matrix.clone());
  });
  return out;
}

/* ───────────────────────── 畫布貼圖 ───────────────────────── */
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function texOf(c, o) {
  o = o || {};
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.flipY = !!o.flipY; t.anisotropy = o.aniso || 4;
  if (o.repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; } if (o.repeatU) t.wrapS = T.RepeatWrapping;
  return t;
}
function loadImage(src) {
  return new Promise((res, rej) => {
    const img = new Image();
    try { if (/^https?:/i.test(src) && new URL(src, location.href).origin !== location.origin) img.crossOrigin = 'anonymous'; } catch (e) { /* 略過 */ }
    img.decoding = 'async'; img.onload = () => res(img); img.onerror = () => rej(new Error('圖片載入失敗')); img.src = src;
  });
}
function rnd(seed) { return U.rng(seed); }
function softDot() {
  const c = canvas(64, 64), x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.22, 'rgba(255,255,255,.55)'); g.addColorStop(0.55, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}
/** 書背：一長條（U 方向重複）；書頂高低不一，上面透明（alphaTest） */
function booksTexture() {
  const W = 2048, H = 256, c = canvas(W, H), x = c.getContext('2d'), r = rnd(31);
  const pal = ['#5a1a22', '#6e2430', '#2e3b2c', '#23324a', '#7a5a2a', '#3a2418', '#1c1a1a', '#5e4a36', '#4a1420', '#2a2f3e', '#8a6a3a', '#3e2a40'];
  let px = 0;
  while (px < W) {
    const w = Math.round(26 + r() * 40), h = Math.round(H * (0.62 + r() * 0.36)), col = pal[(r() * pal.length) | 0];
    const y0 = H - h, tilt = r() < 0.06;
    x.save(); if (tilt) { x.translate(px + w, H); x.rotate(-0.08); x.translate(-px - w, -H); }
    const g = x.createLinearGradient(px, 0, px + w, 0);
    g.addColorStop(0, 'rgba(0,0,0,.45)'); g.addColorStop(0.18, col); g.addColorStop(0.55, col); g.addColorStop(0.82, 'rgba(0,0,0,.25)'); g.addColorStop(1, 'rgba(0,0,0,.55)');
    x.fillStyle = col; x.fillRect(px, y0, w - 1, h); x.fillStyle = g; x.fillRect(px, y0, w - 1, h);
    if (r() < 0.7) { x.fillStyle = 'rgba(214,180,110,' + (0.35 + r() * 0.4) + ')'; const b = y0 + h * (0.12 + r() * 0.1); x.fillRect(px + 2, b, w - 5, 3); x.fillRect(px + 2, b + 7, w - 5, 2); x.fillRect(px + 2, H - h * 0.14, w - 5, 2); }
    if (r() < 0.5) { x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(px + w * 0.2, y0 + h * 0.36, w * 0.6, h * 0.22); x.fillStyle = 'rgba(214,180,110,.4)'; x.fillRect(px + w * 0.3, y0 + h * 0.42, w * 0.4, 2); }
    x.restore();
    px += w + (r() < 0.08 ? Math.round(10 + r() * 30) : 0);
  }
  return texOf(c, { repeatU: true });
}
/** 月光講堂的窗：深藍的夜空、菱形鉛條、靠近下緣一點城市的微光；moon＝中間那扇畫一輪月亮 */
function windowTexture(moon) {
  const W = moon ? 512 : 256, H = moon ? 1024 : 768, c = canvas(W, H), x = c.getContext('2d'), r = rnd(moon ? 9 : 5);
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0b1530'); g.addColorStop(0.55, '#1d3466'); g.addColorStop(0.85, '#3a5590'); g.addColorStop(1, '#5a6fa0');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  for (let i = 0; i < (moon ? 160 : 70); i++) { x.fillStyle = 'rgba(220,232,255,' + (0.25 + r() * 0.6) + ')'; const s = r() < 0.1 ? 2 : 1; x.fillRect(r() * W, r() * H * 0.7, s, s); }
  if (moon) {
    const mx = W * 0.5, my = H * 0.3, mr = W * 0.17;
    const gl = x.createRadialGradient(mx, my, mr * 0.6, mx, my, mr * 3.2); gl.addColorStop(0, 'rgba(200,220,255,.55)'); gl.addColorStop(1, 'rgba(200,220,255,0)');
    x.fillStyle = gl; x.fillRect(0, 0, W, H);
    const md = x.createRadialGradient(mx - mr * 0.3, my - mr * 0.3, mr * 0.1, mx, my, mr);
    md.addColorStop(0, '#fbfbf6'); md.addColorStop(0.75, '#e8ecf2'); md.addColorStop(1, '#c9d3e6');
    x.fillStyle = md; x.beginPath(); x.arc(mx, my, mr, 0, TAU); x.fill();
    x.fillStyle = 'rgba(150,165,190,.25)'; [[-0.3, -0.1, 0.22], [0.25, 0.2, 0.16], [0.05, -0.35, 0.1], [-0.1, 0.35, 0.12]].forEach((m) => { x.beginPath(); x.arc(mx + m[0] * mr, my + m[1] * mr, m[2] * mr, 0, TAU); x.fill(); });
  }
  // 菱形鉛條
  x.strokeStyle = 'rgba(8,12,22,.75)'; x.lineWidth = moon ? 3 : 2.2;
  const s = moon ? 64 : 48;
  for (let k = -H; k < W + H; k += s) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k + H * 0.5, H); x.stroke(); x.beginPath(); x.moveTo(k, 0); x.lineTo(k - H * 0.5, H); x.stroke(); }
  return texOf(c);
}
/** 霓虹議事廳的背牆：深藍到紫的背光、幾道直立的光柱 */
function glowTexture() {
  const W = 1024, H = 512, c = canvas(W, H), x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#050816'); g.addColorStop(0.35, '#0d1a44'); g.addColorStop(0.62, '#1a3a8a'); g.addColorStop(0.8, '#2a2a7a'); g.addColorStop(1, '#0a0a24');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  const h = x.createRadialGradient(W / 2, H * 0.62, 10, W / 2, H * 0.62, W * 0.55); h.addColorStop(0, 'rgba(111,227,255,.38)'); h.addColorStop(1, 'rgba(111,227,255,0)');
  x.fillStyle = h; x.fillRect(0, 0, W, H);
  x.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 13; i++) { const px = (i + 0.5) / 13 * W, lg = x.createLinearGradient(px - 18, 0, px + 18, 0); lg.addColorStop(0, 'rgba(120,160,255,0)'); lg.addColorStop(0.5, 'rgba(120,170,255,.16)'); lg.addColorStop(1, 'rgba(120,160,255,0)'); x.fillStyle = lg; x.fillRect(px - 18, H * 0.1, 36, H * 0.8); }
  x.globalCompositeOperation = 'source-over';
  return texOf(c);
}
/** 圓廳穹頂的藻井（一格，重複貼） */
function cofferTexture() {
  const S = 256, c = canvas(S, S), x = c.getContext('2d');
  x.fillStyle = '#d9cdb7'; x.fillRect(0, 0, S, S);
  const step = (k, col) => { x.fillStyle = col; x.fillRect(S * k, S * k, S * (1 - 2 * k), S * (1 - 2 * k)); };
  step(0.1, '#c4b69c'); step(0.16, '#b3a486'); step(0.22, '#a69677'); step(0.28, '#9a8a6c');
  x.fillStyle = 'rgba(255,248,230,.35)'; x.fillRect(S * 0.1, S * 0.1, S * 0.8, 4); x.fillRect(S * 0.1, S * 0.1, 4, S * 0.8);
  x.fillStyle = '#c9a764'; x.beginPath(); x.arc(S / 2, S / 2, S * 0.07, 0, TAU); x.fill();
  return texOf(c, { repeat: true });
}
/** 溫室外的花園：柔焦的樹叢與天空（一圈圓柱面） */
function gardenTexture() {
  const W = 2048, H = 512, c = canvas(W, H), x = c.getContext('2d'), r = rnd(17);
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#bcdcec'); g.addColorStop(0.42, '#e4f0ea'); g.addColorStop(0.58, '#b4d0a4'); g.addColorStop(1, '#4e7440');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.filter = 'blur(10px)';
  for (let i = 0; i < 70; i++) {
    const px = r() * W, py = H * (0.5 + r() * 0.42), rr = 40 + r() * 120;
    const greens = ['#4f7a42', '#6a9454', '#3a6434', '#7aa462', '#5e8a4c', '#93b878', '#2f5a30'];
    x.fillStyle = greens[(r() * greens.length) | 0]; x.globalAlpha = 0.55 + r() * 0.4;
    x.beginPath(); x.ellipse(px, py, rr * 1.3, rr, 0, 0, TAU); x.fill();
  }
  for (let i = 0; i < 12; i++) { const px = r() * W; x.fillStyle = r() < 0.5 ? '#3e6236' : '#4e7444'; x.globalAlpha = 0.7; x.beginPath(); x.ellipse(px, H * 0.4, 70 + r() * 60, 130 + r() * 60, 0, 0, TAU); x.fill(); }
  x.filter = 'blur(4px)';
  for (let i = 0; i < 90; i++) { x.fillStyle = ['#f2d6e0', '#fff4d8', '#e8a0b0', '#f6e6a8', '#ffffff'][(r() * 5) | 0]; x.globalAlpha = 0.5 + r() * 0.4; x.beginPath(); x.arc(r() * W, H * (0.62 + r() * 0.3), 3 + r() * 6, 0, TAU); x.fill(); }
  x.globalAlpha = 1; x.filter = 'none';
  const sun = x.createRadialGradient(W * 0.3, H * 0.1, 10, W * 0.3, H * 0.1, W * 0.25); sun.addColorStop(0, 'rgba(255,250,232,.8)'); sun.addColorStop(1, 'rgba(255,250,232,0)');
  x.fillStyle = sun; x.fillRect(0, 0, W, H);
  return texOf(c, { repeatU: true });
}
/** 赤陶地磚（溫室地面；0.5 公尺一塊） */
function tileTexture() {
  const S = 512, c = canvas(S, S), x = c.getContext('2d'), r = rnd(23);
  x.fillStyle = '#7a4a34'; x.fillRect(0, 0, S, S);
  const n = 4, w = S / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const k = 0.9 + r() * 0.2, base = [176 * k, 104 * k, 72 * k].map((v) => Math.round(v));
    x.fillStyle = 'rgb(' + base.join(',') + ')'; x.fillRect(i * w + 3, j * w + 3, w - 6, w - 6);
    for (let s = 0; s < 40; s++) { x.fillStyle = 'rgba(' + (r() < 0.5 ? '255,220,190' : '90,40,20') + ',' + (r() * 0.08) + ')'; x.fillRect(i * w + r() * w, j * w + r() * w, 6 + r() * 20, 6 + r() * 20); }
  }
  return texOf(c, { repeat: true });
}

/* 隊旗（左半正方、右半反方）。旗面是 1×2.45 公尺貼在 512×1024 上：直向的字要先壓扁一點才不會被拉長 */
function bannerTexture(vs) {
  const W = 1024, H = 1024, c = canvas(W, H), x = c.getContext('2d');
  [['aff', 0, '正', '正方', 'AFFIRMATIVE'], ['neg', 512, '反', '反方', 'NEGATIVE']].forEach(([side, ox, ch, zh, en]) => {
    const base = new T.Color(SIDE[side]), deep = base.clone().multiplyScalar(0.45), soft = new T.Color(SOFT[side]);
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#' + base.clone().multiplyScalar(0.95).getHexString()); g.addColorStop(1, '#' + deep.getHexString());
    x.fillStyle = g; x.fillRect(ox, 0, 512, H);
    for (let i = 0; i < 512; i += 4) { x.fillStyle = 'rgba(255,255,255,' + (i % 8 ? 0.025 : 0.05) + ')'; x.fillRect(ox + i, 0, 1, H); }
    x.strokeStyle = vs.trimInk; x.lineWidth = 6; x.strokeRect(ox + 30, 30, 452, H - 60);
    x.lineWidth = 2; x.strokeRect(ox + 46, 46, 420, H - 92);
    x.save(); x.translate(ox + 256, 0); x.scale(1, 0.82);
    x.fillStyle = 'rgba(0,0,0,.18)'; x.beginPath(); x.arc(0, 250, 120, 0, TAU); x.fill();
    x.strokeStyle = vs.trimInk; x.lineWidth = 5; x.beginPath(); x.arc(0, 250, 112, 0, TAU); x.stroke();
    x.lineWidth = 2; x.beginPath(); x.arc(0, 250, 96, 0, TAU); x.stroke();
    x.fillStyle = '#' + soft.getHexString(); x.font = '600 132px ' + SERIF; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(ch, 0, 256);
    x.fillStyle = 'rgba(255,255,255,.92)'; x.font = '600 110px ' + SERIF; x.fillText(zh[0], 0, 520); x.fillText(zh[1], 0, 650);
    x.fillStyle = vs.trimInk; x.font = '600 30px ' + SANS; x.fillText(en.split('').join(' '), 0, 800);
    x.fillRect(-60, 860, 120, 3);
    x.restore();
  });
  return texOf(c);
}
/** 頭像圖集：4×4 格，每格 256。debater＝依隊伍上色的字標，圖片載得到就換上；judge＝羅馬數字 */
function faceAtlas(list) {
  const S = 256, c = canvas(1024, 1024), x = c.getContext('2d');
  const tex = texOf(c, { flipY: true }); tex.anisotropy = 4;
  const glaze = (ox, oy) => {
    const v = x.createRadialGradient(ox + S / 2, oy + S / 2, S * 0.3, ox + S / 2, oy + S / 2, S * 0.5);
    v.addColorStop(0, 'rgba(6,10,18,0)'); v.addColorStop(0.72, 'rgba(6,10,18,.1)'); v.addColorStop(1, 'rgba(6,10,18,.55)');
    x.fillStyle = v; x.fillRect(ox, oy, S, S);
    x.save(); x.beginPath(); x.rect(ox, oy, S, S); x.clip(); x.globalCompositeOperation = 'screen'; x.translate(ox + S * 0.36, oy + S * 0.25); x.rotate(-0.62); x.scale(1, 0.34);
    const h = x.createRadialGradient(0, 0, 0, 0, 0, S * 0.3); h.addColorStop(0, 'rgba(235,242,255,.28)'); h.addColorStop(1, 'rgba(235,242,255,0)');
    x.fillStyle = h; x.beginPath(); x.arc(0, 0, S * 0.3, 0, TAU); x.fill(); x.restore();
  };
  const jobs = [];
  list.forEach((p, i) => {
    const ox = (i % 4) * S, oy = ((i / 4) | 0) * S, side = p.side || 'host';
    const base = new T.Color(SIDE[side] || SIDE.host), g = x.createRadialGradient(ox + S * 0.5, oy + S * 0.36, S * 0.05, ox + S * 0.5, oy + S * 0.5, S * 0.72);
    g.addColorStop(0, '#' + base.clone().multiplyScalar(0.85).getHexString()); g.addColorStop(0.6, '#' + base.clone().multiplyScalar(0.42).getHexString()); g.addColorStop(1, '#' + base.clone().multiplyScalar(0.2).getHexString());
    x.fillStyle = g; x.fillRect(ox, oy, S, S);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    if (p.mono) {
      x.fillStyle = '#efe2c4'; x.font = '500 ' + Math.round(S * (p.mono.length > 2 ? 0.3 : 0.38)) + 'px ' + SERIF; x.fillText(p.mono, ox + S / 2, oy + S * 0.46);
      x.fillStyle = 'rgba(239,226,196,.7)'; x.font = '600 ' + Math.round(S * 0.075) + 'px ' + SANS; x.fillText('評 審', ox + S / 2, oy + S * 0.72);
    } else {
      const ch = Array.from(String(p.name || '?').trim() || '?')[0];
      x.fillStyle = 'rgba(241,240,237,.94)'; x.font = '500 ' + Math.round(S * 0.44) + 'px ' + SERIF; x.fillText(ch, ox + S / 2, oy + S / 2 + S * 0.025);
    }
    glaze(ox, oy);
    tex.needsUpdate = true;
    if (p.avatar && !p.mono) jobs.push(loadImage(p.avatar).then((img) => {
      const t = canvas(S, S), tx = t.getContext('2d'), w = img.naturalWidth || S, h = img.naturalHeight || S, k = Math.max(S / w, S / h);
      tx.drawImage(img, (S - w * k) / 2, (S - h * k) / 2, w * k, h * k);
      tx.getImageData(0, 0, 1, 1);                         // 跨網域不給讀的圖在這裡丟例外 → 維持字標
      x.clearRect(ox, oy, S, S); x.drawImage(t, ox, oy); glaze(ox, oy); tex.needsUpdate = true;
    }).catch(() => { /* 維持字標 */ }));
  });
  return { tex, ready: Promise.all(jobs), cell: (i) => [(i % 4) * 0.25, 1 - (((i / 4) | 0) + 1) * 0.25] };
}
/** 桌牌圖集：2 欄 × 6 列（每格 512×170） */
function plateAtlas(list, vs) {
  const c = canvas(1024, 1024), x = c.getContext('2d'), CW = 512, CH = 170;
  list.forEach((p, i) => {
    const ox = (i % 2) * CW, oy = ((i / 2) | 0) * CH;
    x.fillStyle = vs.plate[0]; x.fillRect(ox, oy, CW, CH);
    x.strokeStyle = vs.plate[2]; x.lineWidth = 3; x.strokeRect(ox + 10, oy + 10, CW - 20, CH - 20);
    x.fillStyle = SIDE[p.side] || SIDE.host; x.fillRect(ox + 10, oy + CH - 26, CW - 20, 16);
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = vs.plate[1];
    let size = 64; x.font = '600 ' + size + 'px ' + SERIF;
    while (x.measureText(p.name || '').width > CW - 70 && size > 30) { size -= 4; x.font = '600 ' + size + 'px ' + SERIF; }
    x.fillText(p.name || '—', ox + CW / 2, oy + 66);
    x.font = '600 24px ' + SANS; x.fillStyle = vs.plate[2]; x.fillText((p.role || '').split('').join(' '), ox + CW / 2, oy + 118);
  });
  return { tex: texOf(c), uv: (i) => [(i % 2) * 0.5, ((i / 2) | 0) * CH / 1024, 0.5, (CH - 4) / 1024] };
}

/* ───────────────────────── 計時看板 ───────────────────────── */
function boardPainter(vs) {
  const W = 1024, H = 384, c = canvas(W, H), x = c.getContext('2d'), tex = texOf(c);
  tex.generateMipmaps = true;
  let last = '';
  const mm = (s) => { s = Math.max(0, Math.ceil(s || 0)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
  const fit = (txt, font, max, size) => { let k = size; x.font = font.replace('#', k); while (x.measureText(txt).width > max && k > 18) { k -= 2; x.font = font.replace('#', k); } return k; };
  function frame() {
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, vs.board.bg[0]); g.addColorStop(1, vs.board.bg[1]);
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.strokeStyle = vs.board.line; x.globalAlpha = 0.55; x.lineWidth = 2; x.strokeRect(18, 18, W - 36, H - 36); x.globalAlpha = 1;
  }
  function paint(st) {
    const seg = st.seg || {}, ph = st.phase || 'idle';
    const low = seg.t >= 90 && st.clock <= 30 && st.clock > 0 && (ph === 'deliver' || ph === 'gen' || ph === 'user');
    const up = st.clock <= 0 && seg.kind !== 'host' && (ph === 'deliver' || ph === 'user');
    const key = [ph, seg.key, seg.label, mm(st.clock), seg.kind === 'free' ? mm(st.fclock && st.fclock.aff) + mm(st.fclock && st.fclock.neg) + st.freeOn : '', st.speakerName, low, up, st.revealed, st.verdict && st.verdict.winner, (st.judges || []).map((j) => j.status).join(), st.motion, st.prog && Math.round(st.prog * 60)].join('|');
    if (key === last) return false;
    last = key;
    frame();
    x.textBaseline = 'alphabetic';
    const ink = vs.board.ink, dim = vs.board.dim, acc = vs.board.line;
    if (ph === 'verdict' && st.verdict && st.revealed) {
      const v = st.verdict, w = v.winner, col = w === 'draw' ? acc : SOFT[w];
      x.textAlign = 'center'; x.fillStyle = dim; x.font = '600 26px ' + SANS; x.fillText('T H E   P A N E L   H A S   D E C I D E D', W / 2, 78);
      x.fillStyle = col; x.font = '600 120px ' + SERIF; x.fillText(w === 'draw' ? '平手' : (w === 'aff' ? '正方' : '反方') + '勝', W / 2, 214);
      x.font = '500 54px ' + MONO; x.fillStyle = ink;
      x.fillText((v.votes ? v.votes.aff : 0) + ' : ' + (v.votes ? v.votes.neg : 0), W / 2, 296);
      x.font = '600 22px ' + SANS; x.fillStyle = SOFT.aff; x.textAlign = 'right'; x.fillText('正方', W / 2 - 110, 290);
      x.fillStyle = SOFT.neg; x.textAlign = 'left'; x.fillText('反方', W / 2 + 110, 290);
      if (v.best) { x.textAlign = 'center'; x.fillStyle = dim; x.font = '500 24px ' + SANS; x.fillText('最佳辯手　' + v.best, W / 2, 344); }
    } else if (ph === 'judge' || ph === 'verdict') {
      const js = st.judges || [];
      x.textAlign = 'left'; x.fillStyle = dim; x.font = '600 24px ' + SANS; x.fillText('D E L I B E R A T I O N', 56, 82);
      x.fillStyle = ink; x.font = '600 74px ' + SERIF; x.fillText(js.length && js.every((j) => j.status === 'done') ? '評審已密封' : '評審合議中', 56, 176);
      x.fillStyle = dim; x.font = '500 26px ' + SANS; x.fillText('結果揭曉前，三份評分都是密封的', 58, 228);
      js.forEach((j, i) => {
        const cx = W - 140 - (js.length - 1 - i) * 128, cy = 150, done = j.status === 'done';
        x.strokeStyle = done ? acc : 'rgba(255,255,255,.25)'; x.lineWidth = 3; x.beginPath(); x.arc(cx, cy, 48, 0, TAU); x.stroke();
        if (done) { x.fillStyle = 'rgba(183,165,138,.22)'; x.fill(); }
        x.fillStyle = done ? ink : dim; x.textAlign = 'center'; x.font = '500 40px ' + SERIF; x.fillText(j.mono || '', cx, cy + 14);
        x.font = '600 20px ' + SANS; x.fillText(done ? '已密封' : j.status === 'error' ? '未完成' : '審閱中', cx, cy + 86);
      });
      x.fillStyle = 'rgba(255,255,255,.1)'; x.fillRect(56, 300, W - 112, 6);
      const k = js.length ? js.filter((j) => j.status === 'done').length / js.length : 0;
      x.fillStyle = acc; x.fillRect(56, 300, (W - 112) * k, 6);
    } else if (ph === 'idle' || (!seg.key && ph !== 'over')) {
      x.textAlign = 'center'; x.fillStyle = dim; x.font = '600 24px ' + SANS; x.fillText('T H E   M O T I O N', W / 2, 92);
      const t = String(st.motion || '辯論即將開始');
      const k = fit(t, '600 #px ' + SERIF, W - 140, 60); x.fillStyle = ink; x.font = '600 ' + k + 'px ' + SERIF;
      if (x.measureText(t).width > W - 140 && t.length > 14) { const half = Math.ceil(t.length / 2); x.fillText(t.slice(0, half), W / 2, 190); x.fillText(t.slice(half), W / 2, 190 + k * 1.25); } else x.fillText(t, W / 2, 210);
    } else {
      const side = seg.side || 'host', col = side === 'aff' || side === 'neg' ? SOFT[side] : acc;
      x.textAlign = 'left'; x.fillStyle = dim; x.font = '600 22px ' + SANS;
      x.fillText(('SEGMENT ' + String((seg.index || 0) + 1).padStart(2, '0') + ' / ' + String(seg.total || 0).padStart(2, '0')).split('').join(' ').replace(/ {3}/g, '   '), 56, 78);
      x.fillStyle = col; x.fillRect(56, 98, 44, 4);
      const k = fit(seg.label || '', '600 #px ' + SERIF, 560, 66); x.fillStyle = ink; x.font = '600 ' + k + 'px ' + SERIF; x.fillText(seg.label || '', 56, 178);
      x.fillStyle = dim; x.font = '500 28px ' + SANS;
      const sub = ph === 'between' || ph === 'wait' ? '本段結束' + (st.nextLabel ? '・下一段：' + st.nextLabel : '') : ph === 'gen' ? (st.speakerName || '') + '　正在整理論點…' : ph === 'intro' ? (st.speakerName ? '下一位：' + st.speakerName : (seg.en || '')) : (st.speakerName || seg.en || '');
      const hostSeg = seg.kind === 'host' && ph !== 'between' && ph !== 'wait';
      fit(sub, '500 #px ' + SANS, hostSeg ? 460 : 600, 28); x.fillText(sub, 58, 232);
      x.textAlign = 'right';
      if (hostSeg && st.motion) {                                        // 主持的段落沒有計時：右邊放辯題
        x.fillStyle = dim; x.font = '600 20px ' + SANS; x.fillText('T H E   M O T I O N', W - 56, 82);
        x.fillStyle = ink; x.font = '600 38px ' + SERIF;
        const lines = [], chars = Array.from(String(st.motion)); let ln = '';
        chars.forEach((c) => { if (x.measureText(ln + c).width > 400 && ln) { lines.push(ln); ln = c; } else ln += c; });
        if (ln) lines.push(ln);
        if (lines.length > 3) { lines.length = 3; lines[2] = lines[2].slice(0, -1) + '…'; }
        lines.forEach((l, i) => x.fillText(l, W - 56, 140 + i * 50 + (3 - lines.length) * 18));
      }
      if (seg.kind === 'free') {
        const f = st.fclock || {};
        [['aff', 150], ['neg', 262]].forEach(([s2, y]) => {
          const on = st.freeOn === s2;
          x.fillStyle = on ? SOFT[s2] : 'rgba(255,255,255,.32)'; x.font = '600 26px ' + SANS; x.fillText(s2 === 'aff' ? '正方' : '反方', W - 300, y - 12);
          x.font = '500 ' + (on ? 96 : 78) + 'px ' + MONO; x.fillStyle = on ? ((f[s2] || 0) <= 30 ? '#F0B45A' : ink) : 'rgba(255,255,255,.4)'; x.fillText(mm(f[s2]), W - 56, y + 8);
        });
      } else if (up) {
        x.fillStyle = '#FF7A68'; x.font = '600 120px ' + SERIF; x.fillText('時間到', W - 50, 222);
      } else if (seg.kind !== 'host' && ph !== 'between' && ph !== 'wait') {
        x.fillStyle = low ? '#F0B45A' : ink; x.font = '500 150px ' + MONO; x.fillText(mm(st.clock), W - 46, 236);
      } else if (ph === 'between' || ph === 'wait') {
        x.fillStyle = dim; x.font = '500 96px ' + MONO; x.fillText('— —', W - 56, 222);
      }
      const p = st.prog == null ? 0 : st.prog;
      x.fillStyle = 'rgba(255,255,255,.1)'; x.fillRect(56, 300, W - 112, 6);
      x.fillStyle = up ? '#FF7A68' : low ? '#F0B45A' : col; x.fillRect(56, 300, (W - 112) * clamp(p, 0, 1), 6);
    }
    tex.needsUpdate = true;
    return true;
  }
  frame(); tex.needsUpdate = true;
  return { tex, paint };
}

/* ───────────────────────── 六個場地：材質、燈光、效果 ───────────────────────── */
const std = (o) => new T.MeshStandardMaterial(o);
const keep = (m) => { m.userData.w3dKeep = true; return m; };
const glowMat = (c, k) => keep(std({ color: new T.Color(c).multiplyScalar(0.25), emissive: new T.Color(c), emissiveIntensity: k == null ? 0.7 : k, roughness: 0.4, metalness: 0 }));
const basic = (o) => new T.MeshBasicMaterial(Object.assign({ toneMapped: false, fog: false }, o));
const KIT_BASE = {
  k_affGlow: () => glowMat(SOFT.aff), k_negGlow: () => glowMat(SOFT.neg),
  k_glass: () => MAT.clearGlass({ cheap: true, tint: '#eef6ff' }),
  k_water: () => std({ color: '#cfe4ee', transparent: true, opacity: 0.32, roughness: 0.05, metalness: 0, depthWrite: false }),
  k_metal: () => std({ color: '#2c2d31', metalness: 1, roughness: 0.3 }),
  k_dark: () => std({ color: '#151210', roughness: 0.78 }),
  k_micRing: () => keep(basic({ color: 0xffffff })),
  k_frame: () => std({ color: '#1c1916', metalness: 0.5, roughness: 0.35 }),
};
// 每個場地：kit＝共用道具換成什麼材質、hall＝建築；fill／key／lamps／spot＝燈；env＝反射用的環境；fx＝場地特有的光效
const VS = {
  oak: {
    bg: '#0d0a07', exposure: 1.08, fog: ['#0d0a07', 0.012],
    env: (h) => { h.dome('#3a2a1c', '#1a120b', '#080605'); h.panel('#ffd7a0', 6, [0, 7, -2], [5, 1.2]); h.panel('#ffe3bd', 2.4, [-7, 3, 1], [1.4, 4]); h.panel('#ffe3bd', 2.4, [7, 3, 1], [1.4, 4]); h.panel('#2a1d12', 1, [0, -6, 0], [30, 30]); },
    fill: ['#a5856a', '#1c140e', 0.55], key: ['#ffe2b8', 1.65, [-5, 10, 7]], spot: ['#fff0d8', 70],
    lamps: [[[0, 4.3, -2.6], '#ffcf96', 20, 13], [[0, 4.3, 4.6], '#ffcf96', 9, 10]],
    crowd: ['#2b221c', '#3a2e26', '#1f2a24', '#2f2a22', '#3c3430', '#28231f'],
    board: { bg: ['#120d09', '#0a0806'], ink: '#F2E6CF', dim: 'rgba(242,230,207,.46)', line: '#C9A764' }, trimInk: '#E2C98E', plate: ['#efe6d2', '#2a1f16', '#8a6a3e'],
    preload: ['oak', 'walnut', 'brass', 'leather', 'velvet', 'felt', 'darkWood', 'plaster', 'lacquer'],
    kit: {
      k_stage: () => MAT.oak({ color: '#c99a6e', repeat: 0.8 }), k_riser: () => MAT.darkWood({ color: '#7a5a42' }), k_trim: () => MAT.brass({ polish: 0.75 }),
      k_wood: () => MAT.walnut({ repeat: 1.4 }), k_desktop: () => MAT.leather({ color: '#1d4a34' }), k_aff: () => MAT.lacquer({ color: '#33506f' }), k_neg: () => MAT.lacquer({ color: '#5e3646' }),
      k_seat: () => MAT.leather({ color: '#3b2318' }), k_aseat: () => MAT.velvet({ color: '#1c4a33' }), k_frame: () => MAT.walnut(),
    },
    hall: {
      h_floor: () => MAT.oak({ color: '#b88a5e', repeat: 0.6 }), h_wall: () => MAT.walnut({ color: '#8a6a50', repeat: 1.8 }), h_wall2: () => MAT.plaster({ color: '#4c4a36' }),
      h_wood: () => MAT.walnut({ color: '#c09878', repeat: 2.2 }), h_trim: () => MAT.brass({ polish: 0.8 }), h_ceil: () => MAT.darkWood({ color: '#4a3424', repeat: 2 }), h_rug: () => MAT.felt({ color: '#1e3f2c', repeat: 1.2 }),
      h_emit: () => MAT.emissive({ color: '#ffd9a0', intensity: 2.6 }),
    },
    halo: { color: '#ffcf8a', size: 0.55, units: { oak_chandelier: [0.13, 0.85, 12, 0.45], oak_sconce: [0.22, 0, 1, 0.5] } },
    cast: [],
  },
  crimson: {
    bg: '#0e0606', exposure: 1.12, fog: ['#0e0606', 0.012],
    env: (h) => { h.dome('#3a1c1a', '#1a0a0a', '#060303'); h.panel('#ffcf98', 6, [0, 7.5, -2], [4, 1.2]); h.panel('#ffb878', 2.6, [-7, 3, 0], [1.2, 4]); h.panel('#ffb878', 2.6, [7, 3, 0], [1.2, 4]); h.panel('#2a1010', 1, [0, -6, 0], [30, 30]); },
    fill: ['#a06a60', '#1a0a0a', 0.5], key: ['#ffd8b8', 1.45, [-5, 10, 7]], spot: ['#fff0dc', 72],
    lamps: [[[0, 5.0, -2.4], '#ffc690', 22, 14], [[0, 5.0, 4.8], '#ffc690', 9, 10]],
    crowd: ['#2a1a1a', '#3a2424', '#22181c', '#33221e', '#2e1e24', '#3a2a24'],
    board: { bg: ['#140909', '#0a0505'], ink: '#F4E4D4', dim: 'rgba(244,228,212,.46)', line: '#B88452' }, trimInk: '#D9A66A', plate: ['#efe2d0', '#3a1414', '#8a5a3a'],
    preload: ['darkWood', 'brass', 'leather', 'velvet', 'felt', 'lacquer'],
    kit: {
      k_stage: () => MAT.darkWood({ color: '#a86a54', repeat: 0.8 }), k_riser: () => MAT.darkWood({ color: '#6a3a2e' }), k_trim: () => MAT.brass({ color: '#b07a44', polish: 0.55 }),
      k_wood: () => MAT.darkWood({ color: '#b46a58', repeat: 1.3 }), k_desktop: () => MAT.leather({ color: '#5a1622' }), k_aff: () => MAT.lacquer({ color: '#33506f' }), k_neg: () => MAT.lacquer({ color: '#6a3446' }),
      k_seat: () => MAT.velvet({ color: '#6e1426' }), k_aseat: () => MAT.velvet({ color: '#5a1020' }), k_frame: () => MAT.darkWood({ color: '#7a4a3a' }),
    },
    hall: {
      h_floor: () => MAT.darkWood({ color: '#8a5444', repeat: 0.7 }), h_wall: () => std({ color: '#1e100c', roughness: 0.9 }), h_wood: () => MAT.darkWood({ color: '#a8604c', repeat: 1.2 }),
      h_drape: () => MAT.velvet({ color: '#7e1630' }), h_trim: () => MAT.brass({ color: '#b07a44', polish: 0.55 }), h_rug: () => MAT.velvet({ color: '#4a0e1c' }), h_ceil: () => MAT.darkWood({ color: '#5a3024' }),
      h_emit: () => MAT.emissive({ color: '#ffcf98', intensity: 2.4 }),
    },
    halo: { color: '#ffc488', size: 0.6, units: { cr_chandelier: [0.1, 1.0, 8, 0.5] } },
    cast: [],
  },
  moon: {
    bg: '#04070e', exposure: 1.15, fog: ['#070b16', 0.022],
    env: (h) => { h.dome('#1a2a4c', '#0a1222', '#030508'); h.panel('#8fb0ff', 5, [-8, 5, 0], [0.8, 5]); h.panel('#8fb0ff', 5, [8, 5, 0], [0.8, 5]); h.panel('#c8d8ff', 6, [0, 6, -8], [1.6, 4]); h.panel('#ffb070', 3, [0, 2.5, -6], [3, 0.5]); h.panel('#05070c', 1, [0, -6, 0], [30, 30]); },
    fill: ['#5a6c96', '#0a0c14', 0.55], key: ['#b2c8ff', 1.35, [-8, 9, -3]], spot: ['#e6eeff', 64],
    lamps: [[[-4.55, 2.7, -5.75], '#ffb070', 7, 7], [[4.55, 2.7, -5.75], '#ffb070', 7, 7]],
    crowd: ['#1a1f2c', '#232a3a', '#1c2230', '#2a2f3c', '#20242e', '#262c3a'],
    board: { bg: ['#0a1020', '#060a14'], ink: '#E6EEFF', dim: 'rgba(230,238,255,.46)', line: '#9FB4D8' }, trimInk: '#C8D6EE', plate: ['#e4e8ee', '#1c2434', '#5a6a86'],
    preload: ['darkWood', 'silver', 'felt', 'velvet', 'blackStone', 'concrete', 'iron', 'lacquer', 'wax'],
    kit: {
      k_stage: () => MAT.blackStone({ polish: 0.35, color: '#8e98b0', repeat: 0.7 }), k_riser: () => MAT.concrete({ color: '#4a5262' }), k_trim: () => MAT.silver(),
      k_wood: () => MAT.darkWood({ color: '#8a96ae', repeat: 1.2 }), k_desktop: () => MAT.felt({ color: '#1c2c4c' }), k_aff: () => MAT.lacquer({ color: '#33506f' }), k_neg: () => MAT.lacquer({ color: '#5e3646' }),
      k_seat: () => MAT.velvet({ color: '#1e2c4a' }), k_aseat: () => MAT.velvet({ color: '#1a2644' }), k_frame: () => MAT.iron(),
    },
    hall: {
      h_floor: () => MAT.blackStone({ polish: 0.45, color: '#7c879e', repeat: 0.45 }), h_stone: () => MAT.concrete({ color: '#9aa2b4', repeat: 0.5 }), h_wall2: () => MAT.concrete({ color: '#6a7284', repeat: 0.5 }),
      h_metal: () => MAT.iron(), h_emit: () => MAT.emissive({ color: '#ffc890', intensity: 3 }), h_rug: () => MAT.felt({ color: '#1c2842' }), h_wax: () => MAT.wax(),
    },
    halo: { color: '#ffb468', size: 0.32, units: { mo_candelabra: [2.47, 0, 0, 0.6] }, flames: [-0.42, -0.21, 0, 0.21, 0.42] },
    cast: ['mo_pier'],
  },
  neon: {
    bg: '#02040a', exposure: 1.1, fog: ['#03050c', 0.018],
    env: (h) => { h.dome('#050816', '#03060f', '#010205'); h.panel('#6fe3ff', 10, [0, 6, -3], [6, 0.3]); h.panel('#3a3aa0', 1.6, [0, 2, -9], [12, 4]); h.panel('#6fe3ff', 3.5, [-8, 2.5, 0], [0.3, 4]); h.panel('#6fe3ff', 3.5, [8, 2.5, 0], [0.3, 4]); h.panel('#020308', 1, [0, -6, 0], [30, 30]); },
    fill: ['#2a3866', '#04050a', 0.3], key: ['#a8dcff', 0.85, [-5, 10, 7]], spot: ['#e8f8ff', 80],
    lamps: [[[0, 4.9, -2.4], '#6fd8ff', 14, 12]],
    crowd: ['#141a2a', '#1a2236', '#121828', '#1e2438', '#161c30', '#202a40'],
    board: { bg: ['#060a18', '#03050c'], ink: '#E8F8FF', dim: 'rgba(200,236,255,.5)', line: '#6FE3FF' }, trimInk: '#9FE8FF', plate: ['#0e1428', '#e8f8ff', '#6fe3ff'],
    preload: ['blackStone', 'lacquer', 'leather', 'velvet', 'chrome'],
    kit: {
      k_stage: () => MAT.blackStone({ polish: 0.9, color: '#121826', repeat: 0.6 }), k_riser: () => MAT.lacquer({ color: '#0c1222' }), k_trim: () => MAT.chrome(),
      k_wood: () => MAT.lacquer({ color: '#141e38' }), k_desktop: () => MAT.blackStone({ polish: 0.95, color: '#1a2030' }), k_aff: () => glowMat('#5f8fd0', 0.45), k_neg: () => glowMat('#c070a0', 0.45),
      k_seat: () => MAT.leather({ color: '#10141e' }), k_aseat: () => MAT.velvet({ color: '#16244e' }), k_frame: () => glowMat('#6fe3ff', 1.2),
    },
    hall: {
      h_floor: () => MAT.blackStone({ polish: 0.94, color: '#0c101c', repeat: 0.5 }), h_wall: () => MAT.lacquer({ color: '#0a1020' }), h_metal: () => MAT.chrome({ color: '#8a96aa' }),
      h_emit: () => MAT.emissive({ color: '#6fe3ff', intensity: 3.2 }), h_emit2: () => MAT.emissive({ color: '#d9f6ff', intensity: 3.2 }), h_ceil: () => std({ color: '#05070e', roughness: 0.8 }),
      h_fin: () => MAT.opticalGlass({ variant: 'dispersive', cheap: true, tint: '#bfe8ff', sparkle: 0.6 }),
    },
    halo: { color: '#6fe3ff', size: 0.4, ring: true },
    cast: [],
  },
  marble: {
    bg: '#1a1712', exposure: 1.0, fog: null,
    env: (h) => { h.dome('#fff4e0', '#c8b89a', '#6a5a46', 1.1); h.disc('#fff8e8', 10, [0, 9, 0], 1.6); h.panel('#ffe8c8', 3, [-8, 3, 0], [2, 4]); h.panel('#ffe8c8', 3, [8, 3, 0], [2, 4]); h.panel('#5a4a3a', 1, [0, -6, 0], [30, 30]); },
    fill: ['#fff0dc', '#6a5a48', 0.75], key: ['#ffe8c4', 2.3, [3, 14, 2]], spot: ['#fff8ec', 48],
    lamps: [],
    crowd: ['#5a4a3e', '#6a5646', '#4a3e36', '#5e5048', '#706050', '#3e3630'],
    board: { bg: ['#1e1a14', '#141210'], ink: '#FBF4E6', dim: 'rgba(251,244,230,.5)', line: '#D4B270' }, trimInk: '#F0D9A0', plate: ['#fbf7ee', '#2a2218', '#a88a54'],
    preload: ['marble', 'lacquer', 'leather', 'velvet', 'brass', 'plaster', () => MAT.marble({ tone: 'cream' }), () => MAT.marble({ tone: 'black' })],
    kit: {
      k_stage: () => MAT.marble({ tone: 'cream', polish: 0.82, repeat: 0.5 }), k_riser: () => MAT.marble({ tone: 'white', polish: 0.6, repeat: 0.5 }), k_trim: () => MAT.brass({ polish: 0.9, color: '#d6b46a' }),
      k_wood: () => MAT.lacquer({ color: '#efe7d8' }), k_desktop: () => MAT.leather({ color: '#9a7650' }), k_aff: () => MAT.lacquer({ color: '#3e5a7c' }), k_neg: () => MAT.lacquer({ color: '#6e4256' }),
      k_seat: () => MAT.leather({ color: '#d6c6aa' }), k_aseat: () => MAT.velvet({ color: '#8a6a4a' }), k_frame: () => MAT.brass({ polish: 0.9, color: '#d6b46a' }),
    },
    hall: {
      h_floor: () => MAT.marble({ tone: 'cream', polish: 0.85, repeat: 0.35 }), h_inlay: () => MAT.marble({ tone: 'black', polish: 0.9 }), h_wall: () => MAT.marble({ tone: 'white', polish: 0.5, repeat: 0.3 }),
      h_wall2: () => MAT.plaster({ color: '#dccfb8' }), h_stone: () => MAT.marble({ tone: 'white', polish: 0.55, repeat: 0.6 }), h_trim: () => MAT.brass({ polish: 0.9, color: '#d6b46a' }),
    },
    halo: null,
    cast: ['ma_column'],
  },
  glass: {
    bg: '#c4d8c8', exposure: 0.95, fog: ['#cfe0d2', 0.008],
    env: (h) => { h.dome('#e8f4f8', '#cfe0cc', '#6a7a56', 1.2); h.panel('#fffaf0', 8, [0, 9, 0], [8, 8]); h.panel('#bfe0b0', 2, [-9, 3, 0], [4, 6]); h.panel('#bfe0b0', 2, [9, 3, 0], [4, 6]); h.panel('#5a5a40', 1, [0, -6, 0], [30, 30]); },
    fill: ['#f2fbf2', '#7a6a4a', 0.95], key: ['#fff4dc', 2.1, [-5, 14, 3]], spot: ['#fffaf0', 40],
    lamps: [],
    crowd: ['#5a4a3e', '#3e4a5a', '#6a5a4a', '#4a5a48', '#7a6a58', '#3a3a40'],
    board: { bg: ['#15201a', '#0c140f'], ink: '#F2F8EE', dim: 'rgba(242,248,238,.5)', line: '#A8C49A' }, trimInk: '#E6E0C8', plate: ['#f4f0e2', '#26301f', '#6a7a54'],
    preload: ['oak', 'brass', 'felt', 'velvet', 'concrete', 'darkWood', 'ceramic', 'lacquer'],
    kit: {
      k_stage: () => MAT.oak({ color: '#e2c49e', repeat: 0.8 }), k_riser: () => MAT.concrete({ color: '#b8aa92' }), k_trim: () => MAT.brass({ polish: 0.6, color: '#c9a86a' }),
      k_wood: () => MAT.oak({ color: '#d0a676', repeat: 1.3 }), k_desktop: () => MAT.felt({ color: '#5a7a56' }), k_aff: () => MAT.lacquer({ color: '#3e5a7c' }), k_neg: () => MAT.lacquer({ color: '#6e4256' }),
      k_seat: () => MAT.velvet({ color: '#4a6a46' }), k_aseat: () => MAT.velvet({ color: '#3a5a38' }), k_frame: () => MAT.lacquer({ color: '#ece7da' }),
    },
    hall: {
      h_stone: () => MAT.concrete({ color: '#d0c4ae', repeat: 0.6 }), h_metal: () => MAT.lacquer({ color: '#eeeae0' }), h_glass: () => std({ color: '#dff0e6', transparent: true, opacity: 0.12, roughness: 0.05, metalness: 0.2, depthWrite: false, side: T.DoubleSide, envMapIntensity: 1.6 }),
      h_leaf: () => std({ color: '#4a7a42', roughness: 0.62, side: T.DoubleSide }), h_wood: () => MAT.darkWood({ color: '#8a7058' }), h_pot: () => MAT.ceramic({ color: '#b0643e', cheap: true }),
    },
    halo: null,
    cast: ['gl_rib', 'gl_palm'],
  },
};
// 需要畫布貼圖的建築材質（不分畫質）
function hallCanvas(venue, name, own) {
  if (venue === 'crimson' && name === 'h_books') { const t = own(booksTexture()); return std({ map: t, roughness: 0.85, alphaTest: 0.5, side: T.FrontSide }); }
  if (venue === 'moon' && name === 'h_glass') return basic({ map: own(windowTexture(false)), color: new T.Color(1.1, 1.1, 1.15) });
  if (venue === 'moon' && name === 'h_moonwin') return basic({ map: own(windowTexture(true)), color: new T.Color(1.15, 1.15, 1.2) });
  if (venue === 'neon' && name === 'h_glow') return basic({ map: own(glowTexture()) });
  if (venue === 'marble' && name === 'h_dome') { const t = own(cofferTexture()); return std({ map: t, color: '#f4ead8', roughness: 0.85 }); }
  if (venue === 'marble' && name === 'h_sky') return basic({ color: new T.Color(2.2, 2.0, 1.7) });
  if (venue === 'glass' && name === 'h_sky') return basic({ map: own(gardenTexture()), color: new T.Color(1.05, 1.05, 1.02) });
  if (venue === 'glass' && name === 'h_floor') { const t = own(tileTexture()); t.repeat.set(1, 1); return std({ map: t, roughness: 0.8 }); }
  return null;
}

/* ───────────────────────── 玻璃頭像（共用幾何，畫在 InstancedMesh 上） ───────────────────────── */
const LENS_R = 0.24;
function presenceParts() {
  const G = W3D.geo, R = LENS_R, TH = 0.032;
  const prof = [[0, -TH * 0.62], [R * 0.55, -TH * 0.58], [R * 0.88, -TH * 0.5], [R - 0.006, -TH * 0.44], [R, -TH * 0.26], [R, TH * 0.26], [R - 0.006, TH * 0.44], [R * 0.88, TH * 0.5], [R * 0.55, TH * 0.58], [0, TH * 0.62]];
  const lens = G.lathe(prof, 36); lens.rotateX(Math.PI / 2);
  const rim = new T.TorusGeometry(R + 0.004, 0.0085, 8, 48);
  const glow = new T.TorusGeometry(R + 0.004, 0.016, 6, 40);
  const fr = R * 0.905, fz = TH * 0.665, face = new T.CircleGeometry(fr, 36), back = face.clone().rotateY(Math.PI);
  face.translate(0, 0, fz); back.translate(0, 0, -fz);
  const faces = T.mergeGeometries([face, back]); face.dispose(); back.dispose();
  // 肩線：一條細帶沿著超橢圓彎下去，中間一小段頸子接到鏡片下緣；圍起來的那片是很淡的玻璃（身體）
  const N = 26, W = R * 1.05, H = 0.3, DZ = 0.016, P = 2.5, pos = [], idx = [], uv = [];
  const arc = (t) => H * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), P)), 1 / P);
  for (let i = 0; i <= N; i++) { const t = -1 + 2 * i / N, xx = W * t, yy = arc(t); pos.push(xx, yy, -DZ, xx, yy, DZ); uv.push(i / N, 0, i / N, 1); if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); } }
  const band = new T.BufferGeometry(); band.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); band.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); band.setIndex(idx); band.computeVertexNormals();
  const neckLen = 0.1, neck = new T.CylinderGeometry(0.0065, 0.0085, neckLen, 8, 1, true); neck.translate(0, H - 0.002 + neckLen / 2, 0);
  const wire = T.mergeGeometries([band, neck]); band.dispose(); neck.dispose();
  const sh = new T.Shape(); sh.moveTo(-W, 0); for (let i = 1; i <= N; i++) sh.lineTo(W * (-1 + 2 * i / N), arc(-1 + 2 * i / N)); sh.closePath();
  const pane = new T.ShapeGeometry(sh, 1);
  const ripple = new T.RingGeometry(R + 0.02, R + 0.032, 48);
  return { lens, rim, glow, faces, wire, pane, ripple, bodyH: H + neckLen + R, dispose() { [lens, rim, glow, faces, wire, pane, ripple].forEach((g) => g.dispose()); } };
}
/** 頭像圖集的 UV：每個 instance 自己一格（aCell），共用一張貼圖、一次繪製 */
function atlasBasic(tex) {
  const m = new T.MeshBasicMaterial({ map: tex, toneMapped: false, fog: false });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCell;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = vMapUv * 0.25 + aCell;\n#endif');
  };
  m.customProgramCacheKey = () => 'db3d-atlas';
  return keep(m);
}

/* ───────────────────────── 掛載 ───────────────────────── */
function mount(host, opts) {
  opts = opts || {};
  const venue = VS[opts.venue] ? opts.venue : 'oak', vs = VS[venue];
  if (!W3D.supported) { const e = new Error('這個裝置無法顯示立體議事廳'); e.code = 'W3D_NO_WEBGL'; return { ready: Promise.reject(e), dispose() {}, state() {}, view() {}, cam() { return 'auto'; }, react() {}, calm() {}, layout() { return { people: [] }; }, resize() {}, stats() { return {}; } }; }
  let dead = false, viewName = 'stage', camMode = opts.cam === 'free' ? 'free' : 'auto', calm = !!opts.calm, cast = opts.cast || { format: '3v3', seats: {}, judges: [] };
  const progress = (p, label) => { if (!dead && opts.onProgress) try { opts.onProgress(clamp(p, 0, 1), label); } catch (e) { /* 略過 */ } };
  if (calm) W3D.reduced = true;
  const stage = W3D.stage(host, { fov: 42, near: 0.2, far: 80, bg: vs.bg, shadows: true, exposure: vs.exposure, controls: { rotate: true, zoom: true, pan: false, rotateSpeed: 0.45, zoomSpeed: 0.6 }, autoStart: false });
  const scene = stage.scene, rig = stage.rig, canvasEl = stage.canvas;
  canvasEl.style.opacity = '0'; canvasEl.style.transition = 'opacity .7s cubic-bezier(.22,1,.36,1)';
  const own = [];                                                       // 自己做的貼圖（dispose 時釋放）
  const ownTex = (t) => { own.push(t); return t; };
  const world = new T.Group(); world.name = 'db3d:world'; scene.add(world);
  if (vs.fog) stage.fog(vs.fog[0], vs.fog[1]);

  // ── 解析度：舞台區塊很小，像素預算比全螢幕小很多；在 iPad 上 bridge.js 會把整個 App 放大，畫布照實際顯示的大小算圖才清楚 ──
  let resK = 1;
  const BUDGET = { high: 1.15e6, mid: 0.8e6, low: 0.34e6 }, PRMAX = { high: 3, mid: 2.6, low: 1.6 };
  function applyPR() {
    if (dead) return;
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight), want = (window.devicePixelRatio || 1) * (stage.scale || 1);
    const cap = Math.sqrt((BUDGET[W3D.Q.tier] || 0.8e6) / (w * h));
    const pr = clamp(Math.min(want, cap, PRMAX[W3D.Q.tier] || 2) * resK, 0.75, 3);
    if (Math.abs(stage.renderer.getPixelRatio() - pr) > 0.01) { stage.renderer.setPixelRatio(pr); stage.renderer.setSize(w, h, false); }
  }
  let shown = false;                                                    // 第一幀畫完之前不在別的時機算圖（著色器還沒編好，會卡）
  // 容器搬家（舞台 ↔ 評審席）時尺寸會變：同一個工作裡立刻重畫一幀，不會閃一下空白
  stage.on('resize', () => { applyPR(); if (shown && !dead) { try { stage.render(); } catch (e) { /* 略過 */ } } });

  // ── 燈 ──
  const fill = W3D.light.fill({ sky: vs.fill[0], ground: vs.fill[1], intensity: vs.fill[2] });
  const keyL = W3D.light.key({ pos: vs.key[2], target: [0, 0.6, -1.2], color: vs.key[0], intensity: vs.key[1], area: 9.5, far: 40, shadowSize: 2048, soft: 3, bias: -0.0004, normalBias: 0.03 });
  scene.add(fill, keyL, keyL.target);
  const spot = W3D.light.spot({ pos: [0, 6, 0], target: [0, 1.3, -3], color: vs.spot[0], intensity: 0, angle: 0.34, penumbra: 0.75, distance: 16, decay: 1.6, shadow: false });
  scene.add(spot, spot.target);
  const lamps = [];
  const lampBudget = Math.max(0, (W3D.Q.lights || 3) - 3);
  vs.lamps.slice(0, lampBudget).forEach((l) => { const p = W3D.light.point({ pos: l[0], color: l[1], intensity: l[2], distance: l[3], decay: 1.5 }); lamps.push(p); scene.add(p); });
  const fill0 = vs.fill[2];
  W3D.env.define('db3d-' + venue, vs.env);
  stage.setEnv('db3d-' + venue, { intensity: venue === 'glass' || venue === 'marble' ? 0.9 : 0.75 });

  // ── 材質 ──
  const mats = new Map();
  let boardP = null, banner = null;
  function matFor(name) {
    if (mats.has(name)) return mats.get(name);
    let m = null;
    if (name === 'canvas_board') m = basic({ map: boardP.tex });
    else if (name === 'canvas_banner') m = std({ map: banner, roughness: 0.82, side: T.DoubleSide });
    else m = hallCanvas(venue, name, ownTex);
    if (!m && vs.kit[name]) m = vs.kit[name]();
    if (!m && vs.hall[name]) m = vs.hall[name]();
    if (!m && KIT_BASE[name]) m = KIT_BASE[name]();
    if (!m) m = std({ color: '#6a6058', roughness: 0.7 });
    mats.set(name, m);
    return m;
  }
  const CAST_MATS = new Set(['k_wood', 'k_seat', 'k_frame', 'h_wood']);
  const RECV_ONLY = new Set(['k_stage', 'k_riser', 'k_desktop', 'h_floor', 'h_rug', 'h_inlay', 'h_stone', 'h_wall', 'h_wall2', 'h_dome', 'k_aseat', 'k_crowd']);
  function dress(root, castUnits) {
    root.traverse((o) => {
      if (!o.isMesh) return;
      const n = matName(o); o.material = matFor(n);
      o.castShadow = CAST_MATS.has(n) || !!castUnits; o.receiveShadow = RECV_ONLY.has(n) || CAST_MATS.has(n) || /^k_/.test(n);
      o.userData.mn = n;
    });
  }

  // ── 場景內容 ──
  let kit = null, hall = null, layoutK = null, boardMesh = null;
  const units = {};                                                     // 名稱 → { parts:[{ geometry, name }] }
  const inst = [];                                                      // 所有 InstancedMesh（dispose 用）
  const glow = { aff: null, neg: null, k: { aff: 0.7, neg: 0.7 }, t: { aff: 0.7, neg: 0.7 } };
  let people = [], crowd = null, audience = null, plates = null, mics = null, faces = null, parts = null;
  const halos = [];
  let shaft = null, shaftK = 0, fxUpd = [];

  function unitOf(root, name) {
    const node = byName(root, name); if (!node) return null;
    const u = { node, extras: (node.userData && node.userData.extras) || {}, parts: partsOf(node).map((m) => ({ geometry: m.geometry, name: matName(m) })) };
    node.parent && node.parent.remove(node);
    return u;
  }
  function instanced(u, matrices, o) {
    o = o || {};
    const out = [];
    u.parts.forEach((p) => {
      const m = new T.InstancedMesh(p.geometry, o.material || matFor(p.name), Math.max(1, matrices.length));
      matrices.forEach((mx, i) => m.setMatrixAt(i, mx));
      m.count = matrices.length; m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere();
      m.castShadow = !!o.cast && !/glass|water|Glow|micRing|emit|h_glass|h_fin/.test(p.name); m.receiveShadow = o.receive !== false;
      m.userData.mn = p.name; m.name = 'db3d:' + (o.tag || p.name);
      world.add(m); inst.push(m); out.push(m);
    });
    return out;
  }

  // ── 座位 ──
  const SEAT_KEYS = ['aff1', 'aff2', 'aff3', 'neg1', 'neg2', 'neg3'];
  const keysOf = (fmt) => (fmt === '1v1' ? ['aff1', 'neg1'] : fmt === '2v2' ? ['aff1', 'aff2', 'neg1', 'neg2'] : SEAT_KEYS.slice());
  function seatGeo(key) {
    const L = layoutK, side = key.slice(0, 3), per = keysOf(cast.format).length / 2, n = +key.slice(3);
    const angs = L.seatA[String(per)] || L.seatA['3'], a0 = angs[Math.min(angs.length, n) - 1], a = side === 'aff' ? a0 : 180 - a0;
    const C = L.deskC, Z = L.stageZ, r = L.chairR - 0.05;
    const bx = C[0] + r * Math.cos(a * D2R), by = C[1] + r * Math.sin(a * D2R);
    const yaw = Math.atan2(C[0] - bx, -(C[1] - by));
    return { a, yaw, pos: bv(bx, by, Z), chair: bv(C[0] + L.chairR * Math.cos(a * D2R), C[1] + L.chairR * Math.sin(a * D2R), Z), side };
  }
  const deskPt = (a, r, z) => bv(layoutK.deskC[0] + r * Math.cos(a * D2R), layoutK.deskC[1] + r * Math.sin(a * D2R), z);

  function buildPeople() {
    const L = layoutK, Z = L.stageZ, H = L.deskH;
    const list = [];
    const keys = keysOf(cast.format);
    const S = cast.seats || {};
    list.push({ key: 'host', side: 'host', name: (S.host || {}).name || '書記官', role: '主持人', avatar: (S.host || {}).avatar, base: bv(L.host[0], L.host[1], Z), yaw: 0, stand: 1, seatH: 0, headS: 1.6, headU: 1.6 });
    keys.forEach((k) => { const g = seatGeo(k), p = S[k] || {}; list.push({ key: k, side: g.side, name: p.name || '—', role: p.role || '', avatar: p.avatar, you: !!p.you, base: g.pos, yaw: g.yaw, a: g.a, stand: 0, headS: 1.21, headU: 1.6 }); });
    const js = (cast.judges && cast.judges.length ? cast.judges : [{ mono: 'I', name: '首席評審' }, { mono: 'II', name: '專業評審' }, { mono: 'III', name: '表達評審' }]).slice(0, 3);
    const jx = js.length === 1 ? [0] : js.length === 2 ? [0.75, -0.75] : L.judgeX.slice().reverse();   // 從舞台看過去 I、II、III 由左到右
    js.forEach((j, i) => list.push({ key: 'j' + i, side: 'judge', name: j.name || '評審', role: j.role || '評審', mono: j.mono || ['I', 'II', 'III'][i], base: bv(jx[i], L.judgeY, L.bench[2]), yaw: Math.PI, stand: 0, headS: 1.21, headU: 1.21 }));
    list.forEach((p, i) => {
      p.i = i; p.ph = (U.hashStr(p.key + (p.name || '')) % 1000) / 1000 * TAU;
      p.st = { stand: p.stand, glow: 0, dim: 0, yaw: 0, nod: 0, think: 0, appear: 1 }; p.tg = Object.assign({}, p.st); p.mode = 'idle';
      p.head = new T.Vector3(); p.f = new T.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
    });
    people = list;
    // 頭像圖集與共用的 InstancedMesh
    faces = faceAtlas(list.map((p) => ({ name: p.name, avatar: p.avatar, side: p.side, mono: p.mono })));
    ownTex(faces.tex);
    if (!parts) parts = presenceParts();
    const n = list.length;
    const mk = (geo, mat, tag) => { const m = new T.InstancedMesh(geo, mat, n); m.count = n; m.frustumCulled = false; m.name = 'db3d:' + tag; world.add(m); inst.push(m); return m; };
    const lensMat = MAT.opticalGlass({ variant: 'coated', cheap: true, thickness: 0.05, tint: '#e9f1ff', coating: 0.7, sparkle: 0.2 });
    const faceMat = atlasBasic(faces.tex);
    const cellAttr = new T.InstancedBufferAttribute(new Float32Array(n * 2), 2);
    list.forEach((p, i) => { const c = faces.cell(i); cellAttr.setXY(i, c[0], c[1]); });
    const fg = parts.faces.clone(); fg.setAttribute('aCell', cellAttr);
    crowd = {
      faces: mk(fg, faceMat, 'faces'),
      lens: mk(parts.lens, lensMat, 'lens'),
      rim: mk(parts.rim, keep(std({ color: '#c9ccd2', metalness: 1, roughness: 0.25 })), 'rim'),
      glow: mk(parts.glow, keep(basic({ color: 0xffffff, transparent: true, blending: T.AdditiveBlending, depthWrite: false })), 'glow'),
      wire: mk(parts.wire, keep(std({ color: '#d6d9de', metalness: 1, roughness: 0.25, side: T.DoubleSide })), 'wire'),
      pane: mk(parts.pane, keep(std({ color: '#cfdcef', transparent: true, opacity: 0.16, roughness: 0.15, metalness: 0, side: T.DoubleSide, depthWrite: false, envMapIntensity: 1.3 })), 'pane'),
    };
    crowd.faceGeo = fg;
    crowd.wire.castShadow = true;
    const c0 = new T.Color();
    list.forEach((p, i) => { crowd.faces.setColorAt(i, c0.setScalar(1)); crowd.glow.setColorAt(i, c0.setScalar(0)); crowd.rim.setColorAt(i, c0.set(p.side === 'aff' ? '#b9c8dc' : p.side === 'neg' ? '#dcc0c8' : '#e2d2b0')); });
    crowd.faces.instanceColor.needsUpdate = crowd.glow.instanceColor.needsUpdate = crowd.rim.instanceColor.needsUpdate = true;
    // 發言時的聲紋（兩圈往外擴的細環）
    crowd.ripples = [0, 1].map(() => { const r = new T.Mesh(parts.ripple, basic({ color: '#ffffff', transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })); r.visible = false; world.add(r); return r; });
  }

  function buildDeskProps() {
    const L = layoutK, Z = L.stageZ, top = Z + L.deskH + 0.003, keys = keysOf(cast.format), d = new T.Object3D();
    const M4 = (pos, yaw, s) => { d.position.copy(pos); d.rotation.set(0, yaw, 0); d.scale.setScalar(s || 1); d.updateMatrix(); return d.matrix.clone(); };
    // 椅子
    const chairs = keys.map((k) => { const g = seatGeo(k); return M4(g.chair, g.yaw); });
    if (units.u_chair) instanced(units.u_chair, chairs, { cast: true, tag: 'chairs' });
    const judges = people.filter((p) => p.side === 'judge');
    if (units.u_jchair) instanced(units.u_jchair, judges.map((p) => M4(bv(p.base.x, -p.base.z - 0.06, L.bench[2]), p.yaw)), { cast: true, tag: 'jchairs' });
    // 麥克風（環的顏色＝收音中）、水杯、桌牌
    const micM = [], cupM = [], plateList = [];
    keys.forEach((k) => {
      const g = seatGeo(k), s = g.side === 'aff' ? 1 : -1;
      micM.push(M4(deskPt(g.a + 4.6 * s, 2.8, top - 0.003), g.yaw));
      cupM.push(M4(deskPt(g.a - 5.5 * s, 2.86, top), g.yaw));
      plateList.push({ pos: deskPt(g.a, 2.66, top), yaw: g.yaw, name: (people.find((p) => p.key === k) || {}).name, role: ((g.side === 'aff' ? '正方' : '反方') + ' ' + ((cast.seats[k] || {}).role || '')).trim(), side: g.side });
    });
    micM.push(M4(bv(L.lectern[0] + 0.24, L.lectern[1] - 0.08, Z + 1.1), 0));
    judges.forEach((p) => { const x = p.base.x, z = p.base.z; micM.push(M4(new T.Vector3(x + 0.34, L.bench[2] + L.deskH + 0.004, z - 0.66), p.yaw)); cupM.push(M4(new T.Vector3(x - 0.38, L.bench[2] + L.deskH + 0.004, z - 0.7), 0)); plateList.push({ pos: new T.Vector3(x, L.bench[2] + L.deskH + 0.004, z - 1.0), yaw: p.yaw, name: p.name, role: '評審 ' + (p.mono || ''), side: 'judge' }); });
    mics = units.u_mic ? instanced(units.u_mic, micM, { tag: 'mics' }) : [];
    mics.keys = keys.concat(['host'], judges.map((p) => p.key));
    const ring = mics.find((m) => m.userData.mn === 'k_micRing');
    if (ring) { const c = new T.Color('#3a3a3c'); for (let i = 0; i < micM.length; i++) ring.setColorAt(i, c); ring.instanceColor.needsUpdate = true; mics.ring = ring; }
    if (units.u_cup) instanced(units.u_cup, cupM, { tag: 'cups', receive: false });
    // 桌牌：幾何複製後各自換 UV 到圖集的一格，合成一個 mesh
    if (units.u_plate) {
      const atlas = plateAtlas(plateList, vs); ownTex(atlas.tex);
      const src = units.u_plate.parts[0].geometry, geos = [];
      plateList.forEach((pl, i) => {
        const g = src.clone(), uv = g.attributes.uv, a = atlas.uv(i);
        if (uv) for (let j = 0; j < uv.count; j++) uv.setXY(j, a[0] + uv.getX(j) * a[2], a[1] + uv.getY(j) * a[3]);
        g.applyMatrix4(M4(pl.pos, pl.yaw)); geos.push(g);
      });
      const merged = T.mergeGeometries(geos); geos.forEach((g) => g.dispose());
      plates = new T.Mesh(merged, std({ map: atlas.tex, roughness: 0.6 })); plates.castShadow = false; plates.receiveShadow = true; plates.name = 'db3d:plates';
      world.add(plates);
    }
  }

  function buildAudience() {
    const seats = (layoutK.aud || []).map((s) => ({ pos: bv(s[0], s[1], s[2]), yaw: s[3] * D2R }));
    const d = new T.Object3D(), mats4 = seats.map((s) => { d.position.copy(s.pos); d.rotation.set(0, s.yaw, 0); d.scale.setScalar(1); d.updateMatrix(); return d.matrix.clone(); });
    if (units.u_aseat) instanced(units.u_aseat, mats4, { tag: 'aseats' });
    const dens = { high: 0.8, mid: 0.68, low: 0.5 }[W3D.Q.tier] || 0.68, r = U.rng(41), who = [];
    seats.forEach((s, i) => { if (r() < dens) who.push({ i, pos: s.pos, yaw: s.yaw, ph: r() * TAU, sc: 0.94 + r() * 0.12, col: vs.crowd[(r() * vs.crowd.length) | 0], nod: 0, nodT: 0 }); });
    if (!units.u_person || !who.length) return;
    const pm = std({ color: '#ffffff', roughness: 0.72, metalness: 0, envMapIntensity: 0.6 });
    const im = new T.InstancedMesh(units.u_person.parts[0].geometry, pm, who.length);
    const c = new T.Color();
    who.forEach((w, i) => { d.position.copy(w.pos); d.rotation.set(0, w.yaw, 0); d.scale.setScalar(w.sc); d.updateMatrix(); im.setMatrixAt(i, d.matrix); im.setColorAt(i, c.set(w.col)); });
    im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; im.computeBoundingSphere(); im.receiveShadow = true; im.castShadow = false; im.name = 'db3d:audience';
    world.add(im); inst.push(im);
    audience = { im, who, react: 0, reactK: 0 };
  }

  function buildFx() {
    const H = vs.halo;
    const dot = ownTex(softDot());
    // 光暈：所有燈泡共用一個 Points（一次繪製）
    if (H && hall) {
      const P = [];
      Object.keys(H.units || {}).forEach((name) => {
        const u = hall.__units[name]; if (!u) return;
        const [lz, rr, n, k] = H.units[name];
        u.mats.forEach((mx) => {
          const base = new T.Vector3().setFromMatrixPosition(mx), q = new T.Quaternion().setFromRotationMatrix(mx);
          if (n > 1) for (let i = 0; i < n; i++) { const a = TAU * (name === 'cr_chandelier' ? (i + 0.5) : i) / n; P.push(new T.Vector3(rr * Math.cos(a), lz, -rr * Math.sin(a)).applyQuaternion(q).add(base)); }
          else if (H.flames) H.flames.forEach((fx) => P.push(new T.Vector3(fx, lz, 0).applyQuaternion(q).add(base)));
          else P.push(new T.Vector3(0, lz, 0.2).applyQuaternion(q).add(base));
        });
      });
      if (P.length) {
        const g = new T.BufferGeometry().setFromPoints(P);
        const pts = new T.Points(g, new T.PointsMaterial({ map: dot, color: H.color, size: H.size, sizeAttenuation: true, transparent: true, opacity: 0.85, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false, fog: false }));
        pts.frustumCulled = false; pts.userData.noPick = true; pts.name = 'db3d:halos'; world.add(pts); halos.push(pts);
      }
    }
    if (venue === 'neon') {
      // 光環外圍的柔光（沒有後製泛光，用一圈加法混合的平面代替）
      const g = new T.RingGeometry(2.35, 3.15, 96, 1); g.rotateX(-Math.PI / 2);
      const c = canvas(256, 8), x = c.getContext('2d'), gr = x.createLinearGradient(0, 0, 256, 0);
      gr.addColorStop(0, 'rgba(111,227,255,0)'); gr.addColorStop(0.45, 'rgba(160,236,255,.9)'); gr.addColorStop(0.55, 'rgba(160,236,255,.9)'); gr.addColorStop(1, 'rgba(111,227,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 256, 8);
      const t = ownTex(texOf(c));
      const uv = g.attributes.uv, P = g.attributes.position; for (let i = 0; i < uv.count; i++) { const r = Math.hypot(P.getX(i), P.getZ(i)); uv.setXY(i, (r - 2.35) / 0.8, 0.5); }
      const m = new T.Mesh(g, basic({ map: t, color: new T.Color(0.9, 1.1, 1.2), transparent: true, opacity: 0.55, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
      m.position.copy(bv(0, 2.4, 5.1)); m.userData.noPick = true; world.add(m);
      const dust = W3D.fx.dust(160, [12, 4, 12], { color: '#9fe8ff', size: 0.02, opacity: 0.35, speed: 0.5, seed: 4 }); dust.position.copy(bv(0, 1.5, 2.6)); world.add(dust);
    }
    if (venue === 'moon') {
      // 月光從左側的高窗斜斜地照進來
      [-2.3, 1.0, 4.3].forEach((y, i) => {
        const s = W3D.fx.lightShaft({ length: 9, radius: 1.5, top: 0.75, color: '#b8ccff', intensity: 0.16, speed: 0.4, edge: 2.4 });
        s.position.copy(bv(-7.3, y, 6.0)); s.quaternion.setFromUnitVectors(new T.Vector3(0, -1, 0), bv(-1.2, y - 0.6, 0).sub(s.position).normalize()); world.add(s);
      });
      const dust = W3D.fx.dust(220, [9, 5, 12], { color: '#cfdcff', size: 0.022, opacity: 0.4, speed: 0.4, seed: 9 }); dust.position.copy(bv(-2.5, 1.2, 2.8)); world.add(dust);
    }
    if (venue === 'marble') {
      const s = W3D.fx.lightShaft({ length: 10.5, radius: 2.6, top: 1.25, color: '#fff0d0', intensity: 0.2, speed: 0.3, edge: 2 });
      s.position.copy(bv(0, -0.6, 10.9)); s.rotation.set(0.0, 0, 0.08); world.add(s);
      const dust = W3D.fx.dust(240, [5, 9, 5], { color: '#fff4dc', size: 0.022, opacity: 0.45, speed: 0.35, seed: 3 }); dust.position.copy(bv(0.4, -0.6, 4.5)); world.add(dust);
    }
    if (venue === 'glass') {
      const dust = W3D.fx.dust(160, [12, 5, 12], { color: '#fffbe8', size: 0.024, opacity: 0.4, speed: 0.4, seed: 5 }); dust.position.copy(bv(0, 0, 3)); world.add(dust);
    }
    if (venue === 'oak' || venue === 'crimson') {
      const dust = W3D.fx.dust(140, [10, 4, 10], { color: '#ffe2b8', size: 0.02, opacity: 0.32, speed: 0.35, seed: 6 }); dust.position.copy(bv(0, 1.5, 3.4)); world.add(dust);
    }
    // 發言者頭上的光柱（體積感），跟著聚光燈走
    shaft = W3D.fx.lightShaft({ length: 1, radius: 0.85, top: 0.12, color: vs.spot[0], intensity: 0, speed: 0.6, edge: 2.2 });
    shaft.userData.noPick = true; world.add(shaft);
  }

  async function build() {
    progress(0.04, '載入模型');
    let got = 0;
    const tick = (v) => { got += 1; progress(0.04 + got * 0.17, '載入模型'); return v; };
    const [k, h] = await Promise.all([loadModel('kit').then(tick), loadModel(venue).then(tick)]);
    if (dead) throw new Error('disposed');
    // 先把程序貼圖烘好（一幀一組，不卡主執行緒）
    await W3D.preload(vs.preload, (p) => progress(0.38 + p * 0.32, '準備材質'));
    if (dead) throw new Error('disposed');
    kit = k; hall = h;
    const ks = byName(kit, 'kit_static');
    layoutK = JSON.parse((ks && ks.userData.extras && ks.userData.extras.layout) || '{}');
    ['u_chair', 'u_jchair', 'u_aseat', 'u_person', 'u_mic', 'u_cup', 'u_plate'].forEach((n) => { units[n] = unitOf(kit, n); });
    boardP = boardPainter(vs); ownTex(boardP.tex);
    banner = ownTex(bannerTexture(vs));
    dress(kit);
    kit.traverse((o) => { if (o.isMesh && o.userData.mn === 'canvas_board') { boardMesh = o; o.castShadow = false; } if (o.isMesh && /Glow$/.test(o.userData.mn || '')) glow[o.userData.mn === 'k_affGlow' ? 'aff' : 'neg'] = o.material; });
    world.add(kit);
    // 建築：單元換成 InstancedMesh
    hall.__units = {};
    const us = []; hall.traverse((o) => { const e = o.userData && o.userData.extras; if (e && e.inst) us.push(o); });
    us.forEach((o) => {
      const e = o.userData.extras, mx = parseInst(e.inst), castIt = (vs.cast || []).indexOf(o.name) >= 0 && e.cast !== 0;
      const u = { parts: partsOf(o).map((m) => ({ geometry: m.geometry, name: matName(m) })) };
      o.parent && o.parent.remove(o);
      instanced(u, mx, { cast: castIt, tag: o.name });
      hall.__units[o.name] = { mats: mx, extras: e };
    });
    dress(hall);
    hall.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
    world.add(hall);
    buildPeople(); buildDeskProps(); buildAudience(); buildFx();
    progress(0.78, '準備材質');
    await Promise.race([faces.ready, new Promise((r) => setTimeout(r, 2500))]);
    if (dead) throw new Error('disposed');
    shots(); applyState(true); updatePeople(0, 0, true); director(0, true);
    // 著色器在背景編譯（支援的瀏覽器），之後第一幀才不會卡
    progress(0.86, '編譯著色器');
    const r = stage.renderer;
    try { if (r.compileAsync) await Promise.race([r.compileAsync(scene, stage.camera), new Promise((res) => setTimeout(res, 6000))]); } catch (e) { /* 舊瀏覽器：第一幀再編 */ }
    if (dead) throw new Error('disposed');
    applyPR();
    progress(0.97, '第一幀');
    stage.step(1 / 60);
    await new Promise((res) => requestAnimationFrame(() => res()));
    if (dead) throw new Error('disposed');
    canvasEl.style.opacity = '1'; shown = true;
    progress(1, '完成');
    if (viewName !== 'off') stage.start(); else stage.stop();
    if (opts.onFirstFrame) try { opts.onFirstFrame(); } catch (e) { /* 略過 */ }
    return true;
  }

  // ── 狀態 ──
  let S = { phase: 'idle', states: {}, seg: {}, clock: 0, fclock: { aff: 0, neg: 0 } }, lastSpeaker = null, lowFlash = 0, upFlash = 0, wasUp = false, wasLow = false, verdictT = -1;
  const byKey = (k) => people.find((p) => p.key === k) || null;
  function applyState() {
    if (!people.length) return;
    const st = S.states || {}, ph = S.phase, spk = S.speaker && byKey(S.speaker) ? S.speaker : null, verdict = ph === 'verdict' && S.revealed && S.verdict;
    people.forEach((p) => {
      const s = p.side === 'judge' ? (ph === 'judge' ? (((S.judges || [])[+p.key.slice(1)] || {}).status === 'done' ? 'sealed' : 'thinking') : ph === 'verdict' ? 'verdict' : 'listening') : (st[p.key] || 'idle');
      p.mode = p.key === spk && (ph === 'deliver' || ph === 'user') ? 'speaking' : p.key === spk && ph === 'gen' ? 'thinking' : s;
      const tg = p.tg;
      tg.stand = p.key === 'host' ? 1 : p.side === 'judge' ? 0 : p.mode === 'speaking' || (p.mode === 'thinking' && p.key === spk) || (verdict && verdict.winner === p.side) ? 1 : 0;
      tg.glow = p.mode === 'speaking' ? 1 : verdict && verdict.winner === p.side ? 0.75 : p.mode === 'ready' ? 0.35 : p.mode === 'sealed' ? 0.3 : 0;
      tg.dim = spk && p.key !== spk && p.side !== 'judge' ? 0.32 : verdict && verdict.winner !== 'draw' && p.side !== verdict.winner && (p.side === 'aff' || p.side === 'neg') ? 0.4 : p.mode === 'done' ? 0.3 : 0;
      tg.think = p.mode === 'thinking' || p.mode === 'reviewing' ? 1 : 0;
    });
    // 隊伍的燈條：發言那一方亮起；裁決時贏的一方最亮
    const sideOn = spk && spk !== 'host' ? spk.slice(0, 3) : null;
    ['aff', 'neg'].forEach((sd) => { glow.t[sd] = verdict ? (verdict.winner === sd ? 3.2 : verdict.winner === 'draw' ? 1.4 : 0.25) : sideOn === sd ? 2.2 : sideOn ? 0.35 : 0.8; });
    // 麥克風：收音中的那一支亮紅燈
    if (mics && mics.ring) {
      const c = new T.Color();
      mics.keys.forEach((k, i) => { mics.ring.setColorAt(i, c.set(k === spk && (ph === 'deliver' || ph === 'user') ? '#ff4a3a' : k === spk ? '#a06a3a' : '#3a3a3c').multiplyScalar(k === spk && (ph === 'deliver' || ph === 'user') ? 2.2 : 1)); });
      mics.ring.instanceColor.needsUpdate = true;
    }
    if (spk !== lastSpeaker) { lastSpeaker = spk; hot(1.6); }
    if (ph === 'verdict' && S.revealed && verdictT < 0) { verdictT = stage.time; react('applause', 4.2); }
    if (!(ph === 'verdict' && S.revealed)) verdictT = -1;
    paintBoard();
  }
  function paintBoard() {
    if (!boardP) return;
    const seg = S.seg || {};
    const sp = (S.speaker && byKey(S.speaker)) || (S.phase === 'intro' && S.next && byKey(S.next));
    const prog = seg.kind === 'free' ? null : seg.t ? 1 - clamp(S.clock / seg.t, 0, 1) : 0;
    boardP.paint({ phase: S.phase, seg: Object.assign({ side: seg.side }, seg), clock: S.clock, fclock: S.fclock, freeOn: S.freeOn, speakerName: sp ? sp.name + (sp.key === 'host' ? '・主持' : '') : '', nextLabel: S.nextLabel, judges: S.judges, verdict: S.verdict, revealed: S.revealed, motion: S.motion, prog });
    const seg2 = S.seg || {}, live = S.phase === 'deliver' || S.phase === 'user';
    const low = live && seg2.t >= 90 && S.clock <= 30 && S.clock > 0, up = live && S.clock <= 0 && seg2.kind && seg2.kind !== 'host' && seg2.kind !== 'free';
    if (low && !wasLow) lowFlash = 1.2;
    if (up && !wasUp) upFlash = 2.4;
    wasLow = low; wasUp = up;
  }

  // ── 人物每幀 ──
  const d = new T.Object3D(), qY = new T.Quaternion(), tmpV = new T.Vector3(), tmpV2 = new T.Vector3(), tmpC = new T.Color(), UPV = new T.Vector3(0, 1, 0);
  function headOf(p, out) {
    const h = lerp(p.headS, p.headU, p.st.stand);
    return out.copy(p.base).addScaledVector(p.f, p.side === 'judge' ? 0 : 0.06 + 0.05 * p.st.stand).add(tmpV2.set(0, h, 0));
  }
  function updatePeople(dt, t, force) {
    if (!crowd) return;
    const k = force ? 1 : 1 - Math.exp(-dt * 5), kSlow = force ? 1 : 1 - Math.exp(-dt * 2.6);
    const spk = S.speaker ? byKey(S.speaker) : null;
    const spH = spk ? headOf(spk, new T.Vector3()) : null;
    let moving = false;
    for (let i = 0; i < people.length; i++) {
      const p = people[i], st = p.st, tg = p.tg;
      const before = st.stand;
      st.stand += (tg.stand - st.stand) * (force ? 1 : 1 - Math.exp(-dt * 3.2));
      if (Math.abs(st.stand - before) > 0.0005) moving = true;
      st.glow += (tg.glow - st.glow) * k; st.dim += (tg.dim - st.dim) * kSlow; st.think += (tg.think - st.think) * k;
      // 轉頭看發言的人（有角度上限）
      let yawT = 0;
      if (spH && spk !== p && p.side !== 'judge') {
        const dx = spH.x - p.base.x, dz = spH.z - p.base.z, want = Math.atan2(dx, dz);
        yawT = clamp(((want - p.yaw + Math.PI * 3) % TAU) - Math.PI, -0.6, 0.6);
      }
      st.yaw += (yawT - st.yaw) * kSlow;
      headOf(p, p.head);
      const calmK = calm ? 0 : 1;
      const breath = Math.sin(t * 1.1 + p.ph) * 0.006 * calmK;
      const nod = (p.mode === 'agree' ? Math.max(0, Math.sin(t * 2.4 + p.ph)) * 0.09 : p.mode === 'noting' ? 0.12 : p.mode === 'reviewing' ? 0.08 : 0) * calmK;
      const tilt = (p.mode === 'doubt' ? 0.1 * (p.side === 'neg' ? -1 : 1) : 0) * calmK;
      const lean = st.glow * 0.06;
      // 身體（肩線）：座位上、面向自己的方向
      d.position.copy(p.base).addScaledVector(p.f, p.side === 'judge' ? 0 : 0.06 + 0.05 * st.stand); d.position.y += (p.side === 'host' ? 1.6 : lerp(p.headS, p.headU, st.stand)) - parts.bodyH + 0.02 + breath;
      d.rotation.set(0, p.yaw + st.yaw * 0.35, 0); d.scale.setScalar(st.appear); d.updateMatrix();
      crowd.wire.setMatrixAt(i, d.matrix); crowd.pane.setMatrixAt(i, d.matrix);
      // 頭（鏡片）
      d.position.copy(p.head); d.position.y += breath * 1.4;
      d.rotation.set(-nod + lean * 0.4, p.yaw + st.yaw, tilt, 'YXZ'); d.updateMatrix();
      crowd.faces.setMatrixAt(i, d.matrix); crowd.lens.setMatrixAt(i, d.matrix); crowd.rim.setMatrixAt(i, d.matrix); crowd.glow.setMatrixAt(i, d.matrix);
      const pulse = st.think * (0.5 + 0.5 * Math.sin(t * 3.2 + p.ph)) * 0.5;
      const gl = st.glow * (0.85 + 0.15 * Math.sin(t * 2.2 + p.ph) * calmK) + pulse;
      const sc = SOFT[p.side] || SOFT.host;
      crowd.glow.setColorAt(i, tmpC.set(sc).multiplyScalar(gl * 1.6));
      crowd.faces.setColorAt(i, tmpC.setScalar((1 - st.dim * 0.5) * (1 + st.glow * 0.12)));
    }
    crowd.wire.instanceMatrix.needsUpdate = crowd.pane.instanceMatrix.needsUpdate = crowd.faces.instanceMatrix.needsUpdate = crowd.lens.instanceMatrix.needsUpdate = crowd.rim.instanceMatrix.needsUpdate = crowd.glow.instanceMatrix.needsUpdate = true;
    crowd.glow.instanceColor.needsUpdate = crowd.faces.instanceColor.needsUpdate = true;
    if (moving) hot(0.3);
    // 聲紋
    const live = spk && (S.phase === 'deliver' || S.phase === 'user') && !S.paused && !calm;
    crowd.ripples.forEach((rp, i) => {
      if (!live || spk.st.glow < 0.05) { rp.visible = false; return; }
      const ph = (t * 0.55 + i * 0.5) % 1;
      rp.visible = true; rp.position.copy(spk.head); rp.rotation.set(0, spk.yaw + spk.st.yaw, 0); rp.scale.setScalar(1 + ph * 0.55);
      rp.material.opacity = 0.42 * Math.pow(1 - ph, 1.6) * spk.st.glow; rp.material.color.set(SOFT[spk.side] || SOFT.host);
    });
    // 聚光燈：跟著發言的人（沒有人發言時慢慢熄掉）；光柱從上方斜照到頭上
    const want = spk && S.phase !== 'between' && S.phase !== 'wait' && S.phase !== 'intro' ? 1 : 0;
    shaftK += (want - shaftK) * (force ? 1 : 1 - Math.exp(-dt * 2.4));
    if (spk) {
      tmpV.copy(spk.head).addScaledVector(spk.f, 1.7); tmpV.y += 3.6;
      spot.position.lerp(tmpV, force ? 1 : 1 - Math.exp(-dt * 3));
      spot.target.position.lerp(tmpV2.copy(spk.head).add(new T.Vector3(0, -0.5, 0)), force ? 1 : 1 - Math.exp(-dt * 3)); spot.target.updateMatrixWorld();
    }
    const verdictSpot = S.phase === 'verdict' && S.revealed && S.verdict && S.verdict.winner !== 'draw';
    if (verdictSpot) {
      const sd = S.verdict.winner, a = sd === 'aff' ? 142 : 38, c = deskPt(a, 2.9, layoutK.stageZ + 0.9);
      tmpV.copy(c).add(new T.Vector3(sd === 'aff' ? 1.4 : -1.4, 4.4, 2.6)); spot.position.lerp(tmpV, force ? 1 : 1 - Math.exp(-dt * 2));
      spot.target.position.lerp(c, force ? 1 : 1 - Math.exp(-dt * 2)); spot.target.updateMatrixWorld(); spot.angle = lerp(spot.angle, 0.58, 1 - Math.exp(-dt * 2));
      spot.color.lerp(tmpC.set(SOFT[sd]).lerp(new T.Color('#ffffff'), 0.45), 1 - Math.exp(-dt * 2));
    } else { spot.angle = lerp(spot.angle, 0.34, force ? 1 : 1 - Math.exp(-dt * 2)); spot.color.lerp(tmpC.set(vs.spot[0]), force ? 1 : 1 - Math.exp(-dt * 2)); }
    spot.intensity = vs.spot[1] * Math.max(shaftK, verdictSpot ? 1.2 : 0);
    if (shaft) {
      const on = spk ? shaftK : 0;
      shaft.material.uniforms.uK.value = 0.09 * on * (venue === 'glass' || venue === 'marble' ? 0.6 : 1);
      shaft.visible = on > 0.01;
      if (spk && shaft.visible) {
        const top = tmpV.copy(spot.position), bot = tmpV2.copy(spk.head); bot.y -= 0.55;
        const len = top.distanceTo(bot);
        shaft.position.copy(top); shaft.scale.set(1, len, 1);
        shaft.quaternion.setFromUnitVectors(new T.Vector3(0, -1, 0), bot.sub(top).normalize());
      }
    }
    // 隊伍燈條
    ['aff', 'neg'].forEach((sd) => {
      const m = glow[sd]; if (!m) return;
      glow.k[sd] += (glow.t[sd] - glow.k[sd]) * (force ? 1 : 1 - Math.exp(-dt * 2.5));
      const win = S.phase === 'verdict' && S.revealed && S.verdict && S.verdict.winner === sd;
      m.emissiveIntensity = glow.k[sd] * (win && !calm ? 0.85 + 0.15 * Math.sin(t * 2.4) : 1);
    });
    // 看板：剩 30 秒閃一下琥珀色、時間到紅色閃三下
    if (boardMesh) {
      const m = boardMesh.material;
      let k2 = 1;
      if (lowFlash > 0) { lowFlash -= dt; k2 += 0.35 * Math.max(0, Math.sin((1.2 - lowFlash) * Math.PI * 2.5)); }
      if (upFlash > 0) { upFlash -= dt; k2 += 0.5 * Math.max(0, Math.sin((2.4 - upFlash) * Math.PI * 2.5)); }
      m.color.setScalar(k2);
      if (lowFlash > 0 || upFlash > 0) hot(0.2);
    }
  }

  // ── 觀眾：平常偶爾有一兩位點頭；精彩處輕輕鼓掌（一陣上下的小動作＋燈光回暖） ──
  let nodT = 2;
  function react(kind, dur) {
    if (!audience || calm) return;
    if (kind === 'applause') { audience.react = Math.max(audience.react, dur || 2.6); audience.dur = dur || 2.6; hot(dur || 2.6); }
  }
  function updateAudience(dt, t) {
    if (!audience) return;
    const A2 = audience, im = A2.im;
    let dirty = false;
    if (A2.react > 0) {
      A2.react -= dt; const env = Math.min(1, A2.react / 0.6, (A2.dur - A2.react) / 0.3);
      A2.who.forEach((w, i) => {
        const b = Math.max(0, Math.sin(t * 8.5 + w.ph)) * 0.018 * env;
        d.position.copy(w.pos); d.position.y += b; d.rotation.set(0.04 * env, w.yaw, 0); d.scale.setScalar(w.sc); d.updateMatrix(); im.setMatrixAt(i, d.matrix);
      });
      dirty = true;
      A2.reactK = env;
      if (A2.react <= 0) { A2.who.forEach((w, i) => { d.position.copy(w.pos); d.rotation.set(0, w.yaw, 0); d.scale.setScalar(w.sc); d.updateMatrix(); im.setMatrixAt(i, d.matrix); }); A2.reactK = 0; }
    } else if (!calm) {
      nodT -= dt;
      if (nodT <= 0) { nodT = 2.5 + Math.random() * 3; const w = A2.who[(Math.random() * A2.who.length) | 0]; if (w) w.nodT = 1.1; }
      A2.who.forEach((w, i) => {
        if (w.nodT <= 0) return;
        w.nodT -= dt; const k = Math.max(0, w.nodT);
        d.position.copy(w.pos); d.rotation.set(0.12 * Math.sin((1.1 - k) / 1.1 * Math.PI * 2) * Math.sin((1.1 - k) / 1.1 * Math.PI), w.yaw, 0); d.scale.setScalar(w.sc); d.updateMatrix(); im.setMatrixAt(i, d.matrix);
        dirty = true;
      });
    }
    if (dirty) im.instanceMatrix.needsUpdate = true;
    fill.intensity = fill0 * (1 + 0.16 * A2.reactK);
  }

  // ── 鏡頭導演：每一幀依狀態算出想要的鏡位；換鏡位時沿弧線平滑過去（減少動態時直接切）；拖曳後 3 秒交還 ──
  const SH = {};
  let cur = null, from = null, blendT = 1, blendDur = 1.4, shotKey = '', shotStart = 0, userT = -99, lastSwitch = -99, pushStart = 0;
  const poseNow = () => ({ pos: stage.camera.position.clone(), look: stage.camera.getWorldDirection(new T.Vector3()).multiplyScalar(6).add(stage.camera.position), fov: stage.camera.fov });
  function shots() {
    SH.wide = { pos: new T.Vector3(0, 3.1, 6.6), look: new T.Vector3(0, 1.6, -2.4), fov: 44 };
    SH.judges = { pos: new T.Vector3(0, 2.0, -0.35), look: new T.Vector3(0, 1.22, 2.4), fov: 42 };
    SH.verdictWide = { pos: new T.Vector3(0, 4.3, 7.0), look: new T.Vector3(0, 1.4, -2.2), fov: 44 };
  }
  // 依目前的焦點算一個鏡位（每幀算，發言者站起來時鏡頭跟著）
  function shotFor(key, t) {
    const ph = S.phase, seg = S.seg || {};
    if (key === 'wide') return SH.wide;
    if (key === 'judges') {
      const k = calm ? 0 : Math.sin((t - shotStart) * 0.12) * 0.5;
      return { pos: SH.judges.pos.clone().add(new T.Vector3(k, 0, 0)), look: SH.judges.look.clone().add(new T.Vector3(k * 0.4, 0, 0)), fov: 42 };
    }
    if (key === 'verdict') {
      const w = S.verdict && S.verdict.winner;
      if (!w || w === 'draw' || !S.revealed) return SH.verdictWide;
      // 先正面看計時看板上的「某方勝」，再慢慢轉向勝方的辯論席
      const s = w === 'aff' ? -1 : 1, age = calm ? 1 : clamp((t - shotStart) / 11, 0, 1), k = ease(clamp((age - 0.2) / 0.8, 0, 1));
      const c = deskPt(w === 'aff' ? 142 : 38, 3.0, layoutK.stageZ + 1.2);
      const pos = new T.Vector3(0, 2.6, 3.6).lerp(new T.Vector3(-s * 0.9, 2.5, 1.2), k);
      const look = new T.Vector3(0, 2.35, -5.5).lerp(c, k);
      return { pos, look, fov: lerp(40, 38, k) };
    }
    const [kind, a, b] = key.split(':');
    const P = byKey(a);
    if (!P) return SH.wide;
    const head = P.head;
    if (kind === 'spk') {
      const age = calm ? 0 : clamp((t - pushStart) / 22, 0, 1), host = P.key === 'host';
      const dist = lerp(host ? 3.9 : 2.9, host ? 3.5 : 2.15, ease(age));
      const side = new T.Vector3(P.f.z, 0, -P.f.x);                    // 往舞台中線那側偏一點，背景才有縱深
      const toC = Math.sign(side.x * -P.base.x + side.z * (-2.0 - P.base.z)) || 1;
      // 主持人：畫面上半是看板（段名、辯題），下半是主持人與講台，看板不會被切掉一半
      const pos = head.clone().addScaledVector(P.f, dist).addScaledVector(side, toC * (host ? 0 : 0.55)).add(new T.Vector3(0, host ? 0.36 : 0.18, 0));
      const look = head.clone().add(new T.Vector3(0, host ? 0.45 : -0.06, 0)).addScaledVector(side, toC * (host ? 0 : 0.12));
      return { pos, look, fov: host ? 38 : 33 };
    }
    if (kind === 'ots') {                                               // 正反拍：從 b 身後略高、偏觀眾那側，用長焦看 a（b 與隊友都在畫面下緣之外，畫面乾淨）
      const Bp = byKey(b); if (!Bp) return shotFor('spk:' + a, t);
      const dir = tmpV.copy(head).sub(Bp.head); dir.y = 0; const dist = dir.length(); dir.normalize();
      const side = new T.Vector3(dir.z, 0, -dir.x); if (side.z < 0) side.negate();
      const back = 2.0, age = calm ? 0 : clamp((t - pushStart) / 18, 0, 1);
      const pos = Bp.head.clone().addScaledVector(dir, -back).addScaledVector(side, 0.5).add(new T.Vector3(0, 0.6, 0));
      const fov = clamp(2 * Math.atan(0.95 / (dist + back)) / D2R, 14, 30) * (1 - 0.12 * ease(age));   // 慢慢收窄（長焦推近，前景不會變大）
      return { pos, look: head.clone().add(new T.Vector3(0, -0.1, 0)), fov };
    }
    if (kind === 'two') {                                               // 雙人：從舞台前緣看兩個人
      const Bp = byKey(b) || P, mid = head.clone().lerp(Bp.head, 0.5);
      return { pos: new T.Vector3(mid.x * 0.3, 2.35, 1.4), look: mid.add(new T.Vector3(0, -0.12, 0)), fov: 38 };
    }
    if (kind === 'free') {                                              // 自由辯論：從對面那側斜看發言的這一隊
      const sd = P.side, s = sd === 'aff' ? -1 : 1, c = deskPt(sd === 'aff' ? 143 : 37, 2.9, layoutK.stageZ + 1.25);
      const drift = calm ? 0 : Math.sin(t * 0.18) * 0.2;
      return { pos: new T.Vector3(-s * 2.2 + drift, 2.3, 0.35), look: c.clone().lerp(head, 0.5), fov: 36 };
    }
    return SH.wide;
  }
  // 依辯論狀態挑鏡位
  function wantShot() {
    if (viewName === 'judge') return 'judges';
    if (viewName === 'verdict') return S.revealed ? 'verdict' : 'judges';
    const ph = S.phase, seg = S.seg || {}, spk = S.speaker && byKey(S.speaker) ? S.speaker : null;
    if (ph === 'judge') return 'judges';
    if (ph === 'verdict') return S.revealed ? 'verdict' : 'judges';
    if (!spk || ph === 'idle' || ph === 'between' || ph === 'wait' || ph === 'over' || ph === 'error') return 'wide';
    if (ph === 'intro') return spk === 'host' ? 'spk:host' : 'wide';
    if (seg.kind === 'free') return 'free:' + spk;
    if (seg.kind === 'cx' && S.to && byKey(S.to)) return (ph === 'deliver' || ph === 'user') ? 'ots:' + spk + ':' + S.to : 'two:' + spk + ':' + S.to;
    return 'spk:' + spk;
  }
  function director(dt, force) {
    const t = stage.time;
    if (camMode === 'free' && !force) return;
    if (rig.interacting) { userT = t; return; }
    if (t - userT < 3.0 && !force) return;
    let want = wantShot();
    // 自由辯論與過肩鏡頭換人時是「切」；其他換鏡位是移過去；同一位發言者換段時才重新推近
    if (want !== shotKey) {
      const kindNew = want.split(':')[0], kindOld = shotKey.split(':')[0];
      if (t - lastSwitch < 1.8 && kindNew === 'free' && kindOld === 'free' && !force) want = shotKey;
      else {
        const cut = force || calm || W3D.reduced || (kindNew === 'free' && kindOld === 'free') || (kindNew === 'ots' && kindOld === 'ots');
        from = cut ? null : (cur ? { pos: cur.pos.clone(), look: cur.look.clone(), fov: cur.fov } : poseNow());
        blendT = cut ? 1 : 0; blendDur = kindOld === 'wide' || kindNew === 'wide' || kindNew === 'judges' || kindNew === 'verdict' ? 2.0 : 1.5;
        if (want.split(':')[1] !== shotKey.split(':')[1] || kindNew !== kindOld) pushStart = t;
        shotKey = want; shotStart = t; lastSwitch = t;
        hot(blendDur + 0.2);
      }
    }
    if (t - userT < 4.6 && !force && blendT >= 1 && from == null) { from = poseNow(); blendT = 0; blendDur = 1.6; hot(1.8); }
    const target = shotFor(shotKey || 'wide', t);
    let pos = target.pos, look = target.look, fov = target.fov;
    if (from && blendT < 1) {
      blendT = Math.min(1, blendT + dt / blendDur);
      const u = easeIO(blendT), lift = Math.min(0.7, from.pos.distanceTo(target.pos) * 0.1) * Math.sin(Math.PI * u);
      pos = from.pos.clone().lerp(target.pos, u); pos.y += lift;
      look = from.look.clone().lerp(target.look, u); fov = lerp(from.fov, target.fov, u);
      if (blendT >= 1) from = null;
    }
    // 呼吸式的極輕微漂移
    if (!calm && !W3D.reduced) { pos = pos.clone(); pos.x += Math.sin(t * 0.21) * 0.035; pos.y += Math.sin(t * 0.17 + 1.3) * 0.02; }
    cur = { pos: pos.clone ? pos.clone() : pos, look: look.clone ? look.clone() : look, fov };
    rig.jump({ pos: pos.toArray(), look: look.toArray(), fov });
  }
  function freeLimits() {
    rig.set({ minDist: 2.5, maxDist: 9.2, minPolar: 1.0, maxPolar: 1.52, minAzimuth: -0.95, maxAzimuth: 0.95, rotate: true, zoom: true });
  }

  // ── 幀率：平常 30fps 省電；鏡頭移動、拖曳、觀眾鼓掌時不限制 ──
  let hotUntil = 0;
  function hot(sec) { hotUntil = Math.max(hotUntil, stage.time + sec); }
  stage.add((dt, t) => {
    if (!people.length) return;
    updatePeople(dt, t); updateAudience(dt, t); director(dt);
    fxUpd.forEach((f) => f(dt, t));
    if (rig.interacting) hot(0.6);
    stage.fps = W3D.Q.tier === 'low' ? 30 : t < hotUntil ? 0 : 30;
  });

  // ── 點選：人（螢幕上離頭像最近的那位）→ 名牌；看板 → 流程 ──
  stage.on('tap', (e) => {
    if (!people.length) return;
    const rc = host.getBoundingClientRect(), k = rc.width && host.offsetWidth ? rc.width / host.offsetWidth : 1;
    const lx = (e.x - rc.left) / k, ly = (e.y - rc.top) / k;
    const L = layout();
    let best = null, bd = Infinity;
    L.people.forEach((p) => { if (!p.visible) return; const dd = Math.hypot(p.x - lx, p.y - ly), lim = Math.max(26, p.r * 1.5); if (dd < lim && dd < bd) { bd = dd; best = p; } });
    // 點在頭像圓裡面＝選人；只是點在頭像附近（放寬的範圍）而底下是看板，就當作點看板
    const pickP = () => { const P = byKey(best.key); if (opts.onPick) opts.onPick({ key: P.key, name: P.name, role: P.role, side: P.side, x: best.x, y: best.y - best.r - 6, you: P.you }); };
    if (best && bd <= best.r) { pickP(); return; }
    if (boardMesh && stage.pick(e.x, e.y, [boardMesh])) { if (opts.onBoard) opts.onBoard(); return; }
    if (best) { pickP(); return; }
    if (opts.onPick) opts.onPick(null);
  });
  function layout() {
    const out = [], cam = stage.camera;
    people.forEach((p) => {
      const a = stage.toScreen(p.head);
      tmpV.set(0, LENS_R, 0).applyQuaternion(cam.quaternion).add(p.head);
      const b = stage.toScreen(tmpV);
      out.push({ key: p.key, x: a.x, y: a.y, r: Math.hypot(b.x - a.x, b.y - a.y), visible: a.visible });
    });
    let board = null;
    if (boardMesh) { const c = bv(layoutK.board[0], layoutK.board[1], layoutK.board[2]); const s = stage.toScreen(c); board = { x: s.x, y: s.y, visible: s.visible }; }
    return { people: out, board };
  }

  // ── 跑不動：先降解析度，再關陰影；還是不行才通知呼叫端退回 2D（使用者自己指定畫質時不自動調） ──
  let slowT = 0, slowAcc = 0, slowN = 0, slowStep = 0;
  stage.add((dt) => {
    if (W3D.quality !== 'auto' || slowStep > 2 || !people.length) return;
    slowT += dt; if (slowT < 3) return;
    slowAcc += dt; slowN++;
    if (slowN < 45) return;
    const avg = slowAcc / slowN; slowAcc = 0; slowN = 0;
    const lim = stage.fps === 30 ? 1 / 20 : 1 / 26;
    if (avg < lim) return;
    slowStep++; slowT = 1.5;
    if (slowStep === 1) { resK = 0.8; applyPR(); }
    else if (slowStep === 2) { stage.renderer.shadowMap.enabled = false; scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); }); resK = 0.64; applyPR(); }
    else if (opts.onSlow) opts.onSlow();
  });
  stage.on('quality', () => { applyPR(); });

  const ready = build();
  ready.catch(() => { /* 由呼叫端處理 */ });
  shots();
  rig.jump({ pos: SH.wide.pos.toArray(), look: SH.wide.look.toArray(), fov: SH.wide.fov });

  const ctl = {
    ready, stage,
    state(st) {
      if (!st) return;
      const prevSeg = S.seg && S.seg.key, prevPh = S.phase;
      S = Object.assign({}, S, st);
      if (prevSeg && S.seg && S.seg.key !== prevSeg && (prevPh === 'deliver' || prevPh === 'between' || prevPh === 'wait')) { /* 換段 */ }
      if ((S.phase === 'between' || S.phase === 'wait') && prevPh === 'deliver') react('applause', 2.4);
      applyState();
    },
    tick(st) {                                                            // 只更新計時（每 90 毫秒呼叫也沒關係：數字沒變就不重畫）
      if (!st) return; if (st.clock != null) S.clock = st.clock; if (st.fclock) S.fclock = st.fclock; if (st.freeOn !== undefined) S.freeOn = st.freeOn;
      paintBoard();
    },
    view(name) {
      viewName = name || 'stage';
      if (viewName === 'off') { stage.stop(); return; }
      if (!shown) return;                                               // 還在載入：build() 結束時會依 viewName 決定要不要開始
      hot(1); stage.start();
      if (camMode === 'free' && viewName !== 'stage') ctl.cam('auto');
    },
    cam(mode) {
      if (mode == null) return camMode;
      camMode = mode === 'free' ? 'free' : 'auto';
      if (camMode === 'free') { freeLimits(); hot(1.2); rig.flyTo({ pos: SH.wide.pos.toArray(), look: SH.wide.look.toArray(), fov: SH.wide.fov }, W3D.reduced || calm ? 0 : 1100); }
      else { rig.set({ minDist: 0.3, maxDist: 200, minPolar: 0.02, maxPolar: Math.PI - 0.02, minAzimuth: -Infinity, maxAzimuth: Infinity }); userT = -99; from = poseNow(); blendT = 0; blendDur = 1.4; shotKey = ''; hot(1.6); }
      return camMode;
    },
    react,
    calm(v) { calm = !!v; W3D.reduced = v ? true : null; },
    layout,
    resize() { stage.resize(); },
    stats() { const s = stage.stats; return { calls: s.calls, triangles: s.triangles, fps: s.fps, ms: s.ms, tier: W3D.Q.tier, pr: stage.renderer.getPixelRatio(), w: host.clientWidth, h: host.clientHeight }; },
    dispose() {
      if (dead) return; dead = true;
      if (crowd && crowd.faceGeo) crowd.faceGeo.dispose();
      if (parts) parts.dispose();
      own.forEach((t) => { try { t.dispose(); } catch (e) { /* 略過 */ } });
      mats.forEach((m) => { try { m.dispose(); } catch (e) { /* 略過 */ } });
      const mem = stage.dispose();
      W3D.reduced = null;
      return mem;
    }
  };
  if (camMode === 'free') freeLimits();
  return ctl;
}

const DB3D = { get supported() { return W3D.supported; }, preload, mount, VENUES: Object.keys(VS), W3D };
if (typeof window !== 'undefined') window.DB3D = DB3D;
export default DB3D;

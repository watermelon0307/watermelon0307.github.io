import * as TX from './space-tex.js';
/* WARMTH 3D SPACE · 材質對照與螢幕貼圖。
   Blender 的 GLB 只帶材質「名稱」（鍵_變體）；這裡把名稱換成 W3D.mat 的引擎材質，canvas_* 的面由房間自己畫。 */

/** 深海夢遊的材質對照：名稱 → W3D.mat 參數（沒列到的用該鍵的預設）。 */
/** 材質名稱合併：這些名稱在這個房間裡用同一個引擎材質（小物件的銅、珍珠、陶瓷細節看不出差別），同材質的零件才合併成一個 draw call。 */
export const CANON = {
  chrome: 'brass', silver: 'brass', gold: 'brass', copper: 'brass', pearl_blue: 'pearl', ceramic_pearl: 'pearl', pearl_inlay: 'pearl', paper: 'pearl',
  felt_coral: 'ceramic_coral', leather_coral: 'ceramic_coral', plastic_coral: 'ceramic_coral', plastic_teal: 'ceramic_teal', plastic_blue: 'ceramic_blue', velvet_coral: 'ceramic_coral',
  felt_sand: 'ceramic_sand', leather_navy: 'lacquer_navy', darkWood_teak: 'oak_bleach'
};

export function oceanTable(W3D) {
  const T = W3D.T;
  const jelly = new T.MeshPhysicalMaterial({ color: '#ffc4ec', roughness: 0.42, transparent: true, opacity: 0.74, emissive: new T.Color('#ff7fcb'), emissiveIntensity: 0.4, side: T.DoubleSide, depthWrite: false });
  const tent = new T.MeshStandardMaterial({ color: '#ffd6f2', roughness: 0.5, transparent: true, opacity: 0.62, emissive: new T.Color('#ff9ede'), emissiveIntensity: 0.7, depthWrite: false });
  return {
    plaster_navy: { color: '#1f4a82', repeat: [2.4, 1.7], normal: 0.45, roughness: 0.78 },
    ceramic_pearl: { color: '#e9f3f5' }, ceramic_coral: { color: '#ff7f73' }, ceramic_teal: { color: '#2bb5ad' },
    ceramic_sand: { color: '#e8d6ae' }, ceramic_blue: { color: '#2e6fe4' }, ceramic_sun: { color: '#ffc948' },
    oak_bleach: { color: '#eee6d4', repeat: 2.4 }, darkWood_teak: { color: '#5a3b26', repeat: 1.2 },
    brass: () => W3D.mat.gold({ color: '#e3c487' }),
    blackStone_navy: { color: '#0e2140', polish: 0.5, repeat: [4, 4] },
    marble_floor: () => { const pt = TX.pearlTiles(T, W3D); return new T.MeshPhysicalMaterial({ color: '#cfe6f6', map: pt.map, bumpMap: pt.bump, bumpScale: 1.2, roughness: 0.28, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.12, iridescence: 1, iridescenceIOR: 1.45, iridescenceThicknessMinimum: 200, iridescenceThicknessMaximum: 520, envMapIntensity: 1.3 }); },
    art_rug_wave: () => new T.MeshStandardMaterial({ map: TX.rugWave(T, W3D), color: '#a9b8c8', roughness: 1, envMapIntensity: 0.3 }),   // 壓深一階、不反光：日間頂光下花紋才看得到
    pearl: {}, pearl_blue: { color: '#cfe3ff' }, pearl_inlay: { color: '#f2f6ff' },
    felt_sand: { color: '#e5d5b0', repeat: 5 }, felt_coral: { color: '#ff8e84', repeat: 5 },
    velvet_teal: { color: '#1b8a90', repeat: 5 }, velvet_coral: { color: '#f2766f', repeat: 5 },
    leather_navy: { color: '#17305c', repeat: 4 }, leather_coral: { color: '#ee6d62', repeat: 4 },
    paper: { color: '#f7f2e6', repeat: 3 },
    lacquer_navy: { color: '#0b2250' },
    plastic_coral: { color: '#ff8478' }, plastic_teal: { color: '#27c2b8' }, plastic_blue: { color: '#4b86ff' },
    marble_white: { tone: 'white', polish: 0.8, repeat: 1.2, color: '#eaf3f6' },
    concrete_sea: { color: '#4b6c8c', repeat: 2 },
    frostedGlass_teal: { tint: '#4cc9d2', roughness: 0.32, cheap: true },
    frostedGlass_jelly: jelly,
    acrylic_jelly: tent,
    emissive_warm: { color: '#ffd9a0', intensity: 2.2 }, emissive_aqua: { color: '#8cefff', intensity: 2.6 }, emissive_jelly: { color: '#ff8fd6', intensity: 1.8 },
    chrome: {}, silver: {}, gold: {}, copper: { color: '#e08c60' }, iron: {},
    clearGlass: { tint: '#cfeaff', cheap: true }, opticalGlass: { variant: 'clear', tint: '#e8f3ff', cheap: true }
  };
}

const rr = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
const FONT = '"PingFang TC","Noto Sans TC","Microsoft JhengHei",-apple-system,sans-serif';

/** 螢幕主題：每個房間給自己的色彩與文案（沒給的欄位用深海夢遊的）。 */
export const OCEAN_TH = {
  name: '深海夢遊', bg: ['#0d3a78', '#1c7aa8', '#0a2250'], glow: '160,230,255', acc: ['#7fe3ff', '#ffb3d9', '#ffd98a', '#c9b8ff', '#9be7c8'], ink: '#bff3ff', panel: 'rgba(8,22,50,.78)', bar: 'rgba(8,24,56,.55)',
  deskTag: '熱門話題 · 深海夢遊', posts: ['今晚的鯨歌好像更近了', '有人在珊瑚礁撿到一枚珍珠', '水母燈要不要一起點亮？', '週末一起去看海底日出'],
  tvTitle: '深海紀錄片  ·  鯨歌', tvBg: ['#2aa6c9', '#0f5c9c', '#041a44'], tvScene: null,
  phoneBg: ['#1768c4', '#0b3a86', '#04163a'], phoneGlow: '140,235,255', phoneRows: [['TA', '今天的海好安靜，你呢？'], ['群聊', '[圖片] 水母燈亮了'], ['信箱', '收到一封新信']],
  consoleBg: '#0a1a3a', dialName: '深海電台', dialBg: ['#f7e9c8', '#e6cf9e'], easelBg: ['#fbe3c4', '#f7a98d', '#3b8fcf', '#0a2f6e'], easelArt: null, easelTitle: 'Ocean Dream · no.7'
};

/** 螢幕貼圖：每種有 { w, h, draw(g, w, h, t, st, th) }；make() 回傳 { tex, canvas, redraw(t, st) }。GLB 的 UV 是 V 朝下，所以 flipY=false。 */
export const SCREENS = {
  desk: {
    w: 640, h: 384,
    draw(g, w, h, t, st, th) {
      const bg = g.createLinearGradient(0, 0, w, h); bg.addColorStop(0, th.bg[0]); bg.addColorStop(0.6, th.bg[1]); bg.addColorStop(1, th.bg[2]); g.fillStyle = bg; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 14; i++) { const x = (i * 97 + 30) % w, y = (i * 53 + 120) % h, r = 18 + (i % 4) * 14; const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, `rgba(${th.glow},.28)`); rg.addColorStop(1, `rgba(${th.glow},0)`); g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2); }
      g.fillStyle = th.bar; g.fillRect(0, 0, w, 34);
      g.fillStyle = th.ink; g.font = `600 17px ${FONT}`; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText('ANGEL.NET', 16, 17);
      g.font = `400 14px ${FONT}`; g.fillStyle = 'rgba(235,240,250,.8)'; g.textAlign = 'right'; g.fillText('21:07  ·  ◉ 在線', w - 14, 17); g.textAlign = 'left';
      rr(g, 54, 56, 420, 250, 14); g.fillStyle = th.panel; g.fill(); g.strokeStyle = `rgba(${th.glow},.35)`; g.lineWidth = 1.5; g.stroke();
      g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(54, 56, 420, 34);
      g.fillStyle = '#fff'; g.font = `500 15px ${FONT}`; g.fillText(th.deskTag, 72, 74);
      th.posts.forEach((s, i) => { const y = 108 + i * 44, c = th.acc[i % th.acc.length];
        g.fillStyle = c; g.beginPath(); g.arc(84, y + 8, 12, 0, 7); g.fill(); g.fillStyle = 'rgba(245,248,255,.92)'; g.font = `400 16px ${FONT}`; g.fillText(s, 108, y + 8);
        g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(72, y + 30, 384, 1); });
      rr(g, 492, 56, 94, 120, 12); g.fillStyle = th.panel; g.fill();
      for (let i = 0; i < 3; i++) { g.fillStyle = th.acc[i]; g.beginPath(); g.arc(520, 86 + i * 34, 9, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(538, 84 + i * 34, 36, 4); }
      g.fillStyle = th.bar; rr(g, w / 2 - 130, h - 52, 260, 40, 20); g.fill();
      th.acc.forEach((c, i) => { g.fillStyle = c; rr(g, w / 2 - 108 + i * 46, h - 44, 28, 24, 8); g.fill(); });
      if (Math.floor(t * 2) % 2) { g.fillStyle = th.ink; g.fillRect(84, 270, 2, 18); }
    }
  },
  tv: {
    w: 640, h: 360,
    draw(g, w, h, t, st, th) {
      const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, th.tvBg[0]); bg.addColorStop(0.5, th.tvBg[1]); bg.addColorStop(1, th.tvBg[2]); g.fillStyle = bg; g.fillRect(0, 0, w, h);
      if (th.tvScene) th.tvScene(g, w, h, t);
      else {
        for (let i = 0; i < 5; i++) { const x = 90 + i * 120 + Math.sin(t * 0.4 + i) * 30; g.save(); g.globalAlpha = 0.12; g.fillStyle = '#bff3ff'; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 60, 0); g.lineTo(x + 20, h); g.lineTo(x - 70, h); g.closePath(); g.fill(); g.restore(); }
        const wx = (t * 18) % (w + 400) - 200, wy = 170 + Math.sin(t * 0.6) * 12;
        g.save(); g.translate(wx, wy); g.fillStyle = 'rgba(2,14,40,.9)'; g.beginPath(); g.ellipse(0, 0, 130, 38, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(-110, -4); g.quadraticCurveTo(-170, -50 + Math.sin(t * 2) * 8, -190, -22); g.quadraticCurveTo(-160, -12, -150, 4); g.fill(); g.restore();
        for (let i = 0; i < 18; i++) { const x = (i * 71) % w, y = h - ((t * 24 + i * 43) % h); g.strokeStyle = 'rgba(210,245,255,.5)'; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, 3 + (i % 4), 0, 7); g.stroke(); }
      }
      g.fillStyle = 'rgba(2,12,34,.62)'; g.fillRect(0, h - 64, w, 64);
      g.fillStyle = '#eaf8ff'; g.font = `600 20px ${FONT}`; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(th.tvTitle, 24, h - 40);
      g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(24, h - 18, w - 48, 4); g.fillStyle = th.acc[0]; g.fillRect(24, h - 18, (w - 48) * (((t * 0.012) % 1)), 4);
      g.fillStyle = 'rgba(255,255,255,.75)'; g.font = `500 13px ${FONT}`; g.textAlign = 'right'; g.fillText('WARMTH TV', w - 22, 28); g.textAlign = 'left';
    }
  },
  phone: {
    w: 276, h: 600,
    draw(g, w, h, t, st, th) {
      const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, th.phoneBg[0]); bg.addColorStop(0.55, th.phoneBg[1]); bg.addColorStop(1, th.phoneBg[2]); g.fillStyle = bg; g.fillRect(0, 0, w, h);
      const rg = g.createRadialGradient(w * 0.3, h * 0.25, 0, w * 0.3, h * 0.25, 220); rg.addColorStop(0, `rgba(${th.phoneGlow},.55)`); rg.addColorStop(1, `rgba(${th.phoneGlow},0)`); g.fillStyle = rg; g.fillRect(0, 0, w, h);
      const d = new Date(); g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = `200 78px ${FONT}`; g.textBaseline = 'alphabetic'; g.fillText(String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'), w / 2, 150);
      g.font = `400 16px ${FONT}`; g.fillStyle = 'rgba(240,246,255,.85)'; g.fillText(`${d.getMonth() + 1} 月 ${d.getDate()} 日`, w / 2, 182); g.textAlign = 'left';
      th.phoneRows.forEach(([n, s], i) => {
        const y = 230 + i * 78, c = th.acc[(i + 1) % th.acc.length]; rr(g, 16, y, w - 32, 66, 18); g.fillStyle = 'rgba(255,255,255,.16)'; g.fill();
        g.fillStyle = c; g.beginPath(); g.arc(46, y + 33, 17, 0, 7); g.fill();
        g.fillStyle = '#fff'; g.font = `600 15px ${FONT}`; g.fillText(n, 74, y + 27); g.fillStyle = 'rgba(240,246,255,.82)'; g.font = `400 13.5px ${FONT}`; g.fillText(s, 74, y + 48); });
      g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.arc(46, h - 48, 22, 0, 7); g.fill(); g.beginPath(); g.arc(w - 46, h - 48, 22, 0, 7); g.fill();
    }
  },
  console: {
    w: 220, h: 160,
    draw(g, w, h, t, st, th) {
      g.fillStyle = th.consoleBg; g.fillRect(0, 0, w, h);
      for (let y = 0; y < 5; y++) for (let x = 0; x < 22; x++) { g.fillStyle = [th.bg[0], th.bg[1], th.bg[0]][(x + y) % 3]; if ((x * 7 + y * 3) % 5) g.fillRect(x * 10, 100 + y * 12, 10, 12); }
      const f = (x, y, c) => { g.fillStyle = c; g.fillRect(x, y, 6, 6); };
      const fx = (t * 40) % (w + 40) - 20, fy = 60 + Math.sin(t * 3) * 6;
      [[0, 1], [1, 0], [1, 1], [1, 2], [2, 1], [3, 0], [3, 2], [2, 0], [2, 2]].forEach(([a, b]) => f(fx + a * 6, fy + b * 6, th.acc[2]));
      f(fx + 12, fy + 6, '#fff'); for (let i = 0; i < 6; i++) { f(((i * 53 + t * 20) % w), 20 + i * 12, th.acc[0]); }
      g.fillStyle = '#fff'; g.font = `700 12px monospace`; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText('SCORE 0420', 8, 14); if (Math.floor(t * 2) % 2) g.fillText('PRESS START', 62, 90);
    }
  },
  dial: {
    w: 300, h: 120,
    draw(g, w, h, t, st, th) {
      const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, th.dialBg[0]); bg.addColorStop(1, th.dialBg[1]); g.fillStyle = bg; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#3a2a14'; g.fillStyle = '#3a2a14'; g.lineWidth = 1.5; g.font = `600 12px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      for (let i = 0; i <= 40; i++) { const x = 20 + i * 6.7, big = i % 5 === 0; g.beginPath(); g.moveTo(x, 70); g.lineTo(x, big ? 52 : 60); g.stroke(); if (big) g.fillText(String(88 + i / 2 | 0), x, 44); }
      g.fillText('FM', 30, 100); g.fillText(th.dialName, w / 2, 100);
      const nx = 20 + ((st && st.tune != null ? st.tune : 0.35) * 268); g.strokeStyle = '#d4402c'; g.lineWidth = 3; g.beginPath(); g.moveTo(nx, 30); g.lineTo(nx, 82); g.stroke();
      if (st && st.on) { g.fillStyle = 'rgba(255,120,60,.25)'; g.fillRect(0, 0, w, h); }
    }
  },
  easel: {
    w: 432, h: 544,
    draw(g, w, h, t, st, th) {
      if (th.easelArt) { th.easelArt(g, w, h, t); return; }
      const e = th.easelBg, bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, e[0]); bg.addColorStop(0.42, e[1]); bg.addColorStop(0.5, e[2]); bg.addColorStop(1, e[3]); g.fillStyle = bg; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(w * 0.68, h * 0.34, 38, 0, 7); g.fill();
      for (let i = 0; i < 22; i++) { g.strokeStyle = `rgba(255,255,255,${0.12 + (i % 4) * 0.05})`; g.lineWidth = 3; g.beginPath(); const y = h * 0.5 + i * 11; g.moveTo(20, y); for (let x = 20; x < w - 20; x += 24) g.quadraticCurveTo(x + 12, y + (i % 2 ? -6 : 6), x + 24, y); g.stroke(); }
      g.fillStyle = '#ff8c6e'; g.beginPath(); g.ellipse(120, 400, 34, 17, -0.2, 0, 7); g.fill(); g.beginPath(); g.moveTo(88, 400); g.lineTo(60, 384); g.lineTo(62, 418); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(136, 394, 3, 0, 7); g.fill();
      g.fillStyle = 'rgba(0,0,0,.4)'; g.font = `italic 14px ${FONT}`; g.textAlign = 'left'; g.fillText(th.easelTitle, 24, h - 20);
    }
  }
};

export function makeScreen(T, kind, th) {
  th = Object.assign({}, OCEAN_TH, th || {});
  const def = SCREENS[kind], c = document.createElement('canvas'); c.width = def.w; c.height = def.h;
  const g = c.getContext('2d'), tex = new T.CanvasTexture(c);
  tex.flipY = false; tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
  const mat = new T.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: new T.Color(0xffffff), emissiveIntensity: 0.95, roughness: 0.28, metalness: 0 });
  mat.userData.w3dKeep = true;
  const api = { tex, canvas: c, mat, kind, st: {}, th, redraw(t, st) { def.draw(g, def.w, def.h, t || 0, st || api.st, th); tex.needsUpdate = true; } };
  api.redraw(0);
  return api;
}

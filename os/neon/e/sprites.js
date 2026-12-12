/* 新霓市・場所物件素材（全部程式繪製的原創像素圖）
   NEON_SPR.draw(g, kind, x, y, w, h, o, t)：在 (x, y) 畫一件寬 w、高 h 的物件；o 是物件資料（c、c2、txt、狀態 s、清潔度 dirt），t 是時間（毫秒，給會動的物件）。
   NEON_SPR.size(kind) → [寬, 高, 牆面預設 y 或 null]。規格見 docs/neon-city/entry-venues.md */
(() => {
  'use strict';
  const FLOOR = { counter: [90, 52], register: [70, 56], shelf: [70, 110], bookcase: [70, 120], case: [70, 100], fridge: [46, 110],
    vending: [44, 104], atm: [40, 92], kiosk: [34, 84], arcade: [46, 100], claw: [52, 110], booth: [60, 120], gate: [60, 56],
    table: [70, 34], desk: [80, 46], chair: [22, 40], stool: [18, 30], sofa: [96, 44], bench: [80, 28], bed: [110, 40],
    piano: [80, 56], drum: [60, 50], guitar: [20, 56], mic: [16, 70], speaker: [30, 60], stage: [160, 20], lightrig: [30, 110], camera: [30, 80],
    rack: [70, 80], mannequin: [30, 100], mirror: [34, 100], easel: [40, 80], plant: [28, 56], tree: [60, 150], flowers: [70, 26], tank: [100, 80],
    stove: [60, 50], oven: [46, 60], sink: [54, 50], washer: [46, 56], locker: [60, 110], crate: [40, 36], cart: [50, 44],
    robot: [36, 70], server: [46, 120], telescope: [36, 70], lamp: [16, 150], fountain: [110, 60], statue: [40, 110], board: [60, 90],
    umbrella: [70, 100], swing: [70, 100], slide: [90, 80], boat: [140, 50],
    ferris: [140, 200], carousel: [130, 110], lighthouse: [70, 210], clocktower: [70, 210], mailbox: [30, 62], container: [140, 100], sandcastle: [50, 40] };
  const WALL = { screen: [120, 60, 40], poster: [34, 46, 50], window: [90, 70, 40], wshelf: [70, 30, 60], clock: [24, 24, 30], neon: [100, 24, 24], painting: [60, 44, 50], map: [80, 54, 46], menu: [70, 44, 40] };
  const OL = '#241B3A';

  /* ---------- 顏色 ---------- */
  const hx = c => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const toHex = (r, g, b) => '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const shade = (c, f) => { const [r, g, b] = hx(c); return f >= 0 ? toHex(r + (255 - r) * f, g + (255 - g) * f, b + (255 - b) * f) : toHex(r * (1 + f), g * (1 + f), b * (1 + f)); };
  const mix = (a, b, k) => { const p = hx(a), q = hx(b); return toHex(p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k); };

  /* ---------- 基本筆畫 ---------- */
  let G = null;
  const P = (x, y, w, h, c) => { if (w <= 0 || h <= 0) return; G.fillStyle = c; G.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  /* 有描邊、亮面、暗面的方塊 */
  function B(x, y, w, h, c, o) {
    o = o || {}; P(x, y, w, h, o.ol || OL); P(x + 1, y + 1, w - 2, h - 2, c);
    if (!o.flat) { P(x + 1, y + 1, w - 2, 1, shade(c, 0.32)); P(x + 1, y + 2, 1, h - 3, shade(c, 0.18)); P(x + 1, y + h - 2, w - 2, 1, shade(c, -0.28)); P(x + w - 2, y + 2, 1, h - 4, shade(c, -0.16)); }
  }
  const dither = (x, y, w, h, c, step) => { G.fillStyle = c; for (let j = 0; j < h; j++) for (let i = (j % 2); i < w; i += (step || 2)) G.fillRect(Math.round(x + i), Math.round(y + j), 1, 1); };
  const glow = (x, y, r, c, a) => { G.save(); G.globalCompositeOperation = 'lighter'; const gr = G.createRadialGradient(x, y, 1, x, y, r); gr.addColorStop(0, 'rgba(' + hx(c).join(',') + ',' + (a || 0.35) + ')'); gr.addColorStop(1, 'rgba(0,0,0,0)'); G.fillStyle = gr; G.fillRect(x - r, y - r, r * 2, r * 2); G.restore(); };
  const legs = (x, y, w, h, c) => { P(x + 2, y, 3, h, OL); P(x + w - 5, y, 3, h, OL); P(x + 3, y, 1, h - 1, c); P(x + w - 4, y, 1, h - 1, c); };
  /* 3×5 像素字（只有大寫英數與少數符號），給招牌、螢幕用 */
  const FONT = { A: '7d5f5', B: 'f5f5f', C: '7444f', D: 'd555d', E: 'f4f4f', F: 'f4f44', G: '745d7', H: '55f55', I: 'e444e', J: '1115f', K: '55d55', L: '4444f', M: '5f555', N: 'd5555', O: 'f555f', P: 'f5f44', Q: 'f55d7', R: 'f5d55', S: '74f1f', T: 'e4444', U: '5555f', V: '55552', W: '555f5', X: '55255', Y: '55244', Z: 'f124f',
    0: 'f555f', 1: '4c44e', 2: 'f1f4f', 3: 'f1f1f', 4: '55f11', 5: 'f4f1f', 6: 'f4f5f', 7: 'f1111', 8: 'f5f5f', 9: 'f5f1f', ' ': '00000', '.': '00004', '-': '00f00', '!': '44404', '&': '6a6d7', "'": '44000', ':': '04040', '+': '04e40', '?': 'f1604', '/': '11244', '$': '7e6f6', '%': '51245', '*': '0a4a0' };
  function text(s, x, y, c, sc) {
    sc = sc || 1; let cx = x;
    for (const ch of String(s).toUpperCase()) { const f = FONT[ch] || FONT['?'];
      for (let r = 0; r < 5; r++) { const bits = parseInt(f[r], 16); for (let k = 0; k < 3; k++) if (bits & (1 << (2 - k)) || (bits & 8 && k === 0 && false)) P(cx + k * sc, y + r * sc, sc, sc, c); }
      cx += 4 * sc; }
    return cx - x - sc;
  }
  const textW = (s, sc) => String(s).length * 4 * (sc || 1) - (sc || 1);
  /* 小東西：商品盒、書、瓶子 */
  const PAL = ['#FF6FA8', '#FFC46B', '#6FE3C9', '#7FA8FF', '#C792FF', '#FF8C6B', '#9CE06B', '#F4F1F8'];
  const rnd = seed => () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  function goods(x, y, w, h, seed, kind) {
    const r = rnd(seed); let cx = x;
    while (cx < x + w - 3) { const gw = kind === 'book' ? 3 + ((r() * 3) | 0) : 5 + ((r() * 4) | 0), gh = Math.max(3, Math.round(h * (0.55 + r() * 0.45))), c = PAL[(r() * PAL.length) | 0];
      if (cx + gw > x + w) break;
      if (kind === 'bottle') { P(cx, y + h - gh, gw, gh, OL); P(cx + 1, y + h - gh + 1, gw - 2, gh - 1, c); P(cx + 1, y + h - gh + 2, 1, gh - 3, shade(c, 0.4)); P(cx + gw / 2 - 1, y + h - gh - 2, 2, 2, OL); }
      else { P(cx, y + h - gh, gw, gh, OL); P(cx + 1, y + h - gh + 1, gw - 2, gh - 2, c); P(cx + 1, y + h - gh + 1, gw - 2, 1, shade(c, 0.35)); if (kind === 'book') P(cx + 1, y + h - gh + 3, gw - 2, 1, shade(c, -0.3)); }
      cx += gw + (kind === 'book' ? 0 : 1); }
  }
  const screenGlow = (x, y, w, h, c, t, txt) => {
    P(x, y, w, h, '#0E0B24'); const k = Math.sin((t || 0) / 700) * 0.5 + 0.5;
    P(x + 1, y + 1, w - 2, h - 2, mix(shade(c, -0.55), c, 0.25 + 0.15 * k));
    for (let j = y + 2; j < y + h - 1; j += 2) P(x + 1, j, w - 2, 1, 'rgba(0,0,0,.16)');
    if (txt) { const sc = h >= 26 && textW(txt, 2) <= w - 6 ? 2 : 1, tw = textW(txt, sc); text(txt, x + (w - tw) / 2, y + (h - 5 * sc) / 2, shade(c, 0.75), sc); }
    else { const n = Math.max(1, Math.floor((h - 6) / 5)); for (let i = 0; i < n; i++) P(x + 4, y + 4 + i * 5, Math.max(4, (w - 10) * (0.3 + ((i * 37 + Math.floor((t || 0) / 900)) % 7) / 10)), 2, shade(c, 0.6)); }
    P(x + 2, y + 2, Math.max(2, w * 0.25), 1, 'rgba(255,255,255,.28)');
  };

  /* ---------- 素材 ---------- */
  const D = {};
  D.counter = (x, y, w, h, o) => { const c = o.c || '#C79A6B', c2 = o.c2 || '#F4E9D8'; B(x, y + 6, w, h - 6, c); P(x - 2, y + 2, w + 4, 6, OL); P(x - 1, y + 3, w + 2, 4, c2); P(x - 1, y + 3, w + 2, 1, shade(c2, 0.4)); for (let i = x + 10; i < x + w - 6; i += 24) P(i, y + 14, 1, h - 20, shade(c, -0.25)); };
  D.register = (x, y, w, h, o, t) => { D.counter(x, y + 18, w, h - 18, o); const sx = x + w - 30; B(sx, y + 4, 22, 16, '#3B3556'); screenGlow(sx + 3, y + 6, 16, 8, o.c2 || '#6FE3C9', t); B(sx - 2, y + 14, 26, 6, '#5A5280'); P(x + 8, y + 12, 12, 6, OL); P(x + 9, y + 13, 10, 4, '#FFD27F'); };
  D.shelf = (x, y, w, h, o) => { const c = o.c || '#8E7AB8'; B(x, y, w, h, c); const rows = Math.max(3, Math.round(h / 26)); const rh = (h - 6) / rows;
    for (let i = 0; i < rows; i++) { const yy = y + 3 + i * rh; P(x + 3, yy, w - 6, rh - 3, shade(c, -0.45)); goods(x + 4, yy + 1, w - 8, rh - 4, (x * 7 + i * 13) | 0, i % 3 === 2 ? 'bottle' : 'box'); P(x + 2, yy + rh - 3, w - 4, 3, shade(c, 0.15)); P(x + 2, yy + rh - 3, w - 4, 1, OL); } };
  D.bookcase = (x, y, w, h, o) => { const c = o.c || '#8B5E3C'; B(x, y, w, h, c); const rows = Math.max(3, Math.round(h / 24)), rh = (h - 6) / rows;
    for (let i = 0; i < rows; i++) { const yy = y + 3 + i * rh; P(x + 3, yy, w - 6, rh - 3, shade(c, -0.5)); goods(x + 4, yy + 1, w - 8, rh - 4, (x * 5 + i * 17) | 0, 'book'); P(x + 2, yy + rh - 3, w - 4, 3, shade(c, 0.1)); } };
  D.case = (x, y, w, h, o, t) => { const c = o.c || '#C9D6E8', c2 = o.c2 || '#FFC46B'; B(x, y + h - 26, w, 26, shade(c, -0.35)); P(x + 1, y, w - 2, h - 26, OL); P(x + 2, y + 1, w - 4, h - 28, 'rgba(190,230,255,.22)');
    for (let i = 0; i < 2; i++) { const yy = y + 8 + i * ((h - 34) / 2); P(x + 3, yy + (h - 34) / 2 - 4, w - 6, 2, 'rgba(255,255,255,.4)'); for (let k = x + 8; k < x + w - 10; k += 14) { P(k, yy + (h - 34) / 2 - 12, 8, 8, OL); P(k + 1, yy + (h - 34) / 2 - 11, 6, 6, PAL[(k + i * 3) % PAL.length]); P(k + 2, yy + (h - 34) / 2 - 10, 2, 2, '#FFFFFF'); } }
    P(x + 4, y + 3, 2, h - 32, 'rgba(255,255,255,.45)'); P(x + 10, y + 3, 1, h - 40, 'rgba(255,255,255,.25)'); glow(x + w / 2, y + 6, 18, c2, 0.18 + 0.05 * Math.sin((t || 0) / 500)); };
  D.fridge = (x, y, w, h, o) => { const c = o.c || '#EEF2F8'; B(x, y, w, h, c); P(x + 2, y + h * 0.38, w - 4, 1, OL); P(x + w - 7, y + 8, 2, h * 0.24, '#8A90A8'); P(x + w - 7, y + h * 0.45, 2, h * 0.3, '#8A90A8');
    if (o.c2) { P(x + 4, y + h * 0.42, w - 14, h * 0.52, OL); P(x + 5, y + h * 0.42 + 1, w - 16, h * 0.52 - 2, 'rgba(160,220,255,.35)'); goods(x + 6, y + h * 0.5, w - 18, 10, x | 0, 'bottle'); goods(x + 6, y + h * 0.68, w - 18, 10, (x + 3) | 0, 'bottle'); }
    else { P(x + 6, y + 10, 4, 4, '#FF6FA8'); P(x + 12, y + 16, 4, 4, '#6FE3C9'); } };
  D.vending = (x, y, w, h, o, t) => { const c = o.c || '#E8506B'; B(x, y, w, h, c); P(x + 4, y + 6, w - 14, h * 0.58, OL); P(x + 5, y + 7, w - 16, h * 0.58 - 2, '#DCEBFF');
    for (let r = 0; r < 4; r++) for (let k = 0; k < 3; k++) { const xx = x + 7 + k * ((w - 20) / 3), yy = y + 9 + r * (h * 0.58 - 4) / 4; P(xx, yy, 5, 9, OL); P(xx + 1, yy + 1, 3, 7, PAL[(r * 3 + k) % PAL.length]); }
    P(x + w - 9, y + 8, 5, 18, OL); P(x + w - 8, y + 9, 3, 3, '#FFC46B'); P(x + w - 8, y + 14, 3, 3, '#6FE3C9'); P(x + 6, y + h - 22, w - 14, 10, OL); P(x + 7, y + h - 21, w - 16, 8, shade(c, -0.5)); glow(x + w / 2, y + h * 0.3, 26, '#DCEBFF', 0.12 + 0.04 * Math.sin((t || 0) / 300)); };
  D.atm = (x, y, w, h, o, t) => { const c = o.c || '#5A6B8C'; B(x, y, w, h, c); P(x + 2, y + 2, w - 4, 10, o.c2 || '#FFC46B'); text('ATM', x + (w - textW('ATM')) / 2, y + 4, OL); screenGlow(x + 5, y + 16, w - 10, 20, '#6FE3C9', t); B(x + 6, y + 40, w - 12, 18, shade(c, 0.25)); for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) P(x + 9 + k * ((w - 18) / 3), y + 43 + r * 5, 4, 3, '#EEF2F8'); P(x + 8, y + 64, w - 16, 3, OL); };
  D.kiosk = (x, y, w, h, o, t) => { const c = o.c || '#3FF6FF'; P(x + w / 2 - 3, y + 34, 6, h - 40, OL); P(x + w / 2 - 2, y + 34, 4, h - 41, '#5A5280'); B(x + 4, y + h - 8, w - 8, 8, '#3B3556'); B(x, y, w, 36, '#3B3556'); screenGlow(x + 3, y + 3, w - 6, 30, c, t, o.txt); glow(x + w / 2, y + 18, 24, c, 0.2); };
  D.arcade = (x, y, w, h, o, t) => { const c = o.c || '#7F5AF0'; B(x, y, w, h, c); P(x + 2, y + 2, w - 4, 10, OL); text(o.txt || 'PLAY', x + (w - textW(o.txt || 'PLAY')) / 2, y + 5, shade(o.c2 || '#FFC46B', 0.2)); P(x - 2, y + 40, w + 4, 6, OL); P(x - 1, y + 41, w + 2, 4, shade(c, -0.3));
    screenGlow(x + 5, y + 15, w - 10, 24, o.c2 || '#FF6FA8', t); const tt = Math.floor((t || 0) / 200); P(x + 8 + (tt % (w - 22)), y + 28, 3, 3, '#FFFFFF');
    P(x + 10, y + 36, 3, 4, OL); P(x + 9, y + 33, 5, 4, '#FF6FA8'); P(x + w - 16, y + 36, 4, 3, '#FFC46B'); P(x + w - 10, y + 36, 4, 3, '#6FE3C9'); P(x + 6, y + 56, w - 12, 30, shade(c, -0.25)); P(x + w / 2 - 4, y + 66, 8, 4, OL); glow(x + w / 2, y + 26, 30, o.c2 || '#FF6FA8', 0.25); };
  D.claw = (x, y, w, h, o, t) => { const c = o.c || '#FF8CC6'; B(x, y, w, 12, c); B(x, y + h - 40, w, 40, c); P(x + 1, y + 12, w - 2, h - 52, OL); P(x + 2, y + 12, w - 4, h - 52, 'rgba(200,235,255,.25)');
    const cx = x + w / 2 + Math.sin((t || 0) / 900) * (w / 2 - 10); P(cx, y + 12, 1, 14, '#C9CEDC'); P(cx - 4, y + 25, 9, 2, '#C9CEDC'); P(cx - 4, y + 26, 1, 5, '#C9CEDC'); P(cx + 4, y + 26, 1, 5, '#C9CEDC');
    for (let k = 0; k < 4; k++) { const px2 = x + 5 + k * ((w - 12) / 4); P(px2, y + h - 52, 9, 10, OL); P(px2 + 1, y + h - 51, 7, 9, PAL[k + 1]); P(px2 + 2, y + h - 49, 1, 1, OL); P(px2 + 5, y + h - 49, 1, 1, OL); }
    P(x + 2, y + 13, 2, h - 56, 'rgba(255,255,255,.45)'); text(o.txt || 'CLAW', x + (w - textW(o.txt || 'CLAW')) / 2, y + 4, '#FFFFFF'); P(x + w - 16, y + h - 30, 10, 12, OL); P(x + w - 15, y + h - 29, 8, 10, shade(c, -0.5)); P(x + 8, y + h - 30, 4, 8, '#FFC46B'); };
  D.booth = (x, y, w, h, o, t) => { const c = o.c || '#FF6FA8'; B(x, y, w, h, c); P(x + 2, y + 2, w - 4, 14, OL); text(o.txt || 'PHOTO', x + (w - textW(o.txt || 'PHOTO')) / 2, y + 6, o.c2 || '#FFE2AC'); P(x + 6, y + 22, w * 0.45, h - 28, OL); P(x + 7, y + 23, w * 0.45 - 2, h - 30, shade(c, -0.35));
    for (let i = 0; i < 6; i++) P(x + 7 + i * (w * 0.45 / 6), y + 23, 2, h - 30, shade(c, -0.15)); screenGlow(x + w * 0.58, y + 24, w * 0.34, 16, o.c2 || '#6FE3C9', t); P(x + w * 0.6, y + 46, w * 0.3, 4, OL); glow(x + w / 2, y + 10, 30, c, 0.22); };
  D.gate = (x, y, w, h, o, t) => { const c = o.c || '#C9CEDC'; for (const gx of [x, x + w - 16]) { B(gx, y + 8, 16, h - 8, c); P(gx + 3, y + 12, 10, 4, OL); P(gx + 4, y + 13, 8, 2, (Math.floor((t || 0) / 600) % 2) ? '#6FE3C9' : '#3FA9A0'); } P(x + 16, y + 22, w - 32, 4, OL); P(x + 16, y + 23, w - 32, 2, o.c2 || '#FF6FA8'); };
  D.table = (x, y, w, h, o) => { const c = o.c || '#C79A6B'; P(x, y, w, 6, OL); P(x + 1, y + 1, w - 2, 4, c); P(x + 1, y + 1, w - 2, 1, shade(c, 0.35)); legs(x + 2, y + 6, w - 4, h - 6, shade(c, -0.2)); if (o.c2) { P(x + w * 0.2, y - 4, 6, 4, OL); P(x + w * 0.2 + 1, y - 3, 4, 3, o.c2); P(x + w * 0.62, y - 5, 8, 5, OL); P(x + w * 0.62 + 1, y - 4, 6, 4, '#F4F1F8'); } };
  D.desk = (x, y, w, h, o, t) => { D.table(x, y + 14, w, h - 14, { c: o.c || '#8B6A52' }); B(x + w * 0.3, y - 20, w * 0.42, 26, '#2A2440'); screenGlow(x + w * 0.3 + 2, y - 18, w * 0.42 - 4, 18, o.c2 || '#7FA8FF', t, o.txt); P(x + w * 0.5 - 2, y + 6, 4, 8, OL); P(x + w * 0.28, y + 10, w * 0.34, 3, '#C9CEDC'); P(x + w * 0.7, y + 10, 5, 3, '#C9CEDC'); };
  D.chair = (x, y, w, h, o) => { const c = o.c || '#7F5AF0'; B(x + 2, y, w - 4, h * 0.5, c); B(x, y + h * 0.48, w, 6, shade(c, 0.1)); legs(x, y + h * 0.48 + 6, w, h * 0.52 - 6, OL); };
  D.stool = (x, y, w, h, o) => { const c = o.c || '#FF6FA8'; B(x, y, w, 6, c); P(x + w / 2 - 1, y + 6, 3, h - 9, OL); P(x + 2, y + h - 3, w - 4, 3, OL); };
  D.sofa = (x, y, w, h, o) => { const c = o.c || '#6C7FD8'; B(x, y, w, h * 0.6, c); B(x, y + h * 0.42, w, h * 0.42, shade(c, 0.08)); B(x - 4, y + h * 0.3, 12, h * 0.58, shade(c, -0.08)); B(x + w - 8, y + h * 0.3, 12, h * 0.58, shade(c, -0.08));
    if (o.c2) { B(x + 12, y + h * 0.22, 18, 12, o.c2); B(x + w - 30, y + h * 0.22, 18, 12, shade(o.c2, 0.2)); } P(x + 2, y + h - 4, 4, 4, OL); P(x + w - 6, y + h - 4, 4, 4, OL); };
  D.bench = (x, y, w, h, o) => { const c = o.c || '#B07A4A'; for (let i = 0; i < 3; i++) { P(x, y + i * 5, w, 4, OL); P(x + 1, y + i * 5 + 1, w - 2, 2, i === 2 ? shade(c, 0.1) : c); } P(x + 4, y + 15, 4, h - 15, OL); P(x + w - 8, y + 15, 4, h - 15, OL); P(x - 1, y + 13, w + 2, 3, OL); };
  D.bed = (x, y, w, h, o) => { const c = o.c || '#F4F1F8', c2 = o.c2 || '#9FB4FF'; B(x, y - 10, 10, h + 10, '#8B6A52'); B(x, y + 6, w, h - 10, c); B(x + 10, y + 12, w - 10, h - 16, c2); B(x + 12, y + 4, 22, 12, '#FFFFFF'); P(x + 2, y + h - 4, 4, 4, OL); P(x + w - 6, y + h - 4, 4, 4, OL); };
  D.piano = (x, y, w, h, o) => { const c = o.c || '#1F1A2E'; B(x, y, w, h - 10, c); P(x + 3, y + 18, w - 6, 8, '#F4F1F8'); for (let k = x + 5; k < x + w - 5; k += 5) P(k, y + 18, 3, 5, OL); P(x + 3, y + 18, w - 6, 1, OL); legs(x, y + h - 10, w, 10, OL); P(x + 6, y + 4, w * 0.4, 6, shade(c, 0.25)); };
  D.drum = (x, y, w, h, o) => { const c = o.c || '#E8506B'; B(x + w * 0.3, y + h * 0.35, w * 0.4, h * 0.65, c); P(x + w * 0.3 + 4, y + h * 0.55, w * 0.4 - 8, 6, '#F4F1F8'); B(x + 2, y + h * 0.42, w * 0.28, 14, shade(c, 0.1)); B(x + w * 0.7, y + h * 0.38, w * 0.28, 14, shade(c, 0.1));
    P(x + 4, y + 4, w * 0.3, 3, '#FFC46B'); P(x + w * 0.18, y + 7, 2, h * 0.36, OL); P(x + w * 0.66, y + 2, w * 0.3, 3, '#FFC46B'); P(x + w * 0.8, y + 5, 2, h * 0.34, OL); };
  D.guitar = (x, y, w, h, o) => { const c = o.c || '#E8963C'; P(x + w / 2 - 1, y, 3, h * 0.55, OL); P(x + w / 2, y + 1, 1, h * 0.55, '#C9A06B'); B(x + 1, y + h * 0.45, w - 2, h * 0.42, c); P(x + w / 2 - 2, y + h * 0.6, 4, 4, OL); P(x + 3, y + h - 6, w - 6, 6, OL); };
  D.mic = (x, y, w, h, o, t) => { P(x + w / 2 - 1, y + 10, 2, h - 14, OL); P(x + 1, y + h - 4, w - 2, 4, OL); B(x + w / 2 - 4, y, 8, 12, o.c || '#C9CEDC'); for (let j = y + 2; j < y + 10; j += 2) P(x + w / 2 - 3, j, 6, 1, '#8A90A8'); if (o.s) glow(x + w / 2, y + 4, 14, '#FF6FA8', 0.3); };
  D.speaker = (x, y, w, h, o, t) => { const c = o.c || '#2A2440'; B(x, y, w, h, c); const bump = o.s ? Math.round(Math.sin((t || 0) / 90)) : 0; for (const [cy, r] of [[y + h * 0.3, w * 0.22], [y + h * 0.68, w * 0.32 + bump]]) { G.fillStyle = OL; G.beginPath(); G.arc(x + w / 2, cy, r + 1, 0, 7); G.fill(); G.fillStyle = '#4A4466'; G.beginPath(); G.arc(x + w / 2, cy, r, 0, 7); G.fill(); P(x + w / 2 - 1, cy - 1, 2, 2, '#8A90A8'); } };
  D.stage = (x, y, w, h, o, t) => { const c = o.c || '#3B3556'; B(x, y, w, h, c); P(x + 1, y + 1, w - 2, 3, shade(o.c2 || '#FF6FA8', 0.1)); for (let k = x + 6; k < x + w - 6; k += 12) P(k, y + 8, 6, 2, ((k + Math.floor((t || 0) / 250)) % 24) < 12 ? (o.c2 || '#FF6FA8') : '#FFC46B'); };
  D.lightrig = (x, y, w, h, o, t) => { P(x + w / 2 - 1, y + 14, 3, h - 18, OL); P(x + 2, y + h - 4, w - 4, 4, OL); B(x + 3, y, w - 6, 16, '#2A2440'); P(x + 6, y + 3, w - 12, 10, o.s === 0 ? '#5A5280' : '#FFF4C8'); if (o.s !== 0) glow(x + w / 2, y + 8, 40, o.c || '#FFE2AC', 0.35); };
  D.camera = (x, y, w, h, o) => { P(x + w / 2 - 1, y + 18, 2, h - 18, OL); P(x + 2, y + h - 2, w - 4, 2, OL); P(x + w / 2 - 8, y + h - 10, 2, 10, OL); P(x + w / 2 + 6, y + h - 10, 2, 10, OL); B(x, y + 2, w - 4, 18, o.c || '#2A2440'); B(x + w - 8, y + 6, 8, 10, '#5A5280'); P(x + 4, y, 6, 3, OL); if (o.s) P(x + 3, y + 5, 2, 2, '#FF5A6E'); };
  D.rack = (x, y, w, h, o) => { P(x + 2, y, w - 4, 3, OL); P(x + 4, y, 2, h, OL); P(x + w - 6, y, 2, h, OL); P(x, y + h - 3, w, 3, OL); const r = rnd(x | 0);
    for (let k = x + 8; k < x + w - 10; k += 9) { const c = PAL[(r() * PAL.length) | 0], cl = 30 + ((r() * 18) | 0); P(k + 3, y + 3, 1, 3, OL); B(k, y + 6, 9, cl, o.c && r() < 0.3 ? o.c : c); } };
  D.mannequin = (x, y, w, h, o) => { const c = o.c || '#F4E9D8'; P(x + w / 2 - 4, y, 8, 8, OL); P(x + w / 2 - 3, y + 1, 6, 6, c); B(x + 2, y + 8, w - 4, h * 0.45, o.c2 || '#FF8CC6'); B(x + 4, y + 8 + h * 0.45, w - 8, h * 0.22, shade(o.c2 || '#FF8CC6', -0.15)); P(x + w / 2 - 1, y + h * 0.75, 2, h * 0.22, OL); P(x + 4, y + h - 3, w - 8, 3, OL); };
  D.mirror = (x, y, w, h, o) => { B(x, y, w, h - 4, o.c || '#C79A6B'); P(x + 4, y + 4, w - 8, h - 14, '#BFD8EE'); P(x + 6, y + 6, 3, h - 22, '#EAF5FF'); P(x + 12, y + 8, 2, h - 34, '#EAF5FF'); P(x + 4, y + h - 4, w - 8, 4, OL); };
  D.easel = (x, y, w, h, o) => { P(x + 6, y + 6, 2, h - 6, '#8B5E3C'); P(x + w - 8, y + 6, 2, h - 6, '#8B5E3C'); P(x + w / 2 - 1, y, 2, h, '#6B4A3A'); B(x + 2, y + 6, w - 4, h * 0.5, '#F8F4EA'); const c = o.c || '#7FA8FF'; P(x + 6, y + 12, w - 12, h * 0.18, shade(c, 0.4)); P(x + 6, y + 12 + h * 0.18, w - 12, h * 0.2, c); P(x + w * 0.55, y + 16, 6, 6, '#FFC46B'); P(x + 4, y + h * 0.58, w - 8, 3, OL); };
  D.plant = (x, y, w, h, o) => { const c = o.c || '#4FB477', pot = o.c2 || '#C86B4A'; B(x + 4, y + h * 0.62, w - 8, h * 0.38, pot); P(x + 3, y + h * 0.62, w - 6, 3, OL);
    for (const [dx, dy, r] of [[0.5, 0.25, 0.34], [0.28, 0.42, 0.26], [0.72, 0.4, 0.26], [0.5, 0.05, 0.2]]) { G.fillStyle = OL; G.beginPath(); G.arc(x + w * dx, y + h * dy + 6, w * r + 1, 0, 7); G.fill(); G.fillStyle = c; G.beginPath(); G.arc(x + w * dx, y + h * dy + 6, w * r, 0, 7); G.fill(); G.fillStyle = shade(c, 0.25); G.fillRect(x + w * dx - 2, y + h * dy + 2, 2, 2); }
    if (o.s >= 2) for (const [dx, dy] of [[0.3, 0.3], [0.65, 0.22], [0.5, 0.05]]) { P(x + w * dx - 1, y + h * dy + 2, 3, 3, OL); P(x + w * dx, y + h * dy + 3, 2, 2, o.s >= 3 ? '#FF8CC6' : '#FFE2AC'); } };
  D.tree = (x, y, w, h, o) => { const c = o.c || '#4FA36B'; P(x + w / 2 - 5, y + h * 0.55, 10, h * 0.45, OL); P(x + w / 2 - 4, y + h * 0.55, 8, h * 0.45 - 1, '#7A5238'); P(x + w / 2 - 3, y + h * 0.6, 2, h * 0.35, '#94684A');
    for (const [dx, dy, r] of [[0.5, 0.3, 0.42], [0.25, 0.45, 0.3], [0.75, 0.45, 0.3], [0.5, 0.12, 0.3]]) { G.fillStyle = OL; G.beginPath(); G.arc(x + w * dx, y + h * dy, w * r + 1, 0, 7); G.fill(); G.fillStyle = c; G.beginPath(); G.arc(x + w * dx, y + h * dy, w * r, 0, 7); G.fill(); }
    dither(x + w * 0.2, y + h * 0.1, w * 0.4, h * 0.2, shade(c, 0.3), 3); if (o.c2) for (let i = 0; i < 7; i++) P(x + 8 + ((i * 23) % (w - 14)), y + 10 + ((i * 17) % (h * 0.45)), 3, 3, o.c2); };
  D.flowers = (x, y, w, h, o) => { B(x, y + h * 0.5, w, h * 0.5, o.c2 || '#8B5E3C'); const r = rnd(x | 0); for (let k = x + 3; k < x + w - 4; k += 6) { const hh = 6 + ((r() * 8) | 0); P(k + 1, y + h * 0.5 - hh + 3, 1, hh, '#3F8A55'); P(k, y + h * 0.5 - hh, 3, 3, r() < 0.5 ? (o.c || '#FF8CC6') : PAL[(r() * 6) | 0]); } };
  D.tank = (x, y, w, h, o, t) => { const c = o.c || '#2E8FD0'; B(x, y + h - 18, w, 18, '#3B3556'); P(x, y, w, h - 18, OL); P(x + 1, y + 1, w - 2, h - 20, c); P(x + 1, y + 1, w - 2, 4, shade(c, 0.4)); P(x + 1, y + h - 26, w - 2, 6, '#E6D7A8');
    const tt = (t || 0) / 1000; const jelly = o.txt === 'JELLY';
    for (let i = 0; i < 5; i++) { const fx = x + 6 + (((tt * (8 + i * 3) + i * 37) % (w - 16)) + (w - 16)) % (w - 16), fy = y + 10 + i * ((h - 40) / 5) + Math.sin(tt * 2 + i) * 2;
      if (jelly) { P(fx, fy, 7, 4, '#FFD6F0'); P(fx + 1, fy + 4, 1, 4, '#FFD6F0'); P(fx + 3, fy + 4, 1, 5, '#FFD6F0'); P(fx + 5, fy + 4, 1, 4, '#FFD6F0'); glow(fx + 3, fy + 2, 8, '#FF8CC6', 0.25); }
      else { const fc = PAL[i % 6]; P(fx, fy, 6, 4, fc); P(fx - 2, fy + 1, 2, 2, shade(fc, -0.2)); P(fx + 4, fy + 1, 1, 1, OL); } }
    for (let k = 0; k < 3; k++) { const by = y + h - 28 - (((tt * 14 + k * 20) % (h - 30))); P(x + 12 + k * (w / 3), by, 2, 2, 'rgba(255,255,255,.6)'); }
    P(x + 8, y + h - 34, 3, 10, '#4FB477'); P(x + w - 18, y + h - 38, 4, 14, o.c2 || '#FF8C6B'); P(x + 3, y + 3, 2, h - 26, 'rgba(255,255,255,.35)'); };
  D.stove = (x, y, w, h, o, t) => { D.counter(x, y + 8, w, h - 8, { c: o.c || '#EEF2F8', c2: '#3B3556' }); for (const bx of [x + w * 0.25, x + w * 0.65]) { P(bx - 6, y + 8, 12, 3, OL); if (o.s) { P(bx - 4, y + 5, 8, 3, '#FF8C3C'); glow(bx, y + 8, 10, '#FF8C3C', 0.3 + 0.1 * Math.sin((t || 0) / 120)); } } B(x + w * 0.15, y - 6, w * 0.3, 10, '#8A90A8'); };
  D.oven = (x, y, w, h, o, t) => { const c = o.c || '#EEF2F8'; B(x, y, w, h, c); P(x + 4, y + 8, w - 8, h - 22, OL); P(x + 5, y + 9, w - 10, h - 24, o.s ? '#FF9C4A' : '#3B3556'); if (o.s) glow(x + w / 2, y + h / 2, 22, '#FF9C4A', 0.3); P(x + 6, y + 3, w - 12, 3, '#8A90A8'); P(x + 6, y + h - 10, w - 12, 2, OL); };
  D.sink = (x, y, w, h, o, t) => { D.counter(x, y + 10, w, h - 10, { c: o.c || '#C9D6E8', c2: '#EEF2F8' }); P(x + w * 0.2, y + 12, w * 0.6, 5, OL); P(x + w * 0.2 + 1, y + 13, w * 0.6 - 2, 3, '#8FBFD8'); P(x + w / 2 - 1, y - 2, 3, 12, OL); P(x + w / 2 - 1, y - 2, 8, 3, OL); if (o.s) for (let j = 0; j < 8; j += 2) P(x + w / 2 + 5, y + 2 + j + ((t / 80) | 0) % 2, 1, 1, '#BFE8FF'); };
  D.washer = (x, y, w, h, o, t) => { const c = o.c || '#EEF2F8'; B(x, y, w, h, c); P(x + 3, y + 3, w - 6, 8, shade(c, -0.12)); P(x + w - 10, y + 5, 4, 4, o.s ? '#6FE3C9' : '#8A90A8'); const r = Math.min(w, h - 14) * 0.36, cx = x + w / 2, cy = y + 14 + (h - 14) / 2;
    G.fillStyle = OL; G.beginPath(); G.arc(cx, cy, r + 2, 0, 7); G.fill(); G.fillStyle = o.s ? '#7FB8E8' : '#BFD8EE'; G.beginPath(); G.arc(cx, cy, r, 0, 7); G.fill(); if (o.s) { const a = (t || 0) / 160; P(cx + Math.cos(a) * r * 0.5 - 2, cy + Math.sin(a) * r * 0.5 - 2, 5, 4, '#FF8CC6'); P(cx + Math.cos(a + 3) * r * 0.5 - 2, cy + Math.sin(a + 3) * r * 0.5 - 2, 5, 4, '#FFC46B'); } P(cx - r * 0.5, cy - r * 0.5, 3, 3, 'rgba(255,255,255,.7)'); };
  D.locker = (x, y, w, h, o) => { const c = o.c || '#7F8FB8'; B(x, y, w, h, c); const cols = Math.max(2, Math.round(w / 20)), cw = (w - 4) / cols; for (let i = 0; i < cols; i++) { for (let j = 0; j < 3; j++) { const yy = y + 3 + j * ((h - 6) / 3); P(x + 2 + i * cw, yy, 1, (h - 6) / 3, OL); P(x + 2 + i * cw + 3, yy + 4, cw - 7, 1, shade(c, -0.25)); P(x + 2 + i * cw + 3, yy + 6, cw - 7, 1, shade(c, -0.25)); P(x + 2 + i * cw + cw - 5, yy + 14, 2, 4, '#3B3556'); } } for (let j = 1; j < 3; j++) P(x + 1, y + 3 + j * ((h - 6) / 3), w - 2, 1, OL); };
  D.crate = (x, y, w, h, o) => { const c = o.c || '#B07A4A'; B(x, y, w, h, c); P(x + 3, y + 3, w - 6, 1, shade(c, -0.3)); P(x + 3, y + h - 4, w - 6, 1, shade(c, -0.3)); for (let k = 0; k < w + h; k += 3) { const xx = x + 3 + k, yy = y + 3 + k * (h - 6) / (w - 6); if (xx < x + w - 3) P(xx, yy, 2, 2, shade(c, -0.25)); } if (o.c2) { P(x + 5, y + 6, w - 10, 7, '#F4E9D8'); text(o.txt || 'NEON', x + 7, y + 7, OL); } };
  D.cart = (x, y, w, h, o) => { const c = o.c || '#C9CEDC'; P(x + 4, y, w - 8, 2, OL); for (let k = x + 4; k < x + w - 4; k += 4) P(k, y, 1, h - 12, OL); P(x + 4, y + h - 14, w - 8, 2, OL); P(x, y - 4, 2, h - 8, OL); goods(x + 6, y + 4, w - 14, h - 20, x | 0, 'box'); for (const wx of [x + 8, x + w - 12]) { P(wx, y + h - 6, 6, 6, OL); P(wx + 2, y + h - 4, 2, 2, c); } };
  D.robot = (x, y, w, h, o, t) => { const c = o.c || '#C9D6E8'; P(x + w / 2 - 1, y, 2, 6, OL); P(x + w / 2 - 2, y - 2, 4, 3, o.c2 || '#FF6FA8'); B(x + 4, y + 6, w - 8, h * 0.34, c); P(x + 8, y + 12, w - 16, h * 0.2, '#2A2440'); const blink = Math.floor((t || 0) / 160) % 20 === 0; P(x + 11, y + 16, 4, blink ? 1 : 4, '#6FE3C9'); P(x + w - 15, y + 16, 4, blink ? 1 : 4, '#6FE3C9');
    B(x + 2, y + 8 + h * 0.34, w - 4, h * 0.36, shade(c, -0.1)); P(x + w / 2 - 4, y + 14 + h * 0.34, 8, 6, o.c2 || '#FF6FA8'); P(x + 6, y + h * 0.72 + 8, 6, h * 0.28 - 8, OL); P(x + w - 12, y + h * 0.72 + 8, 6, h * 0.28 - 8, OL); };
  D.server = (x, y, w, h, o, t) => { const c = o.c || '#2A2440'; B(x, y, w, h, c); const n = Math.floor((h - 6) / 12); for (let i = 0; i < n; i++) { const yy = y + 4 + i * 12; P(x + 3, yy, w - 6, 9, shade(c, 0.12)); for (let k = 0; k < 4; k++) P(x + 6 + k * 5, yy + 3, 2, 2, ((i * 7 + k * 3 + Math.floor((t || 0) / 180)) % 5) ? (o.c2 || '#6FE3C9') : '#2A2440'); P(x + w - 14, yy + 3, 8, 3, OL); } };
  D.telescope = (x, y, w, h, o) => { const c = o.c || '#C9CEDC'; P(x + w / 2 - 1, y + h * 0.4, 2, h * 0.6, OL); P(x + 4, y + h - 2, w - 8, 2, OL); P(x + w / 2 - 8, y + h - 12, 2, 12, OL); P(x + w / 2 + 6, y + h - 12, 2, 12, OL);
    G.save(); G.translate(x + w / 2, y + h * 0.4); G.rotate(-0.5); P(-14, -5, 30, 10, OL); P(-13, -4, 28, 8, c); P(-13, -4, 28, 2, shade(c, 0.4)); P(14, -6, 4, 12, OL); P(-16, -3, 3, 6, '#3B3556'); G.restore(); };
  D.lamp = (x, y, w, h, o, t) => { const c = o.c || '#3B3556'; P(x + w / 2 - 2, y + 10, 4, h - 10, OL); P(x + w / 2 - 1, y + 10, 2, h - 11, c); P(x + 1, y + h - 6, w - 2, 6, OL); B(x, y, w, 12, c); const on = o.s !== 0; P(x + 3, y + 8, w - 6, 4, on ? '#FFF1B8' : '#5A5280'); if (on) glow(x + w / 2, y + 12, 46, o.c2 || '#FFE2AC', 0.3); };
  D.fountain = (x, y, w, h, o, t) => { const c = o.c || '#C9D6E8'; B(x, y + h - 22, w, 22, c); P(x + 4, y + h - 20, w - 8, 6, '#6FB8E8'); B(x + w / 2 - 10, y + h - 40, 20, 20, shade(c, -0.1)); B(x + w / 2 - 20, y + h - 46, 40, 8, c);
    const k = (t || 0) / 120; for (let i = 0; i < 9; i++) { const a = (i / 8) * Math.PI, sp = ((k + i * 1.7) % 10) / 10, px2 = x + w / 2 + Math.cos(a) * 26 * sp, py = y + h - 50 - Math.sin(sp * Math.PI) * (h - 30) * 0.6; P(px2, py, 2, 2, '#BFE8FF'); } P(x + w / 2 - 1, y + 4, 2, h - 52, 'rgba(191,232,255,.7)'); };
  D.statue = (x, y, w, h, o) => { const c = o.c || '#C9CEDC'; B(x, y + h - 30, w, 30, shade(c, -0.15)); P(x + 4, y + h - 22, w - 8, 2, shade(c, -0.35)); B(x + w / 2 - 8, y + 6, 16, h - 36, c); P(x + w / 2 - 6, y, 12, 10, OL); P(x + w / 2 - 5, y + 1, 10, 8, c); P(x + w / 2 - 14, y + 18, 8, 4, c); P(x + w / 2 + 6, y + 14, 10, 4, c); dither(x + w / 2 - 7, y + 8, 6, h - 40, shade(c, 0.3), 3); };
  D.board = (x, y, w, h, o) => { const c = o.c || '#B07A4A'; P(x + 6, y + h * 0.6, 3, h * 0.4, OL); P(x + w - 9, y + h * 0.6, 3, h * 0.4, OL); B(x, y, w, h * 0.66, c); P(x + 4, y + 4, w - 8, h * 0.66 - 8, o.c2 || '#D8B888'); const r = rnd(x | 0);
    for (let i = 0; i < 5; i++) { const nx = x + 6 + r() * (w - 22), ny = y + 6 + r() * (h * 0.66 - 24); P(nx, ny, 14, 12, '#F8F4EA'); P(nx + 2, ny + 4, 10, 1, '#8A90A8'); P(nx + 2, ny + 7, 7, 1, '#8A90A8'); P(nx + 6, ny - 1, 2, 2, PAL[i]); } };
  D.umbrella = (x, y, w, h, o) => { const c = o.c || '#FF6FA8', c2 = o.c2 || '#F4F1F8'; P(x + w / 2 - 1, y + 10, 2, h - 10, OL); if (o.s === 0) { B(x + w / 2 - 5, y + 6, 10, h * 0.5, c); return; } for (let i = 0; i < w; i += 2) { const hh = 16 - Math.abs(i - w / 2) / (w / 2) * 10; P(x + i, y + 16 - hh, 2, hh + 2, Math.floor(i / 10) % 2 ? c : c2); } P(x, y + 16, w, 2, OL); P(x + w / 2 - 1, y, 2, 6, OL); };
  D.swing = (x, y, w, h, o, t) => { P(x, y, w, 4, OL); P(x + 2, y, 3, h, OL); P(x + w - 5, y, 3, h, OL); P(x + 2, y + 1, w - 4, 2, o.c || '#E8506B'); const sw = o.s ? Math.sin((t || 0) / 400) * 8 : 0; for (const sx of [x + w * 0.3, x + w * 0.62]) { P(sx, y + 4, 1, h * 0.6, '#8A90A8'); P(sx + 8, y + 4, 1, h * 0.6, '#8A90A8'); B(sx - 2 + sw, y + h * 0.62, 13, 5, o.c2 || '#FFC46B'); } };
  D.slide = (x, y, w, h, o) => { const c = o.c || '#FFC46B'; P(x + 6, y, 3, h, OL); P(x + 22, y, 3, h, OL); for (let j = y + 10; j < y + h; j += 10) P(x + 6, j, 19, 2, OL); B(x + 4, y - 2, 24, 6, o.c2 || '#E8506B');
    for (let i = 0; i < w - 26; i++) { const yy = y + 4 + (i / (w - 26)) * (h - 14); P(x + 26 + i, yy, 1, 7, i % 6 < 1 ? OL : c); P(x + 26 + i, yy - 1, 1, 1, OL); P(x + 26 + i, yy + 7, 1, 1, OL); } };
  D.boat = (x, y, w, h, o) => { const c = o.c || '#F4F1F8', c2 = o.c2 || '#2E8FD0'; G.fillStyle = OL; G.beginPath(); G.moveTo(x, y + h * 0.45); G.lineTo(x + w, y + h * 0.45); G.lineTo(x + w * 0.88, y + h); G.lineTo(x + w * 0.1, y + h); G.closePath(); G.fill();
    G.fillStyle = c; G.beginPath(); G.moveTo(x + 2, y + h * 0.45 + 1); G.lineTo(x + w - 2, y + h * 0.45 + 1); G.lineTo(x + w * 0.88 - 1, y + h - 1); G.lineTo(x + w * 0.1 + 1, y + h - 1); G.closePath(); G.fill(); P(x + w * 0.08, y + h * 0.62, w * 0.84, 3, c2); B(x + w * 0.3, y, w * 0.34, h * 0.45 + 1, shade(c, -0.08)); for (let k = 0; k < 3; k++) P(x + w * 0.33 + k * w * 0.1, y + 5, w * 0.06, 6, '#7FB8E8'); };

  /* 大型地標：摩天輪、旋轉木馬、燈塔、鐘樓、郵筒、貨櫃、沙堡 */
  D.ferris = (x, y, w, h, o, t) => { const c = o.c || '#E8E0F0', c2 = o.c2 || '#F0C040', cx = x + w / 2, r = Math.min(w / 2 - 6, (h - 30) / 2), cy = y + r + 6;
    G.strokeStyle = OL; G.lineWidth = 3; G.beginPath(); G.moveTo(cx, cy); G.lineTo(x + 8, y + h); G.moveTo(cx, cy); G.lineTo(x + w - 8, y + h); G.stroke(); G.strokeStyle = shade(c, -0.2); G.lineWidth = 1; G.stroke();
    G.strokeStyle = OL; G.lineWidth = 3; G.beginPath(); G.arc(cx, cy, r, 0, 7); G.stroke(); G.strokeStyle = c; G.lineWidth = 1.5; G.beginPath(); G.arc(cx, cy, r, 0, 7); G.stroke();
    const rot = (t || 0) / 9000, n = 10; G.strokeStyle = shade(c, -0.1); G.lineWidth = 1;
    for (let i = 0; i < n; i++) { const a = rot + i / n * Math.PI * 2; G.beginPath(); G.moveTo(cx, cy); G.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); G.stroke(); }
    for (let i = 0; i < n; i++) { const a = rot + i / n * Math.PI * 2, px2 = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r; P(px2 - 5, py, 10, 9, OL); P(px2 - 4, py + 1, 8, 7, PAL[i % PAL.length]); P(px2 - 3, py + 2, 6, 2, '#DCF0FF'); }
    P(cx - 4, cy - 4, 8, 8, OL); P(cx - 3, cy - 3, 6, 6, c2); B(x + w / 2 - 24, y + h - 14, 48, 14, shade(c, -0.25)); glow(cx, cy, r * 0.9, c2, 0.12); };
  D.carousel = (x, y, w, h, o, t) => { const c = o.c || '#F0C040', c2 = o.c2 || '#E86A8A';
    G.fillStyle = OL; G.beginPath(); G.moveTo(x - 2, y + 30); G.lineTo(x + w / 2, y); G.lineTo(x + w + 2, y + 30); G.closePath(); G.fill();
    for (let i = 0; i < 8; i++) { G.fillStyle = i % 2 ? c : c2; G.beginPath(); G.moveTo(x + w / 2, y + 3); G.lineTo(x + i * w / 8, y + 28); G.lineTo(x + (i + 1) * w / 8, y + 28); G.closePath(); G.fill(); }
    P(x - 2, y + 28, w + 4, 6, OL); for (let i = 0; i < w; i += 8) P(x + i, y + 29, 5, 4, i % 16 ? '#FFF1B8' : c2); P(x + w / 2 - 1, y - 4, 2, 6, OL);
    const sp = (t || 0) / 700; for (let i = 0; i < 4; i++) { const px2 = x + 10 + i * (w - 20) / 3.2, bob = Math.sin(sp + i * 1.6) * 5; P(px2 + 6, y + 34, 2, h - 52, '#C9CEDC'); B(px2 - 2, y + 56 + bob, 20, 12, PAL[(i + 2) % PAL.length]); P(px2 + 14, y + 50 + bob, 6, 8, OL); P(px2 + 15, y + 51 + bob, 4, 6, PAL[(i + 2) % PAL.length]); P(px2, y + 68 + bob, 2, 6, OL); P(px2 + 14, y + 68 + bob, 2, 6, OL); }
    B(x, y + h - 18, w, 18, shade(c2, -0.2)); for (let i = 6; i < w - 4; i += 14) P(x + i, y + h - 12, 6, 4, '#FFF1B8'); glow(x + w / 2, y + 30, w * 0.6, '#FFE2AC', 0.12); };
  D.lighthouse = (x, y, w, h, o, t) => { const c = o.c || '#F0F0EA', c2 = o.c2 || '#C84A3A', top = y + 34;
    G.fillStyle = OL; G.beginPath(); G.moveTo(x + w * 0.22 - 1, top); G.lineTo(x + w * 0.78 + 1, top); G.lineTo(x + w * 0.92 + 1, y + h); G.lineTo(x + w * 0.08 - 1, y + h); G.closePath(); G.fill();
    const bands = 5; for (let i = 0; i < bands; i++) { const y0 = top + 1 + i * (h - 35) / bands, y1 = top + 1 + (i + 1) * (h - 35) / bands, k0 = (y0 - top) / (h - 34), k1 = (y1 - top) / (h - 34);
      G.fillStyle = i % 2 ? c2 : c; G.beginPath(); G.moveTo(x + w * (0.22 - 0.14 * k0) + 1, y0); G.lineTo(x + w * (0.78 + 0.14 * k0) - 1, y0); G.lineTo(x + w * (0.78 + 0.14 * k1) - 1, y1); G.lineTo(x + w * (0.22 - 0.14 * k1) + 1, y1); G.closePath(); G.fill(); }
    P(x + w * 0.42, top + 30, 6, 10, OL); P(x + w * 0.45, top + 80, 5, 9, OL); P(x + w / 2 - 6, y + h - 20, 12, 20, OL);
    P(x + w * 0.16, top - 4, w * 0.68, 5, OL); B(x + w * 0.26, y + 10, w * 0.48, 22, '#3B3556'); const on = o.s !== 0; P(x + w * 0.3, y + 14, w * 0.4, 14, on ? '#FFF1B8' : '#5A5280');
    G.fillStyle = OL; G.beginPath(); G.moveTo(x + w * 0.2, y + 11); G.lineTo(x + w / 2, y - 2); G.lineTo(x + w * 0.8, y + 11); G.closePath(); G.fill(); P(x + w / 2 - 1, y - 6, 2, 5, OL);
    if (on) { glow(x + w / 2, y + 21, 40, '#FFE2AC', 0.4); const a = Math.sin((t || 0) / 1300); G.save(); G.globalCompositeOperation = 'lighter'; G.fillStyle = 'rgba(255,241,184,.14)'; G.beginPath(); G.moveTo(x + w / 2, y + 21); G.lineTo(x + w / 2 + a * 220, y - 10); G.lineTo(x + w / 2 + a * 220, y + 50); G.closePath(); G.fill(); G.restore(); } };
  D.clocktower = (x, y, w, h, o, t, env) => { const c = o.c || '#9A4A3A', c2 = o.c2 || '#E8D8A8'; B(x + 4, y + 40, w - 8, h - 40, c); for (let j = y + 46; j < y + h; j += 6) P(x + 5, j, w - 10, 1, shade(c, -0.18));
    G.fillStyle = OL; G.beginPath(); G.moveTo(x - 2, y + 42); G.lineTo(x + w / 2, y); G.lineTo(x + w + 2, y + 42); G.closePath(); G.fill(); G.fillStyle = shade(c, -0.35); G.beginPath(); G.moveTo(x + 2, y + 40); G.lineTo(x + w / 2, y + 4); G.lineTo(x + w - 2, y + 40); G.closePath(); G.fill();
    D.clock(x + w / 2 - 17, y + 50, 34, 34, { c: c2 }, t, env); P(x + w / 2 - 8, y + 98, 16, 22, OL); P(x + w / 2 - 7, y + 99, 14, 21, '#3B3556'); P(x + w / 2 - 4, y + 104, 8, 8, '#B8904A');
    for (const wy of [y + 132, y + 162]) { P(x + 12, wy, 10, 16, OL); P(x + 13, wy + 1, 8, 14, '#FFE2AC'); P(x + w - 22, wy, 10, 16, OL); P(x + w - 21, wy + 1, 8, 14, '#FFE2AC'); } P(x + w / 2 - 10, y + h - 26, 20, 26, OL); P(x + w / 2 - 9, y + h - 25, 18, 25, shade(c, -0.45)); };
  D.mailbox = (x, y, w, h, o) => { const c = o.c || '#C8102E'; P(x + w / 2 - 3, y + h * 0.55, 6, h * 0.45, OL); B(x, y, w, h * 0.6, c); G.fillStyle = OL; G.beginPath(); G.arc(x + w / 2, y + 4, w / 2, Math.PI, 0); G.fill(); G.fillStyle = c; G.beginPath(); G.arc(x + w / 2, y + 4, w / 2 - 1, Math.PI, 0); G.fill(); P(x + 4, y + 12, w - 8, 3, OL); P(x + 5, y + 20, w - 10, 6, o.c2 || '#E8D8B0'); };
  D.container = (x, y, w, h, o) => { const c = o.c || '#3A6A9A'; B(x, y, w, h, c); for (let i = x + 6; i < x + w - 4; i += 7) { P(i, y + 4, 3, h - 8, shade(c, 0.12)); P(i + 3, y + 4, 1, h - 8, shade(c, -0.25)); } P(x + w - 26, y + 8, 2, h - 16, OL); P(x + w - 14, y + 8, 2, h - 16, OL);
    if (o.c2) dither(x + 10, y + h * 0.35, w * 0.4, h * 0.3, o.c2, 3); P(x, y, w, 3, OL); P(x, y + h - 3, w, 3, OL); };
  D.sandcastle = (x, y, w, h, o) => { const c = o.c || '#D8C090'; B(x, y + h * 0.4, w, h * 0.6, c); B(x + 4, y + h * 0.1, w * 0.3, h * 0.4, c); B(x + w * 0.62, y + h * 0.15, w * 0.3, h * 0.35, c); for (let i = x + 2; i < x + w - 2; i += 6) P(i, y + h * 0.4 - 3, 3, 3, OL); P(x + w / 2 - 3, y + h - 10, 6, 10, shade(c, -0.4)); if (o.s >= 1) { P(x + 10, y - 4, 1, h * 0.14 + 4, OL); P(x + 11, y - 4, 7, 5, '#E8506B'); } dither(x + 2, y + h * 0.5, w - 4, h * 0.4, shade(c, -0.15), 3); };
  /* 牆面 */
  D.screen = (x, y, w, h, o, t) => { B(x - 2, y - 2, w + 4, h + 4, '#2A2440'); screenGlow(x, y, w, h, o.c || '#3FF6FF', t, o.txt); glow(x + w / 2, y + h / 2, w * 0.6, o.c || '#3FF6FF', 0.12); };
  D.poster = (x, y, w, h, o) => { const c = o.c || '#FF6FA8'; P(x, y, w, h, OL); P(x + 1, y + 1, w - 2, h - 2, c); P(x + 3, y + 3, w - 6, h * 0.5, shade(c, 0.35)); G.fillStyle = shade(o.c2 || '#7F5AF0', 0); G.beginPath(); G.arc(x + w / 2, y + h * 0.32, w * 0.2, 0, 7); G.fill(); P(x + 4, y + h * 0.66, w - 8, 2, '#FFFFFF'); P(x + 4, y + h * 0.66 + 4, w * 0.5, 2, '#FFFFFF'); P(x + w / 2 - 1, y - 2, 2, 3, '#C9CEDC'); };
  D.window = (x, y, w, h, o, t, env) => { B(x - 3, y - 3, w + 6, h + 6, o.c || '#EDE7DC'); if (env && env.sky) env.sky(G, x, y, w, h); else { P(x, y, w, h, '#9FD0F0'); } P(x + w / 2 - 1, y, 3, h, o.c || '#EDE7DC'); P(x, y + h / 2 - 1, w, 3, o.c || '#EDE7DC'); P(x + 4, y + 4, 4, h * 0.3, 'rgba(255,255,255,.35)'); };
  D.wshelf = (x, y, w, h, o) => { P(x, y + h - 5, w, 5, OL); P(x + 1, y + h - 4, w - 2, 3, o.c || '#C79A6B'); P(x + 4, y + h, 3, 6, OL); P(x + w - 7, y + h, 3, 6, OL); goods(x + 3, y, w - 6, h - 5, (x * 3) | 0, (x | 0) % 2 ? 'bottle' : 'box'); };
  D.clock = (x, y, w, h, o, t, env) => { const cx = x + w / 2, cy = y + h / 2, r = Math.min(w, h) / 2; G.fillStyle = OL; G.beginPath(); G.arc(cx, cy, r, 0, 7); G.fill(); G.fillStyle = o.c || '#F8F4EA'; G.beginPath(); G.arc(cx, cy, r - 2, 0, 7); G.fill(); const m = env && env.min != null ? env.min : 600;
    G.strokeStyle = OL; G.lineWidth = 1.5; G.beginPath(); G.moveTo(cx, cy); G.lineTo(cx + Math.sin(m / 720 * Math.PI * 2) * r * 0.45, cy - Math.cos(m / 720 * Math.PI * 2) * r * 0.45); G.moveTo(cx, cy); G.lineTo(cx + Math.sin((m % 60) / 60 * Math.PI * 2) * r * 0.75, cy - Math.cos((m % 60) / 60 * Math.PI * 2) * r * 0.75); G.stroke(); };
  D.neon = (x, y, w, h, o, t) => { const c = o.c || '#FF5CA8', s = o.txt || 'OPEN', flick = (Math.floor((t || 0) / 90) % 47) === 0 && o.s !== 1; P(x, y, w, h, '#14102A'); P(x + 1, y + 1, w - 2, h - 2, '#1E1838'); const sc = textW(s, 2) <= w - 8 && h >= 16 ? 2 : 1, tw = textW(s, sc);
    if (!flick && o.s !== 0) glow(x + w / 2, y + h / 2, w * 0.55, c, 0.3); text(s, x + (w - tw) / 2, y + (h - 5 * sc) / 2, flick || o.s === 0 ? shade(c, -0.55) : shade(c, 0.35), sc); };
  D.painting = (x, y, w, h, o) => { B(x, y, w, h, o.c2 || '#C79A6B'); const c = o.c || '#7FA8FF'; P(x + 4, y + 4, w - 8, (h - 8) * 0.55, shade(c, 0.45)); P(x + 4, y + 4 + (h - 8) * 0.55, w - 8, (h - 8) * 0.45, c); G.fillStyle = '#FFE2AC'; G.beginPath(); G.arc(x + w * 0.7, y + h * 0.35, 4, 0, 7); G.fill(); G.fillStyle = shade(c, -0.3); G.beginPath(); G.moveTo(x + 4, y + h - 4); G.lineTo(x + w * 0.35, y + h * 0.42); G.lineTo(x + w * 0.6, y + h - 4); G.fill(); };
  D.map = (x, y, w, h, o) => { B(x, y, w, h, '#F4E9D8'); const c = o.c || '#7FA8FF'; P(x + 3, y + 3, w - 6, h - 6, '#E6F0E0'); P(x + 3, y + h * 0.6, w - 6, h * 0.4 - 3, shade(c, 0.4)); const r = rnd(x | 0); for (let i = 0; i < 4; i++) P(x + 6 + r() * (w - 16), y + 6 + r() * (h * 0.5), 8, 6, PAL[i]); P(x + 4, y + h * 0.45, w - 8, 2, '#C86B4A'); P(x + w * 0.5, y + 4, 2, h - 8, '#C86B4A'); P(x + w * 0.62, y + h * 0.3, 3, 3, '#E8506B'); };
  D.menu = (x, y, w, h, o, t) => { B(x, y, w, h, '#2A2440'); P(x + 3, y + 3, w - 6, h - 6, o.c || '#3B4A3A'); if (o.txt) text(o.txt, x + 5, y + 5, '#FFE2AC'); for (let i = 0; i < 4; i++) { P(x + 6, y + 14 + i * 7, w * 0.45, 2, '#F4F1F8'); P(x + w - 16, y + 14 + i * 7, 8, 2, '#FFC46B'); } };

  /* 清潔度低：髒污斑點 */
  function grime(x, y, w, h, dirt) { if (!(dirt > 30)) return; const n = Math.round((dirt - 30) / 10) + 1, r = rnd((x * 13 + y) | 0); for (let i = 0; i < n; i++) dither(x + r() * (w - 8), y + r() * (h - 6), 6 + r() * 6, 3 + r() * 3, 'rgba(90,70,50,.55)', 2); }

  window.NEON_SPR = {
    FLOOR, WALL, shade, mix, text, textW,
    size: k => (FLOOR[k] ? [FLOOR[k][0], FLOOR[k][1], null] : WALL[k] ? WALL[k].slice() : [40, 40, null]),
    wall: k => !!WALL[k],
    draw(g, k, x, y, w, h, o, t, env) { G = g; const f = D[k]; if (!f) { B(x, y, w, h, o.c || '#8A90A8'); return; } f(x, y, w, h, o || {}, t || 0, env); if (o && o.dirt != null) grime(x, y, w, h, o.dirt); },
    prim: { P: (g, ...a) => { G = g; P(...a); }, B: (g, ...a) => { G = g; B(...a); }, dither: (g, ...a) => { G = g; dither(...a); }, glow: (g, ...a) => { G = g; glow(...a); }, text: (g, ...a) => { G = g; return text(...a); } }
  };
})();

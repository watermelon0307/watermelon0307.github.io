/* WARMTH 3D SPACE · 程序化貼圖（第二輪精緻化）：壁紙花紋、地毯、畫作、木地板、珍珠母貝…全部用 canvas 畫，不載入外部資源。
   每個函式回傳 THREE.CanvasTexture（sRGB、可平鋪、異向性依畫質）；tex 的 bump 用同一張灰階圖當凹凸，讓近看也有層次。 */
const TAU = Math.PI * 2;
export function mk(T, W3D, w, h, draw, o = {}) {
  // o.k：解析度倍率（畫法、構圖完全不變，只是畫在比較小的畫布上）
  const k = o.k > 0 && o.k < 1 ? o.k : 1, c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const g = c.getContext('2d'); if (k !== 1) g.scale(c.width / w, c.height / h); draw(g, w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = o.linear ? T.NoColorSpace : T.SRGBColorSpace; t.wrapS = t.wrapT = o.clamp ? T.ClampToEdgeWrapping : T.RepeatWrapping;
  t.anisotropy = Math.min(16, (W3D && W3D.Q && W3D.Q.anisotropy) || 8); t.needsUpdate = true; if (o.repeat) t.repeat.set(o.repeat[0], o.repeat[1]); return t;
}
// 預設 1024 的大貼圖依 3D 畫質決定解析度：high 全部原尺寸；mid 顏色原尺寸、凹凸／粗糙度一半；low 全部一半。
// 呼叫的人自己指定了尺寸（size／w）就照原樣。回傳 { map, aux } 兩個倍率
function texK(W3D, opts) {
  if (opts && (opts.size != null || opts.w != null || opts.h != null)) return { map: 1, aux: 1 };
  const t = W3D && W3D.Q && W3D.Q.tier;
  return t === 'low' ? { map: 0.5, aux: 0.5 } : t === 'mid' ? { map: 1, aux: 0.5 } : { map: 1, aux: 1 };
}
export const rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

/** 大馬士革壁紙（灰階，乘上材質顏色後就是酒紅／墨綠…；半滴排列可無縫平鋪）。 */
export function damask(T, W3D, { size = 512, base = 0.8, hi = 1.0, lo = 0.4 } = {}) {
  const gray = (v) => { const n = Math.round(255 * v); return `rgb(${n},${n},${n})`; };
  const draw = (g, w, h, mono) => {
    g.fillStyle = gray(base); g.fillRect(0, 0, w, h);
    const motif = (x, y, s) => {
      g.save(); g.translate(x, y);
      g.fillStyle = gray(hi);
      g.beginPath(); g.moveTo(0, -s); g.bezierCurveTo(s * 0.62, -s * 0.5, s * 0.48, -s * 0.05, 0, s * 0.22); g.bezierCurveTo(-s * 0.48, -s * 0.05, -s * 0.62, -s * 0.5, 0, -s); g.fill();
      g.fillStyle = gray(lo); g.beginPath(); g.moveTo(0, -s * 0.78); g.bezierCurveTo(s * 0.32, -s * 0.46, s * 0.26, -s * 0.12, 0, s * 0.06); g.bezierCurveTo(-s * 0.26, -s * 0.12, -s * 0.32, -s * 0.46, 0, -s * 0.78); g.fill();
      g.fillStyle = gray(hi); g.beginPath(); g.arc(0, -s * 0.42, s * 0.08, 0, TAU); g.fill();
      for (const k of [-1, 1]) { g.fillStyle = gray(hi); g.beginPath(); g.moveTo(0, s * 0.22); g.bezierCurveTo(k * s * 0.78, s * 0.16, k * s * 0.82, s * 0.8, k * s * 0.1, s * 0.98); g.bezierCurveTo(k * s * 0.36, s * 0.62, k * s * 0.16, s * 0.42, 0, s * 0.22); g.fill();
        g.fillStyle = gray(lo); g.beginPath(); g.moveTo(k * s * 0.08, s * 0.34); g.bezierCurveTo(k * s * 0.5, s * 0.34, k * s * 0.52, s * 0.66, k * s * 0.1, s * 0.82); g.bezierCurveTo(k * s * 0.22, s * 0.62, k * s * 0.14, s * 0.5, k * s * 0.08, s * 0.34); g.fill(); }
      g.restore();
    };
    const s = w * 0.27;
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]]) for (const [ex, ey] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) motif((dx + ex) * w, (dy + ey) * h + (dx === 0.5 ? 0 : 0), s);
    // 細線菱格
    g.strokeStyle = gray(lo + 0.08); g.lineWidth = 1.4;
    for (const [cx, cy] of [[0.5, 0.0], [0.5, 1.0], [0.0, 0.5], [1.0, 0.5]]) { g.beginPath(); g.moveTo(cx * w, cy * h - h * 0.5); g.lineTo(cx * w + w * 0.5, cy * h); g.lineTo(cx * w, cy * h + h * 0.5); g.lineTo(cx * w - w * 0.5, cy * h); g.closePath(); g.stroke(); }
    // 細緻織紋
    g.globalAlpha = 0.06; g.fillStyle = '#000'; for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1); g.globalAlpha = 1;
  };
  const map = mk(T, W3D, size, size, draw); const bm = mk(T, W3D, size, size, (g, w, h) => { draw(g, w, h); }, { linear: true });
  return { map, bump: bm };
}

/** 地毯（不平鋪）：深酒紅底、象牙＋金繡邊、中央菱形徽章與四角花飾。 */
export function rugRose(T, W3D, { w = 1024, h = 720, base = '#5a0f24', mid = '#7a1a34', gold = '#d6ad52', ivory = '#ecdcc0' } = {}) {
  const K = texK(W3D, arguments[2]);
  return mk(T, W3D, w, h, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const frame = (inset, lw, col) => { g.strokeStyle = col; g.lineWidth = lw; g.strokeRect(inset, inset, w - 2 * inset, h - 2 * inset); };
    frame(14, 10, ivory); frame(34, 3, gold); frame(46, 14, mid); frame(70, 3, gold); frame(80, 2, ivory);
    // 邊帶花紋
    g.fillStyle = gold; for (let x = 100; x < w - 90; x += 38) { for (const y of [58, h - 58]) { g.beginPath(); g.moveTo(x, y - 8); g.lineTo(x + 8, y); g.lineTo(x, y + 8); g.lineTo(x - 8, y); g.fill(); } }
    for (let y = 100; y < h - 90; y += 38) for (const x of [58, w - 58]) { g.beginPath(); g.moveTo(x, y - 8); g.lineTo(x + 8, y); g.lineTo(x, y + 8); g.lineTo(x - 8, y); g.fill(); }
    // 地紋：小花
    const r = rng(5); g.globalAlpha = 0.35; for (let i = 0; i < 260; i++) { const x = 110 + r() * (w - 220), y = 110 + r() * (h - 220); g.fillStyle = r() > 0.5 ? mid : '#8a2a44'; g.beginPath(); g.arc(x, y, 4 + r() * 5, 0, TAU); g.fill(); } g.globalAlpha = 1;
    // 中央菱形徽章
    const cx = w / 2, cy = h / 2;
    const lozenge = (rx, ry, fill, stroke, lw) => { g.beginPath(); g.moveTo(cx - rx, cy); g.lineTo(cx, cy - ry); g.lineTo(cx + rx, cy); g.lineTo(cx, cy + ry); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); } };
    lozenge(330, 220, '#3a0a18', gold, 6); lozenge(290, 190, null, ivory, 3); lozenge(250, 160, '#6a1630', gold, 3);
    g.save(); g.translate(cx, cy); for (let k = 0; k < 12; k++) { g.rotate(TAU / 12); g.fillStyle = k % 2 ? gold : ivory; g.beginPath(); g.ellipse(0, -78, 15, 52, 0, 0, TAU); g.fill(); } g.fillStyle = '#3a0a18'; g.beginPath(); g.arc(0, 0, 34, 0, TAU); g.fill(); g.fillStyle = gold; g.beginPath(); g.arc(0, 0, 18, 0, TAU); g.fill(); g.restore();
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { g.save(); g.translate(cx + sx * 410, cy + sy * 250); g.fillStyle = gold; for (let k = 0; k < 8; k++) { g.rotate(TAU / 8); g.beginPath(); g.ellipse(0, -20, 6, 16, 0, 0, TAU); g.fill(); } g.restore(); }
    // 織物細紋與磨損
    g.globalAlpha = 0.07; g.fillStyle = '#000'; for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1); g.globalAlpha = 1;
  }, { clamp: true, k: K.map });
}

/** 畫作：kind＝'rose'（暗底盛開玫瑰）|'moon'（月夜尖塔）|'lady'（剪影肖像）。 */
export function art(T, W3D, kind, w = 384, h = 512) {
  return mk(T, W3D, w, h, (g) => {
    const r = rng(kind.length * 31 + 3);
    if (kind === 'moon') {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0a0818'); gr.addColorStop(0.6, '#3a1430'); gr.addColorStop(1, '#8a2a3a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.fillStyle = '#f6e6c4'; g.beginPath(); g.arc(w * 0.68, h * 0.28, 44, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,230,190,.12)'; g.beginPath(); g.arc(w * 0.68, h * 0.28, 90, 0, TAU); g.fill();
      g.fillStyle = '#0a0610'; for (let i = 0; i < 6; i++) { const x = 20 + i * 62, hh = 120 + r() * 140; g.fillRect(x, h - hh, 36, hh); g.beginPath(); g.moveTo(x - 4, h - hh); g.lineTo(x + 18, h - hh - 70 - r() * 40); g.lineTo(x + 40, h - hh); g.fill(); }
    } else if (kind === 'lady') {
      g.fillStyle = '#2a0f1a'; g.fillRect(0, 0, w, h); const gr = g.createRadialGradient(w / 2, h * 0.4, 20, w / 2, h * 0.45, w * 0.8); gr.addColorStop(0, '#9a3a4a'); gr.addColorStop(1, '#1a0810'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.fillStyle = '#12060c'; g.beginPath(); g.ellipse(w / 2, h * 0.38, 60, 78, 0, 0, TAU); g.fill(); g.beginPath(); g.moveTo(w * 0.12, h); g.bezierCurveTo(w * 0.15, h * 0.62, w * 0.35, h * 0.58, w / 2, h * 0.56); g.bezierCurveTo(w * 0.65, h * 0.58, w * 0.85, h * 0.62, w * 0.88, h); g.fill();
      g.fillStyle = '#f0d8b8'; g.beginPath(); g.ellipse(w / 2, h * 0.4, 44, 58, 0, 0, TAU); g.fill(); g.fillStyle = '#8a1a30'; g.beginPath(); g.ellipse(w / 2, h * 0.485, 11, 5, 0, 0, TAU); g.fill();
    } else {
      g.fillStyle = '#12060c'; g.fillRect(0, 0, w, h); const gr = g.createRadialGradient(w / 2, h * 0.5, 10, w / 2, h * 0.5, w * 0.7); gr.addColorStop(0, '#4a1224'); gr.addColorStop(1, '#0a0408'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (let L = 0; L < 7; L++) { const rr = 120 - L * 15; g.fillStyle = `hsl(348 ${60 + L * 4}% ${22 + L * 4}%)`; g.save(); g.translate(w / 2, h * 0.46); g.rotate(L * 0.5); for (let k = 0; k < 6; k++) { g.rotate(TAU / 6); g.beginPath(); g.ellipse(0, -rr * 0.55, rr * 0.36, rr * 0.55, 0, 0, TAU); g.fill(); } g.restore(); }
      g.strokeStyle = '#2f6a46'; g.lineWidth = 6; g.beginPath(); g.moveTo(w / 2, h * 0.6); g.quadraticCurveTo(w * 0.55, h * 0.8, w * 0.46, h); g.stroke();
    }
    g.globalAlpha = 0.08; g.fillStyle = '#fff'; for (let i = 0; i < 900; i++) g.fillRect(r() * w, r() * h, 1, 1); g.globalAlpha = 1;   // 油畫顆粒
  }, { clamp: true });
}

/** 木板（橫向板條，U＝板長方向；每格一公尺有 bands 條板；每條板有自己的色調、木紋、接縫、節疤；回傳 { map, bump, rough }）。 */
export function planks(T, W3D, { size = 1024, bands = 6, base = '#c89a62', jitter = 0.09, dark = 0.55, seams = 1, seed = 3, knots = 3, gap = 3 } = {}) {
  const K = texK(W3D, arguments[2]);
  const col = new T.Color(base), draw = (g, w, h, mode) => {
    const r = rng(seed); const bh = h / bands;
    for (let b = 0; b < bands; b++) {
      const y0 = b * bh, tone = 1 + (r() - 0.5) * 2 * jitter, c = col.clone().multiplyScalar(tone);
      const hex = '#' + c.getHexString(); g.fillStyle = mode === 'bump' ? '#9a9a9a' : mode === 'rough' ? '#b0b0b0' : hex; g.fillRect(0, y0, w, bh);
      if (mode === 'color') {
        // 木紋：長而細的起伏線
        for (let k = 0; k < 46; k++) { const yy = y0 + 2 + r() * (bh - 4), amp = 1 + r() * 2.4, ph = r() * 6, fr = 0.004 + r() * 0.01; g.strokeStyle = `rgba(${r() > 0.5 ? '70,40,16' : '255,230,190'},${0.05 + r() * 0.12})`; g.lineWidth = 0.6 + r() * 1.4; g.beginPath(); for (let x = 0; x <= w; x += 8) { const y = yy + Math.sin(x * fr + ph) * amp + Math.sin(x * fr * 3.1 + ph * 2) * amp * 0.3; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
        // 年輪的橢圓
        for (let k = 0; k < knots; k++) if (r() > 0.45) { const kx = r() * w, ky = y0 + bh * (0.25 + r() * 0.5); for (let q = 4; q > 0; q--) { g.strokeStyle = `rgba(60,30,10,${0.1 + q * 0.04})`; g.lineWidth = 1.4; g.beginPath(); g.ellipse(kx, ky, 9 * q, 3.2 * q, 0, 0, TAU); g.stroke(); } g.fillStyle = 'rgba(50,25,8,.35)'; g.beginPath(); g.ellipse(kx, ky, 5, 2.4, 0, 0, TAU); g.fill(); }
      } else if (mode === 'bump') {
        for (let k = 0; k < 40; k++) { const yy = y0 + 2 + r() * (bh - 4); g.strokeStyle = `rgba(${r() > 0.5 ? 60 : 200},${r() > 0.5 ? 60 : 200},${r() > 0.5 ? 60 : 200},0.18)`; g.lineWidth = 0.8; g.beginPath(); g.moveTo(0, yy); g.lineTo(w, yy + (r() - 0.5) * 3); g.stroke(); }
      }
      // 縫
      g.fillStyle = mode === 'color' ? `rgba(30,15,5,${dark})` : mode === 'bump' ? '#000' : '#fff'; g.fillRect(0, y0, w, gap);
      for (let s = 0; s < seams; s++) { const sx = r() * w; g.fillRect(sx, y0, gap, bh); }
    }
    if (mode === 'color') { g.globalAlpha = 0.05; for (let i = 0; i < 1400; i++) { g.fillStyle = r() > 0.5 ? '#000' : '#fff'; g.fillRect(r() * w, r() * h, 2, 1); } g.globalAlpha = 1; }
  };
  return { map: mk(T, W3D, size, size, (g, w, h) => draw(g, w, h, 'color'), { k: K.map }), bump: mk(T, W3D, size, size, (g, w, h) => draw(g, w, h, 'bump'), { linear: true, k: K.aux }), rough: mk(T, W3D, size, size, (g, w, h) => draw(g, w, h, 'rough'), { linear: true, k: K.aux }) };
}

/** 壁爐石砌（不規則石塊＋灰縫）。 */
export function stones(T, W3D, { size = 1024, rows = 7, base = '#8c857b', seed = 8 } = {}) {
  const K = texK(W3D, arguments[2]);
  const col = new T.Color(base), draw = (g, w, h, mode) => {
    const r = rng(seed), rh = h / rows; g.fillStyle = mode === 'color' ? '#3a342e' : '#000'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < rows; i++) { let x = -r() * 120; while (x < w) { const bw = 110 + r() * 130, t = 1 + (r() - 0.5) * 0.4; const c = col.clone().multiplyScalar(t); const y0 = i * rh + 4, bhh = rh - 8;
      g.fillStyle = mode === 'color' ? '#' + c.getHexString() : `rgb(${150 + r() * 80},${150 + r() * 80},${150 + r() * 80})`;
      g.beginPath(); g.roundRect ? g.roundRect(x + 4, y0, bw - 8, bhh, 14) : g.rect(x + 4, y0, bw - 8, bhh); g.fill();
      if (mode === 'color') { const gr = g.createLinearGradient(0, y0, 0, y0 + bhh); gr.addColorStop(0, 'rgba(255,255,255,.14)'); gr.addColorStop(1, 'rgba(0,0,0,.2)'); g.fillStyle = gr; g.fill(); for (let q = 0; q < 24; q++) { g.fillStyle = `rgba(${r() > 0.5 ? '0,0,0' : '255,255,255'},.05)`; g.fillRect(x + 8 + r() * (bw - 20), y0 + 4 + r() * (bhh - 10), 2 + r() * 8, 2); } }
      x += bw; } }
  };
  return { map: mk(T, W3D, size, size, (g, w, h) => draw(g, w, h, 'color'), { k: K.map }), bump: mk(T, W3D, size, size, (g, w, h) => draw(g, w, h, 'bump'), { linear: true, k: K.aux }) };
}

/** 北歐針織地毯（不平鋪）：雪花菱形、鋸齒邊、紅白綠。 */
export function knitRug(T, W3D, { w = 1024, h = 720, bg = '#8a2a2a', fg = '#f4ead6', acc = '#2f6a46', gold = '#d9a24a' } = {}) {
  const K = texK(W3D, arguments[2]);
  return mk(T, W3D, w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h); const px = 16;
    const cell = (x, y, c) => { g.fillStyle = c; g.fillRect(x * px, y * px, px - 1, px - 1); };
    const cols = Math.floor(w / px), rows = Math.floor(h / px);
    for (let x = 0; x < cols; x++) for (let y = 0; y < rows; y++) { const e = Math.min(x, y, cols - 1 - x, rows - 1 - y); let c = bg;
      if (e < 2) c = fg; else if (e === 2) c = acc; else if (e < 5) c = (x + y) % 2 ? bg : '#a63a3a'; else if (e === 5) c = fg; else if (e === 6) c = (x % 2) ? acc : bg; cell(x, y, c); }
    // 中央雪花菱形圖樣
    const cx = Math.floor(cols / 2), cy = Math.floor(rows / 2);
    for (let k = -3; k <= 3; k++) { const ox = cx + k * 11 * (0), oy = cy; }
    const flake = (fx, fy, s) => { const pts = []; for (let d = -s; d <= s; d++) { pts.push([fx + d, fy], [fx, fy + d], [fx + d, fy + d], [fx + d, fy - d]); } pts.forEach(([x, y]) => cell(x, y, fg)); for (let d = -s; d <= s; d += 2) { cell(fx + d, fy + 1, acc); cell(fx + d, fy - 1, acc); } cell(fx, fy, gold); };
    const nx = Math.max(1, Math.floor((cols - 28) / 18)); for (let i = 0; i < 3; i++) flake(cx + (i - 1) * 16, cy, 6 + (i === 1 ? 2 : 0));
    for (let x = 9; x < cols - 9; x++) { for (const y of [9, rows - 10]) if ((x % 4) < 2) cell(x, y, x % 8 < 4 ? fg : gold); }
    g.globalAlpha = 0.09; g.fillStyle = '#000'; for (let y = 0; y < h; y += 2) g.fillRect(0, y, w, 1); g.globalAlpha = 1;
  }, { clamp: true, k: K.map });
}

/** 珍珠母貝地磚（每公尺 2×2 片、每片不同的粉彩色調與螺旋閃紋；灰縫細）。 */
export function pearlTiles(T, W3D, { size = 1024, seed = 4 } = {}) {
  const K = texK(W3D, arguments[2]);
  const r0 = rng(seed), pal = ['#f4eef4', '#e6f2f6', '#f3ece2', '#e8eef8', '#f0e6f0'];
  const draw = (g, w, h, mode) => {
    const r = rng(seed), n = 2, tw = w / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const x = i * tw, y = j * tw; g.save(); g.beginPath(); g.rect(x + 3, y + 3, tw - 6, tw - 6); g.clip();
      g.fillStyle = mode === 'color' ? pal[(i * 2 + j + ((r() * 3) | 0)) % pal.length] : '#aaa'; g.fillRect(x, y, tw, tw);
      if (mode === 'color') {
        for (let k = 0; k < 7; k++) { const cx = x + r() * tw, cy = y + r() * tw, rr = tw * (0.3 + r() * 0.5); const gr = g.createRadialGradient(cx, cy, 2, cx, cy, rr); const hue = [190, 320, 270, 160, 40][(r() * 5) | 0]; gr.addColorStop(0, `hsla(${hue},70%,78%,.5)`); gr.addColorStop(1, `hsla(${hue},70%,85%,0)`); g.fillStyle = gr; g.fillRect(x, y, tw, tw); }
        g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1.5; const cx = x + r() * tw, cy = y + r() * tw; for (let k = 1; k < 9; k++) { g.beginPath(); for (let a = 0; a < 6.3; a += 0.12) { const rr = k * tw * 0.045 * (1 + a * 0.06); const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr * 0.8; a ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke(); }
      } else { for (let k = 0; k < 6; k++) { g.fillStyle = `rgba(255,255,255,${0.1 + r() * 0.1})`; g.beginPath(); g.ellipse(x + r() * tw, y + r() * tw, 40 + r() * 70, 20 + r() * 40, r() * 3, 0, TAU); g.fill(); } }
      g.restore();
    }
    g.fillStyle = mode === 'color' ? '#7a8aa0' : '#000'; for (let i = 0; i <= n; i++) { g.fillRect(i * tw - 2, 0, 4, h); g.fillRect(0, i * tw - 2, w, 4); }
  };
  return { map: mk(T, W3D, size, size, (g, w, h) => draw(g, w, h, 'color'), { k: K.map }), bump: mk(T, W3D, size, size, (g, w, h) => draw(g, w, h, 'bump'), { linear: true, k: K.aux }) };
}

/** 橢圓波浪地毯（沙色底、同心水波、中央扇貝徽章、貝殼緣邊）。 */
export function rugWave(T, W3D, { w = 1024, h = 700 } = {}) {
  const K = texK(W3D, arguments[2]);
  return mk(T, W3D, w, h, (g) => {
    g.fillStyle = '#e8d6ae'; g.fillRect(0, 0, w, h); const cx = w / 2, cy = h / 2;
    const el = (rx, ry, fill, stroke, lw) => { g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, TAU); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); } };
    el(w * 0.5, h * 0.5, '#f4e8c8'); el(w * 0.485, h * 0.485, null, '#2bb5ad', 10); el(w * 0.46, h * 0.46, '#fff4dc'); 
    for (let k = 0; k < 6; k++) { const f = 0.43 - k * 0.055; el(w * f, h * f, k % 2 ? '#f6d2b8' : '#bfe6e0'); }
    g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 3; for (let k = 0; k < 6; k++) { const f = 0.43 - k * 0.055; g.beginPath(); for (let a = 0; a < TAU; a += 0.05) { const rr = 1 + 0.015 * Math.sin(a * 24); const px = cx + Math.cos(a) * w * f * rr, py = cy + Math.sin(a) * h * f * rr; a ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke(); }
    g.save(); g.translate(cx, cy); g.fillStyle = '#ff8e84'; for (let k = 0; k < 11; k++) { const a = Math.PI + (k / 10) * Math.PI; g.save(); g.rotate(a + Math.PI / 2); g.beginPath(); g.ellipse(0, -70, 16 + k % 2 * 3, 68, 0, 0, TAU); g.fillStyle = k % 2 ? '#ff9a8e' : '#ffd0c0'; g.fill(); g.restore(); } g.fillStyle = '#ffd98a'; g.beginPath(); g.arc(0, 8, 24, 0, TAU); g.fill(); g.restore();
    g.globalAlpha = 0.06; g.fillStyle = '#000'; for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1); g.globalAlpha = 1;
  }, { clamp: true, k: K.map });
}

/** 鏡面磚（蒸汽夢境地板）：兩色交錯的大磚、每片斜向漸層與星點反光、細鉻線；pal＝[淺, 深, 線]。回傳 { map, bump }。 */
export function mirrorTiles(T, W3D, { size = 1024, pal = ['#4a3a9a', '#241660', '#cfc4ff'], seed = 6 } = {}) {
  const K = texK(W3D, arguments[2]);
  const draw = (g, w, h, mode) => {
    const r = rng(seed), n = 2, tw = w / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const x = i * tw, y = j * tw, c0 = (i + j) % 2 ? pal[0] : pal[1], c1 = (i + j) % 2 ? pal[1] : pal[0];
      if (mode === 'bump') { g.fillStyle = '#888'; g.fillRect(x, y, tw, tw); continue; }
      const gr = g.createLinearGradient(x, y, x + tw, y + tw); gr.addColorStop(0, c0); gr.addColorStop(1, c1); g.fillStyle = gr; g.fillRect(x, y, tw, tw);
      const sh = g.createLinearGradient(x, y + tw, x + tw, y); sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.5, 'rgba(255,255,255,.10)'); sh.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = sh; g.fillRect(x, y, tw, tw);
      g.fillStyle = 'rgba(255,255,255,.55)'; for (let k = 0; k < 5; k++) { const sx = x + 14 + r() * (tw - 28), sy = y + 14 + r() * (tw - 28), s = 1 + r() * 2.2; g.fillRect(sx, sy, s, s); if (r() > 0.6) { g.fillRect(sx - 4, sy + s / 2 - 0.5, 8 + s, 1); g.fillRect(sx + s / 2 - 0.5, sy - 4, 1, 8 + s); } }
    }
    g.fillStyle = mode === 'bump' ? '#000' : pal[2]; for (let i = 0; i <= n; i++) { g.fillRect(i * tw - 2, 0, 4, h); g.fillRect(0, i * tw - 2, w, 4); }
    if (mode !== 'bump') { g.globalAlpha = 0.5; g.fillStyle = '#ffffff'; for (let i = 0; i <= n; i++) { g.fillRect(i * tw - 0.6, 0, 1.2, h); g.fillRect(0, i * tw - 0.6, w, 1.2); } g.globalAlpha = 1; }
  };
  return { map: mk(T, W3D, size, size, (g, w, h) => draw(g, w, h, 'color'), { k: K.map }), bump: mk(T, W3D, size, size, (g, w, h) => draw(g, w, h, 'bump'), { linear: true, k: K.aux }) };
}

/** 圓形全像地毯（蒸汽夢境）：虹彩同心環、放射光芒、中央格線圓盤。不平鋪。 */
export function rugVapor(T, W3D, { size = 1024 } = {}) {
  const K = texK(W3D, arguments[2]);
  return mk(T, W3D, size, size, (g, w, h) => {
    const cx = w / 2, cy = h / 2, R = w / 2, r = rng(9);
    g.fillStyle = '#1c1048'; g.fillRect(0, 0, w, h);
    const ring = (r0, r1, c0, c1) => { const gr = g.createLinearGradient(cx - R, cy - R, cx + R, cy + R); gr.addColorStop(0, c0); gr.addColorStop(1, c1); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r1, 0, TAU); g.arc(cx, cy, r0, 0, TAU, true); g.fill(); };
    ring(R * 0.9, R, '#cfc4ff', '#f4d0ff'); ring(R * 0.78, R * 0.9, '#ff7ac8', '#ffa88a'); ring(R * 0.66, R * 0.78, '#7af0e0', '#8ab0ff'); ring(R * 0.54, R * 0.66, '#b48aff', '#ff9ad8');
    g.fillStyle = '#241466'; g.beginPath(); g.arc(cx, cy, R * 0.54, 0, TAU); g.fill();
    for (let k = 0; k < 36; k++) { const a = k * TAU / 36; g.fillStyle = k % 2 ? 'rgba(255,160,220,.65)' : 'rgba(140,240,255,.65)'; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, R * 0.5, a, a + TAU / 72); g.closePath(); g.fill(); }
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 3; for (const f of [0.9, 0.78, 0.66, 0.54]) { g.beginPath(); g.arc(cx, cy, R * f, 0, TAU); g.stroke(); }
    // 中央格線圓盤
    g.save(); g.beginPath(); g.arc(cx, cy, R * 0.26, 0, TAU); g.clip(); const gr = g.createLinearGradient(0, cy - R * 0.26, 0, cy + R * 0.26); gr.addColorStop(0, '#ff7ac8'); gr.addColorStop(0.5, '#ffb08a'); gr.addColorStop(1, '#6a3aff'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2; for (let i = -6; i <= 6; i++) { g.beginPath(); g.moveTo(cx + i * R * 0.04, cy); g.lineTo(cx + i * R * 0.16, cy + R * 0.3); g.stroke(); } for (let j = 0; j < 7; j++) { const yy = cy + Math.pow(j / 6, 1.6) * R * 0.26; g.beginPath(); g.moveTo(cx - R * 0.3, yy); g.lineTo(cx + R * 0.3, yy); g.stroke(); }
    g.fillStyle = '#fff4d0'; g.beginPath(); g.arc(cx, cy - R * 0.07, R * 0.12, Math.PI, 0); g.fill(); g.restore();
    g.fillStyle = 'rgba(255,255,255,.8)'; for (let k = 0; k < 90; k++) { const a = r() * TAU, rr = R * (0.55 + r() * 0.42); g.fillRect(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, 2, 2); }
    g.globalAlpha = 0.06; g.fillStyle = '#000'; for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1); g.globalAlpha = 1;
  }, { clamp: true, k: K.map });
}

/** 蒸汽波風景（畫在窗外大板子上）：漸層天、條紋太陽、遠山、透視格線地面、棕櫚剪影、飄浮的雲；night 時是星空、月牙與城市剪影。 */
export function vaporScape(g, w, h, night) {
  const r = rng(night ? 21 : 13), hz = h * 0.6;
  const sky = g.createLinearGradient(0, 0, 0, hz);
  if (night) { sky.addColorStop(0, '#06031a'); sky.addColorStop(0.55, '#1c0c4a'); sky.addColorStop(1, '#6a1e7a'); } else { sky.addColorStop(0, '#6a4ad8'); sky.addColorStop(0.5, '#f08ad0'); sky.addColorStop(1, '#ffc8a0'); }
  g.fillStyle = sky; g.fillRect(0, 0, w, hz);
  if (night) { for (let i = 0; i < 220; i++) { g.fillStyle = `rgba(255,240,255,${0.25 + r() * 0.7})`; g.fillRect(r() * w, r() * hz * 0.85, 1.6, 1.6); } }
  // 太陽（橫條切割）
  const sx = w * 0.62, sy = hz - h * 0.05, sr = h * 0.2;
  const sg = g.createRadialGradient(sx, sy, sr * 0.5, sx, sy, sr * 2.6); sg.addColorStop(0, night ? 'rgba(255,120,220,.45)' : 'rgba(255,210,160,.7)'); sg.addColorStop(1, 'rgba(255,160,200,0)'); g.fillStyle = sg; g.fillRect(0, 0, w, hz);
  g.save(); g.beginPath(); g.arc(sx, sy, sr, 0, TAU); g.clip(); const dg = g.createLinearGradient(0, sy - sr, 0, sy + sr); if (night) { dg.addColorStop(0, '#ff9ad8'); dg.addColorStop(1, '#8a3aff'); } else { dg.addColorStop(0, '#fff0a0'); dg.addColorStop(0.5, '#ff9a8a'); dg.addColorStop(1, '#ff5ab0'); } g.fillStyle = dg; g.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
  g.fillStyle = night ? '#1c0c4a' : '#f08ad0'; for (let k = 0; k < 7; k++) { const yy = sy - sr * 0.15 + k * sr * 0.17; g.fillRect(sx - sr, yy, sr * 2, 2 + k * 2.4); } g.restore();
  // 雲
  for (let i = 0; i < 5; i++) { const cx = r() * w, cy = hz * (0.18 + r() * 0.45), cw = 140 + r() * 180; g.fillStyle = night ? 'rgba(120,70,200,.35)' : 'rgba(255,255,255,.5)'; g.beginPath(); g.ellipse(cx, cy, cw, 16, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(cx - cw * 0.3, cy - 10, cw * 0.4, 14, 0, 0, TAU); g.fill(); }
  // 遠山（三角剪影＋霓虹邊）
  const ml = (base, col, edge, amp) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, hz); let x = 0; g.lineTo(0, base); while (x < w) { const pw = 60 + r() * 120; g.lineTo(x + pw / 2, base - amp * (0.4 + r() * 0.6)); g.lineTo(x + pw, base); x += pw; } g.lineTo(w, hz); g.closePath(); g.fill(); if (edge) { g.strokeStyle = edge; g.lineWidth = 2; g.stroke(); } };
  ml(hz, night ? '#2a0e5a' : '#7a4ad0', night ? 'rgba(255,120,220,.5)' : 'rgba(255,255,255,.5)', h * 0.16); ml(hz, night ? '#14083a' : '#4a2a9a', night ? 'rgba(120,240,255,.5)' : 'rgba(160,240,255,.6)', h * 0.1);
  // 地面
  const gg = g.createLinearGradient(0, hz, 0, h); if (night) { gg.addColorStop(0, '#2a0a50'); gg.addColorStop(1, '#0a0420'); } else { gg.addColorStop(0, '#ff80c8'); gg.addColorStop(1, '#6a3ad0'); } g.fillStyle = gg; g.fillRect(0, hz, w, h - hz);
  g.strokeStyle = night ? 'rgba(120,240,255,.8)' : 'rgba(255,255,255,.75)'; g.lineWidth = 2;
  for (let i = -24; i <= 24; i++) { g.beginPath(); g.moveTo(w / 2 + i * 14, hz); g.lineTo(w / 2 + i * 120, h); g.stroke(); }
  for (let j = 1; j < 14; j++) { const yy = hz + Math.pow(j / 14, 2.1) * (h - hz); g.beginPath(); g.moveTo(0, yy); g.lineTo(w, yy); g.stroke(); }
  // 棕櫚剪影
  const palm = (px, ph) => { g.strokeStyle = night ? '#08031a' : '#2a1466'; g.fillStyle = g.strokeStyle; g.lineWidth = 6; g.beginPath(); g.moveTo(px, h); g.quadraticCurveTo(px + 14, h - ph * 0.5, px + 4, h - ph); g.stroke(); for (let k = 0; k < 8; k++) { const a = Math.PI * (k / 7) + Math.PI, L = ph * 0.42; g.lineWidth = 4; g.beginPath(); g.moveTo(px + 4, h - ph); g.quadraticCurveTo(px + 4 + Math.cos(a) * L * 0.6, h - ph + Math.sin(a) * L * 0.5 - 14, px + 4 + Math.cos(a) * L, h - ph + Math.sin(a) * L * 0.5 + 40); g.stroke(); } };
  palm(w * 0.08, h * 0.5); palm(w * 0.2, h * 0.32); palm(w * 0.9, h * 0.44); palm(w * 0.78, h * 0.28);
  // 飄浮的希臘柱
  for (const [px, py, s] of [[w * 0.34, hz * 0.55, 1.0], [w * 0.5, hz * 0.3, 0.7]]) { g.fillStyle = night ? 'rgba(200,170,255,.8)' : 'rgba(255,255,255,.9)'; g.fillRect(px - 10 * s, py, 20 * s, 70 * s); g.fillRect(px - 16 * s, py - 6 * s, 32 * s, 8 * s); g.fillRect(px - 16 * s, py + 68 * s, 32 * s, 8 * s); }
  if (night) { g.fillStyle = '#05020f'; let x = 0; while (x < w) { const bw = 24 + r() * 40, bh = 30 + r() * 90; g.fillRect(x, hz - bh * 0.4, bw, bh * 0.4 + 6); if (r() > 0.4) { g.fillStyle = 'rgba(255,200,120,.8)'; g.fillRect(x + 6, hz - bh * 0.35, 3, 4); g.fillStyle = '#05020f'; } x += bw + 2; } }
}

/** 條紋愛心壁紙（巧克力信屋；灰階，乘上牆色）：奶油細直條＋散落小愛心＋細織紋。每 0.9 公尺一格。 */
export function candyPaper(T, W3D, { size = 512 } = {}) {
  const heart = (g, x, y, s) => { g.beginPath(); g.moveTo(x, y + s * 0.6); g.bezierCurveTo(x - s, y - s * 0.1, x - s * 0.5, y - s, x, y - s * 0.3); g.bezierCurveTo(x + s * 0.5, y - s, x + s, y - s * 0.1, x, y + s * 0.6); g.fill(); };
  const draw = (g, w, h) => {
    g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, w, h);
    const sw = w / 8; for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#e2e2e2'; g.fillRect(i * sw, 0, sw, h); }
    g.fillStyle = '#c8c8c8'; for (let i = 0; i < 8; i++) g.fillRect(i * sw - 1, 0, 2, h);
    g.fillStyle = '#cfcfcf'; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const x = (i + (j % 2 ? 0.5 : 0)) * w / 4 + w / 8, y = (j + 0.5) * h / 4; heart(g, x % w, y, 9); }
    g.globalAlpha = 0.05; g.fillStyle = '#000'; for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1); g.globalAlpha = 1;
  };
  return mk(T, W3D, size, size, draw);
}

/** 空郵風格地毯（巧克力信屋）：粉紅地、莓果／薄荷斜紋外框、奶油內框、中央信封與愛心蠟封、角落郵票與郵戳。 */
export function rugLetters(T, W3D, { w = 1024, h = 700 } = {}) {
  const K = texK(W3D, arguments[2]);
  return mk(T, W3D, w, h, (g) => {
    g.fillStyle = '#f4b8c8'; g.fillRect(0, 0, w, h);
    const bw = 44; g.save(); g.beginPath(); g.rect(0, 0, w, h); g.rect(bw, bw, w - 2 * bw, h - 2 * bw); g.clip('evenodd'); g.fillStyle = '#fbeee4'; g.fillRect(0, 0, w, h);
    for (let k = -h; k < w + h; k += 44) { g.fillStyle = (k / 44) % 2 ? '#c8405e' : '#6cc4ac'; g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 22, 0); g.lineTo(k + 22 - h, h); g.lineTo(k - h, h); g.fill(); } g.restore();
    g.strokeStyle = '#fbeee4'; g.lineWidth = 6; g.strokeRect(bw + 14, bw + 14, w - 2 * bw - 28, h - 2 * bw - 28);
    g.fillStyle = '#fff6ea'; g.fillRect(bw + 40, bw + 40, w - 2 * bw - 80, h - 2 * bw - 80);
    // 信封
    const cx = w / 2, cy = h / 2 + 10, ew = 420, eh = 270;
    g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(cx - ew / 2 + 8, cy - eh / 2 + 10, ew, eh);
    g.fillStyle = '#fffdf4'; g.fillRect(cx - ew / 2, cy - eh / 2, ew, eh); g.strokeStyle = '#d9b8a8'; g.lineWidth = 3; g.strokeRect(cx - ew / 2, cy - eh / 2, ew, eh);
    g.beginPath(); g.moveTo(cx - ew / 2, cy - eh / 2); g.lineTo(cx, cy + 20); g.lineTo(cx + ew / 2, cy - eh / 2); g.stroke(); g.beginPath(); g.moveTo(cx - ew / 2, cy + eh / 2); g.lineTo(cx - 40, cy - 12); g.moveTo(cx + ew / 2, cy + eh / 2); g.lineTo(cx + 40, cy - 12); g.stroke();
    g.fillStyle = '#c8304e'; g.beginPath(); const hx = cx, hy = cy + 8, s = 34; g.moveTo(hx, hy + s * 0.6); g.bezierCurveTo(hx - s, hy - s * 0.1, hx - s * 0.5, hy - s, hx, hy - s * 0.3); g.bezierCurveTo(hx + s * 0.5, hy - s, hx + s, hy - s * 0.1, hx, hy + s * 0.6); g.fill();
    // 郵票與郵戳
    for (const [sx, sy, c] of [[w - 190, 110, '#f08aa0'], [w - 290, 120, '#7ac8b4'], [150, h - 190, '#f6c880']]) { g.fillStyle = '#fffaf0'; g.fillRect(sx, sy, 80, 96); g.fillStyle = c; g.fillRect(sx + 8, sy + 8, 64, 80); g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.arc(sx + 40, sy + 40, 14, 0, TAU); g.fill(); }
    g.strokeStyle = 'rgba(160,40,70,.55)'; g.lineWidth = 4; g.beginPath(); g.arc(w - 150, 230, 52, 0, TAU); g.stroke(); for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(w - 300, 200 + i * 12); g.bezierCurveTo(w - 260, 190 + i * 12, w - 240, 215 + i * 12, w - 200, 205 + i * 12); g.stroke(); }
    g.globalAlpha = 0.07; g.fillStyle = '#000'; for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1); g.globalAlpha = 1;
  }, { clamp: true, k: K.map });
}

/** 黑板菜單（巧克力信屋）：深墨綠板、粉筆字與小圖。 */
export function menuBoard(T, W3D, { w = 512, h = 350 } = {}) {
  return mk(T, W3D, w, h, (g) => {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#233a32'); gr.addColorStop(1, '#162620'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < 140; i++) g.fillRect(Math.random() * w, Math.random() * h, 40, 2);
    g.fillStyle = '#fdf0e0'; g.textAlign = 'center'; g.font = 'bold 40px "PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif'; g.fillText('今日甜點', w / 2, 62);
    g.strokeStyle = '#f6b8c8'; g.lineWidth = 3; g.beginPath(); g.moveTo(80, 82); g.quadraticCurveTo(w / 2, 100, w - 80, 82); g.stroke();
    g.font = '28px "PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif'; g.textAlign = 'left';
    [['愛心巧克力', '60'], ['草莓千層', '120'], ['熱可可', '75'], ['馬卡龍盒', '180']].forEach(([n, p], i) => { const y = 142 + i * 52; g.fillStyle = '#fdf0e0'; g.fillText(n, 56, y); g.fillStyle = '#f6c8d4'; g.textAlign = 'right'; g.fillText(p, w - 56, y); g.textAlign = 'left'; g.strokeStyle = 'rgba(253,240,224,.4)'; g.setLineDash([3, 6]); g.beginPath(); g.moveTo(228, y - 8); g.lineTo(w - 110, y - 8); g.stroke(); g.setLineDash([]); });
    g.fillStyle = '#f6b8c8'; g.beginPath(); const x = w - 52, y = 318, s = 14; g.moveTo(x, y + s * 0.6); g.bezierCurveTo(x - s, y - s * 0.1, x - s * 0.5, y - s, x, y - s * 0.3); g.bezierCurveTo(x + s * 0.5, y - s, x + s, y - s * 0.1, x, y + s * 0.6); g.fill();
  }, { clamp: true });
}

/** 糖果小鎮風景（窗外大板）：粉奶油天空、棉花糖雲、巧克力丘（頂上奶油糖霜與彩色糖粒）、棒棒糖樹、蛋糕小屋；night＝莓果夜空與餅乾月亮。 */
export function candyScape(g, w, h, night) {
  const r = rng(night ? 5 : 17), hz = h * 0.66;
  const sky = g.createLinearGradient(0, 0, 0, hz);
  if (night) { sky.addColorStop(0, '#1a0a24'); sky.addColorStop(0.6, '#4a1a38'); sky.addColorStop(1, '#8a3a54'); } else { sky.addColorStop(0, '#f4a8c0'); sky.addColorStop(0.55, '#fbd0d0'); sky.addColorStop(1, '#fff0dc'); }
  g.fillStyle = sky; g.fillRect(0, 0, w, hz);
  if (night) { for (let i = 0; i < 140; i++) { g.fillStyle = `rgba(255,230,230,${0.25 + r() * 0.7})`; g.fillRect(r() * w, r() * hz * 0.8, 1.6, 1.6); } g.fillStyle = '#f0cfa0'; g.beginPath(); g.arc(w * 0.74, hz * 0.28, 44, 0, TAU); g.fill(); g.fillStyle = 'rgba(120,70,40,.4)'; for (let k = 0; k < 7; k++) { g.beginPath(); g.arc(w * 0.74 + (r() - 0.5) * 50, hz * 0.28 + (r() - 0.5) * 50, 3 + r() * 3, 0, TAU); g.fill(); } }
  else { g.fillStyle = '#fff6d8'; g.beginPath(); g.arc(w * 0.74, hz * 0.3, 52, 0, TAU); g.fill(); }
  for (let i = 0; i < 6; i++) { const cx = r() * w, cy = hz * (0.15 + r() * 0.5), cw = 70 + r() * 90; g.fillStyle = night ? 'rgba(180,90,120,.35)' : 'rgba(255,255,255,.8)'; for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(cx + (k - 1.5) * cw * 0.4, cy - (k % 2) * 8, cw * (0.22 + (k % 2) * 0.1), 0, TAU); g.fill(); } }
  const hill = (cx, rw, rh, base) => { g.fillStyle = night ? '#2a120e' : '#6a3a28'; g.beginPath(); g.moveTo(cx - rw, base); g.quadraticCurveTo(cx - rw * 0.6, base - rh * 1.1, cx, base - rh); g.quadraticCurveTo(cx + rw * 0.6, base - rh * 1.1, cx + rw, base); g.fill();
    g.fillStyle = night ? '#e0b0b8' : '#fff4ea'; g.beginPath(); g.moveTo(cx - rw * 0.55, base - rh * 0.55); for (let k = 0; k <= 6; k++) { const x = cx - rw * 0.55 + k * rw * 1.1 / 6, y = base - rh * (0.55 + 0.45 * Math.sin(Math.PI * k / 6)) - (k % 2 ? 0 : 12); g.lineTo(x, y); } g.lineTo(cx + rw * 0.55, base - rh * 0.55); for (let k = 5; k >= 1; k--) { g.arc(cx - rw * 0.55 + k * rw * 1.1 / 6 + rw * 0.09, base - rh * 0.55, rw * 0.09, 0, Math.PI); } g.closePath(); g.fill();
    const cols = ['#ff6a8a', '#6cd4b0', '#ffd060', '#a890ff']; for (let k = 0; k < 14; k++) { g.fillStyle = cols[k % 4]; g.save(); g.translate(cx + (r() - 0.5) * rw * 0.8, base - rh * (0.5 + r() * 0.45)); g.rotate(r() * 3); g.fillRect(-5, -1.5, 10, 3); g.restore(); } };
  hill(w * 0.2, 240, 190, hz + 10); hill(w * 0.55, 300, 230, hz + 10); hill(w * 0.88, 220, 170, hz + 10);
  g.fillStyle = night ? '#3a1a22' : '#f6c8d0'; g.fillRect(0, hz, w, h - hz);
  const gg = g.createLinearGradient(0, hz, 0, h); gg.addColorStop(0, night ? '#5a2a34' : '#e8a0b4'); gg.addColorStop(1, night ? '#24101a' : '#fbe6e0'); g.fillStyle = gg; g.fillRect(0, hz, w, h - hz);
  const pop = (x, y, s, c) => { g.fillStyle = night ? '#d8c0b0' : '#fff8f0'; g.fillRect(x - 3, y, 6, s * 1.4); g.fillStyle = c; g.beginPath(); g.arc(x, y, s * 0.6, 0, TAU); g.fill(); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 4; g.beginPath(); g.arc(x, y, s * 0.35, 0, Math.PI * 1.4); g.stroke(); };
  [[w * 0.08, hz + 40, 40, '#ff7a9a'], [w * 0.3, hz + 20, 28, '#6cd4b0'], [w * 0.62, hz + 36, 34, '#ffc860'], [w * 0.8, hz + 18, 26, '#a890ff'], [w * 0.94, hz + 46, 44, '#ff7a9a']].forEach((a) => pop(...a));
  const house = (x, y, ww, c) => { g.fillStyle = c; g.fillRect(x, y, ww, ww * 0.7); g.fillStyle = night ? '#e0a8b4' : '#fff4ea'; g.beginPath(); g.moveTo(x - 8, y); g.lineTo(x + ww / 2, y - ww * 0.5); g.lineTo(x + ww + 8, y); g.fill(); g.fillStyle = night ? '#ffd090' : '#7a4a38'; g.fillRect(x + ww * 0.4, y + ww * 0.3, ww * 0.2, ww * 0.4); };
  house(w * 0.4, hz + 14, 60, '#f0a0b4'); house(w * 0.48, hz + 24, 44, '#9adcc4'); house(w * 0.72, hz + 10, 52, '#f6d890');
}

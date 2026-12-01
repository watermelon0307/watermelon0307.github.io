/* WARMTH 3D SPACE · 程序化貼圖（第二輪精緻化）：壁紙花紋、地毯、畫作、木地板、珍珠母貝…全部用 canvas 畫，不載入外部資源。
   每個函式回傳 THREE.CanvasTexture（sRGB、可平鋪、異向性依畫質）；tex 的 bump 用同一張灰階圖當凹凸，讓近看也有層次。 */
const TAU = Math.PI * 2;
export function mk(T, W3D, w, h, draw, o = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = o.linear ? T.NoColorSpace : T.SRGBColorSpace; t.wrapS = t.wrapT = o.clamp ? T.ClampToEdgeWrapping : T.RepeatWrapping;
  t.anisotropy = Math.min(16, (W3D && W3D.Q && W3D.Q.anisotropy) || 8); t.needsUpdate = true; if (o.repeat) t.repeat.set(o.repeat[0], o.repeat[1]); return t;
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
  }, { clamp: true });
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
  return { map: mk(T, W3D, size, size, (g, w, h) => draw(g, w, h, 'color')), bump: mk(T, W3D, size, size, (g, w, h) => draw(g, w, h, 'bump'), { linear: true }), rough: mk(T, W3D, size, size, (g, w, h) => draw(g, w, h, 'rough'), { linear: true }) };
}

/** 壁爐石砌（不規則石塊＋灰縫）。 */
export function stones(T, W3D, { size = 1024, rows = 7, base = '#8c857b', seed = 8 } = {}) {
  const col = new T.Color(base), draw = (g, w, h, mode) => {
    const r = rng(seed), rh = h / rows; g.fillStyle = mode === 'color' ? '#3a342e' : '#000'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < rows; i++) { let x = -r() * 120; while (x < w) { const bw = 110 + r() * 130, t = 1 + (r() - 0.5) * 0.4; const c = col.clone().multiplyScalar(t); const y0 = i * rh + 4, bhh = rh - 8;
      g.fillStyle = mode === 'color' ? '#' + c.getHexString() : `rgb(${150 + r() * 80},${150 + r() * 80},${150 + r() * 80})`;
      g.beginPath(); g.roundRect ? g.roundRect(x + 4, y0, bw - 8, bhh, 14) : g.rect(x + 4, y0, bw - 8, bhh); g.fill();
      if (mode === 'color') { const gr = g.createLinearGradient(0, y0, 0, y0 + bhh); gr.addColorStop(0, 'rgba(255,255,255,.14)'); gr.addColorStop(1, 'rgba(0,0,0,.2)'); g.fillStyle = gr; g.fill(); for (let q = 0; q < 24; q++) { g.fillStyle = `rgba(${r() > 0.5 ? '0,0,0' : '255,255,255'},.05)`; g.fillRect(x + 8 + r() * (bw - 20), y0 + 4 + r() * (bhh - 10), 2 + r() * 8, 2); } }
      x += bw; } }
  };
  return { map: mk(T, W3D, size, size, (g, w, h) => draw(g, w, h, 'color')), bump: mk(T, W3D, size, size, (g, w, h) => draw(g, w, h, 'bump'), { linear: true }) };
}

/** 北歐針織地毯（不平鋪）：雪花菱形、鋸齒邊、紅白綠。 */
export function knitRug(T, W3D, { w = 1024, h = 720, bg = '#8a2a2a', fg = '#f4ead6', acc = '#2f6a46', gold = '#d9a24a' } = {}) {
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
  }, { clamp: true });
}

/** 珍珠母貝地磚（每公尺 2×2 片、每片不同的粉彩色調與螺旋閃紋；灰縫細）。 */
export function pearlTiles(T, W3D, { size = 1024, seed = 4 } = {}) {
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
  return { map: mk(T, W3D, size, size, (g, w, h) => draw(g, w, h, 'color')), bump: mk(T, W3D, size, size, (g, w, h) => draw(g, w, h, 'bump'), { linear: true }) };
}

/** 橢圓波浪地毯（沙色底、同心水波、中央扇貝徽章、貝殼緣邊）。 */
export function rugWave(T, W3D, { w = 1024, h = 700 } = {}) {
  return mk(T, W3D, w, h, (g) => {
    g.fillStyle = '#e8d6ae'; g.fillRect(0, 0, w, h); const cx = w / 2, cy = h / 2;
    const el = (rx, ry, fill, stroke, lw) => { g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, TAU); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); } };
    el(w * 0.5, h * 0.5, '#f4e8c8'); el(w * 0.485, h * 0.485, null, '#2bb5ad', 10); el(w * 0.46, h * 0.46, '#fff4dc'); 
    for (let k = 0; k < 6; k++) { const f = 0.43 - k * 0.055; el(w * f, h * f, k % 2 ? '#f6d2b8' : '#bfe6e0'); }
    g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 3; for (let k = 0; k < 6; k++) { const f = 0.43 - k * 0.055; g.beginPath(); for (let a = 0; a < TAU; a += 0.05) { const rr = 1 + 0.015 * Math.sin(a * 24); const px = cx + Math.cos(a) * w * f * rr, py = cy + Math.sin(a) * h * f * rr; a ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke(); }
    g.save(); g.translate(cx, cy); g.fillStyle = '#ff8e84'; for (let k = 0; k < 11; k++) { const a = Math.PI + (k / 10) * Math.PI; g.save(); g.rotate(a + Math.PI / 2); g.beginPath(); g.ellipse(0, -70, 16 + k % 2 * 3, 68, 0, 0, TAU); g.fillStyle = k % 2 ? '#ff9a8e' : '#ffd0c0'; g.fill(); g.restore(); } g.fillStyle = '#ffd98a'; g.beginPath(); g.arc(0, 8, 24, 0, TAU); g.fill(); g.restore();
    g.globalAlpha = 0.06; g.fillStyle = '#000'; for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1); g.globalAlpha = 1;
  }, { clamp: true });
}

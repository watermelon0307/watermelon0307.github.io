// 共同畫板的畫法：同一個動作在每個人的裝置上畫出來一樣。邊畫邊畫（一段一段接上去）和事後重畫走同一段程式。
//   strokeOn(ctx, op, 從第幾點, 狀態)  畫一筆的線條本身（不含濃度）   apply(ctx, op, 草稿紙)  把一個動作完整地畫到圖層上
//   Easel  一張紙的三層：draw(op) 疊上去、rebuild(層, 取清單) 整層重畫（分段做，不卡住手指）、flat(選項) 合成一張
import { unpackPoints, unpackArea, boxOf, dark, FRAMES } from './draw-model.mjs';

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const rand = (seed) => { let a = seed >>> 0 || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const seedOf = (s) => { let n = 7; for (const c of String(s)) n = (n * 31 + c.charCodeAt(0)) >>> 0; return n; };
const rgb = (c) => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };

// ---------- 鉛筆的紙紋：一格不是有就是沒有，重複疊不會越來越深 ----------
let grainBits = null; const tints = new Map();
function grain(color) {
  const hit = tints.get(color); if (hit) return hit;
  const N = 192;
  if (!grainBits) {   // 粗顆粒＋細顆粒，邊緣接得起來
    const r = rand(20261223), low = Array.from({ length: 48 * 48 }, r); grainBits = new Uint8Array(N * N);
    const at = (x, y) => low[(y % 48) * 48 + (x % 48)];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / 4, v = y / 4, i = u | 0, j = v | 0, a = u - i, b = v - j, s = (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; grainBits[y * N + x] = s * .55 + r() * .45 > .26 ? 1 : 0; }
  }
  const c = canvas(N, N), g = c.getContext('2d'), im = g.createImageData(N, N), [R, G, B] = rgb(color);
  for (let i = 0; i < N * N; i++) { im.data[i * 4] = R; im.data[i * 4 + 1] = G; im.data[i * 4 + 2] = B; im.data[i * 4 + 3] = grainBits[i] ? 255 : 0; }
  g.putImageData(im, 0, 0); if (tints.size > 24) tints.delete(tints.keys().next().value); tints.set(color, c); return c;
}
const puffs = new Map();
function puff(color) {
  const hit = puffs.get(color); if (hit) return hit;
  const c = canvas(128, 128), g = c.getContext('2d'), k = g.createRadialGradient(64, 64, 0, 64, 64, 64), [R, G, B] = rgb(color);
  for (const [at, a] of [[0, 1], [.25, .82], [.5, .42], [.75, .12], [1, 0]]) k.addColorStop(at, `rgba(${R},${G},${B},${a})`);
  g.fillStyle = k; g.fillRect(0, 0, 128, 128); if (puffs.size > 24) puffs.delete(puffs.keys().next().value); puffs.set(color, c); return c;
}

const wide = { pencil: (p) => .62 + p * .66, ink: (p) => .2 + p * 1.36, marker: () => 1, eraser: () => 1, soft: (p) => .7 + p * .6 };
/** 一筆的線條。st 是接著畫用的狀態（噴槍要記得上一團在哪）；回傳畫到第幾點 */
export function strokeOn(g, op, from = 0, st = {}) {
  const pts = (op.pts ||= unpackPoints(op.p)), n = pts.length, W = wide[op.b] || wide.ink; if (!n || from >= n) return n;
  if (op.b === 'soft') {
    const im = puff(op.c), step = Math.max(1.5, op.w * .11), put = (x, y, p) => { const r = op.w * W(p) / 2; g.globalAlpha = .05 + p * .12; g.drawImage(im, x - r, y - r, r * 2, r * 2); };
    if (!from) { put(pts[0][0], pts[0][1], pts[0][2]); st.left = step; from = 1; }
    for (let i = from; i < n; i++) { const [x0, y0, p0] = pts[i - 1], [x1, y1, p1] = pts[i], d = Math.hypot(x1 - x0, y1 - y0); let at = st.left; while (at <= d) { const k = at / d; put(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, p0 + (p1 - p0) * k); at += step; } st.left = at - d; }
    g.globalAlpha = 1; return n;
  }
  let ink = op.b === 'eraser' ? '#000' : op.c;
  if (op.b === 'pencil') { ink = g.createPattern(grain(op.c), 'repeat'); const s = seedOf(op.i); try { ink.setTransform(new DOMMatrix([1, 0, 0, 1, s % 191, (s >> 8) % 189])); } catch { /* 舊瀏覽器：紋路固定在同一個位置 */ } }
  g.strokeStyle = g.fillStyle = ink; g.lineCap = 'round'; g.lineJoin = 'round';
  if (!from) { const [x, y, p] = pts[0]; g.beginPath(); g.arc(x, y, Math.max(.4, op.w * W(p) / 2), 0, 7); g.fill(); from = 1; }
  for (let i = from; i < n; i++) {
    const a = pts[i - 2] || pts[i - 1], b = pts[i - 1], c = pts[i];
    g.lineWidth = Math.max(.8, op.w * (W(b[2]) + W(c[2])) / 2); g.beginPath();
    if (i === 1) g.moveTo(b[0], b[1]); else { g.moveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); g.quadraticCurveTo(b[0], b[1], (b[0] + c[0]) / 2, (b[1] + c[1]) / 2); }
    if (i === 1) g.lineTo((b[0] + c[0]) / 2, (b[1] + c[1]) / 2);
    g.stroke();
  }
  const y = pts[n - 1], z = pts[n - 2]; if (z) { g.lineWidth = Math.max(.8, op.w * W(y[2])); g.beginPath(); g.moveTo((z[0] + y[0]) / 2, (z[1] + y[1]) / 2); g.lineTo(y[0], y[1]); g.stroke(); }
  return n;
}
/** 這支筆要不要先畫在草稿紙上、整筆好了才疊上去（半透明的筆，同一筆不會自己疊深） */
export const layered = (op) => op.k === 's' && op.b !== 'eraser' && (op.b === 'marker' || op.b === 'soft' || +(op.o ?? 1) < 1);

// ---------- 字與對話框 ----------
const FONT = '"PingFang TC","Noto Sans TC","Microsoft JhengHei","Hiragino Sans",sans-serif', EDGE = '#1d2430';
function lay(g, op) {
  g.font = `600 ${op.w}px ${FONT}`; const max = op.v ? 7 : 8, out = [];
  for (const line of String(op.t).split('\n')) { const cs = [...line]; if (/^[\x20-\x7e]+$/.test(line)) { let cur = ''; for (const w of line.split(' ')) { if (cur && (cur + ' ' + w).length > 14) { out.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w; } out.push(cur); } else { const rows = Math.ceil(cs.length / max) || 1, per = Math.ceil(cs.length / rows); for (let i = 0; i < cs.length; i += per) out.push(cs.slice(i, i + per).join('')); } }
  const lines = out.slice(0, 12), lh = op.w * 1.34;
  if (op.v) { const tall = Math.max(...lines.map((l) => [...l].length)) * op.w * 1.08; return { lines, lh, w: lines.length * lh, h: tall }; }
  return { lines, lh, w: Math.max(...lines.map((l) => g.measureText(l).width)), h: lines.length * lh };
}
const TURN = { '…': 1, '—': 1, '－': 1, '～': 1, '~': 1, '-': 1, '（': 1, '）': 1, '「': 1, '」': 1, '『': 1, '』': 1, 'ー': 1 };
export function textOn(g, op) {
  g.save(); const L = lay(g, op), { x, y, w: size } = op, b = op.b;
  if (b !== 'plain') {
    const px = size * (b === 'box' ? .5 : .8), py = size * (b === 'box' ? .34 : .7), rx = b === 'box' ? L.w / 2 + px : (L.w / 2 + px * .4) * 1.24, ry = b === 'box' ? L.h / 2 + py : (L.h / 2 + py * .4) * 1.24;
    g.lineWidth = Math.max(2.5, size * .075); g.strokeStyle = EDGE; g.fillStyle = '#fff'; g.lineJoin = 'round';
    const tail = op.q && b !== 'box' ? { 1: [-1, 1], 2: [1, 1], 3: [-1, -1], 4: [1, -1] }[op.q] : null, body = new Path2D(), r = rand(seedOf(op.i));
    if (b === 'box') body.rect(x - rx, y - ry, rx * 2, ry * 2);
    else if (b === 'say') body.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    else { const N = b === 'think' ? Math.max(9, Math.round((rx + ry) / size * 1.7)) : Math.max(14, Math.round((rx + ry) / size * 2.6)); const at = (i, k = 1) => { const t = (i / N) * Math.PI * 2 - Math.PI / 2; return [x + Math.cos(t) * rx * k, y + Math.sin(t) * ry * k]; };
      if (b === 'think') { body.moveTo(...at(0)); for (let i = 0; i < N; i++) { const [mx, my] = at(i + .5, 1.2), [nx, ny] = at(i + 1); body.quadraticCurveTo(mx, my, nx, ny); } } else { body.moveTo(...at(0, 1.02)); for (let i = 0; i < N; i++) { body.lineTo(...at(i + .5, 1.24 + r() * .2)); body.lineTo(...at(i + 1, 1.02)); } }
      body.closePath(); }
    if (tail && b === 'think') { for (const [k, s] of [[1.12, .2], [1.32, .12]]) { const c = new Path2D(); c.arc(x + tail[0] * rx * .72 * k, y + tail[1] * ry * k, size * s, 0, 7); g.fill(c); g.stroke(c); } }
    if (tail && b !== 'think') {   // 尾巴：先畫尾巴、再畫框，最後把框線在尾巴根部的那一小段蓋掉
      const bx = x + tail[0] * rx * .42, by = y + tail[1] * ry * .9, d = tail[1] * size, t = new Path2D(); t.moveTo(bx - size * .36, by - d * .1); t.quadraticCurveTo(bx, by + d * .7, x + tail[0] * (rx * .62 + size * .3), by + d * 1.25); t.quadraticCurveTo(bx + size * .34, by + d * .6, bx + size * .42, by - d * .1);
      g.fill(t); g.stroke(t); g.fill(body); g.stroke(body); g.save(); g.clip(t); g.beginPath(); g.ellipse(bx + size * .03, by, size * .3, size * .3, 0, 0, 7); g.fill(); g.restore();
    }
    else { g.fill(body); g.stroke(body); }
  }
  g.fillStyle = op.c; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (b === 'plain') { g.strokeStyle = dark(op.c) ? 'rgba(255,255,255,.9)' : 'rgba(29,36,48,.55)'; }
  if (op.v) L.lines.forEach((line, i) => { const cx = x + L.w / 2 - L.lh * (i + .5), cs = [...line]; let cy = y - L.h / 2 + size * .54; for (const ch of cs) { if (TURN[ch]) { g.save(); g.translate(cx, cy); g.rotate(Math.PI / 2); g.fillText(ch, 0, 0); g.restore(); } else if (/[，。、]/.test(ch)) g.fillText(ch, cx + size * .55, cy - size * .5); else g.fillText(ch, cx, cy); cy += size * 1.08; } });
  else L.lines.forEach((line, i) => g.fillText(line, x, y - L.h / 2 + L.lh * (i + .5)));
  g.restore();
}

/** 把一個動作畫到圖層上。scratch：跟紙一樣大的草稿紙（用完是空的） */
export function apply(g, op, scratch, tint) {
  g.save();
  if (tint) op = { ...op, c: tint, box: op.box, pts: op.pts, area: op.area };
  if (op.k === 't') textOn(g, op);
  else if (op.k === 'f') {
    const a = (op.area ||= unpackArea(op.p)), m = canvas(a.w, a.h), k = m.getContext('2d'); k.fillStyle = op.c; for (const [x, y, n] of a.spans) k.fillRect(x, y, n, 1);
    g.globalAlpha = +(op.o ?? 1); g.globalCompositeOperation = a.over ? 'source-over' : 'destination-over'; g.imageSmoothingEnabled = true; g.drawImage(m, a.x * a.cell, a.y * a.cell, a.w * a.cell, a.h * a.cell);
  } else if (layered(op)) {
    const s = scratch.getContext('2d'), W = scratch.width, H = scratch.height; strokeOn(s, op);
    const b = boxOf(op), x = Math.max(0, Math.floor(b[0])), y = Math.max(0, Math.floor(b[1])), w = Math.min(W, Math.ceil(b[2])) - x, h = Math.min(H, Math.ceil(b[3])) - y;
    if (w > 0 && h > 0) { g.globalAlpha = +(op.o ?? 1); if (op.b === 'marker') g.globalCompositeOperation = 'multiply'; g.drawImage(scratch, x, y, w, h, x, y, w, h); }
    s.clearRect(b[0] - 2, b[1] - 2, b[2] - b[0] + 4, b[3] - b[1] + 4);
  } else { if (op.b === 'eraser') g.globalCompositeOperation = 'destination-out'; strokeOn(g, op); }
  g.restore();
}

/** 漫畫的格子：格子外面蓋成紙的顏色，框線畫在最上面 */
export function frameOn(g, W, H, id, paper) {
  const f = FRAMES[id]; if (!f) return; g.save(); const p = new Path2D(); p.rect(0, 0, W, H); for (const [x, y, w, h] of f.at) p.rect(x * W, y * H, w * W, h * H);
  g.fillStyle = paper; g.fill(p, 'evenodd'); g.strokeStyle = dark(paper) ? '#dfe6ef' : EDGE; g.lineWidth = Math.max(2, W / 260); for (const [x, y, w, h] of f.at) g.strokeRect(x * W, y * H, w * W, h * H); g.restore();
}

const KEEP = 64, BEHIND = 24, tick = () => new Promise((r) => setTimeout(r));
export class Easel {
  constructor(W, H) { this.W = W; this.H = H; this.scratch = canvas(W, H); this.layers = [0, 1, 2].map(() => { const cv = canvas(W, H); return { cv, g: cv.getContext('2d', { willReadFrequently: false }), chk: null, count: 0, turn: 0 }; }); }
  /** 疊上去（呼叫的人確定它是這一層的最後一個） */
  draw(op) { const L = this.layers[op.l]; apply(L.g, op, this.scratch); L.count++; if (L.busy) return; if (L.count - (L.chk?.n || 0) > KEEP) this.#mark(L, L.count, op.i); }
  #mark(L, n, last) { L.chk ||= { cv: canvas(this.W, this.H) }; const g = L.chk.cv.getContext('2d'); g.clearRect(0, 0, this.W, this.H); g.drawImage(L.cv, 0, 0); L.chk.n = n; L.chk.last = last; }
  /** 整層重畫。list()：這一層現在的動作；分段做，做的時候又有新的就接著畫 */
  async rebuild(l, list, onpart) {
    const L = this.layers[l], turn = ++L.turn; L.busy = true;
    const back = (this.back ||= []).pop() || canvas(this.W, this.H), g = back.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.W, this.H);
    let ops = list(), i = 0, t = performance.now(); const c = L.chk;
    if (c && c.n && c.n <= ops.length && ops[c.n - 1].i === c.last) { g.drawImage(c.cv, 0, 0); i = c.n; } else if (c) c.n = 0;
    const own = this.spare ||= canvas(this.W, this.H);
    for (; ;) {
      if (L.turn !== turn) { this.back.push(back); return false; }
      if (i >= ops.length) { const now = list(); if (now.length <= ops.length) break; ops = now; continue; }
      apply(g, ops[i], own); i++;
      if (i === ops.length - BEHIND && i > 8) { L.chk ||= { cv: canvas(this.W, this.H) }; const k = L.chk.cv.getContext('2d'); k.clearRect(0, 0, this.W, this.H); k.drawImage(back, 0, 0); L.chk.n = i; L.chk.last = ops[i - 1].i; }
      if (performance.now() - t > 14) { onpart?.(i / ops.length); await tick(); t = performance.now(); }
    }
    L.g.clearRect(0, 0, this.W, this.H); L.g.drawImage(back, 0, 0); L.count = ops.length; L.busy = false; this.back.push(back); return true;
  }
  /** 合成一張：{ paper 紙色或 null, side 最長邊, frame, hide:[不要的層] } */
  flat({ paper = '#ffffff', side, frame, hide = [] } = {}) {
    const k = side ? Math.min(1, side / Math.max(this.W, this.H)) : 1, c = canvas(this.W * k, this.H * k), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; if (paper) { g.fillStyle = paper; g.fillRect(0, 0, c.width, c.height); }
    g.scale(c.width / this.W, c.height / this.H); this.layers.forEach((L, i) => { if (!hide.includes(i)) g.drawImage(L.cv, 0, 0); }); if (frame) frameOn(g, this.W, this.H, frame, paper || '#ffffff'); return c;
  }
  free() { for (const c of [this.scratch, this.spare, ...(this.back || []), ...this.layers.flatMap((L) => [L.cv, L.chk?.cv])]) if (c) c.width = c.height = 1; }
}
/** 一支筆的樣子（工具面板的示範） */
export function sample(cv, op) {
  const k = devicePixelRatio || 1, w = cv.clientWidth || 240, h = cv.clientHeight || 56; cv.width = w * k; cv.height = h * k; const g = cv.getContext('2d'); g.scale(k, k); const pts = []; for (let i = 0; i <= 40; i++) { const t = i / 40; pts.push([24 + (w - 48) * t, h / 2 + Math.sin(t * Math.PI * 2) * h * .17, .25 + Math.sin(t * Math.PI) * .6]); }
  const s = canvas(cv.width, cv.height); s.getContext('2d').scale(k, k); const o = { ...op, k: 's', i: 'sample1', p: '', pts, box: null }; g.save(); strokeOn(s.getContext('2d'), o); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = +(op.o ?? 1); g.drawImage(s, 0, 0); g.restore();
}

// 把一頁手帳畫成 PNG。照內容重畫一次，不是截圖，所以縮小看的時候存出來也清楚。
import { html, render } from '../../core/lib.mjs';
import { toDate, WEEK } from '../../core/time.mjs';
import { blobs } from '../../core/blobs.mjs';
import { Chizu, ChizuFace } from '../../mascot/index.mjs';
import { inkPath } from '../../canvas/ink.mjs';
import { W, H, INK, linesOf } from './data.mjs';
import { lead, strokeStyle } from './page.mjs';
import { stickerSVG, tapeSVG } from './stickers.mjs';

const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('圖片讀不出來')); i.src = src; }), svgImg = (s) => load('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s));
const PAPER = { plain: '#FFFDF8', line: '#FFFDF8', dot: '#FFFDF8', grid: '#FFFDF8', kraft: '#DDC3A0', pink: '#FBEBEC', blue: '#EAF3F8', night: '#2E2C33' }, FONT = { hand: "'Iansui','Huninn','Kaiti TC',cursive", round: "'Huninn','PingFang TC',sans-serif", serif: "'Songti TC','Noto Serif TC',Georgia,serif", ui: "'Inter','Noto Sans TC','PingFang TC',sans-serif" };
// 芝芝的顏色寫在樣式表裡，搬進圖片前要把算好的樣式抄進去
async function mascotImg(node, size) {
  const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:-999px;top:0'; document.body.append(box); render(node, box); await new Promise((r) => requestAnimationFrame(r)); const svg = box.querySelector('svg'), copy = svg.cloneNode(true), a = [svg, ...svg.querySelectorAll('*')], b = [copy, ...copy.querySelectorAll('*')];
  a.forEach((n, i) => { const s = getComputedStyle(n), t = b[i]; t.removeAttribute('class'); t.setAttribute('style', ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'opacity', 'fill-opacity'].map((k) => `${k}:${s.getPropertyValue(k)}`).join(';')); }); const v = svg.viewBox.baseVal; copy.setAttribute('width', size); copy.setAttribute('height', (size * v.height) / v.width); copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); render(null, box); box.remove(); return svgImg(new XMLSerializer().serializeToString(copy));
}
export function wrap(c, text, width) { const out = []; for (const para of text.split('\n')) { let line = ''; for (const w of para.match(/[A-Za-z0-9'’.,!?%$-]+\s*|[\s\S]/gu) || ['']) { if (line && c.measureText(line + w.trimEnd()).width > width && !/^[，。、；：！？）」』…]/.test(w)) { out.push(line); line = w.trimStart(); } else line += w; } out.push(line); } return out; }

export async function toPNG(date, j, scale = 3) {
  const cv = document.createElement('canvas'); cv.width = W * scale; cv.height = H * scale; const c = cv.getContext('2d'), paper = j?.paper || 'plain', dark = paper === 'night', ink = dark ? '#F4EEDF' : INK[0], soft = dark ? '#FFFFFF' : '#8A7A66'; c.scale(scale, scale); c.fillStyle = PAPER[paper] || PAPER.plain; c.fillRect(0, 0, W, H); c.textBaseline = 'middle';
  const text = (j?.elements || []).map((e) => e.text || '').join('') + linesOf('schedule', date).map((x) => x.text).join('') + '0123456789年月日星期'; await Promise.all(['hand', 'round'].map((f) => document.fonts.load(`20px ${FONT[f].split(',')[0]}`, text).catch(() => 0))); await document.fonts.load("600 44px 'Inter'", '0123456789').catch(() => 0);
  c.strokeStyle = c.fillStyle = soft; c.globalAlpha = 0.24; c.lineWidth = 1; if (paper === 'line') for (let y = 130; y < H - 20; y += 30) { c.beginPath(); c.moveTo(24, y - 0.5); c.lineTo(W - 24, y - 0.5); c.stroke(); } if (paper === 'dot') { c.globalAlpha = 0.5; for (let y = 10; y < H; y += 20) for (let x = 20; x < W; x += 20) { c.beginPath(); c.arc(x, y, 1, 0, 7); c.fill(); } } if (paper === 'grid') { c.globalAlpha = 0.16; for (let y = 0.5; y < H; y += 20) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); } for (let x = 0.5; x < W; x += 20) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); } } c.globalAlpha = 1;
  const d = toDate(date); c.fillStyle = ink; c.font = `600 48px ${FONT.ui}`; c.fillText(String(d.getDate()), 30, 54); const nx = 30 + c.measureText(String(d.getDate())).width + 12; c.font = `400 14px ${FONT.ui}`; c.globalAlpha = 0.72; c.fillText(`${d.getFullYear()} 年 ${d.getMonth() + 1} 月`, nx, 44); c.fillText(`星期${WEEK[d.getDay()]}`, nx, 64); c.globalAlpha = 1; if (j?.mood) c.drawImage(await mascotImg(html`<${ChizuFace} mood=${j.mood} size=${54} still wear=${{}} />`, 160), W - 84, 26, 54, 53);
  for (const e of j?.elements || []) {
    c.save(); const h = e.h || lead(e); c.translate(e.x + e.w / 2, e.y + h / 2); c.rotate(((e.r || 0) * Math.PI) / 180); c.translate(-e.w / 2, -h / 2);
    if (e.type === 'text' && e.text) words(c, e, h, ink); else if (e.type === 'live') { c.font = `400 ${e.size}px ${FONT.hand}`; linesOf(e.of, date).forEach((x, i) => { const y = 15 + i * 30; let tx = 0; if (x.k) { c.fillStyle = soft; c.fillText(x.k, 0, y); tx = 58; } if (x.on !== undefined) { c.strokeStyle = ink; c.lineWidth = 1.6; c.strokeRect(1, y - 7, 13, 13); if (x.on) { c.beginPath(); c.moveTo(3, y); c.lineTo(7, y + 4); c.lineTo(15, y - 8); c.stroke(); } tx = 22; } c.fillStyle = ink; let s = x.text; while (s.length > 1 && c.measureText(s).width > e.w - tx) s = s.slice(0, -1); c.fillText(s === x.text ? s : s.slice(0, -1) + '…', tx, y); }); }
    else if (e.type === 'sticker') { c.shadowColor = 'rgba(70,50,30,.22)'; c.shadowBlur = 3 * scale; c.shadowOffsetY = scale; const im = e.name.startsWith('chizu:') ? await mascotImg(html`<${Chizu} pose=${e.name.slice(6)} mood=${e.mood || 'idle'} size=${120} still />`, 480) : await svgImg(stickerSVG(e.name, e.color, 480)), ih = (e.w * im.height) / im.width, fit = Math.min(1, h / ih); c.drawImage(im, (e.w - e.w * fit) / 2, (h - ih * fit) / 2, e.w * fit, ih * fit); }
    else if (e.type === 'tape') c.drawImage(await svgImg(tapeSVG(e.pattern, e.color, Math.round(e.w), e.h, 3)), 0, 0, e.w, h); else if (e.type === 'photo' && e.blobId) await picture(c, e, h); else if (e.type === 'ink') { c.scale(e.w / e.bw, h / e.bh); for (const s of e.strokes) { const st = strokeStyle(s); c.fillStyle = st.fill; c.globalAlpha = st.opacity; c.save(); c.translate(s.x, s.y); c.fill(new Path2D(inkPath(s))); c.restore(); } }
    c.restore();
  }
  return new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error('圖片太大，存不出來'))), 'image/png'));
}
function words(c, e, h, ink) {
  const pad = e.bg?.kind === 'note' ? 12 : 0, lh = lead(e); if (pad) { c.fillStyle = e.bg.color; c.fillRect(0, 0, e.w, h); } c.font = `400 ${e.size}px ${FONT[e.font] || FONT.hand}`; c.textAlign = e.align || 'left'; const x = e.align === 'center' ? e.w / 2 : e.align === 'right' ? e.w - pad : pad;
  wrap(c, e.text, e.w - pad * 2 + 1).forEach((s, i) => { const y = pad + lh * i + lh / 2; if (e.bg?.kind === 'mark') { const w = c.measureText(s).width, x0 = e.align === 'center' ? x - w / 2 : e.align === 'right' ? x - w : x; c.fillStyle = e.bg.color; c.globalAlpha = 0.6; c.fillRect(x0 - 2, y, w + 4, e.size * 0.5); c.globalAlpha = 1; } c.fillStyle = e.color || (pad ? INK[0] : ink); c.fillText(s, x, y); });
}
async function picture(c, e, h) {
  const b = await blobs.blob(e.blobId); if (!b) return; const u = URL.createObjectURL(b); try { const im = await load(u), f = e.frame || 'white', p = f === 'white' ? 7 : f === 'polaroid' ? 9 : 0, pb = f === 'polaroid' ? 34 : p, w = e.w - p * 2, hh = h - p - pb, k = Math.max(w / im.naturalWidth, hh / im.naturalHeight), sw = w / k, sh = hh / k; if (p) { c.shadowColor = 'rgba(70,50,30,.2)'; c.shadowBlur = 18; c.shadowOffsetY = 5; c.fillStyle = '#FFFDFA'; c.fillRect(0, 0, e.w, h); c.shadowColor = 'transparent'; } c.beginPath(); if (f === 'round') c.ellipse(e.w / 2, h / 2, e.w / 2, h / 2, 0, 0, 7); else c.rect(p, p, w, hh); c.clip(); c.drawImage(im, (im.naturalWidth - sw) / 2, (im.naturalHeight - sh) / 2, sw, sh, p, p, w, hh); } finally { URL.revokeObjectURL(u); }
}

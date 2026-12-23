// 真的像素格：把字、照片、風景變成一格一格的小圖，再整數倍放大。像素遊戲、像素身分證共用。
//
//   pxText('阿落', { size:16, color:'#fff', unit:2 })   → <canvas>（一格＝2 CSS px；讀屏念得到原本的字）
//   pxPhoto(圖片網址, 64, { unit:2, levels:6 })          → <canvas>（照片縮成 64 格、減色）
//   pxPix(Pix, unit)                                     → <canvas>（os/mini/pix.mjs 的像素圖）
// 字型：先用系統字放大四倍畫，再看每一格蓋到多少決定要不要點亮，所以不用另外下載點陣字，任何手機都一樣。
import { h } from '../social/kit.mjs';
const FONT = '"PingFang TC", "Noto Sans TC", "Microsoft JhengHei", "WenQuanYi Zen Hei", sans-serif', K = 4;
const pen = (() => { let c = null; return (w, hh) => { c ||= document.createElement('canvas'); c.width = w; c.height = hh; return c.getContext('2d', { willReadFrequently: true }); }; })();
const place = (cv, w, hh, unit) => { cv.width = w; cv.height = hh; cv.style.width = w * unit + 'px'; cv.style.height = hh * unit + 'px'; cv.style.imageRendering = 'pixelated'; return cv.getContext('2d'); };

/** 把字排成幾行。wide：一行最多幾格 */
function wrap(g, text, wide, max) {
  const out = []; let s = '';
  for (const ch of [...text]) { if (ch === '\n' || (s && g.measureText(s + ch).width > wide * K && !/^[，。、！？：；」』）…]$/.test(ch))) { out.push(s); s = ch === '\n' ? '' : ch.trimStart(); } else s += ch; }
  if (s) out.push(s); if (out.length <= max) return out; const cut = out.slice(0, max); let last = cut[max - 1]; while (last && g.measureText(last + '…').width > wide * K) last = [...last].slice(0, -1).join(''); cut[max - 1] = last + '…'; cut.short = true; return cut;
}
/** 畫字；回傳的 canvas 可以直接放進 h() */
export function pxText(text, { size = 12, color = '#fff', unit = 2, wide = 400, lines = 1, weight = 500, lead = 1.3, cls = '', label = true } = {}) {
  const el = h('canvas.px-t', { key: 'x' + text + size + color + wide + lines, keep: true, class: cls, role: label ? 'img' : null, 'aria-label': label ? text : null, 'aria-hidden': label ? null : 'true' });
  const font = weight + ' ' + size * K + 'px ' + FONT; let g = pen(8, 8); g.font = font; const l = wrap(g, String(text || ' '), wide, lines), step = Math.round(size * lead), w = Math.max(1, ...l.map((x) => Math.ceil(g.measureText(x).width / K) + 1)), H = step * (l.length - 1) + Math.round(size * 1.22);
  if (l.short) el.dataset.cut = '1';   // 放不下、被截短了：名片裡面會再列一次完整的
  g = pen(w * K, H * K); g.font = font; g.textBaseline = 'alphabetic'; g.fillStyle = '#000'; l.forEach((x, i) => g.fillText(x, 0, (i * step + size * .96) * K));
  const src = g.getImageData(0, 0, w * K, H * K).data, o = place(el, w, H, unit), im = o.createImageData(w, H), [r, gg, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  for (let y = 0; y < H; y++) for (let x = 0; x < w; x++) { let n = 0; for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) n += src[((y * K + j) * w * K + x * K + i) * 4 + 3]; if (n / (K * K) > (size > 13 ? 104 : 116)) im.data.set([r, gg, b, 255], (y * w + x) * 4); }
  o.putImageData(im, 0, 0); return el;
}
export const pxPix = (pix, unit = 2, cls = '', key = 'pix') => { const el = h('canvas.px-t', { key, keep: true, class: cls, 'aria-hidden': 'true' }), g = place(el, pix.w, pix.h, unit); g.putImageData(new ImageData(new Uint8ClampedArray(pix.d.buffer.slice(0)), pix.w, pix.h), 0, 0); return el; };
/** 照片 → 像素。回傳 { el, wait } */
export function pxPhoto(url, w, { hh = w, unit = 2, levels = 7, key = 'ph', cls = '' } = {}) {
  const el = h('canvas.px-t', { key, keep: true, class: cls, 'aria-hidden': 'true' }), g = place(el, w, hh, unit);
  const wait = Promise.resolve(url).then((u) => (u ? new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = u; }) : null)).then((im) => {
    if (!im) return; const s = Math.min(im.width / w, im.height / hh), sw = w * s, sh = hh * s, big = pen(w * 4, hh * 4); big.imageSmoothingQuality = 'high'; big.drawImage(im, (im.width - sw) / 2, Math.max(0, (im.height - sh) * .22), sw, sh, 0, 0, w * 4, hh * 4);
    const d = big.getImageData(0, 0, w * 4, hh * 4).data, o = g.createImageData(w, hh), q = 255 / (levels - 1), B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { const at = (y * w + x) * 4, dith = (B[(y % 4) * 4 + x % 4] / 16 - .47) * q * .42; for (let c = 0; c < 3; c++) { let n = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) n += d[((y * 4 + j) * w * 4 + x * 4 + i) * 4 + c]; o.data[at + c] = Math.round((n / 16 + dith) / q) * q; } o.data[at + 3] = 255; }
    g.putImageData(o, 0, 0);
  }).catch(() => el.classList.add('lost'));
  return { el, wait };
}

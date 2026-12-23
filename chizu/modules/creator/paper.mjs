// 匯出用的紙：在 canvas 上排字、放圖，再存成 PNG 或 PDF。設定圖、分鏡、著作權紀錄共用。
//   const s = page(1600, 1000, { bg });  s.words('字', { x, y, w, size, weight, color, lh, max }) → 下一行的 y;  s.image(img, { x, y, w, h, fit, r });  await savePNG(s, '名字')
import { download, toast } from '../../core/ui.mjs';

const FONT = "'Noto Sans TC','PingFang TC','Microsoft JhengHei',system-ui,sans-serif", SERIF = "'Noto Serif TC','Songti TC',serif";
const CLOSE = /[，。、；：？！）」』】》〉…—,.!?;:)\]}]/;
export function page(w, h, { bg = '#ffffff', scale = 2 } = {}) {
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(w * scale), height: Math.round(h * scale) }), c = canvas.getContext('2d'); c.scale(scale, scale); c.fillStyle = bg; c.fillRect(0, 0, w, h); c.textBaseline = 'alphabetic';
  const font = (o) => { c.font = `${o.weight || 400} ${o.size || 16}px ${o.serif ? SERIF : FONT}`; }, round = (x, y, bw, bh, r) => { c.beginPath(); if (c.roundRect) c.roundRect(x, y, bw, bh, r); else c.rect(x, y, bw, bh); };
  // 中文可以在任何字後面換行，英文單字不切開；標點不放在行首
  function lines(text, width) {
    const out = []; for (const para of String(text ?? '').split('\n')) { let line = ''; for (const part of para.match(/[A-Za-z0-9À-ɏ'’\-@._/]+|\s+|[\s\S]/gu) || ['']) { if (c.measureText(line + part).width > width && line && !(part.length === 1 && CLOSE.test(part))) { out.push(line.trimEnd()); line = part.trimStart(); } else line += part; } out.push(line); } return out;
  }
  const s = {
    canvas, c, w, h, scale, round,
    rect({ x, y, w: bw, h: bh, fill, stroke, r = 0, width = 1 }) { round(x, y, bw, bh, r); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(); } },
    line(x1, y1, x2, y2, color = '#ddd', width = 1) { c.strokeStyle = color; c.lineWidth = width; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); },
    width(text, o) { font(o); return c.measureText(String(text ?? '')).width; },
    tall(text, o) { font(o); return Math.min(o.max || Infinity, lines(text, o.w).length) * (o.lh || o.size * 1.6); },
    words(text, o) {
      font(o); c.fillStyle = o.color || '#2f2a25'; c.textAlign = o.align || 'left'; const lh = o.lh || o.size * 1.6, all = o.w ? lines(text, o.w) : [String(text ?? '')], show = all.slice(0, o.max || Infinity), px = o.align === 'center' ? o.x + (o.w || 0) / 2 : o.align === 'right' ? o.x + (o.w || 0) : o.x;
      if (show.length < all.length) { let t = show.at(-1); while (t && c.measureText(t + '…').width > o.w) t = t.slice(0, -1); show[show.length - 1] = t + '…'; }
      show.forEach((t, i) => c.fillText(t, px, o.y + o.size * 0.92 + (lh - o.size) / 2 + i * lh)); c.textAlign = 'left'; return o.y + show.length * lh;
    },
    upright(text, { x, y, size, color, weight = 600, gap = 1.12 }) { font({ size, weight }); c.fillStyle = color; c.textAlign = 'center'; [...String(text)].forEach((ch, i) => c.fillText(ch, x, y + size * 0.9 + i * size * gap)); c.textAlign = 'left'; return y + [...String(text)].length * size * gap; },
    image(img, { x, y, w: bw, h: bh, fit = 'cover', r = 0, at = [0.5, 0.14] }) {
      if (!img) return; const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, k = fit === 'cover' ? Math.max(bw / iw, bh / ih) : Math.min(bw / iw, bh / ih), dw = iw * k, dh = ih * k, dx = x + (bw - dw) * (fit === 'cover' ? at[0] : 0.5), dy = y + (bh - dh) * (fit === 'cover' ? at[1] : fit === 'stand' ? 1 : 0.5);
      c.save(); round(x, y, bw, bh, r); c.clip(); c.drawImage(img, dx, dy, dw, dh); c.restore();
    }
  };
  return s;
}
const blobOf = (canvas, type, q) => new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('這張圖太大，存不出來。試試小一點的尺寸。'))), type, q));
export const safeName = (t) => String(t || '未命名').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 60);
export async function savePNG(s, name) { download(await blobOf(s.canvas, 'image/png'), safeName(name) + '.png'); toast('圖片存好了', { icon: 'download' }); }
export async function pdfOf(pages, title) { const { makePDF } = await import('../canvas/pdf.mjs'), list = []; for (const p of pages) list.push({ jpeg: new Uint8Array(await (await blobOf(p.canvas, 'image/jpeg', 0.92)).arrayBuffer()), w: p.w, h: p.h }); return makePDF(list, { title }); }
export async function savePDF(pages, title) { download(new Blob([await pdfOf(pages, title)], { type: 'application/pdf' }), safeName(title) + '.pdf'); toast(`PDF 存好了，共 ${pages.length} 頁`, { icon: 'download' }); }
export const pngBlob = (s) => blobOf(s.canvas, 'image/png');

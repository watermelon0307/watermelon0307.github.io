// 圖片字幕怎麼蓋：取框邊的底色把原本的字蓋掉，用看得清楚的顏色寫上譯文，字縮到剛好放得下。
import { shortId } from '../../core/id.mjs';
import { wrap } from './draw.mjs';
const FONT = "'Noto Sans TC','PingFang TC','Microsoft JhengHei',sans-serif",
  lum = ([r, g, b]) => {
    const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  },
  contrast = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
  },
  css = (c) => `rgb(${c.map(Math.round).join(',')})`;

/** 框的底色（框邊一圈最常見的顏色）和字色（框裡離底色最遠、又看得清楚的） */
export function inkOf(g, W, H, b) {
  const x = Math.max(0, Math.floor(b.x * W)),
    y = Math.max(0, Math.floor(b.y * H)),
    w = Math.min(W - x, Math.max(2, Math.round(b.w * W))),
    h = Math.min(H - y, Math.max(2, Math.round(b.h * H))),
    { data } = g.getImageData(x, y, w, h),
    bins = new Map(),
    px = (i, j) => {
      const k = (j * w + i) * 4;
      return [data[k], data[k + 1], data[k + 2]];
    },
    count = (c) => {
      const k = c.map((v) => v >> 4).join();
      const e = bins.get(k) || [0, 0, 0, 0];
      e[0] += c[0];
      e[1] += c[1];
      e[2] += c[2];
      e[3]++;
      bins.set(k, e);
    };
  const sx = Math.max(1, Math.floor(w / 80)),
    sy = Math.max(1, Math.floor(h / 60));
  for (let i = 0; i < w; i += sx) {
    count(px(i, 0));
    count(px(i, h - 1));
  }
  for (let j = 0; j < h; j += sy) {
    count(px(0, j));
    count(px(w - 1, j));
  }
  const top = [...bins.values()].sort((a, c) => c[3] - a[3])[0],
    back = [top[0] / top[3], top[1] / top[3], top[2] / top[3]];
  let ink = null,
    far = 0;
  const seen = new Map();
  for (let j = 0; j < h; j += sy)
    for (let i = 0; i < w; i += sx) {
      const c = px(i, j),
        k = c.map((v) => v >> 5).join(),
        e = seen.get(k) || [c, 0];
      e[1]++;
      seen.set(k, e);
    }
  const all = [...seen.values()].reduce((n, e) => n + e[1], 0);
  for (const [c, n] of seen.values()) {
    if (n / all < 0.02) continue;
    const d = contrast(c, back);
    if (d > far) {
      far = d;
      ink = c;
    }
  }
  return { back, ink: ink && far >= 4 ? ink : lum(back) > 0.4 ? [38, 32, 28] : [255, 255, 255] };
}
/** 放得下的最大字級 → { size, rows } */
export function fitText(g, text, w, h, most = Infinity) {
  let a = 6,
    b = Math.max(7, Math.min(h, most)),
    best = null;
  for (let i = 0; i < 12; i++) {
    const s = (a + b) / 2;
    g.font = `600 ${s}px ${FONT}`;
    const rows = wrap(g, text, w);
    if (rows.length * s * 1.28 <= h && rows.every((r) => g.measureText(r).width <= w * 1.01)) {
      best = { size: s, rows };
      a = s;
    } else b = s;
  }
  if (best) return best;
  g.font = `600 6px ${FONT}`;
  return { size: 6, rows: wrap(g, text, w) };
}
/** 整張畫出來。cover 為 false 時就是原圖 */
export function paintPicture(g, img, W, H, boxes, { cover = true, source } = {}) {
  g.drawImage(img, 0, 0, W, H);
  if (!cover) return;
  const src = source || g;
  for (const b of boxes) {
    const text = b.tr || '';
    if (!text.trim()) continue;
    const k = b.ink ? { back: b.back, ink: b.ink } : inkOf(src, src.canvas.width, src.canvas.height, b),
      x = b.x * W,
      y = b.y * H,
      w = b.w * W,
      h = b.h * H,
      pad = Math.min(w, h) * 0.06,
      { size, rows } = fitText(g, text, w - pad * 2, h - pad, H * 0.12),
      left = b.align ? b.align === 'left' : w / h > 2.4;
    g.fillStyle = css(k.back);
    g.beginPath();
    if (g.roundRect) g.roundRect(x, y, w, h, Math.min(w, h) * 0.08);
    else g.rect(x, y, w, h);
    g.fill();
    g.fillStyle = css(k.ink);
    g.font = `600 ${size}px ${FONT}`;
    g.textBaseline = 'middle';
    g.textAlign = left ? 'left' : 'center';
    rows.forEach((r, i) => g.fillText(r, left ? x + pad : x + w / 2, y + h / 2 + (i - (rows.length - 1) / 2) * size * 1.28));
  }
}
/** 一行一行的字併成一塊一塊：左邊差不多對齊、行距不大的是同一段 */
export function blocksOf(lines) {
  const out = [];
  for (const l of [...lines].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const near = out.find(
      (b) =>
        l.y - (b.y + b.h) < l.h * 0.9 &&
        l.y - (b.y + b.h) > -l.h * 0.5 &&
        Math.min(b.x + b.w, l.x + l.w) - Math.max(b.x, l.x) > Math.min(b.w, l.w) * 0.4 &&
        Math.abs(b.lineH - l.h) < Math.max(b.lineH, l.h) * 0.5
    );
    if (near) {
      const x = Math.min(near.x, l.x),
        r = Math.max(near.x + near.w, l.x + l.w),
        d = Math.max(near.y + near.h, l.y + l.h);
      Object.assign(near, {
        x,
        w: r - x,
        h: d - near.y,
        text: near.text + (/[a-z,]$/i.test(near.text) ? ' ' : '\n') + l.text,
        lineH: (near.lineH + l.h) / 2
      });
    } else out.push({ ...l, lineH: l.h });
  }
  return out.map(({ lineH, ...b }) => {
    const p = lineH * 0.18,
      x = Math.max(0, b.x - p),
      y = Math.max(0, b.y - p);
    return { id: shortId(), x, y, w: Math.min(1 - x, b.w + p * 2), h: Math.min(1 - y, b.h + p * 2), text: b.text, tr: '' };
  });
}

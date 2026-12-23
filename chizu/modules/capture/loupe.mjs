// 像素放大鏡：手指會擋住要點的地方，所以把那一小塊放大顯示在旁邊。取色、裁切、掃描拉四個角都用它。
import { html, useRef, useLayoutEffect } from '../../core/lib.mjs';
import { hexOf } from '../../core/color.mjs';
import { loadCSS } from '../../core/ui/hooks.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const hexAt = (src, x, y) => {
  x = Math.max(0, Math.min(src.width - 1, Math.floor(x)));
  y = Math.max(0, Math.min(src.height - 1, Math.floor(y)));
  const d = src.getContext('2d').getImageData(x, y, 1, 1).data;
  return hexOf([d[0] / 255, d[1] / 255, d[2] / 255]);
};
/** 把 (x, y) 附近 cells×cells 點放大畫進 canvas；cross：畫十字（對角用），不然框出正中間那一點（取色用） */
export function drawLoupe(canvas, src, x, y, { cells = 13, cross = false } = {}) {
  const g = canvas.getContext('2d'),
    S = canvas.width,
    k = S / cells,
    cx = Math.floor(x),
    cy = Math.floor(y),
    half = (cells - 1) / 2;
  g.imageSmoothingEnabled = cross;
  g.fillStyle = '#8a8178';
  g.fillRect(0, 0, S, S);
  if (cross) g.drawImage(src, x - cells / 2, y - cells / 2, cells, cells, 0, 0, S, S);
  else g.drawImage(src, cx - half, cy - half, cells, cells, 0, 0, S, S);
  if (cross) {
    g.lineWidth = S / 90;
    for (const [c, w] of [
      ['rgba(255,255,255,.9)', 3],
      ['rgba(47,40,34,.9)', 1],
    ]) {
      g.strokeStyle = c;
      g.lineWidth = (S / 160) * w;
      g.beginPath();
      g.moveTo(S / 2, S * 0.3);
      g.lineTo(S / 2, S * 0.7);
      g.moveTo(S * 0.3, S / 2);
      g.lineTo(S * 0.7, S / 2);
      g.stroke();
    }
    return;
  }
  g.lineWidth = S / 80;
  g.strokeStyle = 'rgba(47,40,34,.95)';
  g.strokeRect(half * k - S / 160, half * k - S / 160, k + S / 80, k + S / 80);
  g.strokeStyle = 'rgba(255,255,255,.95)';
  g.strokeRect(half * k - S / 55, half * k - S / 55, k + S / 27, k + S / 27);
}
/** 浮在手指旁邊的放大鏡。at：手指在容器裡的位置 { x, y }；room：容器大小 { w, h }；px, py：圖上的點 */
export function Loupe({ src, px, py, at, room, label, cross, cells, size = 116 }) {
  const c = useRef(),
    above = at.y > size + 74,
    x = Math.max(8, Math.min(room.w - size - 8, at.x - size / 2)),
    y = above ? at.y - size - 58 : Math.min(room.h - size - 40, at.y + 58);
  useLayoutEffect(() => {
    if (c.current && src) drawLoupe(c.current, src, px, py, { cross, cells });
  });
  return html`<div class="cp-loupe" style=${{ transform: `translate(${Math.round(x)}px, ${Math.round(y)}px)`, width: size + 'px' }} aria-hidden="true"><canvas ref=${c} width=${size * 2} height=${size * 2} style=${{ width: size + 'px', height: size + 'px' }} />${label && html`<span>${label}</span>`}</div>`;
}

// 一張圖照它在板子上的樣子（裁切、翻轉、調整）放進任何大小的框。簡報、練習、小窗共用。
import { html } from '../../core/lib.mjs';
import { useBlobUrl } from '../../core/blobs.mjs';
import { cssOf } from './adjust.mjs';

const FULL = { x: 0, y: 0, w: 1, h: 1 };
/** 轉了 90 度的圖，寬高要對調 */
const quarter = (n) => ((Math.round((n.rot || 0) / 90) % 4) + 4) % 4;
export function fitBox(n, w, h) {
  const turned = quarter(n) % 2 === 1, r = turned ? n.h / n.w : n.w / n.h, wide = Math.min(w, h * r);
  return { w: wide, h: wide / r };
}
export function Shot({ n, w, h, src, gray, mirror, class: c }) {
  const own = useBlobUrl(src ? null : n.data.blobId), turn = quarter(n), box = fitBox(n, w, h), crop = n.data.crop || FULL;
  const inner = turn % 2 ? { w: box.h, h: box.w } : box;
  const x = !!n.data.flipX !== !!mirror ? -1 : 1, y = n.data.flipY ? -1 : 1;
  const filter = [cssOf({ ...n, ...inner }), (gray || n.data.gray) && 'grayscale(1)'].filter(Boolean).join(' ');
  return html`<div class=${'rb-shot ' + (c || '')} style=${{ width: box.w + 'px', height: box.h + 'px', opacity: n.style.opacity ?? 1 }}>
    <div style=${{ width: inner.w + 'px', height: inner.h + 'px', transform: `translate(-50%, -50%) rotate(${turn * 90}deg) scale(${x}, ${y})` }}>
      ${(src || own) && html`<img src=${src || own} alt=${n.data.alt || '參考圖'} draggable=${false} style=${{ width: inner.w / crop.w + 'px', height: inner.h / crop.h + 'px', left: (-crop.x * inner.w) / crop.w + 'px', top: (-crop.y * inner.h) / crop.h + 'px', filter }} />`}
    </div>
  </div>`;
}

// 把一個日子畫出來的元件：放在格子裡、整頁、小工具都用它。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { blobs } from '../../core/blobs.mjs';
import { cx, useSize } from '../../core/ui.mjs';
import { shrinkTo } from '../album/thumb.mjs';
import { decode } from '../countdown/photo.mjs';
import { photoOf } from '../home/life/photo.mjs';
import { faceOf, sayFace } from './data.mjs';
import { paint, ready } from './paint.mjs';

const kept = new Map();
/** 照片讀進來縮到夠用就好，最近的 16 張留著 */
export async function imageOf(id, side = 1400) {
  if (!id) return null; const key = id + side; if (kept.has(key)) return kept.get(key); const job = (async () => { try { const b = await blobs.get(id); return b ? (await shrinkTo(b, side))?.canvas || await decode(b) : null; } catch { return null; } })(); kept.set(key, job); if (kept.size > 16) kept.delete(kept.keys().next().value); return job;
}
export function Face({ a, style = a.style, class: c, idle }) {
  const box = useRef(), cv = useRef(), { w, h } = useSize(box), d = faceOf(a), id = photoOf(a), [done, set] = useState(false), key = JSON.stringify([d, style, id]);
  useEffect(() => { if (!w || !h || idle) return; let on = true; const k = Math.min(3, window.devicePixelRatio || 1); (async () => { const [img] = await Promise.all([imageOf(id, Math.max(w, h) * k > 900 ? 1800 : 900), ready(d)]), el = cv.current; if (!on || !el) return; el.width = Math.round(w * k); el.height = Math.round(h * k); paint(el.getContext('2d'), el.width, el.height, d, style, img); set(true); })(); return () => { on = false; }; }, [Math.round(w), Math.round(h), key, idle]);
  return html`<span ref=${box} class=${cx('ks-face', done && 'is-ok', c)} role="img" aria-label=${sayFace(d)}><canvas ref=${cv} aria-hidden="true" /></span>`;
}

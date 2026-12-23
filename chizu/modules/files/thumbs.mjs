// 縮圖：大張的照片縮小存起來，捲清單時才不會一次把幾十張原圖放進記憶體。看得到的才做，一次做兩張。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { blobs } from '../../core/blobs.mjs';
import { Icon, cx } from '../../core/ui.mjs';
import { typeInfo, secondsText } from './types.mjs';
import { thumbOf, keepThumb, setAbout, aboutOf } from './about.mjs';

/** 長檔名從中間省略：分得出來的常常是結尾（第三版、副檔名） */
export function Name({ name }) { const l = [...name], cut = l.length - 9; return cut < 6 ? html`<b>${name}</b>` : html`<b class="fx-nm"><span>${l.slice(0, cut).join('')}</span><span>${l.slice(cut).join('')}</span></b>`; }

const urls = new Map(), queue = []; let busy = 0;
const next = () => { while (busy < 2 && queue.length) { busy++; queue.pop()().finally(() => { busy--; next(); }); } };                 // 後來才捲到的先做
const later = (fn) => new Promise((ok) => { queue.push(() => fn().then(ok, () => ok(null))); next(); });
const canDraw = (r) => !!r.obj?.cover || (r.type === 'image' && !/^tiff?$/.test(r.ext)) || /^ps[db]$/.test(r.ext) || (r.ext === 'pdf' && r.size < 60e6);

async function small(blob, r) {
  const img = await createImageBitmap(blob), k = Math.min(1, 360 / Math.min(img.width, img.height)), w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k)), c = Object.assign(document.createElement('canvas'), { width: Math.min(w, 900), height: Math.min(h, 900) }); if (!aboutOf(r.id).w) setAbout(r.id, { w: img.width, h: img.height });
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, (c.width - w) / 2, (c.height - h) / 2, w, h); img.close?.(); const alpha = /^(png|webp|avif)$/.test(r.ext); return new Promise((ok) => c.toBlob(ok, alpha ? 'image/png' : 'image/jpeg', 0.82));
}
// 有些程式存的 PSD 沒有附小圖，就拿裡面的合成圖自己縮
async function fromPsd(b) { const m = await import('./bits.mjs'), p = await m.readPsd(b); if (p.thumb) return p.thumb; const x = await m.psdPixels(b, p, 480); if (!x) return null; const c = Object.assign(document.createElement('canvas'), { width: x.w, height: x.h }); c.getContext('2d').putImageData(new ImageData(x.data, x.w, x.h), 0, 0); return new Promise((ok) => c.toBlob(ok, 'image/png')); }
async function make(r) {
  if (r.obj?.cover) return blobs.url(r.obj.cover); if (r.type === 'image' && (r.size < 160e3 || /^(svg|gif|ico)$/.test(r.ext))) return blobs.url(r.id);
  const old = await thumbOf(r.id); if (old instanceof Blob) return URL.createObjectURL(old); const b = await blobs.blob(r.id); if (!b) return null;
  const t = r.type === 'image' ? await small(b, r) : r.ext === 'pdf' ? await (await import('./pdf.mjs')).pdfCover(b) : await fromPsd(b); if (!t) return null; keepThumb(r.id, t); return URL.createObjectURL(t);
}
export function Thumb({ r, big }) {
  const ref = useRef(), [u, set] = useState(urls.get(r.id) || null), t = typeInfo(r.type);
  useEffect(() => {
    if (u || !canDraw(r)) return undefined; let live = true;
    const io = new IntersectionObserver((e) => { if (!e.some((x) => x.isIntersecting)) return; io.disconnect(); later(() => make(r)).then((x) => { if (!x) return; urls.set(r.id, x); if (live) set(x); }); }, { rootMargin: '240px' }); io.observe(ref.current); return () => { live = false; io.disconnect(); };
  }, [r.id, !!r.obj?.cover]);
  return html`<span ref=${ref} class=${cx('fx-th', 't-' + t.tone, big && 'is-big', u && 'has-img', r.ext === 'pdf' && 'is-doc')}>${u ? html`<img src=${u} alt="" loading="lazy" decoding="async" draggable=${false} onError=${() => { urls.delete(r.id); set(null); }} />` : html`<${Icon} n=${t.icon} />${big && r.ext && html`<i>${r.ext.toUpperCase()}</i>`}`}${big && r.secs > 0 && html`<em>${secondsText(r.secs)}</em>`}</span>`;
}

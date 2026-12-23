// 素材的小圖：有預覽就放預覽；色票是一排顏色，字體是一個「永」字，其他是種類的圖示。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { Icon, Img, loadCSS } from '../../core/ui.mjs';
import { blobs } from '../../core/blobs.mjs';
import { extOf, fileOf, kindOf } from './data.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);                                   // 作品頁也用這個縮圖
const fonts = new Map();
/** 載入字體檔，回傳可以用的字型名稱；同一個檔案只載一次 */
export function loadFont(blobId) { if (!fonts.has(blobId)) fonts.set(blobId, (async () => { const b = await blobs.blob(blobId); if (!b) throw new Error('字體檔不在這台裝置上'); const name = 'az-' + blobId.slice(-8), f = new FontFace(name, await b.arrayBuffer()); await f.load(); document.fonts.add(f); return name; })().catch((e) => { fonts.delete(blobId); throw e; })); return fonts.get(blobId); }
export function useFont(blobId) { const [name, set] = useState(null); useEffect(() => { let live = true; set(null); if (blobId) loadFont(blobId).then((n) => live && set(n), () => live && set('')); return () => { live = false; }; }, [blobId]); return name; }
function FontMark({ id }) { const name = useFont(id); return html`<span class="az-t is-font" style=${name ? { fontFamily: `'${name}'` } : undefined}>${name === '' ? html`<${Icon} n="type" size=${28} />` : html`<b>永</b><small>Aa</small>`}</span>`; }
export function AssetThumb({ a }) {
  const p = a.photo?.[0], k = kindOf(a.kind), f = fileOf(a); if (p) return html`<span class="az-t"><${Img} id=${p.blobId || p.url} alt="" /></span>`; if (a.kind === 'font' && f?.blobId) return html`<${FontMark} id=${f.blobId} />`;
  if (a.colors?.length) return html`<span class="az-t is-pal">${a.colors.slice(0, 8).map((c, i) => html`<i key=${i} style=${{ background: c.hex }} />`)}</span>`; return html`<span class="az-t is-icon"><${Icon} n=${k.icon} size=${30} /><small>${extOf(a).toUpperCase()}</small></span>`;
}

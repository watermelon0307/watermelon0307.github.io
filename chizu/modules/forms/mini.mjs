// 表單的縮圖：照它自己的版型、顏色、封面畫一張小的，一排看過去就認得是哪一份。
import { html, useMemo } from '../../core/lib.mjs';
import { ensureFont } from '../../core/fonts.mjs';
import { Img } from '../../core/ui.mjs';
import { useBlobUrl } from '../../core/blobs.mjs';
import { mode } from '../../core/theme.mjs';
import { DEFAULT_LOOK, varsOf, coverURL, fontOf } from './fill/look.mjs';
import { formTitle } from './model.mjs';

export const wantFont = (look) => { const f = fontOf(look?.font); if (f.load) ensureFont(f.load); };
/** 給填寫畫面用的照片元件：id 可能是這台裝置的檔案，也可能直接是網址 */
export const Pic = ({ id, alt = '' }) => { const src = useBlobUrl(id); return src ? html`<img src=${src} alt=${alt} />` : html`<span class="ff-noimg" />`; };
const isDark = (look) => look.tone === 'dark' || (look.tone === 'auto' && mode.value === 'dark');
export function FormMini({ form, class: c }) {
  const look = { ...DEFAULT_LOOK, ...form.look }, dark = isDark(look), art = useMemo(() => coverURL(look.cover, look, look.style === 'split' ? { w: 500, h: 900, dark } : { w: 900, h: 420, dark }), [look.cover, look.color, look.style, dark]); wantFont(look);
  return html`<span class=${'fz-mini ' + (c || '')} data-look=${look.style} style=${varsOf(look, dark)} aria-hidden="true">${look.style !== 'big' && look.style !== 'plain' && html`<span class="fz-mini-c" style=${look.coverBlob ? undefined : { backgroundImage: art }}>${look.coverBlob && html`<${Img} id=${look.coverBlob} />`}</span>`}<span class="fz-mini-p"><b>${formTitle(form)}</b><i /><i /></span></span>`;
}

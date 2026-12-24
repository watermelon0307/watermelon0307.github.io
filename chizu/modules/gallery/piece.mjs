// 牆上的一件，和它的說明牌
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { useBlobUrl } from '../../core/blobs.mjs';
import { Btn, cx, loadCSS } from '../../core/ui.mjs';
import { shownOf } from '../album/data.mjs';
import { Thumb } from '../album/thumb.mjs';
import { Cover, toneFor } from '../collection/cover.mjs';
import { Drawn } from './drawn.mjs';

loadCSS(new URL('./halls.css', import.meta.url).href); loadCSS(new URL('./style.css', import.meta.url).href);
export const hash = (s) => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
/** 先看縮圖，快走到的時候才換成原圖：幾十張大圖不會一次全載 */
function Shot({ o, alt }) {
  const ref = useRef(), [near, setNear] = useState(false), [ok, setOk] = useState(false), url = useBlobUrl(near ? shownOf(o) : null);
  useEffect(() => { const io = new IntersectionObserver((l) => { if (l.some((e) => e.isIntersecting)) { setNear(true); io.disconnect(); } }, { rootMargin: '50%' }); io.observe(ref.current); return () => io.disconnect(); }, []);
  return html`<span class="gy-shot" ref=${ref}><${Thumb} o=${o} alt=${alt} />${url && html`<img class=${ok ? 'is-ok' : ''} src=${url} alt="" decoding="async" onLoad=${() => setOk(true)} />`}</span>`;
}
export const Piece = ({ w, small }) => (w.art ? html`<span class="gy-shot"><${Drawn} w=${w} /></span>` : w.kind === 'photo' ? (small ? html`<span class="gy-shot"><${Thumb} o=${w.o} alt=${w.title || '照片'} /></span>` : html`<${Shot} o=${w.o} alt=${w.title || w.place || '照片'} />`) : w.kind === 'cover' ? html`<${Cover} x=${w.x} shelf=${w.shelf} />` : html`<span class="gy-word" style=${{ '--q': `${w.quote.length < 24 ? 11 : w.quote.length < 50 ? 8 : w.quote.length < 90 ? 6 : 4.8}cqw` }}><q>${w.quote}</q></span>`);
export const toneOf = (w) => (w.kind === 'cover' ? toneFor(w.x)[0] : w.o?.pal?.[0] || '#6b5a4a');
export const Label = ({ w, class: c }) => (w.title || w.meta || w.text ? html`<figcaption class=${cx('gy-lb', c)}>${w.title && html`<b>${w.title}</b>`}${w.meta && html`<small>${w.meta}</small>`}${w.text && html`<p>${w.text}</p>`}</figcaption>` : null);
export const Hung = ({ w, look, class: c, style }) => html`<button type="button" class=${cx('gy-fr is-' + w.kind, c)} style=${{ '--k': w.ratio, ...style }} aria-label=${`靠近看${w.title ? `「${w.title}」` : '這一件'}`} onClick=${() => look(w)}><${Piece} w=${w} /></button>`;
export const Intro = ({ show }) => html`<div class="gy-intro"><h1>${show.title}</h1>${show.sub && html`<p class="gy-sub">${show.sub}</p>`}${show.intro && html`<p>${show.intro}</p>`}</div>`;
export const Outro = ({ show, again, hang }) => html`<div class="gy-outro"><b>走到出口了</b><small>${show.works.length} 件</small><div><${Btn} icon="rotate-ccw" onClick=${again}>再走一次</${Btn}>${hang && html`<${Btn} icon="hammer" onClick=${hang}>布展</${Btn}>`}</div></div>`;

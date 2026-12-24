// 一頁手帳長什麼樣子。只管畫，不管怎麼改；縮圖、攤開、正在寫的那一頁都用這一份。
import { html } from '../../core/lib.mjs';
import { toDate, WEEK } from '../../core/time.mjs';
import { Icon, Img, cx } from '../../core/ui.mjs';
import { Chizu, ChizuFace } from '../../mascot/index.mjs';
import { inkPath } from '../../canvas/ink.mjs';
import { W, H, linesOf, emptyOf, INK } from './data.mjs';
import { stickerSVG, tapeSVG } from './stickers.mjs';

export const css = (e) => ({ left: e.x + 'px', top: e.y + 'px', width: e.w + 'px', ...(e.type !== 'text' && { height: e.h + 'px' }), transform: e.r ? `rotate(${e.r}deg)` : undefined });
export const textCSS = (e) => ({ fontSize: e.size + 'px', lineHeight: lead(e) + 'px', color: e.color || undefined, textAlign: e.align || undefined, '--hl': e.bg?.color, minHeight: Math.max(lead(e), e.text ? 0 : e.h || 0) + 'px' });
/** 行高對齊橫線：小字一行、大字兩行 */
export const lead = (e) => (e.size <= 25 ? 30 : e.size <= 34 ? 45 : 60);
const paths = new WeakMap(), pathOf = (s) => { let d = paths.get(s); if (!d) paths.set(s, d = inkPath(s)); return d; };
export const strokeStyle = (s) => ({ fill: s.style.color || INK[0], opacity: s.data.brush === 'highlighter' ? 0.4 : s.data.brush === 'pencil' ? 0.78 : 1 });

export function El({ e, date, sel, live = true, editing, onRef }) {
  const cls = cx('jr-el', 'e-' + e.type, e.type === 'text' && 'f-' + (e.font || 'hand'), e.bg && 'b-' + e.bg.kind, e.type === 'photo' && 'p-' + (e.frame || 'white'), sel && 'is-sel');
  if (e.type === 'text') return html`<div class=${cls} data-el=${e.id} ref=${onRef} style=${{ ...css(e), ...textCSS(e), ...(editing && { visibility: 'hidden' }) }}>${e.text ? html`<span>${e.text}</span>` : live && html`<em>${e.hint || ''}</em>`}</div>`;
  if (e.type === 'photo') return html`<div class=${cls} data-el=${e.id} style=${css(e)}>${e.blobId ? html`<${Img} id=${e.blobId} alt=${e.alt || '照片'} draggable=${false} />` : live && html`<span class="jr-slot"><${Icon} n="image-plus" /></span>`}</div>`;
  if (e.type === 'sticker') return html`<div class=${cls} data-el=${e.id} style=${css(e)}>${e.name.startsWith('chizu:') ? html`<${Chizu} pose=${e.name.slice(6)} mood=${e.mood || 'idle'} size=${e.w * 0.93} still />` : html`<i dangerouslySetInnerHTML=${{ __html: stickerSVG(e.name, e.color) }} />`}</div>`;
  if (e.type === 'tape') return html`<div class=${cls} data-el=${e.id} style=${css(e)}><i dangerouslySetInnerHTML=${{ __html: tapeSVG(e.pattern, e.color, Math.round(e.w), e.h) }} /></div>`;
  if (e.type === 'ink') return html`<svg class=${cls} data-el=${e.id} style=${css(e)} viewBox=${`0 0 ${e.bw} ${e.bh}`} preserveAspectRatio="none">${e.strokes.map((s, i) => html`<path key=${i} d=${pathOf(s)} transform=${`translate(${s.x} ${s.y})`} style=${strokeStyle(s)} />`)}</svg>`;
  if (e.type === 'live') { const l = linesOf(e.of, date); return html`<div class=${cx(cls, 'f-hand')} data-el=${e.id} style=${{ ...css(e), fontSize: e.size + 'px' }}>${l.length ? l.map((x, i) => html`<p key=${i}>${x.k && html`<b>${x.k}</b>`}${x.on !== undefined && html`<i class=${x.on ? 'is-on' : ''} />`}<span class=${x.on ? 'is-on' : ''}>${x.text}</span></p>`) : live && html`<p><em>${emptyOf(e.of)}</em></p>`}</div>`; }
  return null;
}
/** 整張紙。children 放編輯用的東西；k 是縮放 */
export function Paper({ date, j, k, live, els = j?.elements || [], sel, editId, refs, class: c, children, mood, paper = j?.paper || 'plain', ...p }) {
  const d = toDate(date);
  return html`<div class=${cx('jr-page', c)} style=${{ width: W * k + 'px', height: H * k + 'px' }} ...${p}><div class=${cx('jr-paper', 'q-' + paper)} style=${{ width: W + 'px', height: H + 'px', transform: `scale(${k})` }}>
    <header class="jr-date"><b>${d.getDate()}</b><span>${d.getFullYear()} 年 ${d.getMonth() + 1} 月<br />星期${WEEK[d.getDay()]}</span>${mood || (j?.mood && html`<i class="jr-mood"><${ChizuFace} mood=${j.mood} size=${54} still wear=${{}} /></i>`)}</header>
    ${els.map((e) => html`<${El} key=${e.id} e=${e} date=${date} live=${live} sel=${sel === e.id} editing=${editId === e.id} onRef=${refs && ((el) => { if (el) refs.current.set(e.id, el); else refs.current.delete(e.id); })} />`)}${children}</div></div>`;
}

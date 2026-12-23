// 靠近看一件：作品放大，旁邊是完整的說明牌。左右滑或方向鍵看下一件。
import { html, useRef, useState } from '../../core/lib.mjs';
import { go } from '../../core/router.mjs';
import { Btn, IconBtn, cx, sheet, useHotkey } from '../../core/ui.mjs';
import { roomVars } from './halls.mjs';
import { Piece } from './piece.mjs';

export const openLook = (show, w) => sheet(({ close }) => html`<${Look} show=${show} start=${w} close=${close} />`, { bare: true, size: 'full', cls: 'is-light', title: w.title || '靠近看' });
function Look({ show, start, close }) {
  const [id, set] = useState(start.id), i = show.works.findIndex((x) => x.id === id), w = show.works[i] || start, down = useRef(null), move = (d) => show.works[i + d] && set(show.works[i + d].id); useHotkey('arrowright', () => move(1)); useHotkey('arrowleft', () => move(-1));
  const book = show.hall.v === 'library' && w.kind === 'cover', text = w.it.text ?? (w.review || w.text), notes = book ? (w.x.notes || []).slice(0, 3) : [];
  return html`<div class=${cx('gy-look', book && 'is-book')} style=${roomVars(show.ex)} onPointerDown=${(e) => { down.current = e.clientX; }} onPointerUp=${(e) => { const d = e.clientX - (down.current ?? e.clientX); down.current = null; if (Math.abs(d) > 60) move(d < 0 ? 1 : -1); }}><header><${IconBtn} n="x" label="退後" onClick=${close} /><small>${i + 1} / ${show.works.length}</small>${w.href ? html`<button type="button" onClick=${() => { close(); go(w.href); }}>看原本的</button>` : html`<span />`}</header>
    <div class="gy-look-m" key=${w.id} style=${{ '--k': w.ratio }}><div class=${'gy-look-p is-' + w.kind}><${Piece} w=${w} /></div><div class="gy-look-t">${w.title && html`<h2>${w.title}</h2>`}${w.meta && html`<small>${w.meta}</small>`}${text && html`<p>${text}</p>`}${notes.map((n) => html`<blockquote key=${n.id}>${n.text}${n.page && html`<cite>第 ${n.page} 頁</cite>`}</blockquote>`)}</div></div>
    <nav><${IconBtn} n="chevron-left" label="前一件" disabled=${i <= 0} onClick=${() => move(-1)} /><${IconBtn} n="chevron-right" label="下一件" disabled=${i >= show.works.length - 1} onClick=${() => move(1)} /></nav></div>`;
}

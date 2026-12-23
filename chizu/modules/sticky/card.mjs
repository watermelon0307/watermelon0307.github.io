// 牆以外的地方也看得到同一張紙：浮動小窗、今日頁。可以直接勾、直接改字。
import { html, useRef, useState, useEffect, useLayoutEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { lookFor } from './look.mjs';
import { wallOf } from './data.mjs';
import { paintPaper, isNight, planOf } from './paper.mjs';
import { editText, fromEdit, toggleLine } from './text.mjs';
import { loadCSS } from '../../core/ui/hooks.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
/** fill：填滿外面的盒子（小窗）；不然就照 width 等比縮放。onOpen 有給就點了打開，不直接改字 */
export function NotePaper({ id, fill, width, onOpen }) {
  const o = store.get(id), box = useRef(), paper = useRef(), [size, setSize] = useState(null), [edit, setEdit] = useState(false), look = lookFor(o, o && wallOf(o));
  useLayoutEffect(() => { if (!fill) return undefined; const el = box.current, w = el.ownerDocument.defaultView, put = () => setSize({ w: Math.max(80, el.clientWidth), h: Math.max(60, el.clientHeight) }); put(); w.addEventListener('resize', put); return () => w.removeEventListener('resize', put); }, [fill]);
  const w = fill ? size?.w : o?.w, h = fill ? size?.h : o?.h; useLayoutEffect(() => { if (o && w) paintPaper(paper.current, o, look, { w, h, night: isNight(), live: false }); });
  const save = (text) => { const next = fromEdit(o, text); if (next.title !== o.title || next.content !== o.content) store.update(id, next, { label: '改便利貼' }); setEdit(false); }, ref = useRef(); useEffect(() => { if (edit) { const t = ref.current; t.focus(); t.setSelectionRange(t.value.length, t.value.length); } }, [edit]);
  if (!o || o.deletedAt) return html`<p class="sw-gone">這張便利貼已經不在了</p>`;
  const click = (e) => { const b = e.target.closest?.('[data-act]'); if (b?.dataset.act === 'tick') { e.stopPropagation(); store.update(id, { content: toggleLine(o.content, +b.dataset.i) }, { label: '勾選' }); return; } if (b || e.target.closest?.('a')) return; if (onOpen) onOpen(); else setEdit(true); }, k = fill || !width ? 1 : width / o.w, area = edit && planOf(o, look, w, h).text;
  return html`<div class=${fill ? 'sw-np is-fill' : 'sw-np'} ref=${box} style=${fill ? undefined : { width: o.w * k + 'px', height: o.h * k + 'px' }}><div class=${edit ? 'sw-np-p is-typing' : 'sw-np-p'} ref=${paper} style=${{ width: (w || 0) + 'px', height: (h || 0) + 'px', transform: k === 1 ? undefined : `scale(${k})` }} onClick=${click} />${edit && html`<textarea ref=${ref} class="sw-ed" aria-label="便利貼的字" style=${{ left: area.x + 'px', top: area.y + 'px', width: area.w + 'px', height: area.h + 4 + 'px', fontSize: '16px' }} onBlur=${(e) => save(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Escape') e.target.blur(); }}>${editText(o)}</textarea>`}</div>`;
}

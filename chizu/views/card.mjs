// 看板、畫廊、畫布、時間軸共用的東西：一張卡片、一列、上色、組的標題。
import { html, useRef } from '../core/lib.mjs';
import { Icon, Img, Check, cx, usePress, isTouch } from '../core/ui.mjs';
import { isEmpty, optionOf, kindOf, doneField, isDone } from './fields.mjs';
import { TITLE } from './source.mjs';
import { Show, Tag, fileOf, toneOf } from './cell.mjs';

export const coverOf = (source, view, o) => { const f = source.field(view.cover), v = f && source.get(o, f.id); return v && !isEmpty(v) ? fileOf([].concat(v)[0]).src : null; };
/** 這一筆是什麼顏色：看「用什麼上色」選的那一欄 → 顏色的 class */
export function colorOf(source, view, o) { const f = source.field(view.color); if (!f) return ''; const v = [].concat(source.get(o, f.id) ?? [])[0]; if (v == null) return ''; const op = optionOf(f, v); if (op) return toneOf(op.color); let h = 0; for (const c of String(v)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return 't-' + ['sea', 'matcha', 'caramel', 'taro', 'strawberry', 'cheese', 'cocoa'][h % 7]; }
const TITLED = new Set(['number', 'percent', 'duration', 'check', 'vote', 'autonumber', 'formula', 'rollup', 'time']);
const WIDTH = { status: 86, select: 78, multi: 132, tags: 132, date: 84, daterange: 112, created: 84, updated: 84, currency: 88, number: 96, progress: 124, percent: 84, rating: 92, check: 72, person: 112, relation: 132, image: 40, file: 120, url: 150, email: 160, phone: 116, location: 150, duration: 92, color: 92 };
/** 這些欄位排在 w 寬的卡片上會有幾行（畫布要先知道卡片多高） */
export const factLines = (source, show, w) => { let n = 0, x = w; for (const id of show) { const f = source.field(id); if (!f || f.id === TITLE) continue; const c = f.type === 'longtext' ? w : WIDTH[f.type] || 140; if (x + c > w) { n++; x = 0; } x += c + 10; } return n; };
/** 卡片上的欄位。只看值看不出是什麼的（數字、勾選、同一種有兩個），前面補欄位名稱。cols：排成一欄一欄，上下對得齊 */
export function Facts({ source, o, show, live = true, cols }) {
  const fs = show.map((id) => source.field(id)).filter((f) => f && f.id !== TITLE), twins = (f) => { const k = kindOf(f); return (k === 'date' || k === 'number') && fs.some((x) => x !== f && kindOf(x) === k); };
  const l = fs.map((f) => [f, source.get(o, f.id)]).filter(([, v]) => cols || !isEmpty(v) || v === 0); if (!l.length) return null;
  return html`<div class=${cx('vw-facts', cols && 'is-cols')}>${l.map(([f, v]) => html`<div key=${f.id} class=${cx('vw-fact', 'is-' + kindOf(f), f.type === 'longtext' && 'is-long')} style=${cols ? { width: (WIDTH[f.type] || 140) + (twins(f) ? 32 : 0) + 'px' } : undefined}>${(!isEmpty(v) || v === 0) && html`${(TITLED.has(f.type) || twins(f)) && html`<small>${f.name}</small>`}<${Show} f=${f} v=${v} o=${o} source=${source} short late live=${live && f.type !== 'check'} onChange=${(x) => source.set?.(o.id, f.id, x)} />`}</div>`)}</div>`;
}
export function Card({ source, view, o, show = view.show || [], cover, on, any, pick, open, itemMenu, extra, onKeyDown, fit, natural, class: c }) {
  const pic = cover === undefined ? coverOf(source, view, o) : cover, press = usePress((at) => itemMenu(o, at, extra?.(o)), (e) => { if (e.target.closest('button,a')) return; if (any || e.metaKey || e.ctrlKey || e.shiftKey) pick(o.id, { range: e.shiftKey }); else open(o); }), can = !!(source.set || source.remove);
  return html`<article class=${cx('vw-card', on && 'is-on', pic && 'has-pic', colorOf(source, view, o), view.color && 'has-tone', c)} data-id=${o.id} tabindex="0" aria-label=${source.title(o)} ...${press} onKeyDown=${(e) => { onKeyDown?.(e); if (e.defaultPrevented || e.target !== e.currentTarget) return; if (e.key === 'Enter') open(o); else if (e.key === ' ') { e.preventDefault(); pick(o.id); } else if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) { e.preventDefault(); itemMenu(o, e.currentTarget, extra?.(o)); } }}>
    ${pic ? html`<div class=${cx('vw-card-pic', fit === 'contain' && 'is-contain', natural && 'is-natural')}><${Img} id=${pic} alt="" /></div>` : c === 'is-shot' && html`<div class="vw-card-pic is-none"><${Icon} n=${source.icon_(o)} /></div>`}
    <div class="vw-card-b"><h4 class=${cx(isDone(source, o) && 'is-done')}>${o.icon && html`<${Icon} n=${o.icon} />`}<span>${source.title(o)}</span></h4><${Facts} source=${source} o=${o} show=${show} /></div>
    ${can && (!isTouch.value || any) && html`<span class="vw-card-ck"><${Check} on=${on} size="s" label=${on ? '不選' : '選起來'} onChange=${() => pick(o.id)} /></span>`}</article>`;
}
/** 組的標題（清單、畫廊、標籤用） */
export const GroupHead = ({ g, f, shut, onToggle, onAdd, end }) => html`<header class="vw-gh"><button type="button" aria-expanded=${!shut} onClick=${onToggle}><${Icon} n="chevron-right" />${g.color || f?.options ? html`<${Tag} o=${g} dot=${f?.type === 'status'} />` : html`<b>${g.name}</b>`}<small>${g.items.length}</small></button><span class="sp" />${end}${onAdd && html`<button type="button" class="cz-ib is-plain sz-s" aria-label=${'在「' + g.name + '」新增'} title="在這一組新增" onClick=${onAdd}><${Icon} n="plus" /></button>`}</header>`;
export const useToggle = (view, onView) => { const shut = view.opts?.closed || [], r = useRef(); r.current = shut; return [(g) => shut.includes(String(g.id)), (g) => onView({ opts: { ...view.opts, closed: r.current.includes(String(g.id)) ? r.current.filter((x) => x !== String(g.id)) : [...r.current, String(g.id)] } })]; };
export { doneField, isDone };

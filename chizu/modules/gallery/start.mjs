// 策一場展：選材料、選展場，其他先自動排好
import { html, useMemo, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, Empty, Input, Page, Section, cx, toast } from '../../core/ui.mjs';
import { attempt } from '../home/life/kit.mjs';
import { itemOf } from '../collection/data.mjs';
import { addTo, countOf, hang, shows, sourceOf, sources } from './data.mjs';
import { HALLS, themeOf } from './halls.mjs';
import { people } from '../creator/data.mjs';
import { HallMini } from './poster.mjs';
import { SourceRow } from './view.mjs';

export const HallPick = ({ value, onChange }) => html`<div class="gy-halls" role="radiogroup" aria-label="展場">${HALLS.map((h) => html`<button type="button" role="radio" key=${h.v} aria-checked=${h.v === value} class=${cx(h.v === value && 'is-on')} onClick=${() => onChange(h.v)}><${HallMini} v=${h.v} /><b>${h.label}</b><small>${h.sub}</small></button>`)}</div>`;
export default function Start({ query = {} }) {
  const pane = usePane(), item = query.item && store.get(query.item), x = item?.kind === 'record' ? itemOf(item.id) : null, who = item?.kind === 'record' && !x ? people.get(item.id) : null, first = query.src || (query.album && 'album:' + query.album) || (query.shelf && 'shelf:' + query.shelf) || (query.year && 'year:' + query.year) || (query.from && 'from:' + query.from) || (x && 'shelf:' + x.part) || (who && 'cast:' + (who.work?.[0] || '')) || null, media = store.all('media'), recs = store.all('record');
  const list = useMemo(() => { const l = sources(), s = first && !l.some((y) => y.id === first) && sourceOf(first); return s && countOf(s) ? [s, ...l] : first ? [...l.filter((y) => y.id === first), ...l.filter((y) => y.id !== first)] : l; }, [media, recs, first]), [id, setId] = useState(first), [all, setAll] = useState(false), src = list.find((s) => s.id === id) || null, [hall, setHall] = useState(null), venue = hall || (src ? themeOf(src).hall : 'white'), [name, setName] = useState(null), old = item ? shows() : [];
  const go = () => attempt(() => { const ex = hang(src, { venue, title: name ?? src.title, first: item?.id }); pane.go('#/gallery/' + ex.id, { replace: true }); return ex; }, '掛好了，只有你看得到', { undo: true });
  if (!list.length) return html`<${Page} title="策一場展" back=${true}><${Empty} icon="frame" title="還沒有可以展的東西" text="收藏館放三件以上，或相冊放幾張照片，再回來。" action=${html`<${Btn} size="l" href="#/collection">去收藏館</${Btn}>`} /></${Page}>`;
  return html`<${Page} title="策一場展" back=${true} foot=${html`<${Btn} kind="primary" size="l" block icon="hammer" disabled=${!src} onClick=${go}>${src ? '掛起來' : '先選要展什麼'}</${Btn}>`}><div class="gy-start">
    ${old.length > 0 && html`<${Section} title=${`把「${item.title}」放進`}><div class="cz-chips">${old.slice(0, 8).map((ex) => html`<${Btn} key=${ex.id} icon="frame" onClick=${() => { addTo(ex, [item.id]); toast(`掛進「${ex.title}」了`, { undo: true }); pane.go('#/gallery/' + ex.id, { replace: true }); }}>${ex.title}</${Btn}>`)}</div></${Section}>`}
    <${Section} title=${old.length ? '或是辦新的' : '展什麼'}><div class="gy-srcs">${list.slice(0, all ? 99 : 6).map((s) => html`<${SourceRow} key=${s.id} s=${s} on=${s.id === id} onClick=${() => { setId(s.id); setName(null); }} />`)}</div>${list.length > 6 && !all && html`<${Btn} kind="plain" onClick=${() => setAll(true)}>看全部 ${list.length} 份</${Btn}>`}</${Section}>
    ${src && html`<${Section} title="展名"><${Input} value=${name ?? src.title} aria-label="展名" onInput=${setName} /></${Section}>`}<${Section} title="展場"><${HallPick} value=${venue} onChange=${setHall} /></${Section}></div></${Page}>`;
}

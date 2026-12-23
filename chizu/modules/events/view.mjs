import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Btn, Icon, Img, Empty, objectMenu, usePress, menu, cx, loadCSS } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { dateOf, timeOf } from '../../core/time.mjs';
import { usePlace } from '../../ai/context.mjs';
import { coverURL } from '../forms/fill/look.mjs';
import { typeOf, titleFor, whenOf, whenText, placeOf, stageOf, countdown, peopleOf, countText, votesOf, going, heads, lookOf } from './model.mjs';
import { dayName } from './poll.mjs';
import { openNew } from './new.mjs';
import { One } from './detail.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const coverOf = (g) => ({ backgroundImage: coverURL(lookOf(g).cover, lookOf(g), { w: 900, h: 420 }) });
function Ticket({ g, pane }) {
  const w = whenOf(g), t = typeOf(g.type), press = usePress((at) => menu(at, objectMenu(g), { title: titleFor(g) })), n = votesOf(g).filter((v) => !v.me).length, d = w && dateOf(w.startAt), s = stageOf(g, w);
  return html`<a class=${cx('ev-tk', 'is-' + s)} href=${'#/events/' + g.id} style=${{ '--c': g.color || t.color }} ...${press}><span class="ev-tk-d">${w ? html`<small>${+d.slice(5, 7)}月</small><b>${+d.slice(8)}</b><small>${dayName(d)}</small>` : html`<${Icon} n=${t.icon} size=${26} /><small>還沒定</small>`}</span>
    <span class="ev-tk-b"><strong>${titleFor(g)}</strong><span>${[w && !w.allDay && timeOf(w.startAt), placeOf(g)].filter(Boolean).join('，') || t.name}</span><small>${w ? countText(g) : n ? `${n} 個人投了時間` : g.slots?.length ? '還沒有人投時間' : '還沒問大家哪天可以'}</small></span><em>${w || s === 'cancelled' ? countdown(g, w) : ''}</em></a>`;
}
const Memory = ({ g }) => { const w = whenOf(g), l = going(g); return html`<a class="ev-mem" href=${'#/events/' + g.id}><span class="ev-pic" style=${g.photos?.length ? undefined : coverOf(g)}>${g.photos?.length ? html`<${Img} id=${g.photos[0]} alt="" />` : null}</span><strong>${titleFor(g)}</strong><small>${whenText(w).split(' ')[0]}，${heads(l)} 個人</small></a>`; };
function Home({ pane }) {
  const all = store.all('gathering', { archived: false }), by = (g) => { const s = stageOf(g); return s === 'after' ? 'past' : s === 'cancelled' && whenOf(g) && countdown(g) ? 'off' : 'next'; }, at = (g) => whenOf(g)?.startAt || '9', next = all.filter((g) => by(g) === 'next').sort((a, b) => (at(a) < at(b) ? -1 : 1)), past = all.filter((g) => by(g) === 'past').sort((a, b) => (at(a) < at(b) ? 1 : -1)), off = all.filter((g) => by(g) === 'off');
  usePlace({ title: '活動簿', ids: all.map((g) => g.id)});
  return html`<${Page} title="活動簿" actions=${all.length > 0 && html`<${Btn} kind="primary" icon="plus" onClick=${() => openNew()}>約一場</${Btn}>`}>${!all.length ? html`<${Empty} art=${html`<${Chizu} state="wave" size=${112} label="" />`} icon="ticket" title="揪團、聚餐、同學會" text="約時間、記名單、分帳、留照片，都放在同一場活動裡。" action=${html`<${Btn} kind="primary" icon="plus" onClick=${() => openNew()}>約一場</${Btn}>`} />` : html`
    ${next.length ? html`<div class="ev-tks">${next.map((g) => html`<${Ticket} key=${g.id} g=${g} pane=${pane} />`)}</div>` : html`<p class="ev-none">接下來沒有活動。</p>`}
    ${past.length > 0 && html`<h2 class="ev-h">去過的</h2><div class="ev-wall">${past.map((g) => html`<${Memory} key=${g.id} g=${g} />`)}</div>`}${off.length > 0 && html`<h2 class="ev-h">取消的</h2><div class="ev-tks">${off.map((g) => html`<${Ticket} key=${g.id} g=${g} pane=${pane} />`)}</div>`}`}</${Page}>`;
}
export default function Events({ path }) { const pane = usePane(); return path[0] ? html`<${One} key=${path[0]} id=${path[0]} part=${path[1]} pane=${pane} />` : html`<${Home} pane=${pane} />`; }

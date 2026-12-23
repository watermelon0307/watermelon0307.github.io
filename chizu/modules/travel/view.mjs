// 旅行的入口：書架。快出發的那一本最大，旁邊寫還有幾天、還有什麼沒弄好；後面是想去的和去過的，封面印著那裡的海岸線。
import { html } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { today } from '../../core/time.mjs';
import { Btn, Empty, Icon, Page, cx, loadCSS } from '../../core/ui.mjs';
import { Prop } from '../../mascot/index.mjs';
import { Gone, Lazy, shortDate } from '../home/life/kit.mjs';
import { allTrips, daysLeft, linkTo, ticketsOf, trips } from './data.mjs';
import { daysOfTrip, packedOf } from './facts.mjs';
import { openReminders, openTrip } from './forms.mjs';
import { Cover, MapView } from './map.mjs';
import { todo } from './ready-list.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export default function Travel({ path = [] }) {
  const [id, ...rest] = path; if (id && !trips.get(id)) return html`<${Gone} what="這一趟" home="#/travel" />`;
  return id ? html`<${Lazy} key=${id} load=${LOAD} id=${id} path=${rest} />` : html`<${Shelf} />`;
}
const LOAD = () => import('./trip.mjs').then((m) => m.Trip);
export const dateText = (t) => (!t.start ? '還沒決定哪天' : t.start === t.end ? shortDate(t.start) : `${shortDate(t.start)} – ${t.start.slice(0, 7) === t.end.slice(0, 7) ? +t.end.slice(8) : shortDate(t.end)}`);

function Shelf() {
  const pane = usePane(), all = allTrips(), [first] = all, hero = first && ['now', 'ahead'].includes(first.on) ? first : null, rest = hero ? all.slice(1) : all, of = (k) => rest.filter((x) => k.includes(x.on)), past = all.filter((x) => x.on === 'past'), been = past.flatMap((x) => x.t.spots || []);
  const add = (size) => html`<${Btn} kind="primary" size=${size} icon="plus" onClick=${() => openTrip().then((t) => t?.id && pane.go(linkTo(t.id)))}>開一本</${Btn}>`, more = () => [{ label: '用表格看', icon: 'table', run: () => pane.go(trips.table()) }, { label: '提醒', icon: 'bell', run: openReminders }];
  if (!all.length) return html`<${Page} title="旅行" more=${more}><${Empty} art=${html`<${Prop} name="suitcase" size=${116} />`} title="下一趟想去哪裡？" text="一趟開一本：每天去哪、票、行李、花費都在裡面，沒有網路也看得到。" action=${add('m')} /></${Page}>`;
  return html`<${Page} title="旅行" actions=${add('s')} more=${more} wide>${hero && html`<${Hero} t=${hero.t} now=${hero.on === 'now'} />`}
    ${[['ahead', '之後的'], ['wish', '想去的'], ['past', '去過的']].map(([k, title]) => of([k]).length > 0 && html`<section class="tv-row" key=${k}><h2>${title}</h2><div class="tv-shelf">${of([k]).map(({ t }) => html`<${Book} key=${t.id} t=${t} on=${k} />`)}</div></section>`)}
    ${been.length > 2 && html`<section class="tv-row"><h2>走過的地方<small>${new Set(been.map((s) => s.name)).size} 個</small></h2><${MapView} class="tv-been" spots=${been} label="走過的地方" names=${5} /></section>`}</${Page}>`;
}
const Book = ({ t, on }) => html`<a class=${cx('tv-book', on === 'wish' && 'is-wish')} href=${linkTo(t.id)}><${Cover} t=${t} /><b>${t.title}</b><small>${on === 'past' ? `${t.start.slice(0, 4)} 年 ${+t.start.slice(5, 7)} 月・${daysOfTrip(t).length} 天` : dateText(t)}</small></a>`;
function Hero({ t, now }) {
  const n = daysLeft(t), days = daysOfTrip(t), left = todo(t).filter((x) => !x.ok), p = packedOf(t.pack), day = days.indexOf(today()) + 1;
  return html`<section class="tv-hero"><a class="tv-book" href=${linkTo(t.id)}><${Cover} t=${t} /></a><div><a href=${linkTo(t.id)}><h2>${t.title}</h2><p>${dateText(t)}・${days.length} 天</p></a>
    <p class="tv-count">${now ? html`<small>今天是</small><b>第 ${day}</b><small>天</small>` : n <= 0 ? html`<b>今天</b><small>出發</small>` : html`<small>還有</small><b>${n}</b><small>天</small>`}</p>
    <ul class="tv-left">${p.all > 0 && !now && html`<li><a href=${linkTo(t.id, 'pack')}><${Icon} n="luggage" /><span>行李 ${p.done}／${p.all}</span><${Icon} n="chevron-right" /></a></li>`}${ticketsOf(t.id).length > 0 && html`<li><a href=${linkTo(t.id, 'tickets')}><${Icon} n="ticket" /><span>${ticketsOf(t.id).length} 張票</span><${Icon} n="chevron-right" /></a></li>`}${!now && left.length > 0 && html`<li><a href=${linkTo(t.id, 'ready')}><${Icon} n="list-checks" /><span>${left.length === 1 ? left[0].title : `${left.length} 件事還沒弄好`}</span><${Icon} n="chevron-right" /></a></li>`}</ul></div></section>`;
}

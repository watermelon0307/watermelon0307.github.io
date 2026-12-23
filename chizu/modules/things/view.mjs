// 收納盒的入口。第一件事是找東西，所以搜尋在最上面；下面是家裡的樣子：一間一間，箱子盒子貼著標籤，不用打開就知道裡面有什麼。
import { html, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { today } from '../../core/time.mjs';
import { Btn, Empty, Icon, Img, Page, Search, cx } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { Gone, Lazy, Tabs, inkOf } from '../home/life/kit.mjs';
import { photoOf } from '../home/life/photo.mjs';
import { covered, findThings, kids, lent, loose, placeIcon, places, qtyText, rooms, things, thingsIn } from './data.mjs';
import { openPut } from './pick.mjs';

const PAGES = {
  place: () => import('./place.mjs').then((m) => m.Place), thing: () => import('./thing.mjs').then((m) => m.Thing),
  lent: () => import('./lists.mjs').then((m) => m.Lent), warranty: () => import('./lists.mjs').then((m) => m.Warranty), move: () => import('./move.mjs').then((m) => m.Moving)
};
const soon = () => covered().filter((t) => t.until >= today() && Date.parse(t.until) - Date.now() < 90 * 86400000).length;
export const thingsTabs = (value) => html`<${Tabs} base="things" value=${value} label="收納盒" list=${[['', '東西放哪'], ['lent', '借出', lent().length], ['warranty', '保固', soon()]]} />`;

export default function Things({ path = [], query = {} }) {
  const [a, b] = path, place = a === 'at' ? b : a && places.get(a) ? a : null;
  if (place) return places.get(place) ? html`<${Lazy} key=${place} load=${PAGES.place} id=${place} query=${query} />` : html`<${Gone} what="這個地方" home="#/things" />`;
  if (['lent', 'warranty', 'move'].includes(a)) return html`<${Lazy} key=${a} load=${PAGES[a]} query=${query} tabs=${thingsTabs(a)} />`;
  if (a) return things.get(a) ? html`<${Lazy} key=${a} load=${PAGES.thing} id=${a} />` : html`<${Gone} what="這樣東西" home="#/things" />`;
  return html`<${Home} query=${query} />`;
}

function Home({ query }) {
  const pane = usePane(), [q, setQ] = useState(query.q || ''), all = things.all(), house = rooms(), lost = loose();
  const more = () => [
    { label: '加房間或櫃子', icon: 'plus', run: () => import('./pick.mjs').then((m) => m.openPlace()) }, house.length > 0 && { label: '印盒子的標籤', icon: 'qr-code', run: () => import('./labels.mjs').then((m) => m.openLabels()) },
    { label: '搬家清單', icon: 'truck', run: () => pane.go('#/things/move') }, { label: '用表格看', icon: 'table', run: () => pane.go(things.table()) }, '-', { label: '提醒', icon: 'bell', run: () => import('./lists.mjs').then((m) => m.openReminders()) }
  ].filter(Boolean);
  const add = html`<${Btn} kind="primary" size="s" icon="plus" onClick=${() => openPut()}>放東西</${Btn}>`;
  if (!all.length && !house.length) return html`<${Page} title="收納盒" tabs=${thingsTabs('')} class="bx"><${Empty} art=${html`<${Chizu} state="think" size=${120} label="" />`} title="東西放哪裡，記一次就好" text="先記幾樣最常找不到的：護照、延長線、備用鑰匙。" action=${html`<${Btn} kind="primary" icon="plus" onClick=${() => openPut()}>放東西</${Btn}>`} /></${Page}>`;
  return html`<${Page} title="收納盒" tabs=${thingsTabs('')} actions=${add} more=${more} class="bx"><${Search} value=${q} onInput=${setQ} placeholder="找什麼？護照、延長線" class="bx-find" />
    ${q.trim() ? html`<${Found} q=${q} />` : html`${lost.length > 0 && html`<${Room} title="還沒放好" icon="circle-help" note=${`${lost.length} 樣`}><ul class="bx-loose">${lost.map((t) => html`<li key=${t.id}><a href=${'#/things/' + t.id}>${t.title}</a></li>`)}</ul></${Room}>`}
      ${house.map((r) => html`<${RoomShelf} key=${r.id} r=${r} />`)}`}</${Page}>`;
}
/** 找到的東西：先講在哪裡，因為那就是要的答案 */
function Found({ q }) {
  const list = findThings(q), spots = places.all().filter((p) => p.title.includes(q.trim())).slice(0, 4);
  if (!list.length && !spots.length) return html`<${Empty} small icon="search" title=${`沒有記過「${q.trim()}」`} text="找到之後順手記一下，下次就不用找了。" action=${html`<${Btn} icon="plus" onClick=${() => openPut({ text: q.trim() })}>記下它在哪</${Btn}>`} />`;
  return html`<ul class="bx-hits">${list.slice(0, 60).map((t) => html`<li key=${t.id}><a href=${'#/things/' + t.id}>${photoOf(t) ? html`<${Img} id=${photoOf(t)} />` : html`<span class="bx-no"><${Icon} n="package" /></span>`}<span><b>${t.title}${qtyText(t) ? html`<em>${qtyText(t)}</em>` : ''}</b><strong>${t.lentTo ? `${t.lentWay === 'in' ? '跟' : ''}${t.lentTo}${t.lentWay === 'in' ? '借的' : '借走了'}` : t.where || '還沒寫放在哪'}</strong></span></a></li>`)}
    ${spots.map((p) => html`<li key=${p.id}><a href=${'#/things/at/' + p.id}><span class="bx-no"><${Icon} n=${placeIcon(p)} /></span><span><b>${p.title}</b><strong>打開看裡面有什麼</strong></span></a></li>`)}</ul>`;
}
const Room = ({ title, icon, note, href, onAdd, children }) => html`<section class="bx-room"><header>${href ? html`<a href=${href}><${Icon} n=${icon} /><h2>${title}</h2><small>${note}</small></a>` : html`<div><${Icon} n=${icon} /><h2>${title}</h2><small>${note}</small></div>`}${onAdd && html`<${Btn} kind="plain" size="s" icon="plus" onClick=${onAdd}>加櫃子</${Btn}>`}</header>${children}</section>`;
function RoomShelf({ r }) {
  const spots = kids(r.id), here = thingsIn(r.id), total = thingsIn(r.id, true).length;
  return html`<${Room} title=${r.title} icon=${placeIcon(r)} href=${'#/things/at/' + r.id} note=${total ? `${total} 樣` : ''} onAdd=${() => import('./pick.mjs').then((m) => m.openPlace({ inside: r.id }))}>
    <div class="bx-shelf">${spots.map((p) => html`<${Box} key=${p.id} p=${p} />`)}${here.length > 0 && html`<${Box} p=${{ ...r, title: `直接放在${r.title}`, level: 'open' }} only=${here} />`}${!spots.length && !here.length && html`<p class="bx-none">這裡還沒有東西</p>`}</div></${Room}>`;
}
/** 一個箱子：蓋子的顏色是自己貼的膠帶，標籤上寫裡面有什麼 */
export function Box({ p, only }) {
  const inside = only || thingsIn(p.id, true), names = inside.map((t) => t.title), photo = !only && photoOf(p);
  return html`<a class=${cx('bx-box', p.level === 'open' && 'is-open')} href=${'#/things/at/' + p.id} style=${p.color ? { '--tape': inkOf(p.color) } : undefined}>${photo && html`<${Img} id=${photo} alt="" />`}<span class="bx-label"><b>${p.title}</b><small>${names.length ? names.slice(0, 8).join('、') : '空的'}</small></span><em>${inside.length ? `${inside.length} 樣` : ''}</em></a>`;
}

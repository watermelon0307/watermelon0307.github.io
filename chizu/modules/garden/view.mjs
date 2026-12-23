// 花園的首頁就是家裡的窗台：每個地方一排，植物站在上面，下面寫什麼時候要喝水。忘了澆也不會枯給你看，只會說今天可以喝水了。
import { html, useRef } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, Empty, Icon, Page, cx, useSize } from '../../core/ui.mjs';
import { Gone, Lazy, attempt, chunk, daysTo, shortDate } from '../home/life/kit.mjs';
import { dryNow, plants, rhythm, sills, upNext, wet, waterAll } from './data.mjs';
import { Plant } from './art.mjs';

const ONE = () => import('./plant.mjs').then((m) => m.PlantPage);
const add = () => import('./forms.mjs').then((m) => m.openPlant());
export const whenText = (date) => { const n = daysTo(date); return n <= 0 ? '今天喝水' : n === 1 ? '明天' : n < 15 ? `${n} 天後` : shortDate(date); };
const nameList = (l, n = 4) => l.slice(0, n).map((p) => p.title).join('、') + (l.length > n ? ` 等 ${l.length} 盆` : '');

export default function Garden({ path = [] }) {
  const pane = usePane();
  if (path[0]) return plants.get(path[0]) ? html`<${Lazy} key=${path[0]} load=${ONE} id=${path[0]} />` : html`<${Gone} what="這盆植物" home="#/garden" />`;
  const all = plants.all(), dry = dryNow(), next = upNext()[0];
  if (!all.length) return html`<${Page} title="花園"><div class="gd-first"><${Pots} list=${[{ species: '龜背芋', pot: 'round' }, { species: '黃金葛', pot: 'cup' }, { species: '虎尾蘭', pot: 'box' }]} /></div><${Empty} title="家裡有哪些植物？" text="記一盆就好。什麼時候澆水，照季節和你家的狀況慢慢算給你聽。" action=${html`<${Btn} kind="primary" icon="plus" onClick=${add}>加一盆</${Btn}>`} /></${Page}>`;
  const more = () => [{ label: '用表格看', icon: 'table', run: () => pane.go(plants.table()) }, { label: '提醒', icon: 'bell', run: () => import('./forms.mjs').then((m) => m.openReminders()) }];
  return html`<${Page} title="花園" more=${more} actions=${html`<${Btn} kind=${dry.length ? 'soft' : 'primary'} size="s" icon="plus" onClick=${add}>加一盆</${Btn}>`}>
    <div class=${cx('gd-today', dry.length && 'is-dry')}><p>${dry.length ? html`<b>今天 ${dry.length} 盆要喝水</b><span>${nameList(dry)}</span>` : html`<b>今天都不用澆</b><span>${next ? `下一盆是${next.p.title}，${whenText(next.date)}` : ''}</span>`}</p>${dry.length > 0 && html`<${Btn} kind="primary" icon="droplet" onClick=${() => { const ids = dry.map((p) => p.id); attempt(() => waterAll(ids), `${ids.length} 盆喝飽了`); }}>都澆好了</${Btn}>`}</div>
    <div class="gd-sills">${sills().map((s) => html`<${Sill} key=${s.name} s=${s} />`)}</div></${Page}>`;
}
const Pots = ({ list }) => html`<div class="gd-row">${list.map((p, i) => html`<div class="gd-cell" key=${i}><${Plant} p=${p} size=${104} /></div>`)}</div>`;
function Sill({ s }) {
  const ref = useRef(), { w } = useSize(ref), cols = Math.max(3, Math.floor((w || 350) / 136)), rows = chunk(s.list, cols);
  return html`<section class=${cx('gd-sill', s.list.length > 3 && 'is-long')}><h2>${s.name}<small>${s.list.length} 盆</small></h2><div class="gd-win" ref=${ref} style=${{ '--cols': cols }}>${rows.map((row, i) => html`<div class="gd-row" key=${i}>${row.map((p) => html`<${Cell} key=${p.id} p=${p} />`)}</div>`)}</div></section>`;
}
function Cell({ p }) {
  const r = rhythm(p), fresh = wet.value.has(p.id);
  return html`<div class="gd-cell"><a href=${'#/garden/' + p.id}><${Plant} p=${p} size=${104} /><b>${p.title}</b><small class=${cx(r.dry && 'is-dry')}>${fresh ? '喝飽了' : whenText(r.next)}${p.sick ? '・觀察中' : ''}</small></a>${r.dry && html`<button type="button" class="gd-drop" aria-label=${`幫${p.title}澆水`} onClick=${() => attempt(() => waterAll([p.id]), `${p.title}喝飽了`)}><span><${Icon} n="droplet" /></span></button>`}</div>`;
}

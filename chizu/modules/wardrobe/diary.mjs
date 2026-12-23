// 穿搭日曆：一格一天，看得到那天穿的一小套。點有衣服的看細節，點空的補記。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { WEEK, addMonths, fmtDate, monthGrid, startOfMonth, today } from '../../core/time.mjs';
import { Area, Btn, Field, IconBtn, Page, Search, cx, sheet } from '../../core/ui.mjs';
import { has } from '../../core/find.mjs';
import { attempt } from '../home/life/kit.mjs';
import { PhotoField } from '../home/life/photo.mjs';
import { inCloset, looks, piecesOf, unwear, wear, wearOn, wears } from './data.mjs';
import { Board, arrange } from './board.mjs';
import { Garment } from './garments.mjs';
import { TYPES } from './kinds.mjs';

export function Diary({ tabs, query }) {
  const now = today(), [month, setMonth] = useState(startOfMonth(query?.d || now)), pane = usePane(), size = pane.size === 'narrow' ? 40 : pane.size === 'mid' ? 72 : 88, days = monthGrid(month), list = wears.all().filter((w) => w.date?.startsWith(month.slice(0, 7)));
  useEffect(() => { if (query?.d) openDay(query.d); }, [query?.d]);
  return html`<${Page} title="衣櫃" tabs=${tabs} more=${() => [{ label: '用表格看', icon: 'table', run: () => pane.go(wears.table()) }]} class="wd">
    <div class="wd-cal-h"><${IconBtn} n="caret-left" label="上個月" onClick=${() => setMonth(addMonths(month, -1))} /><h2>${+month.slice(0, 4) === new Date().getFullYear() ? '' : month.slice(0, 4) + ' 年 '}${+month.slice(5, 7)} 月</h2><${IconBtn} n="caret-right" label="下個月" onClick=${() => setMonth(addMonths(month, 1))} /><small>${list.length ? `記了 ${list.length} 天` : ''}</small></div>
    <div class="wd-cal"><div class="wd-cal-w">${[1, 2, 3, 4, 5, 6, 0].map((i) => html`<span key=${i}>${WEEK[i]}</span>`)}</div><div class="wd-cal-g">${days.map((d) => { const w = wearOn(d)[0], out = d.slice(0, 7) !== month.slice(0, 7); return html`<button type="button" key=${d} disabled=${d > now && !w} class=${cx(out && 'is-out', d === now && 'is-now', w && 'is-worn')} aria-label=${`${fmtDate(d)}${w ? '，看穿搭' : '，補記穿搭'}`} onClick=${() => openDay(d)}><i>${+d.slice(8)}</i>${w && html`<${Board} small=${size} pieces=${piecesOf(w)} />`}</button>`; })}</div></div></${Page}>`;
}
export const openDay = (date) => { const w = wearOn(date)[0]; return w ? sheet(({ close }) => html`<${Day} id=${w.id} close=${close} />`, { title: fmtDate(date), size: 's' }) : choose(date); };
function Day({ id, close }) {
  const w = wears.get(id); if (!w) return null; const pieces = piecesOf(w);
  return html`<div class="lf-form"><div class="lf-full wd-look">${pieces.length ? html`<${Board} pieces=${pieces} onChange=${(l) => wears.save(id, { pieces: l.map(({ g, ...p }) => p) })} />` : html`<p class="cz-dim">那幾件衣服已經刪掉了</p>`}</div>
    <ul class="lf-full wd-names">${pieces.map((p) => html`<li key=${p.id}><a href=${'#/wardrobe/' + p.id} onClick=${() => close()}><${Garment} g=${p.g} size=${34} /><span>${p.g.title}</span></a></li>`)}</ul>
    <div class="lf-half"><${PhotoField} value=${w.photo} label="那天的照片" onChange=${(photo) => wears.save(id, { photo })} /></div><div class="lf-half"><${Field} label="備註"><${Area} rows=${3} value=${w.note || ''} placeholder="去了哪裡" aria-label="備註" onInput=${(note) => wears.save(id, { note }, { merge: 'wear:' + id })} /></${Field}></div>
    <footer class="lf-foot"><${Btn} size="l" kind="plain" icon="trash-2" onClick=${() => { close(); attempt(() => unwear(id) ?? true, '拿掉那天的穿搭'); }}>拿掉</${Btn}><${Btn} size="l" block icon="shuffle" onClick=${() => { close(); choose(w.date, (w.pieces || []).map((p) => p.id)); }}>改穿的</${Btn}></footer></div>`;
}
/** 補記某一天穿了什麼：從衣櫃裡點選，或直接選一套搭好的 */
const choose = (date, now = []) => sheet(({ close }) => html`<${Choose} date=${date} now=${now} close=${close} />`, { title: `${fmtDate(date)}穿了什麼`, size: 'm' });
function Choose({ date, now, close }) {
  const [on, setOn] = useState(now), [q, setQ] = useState(''), all = inCloset(), list = all.filter((g) => has([g.title, g.brand], q)), saved = looks.all(), flip = (id) => setOn(on.includes(id) ? on.filter((x) => x !== id) : [...on, id]);
  return html`<div class="lf-form">${all.length > 10 && html`<div class="lf-full"><${Search} value=${q} onInput=${setQ} placeholder="找衣服" /></div>`}
    ${saved.length > 0 && !q && html`<div class="lf-full wd-swap"><div>${saved.map((l) => html`<button type="button" key=${l.id} aria-label=${l.title} onClick=${() => setOn(piecesOf(l).map((p) => p.id))}><${Board} small=${64} pieces=${piecesOf(l)} /></button>`)}</div></div>`}
    ${TYPES.map((t) => { const l = list.filter((g) => g.type === t.v); return l.length > 0 && html`<section class="lf-full wd-choose" key=${t.v}><h3>${t.label}</h3><div>${l.map((g) => html`<button type="button" key=${g.id} aria-pressed=${on.includes(g.id)} class=${cx(on.includes(g.id) && 'is-on')} onClick=${() => flip(g.id)}><${Garment} g=${g} size=${62} lazy /><span>${g.title}</span></button>`)}</div></section>`; })}
    ${!all.length && html`<p class="lf-note">衣櫃裡還沒有衣服，先加幾件。</p>`}
    <footer class="lf-foot"><${Btn} size="l" kind="primary" class="lf-ok" disabled=${!on.length} onClick=${() => { attempt(() => wear(arrange(on.map((id) => all.find((g) => g.id === id)).filter(Boolean)), { date }), '記下來了'); close(); }}>${on.length ? `記下這 ${on.length} 件` : '選幾件'}</${Btn}></footer></div>`;
}

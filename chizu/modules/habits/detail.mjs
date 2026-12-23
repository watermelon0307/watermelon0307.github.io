// 一個習慣：做過幾天、整年的點陣、通常星期幾做得到，也在這裡補記。
import { html, useState, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { today, addDays, toDate, WEEK, fmtDate, fmtShort, startOfMonth } from '../../core/time.mjs';
import { Page, Btn, IconBtn, Icon, Section, Empty, cx, usePress } from '../../core/ui.mjs';
import { Heatmap } from '../../charts/heatmap.mjs';
import { usePlace } from '../../ai/context.mjs';
import * as L from './logic.mjs';
import { artName } from './art.mjs';
import { ArtView } from './island.mjs';
import { dayClass } from './list.mjs';
import { hit, mark, habitMenu, openForm, drop } from './acts.mjs';

export function Detail({ id }) {
  const pane = usePane(), h = store.get(id), T = today(), Y = +T.slice(0, 4), [year, setYear] = useState(Y), wd = useMemo(() => h && L.byWeekday(h), [h]), data = useMemo(() => h && L.yearData(h, year), [h, year]); usePlace({ title: h ? titleOf(h) : '習慣', kind: 'habit', id });
  if (!h || h.deletedAt || h.kind !== 'habit') return html`<${Page} title="習慣" back="#/habits"><${Empty} icon="plant" title="這個習慣不在了" action=${html`<${Btn} onClick=${() => pane.go('#/habits')}>回島上</${Btn}>`} /></${Page}>`;
  const n = L.grown(h), next = L.toNext(n), first = +L.bornOn(h).slice(0, 4), s = L.stateOf(h), m = L.measureOf(h), month = h.avoid ? L.countIn(h, startOfMonth(T), T) : L.countIn(h, startOfMonth(T), T), days = Array.from({ length: 14 }, (_, i) => addDays(T, i - 13)), vals = Object.keys(h.logs || {}).filter((d) => L.valueOn(h, d) > 0), avg = vals.length ? Math.round((vals.reduce((a, d) => a + L.valueOn(h, d), 0) / vals.length) * 10) / 10 : 0, text = L.weekdayText(wd), label = s === 'paused' ? '繼續' : h.avoid ? `記一${L.unitOf(h)}` : s === 'done' && m === 'check' ? '今天做了' : m === 'check' ? '做了' : m === 'time' ? '開始做' : `加 ${L.stepOf(h)} ${L.unitOf(h)}`;
  return html`<${Page} title=${titleOf(h)} back="#/habits" class="habd" actions=${html`<${IconBtn} n="pencil-simple" label="修改" onClick=${() => openForm(h)} /><${IconBtn} n="more-horizontal" label="更多" onClick=${async (e) => { await habitMenu(h, e.currentTarget, { list: L.live().filter((x) => !x.paused) }); }} />`}>
    <div class="habd-top"><div class="habd-art"><${ArtView} h=${h} size=${148} /></div><div><p class="habd-n"><b>${n}</b>${h.avoid ? '天守住了' : '天'}</p><p class="habd-s">${L.describe(h)}${h.cue ? `，${h.cue}` : ''}</p><p class="habd-s">${next ? `再 ${next} 天，${artName(h.art)}會再長大一點` : `${artName(h.art)}已經長到最大了`}</p><${Btn} kind=${s === 'done' && m === 'check' ? 'soft' : 'primary'} icon=${s === 'paused' ? 'play' : s === 'done' && m === 'check' ? 'check' : h.avoid || m === 'count' ? 'plus' : m === 'time' ? 'play' : 'check'} onClick=${(e) => (s === 'paused' ? L.setPaused(h.id, false) : hit(h, e.currentTarget))}>${label}</${Btn}>${s !== 'paused' && (m !== 'check' || h.avoid || L.periodOf(h, T)[0] !== T) && html`<span class="habd-now">${L.progressText(h)}</span>`}</div></div>
    <${Section} title="最近兩週" note="點一天可以補記"><div class="habd-days">${days.map((d) => html`<button type="button" key=${d} class=${cx(dayClass(h, d), d === T && 'is-today')} aria-label=${`${fmtDate(d)}：${L.valueOn(h, d) || '沒有紀錄'}`} onClick=${() => mark(h, d)}><small>${WEEK[toDate(d).getDay()]}</small><i>${dayClass(h, d) === 'is-on' && !h.avoid ? html`<${Icon} n="check" />` : L.valueOn(h, d) || ''}</i><small>${d === T ? '今天' : toDate(d).getDate()}</small></button>`)}</div></${Section}>
    ${wd && html`<${Section} title="通常星期幾做得到" note=${text}><div class="habd-wd">${wd.map((w) => html`<div key=${w.day} title=${w.of ? `${w.of} 次裡做到 ${w.done} 次` : '這天不用做'}><span><i style=${{ height: `${Math.round((w.rate || 0) * 100)}%` }} /></span><b>${w.name}</b><small>${w.of ? `${w.done}／${w.of}` : '–'}</small></div>`)}</div></${Section}>`}
    <${Section} title=${`${year} 年`} action=${first < Y && html`<span class="habd-y"><${IconBtn} n="caret-left" size="s" label="前一年" disabled=${year <= first} onClick=${() => setYear(year - 1)} /><${IconBtn} n="caret-right" size="s" label="後一年" disabled=${year >= Y} onClick=${() => setYear(year + 1)} /></span>`}><${Heatmap} bare stats=${false} data=${data.data} year=${year} today=${T} color=${h.color || 'matcha'} unit=${m === 'check' ? '' : L.unitOf(h)} valueName=${h.avoid ? '次數' : m === 'check' ? '做了' : L.unitOf(h)} onPick=${(p) => p.date <= T && mark(h, p.date)} /></${Section}>
    <p class="habd-foot">${[`這個月 ${month} ${h.avoid ? L.unitOf(h) : '天'}`, m !== 'check' && !h.avoid && avg ? `有做的日子平均 ${avg} ${L.unitOf(h)}` : '', `${fmtShort(L.bornOn(h))} 開始`].filter(Boolean).join('　')}</p></${Page}>`;
}

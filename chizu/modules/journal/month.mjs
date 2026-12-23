// 月曆：每一格是那天的縮圖。沒寫的日子就是空的，不提醒、不計算。
import { html, useRef } from '../../core/lib.mjs';
import { Page, IconBtn, Btn, cx, useSize, menu } from '../../core/ui.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { today, addMonths, monthGrid, toDate, WEEK, fmtDate } from '../../core/time.mjs';
import { PageView } from './page.mjs';
import { allPages, dayMap, isBlank } from './data.mjs';
import { Tabs } from './view.mjs';
import { saveMonth } from './share.mjs';

export default function Month({ ym }) {
  const pane = usePane(), T = today(), m = /^\d{4}-(0[1-9]|1[0-2])$/.test(ym || '') ? ym : T.slice(0, 7), box = useRef(), { w } = useSize(box), first = settings.get('week.first', 1), pages = allPages().filter((p) => p.date.slice(0, 7) === m && !p.report && !isBlank(p)), map = dayMap(pages), many = new Map(); for (const p of pages) many.set(p.date, (many.get(p.date) || 0) + 1);
  const grid = monthGrid(m + '-01', first), weeks = Array.from({ length: Math.ceil(grid.length / 7) }, (_, i) => grid.slice(i * 7, i * 7 + 7)).filter((l) => l.some((d) => d.slice(0, 7) === m)), gap = pane.size === 'narrow' ? 5 : 14, cw = Math.floor((Math.min(w, 860) - gap * 6) / 7), to = (n) => pane.go('#/journal/month/' + addMonths(m + '-01', n).slice(0, 7), { replace: true }), y = +m.slice(0, 4);
  const title = html`<button type="button" class="jn-date" aria-label="換月份" onClick=${(e) => menu(e.currentTarget, Array.from({ length: 12 }, (_, i) => ({ label: `${i + 1} 月`, checked: i + 1 === +m.slice(5), run: () => pane.go(`#/journal/month/${y}-${String(i + 1).padStart(2, '0')}`, { replace: true }) })), { title: `${y} 年` })}><h1>${+m.slice(5)} 月</h1><span>${y}${pages.length ? `・${map.size} 天` : ''}</span></button>`;
  return html`<${Page} wide title=${title} tabs=${html`<${Tabs} at="month" />`} actions=${html`${m !== T.slice(0, 7) && html`<${Btn} size="s" kind="plain" onClick=${() => pane.go('#/journal/month', { replace: true })}>這個月</${Btn}>`}<${IconBtn} n="caret-left" label="上個月" onClick=${() => to(-1)} /><${IconBtn} n="caret-right" label="下個月" onClick=${() => to(1)} />`} more=${pages.length ? [{ icon: 'gallery-vertical', label: '存成一張長圖', run: () => saveMonth(m) }] : undefined}>
    <div class="jn-month" ref=${box} style=${{ '--gap': gap + 'px' }}>${w > 0 && html`<div class="jn-week is-h" aria-hidden="true">${Array.from({ length: 7 }, (_, i) => html`<span key=${i}>${WEEK[(i + first) % 7]}</span>`)}</div>${weeks.map((l) => html`<div class="jn-week" key=${l[0]}>${l.map((d) => { if (d.slice(0, 7) !== m) return html`<span key=${d}></span>`; const p = map.get(d); return html`<a key=${d} href=${'#/journal/' + (p?.id || d)} class=${cx('jn-day-c', d === T && 'is-today', d > T && 'is-next', toDate(d).getDay() % 6 === 0 && 'is-we')} aria-label=${`${fmtDate(d)}${p ? '，有寫' : ''}`}>${p ? html`<${PageView} page=${p} w=${cw} />` : html`<span class="jn-day-0" style=${{ height: cw * 1.4 + 'px' }}></span>`}<b>${+d.slice(8)}</b>${many.get(d) > 1 && html`<small>${many.get(d)}</small>`}</a>`; })}</div>`)}`}</div></${Page}>`;
}

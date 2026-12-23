// 課程表：星期 × 節次。每週重複、分類是學習的日程就是課；節次時間和學院的課表共用同一份設定。
import { html, useMemo } from '../../../core/lib.mjs';
import { settings } from '../../../core/settings.mjs';
import { today, addDays, startOfWeek, mins, weekday } from '../../../core/time.mjs';
import { Btn, Icon, IconBtn, menu, loadCSS, cx } from '../../../core/ui.mjs';
import { periods, periodsOf, weekLabel } from '../../academy/terms.mjs';
import { WEEK_ZH } from '../mini.mjs';
import { press, toneClass, hhmm, nowIn } from './parts.mjs';

const isClass = (i) => i.type === 'event' && !i.wide && i.s != null && i.from === i.to && !!i.occ.event.recurrence && (!!i.occ.event.courseId || i.occ.event.category === 'study');
const academy = (fn) => async () => { await loadCSS(new URL('../../academy/style.css', import.meta.url).href); return fn(); };
const editPeriods = academy(async () => (await import('../../academy/forms.mjs')).periodsForm()), editTerm = academy(async () => (await import('../../academy/forms.mjs')).termForm()), importTable = academy(async () => (await import('../../academy/import.mjs')).importForm());

/** 對不上節次的課自己多一列；同一格撞在一起的並排 */
export function tableOf(list, ps) {
  const extra = new Map(), at = (i) => [hhmm(i.s), hhmm(i.e)]; for (const i of list) { const [from, to] = at(i); if (!periodsOf(from, to, ps)) extra.set(from + to, { n: '', from, to }); }
  const rows = [...ps, ...extra.values()].sort((a, b) => mins(a.from) - mins(b.from) || mins(a.to) - mins(b.to)), cells = list.map((i) => { const r = periodsOf(...at(i), rows) || [0, 0]; return { i, day: weekday(i.from), top: r[0], bottom: r[1] }; });
  for (const c of cells) { const hit = cells.filter((b) => b.day === c.day && b.top <= c.bottom && b.bottom >= c.top); c.of = hit.length; c.at = hit.indexOf(c); } return { rows, cells };
}
export function ClassesView({ ctx }) {
  const from = startOfWeek(ctx.date, 1), list = ctx.items(from, addDays(from, 6)).filter(isClass), ps = periods(), { rows, cells } = useMemo(() => tableOf(list, ps), [list, ps]), weekend = settings.get('academy.weekend', false) || cells.some((c) => c.day > 5), n = weekend ? 7 : 5, now = nowIn(), narrow = ctx.size === 'narrow';
  const add = (d, r, e) => ctx.add({ date: addDays(from, d - 1), start: r.from, end: r.to, category: 'study', recurrence: { freq: 'weekly', interval: 1, byWeekday: [d] }, mode: 'pro' }, e.currentTarget), taken = (d, k) => cells.some((c) => c.day === d && c.top <= k && c.bottom >= k);
  const more = (e) => menu(e.currentTarget, [{ label: '節次時間', icon: 'clock', run: editPeriods }, { label: '學期', icon: 'calendar-range', run: editTerm }, { label: '匯入課表', icon: 'file-down', run: importTable }, { label: '顯示週末', icon: 'calendar-days', checked: weekend, run: () => settings.toggle('academy.weekend', false) }]);
  return html`<div class="cv-scroll cv-cls"><div class="cv-bar1"><span class="cv-cls-w">${cells.length ? weekLabel(from) || '每週的課' : '點一格加一堂課'}</span>${cells.length ? html`<${Btn} size="s" kind="plain" icon="clock" onClick=${editPeriods}>節次時間</${Btn}>` : html`<${Btn} size="s" icon="file-down" onClick=${importTable}>匯入課表</${Btn}>`}<${IconBtn} n="ellipsis" size="s" label="課程表的選項" onClick=${more} /></div>
    <div class="cv-cls-g" style=${{ '--n': n, '--r': rows.length }} role="grid" aria-label="課程表">${Array.from({ length: n }, (_, k) => k + 1).map((d) => { const date = addDays(from, d - 1); return html`<div key=${'h' + d} class=${cx('cv-cls-d', date === today() && 'is-today')} style=${{ gridColumn: d + 1, gridRow: 1 }}><span>${narrow ? '' : '週'}${WEEK_ZH[d]}</span><b>${+date.slice(8)}</b></div>`; })}
      ${rows.map((r, k) => html`<div key=${'p' + k + r.from} class=${cx('cv-cls-p', from <= now.date && now.date <= addDays(from, 6) && mins(r.from) <= now.min && now.min < mins(r.to) && 'is-now')} style=${{ gridColumn: 1, gridRow: k + 2 }}><b>${r.n || '・'}</b><small>${r.from}</small><small>${r.to}</small></div>${Array.from({ length: n }, (_, q) => q + 1).map((d) => html`<button type="button" key=${`${k}-${d}`} class="cv-cls-c" tabindex=${taken(d, k) ? -1 : 0} disabled=${!ctx.canAdd || taken(d, k)} style=${{ gridColumn: d + 1, gridRow: k + 2 }} aria-label=${taken(d, k) ? undefined : `在週${WEEK_ZH[d]} ${r.from} 加一堂課`} onClick=${(e) => add(d, r, e)}><${Icon} n="plus" /></button>`)}`)}
      ${cells.filter((c) => c.day <= n).map((c) => { const q = press(c.i); return html`<div key=${c.i.key} ...${q} class=${cx('cv-cls-i', toneClass(c.i))} style=${{ ...q.style, gridColumn: c.day + 1, gridRow: `${c.top + 2} / ${c.bottom + 3}`, width: c.of > 1 ? `calc(${100 / c.of}% - 4px)` : undefined, marginLeft: c.of > 1 ? `calc(${(100 / c.of) * c.at}% + 2px)` : undefined }}><b>${c.i.title}</b>${c.i.place && html`<small>${c.i.place}</small>`}</div>`; })}</div></div>`;
}

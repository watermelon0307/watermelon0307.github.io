// 課程表：星期 × 節次。每週重複、分類是學習的日程就是課；節次時間和學院的課表共用同一份設定。
import { html, useMemo } from '../../../core/lib.mjs';
import { settings } from '../../../core/settings.mjs';
import { today, addDays, startOfWeek, mins, weekday } from '../../../core/time.mjs';
import { Btn, Icon, IconBtn, menu, loadCSS, cx } from '../../../core/ui.mjs';
import { periods, periodsOf, weekLabel } from '../../academy/terms.mjs';
import { WEEK_ZH } from '../mini.mjs';
import { press, toneClass, hhmm, nowIn } from './parts.mjs';

loadCSS(new URL('../style.css', import.meta.url).href);
function isClass(i) {
  if (i.type !== 'event' || i.wide || i.s == null || i.from !== i.to) return false; const ev = i.occ.event;
  return !!ev.recurrence && (!!ev.courseId || ev.category === 'study');
}
// 節次、學期、匯入用的是學院那邊的表單，點了才載入
const academy = (file, name) => async () => { await loadCSS(new URL('../../academy/style.css', import.meta.url).href); return (await import(`../../academy/${file}.mjs`))[name](); };
const editPeriods = academy('forms', 'periodsForm'), editTerm = academy('forms', 'termForm'), importTable = academy('import', 'importForm');

/** 對不上節次的課自己多一列；同一格撞在一起的並排 */
export function tableOf(list, ps) {
  const extra = new Map(), at = (i) => [hhmm(i.s), hhmm(i.e)];
  for (const i of list) { const [from, to] = at(i); if (!periodsOf(from, to, ps)) extra.set(from + to, { n: '', from, to }); }
  const rows = [...ps, ...extra.values()].sort((a, b) => mins(a.from) - mins(b.from) || mins(a.to) - mins(b.to));
  const cells = list.map((i) => { const [top, bottom] = periodsOf(...at(i), rows) || [0, 0]; return { i, day: weekday(i.from), top, bottom }; });
  for (const c of cells) { const hit = cells.filter((b) => b.day === c.day && b.top <= c.bottom && b.bottom >= c.top); c.of = hit.length; c.at = hit.indexOf(c); }
  return { rows, cells };
}

const spot = (day, row) => ({ gridColumn: day + 1, gridRow: row });
const DayHead = ({ d, date, narrow }) => html`<div class=${cx('cv-cls-d', date === today() && 'is-today')} style=${spot(d, 1)}><span>${narrow ? '' : '週'}${WEEK_ZH[d]}</span><b>${+date.slice(8)}</b></div>`;
const PeriodHead = ({ r, k, on }) => html`<div class=${cx('cv-cls-p', on && 'is-now')} style=${spot(0, k + 2)}><b>${r.n || '・'}</b><small>${r.from}</small><small>${r.to}</small></div>`;
/** 空的格子：點了加一堂課 */
const Slot = ({ d, k, r, taken, off, add }) => html`<button type="button" class="cv-cls-c" tabindex=${taken ? -1 : 0} disabled=${off || taken} style=${spot(d, k + 2)} aria-label=${taken ? undefined : `在週${WEEK_ZH[d]} ${r.from} 加一堂課`} onClick=${(e) => add(d, r, e)}><${Icon} n="plus" /></button>`;
function Lesson({ c }) {
  const q = press(c.i), share = 100 / c.of, side = c.of > 1 ? { width: `calc(${share}% - 4px)`, marginLeft: `calc(${share * c.at}% + 2px)` } : {};
  return html`<div ...${q} class=${cx('cv-cls-i', toneClass(c.i))} style=${{ ...q.style, ...spot(c.day, `${c.top + 2} / ${c.bottom + 3}`), ...side }}><b>${c.i.title}</b>${c.i.place && html`<small>${c.i.place}</small>`}</div>`;
}
export function ClassesView({ ctx }) {
  const from = startOfWeek(ctx.date, 1), till = addDays(from, 6), list = ctx.items(from, till).filter(isClass), ps = periods(), { rows, cells } = useMemo(() => tableOf(list, ps), [list, ps]);
  const weekend = settings.get('academy.weekend', false) || cells.some((c) => c.day > 5), days = weekend ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5], now = nowIn(), thisWeek = from <= now.date && now.date <= till;
  const add = (d, r, e) => ctx.add({ date: addDays(from, d - 1), start: r.from, end: r.to, category: 'study', recurrence: { freq: 'weekly', interval: 1, byWeekday: [d] }, mode: 'pro' }, e.currentTarget);
  const taken = (d, k) => cells.some((c) => c.day === d && c.top <= k && c.bottom >= k), current = (r) => thisWeek && mins(r.from) <= now.min && now.min < mins(r.to);
  const more = (e) => menu(e.currentTarget, [
    { label: '節次時間', icon: 'clock', run: editPeriods }, { label: '學期', icon: 'calendar-range', run: editTerm }, { label: '匯入課表', icon: 'file-down', run: importTable },
    { label: '顯示週末', icon: 'calendar-days', checked: weekend, run: () => settings.toggle('academy.weekend', false) }
  ]);
  const first = cells.length ? html`<${Btn} size="s" kind="plain" icon="clock" onClick=${editPeriods}>節次時間</${Btn}>` : html`<${Btn} size="s" icon="file-down" onClick=${importTable}>匯入課表</${Btn}>`;
  return html`<div class="cv-scroll cv-cls"><div class="cv-bar1"><span class="cv-cls-w">${cells.length ? weekLabel(from) || '每週的課' : '點一格加一堂課'}</span>${first}<${IconBtn} n="ellipsis" size="s" label="課程表的選項" onClick=${more} /></div>
    <div class="cv-cls-g" style=${{ '--n': days.length, '--r': rows.length }} role="grid" aria-label="課程表">${days.map((d) => html`<${DayHead} key=${'h' + d} d=${d} date=${addDays(from, d - 1)} narrow=${ctx.size === 'narrow'} />`)}
      ${rows.map((r, k) => html`<${PeriodHead} key=${'p' + k + r.from} r=${r} k=${k} on=${current(r)} />${days.map((d) => html`<${Slot} key=${`${k}-${d}`} d=${d} k=${k} r=${r} taken=${taken(d, k)} off=${!ctx.canAdd} add=${add} />`)}`)}
      ${cells.filter((c) => c.day <= days.length).map((c) => html`<${Lesson} key=${c.i.key} c=${c} />`)}</div></div>`;
}

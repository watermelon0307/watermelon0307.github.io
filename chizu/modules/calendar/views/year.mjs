// 年：十二個小月曆，顏色越深那天越忙。點日期看那一天，點月份進月檢視。
import { html, useMemo } from '../../../core/lib.mjs';
import { today, daysOf, monthGrid, weekday, fmtDate } from '../../../core/time.mjs';
import { cx } from '../../../core/ui.mjs';
import { WeekHead, monthOf } from '../mini.mjs';
import { dayNote } from '../layers.mjs';
import { busyByDay, busyLevel } from './lay.mjs';
import { dayPop } from './month.mjs';

/** 有整天的事但沒有排時間的，至少算一點 */
export function yearBusy(list, days) { const min = busyByDay(list, days), out = new Map(); for (const d of days) out.set(d, busyLevel(min.get(d))); for (const i of list) if (i.wide) for (const d of daysOf(i.from < days[0] ? days[0] : i.from, i.to > days.at(-1) ? days.at(-1) : i.to)) if (!out.get(d)) out.set(d, 1); return out; }
function Month({ ctx, m, level }) {
  const t = today(), pick = (e, d) => { if (ctx.size === 'narrow') return ctx.open('month', d); ctx.go(d); return dayPop(e.currentTarget, ctx, d); };
  return html`<section class=${cx('cv-y-m', m === monthOf(t) && 'is-now')}><button type="button" class="cv-y-t" onClick=${() => ctx.open('month', monthOf(ctx.date) === m ? ctx.date : m === monthOf(t) ? t : m + '-01')}>${+m.slice(5)}月</button><${WeekHead} first=${ctx.first} /><div class="cv-y-g">${monthGrid(m + '-01', ctx.first).map((d) => (monthOf(d) !== m ? html`<i key=${d} />` : html`<button type="button" key=${d} class=${cx('l' + (level.get(d) || 0), d === t && 'is-today', d === ctx.date && 'is-on', weekday(d) > 5 && 'is-we', dayNote(d)?.kind === 'red' && 'is-red')} aria-label=${`${fmtDate(d)}，${['沒有安排', '有一點事', '半天', '快滿了', '很滿'][level.get(d) || 0]}`} onClick=${(e) => pick(e, d)}>${+d.slice(8)}</button>`))}</div></section>`;
}
export const Legend = ({ from = '空', to = '滿' }) => html`<p class="cv-lg" aria-hidden="true">${from}<i class="l0" /><i class="l1" /><i class="l2" /><i class="l3" /><i class="l4" />${to}</p>`;
export function YearView({ ctx }) {
  const y = ctx.date.slice(0, 4), list = ctx.items(`${y}-01-01`, `${y}-12-31`), level = useMemo(() => yearBusy(list, daysOf(`${y}-01-01`, `${y}-12-31`)), [list, y]);
  return html`<div class="cv-scroll cv-y"><div class="cv-y-w">${Array.from({ length: 12 }, (_, k) => `${y}-${String(k + 1).padStart(2, '0')}`).map((m) => html`<${Month} key=${m} ctx=${ctx} m=${m} level=${level} />`)}</div><${Legend} /></div>`;
}

// 年：十二個小月曆，顏色越深那天越忙。點日期看那一天，點月份進月檢視。
import { html, useMemo } from '../../../core/lib.mjs';
import { today, daysOf, monthGrid, weekday, fmtDate } from '../../../core/time.mjs';
import { cx, loadCSS } from '../../../core/ui.mjs';
import { WeekHead, monthOf, landing } from '../mini.mjs';
import { dayNote } from '../layers.mjs';
import { busyByDay, busyLevel } from './lay.mjs';
import { dayPop } from './month.mjs';

loadCSS(new URL('../style.css', import.meta.url).href);
const LEVELS = ['沒有安排', '有一點事', '半天', '快滿了', '很滿'];
/** 每天忙到第幾階。有整天的事但沒有排時間的，至少算一點 */
export function yearBusy(list, days) {
  const min = busyByDay(list, days), out = new Map(days.map((d) => [d, busyLevel(min.get(d))])), first = days[0], last = days.at(-1);
  for (const i of list) if (i.wide) for (const d of daysOf(i.from < first ? first : i.from, i.to > last ? last : i.to)) if (!out.get(d)) out.set(d, 1);
  return out;
}
function Day({ ctx, d, level }) {
  const pick = (e) => { if (ctx.size === 'narrow') return ctx.open('month', d); ctx.go(d); return dayPop(e.currentTarget, ctx, d); };
  const tone = cx('l' + level, d === today() && 'is-today', d === ctx.date && 'is-on', weekday(d) > 5 && 'is-we', dayNote(d)?.kind === 'red' && 'is-red');
  return html`<button type="button" class=${tone} aria-label=${`${fmtDate(d)}，${LEVELS[level]}`} onClick=${pick}>${+d.slice(8)}</button>`;
}
function Month({ ctx, m, level }) {
  const open = () => ctx.open('month', monthOf(ctx.date) === m ? ctx.date : landing(m));
  return html`<section class=${cx('cv-y-m', m === monthOf(today()) && 'is-now')}><button type="button" class="cv-y-t" onClick=${open}>${+m.slice(5)}月</button><${WeekHead} first=${ctx.first} />
    <div class="cv-y-g">${monthGrid(m + '-01', ctx.first).map((d) => (monthOf(d) === m ? html`<${Day} key=${d} ctx=${ctx} d=${d} level=${level.get(d) || 0} />` : html`<i key=${d} />`))}</div></section>`;
}
export const Legend = ({ from = '空', to = '滿' }) => html`<p class="cv-lg" aria-hidden="true">${from}${[0, 1, 2, 3, 4].map((n) => html`<i key=${n} class=${'l' + n} />`)}${to}</p>`;
export function YearView({ ctx }) {
  const y = ctx.date.slice(0, 4), a = `${y}-01-01`, z = `${y}-12-31`, list = ctx.items(a, z), level = useMemo(() => yearBusy(list, daysOf(a, z)), [list, y]), months = Array.from({ length: 12 }, (_, k) => `${y}-${String(k + 1).padStart(2, '0')}`);
  return html`<div class="cv-scroll cv-y"><div class="cv-y-w">${months.map((m) => html`<${Month} key=${m} ctx=${ctx} m=${m} level=${level} />`)}</div><${Legend} /></div>`;
}

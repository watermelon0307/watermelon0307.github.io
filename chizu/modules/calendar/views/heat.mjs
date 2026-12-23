// 熱力圖：一年裡哪些日子忙、哪些日子做完很多事。數字都從日程、待辦和專注紀錄算出來。
import { html, useMemo } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { today, daysOf, weekday, dateOf, fmtDuration, fmtDate, addDays, endOfMonth, startOfWeek } from '../../../core/time.mjs';
import { Seg, Empty, cx } from '../../../core/ui.mjs';
import { busyByDay } from './lay.mjs';
import { dayPop } from './month.mjs';
import { Legend } from './year.mjs';
import { WEEK_ZH, weekHead } from '../mini.mjs';

/** 每一天完成幾件：待辦（含重複的每一次）加上標記完成的日程 */
export function doneByDay(list, days) {
  const m = new Map(days.map((d) => [d, 0])), add = (iso) => { const d = iso && dateOf(iso); if (m.has(d)) m.set(d, m.get(d) + 1); };
  for (const t of store.all('task')) { const log = t.doneLog || []; if (log.length) log.forEach((l) => add(l.at)); else if (t.status === 'done') add(t.doneAt); } for (const i of list) if (i.type === 'event' && i.done && m.has(i.from)) m.set(i.from, m.get(i.from) + 1); return m;
}
const STEPS = { busy: [1, 120, 300, 480], done: [1, 3, 5, 8] }, levelOf = (v, s) => s.filter((x) => v >= x).length;
export function HeatView({ ctx }) {
  const y = ctx.date.slice(0, 4), days = useMemo(() => daysOf(`${y}-01-01`, `${y}-12-31`), [y]), mode = settings.get('cal.heat', 'busy'), list = ctx.items(days[0], days.at(-1)), tasks = store.all('task'), data = useMemo(() => (mode === 'busy' ? busyByDay(list, days) : doneByDay(list, days)), [mode, list, days, tasks]);
  const say = (v) => (mode === 'busy' ? (v ? fmtDuration(v) : '沒有安排') : v ? `完成 ${v} 件` : '沒有紀錄'), sum = [...data.values()].reduce((a, b) => a + b, 0), top = days.reduce((a, d) => (data.get(d) > data.get(a) ? d : a), days[0]), by = days.reduce((a, d) => { a[weekday(d)] += data.get(d); return a; }, Array(8).fill(0)), wd = by.indexOf(Math.max(...by)), s = STEPS[mode];
  const cell = (d) => html`<button type="button" key=${d} class=${cx('l' + levelOf(data.get(d), s), d === today() && 'is-today', d === ctx.date && 'is-on')} data-date=${d} title=${`${fmtDate(d)}　${say(data.get(d))}`} aria-label=${`${fmtDate(d)}，${say(data.get(d))}`} tabindex=${d === ctx.date ? 0 : -1} onClick=${(e) => { ctx.go(d); dayPop(e.currentTarget, ctx, d); }} />`;
  const keys = (e) => { const wide = ctx.size !== 'narrow', n = (wide ? { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 } : { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -30, ArrowDown: 30 })[e.key], d = n && e.target.dataset.date && addDays(e.target.dataset.date, n); if (!d) return; e.preventDefault(); e.stopPropagation(); e.currentTarget.querySelector(`[data-date="${d}"]`)?.focus(); };
  // 電腦：直的是星期、橫的是週；手機放不下五十三欄，改成一列一個月
  const cols = useMemo(() => { const out = []; for (let d = startOfWeek(days[0], ctx.first); d <= days.at(-1); d = addDays(d, 7)) out.push(daysOf(d, addDays(d, 6))); return out; }, [days, ctx.first]);
  const wide = html`<div class="cv-ht" style=${{ '--c': cols.length }} data-cal onKeyDown=${keys}><div class="cv-ht-w" aria-hidden="true">${weekHead(ctx.first).map((w, i) => html`<span key=${w}>${i % 2 ? '' : WEEK_ZH[w]}</span>`)}</div>${cols.map((c) => { const one = c.find((d) => d.slice(8) === '01' && d.slice(0, 4) === y); return html`<div key=${c[0]} class="cv-ht-c"><small>${one ? `${+one.slice(5, 7)}月` : ''}</small>${c.map((d) => (d.slice(0, 4) === y ? cell(d) : html`<i key=${d} />`))}</div>`; })}</div>`;
  const tall = html`<div class="cv-hm" data-cal onKeyDown=${keys}>${Array.from({ length: 12 }, (_, k) => `${y}-${String(k + 1).padStart(2, '0')}-01`).map((a) => html`<div key=${a}><small>${+a.slice(5, 7)}月</small>${daysOf(a, endOfMonth(a)).map(cell)}</div>`)}</div>`;
  return html`<div class="cv-scroll cv-heat"><div class="cv-bar1"><${Seg} label="看什麼" size="s" value=${mode} options=${[{ v: 'busy', label: '忙碌' }, { v: 'done', label: '完成' }]} onChange=${(v) => settings.set('cal.heat', v)} /><${Legend} from="少" to="多" /></div>${ctx.size === 'narrow' ? tall : wide}
    ${sum ? html`<dl class="cv-sum"><div><dt>${mode === 'busy' ? '一共排了' : '一共完成'}</dt><dd>${mode === 'busy' ? fmtDuration(sum) : `${sum} 件`}</dd></div><div><dt>${mode === 'busy' ? '最忙的一天' : '最有成果的一天'}</dt><dd>${fmtDate(top)}<small>${say(data.get(top))}</small></dd></div><div><dt>${mode === 'busy' ? '最常忙的' : '最常完成的'}</dt><dd>週${WEEK_ZH[wd]}</dd></div></dl>` : html`<${Empty} small icon="flame" title=${mode === 'busy' ? '這一年還沒有排時間的日程' : '這一年還沒有完成的紀錄'} text=${mode === 'busy' ? '有開始和結束時間的日程才算得出忙不忙。' : '勾掉待辦、把日程標成完成，這裡就會有顏色。'} />`}</div>`;
}

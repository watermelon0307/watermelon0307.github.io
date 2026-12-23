// 熱力圖：一年裡哪些日子忙、哪些日子做完很多事。數字都從日程、待辦和專注紀錄算出來。
import { html, useMemo } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { today, daysOf, weekday, dateOf, fmtDuration, fmtDate, addDays, endOfMonth, startOfWeek } from '../../../core/time.mjs';
import { Seg, Empty, cx, loadCSS } from '../../../core/ui.mjs';
import { busyByDay } from './lay.mjs';
import { dayPop } from './month.mjs';
import { Legend } from './year.mjs';
import { WEEK_ZH, weekHead } from '../mini.mjs';

loadCSS(new URL('../style.css', import.meta.url).href);
/** 每一天完成幾件：待辦（含重複的每一次）加上標記完成的日程 */
export function doneByDay(list, days) {
  const m = new Map(days.map((d) => [d, 0])), add = (d) => { if (d && m.has(d)) m.set(d, m.get(d) + 1); };
  for (const t of store.all('task')) { if (t.doneLog?.length) t.doneLog.forEach((l) => add(l.at && dateOf(l.at))); else if (t.status === 'done') add(t.doneAt && dateOf(t.doneAt)); }
  for (const i of list) if (i.type === 'event' && i.done) add(i.from);
  return m;
}
// 兩種看法：steps 是每一階從多少開始；其他是畫面上的字
const MODES = {
  busy: { label: '忙碌', of: busyByDay, steps: [1, 120, 300, 480], say: (v) => (v ? fmtDuration(v) : '沒有安排'), total: '一共排了', top: '最忙的一天', often: '最常忙的', none: '這一年還沒有排時間的日程', how: '有開始和結束時間的日程才算得出忙不忙。' },
  done: { label: '完成', of: doneByDay, steps: [1, 3, 5, 8], say: (v) => (v ? `完成 ${v} 件` : '沒有紀錄'), total: '一共完成', top: '最有成果的一天', often: '最常完成的', none: '這一年還沒有完成的紀錄', how: '勾掉待辦、把日程標成完成，這裡就會有顏色。' }
};
const WIDE = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }, TALL = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -30, ArrowDown: 30 };
function walk(e, keys) {
  const n = keys[e.key], from = e.target.dataset.date; if (!n || !from) return;
  e.preventDefault(); e.stopPropagation(); e.currentTarget.querySelector(`[data-date="${addDays(from, n)}"]`)?.focus();
}
/** 電腦：直的是星期、橫的是週 */
function Weeks({ y, days, first, cell }) {
  const cols = useMemo(() => { const out = []; for (let d = startOfWeek(days[0], first); d <= days.at(-1); d = addDays(d, 7)) out.push(daysOf(d, addDays(d, 6))); return out; }, [days, first]);
  const col = (week) => { const one = week.find((d) => d.slice(8) === '01' && d.slice(0, 4) === y); return html`<div key=${week[0]} class="cv-ht-c"><small>${one ? `${+one.slice(5, 7)}月` : ''}</small>${week.map((d) => (d.slice(0, 4) === y ? cell(d) : html`<i key=${d} />`))}</div>`; };
  return html`<div class="cv-ht" style=${{ '--c': cols.length }} data-cal onKeyDown=${(e) => walk(e, WIDE)}><div class="cv-ht-w" aria-hidden="true">${weekHead(first).map((w, i) => html`<span key=${w}>${i % 2 ? '' : WEEK_ZH[w]}</span>`)}</div>${cols.map(col)}</div>`;
}
/** 手機放不下五十三欄，改成一列一個月 */
function Months({ y, cell }) {
  const starts = Array.from({ length: 12 }, (_, k) => `${y}-${String(k + 1).padStart(2, '0')}-01`);
  return html`<div class="cv-hm" data-cal onKeyDown=${(e) => walk(e, TALL)}>${starts.map((a) => html`<div key=${a}><small>${+a.slice(5, 7)}月</small>${daysOf(a, endOfMonth(a)).map(cell)}</div>`)}</div>`;
}
function Summary({ mode, data, days }) {
  const sum = [...data.values()].reduce((a, b) => a + b, 0); if (!sum) return html`<${Empty} small icon="flame" title=${mode.none} text=${mode.how} />`;
  const top = days.reduce((a, d) => (data.get(d) > data.get(a) ? d : a), days[0]), by = Array(8).fill(0); for (const d of days) by[weekday(d)] += data.get(d);
  return html`<dl class="cv-sum"><div><dt>${mode.total}</dt><dd>${mode === MODES.busy ? fmtDuration(sum) : `${sum} 件`}</dd></div><div><dt>${mode.top}</dt><dd>${fmtDate(top)}<small>${mode.say(data.get(top))}</small></dd></div>
    <div><dt>${mode.often}</dt><dd>週${WEEK_ZH[by.indexOf(Math.max(...by))]}</dd></div></dl>`;
}
export function HeatView({ ctx }) {
  const y = ctx.date.slice(0, 4), days = useMemo(() => daysOf(`${y}-01-01`, `${y}-12-31`), [y]), id = settings.get('cal.heat', 'busy'), mode = MODES[id] || MODES.busy;
  const list = ctx.items(days[0], days.at(-1)), tasks = store.all('task'), data = useMemo(() => mode.of(list, days), [mode, list, days, tasks]), level = (d) => mode.steps.filter((x) => data.get(d) >= x).length;
  const cell = (d) => html`<button type="button" key=${d} class=${cx('l' + level(d), d === today() && 'is-today', d === ctx.date && 'is-on')} data-date=${d} title=${`${fmtDate(d)}　${mode.say(data.get(d))}`} aria-label=${`${fmtDate(d)}，${mode.say(data.get(d))}`}
    tabindex=${d === ctx.date ? 0 : -1} onClick=${(e) => { ctx.go(d); dayPop(e.currentTarget, ctx, d); }} />`;
  return html`<div class="cv-scroll cv-heat"><div class="cv-bar1"><${Seg} label="看什麼" size="s" value=${id} options=${Object.entries(MODES).map(([v, m]) => ({ v, label: m.label }))} onChange=${(v) => settings.set('cal.heat', v)} /><${Legend} from="少" to="多" /></div>
    ${ctx.size === 'narrow' ? html`<${Months} y=${y} cell=${cell} />` : html`<${Weeks} y=${y} days=${days} first=${ctx.first} cell=${cell} />`}<${Summary} mode=${mode} data=${data} days=${days} /></div>`;
}

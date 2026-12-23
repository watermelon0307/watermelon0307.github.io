// 翻開的計畫本：左頁是這一層要完成的幾件事，右頁是它們落在哪些時間。左右翻頁換期間，點一件事往下一層拆。
import { html, useMemo, useRef } from '../../core/lib.mjs';
import { isOn } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { loadOn } from '../../core/agenda.mjs';
import { today, addDays, monthGrid, weekday, daysOf, fmtDuration, WEEK } from '../../core/time.mjs';
import { Page, Seg, IconBtn, Btn, Icon, cx, useNow, useHotkey } from '../../core/ui.mjs';
import { LEVELS, periodOf, rangeOf, shift, partsOf, nameOf, spanText, daysLeft, isNow, pointIn, weekdayName } from './periods.mjs';
import { goalsIn } from './goals.mjs';
import { marksIn } from './marks.mjs';
import { weekRoom } from './week.mjs';
import { roomOn } from './days.mjs';
import { axisOf, allDayOf } from './day.mjs';
import { Go, GoalLine, GoalDot, MarkLine, KindChip, RoomBar, BlockLine, roomWord, roughly } from './parts.mjs';
import { WeekFocus, DayPicks } from './picks.mjs';
import { DayAxis } from './axis.mjs';
import { useFlip } from './flip.mjs';

const link = (level, period) => `#/planner/${level}/${period}`;
const WORD = { year: '這一年', quarter: '這一季', month: '這個月', week: '這一週', day: '這一天' }, PREV = { year: '上一年', quarter: '上一季', month: '上個月', week: '上一週', day: '前一天' }, NEXT = { year: '下一年', quarter: '下一季', month: '下個月', week: '下一週', day: '後一天' };
const wordOf = (level, period) => (isNow(level, period) ? WORD[level] : nameOf(level, period));

function Head({ level, period }) {
  const pane = usePane(), r = rangeOf(level, period), left = daysLeft(level, period), now = isNow(level, period), move = (n) => pane.go(link(level, shift(level, period, n)), { replace: true });
  useHotkey('alt+arrowleft', () => move(-1)); useHotkey('alt+arrowright', () => move(1));
  const sub = level === 'day' ? weekdayName(r.from) : [spanText(r), now && left > 1 && level !== 'week' ? `還有 ${left} 天` : ''].filter(Boolean).join('・');
  return html`<div class="pl-h"><div><h1>${nameOf(level, period)}</h1><small class="num">${sub}</small></div><span class="pl-h-a"><${IconBtn} n="chevron-left" label=${PREV[level]} onClick=${() => move(-1)} />${!now && html`<${Btn} size="s" kind="plain" onClick=${() => pane.go(link(level, periodOf(level, today())), { replace: true })}>${level === 'day' ? '今天' : '回到現在'}</${Btn}>`}<${IconBtn} n="chevron-right" label=${NEXT[level]} onClick=${() => move(1)} /></span></div>`;
}
const MORE = (pane, period, level) => [
  { label: '從截止日倒推', icon: 'flag', run: () => pane.go('#/planner/back') }, { label: '試算完成日', icon: 'chart-line', run: () => pane.go('#/planner/sim') },
  { label: '每週回顧', icon: 'notebook-pen', run: () => pane.go('#/planner/review' + (level === 'week' ? '/' + period : '')) },
  ...(level === 'day' ? [{ label: '臨時有事，重新安排', icon: 'calendar-sync', run: () => import('../calendar/open.mjs').then((m) => m.openPlan('rearrange', { date: period })) }] : []), ...(['day', 'week'].includes(level) && isOn('tasks') ? [{ label: '用四象限看待辦', icon: 'grid-four', run: () => pane.go('#/tasks?as=matrix') }] : []), '-', { label: '休息日與精力', icon: 'coffee', run: () => pane.go('#/settings/planner') }
];

export function Book({ level, period }) {
  const pane = usePane(), narrow = pane.size === 'narrow', book = useRef(); useNow(60000); useFlip(book, period, (n) => pane.go(link(level, shift(level, period, n)), { replace: true }));
  const at = pointIn(level, period), main = { week: ['calendar-range', '排這一週', () => pane.go('#/planner/plan/' + period)], day: ['wand-sparkles', isNow('day', period) ? '幫我排今天' : '幫我排這一天', () => import('./moves.mjs').then((m) => m.openFill(period))] }[level] || ['plus', '新目標', () => pane.go(`#/planner/new?level=${level}&period=${period}`)];
  const past = rangeOf(level, period).to < today(), button = !past && html`<${Btn} kind="primary" icon=${main[0]} size=${narrow ? 'l' : 'm'} block=${narrow} onClick=${main[2]}>${main[1]}</${Btn}>`;
  return html`<${Page} wide class=${'pl is-' + level} title=${html`<${Head} level=${level} period=${period} />`} actions=${!narrow && button} foot=${narrow && button} more=${() => MORE(pane, period, level)}
    tabs=${html`<${Seg} block=${narrow} label="看多遠" value=${level} onChange=${(v) => pane.go(link(v, periodOf(v, at)))} options=${LEVELS.map((l) => ({ v: l.id, label: l.name }))} />`}>
    <div class="pl-book" ref=${book}><section class="pl-left">${level === 'day' ? html`<${DayPicks} date=${period} />` : html`${level === 'week' && html`<${WeekFocus} week=${period} />`}<${Goals} level=${level} period=${period} />`}</section>
      <section class="pl-right">${{ year: YearSide, quarter: QuarterSide, month: MonthSide, week: WeekSide, day: DaySide }[level]({ period, narrow, size: pane.size })}</section></div>
  </${Page}>`;
}

// ---------- 左頁 ----------
function Goals({ level, period }) {
  const list = goalsIn(level, period), done = list.filter((g) => g.status === 'done').length, add = `#/planner/new?level=${level}&period=${period}`;
  return html`<div class="pl-goals"><header><h2>${level === 'week' ? '這週的目標' : `${wordOf(level, period)}要完成`}</h2>${list.length > 0 && html`<span class="cz-side num">${done ? `${done} / ${list.length}` : ''}</span>`}</header>
    ${list.map((g) => html`<${GoalLine} key=${g.id} g=${g} />`)}
    ${!list.length && level !== 'week' && html`<p class="pl-quiet">${level === 'year' ? '一年裡最想做到的，兩三件就好。' : level === 'quarter' ? '90 天夠做完一兩件像樣的事。' : '這個月先往前走一小段。'}</p>`}
    <${Go} to=${add} class="pl-add"><${Icon} n="plus" />${list.length ? '再加一個' : '寫下想完成的事'}</${Go}></div>`;
}

// ---------- 右頁：年 → 四季 ----------
function YearSide({ period }) {
  return html`<div class="pl-rows">${partsOf('year', period).map((q) => {
    const r = rangeOf('quarter', q), list = goalsIn('quarter', q), marks = marksIn(r.from, r.to).filter((m) => m.kind !== 'task').slice(0, 3), now = isNow('quarter', q), past = r.to < today();
    return html`<div key=${q} class=${cx('pl-q', now && 'is-now', past && 'is-past', past && !list.length && !marks.length && 'is-gone')}><${Go} to=${link('quarter', q)} class="pl-q-h"><b>第 ${q.slice(-1)} 季</b><small class="num">${+r.from.slice(5, 7)}–${+r.to.slice(5, 7)} 月</small></${Go}><div>${list.map((g) => html`<${GoalDot} key=${g.id} g=${g} />`)}${marks.map((m) => html`<${MarkLine} key=${m.id} m=${m} />`)}${!list.length && !marks.length && html`<${Go} to=${`#/planner/new?level=quarter&period=${q}`} class="pl-none">${past ? '沒有留下目標' : '還沒安排'}</${Go}>`}</div></div>`;
  })}</div>`;
}
// ---------- 季 → 三個月、每一週 ----------
function QuarterSide({ period, narrow }) {
  const T = today(), r = rangeOf('quarter', period), load = useMemo(() => new Map(loadOn(r.from, r.to).map((d) => [d.date, d.busyMinutes + (d.taskMinutes || 0)])), [r.from, T, Math.floor(Date.now() / 60000)]);
  const weeks = (m) => partsOf('month', m).filter((w) => { const x = rangeOf('week', w); return addDays(x.from, 3).slice(0, 7) === m; }), sum = (w) => daysOf(rangeOf('week', w).from, rangeOf('week', w).to).reduce((n, d) => n + (load.get(d) || 0), 0), top = Math.max(600, ...partsOf('quarter', period).flatMap(weeks).map(sum));
  return html`<div class="pl-3">${partsOf('quarter', period).map((m) => {
    const x = rangeOf('month', m), list = goalsIn('month', m), marks = marksIn(x.from, x.to).slice(0, 4), rows = weeks(m), bare = narrow && !rows.some(sum);
    return html`<div key=${m} class=${cx('pl-m', isNow('month', m) && 'is-now', x.to < T && 'is-past', x.to < T && bare && !list.length && !marks.length && 'is-gone')}><${Go} to=${link('month', m)} class="pl-m-h"><b>${+m.slice(5)} 月</b><${Icon} n="chevron-right" /></${Go}>
      <div class="pl-m-g">${list.map((g) => html`<${GoalDot} key=${g.id} g=${g} />`)}${marks.map((k) => html`<${MarkLine} key=${k.id} m=${k} />`)}${!list.length && !marks.length && html`<span class="pl-none">${x.to < T ? '沒有留下紀錄' : '還沒安排'}</span>`}</div>
      ${!bare && html`<div class="pl-ws">${rows.map((w) => { const n = sum(w); return html`<${Go} key=${w} to=${link('week', w)} class=${cx('pl-w', isNow('week', w) && 'is-now')} title=${n ? `排了 ${fmtDuration(n)}` : '還沒排'}><small class="num">${spanText(rangeOf('week', w)).split(' ')[0]}</small><span class="pl-bar"><i style=${{ width: (n / top) * 100 + '%' }} /></span></${Go}>`; })}</div>`}</div>`;
  })}</div>${load.size > 0 && html`<p class="pl-key is-q"><i class="is-full" />那一週排了多少</p>`}`;
}
// ---------- 月 → 月曆 ----------
function MonthSide({ period }) {
  const T = today(), days = monthGrid(period + '-01'), marks = marksIn(days[0], days.at(-1)), by = new Map(), load = useMemo(() => new Map(loadOn(days[0], days.at(-1)).map((d) => [d.date, d.ratio])), [period, Math.floor(Date.now() / 60000)]); for (const m of marks) by.set(m.date, [...(by.get(m.date) || []), m]);
  const near = marks.filter((m) => m.date.slice(0, 7) === period && m.date >= T && !m.done).slice(0, 5), tint = (d) => { const r = load.get(d) || 0; return r >= 0.85 ? 3 : r >= 0.5 ? 2 : r >= 0.2 ? 1 : 0; };
  return html`<div class="pl-cal" role="grid" aria-label="月曆">${[1, 2, 3, 4, 5, 6, 0].map((d) => html`<small key=${'h' + d} class="pl-cal-h">${WEEK[d]}</small>`)}${days.map((d) => { const l = by.get(d) || []; return html`<${Go} key=${d} to=${link('day', d)} class=${cx('pl-day', 'is-' + tint(d), d.slice(0, 7) !== period && 'is-out', d === T && 'is-today')} aria-label=${`${+d.slice(5, 7)} 月 ${+d.slice(8)} 日${l.length ? `，${l.map((m) => m.title).join('、')}` : ''}`}><b class="num">${+d.slice(8)}</b>${l.slice(0, 2).map((m) => html`<span key=${m.id} class=${m.done ? 'is-done' : ''}>${m.title}</span>`)}${l.length > 2 && html`<em>＋${l.length - 2}</em>`}</${Go}>`; })}</div>
    <p class="pl-key"><i class="is-1" /><i class="is-2" /><i class="is-3" />顏色越深，那天排得越滿</p>
    ${near.length > 0 && html`<div class="pl-near"><h3>快到的日子</h3>${near.map((m) => html`<${MarkLine} key=${m.id} m=${m} />`)}</div>`}`;
}
// ---------- 週 → 七天 ----------
function WeekSide({ period, narrow }) {
  const T = today(), r = rangeOf('week', period), rooms = new Map((r.to < T ? [] : roomOn(r.from < T ? T : r.from, r.to)).map((d) => [d.date, d])), total = weekRoom(period).reduce((n, d) => n + d.room, 0), top = Math.max(300, ...[...rooms.values()].map((d) => d.busy + d.planned + d.room)), max = narrow ? 4 : 7;
  return html`<header class="pl-r-h"><h2>落在哪幾天</h2>${r.to >= T && html`<span class="cz-side">還能排 ${roughly(total)}</span>`}</header>
    <div class="pl-7">${daysOf(r.from, r.to).map((d) => { const list = [...allDayOf(d), ...axisOf(d)], room = rooms.get(d); return html`<div key=${d} class=${cx('pl-c', d === T && 'is-today', d < T && 'is-past', weekday(d) > 5 && 'is-end')}><header><${Go} to=${link('day', d)}><small>${WEEK[weekday(d) % 7]}</small><b class="num">${+d.slice(8)}</b></${Go}>${d >= T && html`<${KindChip} date=${d} plain />`}</header>
      <div class="pl-c-l">${list.slice(0, max).map((o) => html`<${BlockLine} key=${o.key} o=${o} />`)}${list.length > max && html`<${Go} to=${link('day', d)} class="pl-none">還有 ${list.length - max} 件</${Go}>`}${!list.length && html`<span class="pl-none">${d < T ? '' : '空的'}</span>`}</div>${room && html`<footer><${RoomBar} d=${room} max=${top} /><small>${roomWord(room)}</small></footer>`}</div>`; })}</div>`;
}
function DaySide({ period }) { return html`<${DayAxis} date=${period} />`; }

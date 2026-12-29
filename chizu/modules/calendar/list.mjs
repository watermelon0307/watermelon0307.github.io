// 清單：一天一段往下排，像翻行事曆手冊。空的日子收成一行，不讓它佔版面。
import { html, useState, useMemo } from '../../core/lib.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, addDays, WEEK, weekday, fmtRelDay, minsToTime, hm, diffDays } from '../../core/time.mjs';
import { daysOfOccurrence, isTaskOpen, deadlineOn, setTaskDone, taskSlot } from '../../core/agenda.mjs';
import { Btn, Check, Empty, cx, menu, toast, usePress, useNow, useMore } from '../../core/ui.mjs';
import { look, eventMenu, minOf, seen, seenTasks, isPast, isLive } from './item.mjs';
import { lunarOf, isFest } from './lunar.mjs';

// 這一天的每一件事，照時間排：整天的在最前面，沒說幾點的待辦在最後面
export function itemsOn(d, occ, tasks) {
  const out = []; for (const o of occ) { const l = daysOfOccurrence(o); if (l[0] > d || l.at(-1) < d) continue; const a = o.allDay || l[0] < d; out.push({ key: o.key, o, at: a ? '' : minsToTime(minOf(o.startAt).min), end: o.allDay || l.at(-1) > d ? '' : minsToTime(minOf(o.endAt).min), days: l.length, nth: diffDays(l[0], d) + 1 }); }
  for (const t of tasks) {
    const slot = taskSlot(t);
    if (slot && slot.date <= d && d <= slot.last) {
      out.push({ key:t.id, t, at:slot.date < d ? '00:00' : slot.time, end:slot.endDate === d ? slot.endTime : '',
        cut:slot.date < d, more:slot.last > d });
    } else if (deadlineOn(t,d)) {
      out.push({ key:t.id, t, at:t.dueTime || '99', end:'', deadline:true });
    }
  }
  return out.sort((a, b) => a.at.localeCompare(b.at));
}
// now：這天已經到了（或過了），要分得出哪些結束了
export function EventRow({ x, onOpen, onTask, now }) {
  const { o, t } = x, p = usePress((at) => { if (o) menu(at, eventMenu(o), { title: titleOf(o.event) }); }, (e) => { if (e.target.closest('.cz-ck')) return; if (o) onOpen(o, e.currentTarget); else onTask(t, e.currentTarget); }), enter = (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) { e.preventDefault(); if (o) onOpen(o, e.currentTarget); else onTask(t, e.currentTarget); } };
  if (t) {
    const done = !isTaskOpen(t), hint = x.deadline ? (t.dueTime ? t.dueTime + ' 截止' : t.plannedAt ? '截止' : '')
      : x.cut ? (x.more ? '接續前一天，跨日' : '接續前一天') : x.more ? '隔天結束' : '';
    return html`<div class=${cx('ca-r is-task', done && 'is-done')} role="button" tabindex="0" ...${p} onKeyDown=${enter}><span>${x.at === '99' ? '' : html`<b>${x.at}</b>${x.end && html`<small>${x.end}</small>`}`}</span><${Check} on=${done} label=${titleOf(t)} onChange=${(v) => { setTaskDone(t.id, v); if (v) toast(`完成「${titleOf(t)}」`, { scene: 'done', undo: true, icon: 'check-circle' }); }} /><div><b>${titleOf(t)}</b>${hint && html`<small>${hint}</small>`}</div></div>`;
  }
  const e = o.event, tone = look(e), sub = [x.days > 1 && `第 ${x.nth} 天，共 ${x.days} 天`, e.location, e.participants?.length && e.participants.map((q) => q.name || q).join('、')].filter(Boolean).join('・'), live = now && isLive(o);
  return html`<div class=${cx('ca-r', tone.cls, e.status === 'done' && 'is-done', e.flexibility === 'tentative' && 'is-maybe', now && isPast(o) && 'is-past', live && 'is-live')} style=${tone.style} data-key=${o.key} role="button" tabindex="0" ...${p} onKeyDown=${enter}><span>${x.at ? html`<b>${x.at}</b>${x.end && html`<small>${x.end}</small>`}` : html`<small>整天</small>`}</span><i /><div><b>${titleOf(e)}</b>${sub && html`<small>${sub}</small>`}</div>${live && html`<em>進行中</em>`}</div>`;
}
export function DayList({ date, onOpen, onTask, onNew, bare }) {
  const occ = seen(date, date), tasks = seenTasks(date, date), list = useMemo(() => itemsOn(date, occ, tasks), [date, occ, tasks]), now = date <= today();
  if (!list.length && bare) return html`<p class="cz-dim">沒有安排</p>`; if (!list.length) return html`<div class="ca-none"><p>${fmtRelDay(date)}沒有安排</p>${onNew && html`<${Btn} size="s" icon="plus" onClick=${(e) => onNew({ date }, e.currentTarget)}>加日程</${Btn}>`}</div>`;
  return html`<div class="ca-rs">${list.map((x) => html`<${EventRow} key=${x.key} x=${x} now=${now} onOpen=${onOpen} onTask=${onTask} />`)}</div>`;
}
const D = ({ d, onDay }) => html`<button type="button" class=${cx('ca-ld', d === today() && 'is-today')} onClick=${() => onDay(d)} aria-label=${`看${fmtRelDay(d)}`}><b>${+d.slice(8)}</b><span>週${WEEK[weekday(d) % 7]}<small class=${isFest(d) ? 'is-fest' : ''}>${lunarOf(d)}</small></span></button>`;
export function Agenda({ from, onOpen, onTask, onNew, onDay }) {
  const [back, setBack] = useState(0), [n, mark] = useMore(720, 45), a = addDays(from, -back), z = addDays(from, n), occ = seen(a, z), tasks = seenTasks(a, z), T = today(); useNow(60000);
  const rows = useMemo(() => {
    const out = [], len = diffDays(a, z); let gap = null, month = '';
    for (let i = 0; i <= len; i++) { const d = addDays(a, i), list = itemsOn(d, occ, tasks); if (!list.length && d !== T) { gap = gap ? [gap[0], d] : [d, d]; continue; } if (gap && out.length) out.push({ gap }); gap = null; if (d.slice(0, 7) !== month) { month = d.slice(0, 7); out.push({ month }); } out.push({ d, list }); } return out;
  }, [a, z, occ, tasks, T]), some = rows.some((r) => r.list?.length);
  return html`<div class="ca-l">${back < 365 && html`<${Btn} size="s" kind="plain" icon="caret-up" class="ca-l-up" onClick=${() => setBack((b) => b + 30)}>看更早的</${Btn}>`}
    ${rows.map((r) => (r.month ? html`<h2 key=${'m' + r.month}>${r.month.slice(0, 4) === T.slice(0, 4) ? '' : r.month.slice(0, 4) + ' 年 '}${+r.month.slice(5)} 月</h2>` : r.gap ? html`<p key=${'g' + r.gap[0]} class="ca-l-g">${r.gap[0] === r.gap[1] ? `${+r.gap[0].slice(5, 7)}/${+r.gap[0].slice(8)}` : `${+r.gap[0].slice(5, 7)}/${+r.gap[0].slice(8)} – ${+r.gap[1].slice(5, 7)}/${+r.gap[1].slice(8)}`} 沒有安排</p>` : html`<section key=${r.d} data-day=${r.d}><${D} d=${r.d} onDay=${onDay} /><div class="ca-rs">${r.list.length ? withNow(r.list, r.d === T).map((x) => (x.now ? html`<p key="now" class="ca-l-now"><b>${hm()}</b><i /></p>` : html`<${EventRow} key=${x.key} x=${x} now=${r.d <= T} onOpen=${onOpen} onTask=${onTask} />`)) : html`<div class="ca-r is-none"><span /><div><small>今天沒有安排</small></div></div>`}</div></section>`))}
    ${!some && html`<${Empty} small icon="calendar-dots" title="接下來沒有安排" text="加一個日程，或把待辦排進來。" action=${html`<${Btn} icon="plus" onClick=${(e) => onNew({ date: T }, e.currentTarget)}>加日程</${Btn}>`} />`}${mark}</div>`;
}
// 今天的清單裡畫一條「現在」：在還沒開始的第一件事前面
function withNow(list, on) { if (!on) return list; const t = hm(), i = list.findIndex((x) => x.at > t && x.at !== '99'); if (i < 0 || !list.some((x) => x.at && x.at !== '99')) return list; return [...list.slice(0, i), { now: true }, ...list.slice(i)]; }

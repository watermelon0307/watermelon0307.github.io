// 從截止日倒推：一共要多久、什麼時候要好 → 每天要做多少。排不下就直接說差幾小時，給三條路。
import { html, useState, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { today, addDays, fmtDuration, WEEK, weekday } from '../../core/time.mjs';
import { Page, Btn, Icon, Field, Input, DateField, Stepper, Select, Toggle, toast, cx } from '../../core/ui.mjs';
import { estimateFor } from '../tasks/estimate.mjs';
import { quota, applyQuota, sayQuota } from './back.mjs';
import { goalOf, tasksOf } from './goals.mjs';
import { dayText } from './periods.mjs';

const CAPS = [[0, '不限'], [60, '1 小時'], [90, '1 個半小時'], [120, '2 小時'], [180, '3 小時'], [240, '4 小時']];
export default function BackPlan({ query = {} }) {
  const pane = usePane(), task = store.get(query.task), goal = goalOf(query.goal), rest = goal ? tasksOf(goal.id).filter((t) => t.status !== 'done').reduce((n, t) => n + (t.estimate || 0), 0) : 0;
  const [title, setTitle] = useState(query.title || (task ? titleOf(task) : goal ? titleOf(goal) : '')), [due, setDue] = useState(query.due || task?.due || goal?.due || addDays(today(), 14)), [hours, setHours] = useState(+query.hours || Math.round(((task?.estimate || rest || 600) / 60) * 2) / 2), [cap, setCap] = useState(0), [spare, setSpare] = useState(true), [busy, setBusy] = useState(false);
  const q = useMemo(() => quota({ minutes: hours * 60, deadline: due, perDay: cap || null, spare: spare ? 1 : 0, exclude: task ? [task.id] : [] }), [hours, due, cap, spare, today()]), est = useMemo(() => (title.trim() ? estimateFor({ title }) : null), [title]), top = Math.max(60, ...q.days.map((d) => d.minutes)), late = due < today();
  const save = async () => { setBusy(true); try { const r = await applyQuota(q, { title: title.trim(), deadline: due, taskId: task?.id, goalId: goal?.id }); toast(`排進 ${r.ids.length} 個時間塊`, { undo: r.undo, icon: 'calendar-check' }); pane.go('#/planner/week', { replace: true }); } catch (e) { toast(e.message, { tone: 'bad' }); setBusy(false); } };
  const roads = q.short ? [q.extra && { icon: 'plus', label: '每天多排一點', sub: `一天多 ${fmtDuration(q.extra)}`, run: () => pane.go('#/settings/planner') }, q.later && { icon: 'calendar-plus', label: '往後延', sub: `${dayText(q.later)} 就排得下`, run: () => setDue(q.later) }, q.reach >= 30 && { icon: 'minus', label: '少做一點', sub: `先做 ${fmtDuration(Math.floor(q.reach / 30) * 30)} 的份量`, run: () => setHours(Math.floor(q.reach / 30) / 2) }].filter(Boolean) : [];
  return html`<${Page} class="pl is-back" title="從截止日倒推" back=${pane.back} foot=${html`<${Btn} kind="primary" size="l" block busy=${busy} disabled=${!title.trim() || late || !q.days.some((d) => d.minutes)} onClick=${save}>${!title.trim() ? '先寫是什麼事' : q.short ? '先排進排得下的' : '排進日曆'}</${Btn}>`}>
    <div class="pl-two"><div class="pl-form"><${Field} label="什麼事"><${Input} value=${title} onInput=${setTitle} placeholder="例如：期末報告" aria-label="什麼事" disabled=${!!task} /></${Field}>
        <div class="pl-pair"><${Field} label="什麼時候要好" error=${late && '這天已經過了'}><${DateField} value=${due} clear=${false} min=${today()} label="截止日" onChange=${setDue} /></${Field}><${Field} label="一共要多久"><${Stepper} label="一共幾小時" value=${hours} min=${0.5} max=${400} step=${hours >= 20 ? 1 : 0.5} unit="小時" onChange=${setHours} /></${Field}></div>
        ${est?.from === 'history' && html`<button type="button" class="pl-hint" onClick=${() => setHours(Math.max(0.5, Math.round(est.minutes / 30) / 2))}><${Icon} n="history" />以前做類似的事大約 ${fmtDuration(est.minutes)}，用這個</button>`}
        <${Field} row label="一天最多"><${Select} label="一天最多" value=${cap} options=${CAPS.map(([v, label]) => ({ v, label }))} onChange=${setCap} /></${Field}><${Field} row label="提早一天做完"><${Toggle} on=${spare} label="提早一天做完" onChange=${setSpare} /></${Field}></div>
      <section class="pl-out"><p class=${cx('pl-big', q.short && 'is-short')}>${sayQuota(q, title.trim() || '這件事')}</p>
        ${roads.length > 0 && html`<div class="pl-choice">${roads.map((r) => html`<button type="button" key=${r.label} onClick=${r.run}><${Icon} n=${r.icon} /><b>${r.label}</b><small>${r.sub}</small></button>`)}</div>`}
        <div class="pl-quota">${q.days.map((d) => html`<div key=${d.date} class=${cx(d.kind === 'rest' && 'is-rest', d.date === today() && 'is-today')}><b class="num">${d.date === today() ? '今天' : `${+d.date.slice(5, 7)}/${+d.date.slice(8)}`}<small>${WEEK[weekday(d.date) % 7]}</small></b><span class="pl-bar"><i style=${{ width: (d.minutes / top) * 100 + '%' }} /></span><small>${d.minutes ? fmtDuration(d.minutes) : d.kind === 'rest' ? '休息' : d.room < 15 ? '沒有空檔' : '不用做'}</small></div>`)}${q.days.length > 0 && html`<div class="is-end"><b class="num">${+due.slice(5, 7)}/${+due.slice(8)}<small>${WEEK[weekday(due) % 7]}</small></b><span><${Icon} n="flag" />${title.trim() || '截止'}</span></div>`}</div></section></div></${Page}>`;
}

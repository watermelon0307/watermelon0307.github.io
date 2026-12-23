// 一個目標：做到哪裡、什麼時候會到、怎麼量、接下來要做的。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';

import { today, fmtDuration, fmtRelDay } from '../../core/time.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Page, Btn, IconBtn, Icon, Check, Input, EditText, DateField, Select, Stepper, Progress, Empty, Relations, Area, confirm, menu, toast, pickObject, cx } from '../../core/ui.mjs';
import { blockersOf, nextOrder } from '../tasks/logic.mjs';
import { goalOf, childGoals, tasksOf, tasksOfKR, krOf, projectsOf, parentsOf, progressOf, paceOf, choicesFor, setGoal, moveGoal, finishGoal, removeGoal, linkTasks, newKR, setKR, dropKR, krView, logNumber, BY } from './goals.mjs';
import { nameOf, GOAL_LEVELS, periodOf, dayText, toDay } from './periods.mjs';
import { measureFor, weeksUntil } from './smart.mjs';
import { Go, GoalLine, GoalRing, goalLink, finishTask } from './parts.mjs';
import { openSplit, openDrop } from './moves.mjs';

export default function GoalPage({ id, query }) {
  const g = goalOf(id), pane = usePane();
  usePlace(g ? { title: `目標「${titleOf(g)}」`, ids: [g.id], text: () => goalText(g) } : null);
  useEffect(() => { if (g && query?.split) { pane.go(goalLink(g), { replace: true }); openSplit(g); } }, [!!g, query?.split]);
  if (!g) return html`<${Page} title="目標" back=${pane.back}><${Empty} icon="target" title="找不到這個目標" text="它可能已經刪掉了，垃圾桶裡 30 天內還找得回來。" action=${html`<${Btn} onClick=${() => pane.go('#/planner')}>回計畫</${Btn}>`} /></${Page}>`;
  const up = parentsOf(g), done = g.status === 'done';
  return html`<${Page} class="pl is-goal" back=${pane.back} more=${() => moreOf(g, pane)} title=${html`<div class="pl-gh">${up.length > 0 && html`<p>${up.map((p) => html`<${Go} key=${p.id} to=${goalLink(p)}>${titleOf(p)}</${Go}>`)}</p>`}<h1 class=${g.title.length > 20 ? 'is-long' : ''}><${EditText} value=${g.title} placeholder="要做到什麼" onSave=${(title) => setGoal(id, { title }, '改目標名稱')} /></h1></div>`}
    actions=${done && html`<${Btn} size="s" icon="undo-2" onClick=${() => finishGoal(id, false)}>還沒完成</${Btn}>`}>
    <div class=${cx('pl-goal', !(g.keyResults || []).length && (g.measure?.by || 'tasks') === 'tasks' && 'is-steps')}><section class="pl-left"><${Where} g=${g} /><${Measure} g=${g} /><${Why} g=${g} /></section><section class="pl-right"><${Steps} g=${g} /><${Relations} id=${id} title="相關的東西" /></section></div></${Page}>`;
}
const goalText = (g) => `目標「${titleOf(g)}」，範圍 ${nameOf(g.level, g.period)}，${g.due ? dayText(g.due) + ' 前' : '沒有期限'}。${g.why || ''}\n進度：${progressOf(g).text}；${paceOf(g).text}\n${tasksOf(g.id).map((t) => `- [${t.status === 'done' ? 'x' : ' '}] ${titleOf(t)}`).join('\n')}`;
function moreOf(g, pane) {
  const drop = async () => { if (!(await confirm({ title: `刪除「${titleOf(g)}」？`, text: '底下的待辦都會留著。目標會移到垃圾桶，30 天內還能放回來。', ok: '刪除', danger: true }))) return; removeGoal(g.id); toast('目標移到垃圾桶了', { undo: true, icon: 'trash-2' }); pane.go(`#/planner/${g.level}/${g.period}`); };
  return [
    g.status !== 'done' && { label: '目標完成了', icon: 'check', run: () => { finishGoal(g.id); toast('完成一個目標', { undo: true, tone: 'ok' }); } }, { label: '拆成幾步', icon: 'list-tree', run: () => openSplit(g) },
    { label: '試算完成日', icon: 'chart-line', run: () => pane.go('#/planner/sim?goal=' + g.id) }, { label: '從截止日倒推', icon: 'flag', run: () => pane.go('#/planner/back?goal=' + g.id) }, '-',
    { label: '換到別的期間', icon: 'calendar-range', sub: GOAL_LEVELS.map((l) => ({ label: l.label, checked: l.v === g.level && g.period === periodOf(l.v, today()), run: () => { moveGoal(g.id, l.v, periodOf(l.v, today())); toast('換好了', { undo: true }); } })) },
    { label: '先放下這個目標', icon: 'archive', run: () => { setGoal(g.id, { status: 'dropped' }, '放下目標'); toast('放下了，想回來隨時可以復原', { undo: true }); pane.go(`#/planner/${g.level}/${g.period}`); } }, { label: '刪除', icon: 'trash-2', danger: true, run: drop }
  ].filter(Boolean);
}

// ---------- 做到哪裡 ----------
function Where({ g }) {
  const p = progressOf(g), pace = paceOf(g), picks = choicesFor(g, pace);
  const choose = (c) => { if (c.id === 'split') return openSplit(g); if (c.id === 'drop') return openDrop(g); setGoal(g.id, c.patch, c.label); toast(c.id === 'later' ? `期限改到${toDay(c.patch.due)}` : '目標改小一點了', { undo: true }); };
  return html`<div class="pl-where"><${GoalRing} g=${g} size=${96} /><div><b>${p.empty ? '還沒開始量' : p.text}</b><p class=${pace.state === 'late' ? 'is-late' : ''}>${pace.text}</p>${pace.speed && html`<small>${pace.speed}</small>`}
      <div class="pl-chips"><${Go} to=${`#/planner/${g.level}/${g.period}`} class="cz-chip"><span>${nameOf(g.level, g.period)}</span></${Go}><${DateField} size="s" value=${g.due} placeholder="什麼時候前" label="什麼時候前" onChange=${(due) => setGoal(g.id, { due }, '改期限')} /></div></div></div>
    ${picks.length > 0 && html`<div class="pl-choice" role="group" aria-label="可以怎麼調整">${picks.map((c) => html`<button type="button" key=${c.id} onClick=${() => choose(c)}><${Icon} n=${c.icon} /><b>${c.label}</b><small>${c.sub}</small></button>`)}</div>`}`;
}
/** 現在的數字：打一個新的進去就記一筆 */
function LogLine({ m, onSave }) {
  const [v, set] = useState(''), save = () => { const n = parseFloat(v.replace(/,/g, '')); if (Number.isNaN(n)) return; onSave(n); set(''); toast(`記下 ${n.toLocaleString('en-US')}${m.unit ? ' ' + m.unit : ''}`, { undo: true }); };
  return html`<div class="pl-log"><span>現在 <b class="num">${(m.current ?? m.start ?? 0).toLocaleString('en-US')}</b> / ${(m.target ?? 0).toLocaleString('en-US')} ${m.unit}</span><${Btn} size="s" icon="plus" onClick=${() => { onSave((m.current ?? m.start ?? 0) + 1); }}>加 1</${Btn}><${Input} value=${v} inputmode="decimal" placeholder="或直接寫現在的數字" aria-label="現在的數字" onInput=${set} onEnter=${save} end=${v && html`<${Btn} size="s" kind="plain" onClick=${save}>記下</${Btn}>`} /></div>`;
}
function Measure({ g }) {
  const krs = g.keyResults || [], m = g.measure, [open, setOpen] = useState(null);
  const addKR = () => { const k = newKR({ title: '' }); setGoal(g.id, { keyResults: [...krs, k], method: 'okr' }, '加一個關鍵結果'); setOpen(k.id); };
  const ways = (e) => menu(e.currentTarget, BY.map((b) => ({ label: b.label, icon: b.icon, checked: (m?.by || 'tasks') === b.v, run: () => changeWay(g, b.v) })), { title: '怎麼知道做到了' });
  return html`<div class="pl-meas"><header><h2>怎麼知道做到了</h2><span class="sp" />${!krs.length && html`<${Btn} size="s" kind="plain" iconEnd="chevron-down" onClick=${ways}>${BY.find((b) => b.v === (m?.by || 'tasks')).label}</${Btn}>`}</header>
    ${!krs.length && m?.by === 'number' && html`<${LogLine} m=${m} onSave=${(n) => logNumber(g, n)} /><${Target} m=${m} onChange=${(p) => setGoal(g.id, { measure: { ...m, ...p } }, '改目標數字', { merge: 'goal-target' })} />`}
    ${!krs.length && m?.by === 'habit' && html`<${HabitLine} g=${g} />`}
    ${!krs.length && m?.by === 'minutes' && html`<${Target} m=${{ ...m, unit: '小時' }} fixed onChange=${(p) => setGoal(g.id, { measure: { ...m, ...p } }, '改目標時數', { merge: 'goal-target' })} />`}
    ${!krs.length && (!m || m.by === 'tasks') && html`<p class="pl-quiet">做完一件要做的事，進度就往前一點。</p>`}
    ${krs.map((k) => html`<${KRLine} key=${k.id} g=${g} k=${k} open=${open === k.id} setOpen=${(v) => setOpen(v ? k.id : null)} />`)}
    <button type="button" class="pl-add" onClick=${addKR}><${Icon} n="plus" />${krs.length ? '再加一個結果' : '改用好幾個結果一起看'}</button></div>`;
}
const Target = ({ m, onChange, fixed }) => html`<div class="pl-target"><span>目標</span><${Input} type="number" inputmode="decimal" value=${String(m.target ?? '')} aria-label="要做到多少" onInput=${(v) => { const n = parseFloat(v); if (n > 0) onChange({ target: n }); }} />${fixed ? html`<span>${m.unit}</span>` : html`<${Input} value=${m.unit || ''} placeholder="單位" maxlength=${6} aria-label="單位" onInput=${(unit) => onChange({ unit })} />`}</div>`;
function changeWay(g, by) {
  const due = g.due || today(), old = g.measure || {}; if (by === 'tasks') return setGoal(g.id, { measure: { by } }, '換衡量方式');
  if (by === 'habit') return setGoal(g.id, { measure: { ...measureFor({ measure: { by: 'habit', perWeek: 3 } }, due), habitId: null } }, '換衡量方式');
  return setGoal(g.id, { measure: { by, start: 0, current: old.current || 0, target: old.target || (by === 'minutes' ? 20 : 10), unit: by === 'minutes' ? '小時' : old.unit || '', log: old.log || [] } }, '換衡量方式');
}
/** 連著哪個習慣；還沒連就挑一個或直接建立 */
function HabitLine({ g }) {
  const m = g.measure, h = store.get(m.habitId), pane = usePane(), times = m.perWeek || 3;
  const make = () => store.tx('建立習慣', () => { const x = store.create('habit', { title: titleOf(g), schedule: times >= 7 ? { type: 'daily' } : { type: 'weekly', times }, target: 1, unit: '次' }); setGoal(g.id, { measure: { ...m, habitId: x.id } }); });
  const pick = async (e) => { const o = await pickObject(e.currentTarget, { kinds: ['habit'], title: '連到哪個習慣' }); if (o) setGoal(g.id, { measure: { ...m, habitId: o.id } }, '連到習慣'); };
  const tick = () => store.update(h.id, { logs: { ...h.logs, [today()]: (h.logs?.[today()] || 0) + 1 } }, { label: `記一次「${titleOf(h)}」` });
  return html`<div class="pl-habit">${h && !h.deletedAt ? html`<button type="button" onClick=${() => pane.go('#/habits/' + h.id)}><${Icon} n="sprout" /><span>${titleOf(h)}</span></button><${Btn} size="s" icon="plus" onClick=${tick}>今天記一次</${Btn}>` : html`<${Btn} size="s" icon="plus" onClick=${make}>建立這個習慣</${Btn}><${Btn} size="s" kind="plain" onClick=${pick}>用已經有的</${Btn}>`}</div>
    <div class="pl-target"><span>一週</span><${Stepper} label="一週幾次" value=${times} min=${1} max=${7} unit="次" onChange=${(n) => setGoal(g.id, { measure: { ...m, ...measureFor({ measure: { by: 'habit', perWeek: n } }, g.due || today()), habitId: m.habitId } }, '改次數', { merge: 'goal-times' })} /><small>到期限前還有 ${weeksUntil(g.due || today())} 週</small></div>`;
}
function KRLine({ g, k, open, setOpen }) {
  const r = krView(g, k), set = (p) => setKR(g, k.id, p), drop = () => { dropKR(g, k.id); toast('拿掉了', { undo: true }); };
  return html`<div class=${cx('pl-kr', open && 'is-open')}><button type="button" aria-expanded=${open} onClick=${() => setOpen(!open)}><span><b>${k.title || '還沒寫是什麼結果'}</b><small class="num">${r.text}</small></span><${Progress} value=${r.ratio} label=${k.title} /></button>
    ${open && html`<div class="pl-kr-e"><${Input} value=${k.title} placeholder="例如：模擬考 80 分以上" aria-label="結果" auto=${!k.title} onInput=${(title) => set({ title })} />
      <${Select} label="怎麼算" value=${k.by || 'number'} options=${BY.filter((b) => b.v !== 'habit' || store.count('habit')).map((b) => ({ v: b.v, label: b.label, icon: b.icon }))} onChange=${async (by) => { if (by !== 'habit') return set({ by }); const o = await pickObject(null, { kinds: ['habit'], title: '連到哪個習慣' }); if (o) set({ by, habitId: o.id, unit: '次' }); }} />
      ${(k.by || 'number') === 'number' && html`<${LogLine} m=${k} onSave=${(n) => logNumber(g, n, { krId: k.id })} />`}${k.by === 'tasks' ? html`<${KRSteps} g=${g} k=${k} />` : html`<${Target} m=${k.by === 'minutes' ? { ...k, unit: '小時' } : k} fixed=${k.by === 'minutes'} onChange=${set} />`}
      <${Btn} size="s" kind="plain" icon="x" onClick=${drop}>拿掉這個結果</${Btn}></div>`}</div>`;
}
/** 看「做完的事」的結果：要做的列在這裡，也可以把目標裡已經有的放進來 */
function KRSteps({ g, k }) {
  const mine = tasksOfKR(g, k.id), list = mine.filter((t) => t.status !== 'done'), rest = tasksOf(g.id).filter((t) => t.status !== 'done' && !mine.includes(t));
  if (g.keyResults.filter((x) => x.by === 'tasks').length < 2) return html`<p class="pl-tip">「要做的」裡每做完一件，這裡就往前一點。</p>`;
  const take = (e) => menu(e.currentTarget, rest.slice(0, 30).map((t) => ({ label: titleOf(t), run: () => { store.update(t.id, { krId: k.id }, { label: `放進「${k.title}」` }); toast('放進來了', { undo: true }); } })), { title: '放哪一件進來' });
  return html`<div class="pl-krs">${list.map((t) => html`<${StepLine} key=${t.id} t=${t} />`)}<${AddStep} g=${g} krId=${k.id} />${rest.length > 0 && html`<${Btn} size="s" kind="plain" icon="corner-down-right" onClick=${take}>放現有的進來</${Btn}>`}</div>`;
}
const Why = ({ g }) => { const [v, set] = useState(null); return html`<div class="pl-why"><h2>做到的樣子</h2><${Area} rows=${1} value=${v ?? g.why} placeholder="做到的那天會是什麼樣子？" aria-label="做到的樣子" onInput=${set} onBlur=${() => { if (v !== null && v !== g.why) setGoal(g.id, { why: v.trim() }, '改做到的樣子'); set(null); }} /></div>`; };

// ---------- 要做的 ----------
function Steps({ g }) {
  const kids = childGoals(g.id), tasks = tasksOf(g.id), open = tasks.filter((t) => t.status !== 'done'), done = tasks.filter((t) => t.status === 'done'), projects = projectsOf(g.id), [all, setAll] = useState(false), empty = !kids.length && !tasks.length, many = (g.keyResults || []).filter((k) => k.by === 'tasks').length > 1, result = (t) => many && (g.keyResults.find((k) => k.id === krOf(g, t))?.title || '還沒放進哪個結果');
  const link = async (e) => { const o = await pickObject(e.currentTarget, { kinds: ['task', 'project'], not: tasks.map((t) => t.id), title: '連進來' }); if (o) { linkTasks(o.id, g.id); toast(`連進「${titleOf(o)}」`, { undo: true }); } };
  return html`<div class="pl-steps"><header><h2>要做的</h2>${tasks.length > 0 && html`<span class="cz-side num">${done.length} / ${tasks.length}</span>`}<span class="sp" />${!empty && html`<${Btn} size="s" icon="list-tree" onClick=${() => openSplit(g)}>往下拆</${Btn}>`}</header>
    ${kids.map((k) => html`<${GoalLine} key=${k.id} g=${k} sub=${nameOf(k.level, k.period)} />`)}
    ${projects.map((p) => html`<${Go} key=${p.id} to=${'#/projects/' + p.id} class="pl-proj"><${Icon} n="square-kanban" /><span>${titleOf(p)}</span><${Icon} n="chevron-right" /></${Go}>`)}
    ${open.map((t) => html`<${StepLine} key=${t.id} t=${t} sub=${result(t)} />`)}
    ${empty && html`<${Empty} small icon="list-tree" title="還沒有要做的事" text="拆成幾步，每天就知道從哪裡開始。" action=${html`<${Btn} kind="primary" icon="list-tree" onClick=${() => openSplit(g)}>拆成幾步</${Btn}>`} />`}
    <${AddStep} g=${g} end=${html`<${IconBtn} n="link" size="s" label="把已經有的待辦或專案連進來" onClick=${link} />`} />
    ${done.length > 0 && html`<button type="button" class="pl-fold" aria-expanded=${all} onClick=${() => setAll(!all)}>${all ? '收起做完的' : `做完的 ${done.length} 件`}</button>${all && done.map((t) => html`<${StepLine} key=${t.id} t=${t} />`)}`}</div>`;
}
function AddStep({ g, krId = null, end }) {
  const [v, set] = useState(''), add = () => { const title = v.trim(); if (!title) return; store.create('task', { title, goalId: g.id, order: nextOrder(), ...(krId && { krId }) }, { label: '加一件要做的' }); set(''); };
  return html`<div class="pl-new"><${Icon} n="plus" /><input value=${v} placeholder="加一件要做的" aria-label="加一件要做的" enterkeyhint="done" onInput=${(e) => set(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter' && !e.isComposing) add(); }} />${v.trim() ? html`<${Btn} size="s" kind="plain" onClick=${add}>加進去</${Btn}>` : end}</div>`;
}
function StepLine({ t, sub }) {
  const done = t.status === 'done', wait = !done && blockersOf(t)[0], meta = [t.due && !done ? fmtRelDay(t.due) : '', t.estimate ? fmtDuration(t.estimate) : ''].filter(Boolean).join('・');
  return html`<div class=${cx('pl-t', done && 'is-done', wait && 'is-wait')}><${Check} on=${done} label=${`完成「${titleOf(t)}」`} onChange=${(v) => finishTask(t, v)} /><${Go} to=${'#/tasks/' + t.id}><b>${titleOf(t)}</b>${(wait || sub) && html`<small>${wait ? `等「${titleOf(wait)}」做完` : sub}</small>`}</${Go}>${meta && html`<small class="num">${meta}</small>`}</div>`;
}


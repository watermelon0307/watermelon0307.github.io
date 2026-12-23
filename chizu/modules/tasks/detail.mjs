// 一件待辦的細節。填了的才列出來，沒填的收成一排「加上…」，不會一打開就是一張很長的表。
import { html, useState, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf, runTool } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { today, addMinutes, dateOf, timeOf, fmtRelDay, fmtRange, fmtDuration, fmtDate, hasTime } from '../../core/time.mjs';
import { isTaskOpen, isLate } from '../../core/agenda.mjs';
import { PRIORITIES, TASK_STATUS, CATEGORIES } from '../../core/kinds.mjs';
import { Page, Icon, IconBtn, Btn, Check, Select, DateField, TimeField, DurationField, RepeatField, ReminderField, TagField, Relations, Area, Md, Dot, Empty, Spinner, cx, menu, popover, pickDate, pickObject, toast, useAsync } from '../../core/ui.mjs';
import { finish, taskMenu, PRI, kidsOf, TaskRow, Steps, Grow } from './parts.mjs';
import { stepsFor } from './tools.mjs';

const CAT = { study: 'taro', work: 'sea', life: 'matcha', create: 'caramel', fun: 'strawberry', other: 'cocoa' };
const ENERGY = [['low', '不多，累的時候也能做'], ['mid', '普通'], ['high', '很多，要在有精神的時候做']];
export function TaskPane({ id, close, back, open }) {
  const t = store.get(id), pane = usePane(), [more, setMore] = useState(() => new Set());
  if (!t || t.deletedAt) return html`<${Page} class="ts-one" title="" back=${back}><${Empty} icon="check-circle" title="這件待辦已經不在了" text="可能刪掉了，到垃圾桶找得回來。" action=${html`<${Btn} onClick=${close || back}>回清單</${Btn}>`} /></${Page}>`;
  const up = (patch, label = '修改待辦', merge) => store.update(id, patch, { label, merge: merge && merge + id }), live = isTaskOpen(t), kids = kidsOf.value.get(id) || [], parent = t.parentId && store.get(t.parentId), project = t.projectId && store.get(t.projectId), show = (k) => setMore((s) => new Set(s).add(k));
  const who = t.assignee && (store.peek(t.assignee) ? titleOf(store.peek(t.assignee)) : t.assignee), wait = (t.blockedBy || []).map((i) => store.get(i)).filter((x) => x && !x.deletedAt);
  // 每一項：有值就列出來；沒值時是下面的小按鈕，按了直接開選單
  const P = [
    { k: 'due', n: 'calendar-blank', name: '期限', on: t.due, tone: isLate(t) && 'late', node: html`<${DateField} value=${t.due} onChange=${(due) => up({ due, ...(!due && { dueTime: null }) }, '改期限')} placeholder="沒有期限" label="期限" />${t.due && html`<${TimeField} value=${t.dueTime} onChange=${(dueTime) => up({ dueTime }, '改期限')} placeholder="幾點" label="期限的時刻" />`}`, add: async (a) => { const d = await pickDate(a, null); if (d) up({ due: d }, '改期限'); }, keep: true },
    { k: 'project', n: 'kanban', name: '專案', on: project, node: project && html`<button type="button" class="cz-sel" onClick=${(e) => menu(e.currentTarget, [{ label: '打開專案', icon: 'arrow-square-out', run: () => pane.go('#/projects/' + project.id) }, { label: '換一個', icon: 'kanban', run: () => putProject(null) }, { label: '拿出來', icon: 'x', run: () => up({ projectId: null, columnId: null }, '拿出專案') }])}><${Dot} tone=${project.color ? undefined : 'caramel'} color=${project.color} /><span>${titleOf(project)}</span></button>${project.columns?.length > 1 && live && html`<${Select} value=${t.columnId || project.columns[0].id} label="看板欄位" options=${project.columns.map((c) => ({ v: c.id, label: c.name }))} onChange=${(columnId) => { const c = project.columns.find((x) => x.id === columnId); if (c.done) finish(t, true); up({ columnId }, '改看板欄位'); }} />`}`, add: (a) => putProject(a) },
    { k: 'priority', n: 'flag', name: '重要度', on: t.priority !== 'normal', node: html`<${Select} value=${t.priority} label="重要度" options=${PRIORITIES.map((p) => ({ v: p.id, label: p.name, color: `var(--${PRI[p.id].tone})` }))} onChange=${(priority) => up({ priority }, '改重要度')} />`, add: (a) => menu(a, PRIORITIES.map((p) => ({ label: p.name, color: `var(--${PRI[p.id].tone})`, checked: p.id === t.priority, run: () => up({ priority: p.id }, '改重要度') }))) },
    { k: 'estimate', n: 'hourglass', name: '大約多久', on: t.estimate, node: html`<${DurationField} value=${t.estimate} label="大約多久" onChange=${(estimate) => up({ estimate }, '改預估時間')} />${t.spentMinutes > 0 && html`<span class="ts-spent">已經花了 ${fmtDuration(t.spentMinutes)}</span>`}`, add: (a) => menu(a, [10, 15, 30, 45, 60, 90, 120, 180, 240].map((m) => ({ label: fmtDuration(m), run: () => up({ estimate: m }, '改預估時間') }))) },
    { k: 'start', n: 'calendar-check', name: '打算哪天做', on: t.start, node: html`<${DateField} value=${t.start} onChange=${(start) => up({ start }, '改打算哪天做')} label="打算哪天做" />`, add: async (a) => { const d = await pickDate(a, null); if (d) up({ start: d }, '改打算哪天做'); } },
    { k: 'plan', n: 'calendar-plus', name: '排進日曆', on: t.plannedAt, node: t.plannedAt && html`<button type="button" class="cz-sel" onClick=${(e) => menu(e.currentTarget, [{ label: '在日曆上看', icon: 'calendar-dots', run: () => pane.go('#/calendar/' + dateOf(t.plannedAt)) }, { label: '換個時間', icon: 'clock', run: () => slots(e.currentTarget, t) }, { label: '從日曆拿掉', icon: 'calendar-x', run: () => up({ plannedAt: null }, '從日曆拿掉') }])}><span>${fmtRelDay(dateOf(t.plannedAt))} ${fmtRange(t.plannedAt, addMinutes(t.plannedAt, t.estimate || 30))}</span></button>`, add: (a) => slots(a, t) },
    { k: 'repeat', n: 'repeat', name: '重複', on: t.repeat, node: html`<${RepeatField} value=${t.repeat} date=${t.due || today()} onChange=${(repeat) => up({ repeat, ...(repeat && !t.due && { due: today() }) }, '改重複')} />` },
    { k: 'remind', n: 'bell', name: '提醒', on: t.reminders?.length, node: html`<${ReminderField} value=${t.reminders || []} onChange=${(reminders) => up({ reminders, ...(reminders.length && !t.due && { due: today() }) }, '改提醒')} />` },
    { k: 'category', n: 'shapes', name: '分類', on: t.category, node: html`<${Select} value=${t.category} label="分類" options=${CATEGORIES.map((c) => ({ v: c.id, label: c.name, color: `var(--${CAT[c.id]})` }))} onChange=${(category) => up({ category }, '改分類')} />`, add: (a) => menu(a, CATEGORIES.map((c) => ({ label: c.name, color: `var(--${CAT[c.id]})`, run: () => up({ category: c.id }, '改分類') }))) },
    { k: 'tags', n: 'tag', name: '標籤', on: t.tags?.length, node: html`<${TagField} value=${t.tags || []} more="再加" onChange=${(tags) => up({ tags }, '改標籤')} />` },
    { k: 'who', n: 'user', name: '負責人', on: who, node: html`<button type="button" class="cz-sel" onClick=${(e) => putPerson(e.currentTarget)}><span>${who}</span></button>`, add: (a) => putPerson(a) },
    { k: 'energy', n: 'battery', name: '需要的精神', on: t.energy, node: html`<${Select} value=${t.energy} label="需要的精神" options=${ENERGY.map(([v, label]) => ({ v, label }))} onChange=${(energy) => up({ energy }, '改精神')} />`, add: (a) => menu(a, ENERGY.map(([v, label]) => ({ label, run: () => up({ energy: v }, '改精神') }))) },
    { k: 'wait', n: 'hourglass-medium', name: '要先等', on: wait.length, node: html`<div class="ts-waits">${wait.map((x) => html`<span key=${x.id} class=${cx(!isTaskOpen(x) && 'is-done')}><button type="button" onClick=${() => open?.(x)}>${titleOf(x)}</button><${IconBtn} n="x" size="s" label="不用等了" onClick=${() => up({ blockedBy: t.blockedBy.filter((i) => i !== x.id) }, '改先後')} /></span>`)}</div>`, add: async (a) => { const x = await pickObject(a, { kinds: ['task'], not: [id], title: '哪一件要先做完' }); if (x) up({ blockedBy: [...(t.blockedBy || []), x.id] }, '改先後'); } }
  ];
  const putProject = async (a) => { const p = await pickObject(a, { kinds: ['project'], title: '放進哪個專案', create: (title) => store.create('project', { title }) }); if (p) up({ projectId: p.id, columnId: p.columns?.[0]?.id || null }, `放進「${titleOf(p)}」`); };
  const putPerson = async (a) => { const p = await pickObject(a, { kinds: ['person'], title: '找人，或打新的名字', create: (title) => store.create('person', { title }) }); if (p) up({ assignee: p.id }, '改負責人'); };
  const rows = P.filter((p) => p.on || p.keep || more.has(p.k)), rest = P.filter((p) => !rows.includes(p));
  const again = t.doneLog?.length || 0;
  return html`<${Page} class="ts-one" back=${back} title=${html`<button type="button" class="ts-state" onClick=${(e) => menu(e.currentTarget, TASK_STATUS.map((s) => ({ label: s.name, color: `var(--${s.color})`, checked: s.id === t.status, run: () => (s.id === 'done' ? finish(t, true) : up({ status: s.id, doneAt: null }, '改狀態')) })))}><i class=${'cz-dot t-' + (TASK_STATUS.find((s) => s.id === t.status)?.color || 'cocoa')} />${TASK_STATUS.find((s) => s.id === t.status)?.name}<${Icon} n="caret-down" /></button>`}
    actions=${html`${live && html`<${Btn} size="s" icon="timer" onClick=${() => pane.go('#/focus?task=' + id)}>專注</${Btn}>`}<${IconBtn} n="dots-three" label="更多" onClick=${(e) => menu(e.currentTarget, taskMenu(t), { title: titleOf(t) })} />${close && html`<${IconBtn} n="x" label="關掉細節" onClick=${close} />`}`}>
    ${parent && html`<button type="button" class="ts-up" onClick=${() => open?.(parent)}><${Icon} n="corner-down-right" />屬於「${titleOf(parent)}」</button>`}
    <div class=${cx('ts-title', !live && 'is-done')}><${Check} size="l" on=${!live} label=${live ? '完成' : '改回還沒做'} tone=${live && t.priority !== 'normal' && t.priority !== 'low' ? PRI[t.priority].tone : undefined} onChange=${(v) => finish(t, v)} /><${Grow} value=${t.title} label="標題" placeholder="要做什麼" onInput=${(title) => up({ title }, '改標題', 'title')} /></div>
    ${live && html`<label class=${cx('ts-first', t.firstStep && 'is-set')}><${Icon} n="footprints" /><span>先做</span><input value=${t.firstStep || ''} placeholder="五分鐘內做得到的第一步" aria-label="第一步" onInput=${(e) => up({ firstStep: e.target.value }, '改第一步', 'first')} /></label>`}
    <div class="ts-props">${rows.map((p) => html`<div key=${p.k} class=${cx('ts-prop', p.tone && 'is-' + p.tone)}><${Icon} n=${p.n} /><span>${p.name}</span><div>${p.node}</div></div>`)}</div>
    ${rest.length > 0 && html`<div class="ts-more">${rest.map((p) => html`<button type="button" key=${p.k} onClick=${(e) => (p.add ? p.add(e.currentTarget) : show(p.k))}><${Icon} n=${p.n} />${p.name}</button>`)}</div>`}
    <${StepsBlock} t=${t} up=${up} />
    ${(kids.length > 0 || live) && html`<section class="ts-sec"><header><h3>子待辦</h3>${kids.length > 0 && html`<small>${kids.filter((k) => !isTaskOpen(k)).length}/${kids.length}</small>`}<span class="sp" /><${IconBtn} n="plus" size="s" label="加一件子待辦" onClick=${async () => { const r = await runTool('create_task', { title: '新的子待辦', parentId: id, ...(t.projectId && { project: t.projectId }) }, { source: 'user' }); open?.(store.peek(r.ids[0])); }} /></header>${kids.length > 0 && html`<div class="ts-l" role="list">${kids.map((k) => html`<div key=${k.id} class="ts-i"><${TaskRow} t=${k} hide=${['project']} onOpen=${open} /></div>`)}</div>`}</section>`}
    <${NoteBlock} t=${t} up=${up} />
    <${Relations} id=${id} title="相關的內容" />
    <p class="ts-foot">${fmtDate(t.createdAt)}加的${again ? `・做過 ${again} 次，最近一次是${fmtRelDay(dateOf(t.doneLog.at(-1).at))}` : ''}${t.status === 'done' && t.doneAt ? `・${fmtRelDay(dateOf(t.doneAt))}${hasTime(t.doneAt) ? ' ' + timeOf(t.doneAt) : ''}做完` : ''}</p>
  </${Page}>`;
}
// 幫忙拆：建議先放在下面給人看，按了才加進去
function StepsBlock({ t, up }) {
  const [tip, setTip] = useState(null), [busy, setBusy] = useState(false), list = t.checklist || [], done = list.filter((c) => c.completed).length;
  const ask = async () => { setBusy(true); try { const r = await stepsFor(t), have = new Set(list.map((c) => c.title)); setTip({ ...r, list: r.list.filter((x) => !have.has(x)) }); } catch (e) { toast(e.message, { tone: 'bad' }); } finally { setBusy(false); } }, add = (l) => { up({ checklist: [...list, ...l.map((title) => ({ title, completed: false }))] }, '加上小步驟'); setTip((x) => { const rest = x.list.filter((y) => !l.includes(y)); return rest.length ? { ...x, list: rest } : null; }); };
  return html`<section class="ts-sec"><header><h3>小步驟</h3>${list.length > 0 && html`<small>${done}/${list.length}</small>`}<span class="sp" />${!tip && isTaskOpen(t) && html`<button type="button" class="ts-help" disabled=${busy} onClick=${ask}>${busy ? html`<${Spinner} size=${14} />` : html`<${Icon} n="magic-wand" />`}幫我拆</button>`}</header>
    <${Steps} value=${list} onChange=${(checklist, merge) => up({ checklist }, '改小步驟', merge)} />
    ${tip && html`<div class=${cx('ts-tip', tip.by === 'ai' && 't-ai')}><header><${Icon} n="magic-wand" /><b>可以這樣拆</b><span class="sp" />${tip.list.length > 1 && html`<${Btn} size="s" onClick=${() => add(tip.list)}>全部加進來</${Btn}>`}<${IconBtn} n="x" size="s" label="不用了" onClick=${() => setTip(null)} /></header>${tip.list.length ? tip.list.map((s) => html`<button type="button" key=${s} onClick=${() => add([s])}><${Icon} n="plus" />${s}</button>`) : html`<p>想得到的都已經在上面了。</p>`}</div>`}
  </section>`;
}
function NoteBlock({ t, up }) {
  const [ed, set] = useState(false), r = useRef();
  return html`<section class="ts-sec"><header><h3>備註</h3></header>${ed || !t.note ? html`<${Area} class="ts-note" areaRef=${r} auto=${ed} rows=${2} max=${600} value=${t.note || ''} placeholder="補充、連結、想到的事" onInput=${(note) => up({ note }, '改備註', 'note')} onBlur=${() => set(false)} onFocus=${() => set(true)} />` : html`<div class="ts-note is-md" tabindex="0" role="button" aria-label="修改備註" onClick=${(e) => { if (!e.target.closest('a')) set(true); }} onKeyDown=${(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) set(true); }}><${Md} text=${t.note} /></div>`}</section>`;
}
// 找空檔：列出接下來夠長的時段，選一個就排進日曆
function slots(anchor, t) { return popover(anchor, ({ close }) => html`<${Slots} t=${t} close=${close} />`, { width: 300 }); }
export function Slots({ t, close }) {
  const [min, setMin] = useState(t.estimate || 30), [list, err] = useAsync(() => import('../calendar/tools.mjs').then((m) => m.openings(min, { limit: 6, ...(t.due && t.due > today() && { to: t.due }) })), [min]);
  const pick = (s) => { store.update(t.id, { plannedAt: s.startAt, estimate: min }, { label: '排進日曆' }); toast(`排在${fmtRelDay(dateOf(s.startAt))} ${timeOf(s.startAt)}`, { undo: true, icon: 'calendar-plus' }); close(); };
  return html`<div class="cz-pick ts-slots"><header><b>什麼時候有空</b><span class="sp" /><${DurationField} value=${min} onChange=${setMin} label="要多久" /></header>${err ? html`<p class="cz-dim">${err.message}</p>` : !list ? html`<${Spinner} />` : list.length ? list.map((s) => html`<button type="button" key=${s.startAt} onClick=${() => pick(s)}><b>${fmtRelDay(dateOf(s.startAt))}</b><span>${fmtRange(s.startAt, s.endAt)}</span></button>`) : html`<p class="cz-dim">${t.due && t.due > today() ? '期限之前' : '這一週'}沒有連續 ${fmtDuration(min)} 的空檔，試試短一點。</p>`}</div>`;
}

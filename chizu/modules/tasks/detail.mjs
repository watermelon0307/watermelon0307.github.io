// 一件待辦的詳細。寬螢幕放在右邊那一欄；別的頁面用 openTask(id)：手機從底部升起，平板和電腦從旁邊滑出。
//   <TaskDetail id onClose onOpen={(id) => …} focus="title|date" />　　openTask(id, { focus }) → { close, done }
// 只列出有填的欄位和最常用的四個，其他收在「加上」；加了就會出現。
import { html, useState, useRef, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { settings } from '../../core/settings.mjs';
import { occurrences, taskBlocks, scheduleOpts } from '../../core/agenda.mjs';
import { today, addDays, fmtRelDay, fmtDate, fmtDuration, fmtAgo, timeOf, dateOf, atISO, nowISO } from '../../core/time.mjs';
import { blobs } from '../../core/blobs.mjs';
import { go } from '../../core/router.mjs';
import { Icon, IconBtn, Btn, Area, Input, Check, Empty, Img, Stepper, menu, popover, sheet, prompt, toast, pickDate, pickTime, pickObject, RepeatField, ReminderField, TagField, allTags, Relations, pickFiles, download, lightbox, useSort, moveIn, loadCSS, cx, isPhone } from '../../core/ui.mjs';
import * as L from './logic.mjs';
import { Tick, check, statusItems, priItems, projectItems, removeTasks, copyTask, short, Meta } from './list.mjs';
import { stepOf } from './steps.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);

export function openTask(id, { focus } = {}) {
  const s = sheet(({ close }) => html`<${Stack} id=${id} focus=${focus} onClose=${() => close()} />`, { bare: true, side: true, size: 'l', cls: 'is-task', title: titleOf(store.peek(id)) || '待辦' }); return s;
}
// 在面板裡點子任務就往下一層，返回回到母項
function Stack({ id, focus, onClose }) { const [path, set] = useState([id]), cur = path.at(-1); return html`<${TaskDetail} key=${cur} id=${cur} focus=${path.length === 1 ? focus : undefined} onClose=${onClose} onBack=${path.length > 1 ? () => set(path.slice(0, -1)) : null} onOpen=${(x) => set([...path, x])} />`; }

const EXTRA = [['plan', '排進日曆', 'calendar-plus'], ['repeat', '重複', 'repeat'], ['remind', '提醒', 'bell-simple'], ['est', '預估時間', 'hourglass'], ['who', '負責人', 'user'], ['tags', '標籤', 'tag'], ['check', '檢查清單', 'check-square'], ['kids', '子任務', 'tree-structure'], ['block', '先做完別的', 'lock-simple'], ['file', '附件', 'paperclip'], ['link', '關聯', 'link']];
export function TaskDetail({ id, onClose, onBack, onOpen = (x) => go('#/tasks/' + x), focus, page }) {
  const t = store.get(id), [show, setShow] = useState([]), root = useRef(); useEffect(() => setShow([]), [id]);
  if (!t || t.deletedAt) return html`<div class="tk-dt"><header class="tk-dt-h">${(onBack || onClose) && html`<${IconBtn} n=${onBack ? 'caret-left' : 'x'} label="關閉" onClick=${onBack || onClose} />`}</header><${Empty} icon="trash" title="這件待辦不在了" text=${t ? '它在垃圾桶裡。' : '可能已經刪掉，或還沒同步過來。'} action=${t && html`<${Btn} onClick=${() => store.restore([t.id])}>放回來</${Btn}>`} /></div>`;
  const up = (patch, label = '修改待辦', opts) => store.update(id, patch, { label, ...opts }), done = t.status === 'done', open = L.isOpen(t), links = store.linksOf(id);
  const kids = store.all('task').filter((k) => k.parentId === id && !k.deletedAt).sort((a, b) => (a.order || 0) - (b.order || 0));
  const has = { plan: t.plannedAt, repeat: t.repeat, remind: t.reminders?.length, est: t.estimate || L.spentOf(id), who: t.assignee || L.isWaiting(t), tags: t.tags?.length, check: t.checklist?.length, kids: kids.length, block: t.blockedBy?.length, file: t.attachments?.length, link: links.length }, on = (k) => !!has[k] || show.includes(k), add = (k) => setShow((s) => [...s, k]);
  const pick = async (k, e) => { const a = e.currentTarget; if (k === 'plan') { planMenu(a, t); return; } if (k === 'who') { whoMenu(a, t); return; } if (k === 'block') { const o = await pickBlocker(a, t); if (!o) return; } if (k === 'file') { await addFiles(t); return; } if (k === 'link') { const o = await pickObject(a, { not: [id], title: '連到哪裡' }); if (o) store.link(id, o.id, '相關'); return; } add(k);
    // 加上這一欄就直接開來選，不用再點一次
    if (['repeat', 'remind', 'tags'].includes(k)) setTimeout(() => { const el = root.current?.querySelector(`[data-p="${k}"] .tk-pr-v`)?.querySelector(k === 'tags' ? 'input' : 'button'); if (k === 'tags') el?.focus(); else el?.click(); }, 60); };
  const more = (e) => menu(e.currentTarget, [open && { label: '狀態', icon: 'circle-dashed', sub: statusItems([id]) }, { label: t.someday ? '不是將來也許了' : '放到將來也許', icon: 'cloud', run: () => { up({ someday: !t.someday, ...(!t.someday && { due: null, dueTime: null, start: null, plannedAt: null }) }, '將來也許'); toast(t.someday ? '放回清單了' : '放到將來也許了', { undo: true }); } }, '-', { label: '再製一份', icon: 'copy-simple', run: () => { const c = copyTask(t); toast('再製了一份', { undo: true }); onOpen(c.id); } }, { label: '變成筆記', icon: 'note', run: () => toNote(t) }, { label: '改動紀錄', icon: 'clock-counter-clockwise', run: () => root.current?.querySelector('.tk-log summary')?.click() }, '-', { label: '刪除', icon: 'trash', danger: true, run: () => { removeTasks([id]); (onBack || onClose)?.(); } }].filter(Boolean));
  return html`<div class=${cx('tk-dt', page && 'is-page', done && 'is-done')} ref=${root}>
    <header class="tk-dt-h">${onBack ? html`<${IconBtn} n="caret-left" label="回上一層" onClick=${onBack} />` : null}${t.parentId && store.get(t.parentId) && html`<button type="button" class="tk-dt-up" onClick=${() => onOpen(t.parentId)}>${short(titleOf(store.get(t.parentId)), 14)}</button>`}<span class="sp" />
      ${open && html`<${Btn} size="s" icon="footprints" onClick=${() => { onClose?.(); go('#/tasks/go/' + id); }}>${stepOf(t) ? '接著做' : '開始做'}</${Btn}>`}<${IconBtn} n="dots-three" label="更多" onClick=${more} />${onClose && !onBack && html`<${IconBtn} n="x" label="關閉" onClick=${onClose} />`}</header>
    <div class="tk-dt-b">
      <div class="tk-dt-t"><${Tick} t=${t} on=${done} size="l" onChange=${(v) => check(id, v)} /><${TitleBox} t=${t} auto=${focus === 'title'} save=${(title) => up({ title }, '改標題', { merge: 'tt' + id })} /></div>
      <${NoteBox} t=${t} save=${(note) => up({ note }, '改備註', { merge: 'tn' + id })} />
      <div class="tk-ps">
        <${Prop} icon="calendar-blank" label="期限" value=${t.due && `${fmtRelDay(t.due)}${/^\d/.test(fmtRelDay(t.due)) ? '' : ' ' + fmtDate(t.due, { week: false })}${t.dueTime ? ' ' + t.dueTime : ''}`} tone=${L.dueText(t)?.tone === 'late' ? 'late' : ''} auto=${focus === 'date'} onClick=${(e) => dueMenu(e.currentTarget, t)} onClear=${t.due && (() => up({ due: null, dueTime: null }, '拿掉期限'))} />
        <${Prop} icon="sun" label="打算哪天做" value=${t.start && fmtRelDay(t.start)} onClick=${async (e) => { const v = await pickDate(e.currentTarget, t.start); if (v !== undefined) up({ start: v, someday: false, ...(t.plannedAt && v && { plannedAt: atISO(v, timeOf(t.plannedAt)) }) }, '改打算哪天做'); }} onClear=${t.start && (() => up({ start: null }, '拿掉打算的日子'))} />
        ${on('plan') && html`<${Prop} icon="clock" label="排在" value=${L.planText(t)} onClick=${(e) => planMenu(e.currentTarget, t)} onClear=${t.plannedAt && (() => up({ plannedAt: null }, '拿出日曆'))} />`}
        ${on('repeat') && html`<${Row} k="repeat" icon="repeat" label="重複"><${RepeatField} value=${t.repeat} date=${t.due || t.start || today()} onChange=${(repeat) => up({ repeat, ...(repeat && !t.due && { due: t.start || today() }) }, '改重複')} /></${Row}>`}
        ${on('remind') && html`<${Row} k="remind" icon="bell-simple" label="提醒"><${ReminderField} value=${t.reminders || []} onChange=${(reminders) => { up({ reminders }, '改提醒'); if (reminders.length && !t.due && !t.plannedAt) toast('還沒有日期，先填期限才會提醒'); }} /></${Row}>`}
        <${Prop} icon="flag" label="重要性" value=${t.priority && t.priority !== 'normal' && L.PRI[t.priority]} empty="普通" flag=${t.priority} onClick=${(e) => menu(e.currentTarget, priItems([id]), { title: '重要性' })} />
        <${ProjectProp} t=${t} up=${up} />
        ${(on('who') || t.status === 'waiting') && html`<${Prop} icon="user" label=${L.isWaiting(t) ? '在等誰' : '負責人'} value=${t.assignee && L.personName(t.assignee)} onClick=${(e) => whoMenu(e.currentTarget, t)} onClear=${t.assignee && (() => up({ assignee: null }, '拿掉負責人'))} />`}
        ${on('est') && html`<${Prop} icon="hourglass" label="時間" value=${timeText(t)} empty="估一下" onClick=${(e) => timePop(e.currentTarget, id)} />`}
        ${on('tags') && html`<${Row} k="tags" icon="tag" label="標籤"><${TagField} value=${t.tags || []} onChange=${(tags) => up({ tags }, '修改標籤', { merge: 'tg' + id })} suggest=${allTags().slice(0, 6).map((x) => x[0])} /></${Row}>`}
        ${on('block') && html`<${Blockers} t=${t} onOpen=${onOpen} />`}
      </div>
      ${t.steps?.length > 0 && open && html`<${StepsPeek} t=${t} onGo=${() => { onClose?.(); go('#/tasks/go/' + id); }} />`}
      ${on('check') && html`<${Checklist} t=${t} auto=${show.includes('check')} />`}
      ${on('kids') && html`<${Kids} t=${t} kids=${kids} auto=${show.includes('kids')} onOpen=${onOpen} />`}
      ${on('file') && html`<${Files} t=${t} />`}
      ${html`<div class="tk-add-on"><span>加上</span>${EXTRA.filter(([k]) => !on(k)).map(([k, l, ic]) => html`<button type="button" key=${k} class="cz-chip" onClick=${(e) => pick(k, e)}><${Icon} n=${ic} /><span>${l}</span></button>`)}</div>`}
      ${links.length > 0 && html`<${Relations} id=${id} />`}
      <${Log} t=${t} />
    </div></div>`;
}

function TitleBox({ t, save, auto }) {
  const [v, set] = useState(t.title), r = useRef(); useEffect(() => { if (document.activeElement !== r.current) set(t.title); }, [t.title]);
  return html`<${Area} class="tk-dt-title" areaRef=${r} rows=${1} max=${260} auto=${auto} value=${v} placeholder="要做什麼" aria-label="標題" onInput=${(x) => { const s = x.replace(/\n+/g, ' '); set(s); if (s.trim()) save(s.trim()); }} onKeyDown=${(e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); e.target.blur(); } }} onBlur=${() => { if (!v.trim()) set(t.title); }} />`;
}
const LINK = /https?:\/\/[^\s，。、）)」』]+/g;
function NoteBox({ t, save }) {
  const [v, set] = useState(t.note || ''), r = useRef(), urls = [...new Set(String(t.note || '').match(LINK) || [])].slice(0, 6); useEffect(() => { if (document.activeElement !== r.current) set(t.note || ''); }, [t.note]);
  return html`<div class="tk-dt-note"><${Area} areaRef=${r} rows=${1} max=${420} value=${v} placeholder="備註" aria-label="備註" onInput=${(x) => { set(x); save(x); }} />${urls.length > 0 && html`<div class="tk-links">${urls.map((u) => html`<a key=${u} class="cz-chip" href=${u} target="_blank" rel="noopener noreferrer"><${Icon} n="arrow-square-out" /><span>${host(u)}</span></a>`)}</div>`}</div>`;
}
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };

const Row = ({ icon, label, k, children }) => html`<div class="tk-pr is-wide" data-p=${k}><span class="tk-pr-l"><${Icon} n=${icon} />${label}</span><div class="tk-pr-v">${children}</div></div>`;
function Prop({ icon, label, value, empty = '沒有', tone, flag, dot, onClick, onClear, auto }) {
  const r = useRef(); useEffect(() => { if (auto) setTimeout(() => r.current?.click(), 120); }, []);
  return html`<div class="tk-pr"><button type="button" class="tk-pr-b" ref=${r} onClick=${onClick} aria-label=${`${label}：${value || empty}`}><span class="tk-pr-l"><${Icon} n=${icon} />${label}</span><span class=${cx('tk-pr-t', !value && 'is-empty', tone && 'is-' + tone)}>${dot && html`<i class="cz-dot" style=${{ background: dot }} />`}${flag && flag !== 'normal' && html`<${Icon} n="flag" class=${'p-' + flag} />`}${value || empty}</span></button>${onClear && html`<${IconBtn} n="x" size="s" label=${`拿掉${label}`} onClick=${onClear} />`}</div>`;
}
function ProjectProp({ t, up }) {
  const p = t.projectId && store.get(t.projectId), col = p?.columns?.find((c) => c.id === t.columnId);
  return html`<${Prop} icon="kanban" label="專案" dot=${p && (p.color || 'var(--caramel)')} value=${p && !p.deletedAt && `${titleOf(p)}${col ? `・${col.name}` : ''}`} onClick=${(e) => menu(e.currentTarget, [...(p?.columns?.length ? [{ label: '換到哪一欄', icon: 'columns', sub: p.columns.map((c) => ({ label: c.name, checked: c.id === t.columnId, run: () => { if (c.done) check(t.id, true); up({ columnId: c.id, ...(c.id === 'doing' && { status: 'doing' }) }, '換一欄'); } })) }, { label: '打開專案', icon: 'arrow-square-out', run: () => go('#/projects/' + p.id) }, '-'] : []), ...projectItems([t.id])], { title: '專案' })} />`;
}

// ---------- 期限、排進日曆 ----------
async function dueMenu(a, t) {
  const set = (p) => store.update(t.id, { someday: false, ...p }, { label: '改期限' });
  if (!t.due) { const v = await pickDate(a, null); if (v) set({ due: v, ...(t.start && t.start > v && { start: null }) }); return; }
  menu(a, [{ label: '換日期', icon: 'calendar-blank', run: async () => { const v = await pickDate(a, t.due); if (v !== undefined) set(v ? { due: v } : { due: null, dueTime: null }); } }, { label: t.dueTime ? '換時刻' : '加上時刻', icon: 'clock', run: async () => { const v = await pickTime(a, t.dueTime || ''); if (v !== undefined) set({ dueTime: v }); } }, '-', { label: '今天', icon: 'sun', run: () => set({ due: today() }) }, { label: '明天', icon: 'arrow-right', run: () => set({ due: addDays(today(), 1) }) }, { label: '拿掉期限', icon: 'x', run: () => set({ due: null, dueTime: null }) }]);
}
// 期限之前空著的時段，照時間先後
export async function openSlots(t, limit = 5) {
  const { freeSlots } = await import('../../cal/schedule.mjs'), need = t.estimate || 30, from = today(), to = addDays(from, 6), last = t.due && t.due >= from && t.due < to ? t.due : to;
  try { return freeSlots([...occurrences(from, to), ...taskBlocks(from, to).filter((b) => b.event.id !== t.id)], scheduleOpts({ from, to: last, durationMin: need, limit, now: nowISO() })).sort((x, y) => new Date(x.startAt) - new Date(y.startAt)); } catch { return []; }   // 找不到空檔就自己挑
}
async function planMenu(a, t) {
  const need = t.estimate || 30, slots = await openSlots(t);
  const put = (iso) => { const t0 = store.peek(t.id); store.update(t.id, { plannedAt: iso, someday: false, ...(!t0.due && { start: dateOf(iso) }), ...(!t0.estimate && { estimate: need }) }, { label: '排進日曆' }); toast(`排在 ${fmtRelDay(dateOf(iso))} ${timeOf(iso)}`, { undo: true, icon: 'calendar-check' }); };
  menu(a, [...slots.map((s) => ({ label: `${fmtRelDay(s.date)} ${timeOf(s.startAt)}–${timeOf(s.endAt)}`, icon: 'clock', run: () => put(s.startAt) })), ...(slots.length ? ['-'] : []), { label: '自己挑時間', icon: 'calendar-blank', run: async () => { const d = await pickDate(a, t.plannedAt ? dateOf(t.plannedAt) : t.start || today(), { clear: false }); if (!d) return; const h = await pickTime(a, t.plannedAt ? timeOf(t.plannedAt) : '', { clear: false }); if (h) put(atISO(d, h)); } }], { title: slots.length ? `空著的 ${fmtDuration(need)}` : `這幾天找不到空著的 ${fmtDuration(need)}` });
}
// ---------- 負責人 ----------
function whoMenu(a, t) {
  const set = (assignee, wait = L.isWaiting(t)) => store.update(t.id, { assignee, ...(wait && !L.isWaiting(t) && { status: 'waiting', waitingSince: nowISO() }) }, { label: '改負責人' });
  const people = store.all('person').slice(0, 12), ask = async () => { const n = (await prompt({ title: '誰', placeholder: '名字', ok: '好' }))?.trim(); if (n) set(n); };
  menu(a, [...people.map((p) => ({ label: titleOf(p), icon: 'user', checked: t.assignee === p.id, run: () => set(p.id) })), { label: '輸入名字', icon: 'pencil-simple', run: ask }, '-', L.isWaiting(t) ? { label: '不用等了，輪到我', icon: 'play', run: () => { L.setStatus([t.id], 'todo'); toast('放回清單了', { undo: true }); } } : { label: '我在等他', icon: 'hourglass', run: () => { L.setStatus([t.id], 'waiting'); toast('放到「等別人」了', { undo: true }); } }], { title: '負責人' });
}
// ---------- 時間：預估、實際、智能估時 ----------
const timeText = (t) => { const s = L.spentOf(t.id); return [t.estimate && `預估 ${L.shortMin(t.estimate)}`, s && `做了 ${L.shortMin(s)}`].filter(Boolean).join('・'); };
const timePop = (a, id) => popover(a, ({ close }) => html`<${TimeBox} id=${id} close=${close} />`, { width: 320 });
function TimeBox({ id, close }) {
  const t = store.get(id), [e, setE] = useState(null), [own, setOwn] = useState(false), spent = L.spentOf(id); useEffect(() => { import('./estimate.mjs').then((m) => setE(m.estimateFor(store.peek(id)))); }, [id]); if (!t) return null;
  const set = (estimate) => store.update(id, { estimate }, { label: '改預估' }), OPTS = [15, 30, 45, 60, 90, 120];
  return html`<div class="cz-pad tk-time"><h4>預估</h4><div class="tk-opts">${OPTS.map((m) => html`<button type="button" key=${m} aria-pressed=${t.estimate === m} class=${t.estimate === m ? 'is-on' : ''} onClick=${() => set(t.estimate === m ? null : m)}>${L.shortMin(m)}</button>`)}</div>
    ${own || (t.estimate && !OPTS.includes(t.estimate)) ? html`<${Stepper} value=${t.estimate || 30} min=${5} max=${6000} step=${5} unit="分" label="預估分鐘" onChange=${set} />` : html`<${Btn} kind="plain" size="s" onClick=${() => setOwn(true)}>自己填</${Btn}>`}
    ${e && html`<div class="tk-guess"><div><b>大約 ${L.shortMin(e.minutes)}</b>${e.minutes !== t.estimate && html`<${Btn} size="s" onClick=${() => set(e.minutes)}>用這個</${Btn}>`}</div><p>${e.text}。</p>${e.samples.length > 1 && html`<ul>${e.samples.slice(0, 4).map((s) => html`<li key=${s.id + s.at}><span>${s.title}</span><small>${L.shortMin(s.minutes)}</small></li>`)}</ul>`}</div>`}
    <h4>實際做了${spent ? ` ${L.shortMin(spent)}` : '多久'}</h4><div class="tk-opts">${[5, 15, 30, 60].map((m) => html`<button type="button" key=${m} onClick=${() => { L.logTime(id, m); toast(`記下 ${m} 分鐘`, { undo: true }); }}>＋${L.shortMin(m)}</button>`)}</div></div>`;
}

// ---------- 檢查清單、子任務 ----------
function AddLine({ placeholder, onAdd, auto, icon = 'plus' }) { const [v, set] = useState(''), r = useRef(); return html`<div class="tk-line"><${Icon} n=${icon} /><${Input} class="is-bare" inputRef=${r} value=${v} auto=${auto} placeholder=${placeholder} aria-label=${placeholder} enterkeyhint="done" onInput=${set} onPaste=${(e) => { const l = (e.clipboardData?.getData('text') || '').split(/\r?\n/).map((s) => s.replace(/^\s*(?:[-*•□☐]|\d+[.)、])\s*(?:\[[ xX]\]\s*)?/, '').trim()).filter(Boolean); if (l.length > 1) { e.preventDefault(); onAdd(l); } }} onEnter=${() => { if (v.trim()) { onAdd([v.trim()]); set(''); r.current?.focus(); } }} /></div>`; }
function Checklist({ t, auto }) {
  const list = t.checklist || [], box = useRef(), set = (checklist, label = '改檢查清單', o) => store.update(t.id, { checklist }, { label, ...o }), done = list.filter((c) => c.completed).length;
  useSort(box, { handle: '.tk-grip', onSort: ({ id, index }) => set(moveIn(list.map((c, i) => ({ ...c, _k: String(i) })), id, index, '_k').map(({ _k, ...c }) => c), '調整順序') });
  return html`<section class="tk-sub"><header><h4>檢查清單</h4>${list.length > 0 && html`<small>${done}/${list.length}</small>`}<span class="sp" />${list.length > 0 && html`<${IconBtn} n="dots-three" size="s" label="檢查清單的選項" onClick=${(e) => menu(e.currentTarget, [{ label: '都變成子任務', icon: 'tree-structure', run: () => { toKids(t); toast('變成子任務了', { undo: true }); } }, { label: '清掉做完的', icon: 'broom', disabled: !done, run: () => set(list.filter((c) => !c.completed), '清掉做完的') }])} />`}</header>
    <div ref=${box} data-list="c">${list.map((c, i) => html`<div class=${cx('tk-ci', c.completed && 'is-done')} key=${i + c.title} data-id=${String(i)}><${Check} on=${c.completed} label=${c.title} onChange=${(v) => set(list.map((x, k) => (k === i ? { ...x, completed: v } : x)), v ? '勾一項' : '取消勾選')} /><${Line} value=${c.title} label="檢查項目" onSave=${(title) => (title ? set(list.map((x, k) => (k === i ? { ...x, title } : x))) : set(list.filter((_, k) => k !== i)))} /><span class="tk-grip" aria-hidden="true"><${Icon} n="dots-six-vertical" /></span><${IconBtn} n="x" size="s" label=${`拿掉「${c.title}」`} onClick=${() => set(list.filter((_, k) => k !== i), '拿掉一項')} /></div>`)}</div>
    <${AddLine} auto=${auto} placeholder="加一項" onAdd=${(l) => set([...(store.peek(t.id).checklist || []), ...l.map((title) => ({ title, completed: false }))], '加檢查項目')} /></section>`;
}
function Line({ value, onSave, label }) { const [v, set] = useState(value); useEffect(() => set(value), [value]); const done = () => { if (v.trim() !== value) onSave(v.trim()); }; return html`<${Area} class="is-bare" rows=${1} value=${v} aria-label=${label} onInput=${(x) => set(x.replace(/\n/g, ' '))} onBlur=${done} onKeyDown=${(e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); e.target.blur(); } }} />`; }
const toKids = (t) => store.tx('檢查清單變成子任務', () => { (t.checklist || []).forEach((c, i) => store.create('task', { title: c.title, parentId: t.id, projectId: t.projectId, columnId: t.columnId, order: i + 1, ...(c.completed && { status: 'done', doneAt: nowISO() }) })); store.update(t.id, { checklist: [] }); });
function Kids({ t, kids, auto, onOpen }) {
  const box = useRef(), all = store.all('task'); useSort(box, { skip: 'input,textarea,button', onSort: ({ id, index }) => L.reorder(moveIn(kids, id, index).map((k) => k.id)) });
  const under = (id) => all.filter((k) => k.parentId === id && !k.deletedAt).sort((a, b) => (a.order || 0) - (b.order || 0));
  const row = (k, deep) => html`<div class=${cx('tk-kid', deep && 'is-deep', k.status === 'done' && 'is-done')} key=${k.id} data-id=${deep ? undefined : k.id}><${Tick} t=${k} on=${k.status === 'done'} onChange=${(v) => check(k.id, v)} /><button type="button" onClick=${() => onOpen(k.id)}><b>${k.title}</b><${Meta} items=${L.metaOf(k, { kids: under(k.id) }).filter((m) => m.k !== 'parent' && m.k !== 'project')} /></button></div>`;
  return html`<section class="tk-sub"><header><h4>子任務</h4>${kids.length > 0 && html`<small>${kids.filter((k) => k.status === 'done').length}/${kids.length}</small>`}</header><div ref=${box} data-list="k">${kids.map((k) => row(k))}</div>
    <${AddLine} auto=${auto} placeholder="加子任務，例如：明天前找資料 20分鐘" onAdd=${async (l) => { const { parseLine } = await import('./quick.mjs'), { saveTasks } = await import('./add.mjs'); saveTasks(l.map((x) => { const p = parseLine(x); return { title: p.title, data: { ...p.data, parentId: t.id, projectId: t.projectId || p.data.projectId, columnId: t.columnId } }; }), '加子任務'); }} /></section>`;
}
// ---------- 前置任務 ----------
async function pickBlocker(a, t) {
  const o = await pickObject(a, { kinds: ['task'], not: [t.id, ...(t.blockedBy || []), ...store.all('task').filter((x) => !L.isOpen(x) || x.parentId === t.id).map((x) => x.id)], title: '要先做完哪一件', create: (title) => store.create('task', { title, order: L.nextOrder(), projectId: t.projectId }) }); if (!o) return null;
  if (loops(o.id, t.id)) { toast('這樣會互相等，兩件都動不了', { tone: 'warn' }); return null; } store.update(t.id, { blockedBy: [...(t.blockedBy || []), o.id] }, { label: '加前置任務' }); return o;
}
// 甲等乙、乙又等甲就卡死了，先擋下來
function loops(from, target, seen = new Set()) { if (from === target) return true; if (seen.has(from)) return false; seen.add(from); return (store.peek(from)?.blockedBy || []).some((x) => loops(x, target, seen)); }
function Blockers({ t, onOpen }) {
  const list = (t.blockedBy || []).map((id) => store.get(id)).filter((b) => b && !b.deletedAt);
  return html`<div class="tk-pr is-wide"><span class="tk-pr-l"><${Icon} n="lock-simple" />先做完</span><div class="tk-pr-v cz-chips">${list.map((b) => html`<span class=${cx('cz-chip', b.status === 'done' && 'is-done')} key=${b.id}><button type="button" onClick=${() => onOpen(b.id)}>${b.status === 'done' && html`<${Icon} n="check" />`}${short(b.title, 20)}</button><button type="button" class="cz-chip-x" aria-label=${`不用等「${b.title}」`} onClick=${() => store.update(t.id, { blockedBy: t.blockedBy.filter((x) => x !== b.id) }, { label: '拿掉前置任務' })}><${Icon} n="x" /></button></span>`)}<button type="button" class="cz-chip is-ghost" onClick=${(e) => pickBlocker(e.currentTarget, store.peek(t.id))}><${Icon} n="plus" /><span>加一件</span></button></div></div>`;
}
// ---------- 附件 ----------
async function addFiles(t) { const fs = await pickFiles({ multiple: true }); if (!fs.length) return; const list = []; for (const f of fs) list.push({ id: await blobs.put(f, { name: f.name }), name: f.name, mime: f.type, size: f.size }); store.update(t.id, { attachments: [...(store.peek(t.id).attachments || []), ...list] }, { label: '加附件' }); }
function Files({ t }) {
  const list = t.attachments || [], pics = list.filter((f) => f.mime?.startsWith('image/')), save = async (f) => { const b = await blobs.get(f.id); if (b) download(b.blob || b, f.name); else toast('這個檔案不在這台裝置上', { tone: 'warn' }); };
  return html`<section class="tk-sub"><header><h4>附件</h4><small>${list.length || ''}</small><span class="sp" /><${IconBtn} n="plus" size="s" label="加附件" onClick=${() => addFiles(t)} /></header><div class="tk-files">${list.map((f) => html`<div key=${f.id} class=${pics.includes(f) ? 'is-pic' : ''}><button type="button" title=${f.name} onClick=${() => (pics.includes(f) ? lightbox(pics.map((p) => ({ blobId: p.id, caption: p.name })), pics.indexOf(f)) : save(f))}>${pics.includes(f) ? html`<${Img} id=${f.id} alt=${f.name} />` : html`<${Icon} n="file" /><span>${f.name}</span>`}</button><${IconBtn} n="x" size="s" label=${`拿掉 ${f.name}`} onClick=${() => { store.update(t.id, { attachments: list.filter((x) => x !== f) }, { label: '拿掉附件' }); toast('拿掉附件了', { undo: true }); }} /></div>`)}</div></section>`;
}
// ---------- 小步驟、紀錄 ----------
function StepsPeek({ t, onGo }) { const n = stepOf(t), pr = t.steps.filter((s) => s.state === 'done').length; return html`<button type="button" class="tk-peek" onClick=${onGo}><${Icon} n="footprints" /><span><small>${pr ? `小步驟 ${pr}/${t.steps.length}・下一步` : '第一步'}</small><b>${n ? n.title : '小步驟都做完了'}</b></span><${Icon} n="caret-right" /></button>`; }
function Log({ t }) {
  const list = [{ at: t.createdAt, text: t.source?.kind && store.peek(t.source.id) ? `從「${short(titleOf(store.peek(t.source.id)), 14)}」建立` : '建立' }, ...(t.doneLog || []).map((l) => ({ at: l.at, text: '做完一次' })), ...(t.doneAt ? [{ at: t.doneAt, text: '完成' }] : []), ...(t.waitingSince && L.isWaiting(t) ? [{ at: t.waitingSince, text: `開始等${L.personName(t.assignee) || '別人'}` }] : []), ...store.where('session', (s) => s.taskId === t.id).map((s) => ({ at: s.startAt, text: `做了 ${L.shortMin(s.minutes)}` }))].filter((x) => x.at).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 40);
  return html`<details class="tk-log"><summary>紀錄<small>${fmtAgo(t.updatedAt)}改過</small></summary><ol>${list.map((x, i) => html`<li key=${i}><time>${fmtDate(x.at, { week: false })} ${timeOf(x.at)}</time><span>${x.text}</span></li>`)}</ol></details>`;
}
// stay：整理時用，留在原地，原本那件收進垃圾桶
export async function toNote(t, { stay } = {}) { const n = store.tx('待辦變成筆記', () => { const x = store.create('note', { title: t.title, markdown: [t.note, ...(t.checklist || []).map((c) => `- [${c.completed ? 'x' : ' '}] ${c.title}`)].filter(Boolean).join('\n\n'), tags: t.tags || [], excerpt: String(t.note || '').slice(0, 80) }); if (stay) store.remove([t.id]); else store.link(x.id, t.id, '來自'); return x; }); if (stay) { toast('存成筆記了', { undo: true, icon: 'note' }); return n; } toast('寫成筆記了，待辦還留著', { undo: true }); go('#/notes/' + n.id); }

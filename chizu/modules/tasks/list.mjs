// 清單：一列待辦、分組、勾選的小動畫、拖曳、選取好幾件。其他檢視（四象限、週計畫…）也用這裡的 Tick 和選單。
import { html, useState, useRef, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { today, addDays, fmtRelDay, dateOf, timeOf, fmtDate } from '../../core/time.mjs';
import { play } from '../../core/sound.mjs';
import { titleOf } from '../../core/registry.mjs';
import { go, openSplit } from '../../core/router.mjs';
import { Icon, IconBtn, Btn, menu, toast, pickDate, sheet, TagField, allTags, useSort, moveIn, cx, reduced, copyText, useMore, justDragged, isPhone } from '../../core/ui.mjs';
import * as L from './logic.mjs';

const calm = () => reduced.value || document.documentElement.dataset.motion === 'off';
export const PRI_ICON = { critical: 'flag', high: 'flag' };

// 圓圈勾選。重要性除了顏色，右邊還有旗子，不靠顏色分辨
export function Tick({ t, on, onChange, size }) {
  return html`<button type="button" role="checkbox" class=${cx('tk-ck', on && 'is-on', size && 'sz-' + size, 'p-' + (t.priority || 'normal'))} aria-checked=${!!on} aria-label=${`${on ? '取消完成' : '完成'}「${t.title || '沒有標題'}」`} data-nodrag onClick=${(e) => { e.preventDefault(); e.stopPropagation(); onChange(!on); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 12.6l3.6 3.5 7.4-8" /></svg></button>`;
}
// 勾完成：先存、放聲音、可以復原。重複的說下次是哪天
export function check(id, on = true) {
  const t = store.peek(id); if (!t) return; L.finish([id], on); if (on) { play('done'); navigator.vibrate?.(8); }
  const n = store.peek(id); toast(on ? (t.repeat && n.due && n.status !== 'done' ? `做完了，下次是${fmtRelDay(n.due)}` : `「${short(t.title)}」做完了`) : '改回還沒完成', { undo: true, icon: on ? 'check-circle' : undefined });
}
export const short = (s, n = 18) => { const t = s || '沒有標題'; return t.length > n ? t.slice(0, n) + '…' : t; };

export const Meta = ({ items }) => (items.length ? html`<span class="tk-meta">${items.map((m) => html`<span key=${m.k} class=${cx('m-' + m.k.split(':')[0], m.tone && 'is-' + m.tone)}>${m.dot && html`<i style=${{ background: m.dot }} />`}${m.icon && html`<${Icon} n=${m.icon} />`}${m.text}</span>`)}</span>` : null);

export function TaskRow({ t, done, out, fresh, list, group, kids, on, cur, picking, picked, onOpen, onCheck, onPick, onMenu, at }) {
  const meta = at ? [{ k: 'at', text: `${timeOf(at)} 完成` }, ...L.metaOf(t, { list, kids }).filter((m) => ['project', 'tag', 'repeat'].includes(m.k.split(':')[0]))] : done && t.repeat && t.due ? [{ k: 'due', text: `下次${fmtRelDay(t.due)}` }] : L.metaOf(t, { list, kids, group });
  const click = (e) => { if (justDragged()) return; if (e.metaKey || e.ctrlKey || e.shiftKey || picking) { e.preventDefault(); onPick(t.id, e.shiftKey); return; } if (e.altKey) { e.preventDefault(); openSplit('#/tasks/' + t.id); return; } e.preventDefault(); onOpen(t.id); };
  return html`<div class=${cx('tk-rw', out && 'is-out')} data-id=${t.id} data-fresh=${fresh ? '' : undefined}><div class=${cx('tk-row', done && 'is-done', on && 'is-on', cur && 'is-cur', picked && 'is-picked')} onContextMenu=${(e) => { if (window.matchMedia('(pointer: coarse)').matches) return; e.preventDefault(); onMenu(e, t); }}>
    ${picking ? html`<button type="button" role="checkbox" class=${cx('tk-pk', picked && 'is-on')} aria-checked=${!!picked} aria-label=${`選取「${t.title}」`} onClick=${(e) => onPick(t.id, e.shiftKey)}><${Icon} n="check" /></button>` : html`<${Tick} t=${t} on=${done} onChange=${(v) => onCheck(t, v)} />`}
    <a class="tk-row-x" href=${'#/tasks/' + t.id} draggable=${false} onClick=${click}><b>${t.title || '沒有標題'}</b><${Meta} items=${meta} /></a>
    <${IconBtn} n="dots-three" label=${`「${short(t.title)}」的選項`} size="s" class="tk-row-more" onClick=${(e) => onMenu(e, t)} />
    ${!done && PRI_ICON[t.priority] && html`<span class=${cx('tk-flag', 'p-' + t.priority)} role="img" aria-label=${`重要性：${L.PRI[t.priority]}`} title=${L.PRI[t.priority]}><${Icon} n="flag" /></span>`}
  </div></div>`;
}

// 小一點的一列：四象限、週計畫、1-3-5、整理都用它。move 是不用拖曳時的選單項目
export function MiniRow({ t, done = t.status === 'done', meta, big, onOpen, move, end, hideTick }) {
  const items = meta || L.metaOf(t).filter((m) => ['due', 'plan', 'who', 'est', 'block'].includes(m.k)).slice(0, 2);
  const more = (e) => taskMenu(e, t, { onOpen, move });
  return html`<div class=${cx('tk-mini', big && 'is-' + big, done && 'is-done', hideTick && 'no-tick')} data-id=${t.id} onContextMenu=${(e) => { if (window.matchMedia('(pointer: coarse)').matches) return; e.preventDefault(); more(e); }}>${!hideTick && html`<${Tick} t=${t} on=${done} size=${big === 'big' ? '' : 's'} onChange=${(v) => check(t.id, v)} />`}<button type="button" class="tk-mini-x" onClick=${() => { if (!justDragged()) onOpen(t.id); }}><b>${t.title || '沒有標題'}</b><${Meta} items=${items} /></button>${end || html`<${IconBtn} n="dots-three" size="s" label=${`「${short(t.title)}」的選項`} class="tk-row-more" onClick=${more} />`}</div>`;
}

// ---------- 選單 ----------
// 一格放不下太多：先給前面幾件，其他的點一下再展開
export function Cap({ items, n = 30, children }) { const [all, set] = useState(false), rest = items.length - n; return html`${(all ? items : items.slice(0, n)).map(children)}${!all && rest > 0 && html`<button type="button" class="tk-fold" data-nodrag onClick=${() => set(true)}>還有 ${rest} 件</button>`}`; }
export const dayItems = (ids, anchor) => [
  { label: '今天', icon: 'sun', run: () => { L.moveTo(ids, today()); toast('排到今天', { undo: true }); } }, { label: '明天', icon: 'arrow-right', run: () => { L.moveTo(ids, addDays(today(), 1)); toast('排到明天', { undo: true }); } },
  { label: '挑一天', icon: 'calendar-blank', run: () => askDay(anchor, ids) }, { label: '拿掉日期', icon: 'calendar-x', run: () => { L.moveTo(ids, null); toast('拿掉日期了', { undo: true }); } }
];
export async function askDay(anchor, ids) { const t = store.peek(ids[0]), d = await pickDate(anchor, ids.length === 1 ? L.dayOf(t) : null); if (d === undefined) return; L.moveTo(ids, d); toast(d ? `排到${fmtRelDay(d)}` : '拿掉日期了', { undo: true }); }
export const projectItems = (ids) => [...L.projects().map((p) => ({ label: titleOf(p), icon: 'kanban', checked: ids.length === 1 && store.peek(ids[0])?.projectId === p.id, run: () => { L.setProject(ids, p.id); toast(`放進「${titleOf(p)}」`, { undo: true }); } })), { label: '不放專案', icon: 'x', run: () => { L.setProject(ids, null); toast('拿出專案了', { undo: true }); } }];
export const priItems = (ids) => ['critical', 'high', 'normal', 'low'].map((p) => ({ label: L.PRI[p], icon: 'flag', checked: ids.length === 1 && (store.peek(ids[0])?.priority || 'normal') === p, run: () => L.setPriority(ids, p) }));
export const askTags = (ids) => sheet(({ close }) => html`<${TagPick} ids=${ids} close=${close} />`, { title: '加標籤', center: true, size: 's' });
function TagPick({ ids, close }) {
  const one = ids.length === 1, [v, set] = useState(one ? store.peek(ids[0])?.tags || [] : []), box = useRef(); useEffect(() => { if (!isPhone.peek()) setTimeout(() => box.current?.querySelector('input')?.focus(), 90); }, []);
  // 打完字沒按 Enter 就直接按「好了」，也算有加
  const all = () => { const last = (box.current?.querySelector('input')?.value || '').replace(/^#/, '').trim(); return last && !v.includes(last) ? [...v, last] : v; };
  return html`<div class="cz-pad tk-tagp" ref=${box}><${TagField} value=${v} onChange=${set} suggest=${allTags().slice(0, 8).map((x) => x[0])} /><${Btn} kind="primary" block onClick=${() => { const tags = all(); if (one) store.update(ids[0], { tags }, { label: '修改標籤' }); else if (tags.length) { L.addTags(ids, tags); toast(`${ids.length} 件都加上了`, { undo: true }); } close(); }}>好了</${Btn}></div>`; }
export const statusItems = (ids) => [['todo', '還沒開始', 'circle'], ['doing', '進行中', 'play'], ['waiting', '等別人', 'hourglass'], ['cancelled', '不做了', 'x-circle']].map(([v, label, icon]) => ({ label, icon, checked: ids.length === 1 && store.peek(ids[0])?.status === v, run: () => { L.setStatus(ids, v); if (v === 'cancelled') toast('收起來了，不會再出現在清單', { undo: true }); } }));
export function taskMenu(at, t, { onOpen, onPick, move } = {}) {
  const ids = [t.id], open = L.isOpen(t), a = at.currentTarget || at;
  return menu(at, [
    open && { label: '開始做', icon: 'footprints', run: () => go('#/tasks/go/' + t.id) }, { label: '打開', icon: 'arrow-square-out', run: () => onOpen?.(t.id) }, '-', move?.length && { label: '移到', icon: 'arrows-out-cardinal', sub: move },
    open && { label: '改日期', icon: 'calendar-blank', sub: dayItems(ids, a) }, open && { label: '重要性', icon: 'flag', sub: priItems(ids) }, { label: '專案', icon: 'kanban', sub: projectItems(ids) }, { label: '標籤', icon: 'tag', run: () => askTags(ids) }, open && { label: '狀態', icon: 'circle-dashed', sub: statusItems(ids) }, '-',
    onPick && { label: '選取好幾件', icon: 'checks', run: () => onPick(t.id) }, { label: '複製文字', icon: 'copy', run: async () => { if (await copyText(textOf(t))) toast('已複製'); } }, { label: '再製一份', icon: 'copy-simple', run: () => { copyTask(t); toast('再製了一份', { undo: true }); } }, '-',
    { label: '刪除', icon: 'trash', danger: true, run: () => removeTasks(ids) }
  ].filter(Boolean).filter((x, i, l) => x !== '-' || (i && l[i - 1] !== '-')), { title: short(t.title, 24) });
}
export function removeTasks(ids) { const n = ids.length, t = store.peek(ids[0]); L.dropTasks(ids); toast(n === 1 ? `「${short(t.title)}」移到垃圾桶了` : `${n} 件移到垃圾桶了`, { undo: true, icon: 'trash' }); }
export function copyTask(t) { const { id, createdAt, updatedAt, version, doneLog, doneAt, spentMinutes, slot, ...rest } = structuredClone(t); return store.create('task', { ...rest, status: rest.status === 'done' ? 'todo' : rest.status, checklist: (rest.checklist || []).map((c) => ({ ...c, completed: false })), order: L.nextOrder() }, { label: '再製待辦' }); }
export const textOf = (t) => [`- [${t.status === 'done' ? 'x' : ' '}] ${t.title}${t.due ? `（${fmtDate(t.due, { week: false })}${t.dueTime ? ' ' + t.dueTime : ''}）` : ''}`, ...(t.checklist || []).map((c) => `  - [${c.completed ? 'x' : ' '}] ${c.title}`)].join('\n');

// ---------- 勾完先留在原地一下，再慢慢收起來 ----------
function useLinger() {
  const [held, set] = useState(() => new Map()), timers = useRef(new Map());
  useEffect(() => () => timers.current.forEach((l) => l.forEach(clearTimeout)), []);
  const free = (id) => { timers.current.get(id)?.forEach(clearTimeout); timers.current.delete(id); set((m) => { if (!m.has(id)) return m; const n = new Map(m); n.delete(id); return n; }); };
  const hold = (id, g, gi, index) => { free(id); const wait = calm() ? 500 : 1000; set((m) => new Map(m).set(id, { g: { ...g, items: [] }, gi, index })); timers.current.set(id, [setTimeout(() => set((m) => (m.has(id) ? new Map(m).set(id, { ...m.get(id), out: true }) : m)), wait), setTimeout(() => free(id), wait + (calm() ? 0 : 260))]); };
  // 把還留著的放回原本的位置；那一組剛好空了，就先把組留著
  const merge = (groups) => {
    const out = groups.map((g) => ({ ...g, rows: g.items.map((t) => ({ t })) }));
    for (const [id, h] of [...held].sort((a, b) => a[1].index - b[1].index)) { const t = store.peek(id); if (!t || t.deletedAt) continue; let g = out.find((x) => x.id === h.g.id); if (!g) { g = { ...h.g, rows: [] }; out.splice(Math.min(h.gi, out.length), 0, g); } if (g.rows.some((r) => r.t.id === id)) continue; g.rows.splice(Math.min(h.index, g.rows.length), 0, { t, done: true, out: h.out }); }
    return out;
  };
  return { hold, free, merge, held };
}

// sel：{ ids:Set, on } 選取狀態由上層管；cur 目前鍵盤停在哪一件
export function TaskList({ list, text, onOpen, openId, cur, sel, onSel, fresh, showDone = true }) {
  const box = useRef(), lg = useLinger(), groups = L.groupsOf(list, { text }), kids = L.kidsMap(), last = useRef(null), flat = groups.flatMap((g) => g.items), [more, mark] = useMore(flat.length, 80), lim = Math.max(more, flat.findIndex((t) => t.id === cur) + 20);
  // 幾百件時先畫前面的，捲到再補；數字仍然是整組的
  let used = 0; const shown = lg.merge(groups).map((g) => { const rows = g.rows.slice(0, Math.max(0, lim - used)); used += g.rows.length; return { ...g, all: g.rows, rows }; }).filter((g) => g.rows.length);
  const check1 = (t, on, g) => { if (on) { const gi = groups.findIndex((x) => x.id === g.id), i = groups[gi]?.items.findIndex((x) => x.id === t.id) ?? 0; lg.hold(t.id, g, gi, i); } else lg.free(t.id); check(t.id, on); };
  const pick = (id, range) => { const flat = groups.flatMap((g) => g.items.map((t) => t.id)), s = new Set(sel.ids); if (range && last.current) { const [a, b] = [flat.indexOf(last.current), flat.indexOf(id)].sort((x, y) => x - y); flat.slice(Math.max(0, a), b + 1).forEach((x) => s.add(x)); } else if (s.has(id)) s.delete(id); else s.add(id); last.current = id; onSel(s); };
  useSort(box, { disabled: sel.on, skip: 'input,textarea,[data-nodrag]', onSort: ({ id, from, to, index }) => {
    const g = groups.find((x) => x.id === to), home = groups.find((x) => x.id === from); if (!g) return;
    if (from !== to) { if (g.date !== undefined) { L.moveTo([id], g.date); toast(g.date ? `排到${fmtRelDay(g.date)}` : '拿掉日期了', { undo: true }); } else if (to === 'doing') { L.setStatus([id], 'doing'); } else toast('這一組不能直接放，打開來改日期'); return; }
    L.reorder(moveIn(home.items, id, index).map((t) => t.id)); if (settings.peek('tasks.sort', 'smart') !== 'manual') { const old = settings.peek('tasks.sort', 'smart'); settings.set('tasks.sort', 'manual'); toast('改成自己排的順序', { action: { label: '改回來', run: () => settings.set('tasks.sort', old) } }); }
  } });
  useEffect(() => { if (cur) box.current?.querySelector(`[data-id="${cur}"]`)?.scrollIntoView({ block: 'nearest' }); }, [cur]);
  return html`<div class=${cx('tk-groups', sel.on && 'is-picking')} ref=${box}>${shown.map((g) => html`<section key=${g.id} class="tk-g">
    ${g.title && !(list === 'today' && shown.length === 1 && g.id === 'today') && html`<header class=${g.tone ? 'is-' + g.tone : ''}><h2>${g.title}</h2><small>${g.note || g.all.filter((r) => !r.done).length || ''}</small><span class="sp" />${g.id === 'late' && html`<${LateAct} items=${g.items} />`}</header>`}
    <div class="tk-rows" data-list=${g.id}>${g.rows.map(({ t, done, out }) => html`<${TaskRow} key=${t.id} t=${t} done=${done} out=${out} fresh=${fresh?.includes(t.id)} list=${list} group=${g.id} kids=${kids.get(t.id) || []} on=${openId === t.id} cur=${cur === t.id} picking=${sel.on} picked=${sel.ids.has(t.id)} onOpen=${onOpen} onCheck=${(x, v) => check1(x, v, g)} onPick=${pick} onMenu=${(e, x) => taskMenu(e, x, { onOpen, onPick: (id) => pick(id) })} />`)}</div></section>`)}
    ${lim < flat.length ? mark : showDone && html`<${DoneFold} list=${list} text=${text} hide=${lg.held} onOpen=${onOpen} />`}</div>`;
}
const LateAct = ({ items }) => { const ids = items.map((t) => t.id); return html`<${Btn} kind="plain" size="s" onClick=${(e) => menu(e.currentTarget, [{ label: '都改到今天', icon: 'sun', run: () => { L.moveTo(ids, today(), '過期的改到今天'); toast(`${ids.length} 件改到今天`, { undo: true }); } }, { label: '分散到這幾天', icon: 'calendar-dots', run: () => import('./light.mjs').then((m) => m.openOverdue()) }, { label: '挑一天', icon: 'calendar-blank', run: () => askDay(e.target, ids) }])}>重新排</${Btn}>`; };

// 做完的收在最下面，點開才看得到
function DoneFold({ list, text, hide, onOpen }) {
  const open = settings.get('tasks.showDone', false), from = list === 'today' ? today() : addDays(today(), -6), rows = L.doneEntries({ from, key: ['today', 'week', 'all'].includes(list) ? 'all' : list, text: text?.trim().toLowerCase() }).filter((x) => !hide.has(x.t.id)); if (!rows.length || ['waiting', 'loose', 'someday'].includes(list)) return null;
  return html`<section class="tk-g tk-donef"><button type="button" class="tk-fold" aria-expanded=${open} onClick=${() => settings.set('tasks.showDone', !open)}><${Icon} n=${open ? 'caret-down' : 'caret-right'} /><span>${list === 'today' ? '今天做完' : '最近做完'}</span><small>${rows.length}</small></button>
    ${open && html`<div class="tk-rows">${rows.slice(0, 40).map((x) => html`<${DoneRow} key=${x.key} x=${x} onOpen=${onOpen} />`)}</div>`}</section>`;
}
const DoneRow = ({ x, onOpen }) => html`<${TaskRow} t=${x.t} done at=${x.at} list="done" onOpen=${onOpen} onPick=${() => {}} onCheck=${(t) => check(t.id, false)} onMenu=${(e, t) => taskMenu(e, t, { onOpen })} />`;
export function DoneList({ text, onOpen }) {
  const rows = L.doneEntries({ text: text?.trim().toLowerCase() }), [n, mark] = useMore(rows.length, 60), days = new Map(); for (const x of rows.slice(0, n)) { const d = dateOf(x.at); days.set(d, [...(days.get(d) || []), x]); }
  return html`<div class="tk-groups">${[...days].map(([d, l]) => html`<section key=${d} class="tk-g"><header><h2>${fmtRelDay(d)}</h2><small>${rows.filter((x) => dateOf(x.at) === d).length} 件</small></header><div class="tk-rows">${l.map((x) => html`<${DoneRow} key=${x.key} x=${x} onOpen=${onOpen} />`)}</div></section>`)}${mark}</div>`;
}

// ---------- 選了好幾件之後的工具列 ----------
export function BatchBar({ ids, all, onDone, onAll }) {
  const n = ids.length, act = (fn) => (e) => fn(e.currentTarget);
  const run = (fn, msg) => { fn(); toast(msg, { undo: true }); onDone(); };
  return html`<div class="tk-batch" role="toolbar" aria-label="選取的待辦"><${IconBtn} n="x" label="離開選取" onClick=${onDone} /><b>${n ? `${n} 件` : '點一下選取'}</b><button type="button" class="tk-batch-all" onClick=${onAll}>${n === all ? '都不選' : '全選'}</button><span class="sp" />
    <${IconBtn} n="check-circle" label="完成" disabled=${!n} onClick=${() => { play('done'); run(() => L.finish(ids), `完成了 ${n} 件`); }} />
    <${IconBtn} n="calendar-blank" label="改日期" disabled=${!n} onClick=${act((a) => menu(a, dayItems(ids, a).map((x) => ({ ...x, run: async () => { await x.run(); } })), { title: `${n} 件改到` }))} />
    <${IconBtn} n="kanban" label="放進專案" disabled=${!n} onClick=${act((a) => menu(a, projectItems(ids), { title: '放進專案' }))} />
    <${IconBtn} n="tag" label="加標籤" disabled=${!n} onClick=${() => askTags(ids)} />
    <${IconBtn} n="flag" label="重要性" disabled=${!n} onClick=${act((a) => menu(a, priItems(ids), { title: '重要性' }))} />
    <${IconBtn} n="trash" label="刪除" disabled=${!n} onClick=${() => { removeTasks(ids); onDone(); }} /></div>`;
}

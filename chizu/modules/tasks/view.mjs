// 待辦：左邊選清單，中間是要做的事，右邊是一件事的細節。
// 網址：#/tasks?view=today|next|someday|all|135|matrix|done、?project=<id>、?tag=<標籤>；#/tasks/<id> 打開那一件（清單留在原地）
import { html, useState, useEffect, useRef, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane, link } from '../../core/router.mjs';
import { today, addDays, fmtDate, fmtRelDay, fmtDuration, weekday, WEEK, ymd, toDate } from '../../core/time.mjs';
import { tasksOn, isTaskOpen, byUrgency, loadOn, openTasks, setTaskDone } from '../../core/agenda.mjs';
import { Page, Cols, Rail, IconBtn, Btn, Icon, Empty, Skeleton, cx, useSort, useMore, menu, toast, copyText, inField, hasLayer, useLatest } from '../../core/ui.mjs';
import { TaskRow, AddLine, moveTo, dateItems, priItems, pickProject, drop } from './parts.mjs';
import { TaskPane } from './detail.mjs';
import { Plan135 } from './plan.mjs';

const LISTS = [['today', '今天', 'sun'], ['next', '接下來', 'calendar-range'], ['someday', '沒排日期', 'circle-dashed'], ['all', '全部', 'list'], ['135', '1-3-5', 'list-checks'], ['matrix', '四象限', 'squares-four'], ['done', '完成的', 'checks']];
const SORTS = [['smart', '先到期、重要的在前'], ['manual', '自己排的順序'], ['new', '新加的在前'], ['short', '花時間短的在前'], ['title', '照名稱']];
const RANK = { critical: 0, high: 1, normal: 2, low: 3 }, ord = (a, b) => (a.order || 0) - (b.order || 0) || b.createdAt.localeCompare(a.createdAt);
const sorter = (k) => ({ smart: (a, b) => (a.due || '9').localeCompare(b.due || '9') || (a.dueTime || '99').localeCompare(b.dueTime || '99') || (RANK[a.priority] ?? 2) - (RANK[b.priority] ?? 2) || ord(a, b), manual: ord, new: (a, b) => b.createdAt.localeCompare(a.createdAt), short: (a, b) => (a.estimate || 999) - (b.estimate || 999) || ord(a, b), title: (a, b) => titleOf(a).localeCompare(titleOf(b), 'zh-Hant') })[k] || byUrgency;
const dayName = (d) => { const k = fmtRelDay(d); return /^\d|月/.test(k) ? `週${WEEK[weekday(d) % 7]}` : k; }, dayNote = (d) => `${+d.slice(5, 7)}/${+d.slice(8)}`;

export default function Tasks({ path, query }) {
  const pane = usePane(), id = path[0], keep = useRef(null), q = query.view || query.project || query.tag ? query : id && keep.current ? keep.current : { view: settings.peek('tasks.home', 'today') }; keep.current = q;
  const key = q.project ? 'p:' + q.project : q.tag ? 't:' + q.tag : q.view || 'today', to = (k) => (k.startsWith('p:') ? { project: k.slice(2) } : k.startsWith('t:') ? { tag: k.slice(2) } : { view: k });
  const pick = (k) => pane.go(link('tasks', [], to(k))), open = (t) => pane.go(link('tasks', [t.id], to(key)), { replace: !!id }), shut = () => pane.go(link('tasks', [], to(key)), { replace: true }), back = () => (pane.size === 'narrow' && history.length > 1 ? pane.back() : shut());
  const items = railItems(), detail = id && html`<${TaskPane} key=${id} id=${id} close=${pane.size === 'narrow' ? null : shut} back=${pane.size === 'narrow' ? back : null} open=${open} />`;
  const rail = html`<${Rail} items=${items} value=${key} onPick=${pick} label="待辦清單" />`, body = { key, id, open, pick, query: q };
  return html`<${Cols} id="tasks" rail=${rail} detail=${detail}>${(side) => { const tabs = !side && html`<${Rail} row items=${items} value=${key} onPick=${pick} label="待辦清單" />`, p = { ...body, tabs, end: !detail || pane.size === 'narrow' }; return key === '135' ? html`<${Plan135} ...${p} />` : key === 'matrix' || key === 'all' ? html`<${Views} key=${key} ...${p} />` : key === 'done' ? html`<${Done} ...${p} />` : html`<${ListPage} key=${key} ...${p} />`; }}</${Cols}>`;
}
function railItems() {
  const open = store.all('task', { archived: false }).filter(isTaskOpen), T = today(), week = addDays(T, 7), num = { today: openTasks().length, next: open.filter((t) => { const d = t.due || t.start; return d > T && d <= week; }).length, someday: open.filter((t) => !t.due && !t.start && !t.parentId).length }, cnt = (f) => open.filter(f).length;
  const tags = new Map(); for (const t of open) for (const g of t.tags || []) tags.set(g, (tags.get(g) || 0) + 1);
  const take = (fn) => ({ accept: (d) => d.type === 'object' && d.ids.every((i) => store.peek(i)?.kind === 'task'), onDrop: (d) => fn(d.ids) }), put = (d) => take((ids) => { moveTo(ids, d); toast(d ? `改到${fmtRelDay(d)}了` : '日期拿掉了', { undo: true }); });
  const projects = store.all('project', { archived: false }).filter((p) => p.status !== 'done').sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || a.createdAt.localeCompare(b.createdAt));
  return [...LISTS.slice(0, 4).map(([id, label, icon]) => ({ id, label, icon, count: num[id], drop: id === 'today' ? put(T) : id === 'someday' ? put(null) : undefined })), '-', ...LISTS.slice(4).map(([id, label, icon]) => ({ id, label, icon })),
    projects.length > 0 && { head: '專案' }, ...projects.map((p) => ({ id: 'p:' + p.id, label: titleOf(p), dot: p.color || 'caramel', sub: true, count: cnt((t) => t.projectId === p.id), drop: take((ids) => { store.updateMany(ids, { projectId: p.id, columnId: p.columns?.[0]?.id || null }, { label: `放進「${titleOf(p)}」` }); toast(`放進「${titleOf(p)}」`, { undo: true }); }) })),
    tags.size > 0 && { head: '標籤' }, ...[...tags].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([t, n]) => ({ id: 't:' + t, label: t, icon: 'hash', sub: true, count: n, drop: take((ids) => { store.tx(`加上 #${t}`, () => ids.forEach((i) => store.update(i, { tags: [...new Set([...(store.peek(i).tags || []), t])] }))); toast(`加上 #${t}`, { undo: true }); }) }))];
}

// ── 一般清單：今天、接下來、沒排日期、專案、標籤 ──
// 組：{ id, name, note, tone, items, act, drop:拖進來要改的欄位, defaults:在這組新增時帶的欄位, shut:預設收合 }
function groupsOf(key, sort, showDone) {
  const T = today(), all = store.all('task', { archived: false }), top = (t) => !t.parentId || !store.has(t.parentId) || !isTaskOpen(store.peek(t.parentId)), s = sorter(sort);
  if (key === 'today') { const x = tasksOn(T); return [{ id: 'late', name: '過期了', tone: 'late', items: x.late, act: 'late' }, { id: T, name: '今天', items: [...x.due, ...x.plan].sort(s), drop: { due: T }, defaults: { due: T }, always: true }, { id: 'doing', name: '進行中', note: '沒有排在今天，但已經開始的', items: x.doing.sort(s), drop: { status: 'doing' } }, showDone && { id: 'done', name: '做完了', items: x.done, done: true, shut: true }].filter(Boolean); }
  if (key === 'next') {
    const list = all.filter((t) => isTaskOpen(t) && (t.due || t.start) > T), load = new Map(loadOn(addDays(T, 1), addDays(T, 7)).map((d) => [d.date, d])), days = Array.from({ length: 7 }, (_, i) => addDays(T, i + 1)), far = new Map(); for (const t of list) { const d = t.due || t.start; if (d > days[6]) { const k = d.slice(0, 7); far.set(k, [...(far.get(k) || []), t]); } }
    return [...days.map((d) => ({ id: d, name: dayName(d), note: dayNote(d), items: list.filter((t) => (t.due || t.start) === d).sort(s), load: load.get(d), drop: { due: d }, defaults: { due: d }, always: true, day: true })), ...[...far].sort().map(([k, l]) => ({ id: k, name: k.slice(0, 4) === T.slice(0, 4) ? `${+k.slice(5)} 月` : `${k.slice(0, 4)} 年 ${+k.slice(5)} 月`, note: '一週以後', items: l.sort(byUrgency), showDate: true }))];
  }
  if (key === 'someday') return [{ id: 'none', items: all.filter((t) => isTaskOpen(t) && !t.due && !t.start && top(t)).sort(sort === 'smart' ? (a, b) => (RANK[a.priority] ?? 2) - (RANK[b.priority] ?? 2) || ord(a, b) : s), always: true, plain: true }];
  if (key.startsWith('p:')) { const p = store.get(key.slice(2)), l = all.filter((t) => t.projectId === p?.id), cols = p?.columns || [], known = new Set(cols.map((c) => c.id)); return [...cols.filter((c) => !c.done).map((c, i) => ({ id: 'c:' + c.id, name: c.name, color: c.color, items: l.filter((t) => isTaskOpen(t) && top(t) && (t.columnId === c.id || (!i && !known.has(t.columnId)))).sort(s), drop: { columnId: c.id }, defaults: { projectId: p.id, columnId: c.id }, always: true, showDate: true })), showDone && { id: 'done', name: '做完了', items: l.filter((t) => !isTaskOpen(t)).sort((a, b) => (b.doneAt || '').localeCompare(a.doneAt || '')), done: true, shut: true }].filter(Boolean); }
  const tag = key.slice(2), l = all.filter((t) => t.tags?.includes(tag)); return [{ id: 'open', items: l.filter(isTaskOpen).sort(s), plain: true, always: true, showDate: true }, showDone && { id: 'done', name: '做完了', items: l.filter((t) => !isTaskOpen(t)).sort((a, b) => (b.doneAt || '').localeCompare(a.doneAt || '')), done: true, shut: true }].filter(Boolean);
}
function ListPage({ id, open, tabs, end, query }) {
  const pane = usePane(), key = query.project ? 'p:' + query.project : query.tag ? 't:' + query.tag : query.view, sort = settings.get('tasks.sort', 'smart'), showDone = settings.get('tasks.done', true), groups = groupsOf(key, sort, showDone), [sel, setSel] = useState(null), [shut, setShut] = useState(() => new Set(groups.filter((g) => g.shut).map((g) => g.id))), [fresh, setFresh] = useState(null), root = useRef(), add = useRef(), last = useRef(null), T = today();
  const project = query.project && store.get(query.project), ids = groups.filter((g) => !shut.has(g.id)).flatMap((g) => g.items.map((t) => t.id)), empty = !groups.some((g) => g.items.length);
  // 拖曳：換到別組就改那組的日期或欄位；同一組裡換順序就變成「自己排的順序」
  useSort(root, { disabled: !!sel, data: (x) => { const t = store.peek(x); return t && { type: 'object', ids: [x], title: titleOf(t), icon: 'check-circle' }; }, onSort: ({ id: x, from, to, index }) => {
    const g = groups.find((k) => k.id === to), was = groups.find((k) => k.id === from); if (!g || g.done || (g.id === 'late' && from !== to)) return; const rest = g.items.filter((t) => t.id !== x), list = [...rest.slice(0, index).map((t) => t.id), x, ...rest.slice(index).map((t) => t.id)];
    store.tx(from === to ? '調整順序' : `搬到「${g.name}」`, () => { if (from !== to) { const t = store.peek(x), d = g.drop?.due; if (d) store.update(x, t.start && !t.due ? { start: d } : { due: d }); else if (g.drop) store.update(x, g.drop); if (was?.id === 'doing' && d) store.update(x, { due: d }); } list.forEach((k, i) => { if (store.peek(k).order !== i) store.update(k, { order: i }, { keepTime: true }); }); });
    if (from === to && sort !== 'manual') { settings.set('tasks.sort', 'manual'); toast('改成自己排的順序了', { action: { label: '換回來', run: () => { store.undo(); settings.set('tasks.sort', sort); } } }); }
  } });
  const choose = (x, range) => { setSel((s) => { const n = new Set(s || []); if (range && last.current) { const a = ids.indexOf(last.current), b = ids.indexOf(x); if (a >= 0 && b >= 0) for (const k of ids.slice(Math.min(a, b), Math.max(a, b) + 1)) n.add(k); } else if (n.has(x)) n.delete(x); else n.add(x); last.current = x; return n.size ? n : null; }); };
  useKeys({ root, ids, open, choose, sel, setSel, add });
  const added = (o) => { if (!o) return; setFresh(o.id); setTimeout(() => setFresh(null), 1600); if (!store.peek(o.id) || !groupsOf(key, sort, false).some((g) => g.items.some((t) => t.id === o.id))) toast(o.kind === 'event' ? '放進日程了' : o.due ? `加到${fmtRelDay(o.due)}了` : '加到「沒排日期」了', { undo: true, icon: 'check-circle' }); };
  const x = key === 'today' ? loadOn(T)[0] : null, left = x ? x.freeMinutes - x.taskMinutes : 0, name = LISTS.find((l) => l[0] === key)?.[1] || (project ? titleOf(project) : '#' + query.tag);
  const note = key === 'today' ? `${fmtDate(T)}` : key === 'next' ? '七天內' : project?.due ? `${fmtRelDay(project.due)}截止` : undefined;
  const more = () => [{ label: '排列', icon: 'arrow-up-down', sub: SORTS.map(([v, label]) => ({ label, checked: v === sort, run: () => settings.set('tasks.sort', v) })) }, { label: '顯示做完的', icon: 'checks', checked: showDone, run: () => settings.set('tasks.done', !showDone) }, { label: '選取多個', icon: 'square-check', disabled: empty, run: () => setSel(new Set()) }, '-', { label: '複製成文字清單', icon: 'copy', disabled: empty, run: async () => { const s = groups.filter((g) => g.items.length).map((g) => `${g.name ? g.name + '\n' : ''}${g.items.map((t) => `- [${isTaskOpen(t) ? ' ' : 'x'}] ${titleOf(t)}${t.due && !g.day ? `（${fmtRelDay(t.due)}）` : ''}`).join('\n')}`).join('\n\n'); if (await copyText(s)) toast('已複製，貼到哪裡都可以'); } }, project && { label: '打開專案', icon: 'kanban', run: () => pane.go('#/projects/' + project.id) }];
  return html`<${Page} class="ts" title=${name} note=${note} end=${end} tabs=${tabs} more=${more} foot=${sel && html`<${Bulk} sel=${sel} done=${() => setSel(null)} />`}>
    <div ref=${root} class="ts-body">
      <${AddLine} inputRef=${add} defaults=${key === 'today' ? { due: T } : project ? { projectId: project.id } : query.tag ? { tags: [query.tag] } : {}} onAdded=${added} placeholder=${project ? `在「${titleOf(project)}」加一件事` : undefined} />
      ${x && !empty && (x.taskMinutes > 0 || x.count > 0) && html`<p class=${cx('ts-load', left < 0 && 'is-over')}>${x.taskMinutes ? html`待辦大約 <b>${fmtDuration(x.taskMinutes)}</b>` : '待辦還沒估時間'}，${x.freeMinutes > 0 ? html`日程之外還有 <b>${fmtDuration(x.freeMinutes)}</b> 可以用` : '日程已經排滿了'}${left < 0 && x.taskMinutes > 0 && html`<button type="button" onClick=${() => setSel(lighter(groups, -left))}>挑幾件改天做</button>`}</p>`}
      ${empty && key !== 'next' ? html`<${Empty} icon=${key === 'today' ? 'sun' : 'circle-dashed'} title=${key === 'today' ? '今天沒有要做的事' : key === 'someday' ? '沒有還沒排日期的事' : project ? '這個專案還沒有待辦' : '這個標籤底下沒有待辦'} text=${key === 'today' ? '想到什麼就在上面加，或從「接下來」挑一件提早做。' : undefined} action=${html`<${Btn} icon="plus" onClick=${() => add.current?.focus()}>加一件事</${Btn}>`} />` : groups.map((g) => html`<${Group} key=${g.id} g=${g} today=${key === 'today'} sel=${sel} openId=${id} fresh=${fresh} open=${open} choose=${choose} shut=${shut.has(g.id)} flip=${() => setShut((s) => { const n = new Set(s); if (n.has(g.id)) n.delete(g.id); else n.add(g.id); return n; })} solo=${groups.length === 1} />`)}
    </div>
  </${Page}>`;
}
// 排得比時間多：從最不急的挑，直到放得下
function lighter(groups, over) { const l = groups.filter((g) => !g.done).flatMap((g) => g.items).filter((t) => t.estimate && !t.dueTime).sort((a, b) => (RANK[b.priority] ?? 2) - (RANK[a.priority] ?? 2) || (b.due || '').localeCompare(a.due || '')), out = new Set(); for (const t of l) { if (over <= 0) break; out.add(t.id); over -= t.estimate; } return out; }
function Group({ g, today: isToday, sel, openId, fresh, open, choose, shut, flip, solo }) {
  const [n, mark] = useMore(g.items.length), [adding, setAdding] = useState(false), hide = g.showDate || g.id === 'late' ? (g.defaults?.projectId ? ['project'] : []) : ['date', ...(g.defaults?.projectId ? ['project'] : [])];
  if (!g.items.length && !g.always) return null; const min = g.items.reduce((s, t) => s + (isTaskOpen(t) ? t.estimate || 0 : 0), 0);
  return html`<section class=${cx('ts-g', g.tone && 'is-' + g.tone, g.day && 'is-day', !g.items.length && 'is-none')} data-zone>
    ${g.name && !(solo && !g.items.length) && html`<header>${g.done ? html`<button type="button" class="ts-g-t" aria-expanded=${!shut} onClick=${flip}><${Icon} n="caret-right" /><h2>${g.name}</h2><small>${g.items.length}</small></button>` : html`<h2>${g.color && html`<i class=${'cz-dot t-' + g.color} />`}${g.name}</h2>${g.note && html`<small>${g.note}</small>`}${g.items.length > 0 && html`<small class="ts-n">${g.items.length}</small>`}<span class="sp" />${g.day && (min > 0 || g.load?.busyMinutes > 0) && html`<span class="ts-g-l">${[g.load?.busyMinutes > 0 && `日程 ${fmtDuration(g.load.busyMinutes)}`, min > 0 && `待辦 ${fmtDuration(min)}`].filter(Boolean).join('・')}</span>`}${g.act === 'late' && html`<${Btn} size="s" kind="plain" onClick=${() => { moveTo(g.items.map((t) => t.id), today(), '過期的改到今天'); toast(`${g.items.length} 件改到今天`, { undo: true }); }}>全部改到今天</${Btn}>`}${g.defaults && !(isToday && g.defaults.due) && html`<${IconBtn} n="plus" size="s" label=${`加到「${g.name}」`} onClick=${() => setAdding(true)} />`}`}</header>`}
    ${adding && html`<${QuickAdd} defaults=${g.defaults} name=${g.name} close=${() => setAdding(false)} />`}
    ${!shut && html`<div class="ts-l" role="list" data-list=${g.id}>${g.items.slice(0, n).map((t) => html`<div key=${t.id} data-id=${t.id} class=${cx('ts-i', fresh === t.id && 'is-fresh')}><${TaskRow} t=${t} hide=${hide} on=${openId === t.id} sel=${sel} onOpen=${open} onPick=${choose} /></div>`)}${mark}</div>`}
  </section>`;
}
function QuickAdd({ defaults, name, close }) { const r = useRef(), box = useRef(); useEffect(() => { r.current?.focus(); }, []); return html`<div ref=${box} onFocusOut=${() => setTimeout(() => { if (box.current && !box.current.contains(document.activeElement) && !r.current?.value) close(); }, 80)}><${AddLine} small inputRef=${r} defaults=${defaults} placeholder=${`加到「${name}」`} /></div>`; }

// 鍵盤：↑↓ 移動、空白完成、Enter 打開、t 今天、m 明天、d 改日期、p 重要度、x 選取、n 新增、Delete 刪除
function useKeys({ root, ...rest }) {
  const o = useLatest(rest);
  useEffect(() => {
    const at = () => document.activeElement?.closest?.('[data-tid]')?.dataset.tid, el = (id) => root.current?.querySelector(`[data-tid="${id}"]`), live = () => root.current && !hasLayer() && root.current.offsetParent;
    const move = (n) => { const { ids } = o.current, i = ids.indexOf(at()), x = ids[i < 0 ? (n > 0 ? 0 : ids.length - 1) : Math.max(0, Math.min(ids.length - 1, i + n))]; el(x)?.focus(); el(x)?.scrollIntoView({ block: 'nearest' }); };
    const h = (e) => {
      if (e.defaultPrevented || e.isComposing || inField(e.target) || !live() || e.metaKey || e.ctrlKey || e.altKey) return; const { open, choose, sel, setSel, add } = o.current, id = at(), who = sel?.size ? [...sel] : id ? [id] : [], k = e.key, stop = () => e.preventDefault();
      if (k === 'ArrowDown' || k === 'j') { stop(); move(1); } else if (k === 'ArrowUp' || k === 'k') { stop(); move(-1); } else if (k === 'n') { stop(); add.current?.focus(); } else if (k === 'Escape' && sel) { stop(); setSel(null); } else if (!who.length) return;
      else if (k === 'x') { stop(); choose(id, e.shiftKey); } else if (k === 't' || k === 'm') { stop(); const d = addDays(today(), k === 'm' ? 1 : 0); moveTo(who, d); toast(`改到${fmtRelDay(d)}了`, { undo: true }); } else if (k === 'd') { stop(); menu(el(id), dateItems(who, { anchor: el(id) })); } else if (k === 'p') { stop(); menu(el(id), priItems(who, store.peek(who[0])?.priority)); } else if (k === 'e') { stop(); open(store.peek(id)); } else if (k === 'Delete' || k === 'Backspace') { stop(); drop(who); setSel(null); }
    };
    document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h);
  }, []);
}
// 選了好幾件之後能一起做的事
export function Bulk({ sel, done }) {
  const ids = [...sel], n = ids.length, act = (fn) => { fn(); done(); };
  return html`<div class="ts-bulk"><b>${n ? `選了 ${n} 件` : '點要選的待辦'}</b><span class="sp" /><${Btn} size="s" icon="check" disabled=${!n} onClick=${() => act(() => { store.tx(`完成 ${n} 件待辦`, () => ids.forEach((i) => isTaskOpen(store.peek(i)) && setTaskDone(i, true))); toast(`完成 ${n} 件`, { undo: true }); })}>完成</${Btn}><${Btn} size="s" icon="sunrise" disabled=${!n} onClick=${() => act(() => { moveTo(ids, addDays(today(), 1)); toast(`${n} 件改到明天`, { undo: true }); })}>改到明天</${Btn}><${IconBtn} n="calendar" label="改日期" disabled=${!n} onClick=${(e) => menu(e.currentTarget, dateItems(ids, { anchor: e.currentTarget }))} /><${IconBtn} n="flag" label="重要度" disabled=${!n} onClick=${(e) => menu(e.currentTarget, priItems(ids))} /><${IconBtn} n="kanban" label="放進專案" disabled=${!n} onClick=${(e) => pickProject(e.currentTarget, ids)} /><${IconBtn} n="trash" label="刪除" disabled=${!n} onClick=${() => act(() => drop(ids))} /><${Btn} size="s" kind="plain" onClick=${done}>結束選取</${Btn}></div>`;
}

// ── 完成的：照完成的日子排，上面是最近兩週每天做完幾件 ──
function Done({ open, id, tabs, end }) {
  const log = useMemo(() => { const out = []; for (const t of store.all('task', { archived: false })) { if (t.status === 'done' && t.doneAt) out.push({ t, at: t.doneAt }); for (const l of t.doneLog || []) if (t.repeat || l.at !== t.doneAt) out.push({ t, at: l.at, again: true }); } return out.sort((a, b) => b.at.localeCompare(a.at)); }, [store.all('task')]);
  const by = new Map(); for (const x of log) { const d = ymd(toDate(x.at)); by.set(d, [...(by.get(d) || []), x]); } const T = today(), days = Array.from({ length: 14 }, (_, i) => addDays(T, i - 13)), max = Math.max(1, ...days.map((d) => by.get(d)?.length || 0)), list = [...by], [n, mark] = useMore(list.length, 14), root = useRef(), week = days.slice(7).reduce((s, d) => s + (by.get(d)?.length || 0), 0);
  return html`<${Page} class="ts" title="完成的" note=${log.length ? `一共 ${log.length} 件` : undefined} end=${end} tabs=${tabs}><div ref=${root} class="ts-body">${!log.length ? html`<${Empty} icon="checks" title="還沒有完成的待辦" text="做完一件就會留在這裡，想知道自己這陣子做了什麼時可以回來看。" />` : html`<figure class="ts-days" aria-label="最近兩週每天完成幾件"><figcaption>最近七天做完 <b>${week}</b> 件</figcaption><div>${days.map((d) => { const k = by.get(d)?.length || 0; return html`<button type="button" key=${d} disabled=${!k} class=${d === T ? 'is-today' : ''} title=${`${fmtRelDay(d)}：${k} 件`} onClick=${() => root.current.querySelector(`[data-day="${d}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}><i style=${{ '--h': k / max }}>${k > 0 && html`<b>${k}</b>`}</i><span>${WEEK[weekday(d) % 7]}</span></button>`; })}</div></figure>
    ${list.slice(0, n).map(([d, l]) => html`<section class="ts-g" key=${d} data-day=${d}><header><h2>${fmtRelDay(d)}</h2><small>${l.length} 件</small></header><div class="ts-l" role="list">${l.map((x, i) => html`<div key=${x.t.id + i} class="ts-i">${x.again ? html`<div class="ts-row is-done is-log" tabindex="0" role="listitem" onClick=${() => open(x.t)}><span class="ts-log"><${Icon} n="repeat" /></span><div class="ts-tx"><b>${titleOf(x.t)}</b><small>重複的，這次做完了</small></div></div>` : html`<${TaskRow} t=${x.t} on=${id === x.t.id} onOpen=${open} hide=${['date']} />`}</div>`)}</div></section>`)}${mark}`}</div></${Page}>`;
}

// ── 全部與四象限：同一批待辦，用共用視圖看 ──
function Views({ query, open, tabs, end }) {
  const [V, setV] = useState(null), all = query.view === 'all'; useEffect(() => { let on = true; Promise.all([import('../../views/index.mjs')]).then(([m]) => on && setV(m)); return () => { on = false; }; }, []);
  const body = !V ? html`<${Skeleton} lines=${6} />` : all ? html`<${AllViews} V=${V} open=${open} />` : html`<${Matrix} V=${V} open=${open} />`;
  return html`<${Page} class=${cx('ts', !all && 'ts-mx')} wide title=${all ? '全部' : '四象限'} sub=${all ? undefined : '重要又急的先做；重要但不急的排時間做，別讓它變成急的。'} end=${end} tabs=${tabs}>${body}</${Page}>`;
}
function AllViews({ V, open }) {
  const source = V.kindSource('task'), views = settings.get('tasks.views') || [{ ...V.defaultView(source, 'table'), id: 'table', name: '表格' }, { ...V.defaultView(source, 'board', { group: 'status' }), id: 'board', name: '看板' }, { ...V.defaultView(source, 'calendar'), id: 'calendar', name: '月曆' }, { ...V.defaultView(source, 'gantt'), id: 'gantt', name: '甘特圖' }], active = settings.get('tasks.view.on', views[0].id);
  return html`<${V.ViewHost} source=${source} views=${views} activeId=${active} onViews=${(l) => settings.set('tasks.views', l)} onActive=${(i) => settings.set('tasks.view.on', i)} onOpen=${(o) => open(o)} />`;
}
const openOnly = (t) => isTaskOpen(t) && !t.parentId;
function Matrix({ V, open }) { const source = V.kindSource('task', { id: 'task-open', filter: openOnly }), [view, set] = useState(() => ({ ...V.defaultView(source, 'matrix'), id: 'mx', x: 'urgent', y: 'important', show: ['due', 'projectId'] })); return html`<${V.DataView} source=${source} view=${view} onView=${(p) => set((v) => ({ ...v, ...p }))} toolbar=${false} onOpen=${(o) => open(o)} bare />`; }

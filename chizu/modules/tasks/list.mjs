// 待辦的清單：一組一組往下排。沒有待辦的日子併成一行，點開才一天一天列。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, addDays, fmtRelDay, fmtDuration } from '../../core/time.mjs';
import { isTaskOpen, loadOn, setTaskDone } from '../../core/agenda.mjs';
import { settings } from '../../core/settings.mjs';
import { IconBtn, Btn, Icon, cx, useSort, useMore, useDrop, carrying, menu, toast, inField, hasLayer, useLatest } from '../../core/ui.mjs';
import { TaskRow, AddLine, moveTo, dateItems, priItems, pickProject, drop } from './parts.mjs';
import { groupsOf, dayGroup, lighter, filters } from './scope.mjs';

const isTask = (d) => d?.type === 'object' && d.ids.every((i) => store.peek(i)?.kind === 'task');
export const inProject = (ids, id) => { const p = store.peek(id); store.updateMany(ids, { projectId: p.id, columnId: p.columns?.[0]?.id || null }, { label: `放進「${titleOf(p)}」` }); toast(`放進「${titleOf(p)}」`, { undo: true }); };
export const toDay = (ids, d) => { moveTo(ids, d); toast(d ? `改到${fmtRelDay(d)}了` : '日期拿掉了', { undo: true }); };
const addTag = (ids, t) => { store.tx(`加上 #${t}`, () => ids.forEach((i) => store.update(i, { tags: [...new Set([...(store.peek(i).tags || []), t])] }))); toast(`加上 #${t}`, { undo: true }); };

export function ListBody({ s, id, open, fresh, sel, setSel, add, root }) {
  const sort = settings.get('tasks.sort', 'smart'), done = settings.get('tasks.done', true), groups = groupsOf(s, { sort, done }), key = [s.scope, s.project, s.tag].join(), [shown, setShown] = useState(() => new Set()), last = useRef(null), T = today();
  const flip = (k) => setShown((v) => { const n = new Set(v); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  // 展開的併行拆成一天一天；沒展開的整行算一組，拖進去再問是哪一天
  const flat = groups.flatMap((g) => (g.fold ? (shown.has(g.id) ? days(g) : [g]) : [g])), seen = flat.filter((g) => (g.fold ? false : !g.shut || shown.has(g.id))), ids = seen.flatMap((g) => g.items.map((t) => t.id));
  useSort(root, { disabled: !!sel, data: (x) => { const t = store.peek(x); return t && { type: 'object', ids: [x], title: titleOf(t), icon: 'check-circle' }; }, onSort: ({ id: x, from, to, index }) => {
    const g = flat.find((k) => k.id === to), was = flat.find((k) => k.id === from); if (!g || g.done || (g.id === 'late' && from !== to)) return;
    if (from !== to && (g.ask || g.fold)) { const el = root.current.querySelector(`[data-list="${CSS.escape(to)}"]`)?.closest('[data-zone]'); if (g.fold && g.days.length === 1) toDay([x], g.days[0]); else menu(el, g.fold ? g.days.map((d) => ({ label: dayGroup(d).name, hint: dayGroup(d).note, run: () => toDay([x], d) })) : dateItems([x], { anchor: el }), { title: '放到哪一天' }); return; }
    if (from === to && g.fixed) return toast('這一組照日期排，改日期就會換位置');
    const rest = g.items.filter((t) => t.id !== x), list = [...rest.slice(0, index).map((t) => t.id), x, ...rest.slice(index).map((t) => t.id)];
    store.tx(from === to ? '調整順序' : `搬到「${g.name}」`, () => {
      if (from !== to) { const t = store.peek(x), d = g.drop?.due; if (d) store.update(x, t.start && !t.due ? { start: d } : { due: d }); else if (g.drop) store.update(x, g.drop); if (was?.id === 'doing' && d) store.update(x, { due: d }); }
      list.forEach((k, i) => { if (store.peek(k).order !== i) store.update(k, { order: i }, { keepTime: true }); });
    });
    if (from === to && sort !== 'manual') { settings.set('tasks.sort', 'manual'); toast('改成自己排的順序了', { action: { label: '換回來', run: () => { store.undo(); settings.set('tasks.sort', sort); } } }); }
  } });
  const choose = (x, range) => { setSel((v) => { const n = new Set(v || []); if (range && last.current) { const a = ids.indexOf(last.current), b = ids.indexOf(x); if (a >= 0 && b >= 0) for (const k of ids.slice(Math.min(a, b), Math.max(a, b) + 1)) n.add(k); } else if (n.has(x)) n.delete(x); else n.add(x); last.current = x; return n.size ? n : null; }); };
  useKeys({ root, ids, open, choose, sel, setSel, add });
  const x = s.scope === 'today' && !s.project && !s.tag ? loadOn(T)[0] : null, over = x && x.taskMinutes > 0 ? x.taskMinutes - x.freeMinutes : 0;
  return html`${over > 0 && html`<p class="ts-load is-over">今天的待辦比空檔多 <b>${fmtDuration(over)}</b><button type="button" onClick=${() => setSel(lighter(groups.filter((g) => !g.done && !g.fold).flatMap((g) => g.items), over))}>挑幾件改天做</button></p>`}
    ${groups.map((g) => (g.fold ? html`<${Fold} key=${key + g.id} g=${g} on=${shown.has(g.id)} flip=${() => flip(g.id)} row=${(k, fold) => html`<${Group} key=${k.id} g=${k} sel=${sel} openId=${id} fresh=${fresh} open=${open} choose=${choose} fold=${fold} />`} />` : html`<${Group} key=${key + g.id} g=${g} sel=${sel} openId=${id} fresh=${fresh} open=${open} choose=${choose} shut=${g.shut && !shown.has(g.id)} flip=${() => flip(g.id)} solo=${groups.length === 1} />`))}
    <${Tray} root=${root} />`;
}
const days = (g) => { const load = new Map(loadOn(g.days[0], g.days.at(-1)).map((d) => [d.date, d])); return g.days.map((d) => dayGroup(d, g.items.filter((t) => (t.due || t.start) === d), load)); };

// 併起來的日子：一天的話點了直接加，好幾天的話點了才一天一天列
function Fold({ g, on, flip, row }) {
  const [adding, setAdding] = useState(false), one = g.days.length === 1, quick = one && !g.items.length, act = quick ? () => setAdding(true) : flip;
  if (on && one && !quick) return row(days(g)[0], flip);
  if (on && !one) return html`<div class="ts-run is-open"><button type="button" class="ts-run-x" aria-expanded="true" onClick=${flip}>${g.name}<${Icon} n="caret-up" title="收起來" /></button>${days(g).map((d) => row(d))}</div>`;
  return html`<section class="ts-run" data-zone><button type="button" class="ts-run-b" aria-expanded=${quick ? undefined : 'false'} onClick=${act}><b>${g.name}</b>${g.note && html`<small>${g.note}</small>`}<span>${g.say}</span>${g.busy > 0 && html`<em>日程 ${fmtDuration(g.busy)}</em>`}<${Icon} n=${quick ? 'plus' : 'caret-right'} title=${quick ? `加到「${g.name}」` : `展開「${g.name}」`} /></button><div data-list=${g.id}></div>${adding && html`<${QuickAdd} defaults=${{ due: g.days[0] }} name=${g.name} close=${() => setAdding(false)} />`}</section>`;
}
function Group({ g, sel, openId, fresh, open, choose, shut, flip, solo, fold }) {
  const [n, mark] = useMore(g.items.length), [adding, setAdding] = useState(false), hide = g.showDate || g.id === 'late' ? (g.defaults?.projectId ? ['project'] : []) : ['date', ...(g.defaults?.projectId ? ['project'] : [])];
  if (!g.items.length && !g.always) return null; const min = g.items.reduce((k, t) => k + (isTaskOpen(t) ? t.estimate || 0 : 0), 0), busy = g.load?.busyMinutes || 0;
  return html`<section class=${cx('ts-g', g.tone && 'is-' + g.tone, g.day && 'is-day', !g.items.length && 'is-none')} data-zone>
    ${g.name && !(solo && !g.items.length) && html`<header>${g.done ? html`<button type="button" class="ts-g-t" aria-expanded=${!shut} onClick=${flip}><${Icon} n="caret-right" /><h2>${g.name}</h2><small>${g.items.length}</small></button>` : html`${fold ? html`<button type="button" class="ts-g-t is-day" aria-expanded="true" onClick=${fold}><h2>${g.name}</h2></button>` : html`<h2>${g.color && html`<i class=${'cz-dot t-' + g.color} />`}${g.name}</h2>`}${g.note && html`<small>${g.note}</small>`}${g.items.length > 0 && !g.now && !g.day && g.id !== today() && html`<small class="ts-n">${g.items.length}</small>`}<span class="sp" />${(min > 0 || busy > 0) && (g.day || g.now) && html`<span class="ts-g-l">${[busy > 0 && `日程 ${fmtDuration(busy)}`, min > 0 && `待辦 ${fmtDuration(min)}`].filter(Boolean).join('・')}</span>`}${g.act === 'late' && html`<${Btn} size="s" kind="plain" onClick=${() => { moveTo(g.items.map((t) => t.id), today(), '過期的改到今天'); toast(`${g.items.length} 件改到今天`, { undo: true }); }}>全部改到今天</${Btn}>`}${g.defaults && !g.now && html`<${IconBtn} n="plus" size="s" label=${`加到「${g.name}」`} onClick=${() => setAdding(true)} />`}`}</header>`}
    ${adding && html`<${QuickAdd} defaults=${g.defaults} name=${g.name} close=${() => setAdding(false)} />`}
    ${g.now && !g.items.length && html`<p class="ts-none">今天沒有要做的事</p>`}
    ${!shut && html`<div class="ts-l" role="list" data-list=${g.id}>${g.items.slice(0, n).map((t) => html`<div key=${t.id} data-id=${t.id} class=${cx('ts-i', fresh === t.id && 'is-fresh')}><${TaskRow} t=${t} hide=${hide} on=${openId === t.id} sel=${sel} onOpen=${open} onPick=${choose} /></div>`)}${mark}</div>`}
  </section>`;
}
function QuickAdd({ defaults, name, close }) { const r = useRef(), box = useRef(); useEffect(() => { r.current?.focus(); }, []); return html`<div ref=${box} onFocusOut=${() => setTimeout(() => { if (box.current && !box.current.contains(document.activeElement) && !r.current?.value) close(); }, 80)}><${AddLine} small inputRef=${r} defaults=${defaults} placeholder=${`加到「${name}」`} /></div>`; }

// 拿著一件待辦的時候，下面才出現可以放的地方：日期、專案、標籤。平常不佔位置
function Tray({ root }) {
  if (!isTask(carrying.value)) return null; const T = today(), { projects, tags } = filters(), b = root.current?.getBoundingClientRect();
  return html`<div class="ts-tray" role="group" aria-label="放到這裡" style=${b ? { left: b.left + b.width / 2 + 'px' } : undefined}>${[['今天', T, 'sun'], ['明天', addDays(T, 1), 'sunrise'], ['未排期', null, 'calendar-x']].map(([name, d, icon]) => html`<${Slot} key=${name} icon=${icon} name=${name} run=${(ids) => toDay(ids, d)} />`)}${projects.length > 0 && html`<hr />`}${projects.slice(0, 6).map((p) => html`<${Slot} key=${p.id} color=${p.color} name=${p.name} run=${(ids) => inProject(ids, p.id)} />`)}${tags.length > 0 && html`<hr />`}${tags.slice(0, 5).map((t) => html`<${Slot} key=${'#' + t.name} name=${'#' + t.name} run=${(ids) => addTag(ids, t.name)} />`)}</div>`;
}
function Slot({ icon, color, name, run }) { const r = useRef(); useDrop(r, { accept: isTask, onDrop: (d) => run(d.ids) }); return html`<span ref=${r}>${icon && html`<${Icon} n=${icon} />`}${color && html`<i class=${'cz-dot t-' + color} />`}<b>${name}</b></span>`; }

// 鍵盤：↑↓ 移動、空白完成、Enter 打開、t 今天、m 明天、d 改日期、p 重要度、x 選取、n 新增、Delete 刪除
function useKeys({ root, ...rest }) {
  const o = useLatest(rest);
  useEffect(() => {
    const at = () => document.activeElement?.closest?.('[data-tid]')?.dataset.tid, el = (id) => root.current?.querySelector(`[data-tid="${id}"]`), live = () => root.current && !hasLayer() && root.current.offsetParent;
    const move = (n) => { const { ids } = o.current, i = ids.indexOf(at()), x = ids[i < 0 ? (n > 0 ? 0 : ids.length - 1) : Math.max(0, Math.min(ids.length - 1, i + n))]; el(x)?.focus(); el(x)?.scrollIntoView({ block: 'nearest' }); };
    const h = (e) => {
      if (e.defaultPrevented || e.isComposing || inField(e.target) || !live() || e.metaKey || e.ctrlKey || e.altKey) return; const { open, choose, sel, setSel, add } = o.current, id = at(), who = sel?.size ? [...sel] : id ? [id] : [], k = e.key, stop = () => e.preventDefault();
      if (k === 'ArrowDown' || k === 'j') { stop(); move(1); } else if (k === 'ArrowUp' || k === 'k') { stop(); move(-1); } else if (k === 'n') { stop(); add.current?.focus(); } else if (k === 'Escape' && sel) { stop(); setSel(null); } else if (!who.length) return;
      else if (k === 'x') { stop(); choose(id, e.shiftKey); } else if (k === 't' || k === 'm') { stop(); toDay(who, addDays(today(), k === 'm' ? 1 : 0)); } else if (k === 'd') { stop(); menu(el(id), dateItems(who, { anchor: el(id) })); } else if (k === 'p') { stop(); menu(el(id), priItems(who, store.peek(who[0])?.priority)); } else if (k === 'e') { stop(); open(store.peek(id)); } else if (k === 'Delete' || k === 'Backspace') { stop(); drop(who); setSel(null); }
    };
    document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h);
  }, []);
}
// 選了好幾件之後能一起做的事
export function Bulk({ sel, done }) {
  const ids = [...sel], n = ids.length, act = (fn) => { fn(); done(); };
  return html`<div class="ts-bulk"><b>${n ? `選了 ${n} 件` : '點要選的待辦'}</b><span class="sp" /><${Btn} size="s" icon="check" disabled=${!n} onClick=${() => act(() => { store.tx(`完成 ${n} 件待辦`, () => ids.forEach((i) => isTaskOpen(store.peek(i)) && setTaskDone(i, true))); toast(`完成 ${n} 件`, { undo: true }); })}>完成</${Btn}><${Btn} size="s" icon="sunrise" disabled=${!n} onClick=${() => act(() => { moveTo(ids, addDays(today(), 1)); toast(`${n} 件改到明天`, { undo: true }); })}>改到明天</${Btn}><${IconBtn} n="calendar" label="改日期" disabled=${!n} onClick=${(e) => menu(e.currentTarget, dateItems(ids, { anchor: e.currentTarget }))} /><${IconBtn} n="flag" label="重要度" disabled=${!n} onClick=${(e) => menu(e.currentTarget, priItems(ids))} /><${IconBtn} n="kanban" label="放進專案" disabled=${!n} onClick=${(e) => pickProject(e.currentTarget, ids)} /><${IconBtn} n="trash" label="刪除" disabled=${!n} onClick=${() => act(() => drop(ids))} /><${Btn} size="s" kind="plain" onClick=${done}>結束選取</${Btn}></div>`;
}

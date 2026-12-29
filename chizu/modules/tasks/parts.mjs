// 待辦的一列、輸入列、小步驟、改日期與大量操作。專案、計畫、日曆要列待辦時也用這些，長相和手勢才會一樣。
import { loadDraft as loadCalendarDraft } from '../calendar/draft-loader.mjs';
import { html, useState, useEffect, useLayoutEffect, useRef, computed } from '../../core/lib.mjs';
import { me } from '../../core/account.mjs';
import { store } from '../../core/store.mjs';
import { titleOf, runTool } from '../../core/registry.mjs';
import { today, addDays, startOfWeek, fmtRelDay, fmtDuration, weekday, WEEK } from '../../core/time.mjs';
import { setTaskDone, isTaskOpen, isLate, taskSlot } from '../../core/agenda.mjs';
import { PRIORITIES, TASK_STATUS, catName } from '../../core/kinds.mjs';
import { go } from '../../core/router.mjs';
import { Icon, IconBtn, Btn, Check, Avatar, Dot, Swipe, LineInput, cx, usePress, useSort, moveIn, useDebounced, menu, pickDate, pickObject, toast, objectMenu, isTouch, isPhone, showKey, loadCSS } from '../../core/ui.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);

// 母項 id → 子待辦。每列都要用，一次算好
export const kidsOf = computed(() => { const m = new Map(); for (const t of store.all('task')) if (t.parentId) m.set(t.parentId, [...(m.get(t.parentId) || []), t]); for (const l of m.values()) l.sort((a, b) => (a.order || 0) - (b.order || 0)); return m; });
export const PRI = { critical: { name: '重要', tone: 'strawberry' }, high: { name: '高', tone: 'caramel' }, normal: { name: '普通', tone: 'cocoa' }, low: { name: '低', tone: 'sea' } };

// ── 日期 ──
export const DAYS = () => { const T = today(), w = weekday(T); return [{ label: '今天', d: T, icon: 'sun', hint: '週' + WEEK[w % 7] }, { label: '明天', d: addDays(T, 1), icon: 'sunrise', hint: '週' + WEEK[(w + 1) % 7] }, w < 6 && { label: '這個週末', d: addDays(startOfWeek(T), 5), icon: 'sofa', hint: '週六' }, { label: '下週一', d: addDays(startOfWeek(T), 7), icon: 'calendar-range', hint: `${+addDays(startOfWeek(T), 7).slice(5, 7)}/${+addDays(startOfWeek(T), 7).slice(8)}` }].filter(Boolean); };
// 改到哪一天：有期限就改期限，只打算那天做的就改那個。一次可以改很多筆
export function moveTo(ids, d, label) { const list = [].concat(ids); store.tx(label || (d ? `改到${fmtRelDay(d)}` : '拿掉日期'), () => list.forEach((id) => { const t = store.peek(id); store.update(id, d ? (t.start && !t.due ? { start: d } : { due: d, ...(t.start && t.start > d && { start: d }) }) : { due: null, dueTime: null, start: null }); })); }
export const dateItems = (ids, { anchor, value } = {}) => [...DAYS().map((x) => ({ label: x.label, icon: x.icon, hint: x.hint, checked: value === x.d, run: () => done(ids, x.d) })), { label: '選日期…', icon: 'calendar', run: async () => { const d = await pickDate(anchor || null, value || null, { quick: false }); if (d !== undefined) done(ids, d); } }, value !== null && { label: '不設日期', icon: 'calendar-x', run: () => done(ids, null) }].filter(Boolean);
const done = (ids, d) => { moveTo(ids, d); toast(d ? `改到${fmtRelDay(d)}了` : '日期拿掉了', { undo: true }); };
export const priItems = (ids, value) => PRIORITIES.map((p) => ({ label: p.name, icon: 'flag', color: `var(--${PRI[p.id].tone})`, checked: value === p.id, run: () => store.updateMany([].concat(ids), { priority: p.id }, { label: '改重要度' }) }));
export async function pickProject(anchor, ids) { const p = await pickObject(anchor, { kinds: ['project'], title: '放進哪個專案', create: (title) => store.create('project', { title }) }); if (!p) return; store.updateMany([].concat(ids), { projectId: p.id, columnId: p.columns?.[0]?.id || null }, { label: `放進「${titleOf(p)}」` }); toast(`放進「${titleOf(p)}」`, { undo: true }); }

export function taskMenu(t, { extra = [], onSelect } = {}) {
  const open = isTaskOpen(t);
  return objectMenu(t, { hide: ['open'], extra: [
    ...extra, { label: open ? '完成' : '改回還沒做', icon: open ? 'check-circle' : 'circle', run: () => finish(t, open) },
    open && { label: '改日期', icon: 'calendar', sub: dateItems(t.id, { value: t.due || t.start || null }) }, open && { label: '重要度', icon: 'flag', sub: priItems(t.id, t.priority) },
    open && { label: '狀態', icon: 'circle-dashed', sub: TASK_STATUS.map((s) => ({ label: s.name, color: `var(--${s.color})`, checked: t.status === s.id, run: () => (s.id === 'done' ? finish(t, true) : store.update(t.id, { status: s.id, doneAt: null }, { label: '改狀態' })) })) },
    { label: '放進專案', icon: 'kanban', run: () => pickProject(null, t.id) }, open && { label: '開始專注', icon: 'timer', run: () => go('#/focus?task=' + t.id) }, onSelect && { label: '選取多個', icon: 'checks', run: onSelect }
  ].filter(Boolean) });
}
export function finish(t, on = true) { setTaskDone(t.id, on); const n = store.peek(t.id); if (on) toast(n.status === 'done' ? `完成「${titleOf(t)}」` : `這次完成了，下一次是${fmtRelDay(n.due || taskSlot(n)?.date)}`, { scene: 'done', undo: true, icon: 'check-circle' }); }

// ── 一列 ──
// hide：這個清單已經說過的事不用再說（例如今天的清單不必每列寫「今天」）
export function TaskRow({ t, hide = [], on, sel, onOpen, onPick, depth = 0, extra, drag = true }) {
  const open = isTaskOpen(t), late = isLate(t), kids = kidsOf.value.get(t.id) || [], steps = t.checklist || [], n = steps.filter((c) => c.completed).length + kids.filter((k) => !isTaskOpen(k)).length, all = steps.length + kids.length, p = !hide.includes('project') && t.projectId ? store.get(t.projectId) : null;
  const act = (e) => { if (e.target.closest('button,a')) return; if (sel || e.metaKey || e.ctrlKey || e.shiftKey) onPick?.(t.id, e.shiftKey); else onOpen?.(t); }, press = usePress((at) => menu(at, taskMenu(t, { extra: extra?.(t), onSelect: onPick && (() => onPick(t.id)) }), { title: titleOf(t) }), act);
  const slot = open && taskSlot(t), compact = hide.includes('date') && !late;
  const day = open && (compact ? (t.dueTime || '') : t.due ? `${fmtRelDay(t.due)}${t.dueTime ? ' ' + t.dueTime : ''}` : !slot && t.start ? `${fmtRelDay(t.start)}做` : '');
  const planned = slot && (slot.date !== t.due || slot.time !== t.dueTime) &&
    (slot.last !== slot.date ? fmtRelDay(slot.date) + ' ' + slot.time + ' – ' + fmtRelDay(slot.endDate) + ' ' + slot.endTime
      : compact && !t.due ? slot.time : fmtRelDay(slot.date) + ' ' + slot.time);
  const pr = open && (t.priority === 'critical' || t.priority === 'high');
  const bits = [planned && html`<span key="plan" class="ts-due" title="排進日曆"><${Icon} n="calendar-plus" />${planned}</span>`, day && html`<span key="d" class=${cx('ts-due', late && 'is-late')}><${Icon} n=${late ? 'clock-alert' : t.dueTime ? 'clock' : 'calendar-blank'} />${day}</span>`, t.repeat && html`<span key="r" title="重複的待辦"><${Icon} n="repeat" />${hide.includes('repeat') ? '' : '重複'}</span>`, all > 0 && html`<span key="s"><${Icon} n="list-checks" />${n}/${all}</span>`, p && html`<span key="p" class="ts-prj"><${Dot} tone=${p.color ? undefined : 'caramel'} color=${p.color} />${titleOf(p)}</span>`, t.status === 'waiting' && html`<span key="w" class="ts-wait"><${Icon} n="hourglass" />等${typeof t.assignee === 'string' && t.assignee ? titleOf(store.peek(t.assignee)) || t.assignee : '別人'}</span>`, ...(hide.includes('tags') ? [] : (t.tags || []).slice(0, 3).map((x) => html`<span key=${'#' + x} class="ts-tag">#${x}</span>`)), t.note && html`<${Icon} key="n" n="align-left" title="有備註" />`].filter(Boolean);
  const row = html`<div class=${cx('ts-row', !open && 'is-done', on && 'is-on', sel?.has(t.id) && 'is-sel', t.status === 'doing' && 'is-doing')} data-tid=${t.id} tabindex="0" role="listitem" style=${depth ? { '--d': depth } : undefined} ...${press} onKeyDown=${(e) => { if (e.target !== e.currentTarget) return; if (e.key === 'Enter') { e.preventDefault(); onOpen?.(t); } else if (e.key === ' ') { e.preventDefault(); finish(t, open); } }}>
    ${sel ? html`<${Check} on=${sel.has(t.id)} label=${`選取「${titleOf(t)}」`} onChange=${() => onPick(t.id)} class="ts-pick" />` : html`<${Check} on=${!open} half=${open && n > 0} tone=${pr ? PRI[t.priority].tone : undefined} label=${`${open ? '完成' : '改回還沒做'}「${titleOf(t)}」`} onChange=${(v) => finish(t, v)} />`}
    <div class="ts-tx"><b>${titleOf(t)}</b>${bits.length > 0 && html`<small>${bits}</small>`}</div>
    <div class="ts-end">${pr && html`<${Icon} n="flag" class=${'t-' + PRI[t.priority].tone} title=${PRI[t.priority].name + '重要度'} />`}${open && t.estimate ? html`<span class="ts-est">${fmtDuration(t.estimate)}</span>` : null}${t.assignee && store.peek(t.assignee) && html`<${Avatar} name=${titleOf(store.peek(t.assignee))} size=${22} />`}</div>
    ${!sel && open && !isTouch.value && html`<div class="ts-hov"><${IconBtn} n="sunrise" size="s" label="改到明天" onClick=${() => done(t.id, addDays(today(), 1))} /><${IconBtn} n="calendar" size="s" label="改日期" onClick=${(e) => menu(e.currentTarget, dateItems(t.id, { value: t.due || t.start || null, anchor: e.currentTarget }))} /><${IconBtn} n="dots-three" size="s" label="更多" onClick=${(e) => menu(e.currentTarget, taskMenu(t, { extra: extra?.(t), onSelect: onPick && (() => onPick(t.id)) }), { title: titleOf(t) })} /></div>`}
  </div>`;
  return html`<${Swipe} disabled=${!!sel || !drag} right=${{ icon: open ? 'check' : 'arrow-counter-clockwise', label: open ? '完成' : '還沒做', tone: 'matcha', run: () => finish(t, open) }} left=${open ? [{ icon: 'sunrise', label: '明天', tone: 'cheese', run: () => done(t.id, addDays(today(), 1)) }, { icon: 'calendar', label: '日期', run: () => menu(null, dateItems(t.id, { value: t.due || t.start || null }), { title: '改到哪一天' }) }, { icon: 'trash', label: '刪除', tone: 'red', run: () => drop([t.id]) }] : [{ icon: 'trash', label: '刪除', tone: 'red', run: () => drop([t.id]) }]}>${row}</${Swipe}>`;
}
export function drop(ids) { const kids = (id) => (kidsOf.peek().get(id) || []).flatMap((k) => [k.id, ...kids(k.id)]), all = [...new Set(ids.flatMap((id) => [id, ...kids(id)]))]; store.remove(all, { label: `刪除 ${all.length} 件待辦` }); toast(all.length > 1 ? `${all.length} 件移到垃圾桶` : `「${titleOf(store.peek(all[0]))}」移到垃圾桶`, { undo: true, icon: 'trash' }); }

// ── 加一件 ──
// 打字的時候就把讀到的時間、重複、標籤列在下面，看懂錯了可以改成照原文
export function AddLine({ defaults = {}, placeholder = '加一件事，例如：週五下午三點前交報告 #專題', inputRef, onAdded, small }) {
  const [text, set] = useState(''), [r, setR] = useState(null), [raw, setRaw] = useState(false), [as, setAs] = useState(null), [busy, setBusy] = useState(false), own = useRef(), ref = inputRef || own, n = useRef(0), D = useRef(null);
  const owner = me.value.id, saving = useRef(null), [failed, fail] = useState(false);
  const context = defaults.due ? { date: defaults.due } : undefined;
  useLayoutEffect(() => () => { n.current++; saving.current?.abort(); }, [owner]);
  const edit = value => {
    n.current++;
    saving.current?.abort();
    set(value);
    setR(null);
    fail(false);
  };
  const think = useDebounced(async t => {
    const id = ++n.current;
    if (!t.trim()) return;
    try {
      D.current ||= await loadCalendarDraft();
      if (id === n.current) setR(D.current.readQuick(t.trim(), context, raw ? 'raw' : undefined));
    } catch {
      if (id === n.current) fail(true);
    }
  }, 90);
  useEffect(() => { think(text); if (!text) { setRaw(false); setAs(null); } }, [text, defaults.due, raw]);
  const add = async () => {
    const t = text.trim();
    if (!t || busy || saving.current) return;
    const ctl = saving.current = new AbortController();
    const valid = () => !ctl.signal.aborted && owner === me.peek().id && ref.current?.isConnected && ref.current.value === text;
    setBusy(true);
    try {
      D.current ||= await loadCalendarDraft();
      if (!valid()) return;
      fail(false);
      const parsed = !raw && D.current.readQuick(t,context);
      const kind = as === 'event' && parsed?.items?.[0]?.kind === 'event' ? 'event' : 'task';
      const { items, reason } = D.current.readQuick(t, context, raw ? 'raw' : kind);
      if (reason) throw Error(reason);
      const prepare = ({ args }) => ({ args: {
        ...defaults, ...args, tags:[...new Set([...(defaults.tags || []), ...(args.tags || [])])]
      } });
      const review = items.length > 1 || items.some(item => item.ask?.length);
      let receipt;
      if (review) {
        const { reviewSchedule } = await import('../../shell/schedule-review.mjs');
        if (!valid()) return;
        receipt = await reviewSchedule({ items, kind, prepare, active: { owner, signal:ctl.signal } });
        if (!receipt) return;
      } else {
        receipt = await runTool('create_' + kind, prepare(items[0]).args, { source:'user', signal:ctl.signal });
      }
      if (!valid()) return;
      n.current++;
      set(''); setR(null);
      if (review) toast(receipt.message, { undo:receipt.undo, icon:'check-circle' });
      onAdded?.(review ? null : store.peek(receipt.ids?.[0]), receipt);
    } catch (e) {
      if (valid()) toast(D.current ? e.message : '時間辨識沒有載入，請再試一次。', { tone: 'bad' });
    } finally {
      if (saving.current === ctl) { saving.current = null; setBusy(false); }
      if (valid()) ref.current.focus();
    }
  };
  const it = !raw && r?.items[0], chips = it ? readChips(it, as === 'event') : [], tags = !raw && r?.tags || [];
  const escape = e => {
    if (text) { e.stopPropagation(); edit(''); }
    else e.currentTarget.blur();
  };
  return html`<div class=${cx('ts-add', text && 'is-open', small && 'is-small')}>
    <label><${Icon} n="plus" />
      <${LineInput} plain inputRef=${ref} value=${text} placeholder=${placeholder} aria-label="加一件待辦"
        enterkeyhint="done" onInput=${edit} onEnter=${add} onEscape=${escape} />
      ${text && html`<${Btn} size="s" kind="primary" busy=${busy} disabled=${!!r?.reason} onClick=${add} title=${showKey('enter')}>
        ${r?.items.length > 1 ? `預覽 ${r.items.length} 項` : it?.ask?.length ? '預覽' : '加入'}
      </${Btn}>`}
    </label>
    ${r?.reason && html`<p class="ts-read" role="status">${r.reason}</p>`}
    ${failed && !raw && html`<small class="cz-dim" role="status">無法辨識時間，按「加入」可重試。</small>`}
    ${(chips.length > 0 || tags.length > 0 || raw || r?.items.length > 1) && html`<div class="ts-read">${!raw && r?.items.length > 1 && html`<span>第一項</span>`}${chips.map((c) => html`<span key=${c.icon + c.text}><${Icon} n=${c.icon} />${c.text}</span>`)}${tags.map((t) => html`<span key=${t}>#${t}</span>`)}${it?.kind === 'event' && html`<button type="button" class="ts-as" onClick=${() => setAs(as === 'event' ? null : 'event')}><${Icon} n=${as === 'event' ? 'check-circle' : 'calendar-plus'} />${as === 'event' ? '改放待辦' : '改放日程'}</button>`}<button type="button" class="ts-raw" onClick=${() => { setRaw(!raw); ref.current?.focus(); }}>${raw ? '幫我讀出時間' : '照原文就好'}</button></div>`}
  </div>`;
}
let describe = null;
function readChips(it, event) {
  const a = it.args, due = a.due || a.date, time = a.dueTime || a.start; if (!describe && (a.repeat || a.recurrence)) import('../../cal/rule.mjs').then((m) => { describe = m.describe; });
  const rule = a.repeat || a.recurrence; return [due && { icon: 'calendar-blank', text: fmtRelDay(due) }, time && { icon: 'clock', text: time + (event && a.end ? '–' + a.end : '') }, rule && { icon: 'repeat', text: describe?.(rule) || '重複' }, (a.estimate || a.durationMin) && { icon: 'hourglass', text: fmtDuration(a.estimate || a.durationMin) }, a.priority && a.priority !== 'normal' && { icon: 'flag', text: PRI[a.priority].name + '重要度' }, a.reminders?.length && { icon: 'bell-simple', text: '會提醒' }, a.location && { icon: 'map-pin', text: a.location }, a.people?.length && { icon: 'user', text: a.people.join('、') }, a.category && a.category !== 'other' && { icon: 'tag', text: catName(a.category) }].filter(Boolean);
}

// ── 小步驟 ──
// Enter 加下一個、空的按倒退鍵就拿掉、貼上很多行會變成很多個
export function Steps({ value = [], onChange, placeholder = '加一個小步驟', label = '小步驟' }) {
  const r = useRef(), want = useRef(null), [t, set] = useState(''), focus = (i) => { want.current = i; }, at = (i, p, merge) => onChange(value.map((c, k) => (k === i ? { ...c, ...p } : c)), merge);
  // 畫好的同時就把游標移過去，打字快的人按完 Enter 接著打才不會打到上一行
  useLayoutEffect(() => { const i = want.current; if (i === null) return; const el = r.current.querySelectorAll('textarea')[i]; want.current = null; if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } });
  useSort(r, { handle: '.ts-grip', onSort: ({ id, index }) => { const l = value.map((c, i) => ({ c, id: String(i) })); onChange(moveIn(l, id, index).map((x) => x.c)); } });
  const add = (text) => { const l = text.split(/\n+/).map((s) => s.replace(/^\s*(?:[-*•]|\d+[.)、]|\[[ x]?\])\s*/i, '').trim()).filter(Boolean); if (l.length) onChange([...value, ...l.map((title) => ({ title, completed: false }))]); set(''); };
  return html`<div class="ts-steps" ref=${r} data-list="steps" role="group" aria-label=${label}>${value.map((c, i) => html`<div key=${i} data-id=${i} class=${cx('ts-step', c.completed && 'is-done')}><${Check} size="s" on=${c.completed} label=${c.title} onChange=${(v) => at(i, { completed: v })} /><${Grow} value=${c.title} label="步驟" onInput=${(v) => at(i, { title: v }, 'step' + i)} onEnter=${() => { onChange([...value.slice(0, i + 1), { title: '', completed: false }, ...value.slice(i + 1)]); focus(i + 1); }} onBack=${() => { onChange(value.filter((_, k) => k !== i)); focus(Math.max(0, i - 1)); }} onBlur=${() => { if (!c.title.trim()) onChange(value.filter((_, k) => k !== i)); }} /><button type="button" class="ts-grip" aria-label="拖曳排序，或用方向鍵上下移動" onKeyDown=${(e) => { const d = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!d || !value[i + d]) return; e.preventDefault(); const l = value.slice(); [l[i], l[i + d]] = [l[i + d], l[i]]; onChange(l); requestAnimationFrame(() => r.current?.querySelectorAll('.ts-grip')[i + d]?.focus()); }}><${Icon} n="dots-six-vertical" /></button><${IconBtn} n="x" size="s" label=${`拿掉「${c.title}」`} onClick=${() => onChange(value.filter((_, k) => k !== i))} /></div>`)}
    <label class="ts-step is-new" data-nodrag><${Icon} n="plus" /><input value=${t} placeholder=${placeholder} aria-label=${placeholder} enterkeyhint="next" onInput=${(e) => set(e.target.value)} onPaste=${(e) => { const s = e.clipboardData?.getData('text/plain') || ''; if (s.includes('\n')) { e.preventDefault(); add(t + s); } }} onKeyDown=${(e) => { if (e.isComposing || e.keyCode === 229) return; if (e.key === 'Enter' && t.trim()) { e.preventDefault(); add(t); } }} onBlur=${() => t.trim() && add(t)} /></label></div>`;
}
// 跟著內容長高、看起來像一般文字的輸入
export function Grow({ value = '', onInput, onEnter, onBack, onBlur, label, placeholder, class: c, inputRef, auto }) {
  const own = useRef(), ref = inputRef || own;
  function fit() {
    const el = ref.current;
    if (!el || !el.isConnected) return;
    el.style.height = 'auto';
    el.style.height = el.scrollHeight + 'px';
  }
  useLayoutEffect(fit, [value]);
  useEffect(() => {
    // 自己設定的高度也會觸發 ResizeObserver。只在可用寬度改變時排程重測，
    // 避免 WebKit 的雙欄標題在同一次尺寸回報裡反覆寫入高度。
    let width, frame = 0;
    const ro = new ResizeObserver(([entry]) => {
      const w = entry.contentRect.width;
      if (w === width) return;
      width = w;
      if (w && !frame) frame = requestAnimationFrame(() => { frame = 0; fit(); });
    });
    ro.observe(ref.current);
    const timer = auto && setTimeout(() => ref.current?.focus(), isPhone.peek() ? 60 : 0);
    return () => {
      ro.disconnect();
      if (frame) cancelAnimationFrame(frame);
      if (auto) clearTimeout(timer);
    };
  }, []);
  return html`<textarea ref=${ref} class=${cx('ts-grow', c)} rows="1" value=${value} placeholder=${placeholder} aria-label=${label} onInput=${(e) => { const v = e.target.value.replace(/\n/g, ' '); onInput(v); }} onBlur=${onBlur} onKeyDown=${(e) => { if (e.isComposing || e.keyCode === 229) return; if (e.key === 'Enter') { e.preventDefault(); if (onEnter) onEnter(); else e.target.blur(); } else if (e.key === 'Backspace' && !value && onBack) { e.preventDefault(); onBack(); } }} />`;
}

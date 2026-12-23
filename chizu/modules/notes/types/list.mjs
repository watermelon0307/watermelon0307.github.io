// 清單：大大的勾選格，做完的沉到下面。內容就是核取方塊與小標題，換成普通筆記還是一份清單。
import { html, useState, useRef, useEffect } from '../../../core/lib.mjs';
import { Icon, Btn, Check, menu, toast, useSort, moveIn, cx } from '../../../core/ui.mjs';
import { store } from '../../../core/store.mjs';
import { fmtRelDay, today } from '../../../core/time.mjs';
import { setTaskDone } from '../../../core/agenda.mjs';
import { Inline } from '../../../editor/index.mjs';
import { newBlock } from '../../../fmt/blocks.mjs';
import { useGroups, Text, blank, orEmpty } from './kit.mjs';

const isItem = (b) => b.type === 'checkbox' || b.type === 'heading';
const strip = (l) => l.trim().replace(/^(?:[-*+•・]\s+(?:\[[ xX]\]\s*)?|\d+[.)、]\s*|\[[ xX]?\]\s*)/, '');

export default function List({ note, save, apiRef, readOnly }) {
  const [of, put] = useGroups(note, save, ['item', 'text'], (b) => (isItem(b) ? 'item' : 'text')), items = of('item'), rest = of('text'), box = useRef(), add = useRef(), notes = useRef(null);
  const [edit, setEdit] = useState(null), [showDone, setShow] = useState(false), [words, setWords] = useState(false);
  const open = items.filter((b) => !b.checked), done = items.filter((b) => b.type === 'checkbox' && b.checked), total = items.filter((b) => b.type === 'checkbox').length;
  const set = (next, label, merge) => put('item', next, { label, merge }), patch = (id, p, label, merge) => set(items.map((b) => (b.id === id ? { ...b, ...p } : b)), label, merge);
  const tick = (b, checked) => { store.tx(checked ? '勾掉一項' : '重新打開', () => { patch(b.id, { checked }, checked ? '勾掉一項' : '重新打開'); if (b.taskId && store.peek(b.taskId)) setTaskDone(b.taskId, checked); }); };
  const insert = (after, lines, focus) => { const made = lines.map((content) => newBlock('checkbox', { content })), i = after ? items.findIndex((b) => b.id === after) + 1 : lastOpen(items); set([...items.slice(0, i), ...made, ...items.slice(i)], '加一項'); if (focus) setEdit(made[0].id); };
  const drop = (b, back) => { const i = open.indexOf(b); set(items.filter((x) => x !== b), '拿掉一項'); setEdit(back && i > 0 ? open[i - 1].id : null); };
  // 完成的留在原本的位置，只排還沒做的：先把還沒做的位置填回新的順序
  const reorder = (id, index) => { const next = moveIn(open, id, index); let i = 0; set(items.map((b) => (b.checked ? b : next[i++])), '換順序'); };
  useSort(box, { handle: '.ntty-grip', onSort: ({ id, index }) => reorder(id, index) });
  useEffect(() => { apiRef.current = { focus: () => add.current?.focus(), scrollTo: (id) => box.current?.querySelector(`[data-id="${id}"]`)?.scrollIntoView({ block: 'center' }) }; return () => { apiRef.current = null; }; }, []);
  const more = (b) => (e) => { const i = open.indexOf(b); menu(e.currentTarget, [
    { label: '往上', icon: 'arrow-up', disabled: i <= 0, run: () => reorder(b.id, i - 1) }, { label: '往下', icon: 'arrow-down', disabled: i < 0 || i >= open.length - 1, run: () => reorder(b.id, i + 1) },
    b.type === 'checkbox' && { label: b.indent ? '退回一層' : '放到上一項底下', icon: b.indent ? 'indent-decrease' : 'indent-increase', disabled: i <= 0 && !b.indent, run: () => patch(b.id, { indent: b.indent ? 0 : 1 }, '縮排') }, '-',
    { label: b.type === 'heading' ? '變成一項' : '變成分組標題', icon: 'heading', run: () => patch(b.id, b.type === 'heading' ? { type: 'checkbox', level: undefined, checked: false } : { type: 'heading', level: 3, checked: undefined }, '換種類') }, '-',
    { label: '拿掉', icon: 'trash-2', danger: true, run: () => { drop(b); toast('拿掉了', { undo: true }); } }].filter(Boolean)); };
  const row = (b) => html`<${Line} key=${b.id} ...${{ b, readOnly }} editing=${edit === b.id} onEdit=${(on) => setEdit(on ? b.id : (v) => (v === b.id ? null : v))} onTick=${(v) => tick(b, v)} onText=${(content) => patch(b.id, { content }, '打字', 'li' + b.id)} onNext=${() => insert(b.id, [''], true)} onDrop=${() => drop(b, true)} onMore=${more(b)} />`;
  return html`<div class="ntty-list">
    ${total > 0 && html`<p class="ntty-count"><b>${open.filter((b) => b.type === 'checkbox').length}</b> 項還沒做${done.length > 0 && html`<span>・完成 ${done.length}</span>`}<i style=${{ '--p': done.length / total }} /></p>`}
    <ul ref=${box} data-list="open">${open.map(row)}</ul>
    ${!readOnly && html`<${Add} inputRef=${add} empty=${!total} onAdd=${(lines) => insert(null, lines)} />`}
    ${done.length > 0 && html`<section class="ntty-done"><button type="button" class="ntty-fold" aria-expanded=${showDone} onClick=${() => setShow(!showDone)}><${Icon} n="chevron-right" />完成的<span>${done.length}</span></button>${showDone && html`<ul>${done.map(row)}</ul>${!readOnly && html`<div class="ntty-acts"><${Btn} size="s" kind="plain" icon="rotate-ccw" onClick=${() => { set(items.map((b) => (b.checked ? { ...b, checked: false } : b)), '全部重來'); toast('全部拿掉勾選，可以再用一次', { undo: true }); }}>全部重來</${Btn}><${Btn} size="s" kind="plain" icon="trash-2" onClick=${() => { set(items.filter((b) => !b.checked), '清掉完成的'); toast(`清掉 ${done.length} 項`, { undo: true }); }}>清掉完成的</${Btn}></div>`}`}</section>`}
    ${rest.some((b) => !blank(b)) || words ? html`<div class="ntty-more"><${Text} note=${note} blocks=${orEmpty(rest)} readOnly=${readOnly} apiRef=${notes} placeholder="備註" onChange=${(l, i) => put('text', l, i)} /></div>` : !readOnly && html`<button type="button" class="ntty-quiet" onClick=${() => { setWords(true); setTimeout(() => notes.current?.focus(), 80); }}><${Icon} n="text" />加備註</button>`}</div>`;
}
const lastOpen = (items) => { for (let i = items.length - 1; i >= 0; i--) if (!items[i].checked) return i + 1; return 0; };

function Line({ b, editing, readOnly, onEdit, onTick, onText, onNext, onDrop, onMore }) {
  const ta = useRef(), head = b.type === 'heading', t = b.taskId && store.get(b.taskId), due = t?.due || b.due;
  useEffect(() => { const el = ta.current; if (!editing || !el) return; el.focus(); el.setSelectionRange(el.value.length, el.value.length); }, [editing]);
  useEffect(() => { const el = ta.current; if (el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; } }, [editing, b.content]);
  const key = (e) => { if (e.isComposing) return; if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (e.target.value.trim()) onNext(); else onEdit(false); } else if (e.key === 'Backspace' && !e.target.value) { e.preventDefault(); onDrop(); } else if (e.key === 'Escape') { e.stopPropagation(); onEdit(false); } };
  return html`<li data-id=${b.id} class=${cx(head && 'is-head', b.checked && 'is-done')} style=${b.indent ? { '--in': b.indent } : undefined}>
    ${!head && html`<${Check} on=${!!b.checked} size="l" disabled=${readOnly} onChange=${onTick} />`}
    ${editing && !readOnly ? html`<textarea ref=${ta} rows="1" value=${b.content || ''} aria-label=${head ? '分組標題' : '這一項'} onInput=${(e) => onText(e.target.value.replace(/\n/g, ' '))} onKeyDown=${key} onBlur=${() => { onEdit(false); if (!b.content?.trim()) onDrop(); }} />`
      : html`<div class="ntty-li-t" role=${readOnly ? undefined : 'button'} tabindex=${readOnly ? undefined : 0} onClick=${(e) => !readOnly && !e.target.closest('a') && onEdit(true)} onKeyDown=${(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) { e.preventDefault(); onEdit(true); } }}><${Inline} content=${b.content || ''} />${due && !b.checked && html`<small class=${due < today() ? 'is-late' : ''}>${fmtRelDay(due)}</small>`}</div>`}
    ${!readOnly && html`<button type="button" class="ntty-grip" aria-label="拖著換順序，點一下有更多" onClick=${onMore}><${Icon} n="grip-vertical" /></button>`}</li>`;
}
/** 一直在最下面的那一格：打完按 Enter 接著打下一項；貼上好幾行會變成好幾項 */
function Add({ inputRef, onAdd, empty }) {
  const [v, set] = useState(''), go = () => { if (!v.trim()) return; onAdd([v.trim()]); set(''); };
  const paste = (e) => { const lines = e.clipboardData.getData('text/plain').split(/\r?\n/).map(strip).filter(Boolean); if (lines.length < 2) return; e.preventDefault(); onAdd(lines); };
  return html`<label class="ntty-add"><${Icon} n="plus" /><input ref=${inputRef} value=${v} placeholder=${empty ? '第一項要做什麼' : '再加一項'} aria-label="加一項" enterkeyhint="enter" onInput=${(e) => set(e.target.value)} onPaste=${paste} onKeyDown=${(e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); go(); } }} onBlur=${go} /></label>`;
}

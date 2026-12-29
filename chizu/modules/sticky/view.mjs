// 便利貼。#/sticky 隨手貼、#/sticky/牆的id　?at=便利貼id 打開那一張。兩種擺法：排好（一格一格）、自由貼（畫布）
import { html, useState, useRef, useEffect, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { fmtRelDay } from '../../core/time.mjs';
import { Page, Seg, Icon, IconBtn, Btn, Check, Empty, DateField, sheet, menu, prompt, toast, usePress, copyText, cx, isPhone } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import { useTiles } from '../apps/drag.mjs';
import * as D from './data.mjs';

const VIEWS = [{ v: 'grid', title: '排好', icon: 'layout-grid' }, { v: 'free', title: '自由貼', icon: 'move' }];
const safe = async (fn) => { try { return await fn(); } catch (e) { toast(e.message, { tone: 'bad' }); return null; } };
const turn = (id, to) => safe(async () => { const r = await D.turn(id, to); toast({ task: '變成待辦了', event: '排進日程了', note: '存成筆記了' }[to], { undo: r.undoId || true, icon: 'check-circle' }); return r; });
const drop = (ids) => { D.peel(ids); toast([].concat(ids).length > 1 ? `撕掉 ${ids.length} 張` : '撕掉了', { undo: true, icon: 'trash' }); };

export const Dots = ({ value, onPick }) => html`<div class="cvp-dots" role="radiogroup" aria-label="紙的顏色">${D.PAPERS.map(([id, name, tone]) => html`<button type="button" role="radio" key=${id} aria-checked=${value === id} aria-label=${name} title=${name} class=${cx(value === id && 'is-on')} onClick=${() => onPick(id)}><i style=${{ background: id === 'white' ? 'var(--surface)' : `var(--${tone}-soft)` }} /></button>`)}</div>`;
export function menuFor(o, open) {
  const other = [{ id: null, name: '隨手貼' }, ...D.walls().map((w) => ({ id: w.id, name: w.title || '沒有名稱' }))].filter((w) => w.id !== (o.wallId || null));
  return [open && { label: '打開', icon: 'square-pen', run: () => open(o.id) }, { label: o.pinned ? '取消釘選' : '釘在最前面', icon: 'pin', run: () => D.pin(o.id) }, { label: '顏色', icon: 'palette', sub: D.PAPERS.map(([id, name, tone]) => ({ label: name, color: id === 'white' ? 'var(--surface)' : `var(--${tone})`, checked: o.style === id, run: () => D.paint(o.id, id) })) }, '-',
    { label: '變成待辦', icon: 'check-circle', run: () => turn(o.id, 'task') }, { label: '排進日程', icon: 'calendar-plus', run: () => turn(o.id, 'event') }, { label: '存成筆記', icon: 'note', run: () => turn(o.id, 'note') }, '-',
    { label: '貼到別面牆', icon: 'sticker', sub: [...other.map((w) => ({ label: w.name, run: () => { D.moveTo(o.id, w.id); toast(`貼到「${w.name}」`, { undo: true }); } })), other.length > 0 && '-', { label: '新的一面牆', icon: 'plus', run: async () => { const t = await prompt({ title: '新的一面牆', placeholder: '例如：旅行、靈感' }); if (t?.trim()) D.moveTo(o.id, D.addWall(t.trim()).id); } }].filter(Boolean) },
    { label: '複製文字', icon: 'copy', run: async () => { if (await copyText(o.content)) toast('已複製'); } }, { label: '撕掉', icon: 'trash', danger: true, run: () => drop(o.id) }].filter(Boolean);
}

// ── 打開一張 ──
let shown = null;
export function openSticky(id, { fresh } = {}) {
  if (shown === id) return; shown = id;
  sheet(({ close }) => html`<${Paper} id=${id} close=${close} fresh=${fresh} />`, { title: '便利貼', size: 's' }).done.then(() => { shown = null; const o = store.peek(id); if (o && !o.deletedAt && D.boxes(o.content) !== o.content) D.write(id, D.boxes(o.content)); if (fresh && o && !o.deletedAt && !o.content.trim()) store.remove([id], { label: '空白的不留' }); });
}
function Paper({ id, close, fresh }) {
  const o = store.get(id), r = useRef(); useEffect(() => { const t = setTimeout(() => { const el = r.current; if (el && (fresh || !isPhone.peek())) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, isPhone.peek() ? 260 : 60); return () => clearTimeout(t); }, []);
  if (!o || o.deletedAt) return null; const go = async (to) => { if (await turn(id, to)) close(); };
  const caret = (n) => setTimeout(() => { r.current?.focus(); r.current?.setSelectionRange(n, n); }), lineAt = (el) => el.value.lastIndexOf('\n', el.selectionStart - 1) + 1, BOX = /^\s*(?:\[[ x]?\]|[☐☑])\s*/i;
  const box = () => { const el = r.current, a = lineAt(el), at = el.selectionStart, has = BOX.exec(el.value.slice(a)); D.write(id, has ? el.value.slice(0, a) + el.value.slice(a + has[0].length) : `${el.value.slice(0, a)}☐ ${el.value.slice(a)}`); caret(has ? Math.max(a, at - has[0].length) : at + 2); };
  // 在可以勾的那一行按 Enter，下一行也給一個框；空的框再按一次就拿掉
  const key = (e) => { const el = e.currentTarget; if (e.key !== 'Enter' || e.isComposing) return; if (e.metaKey || e.ctrlKey) { e.preventDefault(); close(); return; } const a = lineAt(el), at = el.selectionStart, line = el.value.slice(a, at), m = BOX.exec(line); if (!m || e.shiftKey) return; e.preventDefault(); if (line.length > m[0].length) { D.write(id, `${el.value.slice(0, at)}\n☐ ${el.value.slice(at)}`); caret(at + 3); } else { D.write(id, el.value.slice(0, a) + el.value.slice(at)); caret(a); } };
  return html`<div class="sk-paper"><textarea ref=${r} class=${'sk-c-' + o.style} value=${o.content} placeholder="寫點什麼" aria-label="便利貼的內容" onInput=${(e) => D.write(id, e.target.value)} onKeyDown=${key} />
    <div class="sk-row"><${Dots} value=${o.style} onPick=${(v) => D.paint(id, v)} /><span class="sp" /><${IconBtn} n="list-checks" label="可以勾的一行" onClick=${box} /></div>
    <div class="sk-row"><${DateField} size="s" value=${o.due} placeholder="記得的日子" onChange=${(due) => store.update(id, { due }, { label: '改日子' })} /><span class="sp" /><${IconBtn} n="check-circle" label="變成待辦" onClick=${() => go('task')} /><${IconBtn} n="calendar-plus" label="排進日程" onClick=${() => go('event')} /><${IconBtn} n="note" label="存成筆記" onClick=${() => go('note')} /><${IconBtn} n="ellipsis" label="更多" onClick=${(e) => menu(e.currentTarget, menuFor(o))} /></div></div>`;
}

// ── 排好：一格一張 ──
export const Note = ({ o, open, mini }) => {
  const press = usePress((at) => menu(at, menuFor(o, open), { title: D.headOf(o) })), l = D.linesOf(o), n = (o.content || '').length;
  return html`<article class=${cx('sk-n sk-c-' + o.style, n < 14 && !l.some((x) => x.box) ? 'is-big' : n > 90 && 'is-small', mini && 'is-mini')} data-app=${o.id} tabindex="0" aria-label=${D.headOf(o)} ...${press} onClick=${(e) => { if (!e.target.closest('button,input,label,a')) open(o.id); }} onKeyDown=${(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(o.id); } if (e.target === e.currentTarget && /^(Delete|Backspace)$/.test(e.key)) drop(o.id); }}>
    <div class="sk-t">${o.content?.trim() ? l.map((x) => (x.box ? html`<div class=${cx('sk-k', x.on && 'is-on')} key=${x.i}><${Check} size="s" on=${x.on} label=${x.text || '這一行'} onChange=${() => D.tick(o.id, x.i)} /><span>${x.text}</span></div>` : html`<p key=${x.i}>${x.text || ' '}</p>`)) : html`<p class="sk-e">空白</p>`}</div>
    ${(o.due || o.pinned) && html`<footer>${o.due && html`<span class=${cx(D.late(o) && 'is-late')}><${Icon} n="calendar-blank" />${fmtRelDay(o.due)}</span>`}${o.pinned && html`<${Icon} n="pin" title="釘選" />`}</footer>`}</article>`;
};
function Grid({ wall, open }) {
  const l = D.onWall(wall);
  if (!l.length) return html`<${Empty} icon="sticky-note" title="牆上還沒有便利貼" text="想到什麼就貼一張，之後可以變成待辦或筆記。" action=${html`<${Btn} kind="primary" icon="plus" onClick=${() => open(D.stick('', { wallId: wall }).id, { fresh: true })}>貼一張</${Btn}>`} />`;
  return html`<${Notes} wall=${wall} l=${l} open=${open} />`;
}
// 自己一個元件：牆本來是空的，貼上第一張時才掛得上拖曳
function Notes({ wall, l, open }) {
  const r = useRef(); useTiles(r, { onMove: (id, _sec, before) => D.sortTo(wall, id, before) });
  return html`<div class="sk-g" ref=${r}><div data-sec="wall" class="sk-l">${l.map((o) => html`<${Note} key=${o.id} o=${o} open=${open} />`)}</div></div>`;
}

export default function Sticky({ path, query }) {
  const pane = usePane(), wall = path[0] && store.get(path[0])?.kind === 'wall' ? path[0] : null, view = settings.get('sticky.view', 'grid'), walls = D.walls(), list = D.onWall(wall), api = useRef(null), [Free, setFree] = useState(null);
  usePlace({ title: D.wallName(wall), ids: [], text: share => list.filter(share).slice(0, 60).map((o) => '- ' + o.content.replace(/\n/g, '／')).join('\n') });
  useEffect(() => { if (view === 'free' && !Free) import('./free.mjs').then((m) => setFree(() => m.Free)); }, [view]);
  useEffect(() => { if (query.at && store.has(query.at)) { openSticky(query.at); pane.go(wall ? '#/sticky/' + wall : '#/sticky', { replace: true }); } else if (query.new != null) { pane.go('#/sticky', { replace: true }); openSticky(D.stick(query.new || '', { wallId: wall }).id, { fresh: true }); } }, [query.at, query.new]);
  const add = async () => { const t = await prompt({ title: '新的一面牆', placeholder: '例如：旅行、靈感' }); if (t?.trim()) pane.go('#/sticky/' + D.addWall(t.trim()).id); };
  const go = (v) => pane.go(v ? '#/sticky/' + v : '#/sticky', { replace: true }), fresh = () => { if (view === 'free' && api.current) return api.current.add(); openSticky(D.stick('', { wallId: wall }).id, { fresh: true }); };
  const more = () => [{ label: '新的一面牆', icon: 'plus', run: add }, wall && { label: '改名', icon: 'pencil', run: async () => { const t = await prompt({ title: '改名', value: D.wallName(wall) }); if (t?.trim()) D.renameWall(wall, t.trim()); } }, list.length > 1 && { label: '依主題分堆', icon: 'group', run: async () => (await import('./sort.mjs')).openSort(wall) }, list.length > 0 && { label: '匯出成圖片', icon: 'download', run: async () => { settings.set('sticky.view', 'free'); for (let i = 0; i < 40 && !api.current; i++) await new Promise((r) => setTimeout(r, 100)); await api.current?.save(D.wallName(wall)); } },
    wall && '-', wall && (list.length ? { label: '拿掉這面牆', icon: 'trash', danger: true, sub: [{ label: '便利貼搬到隨手貼', icon: 'sticky-note', run: () => gone(true) }, { label: `連 ${list.length} 張一起丟掉`, icon: 'trash', danger: true, run: () => gone(false) }] } : { label: '拿掉這面牆', icon: 'trash', danger: true, run: () => gone(false) })].filter(Boolean);
  const gone = (keep) => { D.dropWall(wall, keep); toast('拿掉了', { undo: true, icon: 'trash' }); go(null); };
  const tabs = walls.length > 0 && html`<${Seg} label="哪一面牆" value=${wall || ''} options=${[{ v: '', label: '隨手貼' }, ...walls.map((w) => ({ v: w.id, label: w.title || '沒有名稱' }))]} onChange=${go} />`;
  return html`<${Page} class=${cx('sk', view === 'free' && 'is-free')} flush=${view === 'free'} wide=${view === 'free'} title="便利貼" more=${more} tabs=${tabs} actions=${html`<${Seg} size="s" label="擺法" value=${view} options=${VIEWS} onChange=${(v) => settings.set('sticky.view', v)} />${pane.size === 'narrow' ? html`<${IconBtn} n="plus" kind="primary" label="貼一張" onClick=${fresh} />` : html`<${Btn} kind="primary" icon="plus" onClick=${fresh}>貼一張</${Btn}>`}`}>
    ${view === 'free' ? Free && html`<${Free} key=${wall || 'main'} wall=${wall} api=${api} open=${openSticky} drop=${drop} turn=${turn} Dots=${Dots} />` : html`<${Grid} key=${wall || 'main'} wall=${wall} open=${openSticky} />`}</${Page}>`;
}

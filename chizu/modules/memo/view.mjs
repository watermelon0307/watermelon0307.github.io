// 便簽：一本本子。最上面那張隨時能寫，寫好撕下來放在下面；滑掉就沒了，但找得回來。
import { html, useEffect, useLayoutEffect, useRef, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { play } from '../../core/sound.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Page, IconBtn, Btn, Empty, menu, toast, copyText, isTouch, reduced, usePress, useMore, cx } from '../../core/ui.mjs';
import { COLORS, onPad, putBack, sweep, tear, toNote, toTasks, torn } from './slips.mjs';

const throwAway = (id) => { tear(id); play('tap'); toast('撕掉了', { undo: true }); };
const grow = (el) => { if (el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; } };

/** 本子最上面那張。寫的時候就存著，關掉再回來還在 */
export function Pad({ small, onAdd }) {
  const [text, setText] = useState(() => settings.peek('memo.draft', '')), [color, setColor] = useState(() => settings.peek('memo.color', 'cheese')), [flying, setFly] = useState(false), ref = useRef(null), latest = useRef(text); latest.current = text;
  useLayoutEffect(() => { if (!small) grow(ref.current); }, [text]);
  useEffect(() => { if (!small) ref.current?.focus({ preventScroll: true }); const keep = () => settings.set('memo.draft', latest.current); document.addEventListener('visibilitychange', keep); return () => { document.removeEventListener('visibilitychange', keep); keep(); }; }, []);
  const add = () => { const content = text.trim(); if (!content) return ref.current?.focus(); setFly(true); setTimeout(() => setFly(false), reduced.value ? 0 : 260); store.create('memo', { content, color }, { label: '寫便簽' }); setText(''); settings.set('memo.draft', ''); play('add'); ref.current?.focus(); onAdd?.(); };
  const key = (e) => { if (e.key === 'Enter' && !e.isComposing && !e.shiftKey && (!isTouch.value || e.metaKey || e.ctrlKey)) { e.preventDefault(); add(); } };
  return html`<div class=${cx('memo-pad t-' + color, small && 'is-small', flying && 'is-fly')}>
    <div class="memo-sheet"><textarea ref=${ref} rows=${small ? 2 : 5} aria-label="便簽" placeholder="寫一句" value=${text} maxlength="2000" onInput=${(e) => setText(e.target.value)} onKeyDown=${key} /></div>
    <footer>${!small && html`<div class="memo-dots" role="radiogroup" aria-label="紙的顏色">${COLORS.map(([v, name]) => html`<button type="button" role="radio" key=${v} class="t-${v}" aria-checked=${color === v} aria-label=${name + '色的紙'} onClick=${() => { setColor(v); settings.set('memo.color', v); }} />`)}</div>`}<span class="sp" /><${Btn} kind=${small ? 'soft' : 'primary'} size=${small ? 's' : 'm'} disabled=${!text.trim()} onClick=${add}>撕下來</${Btn}></footer>
  </div>`;
}

// 往左或往右滑開就撕掉。垂直捲動不受影響；不想滑的人用「更多」
function useSwipeAway(ref, away) {
  const go = useRef(null);
  return {
    onPointerDown: (e) => { if (e.button || e.target.closest('button, textarea')) return; go.current = { x: e.clientX, y: e.clientY, t: e.timeStamp, dx: 0, on: false }; },
    onPointerMove: (e) => { const g = go.current; if (!g) return; g.dx = e.clientX - g.x; if (!g.on) { if (Math.abs(e.clientY - g.y) > 10 && Math.abs(g.dx) < 10) return (go.current = null); if (Math.abs(g.dx) < 10) return; g.on = true; try { ref.current.setPointerCapture(e.pointerId); } catch { /* 已經放開 */ } } ref.current.style.cssText = `transform:translateX(${g.dx}px) rotate(${g.dx / 60}deg);opacity:${1 - Math.min(0.6, Math.abs(g.dx) / 420)};transition:none`; },
    onPointerUp: (e) => { const g = go.current, el = ref.current; go.current = null; if (!g?.on || !el) return; el.dataset.swiped = '1'; setTimeout(() => delete el.dataset.swiped, 60); const fast = Math.abs(g.dx) / Math.max(1, e.timeStamp - g.t) > 0.6; el.style.transition = ''; if (Math.abs(g.dx) > 110 || (fast && Math.abs(g.dx) > 40)) { el.style.transform = `translateX(${Math.sign(g.dx) * 130}%) rotate(${Math.sign(g.dx) * 9}deg)`; el.style.opacity = '0'; setTimeout(away, reduced.value ? 0 : 190); } else el.style.cssText = ''; },
    onPointerCancel: () => { if (go.current && ref.current) ref.current.style.cssText = ''; go.current = null; }
  };
}
function Slip({ m, pane }) {
  const ref = useRef(null), ta = useRef(null), [edit, setEdit] = useState(false), [text, setText] = useState(m.content), swipe = useSwipeAway(ref, () => throwAway(m.id));
  useLayoutEffect(() => { if (edit) { grow(ta.current); ta.current.focus(); } }, [edit, text]);
  const save = () => { setEdit(false); const t = text.trim(); if (!t) return throwAway(m.id); if (t !== m.content) store.update(m.id, { content: t }, { label: '改便簽' }); };
  const more = (at) => menu(at, [{ label: '修改', icon: 'pencil', run: () => { setText(m.content); setEdit(true); } }, { label: '複製', icon: 'copy', run: () => { copyText(m.content); toast('複製好了'); } }, { label: '變成筆記', icon: 'notebook-text', run: () => { const n = toNote(m); toast('變成筆記了', { undo: true, action: { label: '打開', run: () => pane.go('#/notes/' + n.id) } }); } }, { label: '變成待辦', icon: 'circle-check', run: () => { const t = toTasks(m); toast(t.length > 1 ? `變成 ${t.length} 件待辦了` : '變成待辦了', { undo: true }); } }, { label: '換顏色', icon: 'palette', sub: COLORS.map(([v, label]) => ({ label, checked: m.color === v, run: () => store.update(m.id, { color: v }, { label: '換顏色' }) })) }, '-', { label: '撕掉', icon: 'trash-2', danger: true, run: () => throwAway(m.id) }]);
  const press = usePress(more, () => { if (!ref.current?.dataset.swiped) { setText(m.content); setEdit(true); } });
  return html`<li class=${cx('memo-slip', 't-' + m.color, edit && 'is-edit')} id=${m.id} ref=${ref} ...${edit ? {} : swipe}>
    ${edit ? html`<textarea ref=${ta} rows="1" aria-label="改便簽" value=${text} maxlength="2000" onInput=${(e) => setText(e.target.value)} onBlur=${save} onKeyDown=${(e) => { if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !isTouch.value)) { e.preventDefault(); e.target.blur(); } }} />`
    : html`<div class="memo-t" tabindex="0" role="button" aria-label=${m.content + '，按一下修改'} ...${press} onKeyDown=${(e) => { if (e.key === 'Enter') { e.preventDefault(); setEdit(true); } if (e.key === 'Delete') throwAway(m.id); }}>${m.content}</div>`}
    <${IconBtn} n="ellipsis" label="這張便簽" onClick=${(e) => more(e.currentTarget)} />
  </li>`;
}
function Home({ focus }) {
  const pane = usePane(), all = onPad().sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.createdAt.localeCompare(a.createdAt)), gone = torn(), [n, more] = useMore(all.length, 40);
  useEffect(() => { sweep(); if (focus) setTimeout(() => document.getElementById(focus)?.scrollIntoView({ block: 'center' }), 60); }, []);
  usePlace({ title: '便簽', ids: all.slice(0, 40).map((m) => m.id) });
  return html`<${Page} title="便簽" class="memo" more=${gone.length ? [{ label: `撕掉的 ${gone.length} 張`, icon: 'history', run: () => pane.go('#/memo/torn') }] : null}><div class="memo-w"><${Pad} />
    ${all.length > 0 && html`<ul class="memo-list">${all.slice(0, n).map((m) => html`<${Slip} key=${m.id} m=${m} pane=${pane} />`)}</ul>`}${more}</div></${Page}>`;
}
function Torn() {
  const list = torn();
  return html`<${Page} title="撕掉的" back class="memo" sub=${list.length ? '30 天後移到垃圾桶' : null}><div class="memo-w">${list.length ? html`<ul class="memo-list is-torn">${list.map((m) => html`<li key=${m.id} class=${'memo-slip t-' + m.color}><div class="memo-t">${m.content}<small>${fmtAgo(m.tornAt)}撕掉</small></div><${Btn} size="s" onClick=${() => { putBack(m.id); toast('貼回本子上了', { undo: true }); }}>拿回來</${Btn}></li>`)}</ul>` : html`<${Empty} icon="notepad-text" title="沒有撕掉的便簽" text="滑掉的便簽會在這裡留 30 天。" />`}</div></${Page}>`;
}
export default function Memo({ path }) { return path[0] === 'torn' ? html`<${Torn} />` : html`<${Home} focus=${path[0]} />`; }

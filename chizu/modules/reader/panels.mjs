// 閱讀時的側欄：目錄、畫線、書籤、搜尋。
import { html, useState, useEffect, useRef, useMemo } from '../../core/lib.mjs';
import { Seg, Search, Empty, Btn, IconBtn, menu, toast, copyText, useMore, loadCSS } from '../../core/ui.mjs';
import { go } from '../../core/router.mjs';
import { foldText, foldReady } from '../../core/find.mjs';
import { searchPack, tocAt, spotsOf, shareOf, whereOf } from './logic.mjs';
import { MarkList, oops } from './select.mjs';
import { markPlace } from './data.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
/** 打字停下來才更新的值 */
export function useSlow(v, ms = 200) { const [s, set] = useState(v); useEffect(() => { const t = setTimeout(() => set(v), ms); return () => clearTimeout(t); }, [v]); return s; }

export const TABS = [{ v: 'toc', label: '目錄' }, { v: 'marks', label: '畫線' }, { v: 'pins', label: '書籤' }, { v: 'find', label: '搜尋' }];
export function SidePanel({ tab, setTab, pack, pos, marks, book, find, setFind, onGo, onClose }) {
  const body = { toc: Toc, marks: Marks, pins: Pins, find: Find }[tab] || Toc;
  return html`<div class="rd-panel"><header><${Seg} block label="側欄" value=${tab} onChange=${setTab} options=${TABS} />${onClose && html`<${IconBtn} n="x" label="關掉側欄" onClick=${onClose} />`}</header><${body} pack=${pack} pos=${pos} marks=${marks} book=${book} find=${find} setFind=${setFind} onGo=${onGo} /></div>`;
}
function Toc({ pack, pos, onGo }) {
  const ref = useRef(), on = tocAt(pack, pos?.c ?? 0, pos?.o ?? 0); useEffect(() => { ref.current?.querySelector('.is-on')?.scrollIntoView({ block: 'center' }); }, []);
  return html`<nav class="rd-toc cz-scroll" ref=${ref} aria-label="目錄">${pack.toc.map((t, i) => html`<button type="button" key=${i} class=${i === on ? 'is-on' : ''} aria-current=${i === on || undefined} style=${{ '--d': Math.min(4, t.depth) }} onClick=${() => onGo(t.c, 0, t.anchor)}><span>${t.title}</span><small>${Math.round(shareOf(pack, t.c, spotsOf(pack)[pack.toc.indexOf(t)]) * 100)}%</small></button>`)}</nav>`;
}
export function marksMenu(e, marks, book) {
  const lines = () => marks.map((m) => `${m.text || ''}${m.note ? `\n　— ${m.note}` : ''}\n（${markPlace(m)}）`).join('\n\n');
  menu(e, [{ label: book.noteId ? '更新筆記並打開' : '匯出成筆記', icon: 'notebook-pen', run: () => toNote(book.id) }, { label: '做成卡片', icon: 'cards', run: async () => { try { const { marksToCards } = await import('./sync.mjs'), r = await marksToCards(marks, book.title); toast(r.added ? `做好 ${r.added} 張卡片` : '這些卡片都做過了', { icon: 'cards', undo: r.added ? true : undefined }); } catch (x) { oops(x); } } }, { label: '複製全部', icon: 'copy', run: () => { copyText(lines()); toast('複製好了', { icon: 'check' }); } }]);
}
export async function toNote(id) { try { const { exportMarks } = await import('./sync.mjs'), r = await exportMarks(id); toast(r.added ? `${r.added} 處收進筆記了` : '筆記已經是最新的', { icon: 'notebook-pen' }); go('#/notes/' + r.noteId); } catch (e) { oops(e); } }
function Marks({ marks, book, pack, onGo }) {
  const list = marks.filter((m) => m.type !== 'bookmark'), [n, mark] = useMore(list.length, 60); if (!list.length) return html`<${Empty} small icon="highlighter" title="還沒有畫線" text="選取一段文字，就能標顏色、寫眉批。" />`;
  return html`<div class="rd-pb cz-scroll"><div class="rd-pb-a"><span>${list.length} 處</span><${Btn} size="s" icon="share" onClick=${(e) => marksMenu(e, list, book)}>匯出</${Btn}></div><${MarkList} marks=${list.slice(0, n)} groupOf=${(m) => m.where || whereOf(pack, m.at?.c ?? m.c, m.at?.from ?? m.from)} onOpen=${(m) => onGo(m.at?.c ?? m.c, m.at?.from ?? m.from, null, m.id)} />${mark}</div>`;
}
function Pins({ marks, pack, onGo }) {
  const list = marks.filter((m) => m.type === 'bookmark'); if (!list.length) return html`<${Empty} small icon="bookmark" title="還沒有書籤" text="點右上角的書籤，記住這一頁。" />`;
  return html`<div class="rd-pb cz-scroll"><${MarkList} marks=${list} groupOf=${(m) => m.where || whereOf(pack, m.c, m.from)} onOpen=${(m) => onGo(m.c, m.from)} /></div>`;
}
function Find({ pack, find, setFind, onGo }) {
  const [q, setQ] = useState(find.q || ''), slow = useSlow(q, 200), box = useRef(), ready = foldReady(); useEffect(() => { box.current?.querySelector('input')?.focus(); }, []);
  const r = useMemo(() => searchPack(pack, slow, { fold: ready ? foldText : null }), [pack, slow, ready]), [n, mark] = useMore(r.hits.length, 60); useEffect(() => setFind({ q: slow, hits: r.hits }), [r]);
  let last = -1; return html`<div class="rd-pb cz-scroll" ref=${box}><div class="rd-find"><${Search} value=${q} onInput=${setQ} placeholder="在這本書裡找" /></div>
    ${slow.trim() && html`<p class="rd-count" role="status">${r.total ? `找到 ${r.total} 處${r.total > r.hits.length ? `，先列前 ${r.hits.length} 處` : ''}` : `沒有找到「${slow.trim()}」`}</p>`}
    ${r.hits.slice(0, n).map((h, i) => { const head = h.c !== last; last = h.c; return html`${head && html`<div class="mk-group" key=${'g' + i}>${whereOf(pack, h.c, h.from)}</div>`}<button type="button" key=${i} class="rd-hit" onClick=${() => onGo(h.c, h.from)}>${h.before}<b>${h.hit}</b>${h.after}</button>`; })}${mark}</div>`;
}

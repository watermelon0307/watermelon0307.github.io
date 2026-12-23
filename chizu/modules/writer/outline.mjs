// 大綱：卷、章、場景。點了就到那裡，可以拖曳、改狀態；拿掉工具之後就是一份目錄。
import { html, useRef, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { Icon, IconBtn, Btn, menu, prompt, toast, useSort, usePress, justDragged, cx, sheet, List, Row } from '../../core/ui.mjs';
import { STATUS, statusOf, partsOf, partName, unitOf, urlOf, addPart, applyMoves, removePart, mergeUp, keep, wordsOf, isSolo } from './data.mjs';
import { scenesOf } from './script/format.mjs';
import { flat, dropAt, nudge, place } from './tree.mjs';
import { fmtCount } from './count.mjs';

export const shutSet = (bookId) => new Set(settings.get('writer.shut.' + bookId, []));
export const setShut = (bookId, id, on) => { const s = new Set(settings.peek('writer.shut.' + bookId, [])); if (on) s.add(id); else s.delete(id); settings.set('writer.shut.' + bookId, s.size ? [...s] : undefined); };

export function partMenu(at, book, part, pane) {
  const parts = partsOf(book.id), rows = flat(parts).map((r) => r.part), scene = part.type === 'scene', vol = part.type === 'volume', same = rows.filter((p) => p.type === part.type), prev = same[same.findIndex((p) => p.id === part.id) - 1], name = partName(book, part, parts);
  const move = (dir) => { const m = nudge(parts, part.id, dir); if (m.length) applyMoves(m); else toast(dir < 0 ? '已經在最前面了' : '已經在最後面了'); };
  const homes = parts.some((p) => p.type === (scene ? 'chapter' : 'volume')) && !vol && rows.filter((p) => p.type === (scene ? 'chapter' : 'volume') && p.id !== part.parentId);
  return menu(at, [
    { label: '改名字', icon: 'pencil', run: async () => { const t = await prompt({ title: `${unitOf(book, part.type)}的名字`, value: part.title, placeholder: name }); if (t !== null) store.update(part.id, { title: t.trim() }, { label: '改名字' }); } },
    !vol && { label: '狀態', icon: 'circle-dashed', sub: STATUS.map((s) => ({ label: s.name, checked: part.status === s.id, run: () => store.update(part.id, { status: s.id }, { label: `改成${s.name}` }) })) },
    { label: '寫一句摘要', icon: 'text-quote', run: async () => { const t = await prompt({ title: `「${name}」發生什麼事`, text: '寫後面的時候可以在「前情」看到。', value: part.line, multiline: true }); if (t !== null) store.update(part.id, { line: t.trim() }, { label: '改摘要' }); } }, '-',
    { label: `後面加一${unitOf(book, part.type)}`, icon: 'plus', run: () => { const x = addPart(book, part.type, { after: part.id }); if (x && !vol) pane.go(urlOf(book.id, x.id)); } },
    part.type === 'chapter' && book.form === 'novel' && { label: '加一個場景', icon: 'list-tree', run: () => { addPart(book, 'scene', { after: part.id }); pane.go(urlOf(book.id, part.id)); } },
    { label: '往上移', icon: 'arrow-up', run: () => move(-1) }, { label: '往下移', icon: 'arrow-down', run: () => move(1) },
    homes && homes.length > 0 && { label: '移到', icon: 'folder-symlink', sub: [part.type === 'chapter' && part.parentId && { label: '不放在卷裡', run: () => applyMoves(place(parts, part.id, null)) }, ...homes.map((h) => ({ label: partName(book, h, parts), run: () => applyMoves(place(parts, part.id, h.id)) }))].filter(Boolean) },
    prev && !vol && !part.shots && { label: '和前一個合併', icon: 'combine', run: async () => { await keep([prev, part], '合併前'); const id = mergeUp(part, prev); pane.go(urlOf(book.id, id)); toast('合併好了', { undo: true }); } }, '-',
    { label: '版本紀錄', icon: 'history', run: () => import('../history/index.mjs').then((m) => m.openHistory(part.id)) },
    { label: '刪除', icon: 'trash', danger: true, run: () => { const n = removePart(part); toast(n > 1 ? `刪掉了，連同裡面的 ${n - 1} 個` : '刪掉了', { undo: true }); } }
  ].filter(Boolean), { title: name });
}
function Line({ row, book, parts, on, shut, onGo, pane, children }) {
  const { part, depth, kids } = row, press = usePress((e) => partMenu(e, book, part, pane), () => { if (justDragged()) return; if (part.type === 'volume') setShut(book.id, part.id, !shut); else onGo(part); }), vol = part.type === 'volume', st = statusOf(part);
  return html`<li data-id=${part.id} class=${cx('wr-ol', 'is-' + part.type, on && 'is-on')} style=${{ '--d': depth }}>
    <button type="button" class="wr-ol-t" aria-current=${on ? 'page' : undefined} aria-expanded=${vol && kids ? !shut : undefined} ...${press}>${vol ? html`<${Icon} n=${shut ? 'chevron-right' : 'chevron-down'} />` : html`<i class=${'wr-st is-' + st.id} title=${st.name} />`}<span>${partName(book, part, parts)}</span>${!vol && part.words > 0 && html`<small>${fmtCount(part.words)}</small>`}</button>
    <${IconBtn} n="ellipsis" size="s" label=${`「${partName(book, part, parts)}」的選單`} onClick=${(e) => partMenu(e.currentTarget, book, part, pane)} />${children}</li>`;
}
// 劇本的大綱要看得到每一場，才跳得過去
function SceneList({ book, part, onJump }) {
  const list = scenesOf(part.blocks, book.style), comic = book.style === 'comic'; if (!list.length) return null;
  return html`<ul class="wr-oll is-sub">${list.map((s) => html`<li key=${s.id || s.no} class="wr-ol is-shot"><button type="button" class="wr-ol-t" onClick=${() => onJump(s.id)}><i>${s.no}</i><span>${s.place || s.title || (comic ? `第 ${s.no} 頁` : '沒有寫地點')}</span>${s.time && html`<small>${s.time}</small>`}</button></li>`)}</ul>`;
}
export function Outline({ book, parts, cur, onGo, onJump }) {
  const ref = useRef(), pane = usePane(), shut = shutSet(book.id), solo = isSolo(book, parts) && !cur?.title, scenes = book.form === 'script' && book.style !== 'short' && cur, rows = solo ? [] : flat(parts, { shut }), live = useRef(); live.current = { parts, rows };
  useSort(ref, { onSort: ({ id, index }) => { const m = dropAt(live.current.parts, live.current.rows, id, index); if (m.length) applyMoves(m, '調整順序'); } });
  const add = (type) => { const x = addPart(book, type, { after: cur?.id }); if (!x) return toast('先加一章，場景才有地方放'); if (type === 'chapter') { pane.go(urlOf(book.id, x.id)); onGo?.(null); } return x; };
  return html`<div class="wr-out-b"><ul ref=${ref} data-list="outline" class="wr-oll">${rows.map((row) => html`<${Line} key=${row.part.id} row=${row} book=${book} parts=${parts} on=${cur?.id === row.part.id} shut=${shut.has(row.part.id)} onGo=${onGo} pane=${pane}>${scenes && cur.id === row.part.id && html`<${SceneList} book=${book} part=${cur} onJump=${onJump} />`}</${Line}>`)}</ul>${solo && scenes && html`<${SceneList} book=${book} part=${cur} onJump=${onJump} />`}
    <div class="wr-out-a"><${Btn} kind="plain" icon="plus" onClick=${() => add('chapter')}>${unitOf(book)}</${Btn}>${book.form === 'novel' && html`<${Btn} kind="plain" icon="plus" onClick=${() => add('scene')}>場景</${Btn}><${Btn} kind="plain" icon="plus" onClick=${() => add('volume')}>卷</${Btn}>`}</div></div>`;
}
/** 文章的大綱：內文裡的標題 */
export function Headings({ list, onGo }) {
  if (!list.length) return html`<p class="wr-quiet">用標題分段，這裡就會出現大綱。</p>`;
  return html`<ul class="wr-oll">${list.map((h) => html`<li key=${h.id} class="wr-ol is-head" style=${{ '--d': (h.level || 1) - 1 }}><button type="button" class="wr-ol-t" onClick=${() => onGo(h.id)}><span>${h.text || h.title || '（空的標題）'}</span></button></li>`)}</ul>`;
}
export const pickPart = (book, title, { not, types = ['chapter'] } = {}) => { const parts = partsOf(book.id); return sheet(({ close }) => html`<${List}>${flat(parts).filter((r) => types.includes(r.part.type) && r.part.id !== not).map((r) => html`<${Row} key=${r.part.id} title=${partName(book, r.part, parts)} sub=${r.part.line || undefined} onClick=${() => close(r.part)} />`)}</${List}>`, { title, size: 's' }).done; };

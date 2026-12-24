// 批註：寫在某一段旁邊的話。內文不會變，複製、匯出、分享都不會帶出去。
// 存在筆記的 comments：[{ id, b 哪一塊, quote 當時指的那幾個字, text, at, done }]，和寫作室的留言同一種寫法。
import { html, useState, useMemo, useContext, createContext } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { shortId } from '../../../core/id.mjs';
import { nowISO, fmtAgo } from '../../../core/time.mjs';
import { popover, menu, toast, Area, Btn, IconBtn, Icon, cx, loadCSS } from '../../../core/ui.mjs';
import { isTextType, blockName } from '../../../editor/registry.mjs';
import { draftOf, eachBlock, plain, wordsIn } from '../data.mjs';
import { openNow } from './locked.mjs';
loadCSS(new URL('../style.css', import.meta.url).href);

// 上鎖的筆記打開時，內容（連同批註）只在記憶體裡
const noteNow = (id) => { const n = store.get(id) || draftOf(id); return n?.sealed ? { ...n, ...openNow(n) } : n; };
const listOf = (note) => (Array.isArray(note?.comments) ? note.comments.filter((c) => c && c.text) : []);
/** 哪一塊有幾則還沒處理的；編輯器照這個放記號 */
export function marksOf(note) { const m = new Map(); for (const c of listOf(note)) if (!c.done) m.set(c.b, (m.get(c.b) || 0) + 1); return m; }
const spotOf = (note, id) => { let hit = null; eachBlock(note?.review?.blocks || note?.blocks || [], (b) => { if (b.id === id) hit = b; }); return hit; };
const sayBlock = (b) => (b ? plain(wordsIn(b)).replace(/\s+/g, ' ').trim() || blockName(b) : '');
const change = (id, save, fn, label) => save({ comments: fn(listOf(noteNow(id))) }, { label });
const patch = (id, save, cid, p, label = '修改批註') => change(id, save, (l) => l.map((c) => (c.id === cid ? { ...c, ...p } : c)), label);

// ---------- 對一則批註做的事 ----------
// 那一塊可能在分欄裡：找到真的管著它的那個編輯器
const apiAt = (api, id) => { if (!api || api.block?.(id)) return api; for (const el of api.surface?.root.querySelectorAll('.ed-body') || []) if (el._surface?.block(id)) return el._surface.api; return null; };
// 那一段原本的話不動，在下面多一行勾選框，和真的待辦連著
async function toTask(id, c, api) {
  const { parseLine } = await import('../../tasks/quick.mjs'), { title, data } = parseLine(c.text.replace(/\s*\n\s*/g, '，')), name = title || c.text;
  store.tx('批註變成待辦', () => { const t = store.create('task', { ...data, title: name, links: [{ to: id, rel: '來自' }], source: { kind: 'note', id, blockId: c.b } }); api.insert([{ type: 'checkbox', content: name, taskId: t.id, ...(data.due && { due: data.due }) }], c.b, { focus: false, label: '批註變成待辦' }); });
  toast('加到待辦了，也放在這一段下面', { undo: true });
}
async function askEdit(id, save, c, api) { api.selectBlocks([c.b]); if (await api.ask('free', c.text)) { patch(id, save, c.id, { done: true }, '處理好一則批註'); toast('改好了，這則批註也收起來了'); } }
function more(e, { id, save, c, api: page, edit, away }) {
  const note = noteNow(id), b = spotOf(note, c.b), api = b && apiAt(page, c.b), can = b && !b.locked && api && !api.readOnly && !note.review;
  menu(e.currentTarget, [
    { label: '改一下', icon: 'pencil', run: edit },
    can && !note.sealed && !note.draft && { label: '變成待辦', icon: 'circle-check-big', run: () => toTask(id, c, api) },
    can && isTextType(b.type) && { label: '請芝芝照著改', icon: 'sparkles', run: () => { away?.(); askEdit(id, save, c, api); } },
    '-', { label: '刪除', icon: 'trash-2', danger: true, run: () => { change(id, save, (l) => l.filter((x) => x.id !== c.id), '刪除批註'); toast('刪掉了', { undo: true }); } }
  ]);
}
function One({ id, save, c, api, away, head }) {
  const [ed, setEd] = useState(null), done = () => { const t = ed.trim(); if (t && t !== c.text) patch(id, save, c.id, { text: t }); setEd(null); };
  if (ed !== null) return html`<li class="nt-rm"><${Area} rows=${2} auto value=${ed} onInput=${setEd} aria-label="批註" /><footer><span class="sp" /><${Btn} size="s" kind="plain" onClick=${() => setEd(null)}>取消</${Btn}><${Btn} size="s" kind="primary" disabled=${!ed.trim()} onClick=${done}>存起來</${Btn}></footer></li>`;
  return html`<li class=${cx('nt-rm', c.done && 'is-done')}>${head}<p>${c.text}</p><footer><small>${fmtAgo(c.at)}</small><span class="sp" /><${IconBtn} n=${c.done ? 'undo-2' : 'check'} size="s" label=${c.done ? '重新打開' : '處理好了'} onClick=${() => patch(id, save, c.id, { done: !c.done }, c.done ? '重新打開批註' : '處理好一則批註')} /><${IconBtn} n="ellipsis" size="s" label="更多" onClick=${(e) => more(e, { id, save, c, api, edit: () => setEd(c.text), away })} /></footer></li>`;
}
const Shut = ({ list, one }) => { const [on, set] = useState(false); return list.length > 0 && html`<button type="button" class=${cx('nt-link', on && 'is-open')} aria-expanded=${on} onClick=${() => set(!on)}><${Icon} n="chevron-right" />處理好的 ${list.length} 則</button>${on && html`<ul class="nt-rms">${list.map(one)}</ul>`}`; };

// ---------- 段落旁邊的小視窗 ----------
function Thread({ id, b, quote, save, api, close }) {
  const note = noteNow(id), here = listOf(note).filter((c) => c.b === b), open = here.filter((c) => !c.done), [v, set] = useState(''), about = quote || sayBlock(spotOf(note, b));
  const add = () => { const text = v.trim(); if (!text) return; change(id, save, (l) => [...l, { id: shortId(8), b, quote: about.slice(0, 120), text, at: nowISO(), done: false }], '寫批註'); close(); };
  const one = (c) => html`<${One} key=${c.id} ...${{ id, save, c, api }} away=${close} head=${c.quote && c.quote !== about ? html`<q>${c.quote}</q>` : null} />`;
  return html`<div class="nt-rm-w"><q>${about}</q>${open.length > 0 && html`<ul class="nt-rms">${open.map(one)}</ul>`}<${Shut} list=${here.filter((c) => c.done)} one=${one} />
    <${Area} rows=${2} auto=${!open.length} value=${v} onInput=${set} placeholder=${open.length ? '再寫一則' : '想到什麼、要改什麼'} aria-label="寫批註" onKeyDown=${(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.isComposing) { e.preventDefault(); add(); } }} />
    <footer><span class="sp" /><${Btn} size="s" kind="primary" disabled=${!v.trim()} onClick=${add}>留下</${Btn}></footer></div>`;
}
const Ctx = createContext(null);
/** 影片、課堂這些有自己畫面的筆記，裡面的文字也要能批註 */
export const RemarkBox = Ctx.Provider, useRemarkBox = () => useContext(Ctx);
/** 編輯器要的四樣：記號、點記號、寫批註、區塊選單的加項。放進 <BlockEditor …> */
export function useRemarks(note, save) {
  const id = note.id, open = (at, b, quote, api) => popover(at, ({ close }) => html`<${Thread} ...${{ id, b, quote, save, api, close }} />`, { width: 332, cls: 'is-remark' });
  const marks = useMemo(() => marksOf(note), [note.comments]);
  return { marks, onMark: (b, el, api) => open(el, b, '', api), onNote: ({ id: b, quote, at, api }) => open(at, b, quote, api),
    blockItems: (ids, api) => (ids.length === 1 && !note.sealed && !note.draft && !note.review ? [{ label: '以前的樣子', icon: 'history', run: () => import('./block-past.mjs').then((m) => m.openBlockPast(id, ids[0], api)) }] : []) };
}

// ---------- 右欄 ----------
/** 照內文的順序列出來；點一下跳到那一段 */
export function Remarks({ note, save, api, onGo }) {
  const order = useMemo(() => { const m = new Map(); eachBlock(note.review?.blocks || note.blocks || [], (b) => m.set(b.id, m.size)); return m; }, [note.blocks, note.review]);
  const list = listOf(note).slice().sort((x, y) => (order.get(x.b) ?? 1e9) - (order.get(y.b) ?? 1e9) || (x.at < y.at ? -1 : 1)), open = list.filter((c) => !c.done); if (!list.length) return null;
  const one = (c) => html`<${One} key=${c.id} id=${note.id} save=${save} c=${c} api=${api.current} away=${onGo} head=${order.has(c.b) ? html`<button type="button" class="nt-rm-q" onClick=${() => { onGo(); api.current?.scrollTo(c.b); }}>${c.quote || '這一段'}</button>` : html`<q>${c.quote}</q><small class="nt-rm-x">那一段已經刪掉了</small>`} />`;
  return html`<section class="nt-part"><header><h3>批註</h3>${open.length > 0 && html`<small>${open.length}</small>`}</header>${open.length > 0 && html`<ul class="nt-rms">${open.map(one)}</ul>`}<${Shut} list=${list.filter((c) => c.done)} one=${one} /></section>`;
}

// 畫線 ↔ 閱讀筆記。一處畫線在筆記裡是一段引用，後面帶著回到原處的連結；兩邊就靠連結裡的 mark=… 認得彼此，搬位置、換順序都不會斷。
//   引用下面緊接著的那一段文字，就是那一處的眉批。
//   在書裡改 → 筆記跟著改；在筆記裡改 → 書裡跟著改。筆記裡刪掉引用只是不同步了，書裡的畫線還在；書裡刪掉畫線，筆記裡那一段會一起拿掉。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { newBlock } from '../../fmt/blocks.mjs';
import { inlineTokens, inlineText } from '../../fmt/inline.mjs';
import { tokensToInline } from '../../fmt/inline-write.mjs';
import { createNote, noteFields } from '../notes/data.mjs';
import { marksOf, isExcerpt, markHash, markPlace, byPlace } from './data.mjs';

const text = (t) => ({ t: 'text', text: t }), QUIET = { undo: false, label: '畫線和筆記同步' };
const labelOf = (m) => String(m.text || '').trim() || ({ ink: '手寫', box: '框起來的地方', arrow: '箭頭', stamp: '圖章', sign: '簽名' }[m.type] || '便條');
const quoteOf = (m) => tokensToInline([text(labelOf(m) + '（'), { t: 'link', text: markPlace(m), href: markHash(m), children: [text(markPlace(m))] }, text('）')]);
const idIn = (b) => (b?.type === 'quote' && /[?&]mark=([\w-]+)/.exec(b.content || '')?.[1]) || null;
/** 引用裡的原句：連結前面的字，去掉補上的括號 */
function textIn(b) { let out = ''; for (const k of inlineTokens(b.content || '')) { if (k.t === 'link' && /[?&]mark=/.test(k.href || '')) break; out += k.children ? k.children.map((c) => c.text || '').join('') : k.text || ''; } return out.replace(/（$/, '').trim(); }
const isThought = (b) => b?.type === 'paragraph' && !!String(b.content || '').trim();
const usable = (n) => !!n && n.kind === 'note' && !n.deletedAt && !n.sealed && !n.packed && Array.isArray(n.blocks);

/** 筆記裡的每一段引用 → 編號 → { text, note } */
function readMarks(blocks) { const m = new Map(); (Array.isArray(blocks) ? blocks : []).forEach((b, i, all) => { const id = idIn(b); if (id) m.set(id, { text: textIn(b), note: isThought(all[i + 1]) ? inlineText(all[i + 1].content) : '' }); }); return m; }

/** 把一處畫線放進區塊：已經有就更新，沒有就照書裡的順序插進去 */
export function putMark(blocks, m, cleared = false) {
  const i = blocks.findIndex((b) => idIn(b) === m.id), note = String(m.note || '').trim(), said = note && tokensToInline([text(note)]);
  if (i >= 0) {
    const next = blocks[i + 1], has = isThought(next), out = blocks.slice(); if (textIn(blocks[i]) !== labelOf(m)) out[i] = { ...blocks[i], content: quoteOf(m) };
    if (note && has) { if (inlineText(next.content) !== note) out[i + 1] = { ...next, content: said }; } else if (note) out.splice(i + 1, 0, newBlock('paragraph', { content: said })); else if (has && cleared) out.splice(i + 1, 1);
    return out;
  }
  let at = -1; blocks.forEach((b, k) => { const id = idIn(b), o = id && store.peek(id); if (o && byPlace(o, m) <= 0) at = k + (isThought(blocks[k + 1]) ? 2 : 1); });
  if (at < 0) { const first = blocks.findIndex(idIn); at = first >= 0 ? first : blocks.length && !String(blocks.at(-1).content || '').trim() && blocks.at(-1).type === 'paragraph' ? blocks.length - 1 : blocks.length; }
  return [...blocks.slice(0, at), newBlock('quote', { content: quoteOf(m) }), ...(note ? [newBlock('paragraph', { content: said })] : []), ...blocks.slice(at)];
}
export function dropMark(blocks, id) { const i = blocks.findIndex((b) => idIn(b) === id); return i < 0 ? blocks : blocks.filter((_, k) => k !== i && !(k === i + 1 && isThought(blocks[k]))); }

const save = (n, blocks) => { if (blocks !== n.blocks) store.update(n.id, noteFields({ blocks }), QUIET); };
const making = new Set();

/** 匯出成一則閱讀筆記；已經有那一則就把缺的補進去。→ { noteId, added, total } */
export async function exportMarks(bookId, { ids, folder, tags } = {}) {
  const b = store.peek(bookId), all = marksOf(bookId).filter((m) => isExcerpt(m) && (!ids || ids.includes(m.id))); if (!all.length) throw new Error('還沒有畫線或眉批，先標幾句再匯出。');
  let n = store.peek(b.noteId); const again = usable(n), had = again ? readMarks(n.blocks) : new Map(), added = all.filter((m) => !had.has(m.id)).length;
  if (!again) { let blocks = []; for (const m of all) blocks = [...blocks, ...putMark([], m)]; n = await createNote({ title: `《${b.title}》摘句`, blocks: [...blocks, newBlock('paragraph')], type: 'reading', info: { book: b.title, author: b.author || '', cover: b.poster || null, page: b.place?.page || 0, pages: b.pages || 0, status: b.status === 'done' ? 'done' : 'reading', began: b.startedAt || null, ended: b.finishedAt || null }, tags: tags || [], ...(folder && { folder }) }, { label: '匯出畫線' }); }
  store.tx('匯出畫線', () => { if (b.noteId !== n.id) store.update(bookId, { noteId: n.id }); for (const m of all) if (m.noteOff) store.update(m.id, { noteOff: false }); if (again) { let blocks = n.blocks; for (const m of all) blocks = putMark(blocks, m); save(n, blocks); } }, { undo: false });
  return { noteId: n.id, added, total: all.length };
}
// 等眉批寫完、工具列收起來再說，不擋住正在按的地方
const settled = async () => { for (let i = 0; i < 80 && document.querySelector('.mk-pop, .mk-bar'); i++) await new Promise((r) => setTimeout(r, 400)); };
// 第一次在書裡畫線時自動開一則（設定裡可以關）
async function begin(bookId) { if (making.has(bookId)) return; making.add(bookId); try { const r = await exportMarks(bookId); const { toast } = await import('../../core/ui.mjs'); await settled(); toast('畫線會自己收進筆記', { icon: 'notebook-pen', action: { label: '不要存', run: () => { store.tx('不存進筆記', () => { store.update(bookId, { noteId: null, autoNote: false }); store.remove(r.noteId); }); } }, ms: 7000 }); } catch { /* 沒有可以匯出的就算了 */ } finally { making.delete(bookId); } }

/** 資料變了就看一眼：畫線改了更新筆記，筆記改了更新畫線。比對內容，一樣就不動，所以不會兩邊互相一直改 */
export function follow(e) {
  const notes = [], marks = []; for (const c of e.changes) { const o = c.after || c.before; if (o?.kind === 'mark') marks.push(c); else if (o?.kind === 'note' && (o.type === 'reading' || readMarks(o.blocks).size)) notes.push(c); }
  for (const { id, before, after } of marks) {
    const m = after || before, b = store.peek(m.bookId), n = store.peek(b?.noteId), alive = after && !after.deletedAt && !after.noteOff && isExcerpt(after);
    if (!usable(n)) { if (alive && !before && !after.sample && b && b.onShelf !== false && b.format !== 'pdf' && b.autoNote !== false && e.source !== 'undo' && e.source !== 'sync' && settings.peek('reader.autoNote', true)) begin(b.id); continue; }
    save(n, alive ? putMark(n.blocks, after, !!before?.note && !after.note) : dropMark(n.blocks, id));
  }
  if (marks.length) return;
  for (const { before, after } of notes) {
    if (!after || after.deletedAt || !usable(after)) continue; const was = readMarks(before?.blocks), now = readMarks(after.blocks);
    for (const [id, v] of now) { const m = store.peek(id); if (m?.kind !== 'mark' || m.deletedAt) continue; const patch = { ...(m.text && v.text && v.text !== m.text.trim() && was.get(id)?.text !== v.text && { text: v.text }), ...(v.note !== String(m.note || '').trim() && was.has(id) && { note: v.note }), ...(m.noteOff && { noteOff: false }) }; if (Object.keys(patch).length) store.update(id, patch, QUIET); }
    for (const id of was.keys()) if (!now.has(id)) { const m = store.peek(id); if (m?.kind === 'mark' && !m.deletedAt) store.update(id, { noteOff: true }, QUIET); }
  }
}

/** 摘句做成卡片：有眉批的正面放眉批，沒有的把關鍵詞挖空 */
export async function marksToCards(marks, title) {
  const [{ createCards }, { localSpecs }] = await Promise.all([import('../cards/index.mjs'), import('../cards/make-logic.mjs')]), specs = [];
  for (const m of marks) { const t = String(m.text || '').trim(), note = String(m.note || '').trim(); if (!t) continue; if (note) { specs.push({ front: note, back: t }); continue; } const made = localSpecs(t, { count: 1, kind: 'cloze' })[0]; specs.push(made || { front: `《${title}》${markPlace(m)}，這一句怎麼說？`, back: t }); }
  if (!specs.length) throw new Error('選到的地方沒有文字，做不成卡片。'); return createCards(specs, { deck: `書摘 › ${title}`, skipSame: true });
}

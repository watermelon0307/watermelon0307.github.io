// PDF 檔案的存取：現在的內容（含填好的表單）、換成改過的版本、回到舊版、存成新的一份。
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { nowISO } from '../../core/time.mjs';
import { openPdf, pdfCover } from '../files/pdf.mjs';
import { addBook, marksOf } from '../reader/data.mjs';
const passes = new Map(), KEEP = 6;
// 密碼只留在這次打開的期間，不寫進資料
export const passOf = (id) => passes.get(id), keepPass = (id, p) => { if (p) passes.set(id, p); else passes.delete(id); };
export const fileOf = async (b) => { const x = await blobs.blob(b.blobId); if (!x) throw Object.assign(new Error('這份 PDF 的檔案不在這台裝置上，可能還沒同步過來。'), { code: 'nofile' }); return x; };
const filled = (b) => b.form && Object.keys(b.form).length > 0;
/** 目前的內容。填過的表單會寫進去 */
export async function bytesOf(b) {
  const blob = await fileOf(b); if (!filled(b)) return new Uint8Array(await blob.arrayBuffer());
  const { doc, close } = await openPdf(blob, { password: passOf(b.id) }); try { for (const [id, v] of Object.entries(b.form)) doc.annotationStorage.setValue(id, v); const out = new Uint8Array(await doc.saveDocument()); return await (await import('./edit.mjs')).paintFields(out, b.form, { password: passOf(b.id) }); } finally { close(); }
}
const pdfFile = (bytes, name) => new File([bytes], /\.pdf$/i.test(name) ? name : name + '.pdf', { type: 'application/pdf' });
/** 換成改過的內容。map[新頁] = 舊頁（0 起算，-1 是新加的），批註跟著搬；舊的檔案留在版本裡，可以復原 */
export async function replaceFile(id, bytes, { label = '修改 PDF', map = null, locked } = {}) {
  const b = store.peek(id); if (!b) throw new Error('這份 PDF 已經不在了。'); const file = pdfFile(bytes, b.fileName || b.title), blobId = await blobs.put(file, { name: file.name }), password = passOf(id); let pages = b.pages, poster = b.poster;
  try { const x = await openPdf(file, { password: locked === false ? undefined : password }); pages = x.pages; x.close(); } catch (e) { await blobs.remove([blobId]); throw new Error('改好的檔案打不開，先保留原本的。' + (e.code === 'wrong' ? '（密碼不對）' : '')); }
  if (!(locked ?? b.locked)) try { const c = await pdfCover(file); if (c) poster = await blobs.put(new File([c], 'cover.jpg', { type: 'image/jpeg' }), { name: 'cover.jpg' }); } catch { /* 沒有封面也沒關係 */ }
  store.tx(label, () => {
    const gone = []; if (map) for (const m of marksOf(id)) { if (!m.page) continue; const to = map.indexOf(m.page - 1) + 1; if (!to) gone.push(m.id); else if (to !== m.page) store.update(m.id, { page: to }); } if (gone.length) store.remove(gone);
    store.update(id, { blobId, pages, poster, size: file.size, form: null, ...(locked !== undefined && { locked }), history: [{ blobId: b.blobId, at: nowISO(), label, pages: b.pages, size: b.size, locked: !!b.locked }, ...(b.history || [])].slice(0, KEEP) });
  }); return store.lastTx;
}
/** 回到以前的版本：現在這一份也留著 */
export function goBackTo(id, i) { const b = store.peek(id), v = b?.history?.[i]; if (!v) throw new Error('那個版本已經不在了。'); store.update(id, { blobId: v.blobId, pages: v.pages, size: v.size, locked: !!v.locked, form: null, history: [{ blobId: b.blobId, at: nowISO(), label: '換回舊版之前', pages: b.pages, size: b.size, locked: !!b.locked }, ...b.history.filter((_, k) => k !== i)].slice(0, KEEP) }, { label: '回到舊版' }); return store.lastTx; }
/** 做出來的新檔案 → 一份新的 PDF（不自動放上書架） */
export async function newPdf(bytes, title, { from, password } = {}) { const src = from && store.peek(from), r = await addBook(pdfFile(bytes, title), { onShelf: false, title, tags: src?.tags || [] }); if (password) keepPass(r.id, password); return r.id; }

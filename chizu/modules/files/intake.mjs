// 外面進來的檔案交給對的地方：.md 變成筆記，芝芝的備份去還原，其他收進檔案櫃並打開預覽。
// 會多出一堆東西的（日程、表格、牌組）不自動匯入，預覽上有一顆按鈕，看過再放。
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';
import { modules, isOn, routeOf, titleOf } from '../../core/registry.mjs';
import { addFiles, rowOf } from './data.mjs';
import { extFor, viewFor } from './types.mjs';
import { openersOf } from './hand.mjs';

const ready = (id) => modules.has(id) && isOn(id);
async function asNote(file) { const { importFiles } = await import('../notes/files.mjs'), r = await importFiles([file]); if (!r.notes.length) throw new Error(r.failed[0] || '這份筆記讀不出來'); const n = r.notes[0]; return { ids: [n.id], open: routeOf(store.peek(n.id)), message: `「${titleOf(n)}」放進筆記了` }; }
async function asBackup(file) {
  if (!ready('sync') || !/\.(zip|chizu|json)$/i.test(file.name)) return null; const { guessSource } = await import('../../sync/index.mjs'); if ((await guessSource(file).catch(() => null)) !== 'chizu') return null;
  const { openFrom } = await import('../sync/restore.mjs'); let to = null; await openFrom({ go: (h) => { to = h; } }, file); return to ? { ids: [], open: to, message: '這是芝芝的備份，先看裡面有什麼再決定要不要放回來' } : null;
}
/** import_file 的本體。keep 是只收進檔案櫃，不轉交（聊天附檔用） → { ids, open, message } */
export async function takeFile(file, { keep = false, boxId, tags } = {}) {
  if (!(file instanceof Blob)) throw new Error('沒有收到檔案，再選一次'); const ext = extFor(file.name, file.type);
  if (!keep) { if (/^(md|markdown)$/.test(ext) && ready('notes')) return asNote(file); const b = await asBackup(file).catch(() => null); if (b) return b; }
  const r = await addFiles([file], { boxId, tags }); if (r.failed.length) throw new Error(r.failed[0].why); const id = r.ids[0] || r.same[0], row = rowOf(id), reader = !keep && openersOf(ext)[0], objId = row?.obj?.id;
  const open = (reader && (await reader.run({ id, objId, name: row.name }))) || '#/files/all?f=' + id, view = viewFor(row.name, row.mime);
  return { ids: [objId].filter(Boolean), blobId: id, open, undo: r.undo, message: r.same.length ? '檔案櫃裡已經有這個檔案' : reader ? '收好了，打開來看' : view === 'info' ? '收進檔案櫃了。這種檔案這裡看不了內容，可以存出去用別的程式開。' : '收進檔案櫃了' };
}
/** 一批：檔案櫃頁面用。單獨一個時照 import_file 的規則轉交 */
export async function takeOne(file) { const r = await takeFile(file); if (r.open) go(r.open); return r; }

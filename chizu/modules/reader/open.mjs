// 檔案櫃裡的檔案 → 書：直接用同一份檔案，不再存第二份。
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { addBook } from './data.mjs';
/** blob 編號 → 書的網址。已經開過的就打開原本那一本 */
export async function fromFile({ id, objId, name }, opts = {}) {
  const obj = store.peek(objId), blobId = id || obj?.blobId || obj?.fileId, had = store.all('book').find((b) => b.blobId === blobId); if (had) return (had.format === 'pdf' ? '#/pdf/' : '#/reader/') + had.id;
  const x = await blobs.get(blobId); if (!x) throw new Error('這個檔案不在這台裝置上。'); const file = new File([x.blob], name || x.name || '未命名', { type: x.mime || x.blob.type }), r = await addBook(file, opts), b = store.peek(r.id);
  if (!r.old && b.blobId !== blobId) { const spare = b.blobId; store.update(b.id, { blobId }, { undo: false }); blobs.remove([spare]); }
  return (b.format === 'pdf' ? '#/pdf/' : '#/reader/') + b.id;
}

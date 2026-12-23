// 讀照片裡的字：招牌、票根、手寫便條，讀過的搜尋得到。在這台裝置上讀，不送出去。
import { blobs } from '../../core/blobs.mjs';
import { aboutOf, keepText, loadAbout } from '../files/about.mjs';
import { shownOf } from './data.mjs';

export const unread = (list) => list.filter((o) => o.blobId && !aboutOf(o.blobId).read);
export async function readWords(list, { step = () => {}, signal } = {}) {
  await loadAbout(); const { readText } = await import('../../ocr/index.mjs'), todo = unread(list); let found = 0;
  for (const [i, o] of todo.entries()) { if (signal?.aborted) break; step(i, todo.length); const b = await blobs.blob(shownOf(o)); if (!b) continue; const r = await readText(b, { signal, mode: 'local' }), t = (r?.text || '').trim(); keepText(o.blobId, t); if (t) found++; }
  return { read: todo.length, found };
}

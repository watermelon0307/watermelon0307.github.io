// 記憶與權限查詢共用修訂號。單獨查詢權限時不必啟動物件資料庫與跨分頁同步。
import { signal } from './lib.mjs';

// 上鎖時讓已讀取的舊內容失效。復原、同步、跨分頁與匯入同樣會經過 put。
// 單純編輯文字、儲存草稿和新增項目不影響進行中的對話。
export const accessRevision = signal(0);
export function restricted(prev,next) {
  if (!prev) return false;
  if (!next || next.deletedAt) return !prev.deletedAt;
  if (next.kind !== prev.kind) return true;
  // 移至另一個專案、母待辦或日曆後，原有項目可能繼承不同的讀取限制。
  if (next.kind === 'task' && (next.parentId !== prev.parentId || next.projectId !== prev.projectId)) return true;
  if (next.kind === 'event' && next.calendarId !== prev.calendarId) return true;
  if (next.kind === 'record' && next.collectionId !== prev.collectionId) return true;
  if (next.kind === 'collection' && next.appId !== prev.appId) return true;
  if (next.kind === 'card' && next.deckId !== prev.deckId) return true;
  if (next.locked && !prev.locked || next.secret && !prev.secret) return true;
  if (next.kind === 'calendar' && next.hidden && !prev.hidden) return true;
  if (next.kind === 'capp' && next.toolMode !== prev.toolMode && !['read','write'].includes(next.toolMode)) return true;
  if (next.kind === 'deck' && next.archived && !prev.archived) return true;
  if (next.kind === 'persona' && (next.scope !== prev.scope || next.tools !== prev.tools || next.refs !== prev.refs)) return true;
  return false;
}

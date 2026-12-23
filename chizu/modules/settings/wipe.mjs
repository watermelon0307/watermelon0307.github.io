// 刪除這台裝置上的全部芝芝資料，然後重新開始。鎖的畫面「救援碼也找不到了」也用這一支。
import { db } from '../../core/db.mjs';
import { push, disablePush } from '../../core/notify.mjs';
import { tellTabs } from './lock.mjs';

export async function wipeAll() {
  if (push.peek().on) await disablePush().catch(() => {});                           // 不然已經排好的通知還會送來
  for (const store of ['objects', 'blobs', 'versions', 'runs', 'kv']) { const keys = await db.keys(store); for (let i = 0; i < keys.length; i += 2000) await db.write(store, [], keys.slice(i, i + 2000)); }
  // 設定在離開頁面時會再存一次，所以先讓它存不進去，再清
  const mine = ['chizu.settings', 'chizu.lock', 'chizu.seen']; mine.forEach((k) => localStorage.removeItem(k));
  addEventListener('pagehide', () => mine.forEach((k) => localStorage.removeItem(k))); tellTabs('wipe');
  try { await caches.delete('chizu-share'); await caches.delete('chizu-run'); } catch { /* 沒有離線快取 */ }
  location.hash = ''; setTimeout(() => location.reload(), 60);
}

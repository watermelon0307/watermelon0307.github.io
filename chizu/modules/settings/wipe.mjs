// 刪除這台裝置上的全部芝芝資料，然後重新開始。鎖的畫面「救援碼也找不到了」也用這一支。
// 只清這個帳號、名字是 chizu 開頭的：同一個網域上還有《餘溫》，同一台裝置上也可能有別人的帳號，都不能動。別的裝置和雲端上的那一份也不會跟著刪。
import { db } from '../../core/db.mjs';
import { push, disablePush } from '../../core/notify.mjs';
import { myKeys } from '../trash/used.mjs';
import { tellTabs } from './lock.mjs';

// 清空而不是整個刪掉：別的分頁還開著時，刪資料庫會一直卡住。本來沒有的就取消，不要留下一個空殼（之後會少了該有的表）
const empty = (name) => new Promise((ok) => {
  const r = indexedDB.open(name); r.onupgradeneeded = () => r.transaction.abort(); r.onerror = () => ok(); r.onsuccess = () => {
    const d = r.result, all = [...d.objectStoreNames], end = () => { d.close(); ok(); }; if (!all.length) return end();
    try { const t = d.transaction(all, 'readwrite'); for (const s of all) t.objectStore(s).clear(); t.oncomplete = end; t.onerror = t.onabort = end; } catch { end(); }
  };
});
const names = async () => { try { return (await indexedDB.databases()).map((d) => d.name).filter((n) => /^chizu/i.test(n)); } catch { return ['chizu', 'chizu-sync']; } };   // 舊的 Firefox 不能列出來
const forget = () => { for (const box of [localStorage, sessionStorage]) for (const k of myKeys(box)) box.removeItem(k); };

export async function wipeAll() {
  if (push.peek().on) await Promise.race([disablePush().catch(() => {}), new Promise((ok) => setTimeout(ok, 4000))]);   // 不然已經排好的通知還會送來；離線時不要一直等
  for (const store of ['objects', 'blobs', 'versions', 'runs', 'kv']) { const keys = await db.keys(store); for (let i = 0; i < keys.length; i += 2000) await db.write(store, [], keys.slice(i, i + 2000)); }
  for (const name of await names()) await empty(name);
  forget(); addEventListener('pagehide', forget); tellTabs('wipe');                  // 設定在離開頁面時會再存一次，所以那時候要再清一遍
  // 只丟掉剛分享進來、還沒收的。其他離線快取全是網站自己的檔案，裡面有分開各帳號資料的程式：離線時刪掉，重新整理後會看到別人的東西
  try { await caches.delete('chizu-share'); } catch { /* 沒有離線快取 */ }
  setTimeout(() => location.replace(location.pathname + location.search), 60);       // 不帶 # 才會真的重新載入，也不會在返回紀錄裡多一格
}

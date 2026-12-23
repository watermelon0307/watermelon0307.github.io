// 還有誰在用某個附件。刪檔案之前一定要問過這裡：少看一個地方，就會刪掉別人還在用的照片。
// 看的地方：所有內容（垃圾桶裡的也算）、每一個舊版本、流程的執行紀錄與還沒跑完的步驟、設定（頭像、背景）、還沒送出的草稿。
// 密碼箱的檔案加密後放在它自己的地方，不在附件裡，不會被這裡碰到。
import { store } from '../../core/store.mjs';
import { db } from '../../core/db.mjs';
import { blobIdsIn } from '../../core/blobs.mjs';
import { settings } from '../../core/settings.mjs';

/** 這個帳號自己的 chizu 開頭的鍵。不能用 Object.keys：餘溫依帳號分開存，那樣會看到別人的、又漏掉自己的 */
export const myKeys = (box) => Array.from({ length: box.length }, (_, i) => box.key(i)).filter((k) => /^chizu/i.test(k || ''));

/** except 是正要永久刪除的物件 id。回傳 { used：別人還在用的, mine：except 那幾個（和它們的舊版本）用到的 } */
export async function filesInUse(except = new Set()) {
  const used = new Set(), mine = new Set(), into = (id) => (except.has(id) ? mine : used);
  for (const o of [...store.everything(), ...store.everything({ trash: true })]) blobIdsIn(o, into(o.id));
  await db.scan('versions', (v) => { blobIdsIn(v.data, into(v.obj)); }); await db.scan('runs', (r) => { blobIdsIn(r, used); }); await db.scan('kv', (v) => { blobIdsIn(v, used); });
  blobIdsIn(settings.dump(), used); for (const k of myKeys(localStorage)) blobIdsIn(localStorage.getItem(k), used);
  return { used, mine };
}

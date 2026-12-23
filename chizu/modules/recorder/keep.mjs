// 邊錄邊存。每兩秒收一塊聲音，馬上寫進資料庫；停止時才組成一個檔。
// 分頁關掉、瀏覽器當掉都沒關係：下次打開芝芝會看到沒收尾的那幾塊，自動接回來。
//   rec:<編號>            這次錄音的說明：開始時間、格式、標記、逐字稿、錄了多久
//   rec:<編號>:<第幾塊>    聲音本身
import { db } from '../../core/db.mjs';

const HEAD = 'rec:', partKey = (id, n) => `${HEAD}${id}:${String(n).padStart(6, '0')}`, lockName = (id) => 'chizu-rec-' + id;

export const saveHead = (id, head) => db.kvSet(HEAD + id, head);
export const savePart = (id, n, bytes) => db.kvSet(partKey(id, n), bytes);
const keysOf = async (id) => (await db.keys('kv')).filter((k) => String(k).startsWith(`${HEAD}${id}:`)).sort();

/** 正在錄的分頁握著這把鎖；別的分頁拿得到，就代表原本那個已經不在了 */
export function holdLock(id) {
  let free = () => {}; if (!navigator.locks) return () => {};
  navigator.locks.request(lockName(id), () => new Promise((ok) => { free = ok; })).catch(() => {}); return () => free();
}
async function abandoned(id) {
  if (!navigator.locks) { const h = await db.kvGet(HEAD + id); return !h?.beat || Date.now() - h.beat > 60000; }
  return navigator.locks.request(lockName(id), { ifAvailable: true }, (lock) => !!lock);
}
/** 沒收尾的錄音 → [編號] */
export async function leftovers() {
  const ids = (await db.keys('kv')).filter((k) => /^rec:[^:]+$/.test(String(k))).map((k) => k.slice(HEAD.length)), out = [];
  for (const id of ids) if (await abandoned(id)) out.push(id); return out;
}
export const headOf = (id) => db.kvGet(HEAD + id);

/** 把一塊一塊接成一個檔。loose 是空間滿了、沒寫進去還在記憶體裡的 */
export async function assemble(id, mime, loose = new Map()) {
  const keys = await keysOf(id), all = new Map(loose);
  for (let i = 0; i < keys.length; i += 200) { const some = keys.slice(i, i + 200), got = await Promise.all(some.map((k) => db.kvGet(k))); some.forEach((k, j) => { if (got[j]) all.set(+k.slice(k.lastIndexOf(':') + 1), got[j]); }); }
  return new Blob([...all.keys()].sort((a, b) => a - b).map((n) => all.get(n)), { type: mime.split(';')[0] });
}
export async function forget(id) { await db.kvWrite([], [HEAD + id, ...(await keysOf(id))]); }

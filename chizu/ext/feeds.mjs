// 從網址安裝、訂閱別人的外掛目錄、檢查更新。目錄就是一個放在任何地方的 JSON，芝芝沒有自己的伺服器，也不會回報你裝了什麼。
//   目錄：{ "chizu":"catalog", "name":"…", "items":[{ "id","name","version","desc","icon","kinds":[…],"url","sha256","author" }] }
import { settings } from '../core/settings.mjs';
import { nowISO } from '../core/time.mjs';
import { request, ConnectError } from '../connect/index.mjs';
import { LIMITS, hashOf, PackError } from './pack.mjs';
import { cmpVersion } from './manifest.mjs';
import { tidyURL, readCatalog } from './catalog.mjs';
export { tidyURL, readCatalog };

export const feeds = () => settings.get('store.feeds', []);
async function get(url, as) { try { return (await request(url, { as, timeout: 30, name: new URL(url).hostname })).data; } catch (e) { if (e instanceof ConnectError && e.code === 'cors') throw new PackError('這個網站不讓網頁直接讀它的檔案。先把檔案下載下來，再用「從檔案安裝」'); throw new PackError(e.message); } }
/** 下載外掛檔。有給雜湊就核對，不一樣就不收 */
export async function download(url, { sha256 } = {}) {
  const data = await get(tidyURL(url), 'bytes'), bytes = data instanceof Uint8Array ? data : new Uint8Array(data); if (bytes.length > LIMITS.pack) throw new PackError('這個檔案太大了，外掛最多 5 MB');
  if (sha256 && (await hashOf(bytes)) !== String(sha256).toLowerCase()) throw new PackError('下載到的檔案和目錄上寫的雜湊不一樣，可能被換過了，沒有安裝'); return bytes;
}
export async function subscribe(url) { const u = tidyURL(url), c = readCatalog(await get(u, 'text'), u), f = { url: u, ...c, at: nowISO(), error: null }; settings.set('store.feeds', [...feeds().filter((x) => x.url !== u), f]); return f; }
export const unsubscribe = (url) => settings.set('store.feeds', feeds().filter((x) => x.url !== url));
export async function refreshFeeds({ old = 0 } = {}) { await Promise.all((settings.peek('store.feeds') || []).filter((f) => Date.now() - new Date(f.at).getTime() > old).map((f) => subscribe(f.url).catch((e) => settings.set('store.feeds', (l = []) => l.map((x) => (x.url === f.url ? { ...x, error: e.message, at: nowISO() } : x)))))); }
/** 有沒有新版 → { version, from } 或 null。packs 是第一方目錄 */
export function newerOf(rec, packs) {
  if (rec.from?.type === 'chizu') { const p = packs.find((x) => x.id === rec.extId); return p && cmpVersion(p.version, rec.version) > 0 ? { version: p.version, from: rec.from } : null; }
  if (rec.from?.type === 'feed') { const x = (settings.get('store.feeds') || []).find((f) => f.url === rec.from.feed)?.items.find((i) => i.id === rec.extId); return x && cmpVersion(x.version, rec.version) > 0 ? { version: x.version, from: { ...rec.from, url: x.url, sha256: x.sha256 } } : null; } return null;
}

// 書籤的資料。資料夾是書籤自己身上的一條路徑「旅行/日本」；還沒放東西的資料夾另外記在設定裡。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { plainUrl, urlKey, hostOf, siteOf } from '../clipper/url.mjs';

const str = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n), tagsOf = (t) => [...new Set((t || []).map((x) => String(x).replace(/^#/, '').trim().slice(0, 60)).filter(Boolean))];
export const cleanFolder = (s) => String(s || '').split('/').map((x) => str(x, 60)).filter(Boolean).slice(0, 8).join('/');
export const leafOf = (path) => path.split('/').at(-1), parentOf = (path) => path.split('/').slice(0, -1).join('/'), inFolder = (b, path) => b.folder === path || (b.folder || '').startsWith(path + '/');
export const when = (b) => Date.parse(b.savedAt || b.createdAt) || 0;
export const bookmarks = () => store.all('bookmark').slice().sort((a, b) => when(b) - when(a) || (a.id < b.id ? 1 : -1));
export const SORT = { new: '最近收藏的', title: '標題', site: '網站' };
export function sorted(list, by) { if (by === 'new') return list; const key = by === 'site' ? (b) => siteOf(b.url) : (b) => b.title; return list.slice().sort((a, b) => key(a).localeCompare(key(b), 'zh-Hant', { numeric: true })); }

function shape(d) { const url = plainUrl(d.url); return { url, title: str(d.title, 300) || hostOf(url) || '沒有標題的網站', desc: String(d.desc || '').trim().slice(0, 2000), folder: cleanFolder(d.folder), tags: tagsOf(d.tags), pinned: !!d.pinned, later: !!d.later, readAt: d.readAt || null, savedAt: d.savedAt || null, ...(d.sample ? { sample: true } : null) }; }
export function findBookmark(url) { const k = url && urlKey(url); return k ? store.all('bookmark').find((b) => urlKey(b.url) === k) || null : null; }
/** 收藏一個網址 → 書籤。收藏過的不會多一份，只把新的標籤、資料夾、備註補上去 */
export function addBookmark(d) {
  const n = shape(d), old = findBookmark(n.url); if (!old) return store.create('bookmark', n, { label: '收藏網址' });
  const patch = { tags: tagsOf([...(old.tags || []), ...n.tags]), folder: n.folder || old.folder, desc: old.desc || n.desc, pinned: old.pinned || n.pinned, later: old.later || n.later }; return Object.keys(patch).some((k) => JSON.stringify(patch[k]) !== JSON.stringify(old[k])) ? store.update(old.id, patch, { label: '更新書籤' }) : old;
}
/** 一次放很多，收藏過的跳過 → 新增了幾個 */
export function addMany(list, { label = '收藏網址' } = {}) {
  const seen = new Set(store.all('bookmark').map((b) => urlKey(b.url))), fresh = []; for (const d of list) { const n = shape(d), k = urlKey(n.url); if (!n.url || seen.has(k)) continue; seen.add(k); fresh.push(n); }
  if (fresh.length) store.tx(label, () => fresh.forEach((n) => store.create('bookmark', n))); return fresh.length;
}
const many = (ids, fn, label) => store.updateMany([].concat(ids), fn, { label });
export const setPin = (ids, on) => many(ids, () => ({ pinned: on }), on ? '釘選書籤' : '取消釘選');
export const setLater = (ids, on) => many(ids, () => ({ later: on, ...(on ? { readAt: null } : null) }), on ? '放進稍後讀' : '移出稍後讀');
export const setRead = (ids, on, at) => many(ids, () => ({ later: !on, readAt: on ? at : null }), on ? '標成讀過了' : '放回稍後讀');
export const moveTo = (ids, folder) => many(ids, () => ({ folder: cleanFolder(folder) }), '搬書籤');
export const addTags = (ids, tags) => many(ids, (b) => ({ tags: tagsOf([...(b.tags || []), ...tags]) }), '加標籤');

// ---------- 資料夾 ----------
const spare = () => settings.get('bookmarks.folders', []) || [];
export const makeFolder = (path) => { const p = cleanFolder(path); if (p && !spare().includes(p)) settings.set('bookmarks.folders', [...spare(), p]); return p; };
/** 全部的資料夾，照樹的順序 → [{ path, name, depth, count }]，count 含裡面的子資料夾 */
export function folders(list = bookmarks()) {
  const count = new Map(), add = (path, n) => { const parts = path.split('/'); for (let i = 1; i <= parts.length; i++) { const p = parts.slice(0, i).join('/'); count.set(p, (count.get(p) || 0) + n); } }; for (const b of list) if (b.folder) add(b.folder, 1); for (const p of spare()) if (p) add(p, 0);
  return [...count].map(([path, n]) => ({ path, name: leafOf(path), depth: path.split('/').length - 1, count: n })).sort((a, b) => { const x = a.path.split('/'), y = b.path.split('/'); for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i].localeCompare(y[i], 'zh-Hant', { numeric: true }); return x.length - y.length; });
}
const swapSpare = (fn) => settings.set('bookmarks.folders', [...new Set(spare().map(fn).filter(Boolean))]);
export function renameFolder(from, to) { const next = cleanFolder(to); if (!next || next === from) return; const ids = store.all('bookmark').filter((b) => inFolder(b, from)).map((b) => b.id); many(ids, (b) => ({ folder: next + b.folder.slice(from.length) }), '改資料夾名稱'); swapSpare((p) => (p === from || p.startsWith(from + '/') ? next + p.slice(from.length) : p)); }
/** withItems：連裡面的書籤一起刪；不然就搬到上一層 */
export function dropFolder(path, withItems) { const ids = store.all('bookmark').filter((b) => inFolder(b, path)).map((b) => b.id), up = parentOf(path); if (ids.length) { if (withItems) store.remove(ids, { label: '刪除資料夾' }); else many(ids, (b) => ({ folder: cleanFolder(up + b.folder.slice(path.length)) }), '拿掉資料夾'); } swapSpare((p) => (p === path || p.startsWith(path + '/') ? '' : p)); }
export function tagCounts(list = bookmarks()) { const c = new Map(); for (const b of list) for (const t of b.tags || []) c.set(t, (c.get(t) || 0) + 1); return [...c].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-Hant')); }
export function bySite(list) { const m = new Map(); for (const b of list) { const s = siteOf(b.url) || '其他'; if (!m.has(s)) m.set(s, []); m.get(s).push(b); } return [...m].map(([site, items]) => ({ site, items })).sort((a, b) => b.items.length - a.items.length || a.site.localeCompare(b.site)); }

// ---------- 重複 ----------
const worth = (b) => (b.pinned ? 8 : 0) + (b.desc ? 2 : 0) + (b.folder ? 2 : 0) + Math.min(3, b.tags?.length || 0);
/** 同一頁收了兩次以上的 → [[要留的, 其他…]] */
export function duplicates(list = bookmarks()) { const m = new Map(); for (const b of list) { const k = urlKey(b.url); if (k) (m.get(k) || m.set(k, []).get(k)).push(b); } return [...m.values()].filter((g) => g.length > 1).map((g) => g.sort((a, b) => worth(b) - worth(a) || when(a) - when(b))); }
/** 合成一份：標籤都留著，備註接在一起，釘選和稍後讀有一份有就算 → 收掉幾份 */
export function mergeSame(groups) {
  let n = 0; store.tx('合併重複的書籤', () => { for (const [keep, ...rest] of groups) { const all = [keep, ...rest]; store.update(keep.id, { tags: tagsOf(all.flatMap((b) => b.tags || [])), desc: [...new Set(all.map((b) => b.desc).filter(Boolean))].join('\n'), folder: all.map((b) => b.folder).find(Boolean) || '', pinned: all.some((b) => b.pinned), later: all.some((b) => b.later), savedAt: all.map((b) => b.savedAt || b.createdAt).sort((a, b) => Date.parse(a) - Date.parse(b))[0] }); store.remove(rest.map((b) => b.id)); n += rest.length; } }); return n;
}
/** 哪些網址已經剪下來了 → Map(urlKey → 剪藏的 id) */
export const clipped = () => new Map(store.all('webclip').filter((c) => c.url && !c.part && c.blocks?.length).map((c) => [urlKey(c.url), c.id]));

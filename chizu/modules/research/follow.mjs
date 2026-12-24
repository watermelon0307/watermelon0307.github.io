// 資訊追蹤：RSS 有新文章、筆記改了的時候。自動通知交給自動化，做好後由使用者自己打開。
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';
import { shortId } from '../../core/id.mjs';
import { nowISO, today } from '../../core/time.mjs';
import { prompt, toast, confirm } from '../../core/ui.mjs';
import { cleanUrl, hostOf } from '../clipper/url.mjs';
import { addRoom, addSource, jot } from './data.mjs';

const patch = (roomId, id, fn, opt) => store.update(roomId, (o) => ({ feeds: (o.feeds || []).map((f) => (f.id === id ? { ...f, ...fn(f) } : f)) }), opt), slim = (x, seen) => ({ id: String(x.id || x.link), title: String(x.title || '沒有標題').slice(0, 300), link: x.link || '', at: x.at || '', author: String(x.author || '').slice(0, 100), summary: String(x.summary || '').slice(0, 600), ...(seen ? { seen: true } : null) });
const read = async (url) => { const { readFeed } = await import('../../connect/index.mjs'); return readFeed(url, { limit: 30 }); };
export async function addFeed(roomId, given) {
  const raw = given || (await prompt({ title: '追蹤哪裡？', text: '貼上 RSS 網址。期刊、部落格、播客多半都有。', placeholder: 'https://', ok: '加上', validate: (v) => (cleanUrl(v) ? '' : '這個網址看起來不完整') })), url = raw && cleanUrl(raw); if (!url) return null; if (store.peek(roomId).feeds?.some((f) => f.url === url)) { toast('已經在追蹤了'); return null; } let feed; try { feed = await read(url); }
  catch (e) { if (await confirm({ title: '讀不到這個訂閱', text: `${e.message} 要改成盯著這一頁，有變動時提醒你嗎？`, ok: '盯著這一頁' })) { const { followFlow } = await import('../clipper/follow.mjs'), f = await followFlow({ url, title: hostOf(url) }); go('#/flow/edit/' + f.id); } return null; }
  const f = keepFeed(roomId, url, feed); toast(`開始追蹤「${f.title}」`, { undo: true, icon: 'rss' }); return f;
}
// 剛加進來時只有最近五則算新的，不要一次跳出三十則
function keepFeed(roomId, url, feed) { const f = { id: shortId(6), url, title: String(feed.title || hostOf(url)).slice(0, 120), at: nowISO(), items: feed.items.map((x, i) => slim(x, i >= 5)) }; store.tx('追蹤', () => { store.update(roomId, (o) => ({ feeds: [...(o.feeds || []), f] })); jot(roomId, 'feed', `開始追蹤「${f.title}」`); }); return f; }
/** 給工具用：不跳視窗，讀不到就丟出白話的錯誤。還沒有題目就順便開一個放它 → { feed, room, made } */
export async function startFeed(roomId, url) {
  const had = roomId && store.peek(roomId).feeds?.find((f) => f.url === url); if (had) return { feed: had, room: store.peek(roomId), made: false };
  // 給的是一般網頁、裡面寫了自己的訂閱在哪裡：同一個網站的就直接用那一個
  let at = url, feed; try { feed = await read(url); } catch (e) { at = e.found?.find((x) => hostOf(x) === hostOf(url)); if (!at) throw e; feed = await read(at); }
  return store.tx('追蹤', () => { const id = roomId || addRoom({ title: `${String(feed.title || hostOf(url)).slice(0, 60)} 有什麼新的？` }).id; return { feed: keepFeed(id, at, feed), room: store.peek(id), made: !roomId }; });
}
/** 看一次全部的訂閱 → { fresh, failed:[{ title, why }] } */
export async function checkFeeds(roomId) { let fresh = 0; const failed = []; for (const f of store.peek(roomId).feeds || []) { try { const r = await read(f.url), have = new Set((f.items || []).map((x) => x.id)), add = r.items.map((x) => slim(x)).filter((x) => !have.has(x.id)); fresh += add.length; patch(roomId, f.id, (o) => ({ at: nowISO(), items: [...add, ...(o.items || [])].slice(0, 80) }), { undo: false }); } catch (e) { failed.push({ title: f.title, why: e.message }); } } return { fresh, failed }; }
export const seeFeed = (roomId, id) => patch(roomId, id, (f) => ({ items: f.items.map((x) => ({ ...x, seen: true })) }), { label: '都看過了' });
export function dropFeed(roomId, id) { store.update(roomId, (o) => ({ feeds: o.feeds.filter((f) => f.id !== id) }), { label: '不再追蹤' }); toast('不追蹤了', { undo: true, icon: 'rss' }); }
export function keepItem(roomId, feedId, x) { store.tx('加來源', () => { addSource({ type: 'article', title: x.title, authors: x.author, date: String(x.at || '').slice(0, 10), url: x.link, container: store.peek(roomId).feeds.find((f) => f.id === feedId)?.title, abstract: x.summary, accessed: today() }, { roomId }); patch(roomId, feedId, (f) => ({ items: f.items.map((y) => (y.id === x.id ? { ...y, seen: true } : y)) })); }); toast('加成來源了', { undo: true, icon: 'book-marked' }); }

// 只有「通知自己」一步，執行方式照步驟決定（startMode）：不然每次有新文章都要先按確認才會提醒
async function makeFlow({ title, trigger, step }) { const { blankFlow, addNode, startMode } = await import('../../flow/index.mjs'), { id, createdAt, updatedAt, ...rest } = addNode(blankFlow({ title, trigger, ...startMode() }), 'notification.send', { name: '提醒我', params: { channel: 'app', ...step } }).flow, f = store.create('flow', { ...rest, enabled: false, granted: [], lastRun: null }, { label: '做成自動化' }); toast('做好了，打開它才會開始', { undo: true, icon: 'bell' }); go('#/flow/edit/' + f.id); return f; }
export const rssFlow = (f) => makeFlow({ title: `「${f.title.slice(0, 24)}」有新文章時提醒`, trigger: { type: 'rss', url: f.url }, step: { title: `${f.title.slice(0, 40)} 有新的`, body: '{{trigger.title}}' } });
/** 知識訂閱：某一則筆記改了就通知 */
export const noteFlow = (note) => makeFlow({ title: `「${(note.title || '筆記').slice(0, 24)}」改了時提醒`, trigger: { type: 'note.updated', noteId: note.id, quietMinutes: 10 }, step: { title: `「${(note.title || '筆記').slice(0, 40)}」更新了`, body: '打開看看改了什麼' } });

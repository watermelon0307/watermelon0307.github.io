// 連結還在不在。有自己的轉接才問得到真的狀態；沒有的話，瀏覽器只肯告訴我們「網站有沒有回應」。
import { cleanUrl } from './url.mjs';

export const STATES = {
  ok: { name: '正常', icon: 'circle-check', tone: 'ok' }, moved: { name: '搬家了', icon: 'corner-up-right', tone: 'warn' }, gone: { name: '找不到了', icon: 'circle-x', tone: 'bad' },
  dead: { name: '網站沒有回應', icon: 'wifi-off', tone: 'bad' }, up: { name: '網站還在', icon: 'globe', tone: 'gray' }, closed: { name: '不讓程式看', icon: 'lock', tone: 'gray' }, error: { name: '網站暫時出錯', icon: 'triangle-alert', tone: 'warn' }, bad: { name: '不是網址', icon: 'circle-help', tone: 'bad' }
};
/** 需要處理的才算「失效」：403、429 是網站不讓程式看，人打開多半是好的 */
export const isBroken = (c) => !!c && ['gone', 'dead', 'bad'].includes(c.state);
export function stateOf(status, from, to) {
  if (status === 404 || status === 410 || status === 451) return 'gone'; if ([401, 403, 405, 406, 429, 999].includes(status)) return 'closed'; if (status >= 500) return 'error';
  if (status >= 200 && status < 400) { if (to && from) { try { const a = new URL(from), b = new URL(to); if (a.pathname.length > 1 && b.pathname === '/' && a.hostname.replace(/^www\./, '') === b.hostname.replace(/^www\./, '')) return 'gone'; if (a.hostname.replace(/^www\./, '') !== b.hostname.replace(/^www\./, '')) return 'moved'; } catch { /* 網址看不懂就當正常 */ } } return 'ok'; }
  return 'gone';
}

async function ping(url, ms) {                                                      // 不看內容，只知道有沒有連上
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms); try { await fetch(url, { mode: 'no-cors', cache: 'no-store', referrerPolicy: 'no-referrer', credentials: 'omit', redirect: 'follow', signal: c.signal }); return 'up'; } catch { return 'dead'; } finally { clearTimeout(t); }
}
/** 看一個 → { at, state, code, to }。sure：真的問到了狀態（不是只看網站在不在） */
export async function checkOne(raw, { signal } = {}) {
  const url = cleanUrl(raw), at = new Date().toISOString(); if (!url) return { at, state: 'bad', sure: true };
  const { request, relayUrl } = await import('../../connect/index.mjs');
  if (relayUrl()) {
    try { const r = await request(url, { method: 'GET', as: 'none', timeout: 15, relay: true, accept: [400, 401, 403, 404, 405, 406, 410, 429, 451, 500, 502, 503, 504, 999], signal }); return { at, state: stateOf(r.status, url, r.url), code: r.status, sure: true }; }
    catch (e) { if (e.name === 'AbortError') throw e; if (e.code === 'offline') throw e; }                       // 轉接不放行這個網站：退回只看網站在不在
  }
  if (signal?.aborted) throw Object.assign(new Error('停下來了'), { name: 'AbortError' });
  return { at, state: await ping(url, 12000), sure: false };
}
/** 一次看很多個：同時最多 6 個，同一個網站排隊。onEach(id, 結果) */
export async function checkMany(items, { signal, onEach } = {}) {
  if (navigator.onLine === false) throw new Error('現在離線，沒辦法檢查。連上網路後再試。');
  const left = items.slice(), busy = new Set(), host = (u) => { try { return new URL(u).host; } catch { return ''; } }; let done = 0;
  const next = () => { const i = left.findIndex((x) => !busy.has(host(x.url))); return i < 0 ? null : left.splice(i, 1)[0]; };
  const work = async () => { while (left.length && !signal?.aborted) { const it = next(); if (!it) { await new Promise((r) => setTimeout(r, 120)); continue; } const h = host(it.url); busy.add(h); try { const r = await checkOne(it.url, { signal }); onEach?.(it.id, r, ++done); } catch (e) { if (e.name === 'AbortError') return; if (e.code === 'offline') { left.length = 0; throw new Error('連線斷了，先檢查到這裡。'); } } finally { busy.delete(h); } } };
  await Promise.all(Array.from({ length: Math.min(6, items.length) }, work)); return done;
}

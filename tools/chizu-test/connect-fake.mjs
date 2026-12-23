// 第三方連接的測試共用：本機的假伺服器（記住收到的每個請求），以及把固定主機（api.github.com 這類）改接到假伺服器。
import { createServer } from 'node:http';

const bodyOf = async (req) => { const parts = []; for await (const p of req) parts.push(p); return Buffer.concat(parts); };
/** handler({ method, path, query, headers, body, text, json }, hits) → { status, headers, body（物件會變 JSON） } 或 'hang'（永遠不回） */
export async function fake(handler, { cors = false } = {}) {
  const hits = [], open = new Set();
  const server = createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x'), body = await bodyOf(req), hit = { method: req.method, path: decodeURIComponent(u.pathname), raw: u.pathname, query: Object.fromEntries(u.searchParams), search: u.search, headers: req.headers, body, get text() { return body.toString('utf8'); }, get json() { try { return JSON.parse(body.toString('utf8') || 'null'); } catch { return null; } } };
    const allow = cors ? { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': req.headers['access-control-request-headers'] || '*', 'Access-Control-Allow-Methods': 'GET, HEAD, POST, PUT, PATCH, DELETE, PROPFIND, REPORT, MKCOL', 'Access-Control-Expose-Headers': '*' } : {};
    if (req.method === 'OPTIONS') { res.writeHead(cors ? 204 : 405, allow); res.end(); return; }
    hits.push(hit);
    let out; try { out = await handler(hit, hits); } catch (e) { out = { status: 500, body: 'fake ' + (e.stack || e) }; }
    if (out === 'hang') { open.add(res); return; }
    if (out === 'drop') { req.socket.destroy(); return; }
    const { status = 200, headers = {}, body: b = '' } = out || {}, raw = Buffer.isBuffer(b) || typeof b === 'string', data = raw ? b : JSON.stringify(b);
    res.writeHead(status, { ...(raw ? {} : { 'Content-Type': 'application/json; charset=utf-8' }), ...allow, ...headers });
    res.end([204, 304].includes(status) || req.method === 'HEAD' ? undefined : data);
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const url = `http://127.0.0.1:${server.address().port}`;
  return { url, hits, last: () => hits.at(-1), close: () => { for (const r of open) r.destroy(); server.closeAllConnections?.(); return new Promise((ok) => server.close(ok)); } };
}
/** 連到這些主機的請求都改送到假伺服器，路徑前面加上主機名稱：/api.github.com/user。回傳還原的函式 */
export function reroute(url, hosts) {
  const real = globalThis.fetch;
  globalThis.fetch = (target, o) => { const u = new URL(typeof target === 'string' || target instanceof URL ? target : target.url); return hosts.some((h) => u.hostname === h || u.hostname.endsWith('.' + h)) ? real(`${url}/${u.hostname}${u.pathname}${u.search}`, o?.body instanceof ReadableStream ? { ...o, duplex: 'half' } : o) : real(target, o); };
  return () => { globalThis.fetch = real; };
}
// Node 沒有瀏覽器的儲存空間：設定放記憶體就好；沒有 IndexedDB 的提醒不需要看到
const kept = new Map();
globalThis.localStorage ??= { getItem: (k) => kept.get(String(k)) ?? null, setItem: (k, v) => { kept.set(String(k), String(v)); }, removeItem: (k) => { kept.delete(String(k)); }, clear: () => kept.clear(), key: (i) => [...kept.keys()][i] ?? null, get length() { return kept.size; } };
const Channel = globalThis.BroadcastChannel; globalThis.BroadcastChannel = class extends Channel { constructor(name) { super(name); this.unref?.(); } };   // 不然頻道開著，測試跑完也不會結束
for (const level of ['warn', 'error']) { const real = console[level]; console[level] = (...a) => { if (!/資料庫開不了|indexedDB/i.test(a.map(String).join(' '))) real(...a); }; }

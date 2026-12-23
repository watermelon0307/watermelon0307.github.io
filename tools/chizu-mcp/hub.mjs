// 中間站：一邊是芝芝開著的分頁（WebSocket），一邊是終端機、腳本和 MCP（HTTP）。只聽 127.0.0.1。
import { createServer } from 'node:http';
import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { wrap, acceptOf } from './ws.mjs';

const mac = (key, text) => createHmac('sha256', key).update(text).digest('hex'), same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); }, hex = (n) => randomBytes(n).toString('hex');
const LOCAL = /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/, HOST = /^(?:localhost|127\.0\.0\.1)(?::\d+)?$/;
const bad = (status, message) => Object.assign(new Error(message), { status });

/** conf：{ port, token, peers:[{ id, name, key }], origins:[…] }；save(conf) 寫回檔案；say(文字) 給人看的訊息 */
export function createHub({ conf, save, say = () => {}, name = '電腦上的程式', wait = 120000 }) {
  let page = null, code = null, n = 0; const calls = new Map(), okOrigin = (o) => LOCAL.test(o || '') || conf.origins.includes(o);
  const status = () => ({ connected: !!page, paired: conf.peers.length > 0, port: conf.port, code: code && Date.now() < code.until ? code.text : null });
  function newCode() { code = { text: String(randomInt(1e8)).padStart(8, '0'), until: Date.now() + 5 * 60000, tries: 0 }; return code.text; }
  /** 請芝芝做一件事 */
  function call(method, params = {}) { return new Promise((ok, no) => { if (!page) return no(bad(503, conf.peers.length ? '芝芝沒有連上。打開芝芝的分頁，到「開發者中心 › 連接」看看是不是關著' : '還沒有配對。先執行 pair，再到芝芝的「開發者中心 › 連接」輸入數字')); const id = ++n, t = setTimeout(() => { calls.delete(id); no(bad(504, '等太久了。可能芝芝正在問你同不同意，看一下芝芝的畫面')); }, wait); calls.set(id, { ok, no, t }); page.send(JSON.stringify({ type: 'call', id, method, params })); }); }

  // ---------- 芝芝這一頭 ----------
  function talk(ws) {
    let peer = null, nonce = null, ready = false; const say1 = (m) => ws.send(JSON.stringify(m)), no = (error, c) => { say1({ type: 'no', error, code: c }); setTimeout(() => ws.close(1008), 50); }, late = setTimeout(() => !ready && ws.close(1008), 10000);
    ws.onText = (text) => {
      let m; try { m = JSON.parse(text); } catch { return ws.close(1007); }
      if (ready) { if (m.type === 'reply' && calls.has(m.id)) { const c = calls.get(m.id); calls.delete(m.id); clearTimeout(c.t); if (m.error) c.no(bad(400, String(m.error))); else c.ok(m.value); } return; }
      if (m.type === 'pair') {
        if (!code || Date.now() > code.until) return no('這組數字過期了，在終端機重新執行 pair'); if (++code.tries > 5) { code = null; return no('試太多次了，重新執行 pair 換一組數字'); } if (!/^[0-9a-f]{32}$/.test(m.nonce) || !same(m.mac, mac(code.text, 'web|' + m.nonce))) return no('數字不對，再看一次終端機');
        const p = { id: hex(6), name, key: hex(32) }; conf.peers = [...conf.peers, p].slice(-5); save(conf); say1({ type: 'paired', id: p.id, name, key: p.key, mac: mac(code.text, `mcp|${m.nonce}|${p.id}|${p.key}`) }); code = null; say('配對好了'); return;
      }
      if (m.type === 'hello') { peer = conf.peers.find((p) => p.id === m.id); if (!peer || !/^[0-9a-f]{32}$/.test(m.nonce)) return no('這邊沒有配對過，要重新配對', 'pair'); nonce = hex(16); return say1({ type: 'challenge', nonce, mac: mac(Buffer.from(peer.key, 'hex'), 'mcp|' + m.nonce) }); }
      if (m.type === 'auth' && peer && nonce && same(m.mac, mac(Buffer.from(peer.key, 'hex'), 'web|' + nonce))) { ready = true; clearTimeout(late); page?.close(4000); page = ws; say('芝芝連上了'); return say1({ type: 'ready' }); } no('沒有通過驗證');
    };
    ws.onClose = () => { clearTimeout(late); if (page === ws) { page = null; for (const c of calls.values()) { clearTimeout(c.t); c.no(bad(503, '芝芝的分頁關掉了')); } calls.clear(); say('芝芝離線了'); } };
  }

  // ---------- 終端機、腳本這一頭 ----------
  const body = (req) => new Promise((ok, no) => { let s = '', big = 0; req.on('data', (d) => { big += d.length; if (big > 20 << 20) { no(bad(413, '內容太大了')); req.destroy(); } else s += d; }); req.on('end', () => { try { ok(s ? JSON.parse(s) : {}); } catch { no(bad(400, '內容不是 JSON')); } }); req.on('error', no); });
  async function rest(req, url) {
    const [v, what, a] = url.pathname.split('/').filter(Boolean).map(decodeURIComponent), q = Object.fromEntries(url.searchParams), m = req.method; if (v !== 'v1') throw bad(404, '沒有這個網址，看 README 的清單');
    if (what === 'status' && m === 'GET') return status(); if (what === 'pair' && m === 'POST') return { code: newCode() }; if (what === 'tools' && !a) return call('tools.list', { q: q.q || '', limit: +q.limit || undefined }); if (what === 'tools' && m === 'POST') return call('tools.call', { name: a, args: await body(req) }); if (what === 'kinds') return call('kinds.list');
    if (what === 'call' && m === 'POST') { const b = await body(req); return call(b.method, b.params); }
    if (what === 'objects' && a) { if (m === 'GET') return a.includes('_') ? call('data.get', { id: a }) : call('data.list', { kind: a, ...q, ...(q.limit && { limit: +q.limit }), ...(q.where && { where: JSON.parse(q.where) }) }); if (m === 'POST') return call('data.create', { kind: a, data: await body(req) }); if (m === 'PATCH') return call('data.update', { id: a, patch: await body(req) }); if (m === 'DELETE') return call('data.remove', { id: a }); } throw bad(404, '沒有這個網址，看 README 的清單');
  }
  const server = createServer(async (req, res) => {
    const out = (status, x) => { res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }); res.end(JSON.stringify(x)); };
    // 網頁不能從這裡進來：瀏覽器送的一定帶 Origin，網域綁過來的 Host 也不會是本機
    if (req.headers.origin || !HOST.test(req.headers.host || '')) return out(403, { error: '這個入口不給網頁用' }); if (!same(req.headers.authorization || '', 'Bearer ' + conf.token)) return out(401, { error: '沒有帶對的 Token，用 token 指令看' });
    try { out(200, (await rest(req, new URL(req.url, 'http://127.0.0.1'))) ?? null); } catch (e) { out(e.status || 500, { error: e.message }); }
  });
  server.on('upgrade', (req, socket, head) => {
    const key = req.headers['sec-websocket-key']; if (req.url !== '/chizu' || !key || !HOST.test(req.headers.host || '') || !okOrigin(req.headers.origin)) { socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); return; }
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${acceptOf(key)}\r\n\r\n`); talk(wrap(socket, head));
  });
  return { call, status, newCode, server, listen: () => new Promise((ok, no) => { server.once('error', no); server.listen(conf.port, '127.0.0.1', () => { conf.port = server.address().port; ok(conf.port); }); }), close: () => { page?.close(1001); server.closeAllConnections?.(); return new Promise((r) => server.close(r)); } };
}
/** 已經有另一個中間站開著：透過 HTTP 請它做，介面和上面一樣 */
export function remoteHub(conf) {
  const ask = async (path, { method = 'GET', json } = {}) => { let r; try { r = await fetch(`http://127.0.0.1:${conf.port}/v1/${path}`, { method, headers: { authorization: 'Bearer ' + conf.token, ...(json !== undefined && { 'content-type': 'application/json' }) }, body: json === undefined ? undefined : JSON.stringify(json) }); } catch { throw bad(503, '中間站沒有開。先執行 serve，或打開設定好的 MCP 用戶端'); } const d = await r.json().catch(() => ({})); if (!r.ok) throw bad(r.status, d.error || `錯誤 ${r.status}`); return d; };
  return { call: (method, params) => ask('call', { method: 'POST', json: { method, params } }), status: () => ask('status'), newCode: async () => (await ask('pair', { method: 'POST' })).code, close: async () => {} };
}

// HTTP API：沒有列在清單上的服務，自己填網址和金鑰。一個連線就是一個服務，流程裡只要寫後半段路徑。
import { defineService } from '../registry.mjs';
import { basicAuth } from '../http.mjs';
import { tidyUrl } from '../dav.mjs';
import { fail } from '../errors.mjs';

const NAME = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;
// 「/items?x=1」接在連線的網址後面；寫完整網址時，主機一定要一樣，金鑰才不會被送到別的地方
function urlOf(conn, path) {
  const base = conn.config.url, s = String(path || '').trim(); if (!s) return new URL(base.replace(/\/$/, '') || base);
  if (/^https?:\/\//i.test(s)) { const u = new URL(s); if (u.host !== new URL(base).host) throw fail('denied', `「${conn.name}」只能連到 ${new URL(base).host}`, { steps: [`要連 ${u.host} 的話，另外建立一個連線`] }); return u; }
  const u = new URL(base), [p, q] = s.split(/\?(.*)/s); u.pathname = u.pathname.replace(/\/+$/, '') + '/' + p.replace(/^\/+/, ''); u.search = q ? '?' + q : ''; return u;
}
async function sign(conn, { url, headers = {} }) {
  const u = urlOf(conn, url), c = conn.config, at = u.href, out = { ...(c.headers || {}), ...headers }, query = {};
  if (c.auth === 'bearer') out.Authorization = `Bearer ${await conn.secret('key', at)}`;
  if (c.auth === 'header') out[c.keyName || 'X-API-Key'] = await conn.secret('key', at);
  if (c.auth === 'query') query[c.keyName || 'key'] = await conn.secret('key', at);
  if (c.auth === 'basic') out.Authorization = basicAuth(c.user || '', conn.has('password') ? await conn.secret('password', at) : '');
  return { url: at, headers: out, query };
}
async function call(conn, path, { headers, query = {}, ...o } = {}) { const t = await sign(conn, { url: path, headers }); return conn.fetch(t.url, { ...o, headers: t.headers, query: { ...query, ...t.query }, as: 'text' }); }
const result = (r) => { const text = r.data || ''; let data = null; if (/json/.test(r.type) || /^\s*[[{]/.test(text)) { try { data = JSON.parse(text); } catch { /* 當成文字 */ } } return { data: data ?? text, text, status: r.status }; };
const OUT = [{ id: 'data', name: '回來的資料', type: 'json', sample: { ok: true, items: [{ id: 1, title: '範例' }] } }, { id: 'text', name: '原始文字', type: 'text', sample: '{"ok":true}' }, { id: 'status', name: '狀態碼', type: 'number', sample: 200 }];
const PATH = { id: 'path', label: '路徑', type: 'text', vars: true, placeholder: '/v1/items', hint: '接在連線的網址後面' }, QUERY = { id: 'query', label: '網址參數', type: 'map', vars: true, advanced: true };
function bodyOf(p) {
  const v = p.body; if (v === undefined || v === null || v === '') return {};
  if (p.as === 'text') return { body: String(v), headers: { 'Content-Type': 'text/plain; charset=utf-8' } };
  let data = v; if (typeof v === 'string') { try { data = JSON.parse(v); } catch { throw fail('bad', '內容不是正確的 JSON', { steps: ['檢查引號和逗號，格式像 { "title": "買牛奶" }', '本來就是一般文字的話，把「內容格式」改成文字'] }); } }
  return p.as === 'form' ? { form: data } : { json: data };
}
export default defineService({
  id: 'http', name: 'HTTP API', icon: 'braces', group: 'dev', desc: '清單上沒有的服務，自己填網址和金鑰', keywords: 'api rest 自訂 網址 webhook 金鑰',
  how: 'direct', cors: 'needs-setup', prep: '對方要允許網頁連線',
  why: '能不能連要看對方。很多服務只讓伺服器連，不讓網頁連：按測試就會知道。',
  auth: {
    type: 'token',
    fields: [
      { id: 'url', label: '網址', type: 'url', required: true, placeholder: 'https://api.example.com/v1', hint: '每次都一樣的那一段就好' },
      { id: 'auth', label: '怎麼驗證', type: 'select', default: 'bearer', options: [{ v: 'bearer', label: 'Bearer 權杖' }, { v: 'header', label: '放在標頭' }, { v: 'query', label: '放在網址參數' }, { v: 'basic', label: '帳號密碼' }, { v: 'none', label: '不用驗證' }] },
      { id: 'keyName', label: '名稱', type: 'text', required: true, when: (c) => ['header', 'query'].includes(c.auth), placeholder: 'X-API-Key', hint: '對方說明裡寫的標頭或參數名稱' },
      { id: 'key', label: '金鑰', type: 'secret', secret: true, required: true, when: (c) => ['bearer', 'header', 'query'].includes(c.auth) },
      { id: 'user', label: '帳號', type: 'text', required: true, when: (c) => c.auth === 'basic' }, { id: 'password', label: '密碼', type: 'secret', secret: true, when: (c) => c.auth === 'basic' },
      { id: 'test', label: '測試用的路徑', type: 'text', placeholder: '/me', hint: '一個讀得到東西的位置，用來確認金鑰對不對' },
      { id: 'headers', label: '每次都要帶的標頭', type: 'map', advanced: true, hint: '不要把金鑰寫在這裡' }
    ],
    help: [{ text: '在那個服務的開發者頁面拿到 API 的網址和金鑰。' }, { text: '看它的說明，金鑰要放在哪裡，照著選。最常見的是 Bearer 權杖。' }, { text: '是你自己的伺服器時，在前面加上允許網頁連線的設定。', recipe: 'web' }]
  },
  corsHelp: { steps: ['是你自己的伺服器：加上下面這幾行', '是別人的服務：它不讓網頁連，就只能走 MCP 或自己的轉接', '已經加過的話，再檢查一次金鑰：有些伺服器在金鑰錯的時候不會帶這些標頭'] },
  other: [{ title: '自己的轉接', text: '對方不讓網頁連時用', open: 'relay' }, { title: 'MCP 工具', text: '看看有沒有人做好那個服務的 MCP', open: 'mcp' }],
  tidy(c) { const { headers, ...o } = c, h = Object.fromEntries(Object.entries(headers || {}).filter(([k]) => k.trim())), bad = [...Object.keys(h), ...(['header'].includes(c.auth) && c.keyName ? [c.keyName] : [])].find((k) => !NAME.test(k)); if (bad) throw fail('bad', `「${bad}」不能當標頭名稱`, { steps: ['標頭名稱只能用英文、數字和減號'] }); return { ...o, url: tidyUrl(c.url).replace(/\/$/, ''), headers: h }; },
  sign,
  async test(conn) {
    const host = new URL(conn.config.url).host, r = await call(conn, conn.config.test || '', { accept: conn.config.test ? [] : [400, 404, 405, 422], timeout: 20 });
    return { name: host, who: host, note: r.status < 300 ? '' : '', warn: r.status >= 400 ? `連得到，但這個網址回 ${r.status}。填一個「測試用的路徑」，才能確認金鑰對不對` : '' };
  },
  actions: [
    { id: 'get', name: '讀取 API', desc: '從這個服務讀資料', icon: 'download', level: 'read', fields: [PATH, QUERY], outputs: OUT, run: async (conn, p, o) => result(await call(conn, p.path, { query: p.query, signal: o.signal, timeout: 45 })) },
    { id: 'send', name: '送出到 API', desc: '把資料送到這個服務', icon: 'upload', level: 'external', fields: [{ id: 'method', label: '方法', type: 'select', default: 'POST', options: ['POST', 'PUT', 'PATCH', 'DELETE'].map((v) => ({ v, label: v })) }, PATH, { id: 'as', label: '內容格式', type: 'select', default: 'json', options: [{ v: 'json', label: 'JSON' }, { v: 'form', label: '表單' }, { v: 'text', label: '文字' }] }, { id: 'body', label: '內容', type: 'json', vars: true, placeholder: '{ "title": "{{summary.text}}" }' }, QUERY], outputs: OUT, preview: (p) => `會用 ${p.method || 'POST'} 送到 ${p.path || '連線的網址'}${p.body ? `：\n${(typeof p.body === 'string' ? p.body : JSON.stringify(p.body, null, 2)).slice(0, 400)}` : ''}`, run: async (conn, p, o) => result(await call(conn, p.path, { method: p.method || 'POST', query: p.query, ...bodyOf(p), signal: o.signal, timeout: 60 })) }
  ]
});

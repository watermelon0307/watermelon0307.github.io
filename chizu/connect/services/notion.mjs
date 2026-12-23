// Notion：找頁面、讀內容、查資料庫、建立頁面。
// Notion 的官方介面不允許網頁直接連，所以有兩條路：這台電腦上的 MCP（官方開源的那一個），或使用者自己的轉接。
import { defineService } from '../registry.mjs';
import { fail, fromStatus } from '../errors.mjs';
import { toNotion, titleIn, fromNotion, valueOf, propOf, richPlain } from '../notion-blocks.mjs';

const API = 'https://api.notion.com/v1/', VERSION = '2022-06-28';
export const MCP_COMMAND = 'NOTION_TOKEN=你的權杖 WARMTH_BRIDGE_TOKEN=自己取的密語 node tools/mcp-bridge/bridge.mjs --port 8810 -- npx -y @notionhq/notion-mcp-server';
// 頁面網址最後那 32 碼就是編號；使用者通常會整串貼上
export function idOf(value, what = '頁面') {
  const s = String(value || '').trim().replace(/[?#].*$/, ''), m = /([0-9a-f]{8})-?([0-9a-f]{4})-?([0-9a-f]{4})-?([0-9a-f]{4})-?([0-9a-f]{12})$/i.exec(s);
  if (!m) throw fail('bad', `看不懂這個${what}`, { steps: [`在 Notion 打開那個${what}，按「共享 → 拷貝連結」，整串貼上`] });
  return m.slice(1).join('-').toLowerCase();
}
// 兩條路做的是同一件事：一個走官方網址，一個叫 MCP 工具（工具名稱是官方介面的操作名稱）
const OPS = {
  self: { method: 'GET', path: () => 'users/me', tools: ['API-get-self'] },
  search: { method: 'POST', path: () => 'search', tools: ['API-post-search'] },
  page: { method: 'GET', path: (a) => `pages/${a.page_id}`, tools: ['API-retrieve-a-page'], keys: ['page_id'] },
  kids: { method: 'GET', path: (a) => `blocks/${a.block_id}/children`, tools: ['API-get-block-children'], keys: ['block_id'] },
  database: { method: 'GET', path: (a) => `databases/${a.database_id}`, tools: ['API-retrieve-a-database'], keys: ['database_id'] },
  query: { method: 'POST', path: (a) => `databases/${a.database_id}/query`, tools: ['API-post-database-query'], keys: ['database_id'] },
  source: { tools: ['API-retrieve-a-data-source'] }, querySource: { tools: ['API-query-data-source'] },     // 新版 MCP 把資料庫拆成資料來源
  create: { method: 'POST', path: () => 'pages', tools: ['API-post-page'] },
  append: { method: 'PATCH', path: (a) => `blocks/${a.block_id}/children`, tools: ['API-patch-block-children'], keys: ['block_id'] }
};
const NAMES = { self: '確認身分', search: '找頁面', page: '讀取頁面', kids: '讀取內容', database: '讀取資料庫', query: '查資料庫', source: '讀取資料庫', querySource: '查資料庫', create: '建立頁面', append: '寫入內容' };
async function serverOf(conn) {
  const { mcp } = await import('../../ai/mcp.mjs'), w = await mcp(), s = w.server(conn.config.server);
  if (!s) throw fail('missing', '找不到這一台 MCP 服務', { steps: ['可能已經移除了，到這個連線的設定重新選一次'] });
  if (!s.on) throw fail('setup', `「${s.name}」這台 MCP 服務是關著的`, { steps: ['到「MCP 工具」把它打開'], open: 'mcp' });
  return { w, s };
}
const has = (s, op) => OPS[op].tools.find((n) => s.tools?.some((t) => t.name === n));
async function viaMcp(conn, op, args, { signal } = {}) {
  const { w, s } = await serverOf(conn), tool = has(s, op);
  if (!tool) throw fail('unsupported', `「${s.name}」沒有提供這個功能`, { steps: ['確認接的是 Notion 官方的 notion-mcp-server', '到「MCP 工具」按重新整理，更新工具清單'] });
  // MCP 的權限由使用者在「MCP 工具」開關，這裡不能替他打開
  const need = s.tools.find((t) => t.name === tool).need, gate = w.gate(need), what = w.PERMS.find((x) => x.k === need)?.n || need;
  if (!gate.ok) throw fail('denied', `「${NAMES[op]}」在 MCP 那邊歸在「${what}」，這一項還沒打開`, { detail: `${tool}：${gate.why}`, steps: [`到「MCP 工具」的「它們可以做什麼」，打開「${what}」，再試一次`, '這一項是所有 MCP 服務共用的。不想打開的話，改用「自己的轉接」'], open: 'mcp' });
  let r; try { r = await w.run(s.id, tool, args, { confirmed: true, signal }); } catch (e) { throw signal?.aborted ? fail('stopped', '已經停止') : fail('unreachable', `「${s.name}」沒有回應`, { detail: e.message, steps: ['確認電腦上的 MCP 程式還開著', '到「MCP 工具」測試這一台'], open: 'mcp' }); }
  let data = r.structured; if (!data) { try { data = JSON.parse(r.text); } catch { data = null; } }
  if (!r.ok || data?.object === 'error' || data?.status >= 400) throw data?.status ? fromStatus(data.status, { name: 'Notion', detail: data.message, hints: conn.service.errors }) : fail('tool', 'Notion 沒有做到', { detail: r.text, steps: ['照下面的原始訊息檢查'] });
  if (!data) throw fail('format', '回來的內容看不懂', { detail: String(r.text).slice(0, 200), steps: ['確認接的是 Notion 官方的 notion-mcp-server'] });
  return data;
}
async function viaRest(conn, op, args, { signal, timeout = 30 } = {}) {
  const { method, path, keys = [] } = OPS[op], url = API + path(args), rest = Object.fromEntries(Object.entries(args).filter(([k, v]) => !keys.includes(k) && v !== undefined));
  return (await conn.fetch(url, { method, signal, timeout, relay: true, headers: { Authorization: `Bearer ${await conn.secret('token', url)}`, 'Notion-Version': VERSION }, ...(method === 'GET' ? { query: rest } : { json: rest }) })).data;
}
const call = (conn, op, args = {}, o) => (conn.config.mode === 'relay' ? viaRest : viaMcp)(conn, op, args, o);

const titleOf = (o) => (o.object === 'page' ? richPlain(Object.values(o.properties || {}).find((p) => p.type === 'title')?.title) : richPlain(o.title)) || '（沒有標題）';
const pageOf = (o) => ({ id: o.id, title: titleOf(o), kind: o.object === 'page' ? '頁面' : '資料庫', url: o.url || '', at: o.last_edited_time || null });
const rowOf = (o) => ({ ...Object.fromEntries(Object.entries(o.properties || {}).filter(([, p]) => p.type !== 'title').map(([k, p]) => [k, valueOf(p)])), id: o.id, title: titleOf(o), url: o.url || '', at: o.last_edited_time || null });
const listText = (l) => l.map((p) => `- [${p.title}](${p.url})`).join('\n');

async function search(conn, p, o) {
  const pages = []; let start_cursor;
  do {
    const r = await call(conn, 'search', { query: p.query || undefined, page_size: Math.min(100, p.limit || 20), start_cursor, sort: { direction: 'descending', timestamp: 'last_edited_time' } }, o);
    pages.push(...(r.results || []).map(pageOf).filter((x) => p.what === 'all' || !p.what || x.kind === { page: '頁面', database: '資料庫' }[p.what])); start_cursor = r.has_more ? r.next_cursor : null;
  } while (start_cursor && pages.length < p.limit);
  const out = pages.slice(0, p.limit || 20); return { pages: out, count: out.length, text: listText(out) };
}
// 一頁的內容是一層一層要的；太長的頁面只讀前面一段，並在紀錄裡說清楚
async function tree(conn, block_id, o, state, depth = 0) {
  const out = []; let start_cursor;
  do {
    const r = await call(conn, 'kids', { block_id, page_size: 100, start_cursor }, o); out.push(...(r.results || [])); state.left -= r.results?.length || 0; start_cursor = r.has_more ? r.next_cursor : null;
  } while (start_cursor && state.left > 0);
  if (start_cursor) state.cut = true;
  for (const b of out) if (b.has_children && !/^child_/.test(b.type)) { if (depth > 3 || state.left <= 0) { state.cut = true; break; } b.kids = await tree(conn, b.id, o, state, depth + 1); }
  return out;
}
async function readPage(conn, p, o) {
  const page_id = idOf(p.page), page = await call(conn, 'page', { page_id }, o), state = { left: 600, cut: false }, blocks = await tree(conn, page_id, o, state);
  if (state.cut) o.log?.('這一頁很長，只讀了前面的部分', 'warn');
  return { text: fromNotion(blocks), title: titleOf(page), url: page.url };
}
// 新版的 MCP 只能查「資料來源」；一個資料庫通常只有一個來源
async function sourceOf(conn, database_id, o) {
  if (conn.config.mode === 'relay') return null;
  const { s } = await serverOf(conn); if (has(s, 'query') || !has(s, 'querySource')) return null;
  const d = await call(conn, 'database', { database_id }, o); return d.data_sources?.[0]?.id || database_id;
}
async function query(conn, p, o) {
  const database_id = idOf(p.database, '資料庫'), data_source_id = await sourceOf(conn, database_id, o), rows = []; let start_cursor;
  do {
    const more = { page_size: Math.min(100, p.limit || 50), start_cursor }, r = data_source_id ? await call(conn, 'querySource', { data_source_id, ...more }, o) : await call(conn, 'query', { database_id, ...more }, o);
    rows.push(...(r.results || []).map(rowOf)); start_cursor = r.has_more ? r.next_cursor : null;
  } while (start_cursor && rows.length < p.limit);
  const out = rows.slice(0, p.limit || 50); return { rows: out, count: out.length, text: listText(out) };
}
async function appendAll(conn, block_id, blocks, o) { for (let i = 0; i < blocks.length; i += 90) await call(conn, 'append', { block_id, children: blocks.slice(i, i + 90) }, o); }
// 建在頁面底下只要標題；建在資料庫裡要先看它有哪些欄位，才知道標題叫什麼、值要寫成什麼型別
async function createPage(conn, p, o) {
  const id = idOf(p.parent), first = titleIn(p.content), title = String(p.title || first || '未命名').slice(0, 2000), blocks = toNotion(p.content, { title: first === title }), text = [{ type: 'text', text: { content: title } }]; let parent = { page_id: id }, properties = { title: { title: text } };
  const page = await call(conn, 'page', { page_id: id }, o).catch((e) => { if (['notfound', 'bad'].includes(e.code)) return null; throw e; });
  if (!page) {
    const source = await sourceOf(conn, id, o), box = source ? await call(conn, 'source', { data_source_id: source }, o) : await call(conn, 'database', { database_id: id }, o), props = box.properties || {};
    parent = source ? { type: 'data_source_id', data_source_id: source } : { database_id: id }; properties = {};
    for (const [name, def] of Object.entries(props)) { const v = def.type === 'title' ? title : p.props?.[name]; if (v === undefined || v === '') continue; const made = propOf(def.type, v); if (made) properties[name] = made; else o.log?.(`「${name}」是自動產生的欄位，沒有寫入`, 'warn'); }
    for (const name of Object.keys(p.props || {})) if (!props[name]) o.log?.(`資料庫裡沒有「${name}」這個欄位，沒有寫入`, 'warn');
  }
  const made = await call(conn, 'create', { parent, properties, children: blocks.slice(0, 90) }, o);
  if (blocks.length > 90) await appendAll(conn, made.id, blocks.slice(90), o);
  return { url: made.url || '', id: made.id };
}
async function test(conn) {
  if (conn.config.mode !== 'relay') { const { s } = await serverOf(conn); if (!has(s, 'search')) throw fail('unsupported', `「${s.name}」不是 Notion 的 MCP 服務`, { steps: ['選 Notion 官方的 notion-mcp-server 那一台', '剛加好的話，到「MCP 工具」按重新整理'] }); }
  const me = await call(conn, 'self', {}, { timeout: 20 }).catch((e) => { if (['unsupported', 'denied'].includes(e.code)) return null; throw e; }), { results } = await call(conn, 'search', { page_size: 5 }, { timeout: 20 });
  return { who: me?.bot?.workspace_name || me?.name || 'Notion', note: '', warn: results?.length ? '' : '連上了，但看不到任何頁面。到 Notion 打開要用的頁面，在右上角「⋯ → 連接」加入你的整合' };
}
const PAGE = { id: 'page', label: '頁面', type: 'text', required: true, vars: true, placeholder: '貼上頁面的連結' };
export default defineService({
  id: 'notion', name: 'Notion', logo: 'notion', group: 'notes', desc: '找頁面、讀資料庫、把整理好的內容寫回去', keywords: '筆記 資料庫 workspace wiki',
  hosts: ['api.notion.com'], how: 'mcp', cors: 'blocked', reach: 'mcp',
  why: 'Notion 的官方介面不允許網頁直接連，換任何 App 都一樣。芝芝走的是 Notion 官方的 MCP：在你自己的電腦上開一個小程式，芝芝跟它說話。也可以改用「自己的轉接」。',
  auth: {
    type: 'token',
    fields: [
      { id: 'mode', label: '怎麼連', type: 'select', default: 'mcp', options: [{ v: 'mcp', label: '這台電腦上的 MCP' }, { v: 'relay', label: '自己的轉接' }] },
      { id: 'server', label: 'MCP 服務', type: 'mcp', match: 'API-post-search', required: true, when: (c) => c.mode !== 'relay', hint: '先在「MCP 工具」加好，再回來選' },
      { id: 'token', label: '整合的權杖', type: 'secret', secret: true, required: true, when: (c) => c.mode === 'relay', placeholder: 'ntn_…' }
    ],
    help: [
      { text: '在 Notion 建立一個內部整合，複製它的權杖。要能寫入的話，把「插入內容」也打開。', link: { label: '建立整合', url: 'https://www.notion.so/profile/integrations' } },
      { text: '打開要給芝芝用的頁面，按右上角「⋯ → 連接」，加入剛剛的整合。沒加的頁面它看不到。' },
      { when: (c) => c.mode !== 'relay', text: '在電腦上裝好 Node.js，下載橋接器，用這行啟動 Notion 官方的 MCP。密語自己取一串長的字。', copy: MCP_COMMAND, link: { label: '下載橋接器', url: 'https://github.com/watermelon0307/watermelon0307.github.io/tree/main/tools/mcp-bridge' } },
      { when: (c) => c.mode !== 'relay', text: '到「MCP 工具」新增一台，網址是 http://localhost:8810/mcp，金鑰填剛剛的密語。第一次測試時，芝芝會告訴你還要打開哪一項 MCP 權限。', open: { label: '打開 MCP 工具', to: 'mcp' } },
      { when: (c) => c.mode === 'relay', text: '先設定好自己的轉接，並在轉接的 HOSTS 裡保留 api.notion.com。', open: { label: '設定自己的轉接', to: 'relay' } }
    ]
  },
  hostsOf: (c) => (c.mode === 'relay' ? ['api.notion.com'] : []),
  tidy: (c) => (c.mode === 'relay' ? { mode: 'relay', relay: true } : { mode: 'mcp', server: c.server }),
  errors: { 401: { message: 'Notion 不認得這組權杖', steps: ['到 Notion 的整合設定重新複製一次'] }, 403: { message: '這個整合沒有做這件事的權限', steps: ['到 Notion 的整合設定，把「讀取內容」「插入內容」打開'] }, 404: { message: 'Notion 說找不到，或這個整合看不到它', steps: ['打開那一頁，在右上角「⋯ → 連接」加入你的整合', '確認貼的是頁面的連結'], code: 'notfound' }, 400: { message: 'Notion 不接受這次的內容', steps: ['照下面的原始訊息檢查', '貼的可能是資料庫的連結，不是頁面的'], code: 'bad' } },
  other: [{ title: '匯出再匯入', text: '在 Notion 選「匯出 → Markdown 和 CSV」，把下載的 zip 選進來，會變成芝芝的筆記', open: 'import:notion' }],
  test,
  actions: [
    { id: 'search_pages', name: '找 Notion 頁面', desc: '用關鍵字找頁面或資料庫，不填就是最近改過的', icon: 'file-search', level: 'read', fields: [{ id: 'query', label: '找什麼', type: 'text', vars: true }, { id: 'what', label: '要找', type: 'select', default: 'all', options: [{ v: 'all', label: '都要' }, { v: 'page', label: '頁面' }, { v: 'database', label: '資料庫' }] }, { id: 'limit', label: '最多幾筆', type: 'number', default: 20, advanced: true }], outputs: [{ id: 'pages', name: '頁面', type: 'list', sample: [{ id: '1a2b…', title: '讀書計畫', kind: '頁面', url: 'https://www.notion.so/…', at: '2026-05-01T08:00:00.000Z' }] }, { id: 'text', name: '整理成文字', type: 'text', sample: '- [讀書計畫](https://www.notion.so/…)' }, { id: 'count', name: '數量', type: 'number', sample: 1 }], run: search },
    { id: 'read_page', name: '讀取 Notion 頁面', desc: '把一頁的內容讀成 Markdown', icon: 'file-text', level: 'read', fields: [PAGE], outputs: [{ id: 'text', name: '內容', type: 'longtext', sample: '# 讀書計畫\n\n- [ ] 第三章' }, { id: 'title', name: '標題', type: 'text', sample: '讀書計畫' }, { id: 'url', name: '連結', type: 'text', sample: 'https://www.notion.so/…' }], run: readPage },
    { id: 'query_database', name: '查 Notion 資料庫', desc: '把資料庫的每一列讀出來', icon: 'table', level: 'read', fields: [{ id: 'database', label: '資料庫', type: 'text', required: true, vars: true, placeholder: '貼上資料庫的連結' }, { id: 'limit', label: '最多幾列', type: 'number', default: 50 }], outputs: [{ id: 'rows', name: '每一列', type: 'list', sample: [{ id: '1a2b…', title: '第三章', 狀態: '進行中', url: 'https://www.notion.so/…' }] }, { id: 'text', name: '整理成文字', type: 'text', sample: '- [第三章](https://www.notion.so/…)' }, { id: 'count', name: '數量', type: 'number', sample: 1 }], run: query },
    { id: 'create_page', name: '建立 Notion 頁面', desc: '在某一頁底下或資料庫裡新增一頁', icon: 'file-plus', level: 'create', once: true, fields: [{ id: 'parent', label: '放在哪裡', type: 'text', required: true, vars: true, placeholder: '貼上頁面或資料庫的連結' }, { id: 'title', label: '標題', type: 'text', vars: true, placeholder: '不填就用內容的第一個標題' }, { id: 'content', label: '內容', type: 'longtext', vars: true, hint: '可以用 Markdown' }, { id: 'props', label: '資料庫欄位', type: 'map', vars: true, advanced: true, hint: '欄位名稱＝值，放進資料庫時才用得到' }], outputs: [{ id: 'url', name: '連結', type: 'text', sample: 'https://www.notion.so/…' }, { id: 'id', name: '頁面編號', type: 'text', sample: '1a2b…' }], preview: (p) => `會在 Notion 建立「${p.title || titleIn(p.content) || '未命名'}」${p.content ? `：\n${String(p.content).slice(0, 200)}` : ''}`, run: createPage },
    { id: 'append_page', name: '接在 Notion 頁面後面', desc: '把內容加到一頁的最後', icon: 'file-pen', level: 'update', once: true, fields: [PAGE, { id: 'content', label: '內容', type: 'longtext', required: true, vars: true, hint: '可以用 Markdown' }], outputs: [{ id: 'id', name: '頁面編號', type: 'text', sample: '1a2b…' }], preview: (p) => `會接在這一頁後面：\n${String(p.content).slice(0, 200)}`, run: async (conn, p, o) => { const id = idOf(p.page); await appendAll(conn, id, toNotion(p.content), o); return { id }; } }
  ]
});

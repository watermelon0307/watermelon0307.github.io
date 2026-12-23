// MCP（標準輸入輸出，一行一則 JSON-RPC）。芝芝有幾百個工具，全部攤開對方會挑不到，所以給一組少的：先找工具、再使用。加 --all 才全部列出來。
import { createInterface } from 'node:readline';

const VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'], S = (description, more) => ({ type: 'string', description, ...more }), O = (properties, required = []) => ({ type: 'object', properties, required });
const BASE = [
  { name: 'chizu_status', description: '看芝芝有沒有連上。還沒配對時會給一組八位數字，請使用者到芝芝的「開發者中心 › 連接」輸入。', inputSchema: O({}), run: async (hub) => { const s = await hub.status(); if (s.connected) return '芝芝連上了，可以開始用。'; if (s.paired) return '配對過，但現在沒有連上。請使用者打開芝芝的分頁。'; return `還沒有配對。請使用者打開芝芝，到「開發者中心 › 連接 › 電腦上的程式」，連接埠填 ${s.port}，數字填 ${s.code || (await hub.newCode())}（五分鐘內有效）。`; } },
  { name: 'chizu_find_tools', description: '找芝芝有哪些工具可以用，例如「待辦」「行程」「匯率」「記帳」。回傳名稱、說明和參數。', inputSchema: O({ query: S('關鍵字，留空會列出前 40 個') }), run: async (hub, a) => (await hub.call('tools.list', { q: a.query || '', limit: 40 })).map(({ name, title, description, perm, inputSchema }) => ({ name, title, description, perm, params: inputSchema })) },
  { name: 'chizu_use_tool', description: '使用芝芝的一個工具。名稱和參數照 chizu_find_tools 的結果。修改、刪除、對外的動作，芝芝會先問使用者。', inputSchema: O({ name: S('工具名稱'), args: { type: 'object', description: '參數' } }, ['name']), run: (hub, a) => hub.call('tools.call', { name: a.name, args: a.args || {} }) },
  { name: 'chizu_kinds', description: '芝芝裡有哪些種類的內容、各有幾筆。', inputSchema: O({}), run: (hub) => hub.call('kinds.list') },
  { name: 'chizu_list', description: '列出一種內容，例如 task 待辦、note 筆記、event 行程。', inputSchema: O({ kind: S('種類，用 chizu_kinds 查'), where: { type: 'object', description: '欄位要等於什麼，例如 {"status":"todo"}' }, since: S('從哪一天，2026-12-01'), until: S('到哪一天'), limit: { type: 'integer', description: '最多幾筆，預設 50' } }, ['kind']), run: (hub, a) => hub.call('data.list', { limit: 50, ...a }) },
  { name: 'chizu_read', description: '讀一則內容的全部欄位。', inputSchema: O({ id: S('編號') }, ['id']), run: (hub, a) => hub.call('data.get', { id: a.id }) },
  { name: 'chizu_create', description: '新增一則內容。筆記用 {"title","markdown"}，待辦用 {"title","due"}。', inputSchema: O({ kind: S('種類'), data: { type: 'object', description: '欄位' } }, ['kind', 'data']), run: (hub, a) => hub.call('data.create', a) },
  { name: 'chizu_update', description: '修改一則內容，只寫要改的欄位。', inputSchema: O({ id: S('編號'), patch: { type: 'object', description: '要改的欄位' } }, ['id', 'patch']), run: (hub, a) => hub.call('data.update', a) }
];
const textOf = (v) => (typeof v === 'string' ? v : JSON.stringify(v, null, 1));
export function serveMcp(hub, { input = process.stdin, output = process.stdout, all = false, version = '1.0.0' } = {}) {
  const send = (m) => output.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n'); let extra = [];
  const METHODS = {
    initialize: (p) => ({ protocolVersion: VERSIONS.includes(p?.protocolVersion) ? p.protocolVersion : VERSIONS[0], capabilities: { tools: {} }, serverInfo: { name: 'chizu', title: '芝芝', version }, instructions: '芝芝是使用者的筆記、待辦、行程與知識庫。先用 chizu_status 看有沒有連上，再用 chizu_find_tools 找合適的工具。' }),
    ping: () => ({}),
    'tools/list': async () => { extra = all ? await hub.call('tools.list', {}).catch(() => []) : []; return { tools: [...BASE.map(({ run, ...t }) => t), ...extra.map((t) => ({ name: t.name, title: t.title, description: t.description, inputSchema: { type: 'object', ...t.inputSchema }, annotations: { readOnlyHint: t.perm === 'read', destructiveHint: t.perm === 'delete' } }))] }; },
    'tools/call': async (p) => { const t = BASE.find((x) => x.name === p?.name); try { const v = t ? await t.run(hub, p.arguments || {}) : await hub.call('tools.call', { name: p?.name, args: p?.arguments || {} }); return { content: [{ type: 'text', text: textOf(v) }] }; } catch (e) { return { content: [{ type: 'text', text: e.message }], isError: true }; } }
  };
  const lines = createInterface({ input, crlfDelay: Infinity }); lines.on('line', async (line) => {
    if (!line.trim()) return; let m; try { m = JSON.parse(line); } catch { return send({ id: null, error: { code: -32700, message: '不是 JSON' } }); } if (m.id === undefined || m.id === null) return; const f = Object.prototype.hasOwnProperty.call(METHODS, m.method) && METHODS[m.method]; if (!f) return send({ id: m.id, error: { code: -32601, message: `沒有 ${m.method}` } }); try { send({ id: m.id, result: await f(m.params) }); } catch (e) { send({ id: m.id, error: { code: -32603, message: e.message } }); }
  }); return new Promise((r) => lines.on('close', r));
}

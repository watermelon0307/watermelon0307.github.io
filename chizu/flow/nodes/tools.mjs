// 芝芝的工具與 MCP。工具每個自動就是一個節點（tool.<名稱>），不用在這裡一個一個寫。
import { tools, toolList } from '../../core/registry.mjs';
import { check } from '../../core/schema.mjs';
import { defineNode, fieldFrom, linkTools } from '../registry.mjs';
import { mcp, mcpSig } from '../../ai/mcp.mjs';
import { targetNames } from './perms.mjs';
import { clip, fail, hasVar, stopped, toText } from './util.mjs';

linkTools({ list: toolList, get: (name) => tools.get(name) });

// ---------- MCP ----------
let W = null; const client = async () => (W ||= await mcp().catch((e) => { throw fail(`MCP 沒有載入成功：${e.message}`, 'setup'); }));
const served = () => { mcpSig.value; try { return W ? W.tools() : []; } catch { return []; } }, serverName = (sid) => served().find((t) => t.sid === sid)?.sname || mcpSig.peek().servers?.find?.((s) => s.id === sid)?.name || '';
const toolOf = (p) => served().find((t) => t.sid === p.server && t.name === p.tool) || null;
targetNames['mcp.call'] = (target) => { const [sid, ...rest] = String(target).split('/'), name = rest.join('/'), t = toolOf({ server: sid, tool: name }); return `使用「${serverName(sid) || sid}」的${t?.title || name || '工具'}`; };
/** 這個 MCP 工具要填哪些欄位（屬性面板用；還沒載入時是空的） */
export const mcpFields = (p) => { const s = toolOf(p)?.schema; return Object.entries(s?.properties || {}).map(([id, x]) => fieldFrom(id, x, (s.required || []).includes(id))); };
/** 打開編輯器時先呼叫，選單才有東西 */
export const loadMCP = async () => { await client(); return served(); };
const parseArgs = (a) => { if (a === undefined || a === null || a === '') return {}; if (typeof a === 'string') { try { a = JSON.parse(a); } catch { throw fail('要給工具的資料不是正確的 JSON。'); } } if (typeof a !== 'object' || Array.isArray(a)) throw fail('要給工具的資料要用名稱對應內容，例如 { "query": "天氣" }。'); return a; };
async function target(p) {
  await client(); if (!p.server) throw fail('還沒選要用哪一個 MCP 服務。'); if (!p.tool) throw fail('還沒選要用哪一個工具。'); const t = toolOf(p); if (t) return t;
  throw fail(serverName(p.server) || W.server?.(p.server) ? `「${serverName(p.server) || W.server(p.server).name}」目前沒有「${p.tool}」這個工具，可能被關掉或改名了。到 AI 中心的 MCP 重新整理看看。` : '找不到這個 MCP 服務，請到 AI 中心的 MCP 重新加入。', 'setup');
}
const argsFor = (t, raw) => { const v = check(t.schema?.type === 'object' ? t.schema : { type: 'object', properties: {} }, parseArgs(raw)); if (v.errors.length) throw fail(`給「${t.title || t.name}」的資料不完整：${v.errors.join('；')}`); return v.value; };
defineNode({
  type: 'mcp.call', name: '使用 MCP 工具', desc: '用你連接的 MCP 服務做一件事', icon: 'plug', group: 'action', keywords: 'mcp model context protocol 外部工具 外掛 connector',
  fields: [
    { id: 'server', label: '哪個服務', type: 'select', required: true, options: () => { const seen = new Map(); for (const t of served()) seen.set(t.sid, t.sname); return [...seen].map(([v, label]) => ({ v, label })); }, hint: '在 AI 中心的 MCP 加入服務後，這裡就選得到。' },
    { id: 'tool', label: '哪個工具', type: 'select', required: true, options: (p) => served().filter((t) => t.sid === p.server).map((t) => ({ v: t.name, label: t.title || t.name, desc: clip(t.desc, 80) })), when: (p) => !!p.server },
    { id: 'args', label: '給工具的資料', type: 'map', vars: true, fieldsOf: mcpFields, hint: '名稱對應內容，可以用前面步驟的結果。', when: (p) => !!p.tool }
  ],
  outputs: [{ id: 'result', name: '結果', type: 'json', sample: { ok: true } }, { id: 'text', name: '結果的文字', type: 'longtext', sample: '已完成' }],
  perm: (p) => (p?.server && p.tool && !hasVar(p.tool) ? `mcp.call:${p.server}/${p.tool}` : 'mcp.call'), level: 'external', once: true, summary: (p) => (p.tool ? `${serverName(p.server) ? serverName(p.server) + '・' : ''}${toolOf(p)?.title || p.tool}` : '還沒選工具'),
  preview: async ({ params }) => { const t = await target(params), args = argsFor(t, params.args); return `${W.actionWarning?.({ name: t.name, need: t.need }) || `會連到「${t.sname}」，用「${t.title || t.name}」，送出下面的內容。`}\n\n${clip(JSON.stringify(args, null, 2), 1500)}`; },
  run: async (ctx) => {
    const t = await target(ctx.params), args = argsFor(t, ctx.params.args); stopped(ctx.signal);
    // 走芝芝的工具清單，付款、下單這類「每次都要確認」的才不會被跳過
    const mine = [...tools.values()].find((x) => x.mcp?.sid === t.sid && x.mcp.name === t.name); if (!mine) throw fail(`「${t.title || t.name}」目前不能用，到 AI 中心的 MCP 重新整理看看。`, 'setup');
    const r = await ctx.tool(mine.name, args); return { result: r.data ?? null, text: toText(r.data ?? r.message ?? '') };
  }
});

// MCP 工具：和《餘溫》的「萬物互聯」共用同一份服務清單、憑證庫與權限（os/mcp.js）。
// 在哪一邊加的服務，兩邊都用得到；付款、下單、發訊息這類一律每次確認。
import { signal } from '../core/lib.mjs';
import { tools as registry, defineTool, regSig } from '../core/registry.mjs';
import { config } from '../core/account.mjs';
import { settings } from '../core/settings.mjs';
import { isLocal } from './providers.mjs';
import { loadScript } from '../core/ui/hooks.mjs';

const OS = new URL('../../os/', import.meta.url);
let W = null;
export const mcpSig = signal({ state: 'idle', servers: [], tools: 0, error: '' });   // idle | loading | ready | error
export async function mcp() {
  if (W) return W;
  mcpSig.value = { ...mcpSig.peek(), state: 'loading', error: '' };
  try {
    await config(); if (!window.WMCPVault) await loadScript(new URL('mcp-vault.js', OS).href); if (!window.WMCP) await loadScript(new URL('mcp.js', OS).href);
    W = window.WMCP; if (!W) throw new Error('MCP 用戶端沒有載入'); syncTools(); return W;
  } catch (e) { mcpSig.value = { state: 'error', servers: [], tools: 0, error: e.message }; throw e; }
}
const safe = (s) => String(s).replace(/[^A-Za-z0-9_-]/g, '_');
const toolName = (sid, name) => ('mcp_' + safe(sid).slice(0, 12) + '_' + safe(name)).slice(0, 64);
// 把目前開著、而且權限允許的 MCP 工具登記進芝芝的工具清單
export function syncTools() {
  for (const k of [...registry.keys()]) if (k.startsWith('mcp_')) registry.delete(k);
  const list = W.tools();
  for (const t of list) defineTool({
    name: toolName(t.sid, t.name), title: `${t.sname}：${t.title || t.name}`, desc: `[${t.sname}] ${t.desc || t.title || t.name}`.slice(0, 900), perm: 'external', mcp: { sid: t.sid, name: t.name, need: t.need },
    always: !!W.ALWAYS[t.need], params: t.schema?.type === 'object' ? t.schema : { type: 'object', properties: {} },
    preview: (args) => [W.actionWarning({ name: t.name, need: t.need }) || `會連到「${t.sname}」並送出下面的內容。`, JSON.stringify(args, null, 2)].join('\n\n'),
    async run(args, ctx) {
      if (settings.peek('ai.localOnly', false) && !isLocal({ base: W.server(t.sid)?.url })) throw new Error('純本機模式開著，不會連到外面的 MCP 服務。要用的話到模型頁關掉');
      const r = await W.run(t.sid, t.name, args, { confirmed: true, signal: ctx.signal }); if (!r.ok) throw new Error((r.text || '服務回報失敗').slice(0, 400)); return { message: '已完成', data: r.structured || r.text, external: true };
    }
  });
  regSig.value = regSig.peek() + 1; mcpSig.value = { state: 'ready', servers: W.servers(), tools: list.length, error: '' };
}
// 測試一台服務並更新它的工具清單；憑證由憑證庫加密保存
export async function refreshServer(server, { signal: s } = {}) { const w = await mcp(), srv = { ...server }; await w.connect(srv, { signal: s }); await w.list(srv, { signal: s }); srv.err = ''; await w.saveSecure(srv); syncTools(); return srv; }
export async function addServer({ name, url, auth = '', authType = auth ? 'bearer' : 'none', via = 'direct' }) {
  const u = new URL(url); if (u.protocol !== 'https:' && !/^(localhost|127\.|\[::1\])/.test(u.hostname)) throw new Error('只能連 https 網址（這台電腦上的服務除外）');
  return refreshServer({ name: name || u.hostname, url: u.href, auth, authType, via, transport: 'http', protocol: 'auto', on: true });
}
export async function toggleServer(id, on) { const w = await mcp(), s = w.server(id); if (!s) return; w.putServer({ ...s, on }); syncTools(); }
export async function dropServer(id) { const w = await mcp(); await w.delServer(id); syncTools(); }

// 測試用的假 stdio MCP Server（bridge.test.mjs 用）：照 Python MCP SDK 的規矩——沒握手完就收到請求會報錯。
// 工具：echo（回 n 個中文字，前面加 pad 個英文字，讓多位元組字落在不同的切點）、slow（等 ms 毫秒）、
//       stats（握手幾次、收到哪些取消、反問用戶端有沒有被回）
import { createInterface } from 'node:readline';
let inited = false, initCount = 0;
const cancelled = [], answered = [];
const out = (m) => process.stdout.write(JSON.stringify(m) + '\n');
const timers = new Map();
createInterface({ input: process.stdin }).on('line', (line) => {
  let m; try { m = JSON.parse(line); } catch { return; }
  if (m.method === undefined && m.id != null) { answered.push(m.id + ':' + (m.error ? 'error' : 'ok')); return; }   // 用戶端回我們的反問
  if (m.method === 'notifications/initialized') { inited = true; out({ jsonrpc: '2.0', id: 'srv-1', method: 'roots/list' }); out({ jsonrpc: '2.0', id: 'srv-2', method: 'ping' }); return; }
  if (m.method === 'notifications/cancelled') { cancelled.push(String(m.params && m.params.requestId)); const t = timers.get(String(m.params && m.params.requestId)); if (t) clearTimeout(t); return; }
  if (m.id == null) return;
  if (m.method === 'initialize') { initCount++; out({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: m.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'fake', version: '1' } } }); return; }
  if (!inited) { out({ jsonrpc: '2.0', id: m.id, error: { code: -32600, message: 'Received request before initialization was complete' } }); return; }
  if (m.method === 'tools/list') { out({ jsonrpc: '2.0', id: m.id, result: { tools: [{ name: 'echo', inputSchema: { type: 'object' } }] } }); return; }
  if (m.method === 'tools/call') {
    const a = m.params.arguments || {}, nm = m.params.name;
    if (nm === 'echo') { out({ jsonrpc: '2.0', id: m.id, result: { content: [{ type: 'text', text: 'x'.repeat(a.pad || 0) + '抖'.repeat(a.n || 1) + (a.tag || '') }] } }); return; }
    if (nm === 'slow') { timers.set(String(m.id), setTimeout(() => { timers.delete(String(m.id)); out({ jsonrpc: '2.0', id: m.id, result: { content: [{ type: 'text', text: 'slow:' + (a.tag || '') }] } }); }, a.ms || 100)); return; }
    if (nm === 'stats') { out({ jsonrpc: '2.0', id: m.id, result: { content: [{ type: 'text', text: JSON.stringify({ initCount, cancelled, answered }) }] } }); return; }
  }
  out({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'no such method' } });
});

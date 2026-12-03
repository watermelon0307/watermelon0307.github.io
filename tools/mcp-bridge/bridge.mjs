#!/usr/bin/env node
// 把一台 stdio 的 MCP Server 接成 Streamable HTTP，讓餘溫（瀏覽器）連得到。
//
// 為什麼要這個：餘溫是 GitHub Pages 上的靜態網站，只能走 HTTPS 呼叫 MCP。
// 但大部分現成的 MCP Server 是 stdio 的——它們是本機的一個程序，用標準輸入輸出講 JSON-RPC，
// 瀏覽器碰不到。這支小程式在你自己的電腦上把那個程序包起來，對外開一個 /mcp 的 HTTP 端點。
//
//   node tools/mcp-bridge/bridge.mjs --port 8790 -- npx -y @some/mcp-server
//   node tools/mcp-bridge/bridge.mjs --port 8790 --token 自己取一組字 -- python server.py
//
// 參數
//   --port  <n>     監聽哪個埠（預設 8790）
//   --host  <ip>    監聽哪個位址（預設 127.0.0.1；要讓別台機器連才改 0.0.0.0）
//   --token <字串>  有設的話，請求要帶 Authorization: Bearer <字串> 才理你
//   --                後面全部是要啟動的 MCP Server 指令
//
// 它只做轉送：一則 JSON-RPC 進來，寫進那個程序的 stdin，等同一個 id 的回應，再回出去。
// 不解讀內容、不替你決定要不要執行某個工具——那是餘溫「工具權限」和「任務中心」的事。
//
// 注意：這支程式只聽本機。要讓 GitHub Pages 上的餘溫連到你電腦，還需要一條對外的 HTTPS 通道
// （Cloudflare Tunnel、ngrok 之類），而且那等於把這台 MCP Server 開到網路上——
// 請一定要設 --token，而且清楚知道那台 Server 能做什麼。

import { spawn } from 'node:child_process';
import http from 'node:http';
import { randomUUID } from 'node:crypto';

const argv = process.argv.slice(2);
const dash = argv.indexOf('--');
if (dash < 0 || dash === argv.length - 1) {
  console.error('用法：node bridge.mjs [--port 8790] [--host 127.0.0.1] [--token xxx] -- <啟動 MCP Server 的指令>');
  process.exit(2);
}
const opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 && i < dash ? argv[i + 1] : d; };
const PORT = Number(opt('--port', 8790));
const HOST = opt('--host', '127.0.0.1');
const TOKEN = opt('--token', '');
const CMD = argv.slice(dash + 1);

// ---------- 啟動那台 stdio Server ----------
const child = spawn(CMD[0], CMD.slice(1), { stdio: ['pipe', 'pipe', 'inherit'] });
child.on('error', (e) => { console.error('啟動不了：' + e.message); process.exit(1); });
child.on('exit', (code) => { console.error('MCP Server 結束了（' + code + '）'); process.exit(code || 0); });

const waiting = new Map();                       // id → resolve
let buf = '';
child.stdout.on('data', (chunk) => {
  buf += chunk.toString('utf8');
  let nl;
  while ((nl = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, nl).trim();
    buf = buf.slice(nl + 1);
    if (!line) continue;
    let msg; try { msg = JSON.parse(line); } catch { continue; }
    const r = msg && msg.id != null ? waiting.get(String(msg.id)) : null;
    if (r) { waiting.delete(String(msg.id)); r(msg); }
  }
});
const send = (rpc) => new Promise((resolve) => {
  if (rpc.id == null) { child.stdin.write(JSON.stringify(rpc) + '\n'); resolve(null); return; }   // 通知沒有回應
  const key = String(rpc.id);
  const t = setTimeout(() => { if (waiting.delete(key)) resolve({ jsonrpc: '2.0', id: rpc.id, error: { code: -32001, message: 'MCP Server 太久沒回應' } }); }, 60000);
  waiting.set(key, (m) => { clearTimeout(t); resolve(m); });
  child.stdin.write(JSON.stringify(rpc) + '\n');
});

// ---------- 對外的 Streamable HTTP ----------
const SESSION = randomUUID();
const cors = (req) => ({
  'Access-Control-Allow-Origin': req.headers.origin || '*',
  'Vary': 'Origin',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, content-type, mcp-session-id, mcp-protocol-version',
  'Access-Control-Expose-Headers': 'mcp-session-id'
});
const srv = http.createServer(async (req, res) => {
  const h = cors(req);
  if (req.method === 'OPTIONS') { res.writeHead(204, h); res.end(); return; }
  if (TOKEN && (req.headers.authorization || '') !== 'Bearer ' + TOKEN) {
    res.writeHead(401, { ...h, 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: '要帶 Authorization: Bearer <token>' })); return;
  }
  if (req.method === 'GET') { res.writeHead(200, { ...h, 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: true, bridge: 1, cmd: CMD[0] })); return; }
  if (req.method !== 'POST') { res.writeHead(405, h); res.end(); return; }

  let body = '';
  req.on('data', (c) => { body += c; if (body.length > 4 << 20) req.destroy(); });
  req.on('end', async () => {
    let rpc; try { rpc = JSON.parse(body); } catch { res.writeHead(400, { ...h, 'Content-Type': 'application/json' }); res.end(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: '不是 JSON' } })); return; }
    const out = await send(rpc);
    if (!out) { res.writeHead(202, { ...h, 'mcp-session-id': SESSION }); res.end(); return; }
    res.writeHead(200, { ...h, 'Content-Type': 'application/json', 'mcp-session-id': SESSION });
    res.end(JSON.stringify(out));
  });
});
srv.listen(PORT, HOST, () => {
  console.error('MCP 橋接器已啟動：http://' + HOST + ':' + PORT + '/mcp');
  console.error('包起來的 Server：' + CMD.join(' '));
  if (!TOKEN) console.error('提醒：沒有設 --token。只聽本機還好，要對外開之前請一定要設。');
});
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { try { child.kill(); } catch {} process.exit(0); });

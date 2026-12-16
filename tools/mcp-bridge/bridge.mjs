#!/usr/bin/env node
// 把一台 stdio 的 MCP Server 接成 Streamable HTTP，讓餘溫（瀏覽器）連得到。
//
// 餘溫是 GitHub Pages 上的靜態網站，能用 HTTP 呼叫 MCP。
// 大部分現成的 MCP Server 是 stdio 的，它們是本機的一個程序，用標準輸入輸出講 JSON-RPC，
// 瀏覽器碰不到。這支小程式在你自己的電腦上把那個程序包起來，對外開一個 /mcp 的 HTTP 端點。
//
//   node tools/mcp-bridge/bridge.mjs --port 8790 -- npx -y @some/mcp-server
//   node tools/mcp-bridge/bridge.mjs --port 8790 --token 自己取一組字 -- python server.py
//
// 參數
//   --port  <n>     監聽哪個埠（預設 8790）
//   --host  <ip>    監聽哪個位址（預設 127.0.0.1；要讓別台機器連才改 0.0.0.0）
//   --token <字串>  也可用環境變數 WARMTH_BRIDGE_TOKEN，請求要帶 Authorization: Bearer <字串>
//   --origin <來源>  限制可連線的網頁來源（個人部署包指定餘溫正式站）
//   --timeout <秒>  一則請求最多等多久（預設 120；抖音轉文字這種慢的可以拉長）
//   --                後面全部是要啟動的 MCP Server 指令
//
// 它只做轉送：一則 JSON-RPC 進來，寫進那個程序的 stdin，等它回應，再回出去。
// 不解讀內容、不替你決定要不要執行某個工具——那是餘溫「工具權限」和「任務中心」的事。
// 轉送時多做的幾件事（都是為了讓瀏覽器那一端不會卡住）：
//   - 握手由橋接器自己做一次：啟動就跟那台 Server initialize。瀏覽器的 initialize 直接回同一份結果，
//     所以橋接器重開之後，頁面上還開著的餘溫不用重新握手也叫得動工具（Python 的 MCP Server 沒握手就收到 tools/call 會直接不理）。
//   - 請求編號由橋接器重新編：萬物互聯頁和聊天頁各自從 1 開始數，同時叫的時候才不會拿錯回應。
//   - 瀏覽器等不及先斷線、或超過 --timeout：送 notifications/cancelled 給那台 Server，叫它別再做了。
//   - 讀那台 Server 的輸出時照 UTF-8 接好：中文剛好被切在兩段中間也不會變亂碼。
//   - 那台 Server 反過來問用戶端的（ping、roots/list…）：ping 回空結果，其他回「不支援」，它就不會一直等。
//
// 預設只聽本機。同一台電腦上的瀏覽器可以直連，請用 WARMTH_BRIDGE_TOKEN 保護服務。

import { spawn } from 'node:child_process';
import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline';

const argv = process.argv.slice(2);
const dash = argv.indexOf('--');
if (dash < 0 || dash === argv.length - 1) {
  console.error('用法：node bridge.mjs [--port 8790] [--host 127.0.0.1] [--token xxx] [--timeout 120] -- <啟動 MCP Server 的指令>');
  process.exit(2);
}
const opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 && i < dash ? argv[i + 1] : d; };
const PORT = Number(opt('--port', 8790));
const HOST = opt('--host', '127.0.0.1');
const ORIGINS = opt('--origin', '').split(',').filter(Boolean);
const TOKEN = opt('--token', '') || process.env.WARMTH_BRIDGE_TOKEN || '';
delete process.env.WARMTH_BRIDGE_TOKEN;  // 僅供橋接器驗證，不傳給底下的第三方程序
const TIMEOUT = Math.max(5, Number(opt('--timeout', 120)) || 120) * 1000;
const CMD = argv.slice(dash + 1);
const douyinBrowser = HOST === '127.0.0.1' && TOKEN && argv.slice(0, dash).includes('--douyin-browser-login');
const PROTO = '2025-06-18';
const MAX_BODY = 4 << 20;

// ---------- 啟動那台 stdio Server ----------
// 百度地圖的 HTTP 錯誤可能含整段網址與 AK。遮掉服務回應或日誌中出現的私密值。
const secrets = ['BAIDU_MAPS_API_KEY', 'SPOTIFY_CLIENT_SECRET', 'qq_bot_appsecret', 'WARMTH_XIAOHONGSHU_TOKEN', 'WARMTH_NAPCAT_TOKEN', 'DOUYIN_COOKIE']
  .map((k) => process.env[k]).filter(Boolean);
function redact(text) {
  for (const secret of secrets) text = text.replaceAll(secret, '[已隱藏]');
  return text;
}
// 只處理回傳內容和錯誤訊息，不改工具名稱、參數表或請求編號。
const filterValue = secrets.length ? (k, v) => {
  if (typeof v === 'string' && (k === 'text' || k === 'message' || k === 'error')) return redact(v);
  return v;
} : undefined;
const child = spawn(CMD[0], CMD.slice(1), { stdio: ['pipe', 'pipe', secrets.length ? 'pipe' : 'inherit'] });
if (child.stderr) createInterface({ input: child.stderr }).on('line', (line) => console.error(redact(line)));
child.on('error', (e) => { console.error('啟動不了：' + e.message); process.exit(1); });
child.on('exit', (code) => { console.error('MCP Server 結束了（' + code + '）'); process.exit(code || 0); });
child.stdin.on('error', () => { /* 那台 Server 已經關了：exit 會處理 */ });
const write = (msg) => { try { child.stdin.write(JSON.stringify(msg) + '\n'); } catch { /* 同上 */ } };

const waiting = new Map();                       // 橋接器自己的編號 → { done }
let seq = 0;
child.stdout.setEncoding('utf8');                // 多位元組的字被切在兩段中間時，由 StringDecoder 接好
let buf = '';
child.stdout.on('data', (chunk) => {
  buf += chunk;
  let nl;
  while ((nl = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, nl).trim();
    buf = buf.slice(nl + 1);
    if (!line) continue;
    let msg; try { msg = JSON.parse(line, filterValue); } catch { continue; }
    if (!msg || typeof msg !== 'object') continue;
    if (msg.method && msg.id != null) {          // 那台 Server 反過來問我們
      write(msg.method === 'ping' ? { jsonrpc: '2.0', id: msg.id, result: {} } : { jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: '橋接器不支援 ' + msg.method } });
      continue;
    }
    const w = msg.id != null ? waiting.get(String(msg.id)) : null;
    if (w) w.done(msg);
  }
});

// 送一則請求給那台 Server，用橋接器自己的編號；回來的是它的原始回應（id 是橋接器的）
function ask(method, params, signal) {
  return new Promise((resolve) => {
    const key = 'w' + (++seq);
    let t = null;
    const finish = (m) => { if (!waiting.delete(key)) return; clearTimeout(t); if (signal) signal.removeEventListener('abort', onAbort); resolve(m); };
    const giveUp = (why) => { if (!waiting.has(key)) return; write({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: key, reason: why } }); finish({ jsonrpc: '2.0', id: key, error: { code: -32001, message: why } }); };
    const onAbort = () => giveUp('用戶端已經不等了');
    waiting.set(key, { done: finish });
    t = setTimeout(() => giveUp('MCP Server 超過 ' + Math.round(TIMEOUT / 1000) + ' 秒沒回應'), TIMEOUT);
    if (signal) { if (signal.aborted) { onAbort(); return; } signal.addEventListener('abort', onAbort); }
    const msg = { jsonrpc: '2.0', id: key, method };
    if (params !== undefined) msg.params = params;
    write(msg);
  });
}

// ---------- 握手：橋接器自己做一次 ----------
let initResult = null, initErr = '';
const initP = ask('initialize', { protocolVersion: PROTO, capabilities: {}, clientInfo: { name: 'warmth-bridge', version: '2' } }).then((m) => {
  if (m.error) throw new Error(m.error.message || '握手失敗');
  initResult = m.result || {};
  write({ jsonrpc: '2.0', method: 'notifications/initialized' });
  const si = initResult.serverInfo || {};
  console.error('已經和 MCP Server 握手：' + (si.name || '（沒有名字）') + (si.version ? ' ' + si.version : '') + '，協定 ' + (initResult.protocolVersion || '?'));
  return initResult;
}).catch((e) => { initErr = e.message || String(e); console.error('跟 MCP Server 握手失敗：' + initErr); return null; });

// douyin-mcp 的終端機 QR 碼無法穿過 stdio。只允許指定的本機服務啟動固定的瀏覽器登入指令。
// 使用上游自己的 login.py 保存登入狀態。瀏覽器內容、Cookie 和子程序輸出都不交給 MCP。
let loginChild = null;
const loginTool = {
  name: 'douyin_browser_login', title: '抖音掃碼登入',
  description: '在橋接器所在的電腦開啟抖音登入頁。請在五分鐘內用手機抖音 App 掃碼確認。',
  inputSchema: { type: 'object', properties: {}, additionalProperties: false }
};
function login(signal) {
  const reply = (text, ok = false) => ({ isError: !ok, content: [{ type: 'text', text }] });
  if (loginChild) return reply('電腦已開啟登入流程，請先完成或關閉該視窗。');
  if (signal.aborted) return reply('已取消登入。');
  if (process.env.DOUYIN_COOKIE?.trim()) return reply('目前使用環境變數 DOUYIN_COOKIE。改用掃碼前，請先取消該變數並重新啟動橋接器。');
  return new Promise((resolve) => {
    const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
      !/(?:TOKEN|SECRET|PASSWORD|API_KEY|ACCESS_KEY|^ASR_|^VOLCENGINE_|^OPENAI_)/i.test(key)));
    const proc = loginChild = spawn(CMD[0], ['login.py', '--browser'], {
      stdio: 'ignore', signal, timeout: 330000, env
    });
    proc.on('error', () => resolve(reply('無法啟動抖音登入，請檢查 Python 與 Playwright。')));
    proc.once('close', (code) => {
      loginChild = null;
      resolve(code === 0 ? reply('掃碼登入完成。可用 check_login_status 檢查登入狀態。', true) :
        reply('登入未完成。請確認電腦有圖形介面並已安裝 Playwright Chromium，或在抖音專案執行 uv run login.py。'));
    });
  });
}
process.on('exit', () => loginChild?.kill());

// 一則用戶端的訊息 → 要回的 JSON-RPC（通知回 null）
async function handle(rpc, signal) {
  if (!rpc || typeof rpc !== 'object' || Array.isArray(rpc) || typeof rpc.method !== 'string') {
    return { jsonrpc: '2.0', id: (rpc && rpc.id) ?? null, error: { code: -32600, message: '不是一則 JSON-RPC 請求（也不收批次）' } };
  }
  const isReq = rpc.id != null;
  if (!isReq) {
    // 用戶端的 initialized 由橋接器自己送過了；cancelled 裡的編號是用戶端的，對那台 Server 沒有意義（斷線時橋接器自己會取消）
    if (rpc.method !== 'notifications/initialized' && rpc.method !== 'notifications/cancelled') write(rpc);
    return null;
  }
  await initP;
  if (!initResult) return { jsonrpc: '2.0', id: rpc.id, error: { code: -32002, message: 'MCP Server 還沒準備好：' + (initErr || '握手失敗') } };
  if (rpc.method === 'initialize') return { jsonrpc: '2.0', id: rpc.id, result: initResult };
  if (douyinBrowser && rpc.method === 'tools/call' && ['get_login_qrcode', loginTool.name].includes(rpc.params?.name)) {
    if (Object.keys(rpc.params.arguments || {}).length) return { jsonrpc: '2.0', id: rpc.id, error: { code: -32602, message: '抖音掃碼登入不接受參數' } };
    return { jsonrpc: '2.0', id: rpc.id, result: await login(signal) };
  }
  const m = await ask(rpc.method, rpc.params, signal);
  if (douyinBrowser && rpc.method === 'tools/list' && Array.isArray(m.result?.tools)) {
    m.result.tools = m.result.tools.map(t => t.name === 'get_login_qrcode' ? loginTool : t);
  }
  const out = { jsonrpc: '2.0', id: rpc.id };
  if (m.error) out.error = m.error; else out.result = m.result;
  return out;
}

// ---------- 對外的 Streamable HTTP ----------
const SESSION = randomUUID();
const cors = (req) => ({
  'Access-Control-Allow-Origin': req.headers.origin || '*',
  'Vary': 'Origin',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, content-type, mcp-session-id, mcp-protocol-version, mcp-method, mcp-name',
  'Access-Control-Expose-Headers': 'mcp-session-id'
});
const json = (res, code, h, obj) => { res.writeHead(code, { ...h, 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); };
const srv = http.createServer((req, res) => {
  if (ORIGINS.length && req.headers.origin && !ORIGINS.includes(req.headers.origin)) {
    json(res, 403, {}, { error: '此網頁未獲准連線' }); return;
  }
  const h = cors(req);
  if (req.method === 'OPTIONS') { res.writeHead(204, h); res.end(); return; }
  if (TOKEN && (req.headers.authorization || '') !== 'Bearer ' + TOKEN) { json(res, 401, h, { error: '要帶 Authorization: Bearer <token>' }); return; }
  if (req.method === 'GET') { json(res, 200, h, { ok: true, bridge: 2, cmd: CMD[0], ready: !!initResult, err: initErr || undefined }); return; }
  if (req.method !== 'POST') { res.writeHead(405, h); res.end(); return; }

  const parts = []; let size = 0, tooBig = false;
  req.on('data', (c) => { if (tooBig) return; size += c.length; if (size > MAX_BODY) { tooBig = true; return; } parts.push(c); });
  req.on('end', async () => {
    if (tooBig) { json(res, 413, h, { jsonrpc: '2.0', id: null, error: { code: -32600, message: '請求太大（上限 4 MB）' } }); return; }
    let rpc; try { rpc = JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { json(res, 400, h, { jsonrpc: '2.0', id: null, error: { code: -32700, message: '不是 JSON' } }); return; }
    // This legacy bridge owns one initialized stdio session. Explicitly
    // advertise an unsupported discovery request so dual-era clients negotiate.
    if (rpc?.method === 'server/discover') {
      json(res, 400, h, {jsonrpc:'2.0',id:rpc.id,error:{code:-32601,message:'Legacy MCP bridge: use initialize'}});
      return;
    }
    const ac = new AbortController();
    res.on('close', () => { if (!res.writableEnded) ac.abort(); });
    const out = await handle(rpc, ac.signal);
    if (ac.signal.aborted) return;
    if (!out) { res.writeHead(202, { ...h, 'mcp-session-id': SESSION }); res.end(); return; }
    json(res, 200, { ...h, 'mcp-session-id': SESSION }, out);
  });
});
srv.listen(PORT, HOST, () => {
  console.error('MCP 橋接器已啟動：http://' + HOST + ':' + PORT + '/mcp');
  console.error('包起來的 Server：' + CMD.join(' '));
  if (!TOKEN) console.error('提醒：沒有設 --token。只聽本機還好，要對外開之前請一定要設。');
});
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { try { child.kill(); } catch {} process.exit(0); });

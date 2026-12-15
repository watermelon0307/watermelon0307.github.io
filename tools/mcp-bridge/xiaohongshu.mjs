// xpzouying/xiaohongshu-mcp 的 /mcp 使用 Go 跨站保護。由本機橋接器以 stdio 呼叫這個用戶端，
// 只連固定的本機服務。上游用自己的 AUTH_TOKEN，和瀏覽器進橋接器的 token 分開。
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';

const endpoint = 'http://127.0.0.1:18060/mcp';

export function client(token, request = fetch) {
  if (!token?.trim()) throw new Error('請設定 WARMTH_XIAOHONGSHU_TOKEN，與小紅書服務的 AUTH_TOKEN 一致');
  const pending = new Map();
  let fetchingQR = false;
  let session = '', version = '2025-06-18';

  return async (rpc) => {
    if (rpc.method === 'notifications/cancelled') {
      pending.get(rpc.params?.requestId)?.abort();
      return;
    }
    const qr = rpc.method === 'tools/call' && rpc.params?.name === 'get_login_qrcode';
    if (qr && fetchingQR) return { jsonrpc: '2.0', id: rpc.id, error: {code: -32002, message: '正在取得登入碼，請稍候。'} };
    if (qr) fetchingQR = true;
    const ctl = new AbortController();
    if (rpc.id != null) pending.set(rpc.id, ctl);
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; ctl.abort(); }, qr ? 70000 : 115000);
    try {
      const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream',
        Authorization: 'Bearer ' + token, 'MCP-Protocol-Version': version };
      if (session) headers['Mcp-Session-Id'] = session;
      const res = await request(endpoint, {
        method: 'POST', headers, body: JSON.stringify(rpc), signal: ctl.signal, redirect: 'error'
      });
      if (!res.ok) {
        await res.body?.cancel();
        throw new Error('小紅書 MCP 回應 HTTP ' + res.status + (res.status === 401 ? '，請核對本機 AUTH_TOKEN' : ''));
      }
      if (rpc.id == null) { await res.body?.cancel(); return; }
      // 上游 routes.go 啟用 JSONResponse，舊版也可能以 SSE 回送。
      const text = await res.text();
      const lines = /event-stream/i.test(res.headers.get('content-type'))
        ? text.split(/\r?\n/).filter((x) => x.startsWith('data:')).map((x) => x.slice(5))
        : [text];
      for (const line of lines) {
        let msg; try { msg = JSON.parse(line); } catch { continue; }
        if (msg?.id !== rpc.id || msg.jsonrpc !== '2.0' || (!msg.error && !msg.result)) continue;
        if (rpc.method === 'initialize' && msg.result) {
          session = res.headers.get('mcp-session-id') || '';
          version = msg.result.protocolVersion || version;
        }
        return msg;
      }
      throw new Error('小紅書 MCP 沒有傳回對應的 JSON-RPC 回應');
    } catch (err) {
      if (rpc.id == null) return;
      const message = qr && timedOut ? '小紅書取碼逾時。請更新個人部署包，或在自己的電腦使用選項 4 登入。' :
        ctl.signal.aborted ? '小紅書 MCP 已取消或逾時' :
        err.message?.startsWith('小紅書 MCP') ? err.message : '連不到本機小紅書服務，請檢查 127.0.0.1:18060';
      return { jsonrpc: '2.0', id: rpc.id, error: { code: -32000, message } };
    } finally {
      clearTimeout(timer);
      if (qr) fetchingQR = false;
      pending.delete(rpc.id);
    }
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const send = client(process.env.WARMTH_XIAOHONGSHU_TOKEN);
  let ready;
  createInterface({ input: process.stdin }).on('line', async (line) => {
    let rpc; try { rpc = JSON.parse(line); } catch { return; }
    if (!rpc || typeof rpc.method !== 'string') return;
    if (rpc.method === 'notifications/initialized') { ready = send(rpc); return; }
    await ready;
    const reply = await send(rpc);
    if (reply) process.stdout.write(JSON.stringify(reply) + '\n');
  });
}

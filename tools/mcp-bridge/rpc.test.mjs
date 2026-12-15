// node tools/mcp-bridge/rpc.test.mjs 以本機模擬回應驗證 os/mcp.js 直連與轉送。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const win = { URL, setTimeout, clearTimeout, __wc: { base: 'https://relay.example' } };
win.window = win;
vm.runInNewContext(readFileSync(new URL('../../os/mcp.js', import.meta.url), 'utf8'), win);
const M = win.WMCP;
const server = (via) => ({
  url: 'https://example.org/mcp?key=private%2Bvalue&ak=second-key',
  auth: 'Bearer demo-token', session: 'demo-session', via
});
const message = 'No active device demo-token demo-session private+value private%2Bvalue second-key';
function masked(text) {
  assert.match(text, /No active device/);
  assert.doesNotMatch(text, /demo-token|demo-session|private|second-key/);
  return true;
}
for (const via of ['direct', 'relay']) {
  const direct = via === 'direct';
  let requestId;
  function capture(body) {
    const request=JSON.parse(body);
    requestId=(direct?request:request.rpc).id;
  }
  const reply = (payload, session) => {
    const rpc={ jsonrpc: '2.0', id: requestId, ...payload };
    return direct
    ? Response.json(rpc, { headers: session ? { 'Mcp-Session-Id': session } : {} })
    : Response.json({ rpc, session, status: 200, ok: true });
  };
  const invoke = (s) => M.callVia(s, 'SpotifyPlayback', { action: 'pause' });
  win.fetch = async (_, {body}) => (capture(body),reply({ error: { code: -32000, message, data: { message } } }));
  await assert.rejects(invoke(server(via)), (e) => masked(e.message) && masked(JSON.stringify(e.rpc)));
  win.fetch = async (_, {body}) => (capture(body),reply({ result: { content: [{ type: 'text', text: 'Error: ' + message }], structuredContent: { error: message } } }));
  const failed = await invoke(server(via));
  assert.equal(failed.ok, false);
  masked(failed.text);
  masked(JSON.stringify(failed));
  win.fetch = async () => direct ? new Response(message, { status: 400 }) : Response.json({ error: message }, { status: 502 });
  await assert.rejects(invoke(server(via)), (e) => masked(e.message));

  for (const empty of direct ? [true] : [false, true]) {
    const calls = [];
    const missing = () => direct ? new Response(null, { status: 404, headers: { 'Mcp-Session-Id': 'ignored' } })
      : empty ? Response.json({ code: 'http_404', error: 'HTTP 404' }, { status: 502 })
        : Response.json({ ok: false, status: 404, rpc: { error: { message: 'gone' } } });
    win.fetch = async (_, { headers, body }) => {
      capture(body);
      const request = JSON.parse(body);
      const method = (direct ? request : request.rpc).method;
      const session = direct ? headers['Mcp-Session-Id'] : request.session;
      calls.push([method, session]);
      if (method === 'initialize') return reply({ result: { serverInfo: {} } }, 'renewed');
      if (method === 'notifications/initialized') return reply({});
      return session === 'renewed' ? reply({ result: { content: [] } }) : missing();
    };
    await assert.rejects(invoke(server(via)), /404/);
    assert.equal(calls.length, 1, '未知工具不可自動重送');
    calls.length = 0;
    await assert.rejects(invoke({...server(via),tools:[{name:'SpotifyPlayback',need:'music'}]}), /404/);
    assert.equal(calls.length, 1, '寫入操作不可自動重送');
    calls.length = 0;
    const read = {...server(via), tools:[{name:'SpotifySearch',need:'search'}]};
    assert.equal((await M.callVia(read,'SpotifySearch',{query:'music'})).ok, true);
    assert.deepEqual(calls, [['tools/call', 'demo-session'], ['initialize', undefined], ['notifications/initialized', 'renewed'], ['tools/call', 'renewed']]);
    calls.length = 0;
    await assert.rejects(invoke({ ...server(via), session: '' }), /404/);
    assert.equal(calls.length, 1, '沒有既有 session 時不重送 404');
  }
}
console.log('MCP 直連與轉送的金鑰遮罩、session 續接測試通過');

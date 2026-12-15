// 不啟動任何真實帳號。以可檢查請求的 fetch 測試固定的上游、憑證、session 與回應。
import assert from 'node:assert/strict';
import { client } from './xiaohongshu.mjs';

assert.throws(() => client(''), /WARMTH_XIAOHONGSHU_TOKEN/);
const calls = [];
const send = client('upstream-demo', async (url, options) => {
  const req = JSON.parse(options.body);
  calls.push({ url, ...options });
  if (req.method === 'initialize') return Response.json({ jsonrpc: '2.0', id: req.id, result: { protocolVersion: '2025-06-18' } }, {headers: {'Mcp-Session-Id':'test-session'}});
  if (req.method === 'notifications/initialized') return new Response(null, { status: 202 });
  if (req.method === 'tools/list') {
    const rpc = { jsonrpc: '2.0', id: req.id, result: { tools: [{name: 'search_feeds'}] } };
    return new Response('data: {"method":"notifications/message"}\n\ndata: ' + JSON.stringify(rpc) + '\n\n', {headers: {'content-type':'text/event-stream'}});
  }
  if (req.id === 'cancel') return new Promise((_, reject) => options.signal.addEventListener('abort', () => reject(Error('aborted'))));
  return new Response('upstream-demo', {status:401});
});
const ask = (id, method, params = {}) => send({jsonrpc:'2.0', id, method, params});
assert.equal((await ask('w1','initialize')).result.protocolVersion, '2025-06-18');
assert.equal(await ask(undefined,'notifications/initialized'), undefined);
assert.deepEqual((await ask('w2','tools/list')).result.tools, [{name:'search_feeds'}]);
const fail = await ask('w3','tools/call', {name:'search_feeds', arguments:{keyword:'測試'}});
assert.match(fail.error.message, /401/);
assert.ok(!JSON.stringify(fail).includes('upstream-demo'));
const pending = ask('cancel', 'tools/call');
await ask(undefined, 'notifications/cancelled', {requestId:'cancel'});
assert.match((await pending).error.message, /取消/);
// A second browser tab cannot start another login while the first is still loading.
const qrCall = {method:'tools/call', params:{name:'get_login_qrcode', arguments:{}},jsonrpc:'2.0'};
let count = 0;
const qrClient = client('test-only', async (url, opts) => {
  count++;
  if (count === 1) return new Promise((_,reject)=>opts.signal.addEventListener('abort',()=>reject(Error('cancelled'))));
  return Response.json({jsonrpc:'2.0',id:'next',result:{content:[]}});
});
const first = qrClient({...qrCall,id:'first'});
const busy = await qrClient({...qrCall,id:'busy'});
assert.equal(busy.error.code,-32002);
assert.equal(count,1);
await qrClient({method:'notifications/cancelled',params:{requestId:'first'}});
assert.match((await first).error.message,/取消/);
assert.ok((await qrClient({...qrCall,id:'next'})).result);
assert.equal(count,2);
for (const [i, req] of calls.entries()) {
  assert.equal(req.url, 'http://127.0.0.1:18060/mcp');
  assert.equal(req.redirect, 'error');
  assert.equal(req.headers.Authorization, 'Bearer upstream-demo');
  assert.equal(req.headers['Mcp-Session-Id'], i ? 'test-session' : undefined);
}
console.log('小紅書本機轉接、JSON 與 SSE、驗證、錯誤與取消通過。');

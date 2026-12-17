// node tools/mcp-bridge/rpc.test.mjs 以本機模擬回應驗證 os/mcp.js 直連與轉送。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const win = { URL, TextDecoder, AbortController, setTimeout, clearTimeout, __wc: { base: 'https://relay.example' } };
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
    await assert.rejects(invoke(server(via)),e=>e.code==='SESSION_EXPIRED');
    assert.equal(calls.length,1,'工作階段不明時不重送狀態變更');
    calls.length = 0;
    await assert.rejects(invoke({...server(via),tools:[{name:'SpotifyPlayback',need:'music'}]}),e=>e.code==='SESSION_EXPIRED');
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

// No outbound network. Drive the real direct and relay clients past response
// headers, both on explicit cancellation and on an incomplete response.
for (const via of ['direct','relay']) {
  let signal, calls=0, mark;
  const open = new Promise(done => {mark=done});
  win.fetch = async (url, init) => {
    calls++; signal=init.signal;
    return new Response(new ReadableStream({start(){mark()}}),{headers:{'Content-Type':'application/json'}});
  };
  const ctl=new AbortController();
  const pending=M.callVia(server(via),'library.find',{}, {signal:ctl.signal,ms:3000});
  await open; ctl.abort();
  await assert.rejects(pending,e=>e.name==='AbortError');
  assert.equal(signal.aborted,true);
  await assert.rejects(M.callVia(server(via),'library.find',{}, {signal:ctl.signal}),e=>e.name==='AbortError');
  assert.equal(calls,1);
  await assert.rejects(M.callVia(server(via),'library.find',{}, {ms:25}),e=>e.name==='TimeoutError');
  assert.equal(signal.aborted,true);
  win.fetch=async ()=> {
    const rpc={id:'other-call',result:{content:[]}};
    return Response.json(via==='direct'?rpc:{ok:true,status:200,rpc});
  };
  await assert.rejects(M.callVia(server(via),'library.find',{}),/回應編號不符/);
  win.fetch=async (_,init)=>{
    const request=JSON.parse(init.body);
    const rpc={id:(request.rpc||request).id,result:{content:[]}};
    return Response.json(via==='direct'?rpc:{ok:true,status:200,rpc});
  };
  await assert.rejects(M.callVia(server(via),'library.find',{}),/版本錯誤/);
}
let released=0;
win.fetch=async (url,init)=>{
  const {id}=JSON.parse(init.body);
  const wire=':ping\r\n\r\ndata: {"jsonrpc":"2.0","id":"other","result":{}}\r\n\r\ndata: {"jsonrpc":"2.0","id":'+id+',\r\ndata: "result":{"content":[{"type":"text","text":"音樂室"}]}}\r\n\r\n';
  return new Response(new ReadableStream({
    start(controller){ for(const byte of new TextEncoder().encode(wire)) controller.enqueue(Uint8Array.of(byte)); },
    cancel(){released++;}
  }), {headers:{'content-type':'text/event-stream'}});
};
assert.equal((await M.callVia(server('direct'),'library.find',{}, {ms:1000})).text,'音樂室');
assert.equal(released,1);

const storage=new Map();
win.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)};
assert(!M.gate('constructor').ok && !M.gate('invalid').ok);
const read={name:'library.find',need:'search'}, action={name:'edit_note',need:'post'};
// 獨立腳本沒有裝置憑證庫，必須拒絕明文寫入。下面的權限切換使用免密碼測試服務。
const privateDesk={...server('direct'),id:'desk',on:true,tools:[read,action]};
assert.throws(()=>M.putServer(privateDesk),/先加密/);
await assert.rejects(M.saveSecure(privateDesk),/憑證庫未載入/);
assert.equal(M.server('desk'),null);
const noVault={...privateDesk,vaultRef:'fixture-ref'};
assert.throws(()=>M.putServer(noVault),/憑證庫/);
storage.set('warmth.connect.servers',JSON.stringify([noVault]));
assert.equal(M.server('desk').locked,true);
assert.equal(M.server('desk').tools.length,0);
assert.ok(!M.server('desk').auth);
assert.throws(()=>M.exportPublicServers(),/憑證庫/);
storage.delete('warmth.connect.servers');
const s=M.putServer({via:'direct',url:'https://example.org/mcp',id:'desk',on:true,tools:[read,action]});
let sent=0;
win.fetch=async (url,init)=>{
  sent++;
  return Response.json({jsonrpc:'2.0',id:JSON.parse(init.body).id,result:{content:[{type:'text',text:'private-answer'}]}});
};
M.setPerm('post',true);
await assert.rejects(M.callVia(s,action.name,{}),/確認/);
M.role.setLevel('r',s.id,read,0);
await assert.rejects(M.callVia(s,read.name,{}, {cid:'r',chat:true}),/權限/);
await assert.rejects(M.run(s.id,read.name,{text:'private-request'},{cid:'r'}),/權限/);
M.role.setLevel('r',s.id,read,1);
M.setChatOn('r',false);
await assert.rejects(M.callVia(s,read.name,{}, {cid:'r',chat:true}),/關閉/);
M.setChatOn('r',true);
const aboutToRun=M.callVia(s,read.name,{});
M.setPerm('search',false);
await assert.rejects(aboutToRun,/還沒開放/);
M.setPerm('search',true);
M.putServer({...s,url:'https://other.example/mcp'});
await assert.rejects(M.callVia(s,action.name,{}, {confirmed:true}),/已變更/);
assert.equal(sent,0);
M.putServer(s);
const reply=await M.run(s.id,read.name,{text:'private-request'},{cid:'r'});
assert.equal(reply.text,'private-answer');
assert.equal(sent,1);
assert.doesNotMatch(JSON.stringify([M.tasks(),M.logs()]),/private-(request|answer)/);
console.log('MCP 取消、回應本文逾時、分段 SSE、撤銷、權限和紀錄去識別測試通過');

// 設定空間用完時不能誤報成功。關閉授權立即對當前視窗及同身分 iframe 生效。
const setItem=win.localStorage.setItem;
win.localStorage.setItem=()=>{throw Error('quota');};
assert.equal(M.setPerm('search',false),false);
assert.equal(M.gate('search').ok,false);
assert.equal(M.setPerm('search',true),false);
assert.equal(M.gate('search').ok,false);
assert.equal(M.setChatOn('r',false),false);
assert.equal(M.chatOn('r'),false);
assert.equal(M.role.setLevel('r',s.id,read,0),false);
assert.equal(M.role.gate('r',s.id,read).ok,false);
assert.equal(M.MEM.setOn(false),false);
assert.equal(M.MEM.on(),false);
assert.equal(M.delServer(s.id),false);
assert.equal(M.server(s.id).on,false);
await assert.rejects(M.callVia(s,read.name,{}),/停用/);
assert.equal(sent,1);
win.localStorage.setItem=setItem;
assert.equal(M.setPerm('search',true),true);
assert.equal(M.gate('search').ok,true);
assert.equal(M.setChatOn('r',true),true);
assert.equal(M.role.setLevel('r',s.id,read,1),true);
assert.equal(M.MEM.setOn(true),true);
assert.equal(M.MEM.on(),true);
assert(M.putServer(s));
assert.equal(M.putServer({...s,id:M.MEM.id}),null);
await assert.rejects(M.callVia({...s,id:M.MEM.id},read.name,{}),/本機/);
const ctl2=new AbortController(); ctl2.abort();
await assert.rejects(M.MEM.run('memory.list',{},'r',{signal:ctl2.signal}),e=>e.name==='AbortError');
assert.equal(sent,1);
storage.set('warmth.connect.perms','{');
assert.equal(M.gate('read').ok,false);
console.log('MCP 空間不足時撤銷、復原、無效權限與本機工具隔離通過');

const now=new Date(2026,11,31,12,30,0), day={on:true,trig:'daily',at:'12:30',steps:[{}]};
day.lastSlot=M.scheduleSlot(day,now);
assert(day.lastSlot);
assert.equal(M.scheduleSlot(day,new Date(2026,11,31,12,30,45)),'');
assert(M.scheduleSlot(day,new Date(2027,0,1,12,30,45)));
assert.equal(M.scheduleSlot({...day,on:false},new Date(2027,0,1,12,30,45)),'');
const interval={...day,trig:'every',mins:5,last:0,scheduledAt:+now};
assert.equal(M.scheduleSlot(interval,new Date(+now+299999)),'');
assert(M.scheduleSlot(interval,new Date(+now+300000)));
assert.equal(M.scheduleSlot({...interval,last:+now+300000},new Date(+now+300001)),'');
console.log('同時段去重、隔日跨年、停用、間隔首次觸發通過');

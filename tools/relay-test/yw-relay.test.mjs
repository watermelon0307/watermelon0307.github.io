// yw-relay.js（自訂中轉站被 CORS 擋下時改走 relay）的測試：在 Node 裡用假的瀏覽器環境跑，不連網。
//   node tools/relay-test/yw-relay.test.mjs
// 讀取模型時直連失敗可改走 relay。生成只能送一次，另有核對過的拒絕／退款回應才可由模型層決定重試。
// relay 回「沒登入」（401＋X-Warmth-Relay-Error: login）要變成清楚的錯誤（ywRelay = 'auth'），不能當成中轉站的 401；
// 中轉站自己回的 401（金鑰錯）照原樣交給呼叫的人。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SRC = readFileSync(new URL('../../yw-relay.js', import.meta.url), 'utf8');
const RELAY = 'https://sb.test/functions/v1/relay';
function boot(opt) {
  const calls = [];
  const store = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
  const win = {
    YOWEN_AUTH_CONFIG: { supabaseUrl: 'https://sb.test', supabasePublishableKey: 'sb_publishable_x' },
    YowenID: opt.token === undefined ? undefined : { accessToken: async () => opt.token },
    sessionStorage: store(), localStorage: store(), location: { href: 'https://watermelon0307.github.io/', origin: 'https://watermelon0307.github.io' },
    fetch: async (url, init = {}) => {
      const h = new Headers(init.headers || {});
      calls.push({ url: String(url), method: init.method || 'GET', body: init.body, auth: h.get('authorization'), to: h.get('x-relay-to'), key: h.get('x-relay-key') });
      if (String(url) === RELAY) return opt.relay(h);
      return opt.direct(String(url), init);
    },
    Headers, URL, Promise, crypto:globalThis.crypto, setTimeout: fn=>setTimeout(fn,1), clearTimeout, JSON, Error, TypeError, DOMException, atob: (s) => Buffer.from(s, 'base64').toString('binary'),
  };
  win.window = win; win.top = win;
  if(opt.official)win.YWOfficial={is:u=>String(u).startsWith('https://relay.example.com/official/')};
  vm.runInNewContext(SRC, win);
  if(opt.known)win.ywFx.need['relay.example.com']=1;
  return { fx: win.ywFx, calls, win };
}
const cors = () => { throw new TypeError('Load failed'); };
const R = (status, body, hd = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...hd } });
const URL1 = 'https://relay.example.com/v1/chat/completions';
const init = { method: 'POST', headers: { Authorization: 'Bearer sk-user', 'Content-Type': 'application/json' }, body: '{}' };

// 直連成功：不走 relay
{
  const { fx, calls } = boot({ token: 'jwt-user', direct: async () => R(200, { ok: 1 }), relay: async () => assert.fail('不該走 relay') });
  assert.equal((await fx(URL1, init)).status, 200);
  assert.equal(calls.length, 1);
}
// 被 CORS 擋：改走 relay，帶登入憑證；中轉站的金鑰放在 X-Relay-Key
{
  const { fx, calls } = boot({ token: 'jwt-user', direct: cors, relay: async () => R(200, { ok: 1 }, { 'x-warmth-relay': '2' }) });
  const list = new URL('models', 'https://relay.example.com/v1/').href;
  assert.equal((await fx(list, {headers:init.headers})).status, 200);
  assert.equal(fx.need['relay.example.com'],1);
  assert.equal(calls.length,3);
  assert.ok(calls.every(c=>c.method==='GET'&&c.body===undefined));
  assert.equal((await fx(URL1, init)).status, 200);
  assert.equal(calls.length,4);
  const rc = calls.at(-1);
  assert.equal(rc.url,RELAY);
  assert.equal(rc.method,'POST');
  assert.equal(rc.body,init.body);
  assert.equal(rc.auth, 'Bearer jwt-user'); assert.equal(rc.key, 'Bearer sk-user'); assert.equal(rc.to, URL1);
}
// relay 說沒登入：清楚的錯誤，不是中轉站的 401
for (const token of ['', 'jwt-expired']) {
  const { fx } = boot({ known:true, token, direct: cors, relay: async () => R(401, { error: { message: '要先登入', code: 'login' } }, { 'x-warmth-relay': '2', 'x-warmth-relay-error': 'login' }) });
  await assert.rejects(fx(URL1, init), (e) => e.ywRelay === 'auth' && /登入/.test(e.message) && /金鑰不用改/.test(e.message), '沒登入（token=' + JSON.stringify(token) + '）');
}
// 中轉站自己回 401（金鑰錯）：照原樣交給呼叫的人
{
  const { fx } = boot({ known:true, token: 'jwt-user', direct: cors, relay: async () => R(401, { error: { message: 'invalid api key' } }, { 'x-warmth-relay': '2' }) });
  const r = await fx(URL1, init);
  assert.equal(r.status, 401); assert.equal((await r.json()).error.message, 'invalid api key');
}
// relay 自己擋下的其他原因（例如每天的上限）：照原樣交給呼叫的人，App 會顯示 message
{
  const { fx } = boot({ known:true, token: 'jwt-user', direct: cors, relay: async () => R(429, { error: { message: '今天的轉送次數用完了', code: 'daily' } }, { 'x-warmth-relay': '2', 'x-warmth-relay-error': 'daily' }) });
  const r = await fx(URL1, init);
  assert.equal(r.status, 429); assert.match((await r.json()).error.message, /今天的轉送次數/);
}
// relay 沒部署（沒有 x-warmth-relay）：照舊說 relay 還沒部署
{
  const { fx } = boot({ known:true, token: 'jwt-user', direct: cors, relay: async () => R(404, { msg: 'not found' }) });
  await assert.rejects(fx(URL1, init), (e) => e.ywRelay === 'missing');
}
// 沒有 relay 標頭時，區分暫時錯誤與缺少部署。不要洩漏上游本文，也不重送。
for (const [status, kind] of [[408, 'timeout'], [429, 'rate'], [502, 'server'], [503, 'server'], [504, 'timeout'], [546, 'server'], [200, 'unreachable']]) {
  const { fx, calls } = boot({ token: 'jwt-user', direct: cors, relay: async () => R(status, { message: 'private-body' }) });
  await assert.rejects(fx.viaRelay(URL1, init), e => e.ywRelay === kind && e.status === status && !/部署|private-body/.test(e.message));
  assert.equal(calls.length, 1);
}
// 連線錯誤也可能發生在上游已接受付費內容之後。這裡刻意讓第二次成功以偵測隱性重送。
for(const known of [true,false])for(const suffix of ['chat/completions','messages','images/generations','embeddings']){
  let accepted=0;
  const transport=async()=>{
    if(++accepted===1)throw new TypeError('lost response with private content');
    return R(200,{ok:1},{'x-warmth-relay':'2'});
  };
  const {fx,calls}=boot({known,token:'jwt-user',direct:transport,relay:transport});
  const url='https://relay.example.com/v1/'+suffix;
  await assert.rejects(fx(url,init),e=>e.ywRelay==='unconfirmed'&&!/private|jwt-user|sk-user/.test(e.message));
  assert.equal(accepted,1);
  assert.equal(calls.length,1);
  assert.equal(calls[0].url,known?RELAY:url);
  assert.equal(calls[0].body,init.body);
  assert.equal(!!fx.need['relay.example.com'],known);
}
for(const status of [401,403]){
  const {fx,calls}=boot({known:true,token:'jwt-user',direct:cors,relay:async()=>R(status,{})});
  await assert.rejects(fx(URL1,init),e=>e.ywRelay==='auth');
  assert.equal(calls.length,1,'不得再用公開金鑰重送付費本文');
}
for(const known of [false,true]) {
  const a=new AbortController();
  const {fx,calls}=boot({known,token:'jwt-user',direct:cors,relay:cors});
  a.abort();
  await assert.rejects(fx(URL1,{...init,signal:a.signal}),e=>e.name==='AbortError');
  assert.equal(calls.length,0);
}
{
  const {fx,calls}=boot({official:true,known:true,token:'jwt-user',direct:cors,relay:async()=>assert.fail('官方請求不走 relay')});
  const url='https://relay.example.com/official/chat/completions';
  await assert.rejects(fx(url,init),TypeError);
  assert.deepEqual(calls.map(c=>c.url),[url]);
}
// 不把原帳號的請求帶到另一個帳號。涵蓋換證、等待轉送及回應抵達三個階段。
function sign(win,uid,token) {
  const session={user:{id:uid},access_token:token};
  win.localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({currentSession:session}));
}
const account = e => e.ywRelay === 'account' && !/secret|private|jwt/.test(e.message);
const reply = () => R(200,{ok:true},{'x-warmth-relay':'3'});
for (const operation of ['switch','logout','refresh','stale','depart','cancel']) {
  const {fx,win,calls}=boot({known:true,token:'old.jwt',relay:reply,direct:cors});
  const ac=new AbortController();
  sign(win,'first','old.jwt');
  if(operation==='depart')win.YWIdn={isCurrent:()=>false};
  let asked=0;
  win.YowenID.accessToken=async()=>{
    ++asked;
    if(operation==='switch')sign(win,'second','new.jwt');
    if(operation==='logout')win.localStorage.removeItem('yowen_supabase_auth_v1');
    if(operation==='refresh')sign(win,'first','new.jwt');
    if(operation==='cancel') {
      ac.abort();
      return new Promise(()=>{});
    }
    return 'new.jwt';
  };
  const task=fx(URL1,{...init,signal:ac.signal});
  if(operation==='refresh') {
    assert.ok((await task).ok);
    assert.deepEqual(calls.map(c=>c.auth),['Bearer new.jwt']);
  } else {
    await assert.rejects(task,operation==='cancel'?e=>e.name==='AbortError':account);
    assert.equal(calls.length,0,operation);
    assert.equal(asked,operation==='depart'?0:1);
  }
}
for(const known of [false,true])for(const failure of ['late','network','aborted']){
  const ac=new AbortController();
  let cancelled=0;
  const arrive=async()=>{
    if(failure==='aborted')ac.abort(); else sign(win,'second','new.jwt');
    if(failure==='network')throw new TypeError('private network error');
    return new Response(new ReadableStream({cancel(){cancelled++;}}),{headers:{'x-warmth-relay':'3'}});
  };
  const {fx,calls,win}=boot({known,token:'old.jwt',direct:arrive,relay:arrive});
  sign(win,'first','old.jwt');
  await assert.rejects(fx(URL1,{...init,signal:ac.signal}),failure==='aborted'?e=>e.name==='AbortError':account);
  assert.equal(calls.length,1);
  assert.equal(cancelled,failure==='network'?0:1);
}
for(const known of [true,false]){
  const {fx,calls,win}=boot({known,token:'jwt-user',direct:cors,relay:cors});
  win.YWIdn={isCurrent:()=>false};
  await assert.rejects(fx(URL1,init),account);
  assert.equal(calls.length,0);
}
// 跨域直連不擅加標頭，同源端使用獨立亂數識別碼。每次傳送保留明確傳入的值。
const v4=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
for(const fallback of [false,true]) {
  const keys=[];
  const {fx,win}=boot({direct:(u,opt)=>{
    assert.equal(opt.redirect,'error');
    keys.push(new Headers(opt.headers).get('idempotency-key'));
    return reply();
  }});
  if(fallback)win.crypto={getRandomValues:bytes=>globalThis.crypto.getRandomValues(bytes)};
  const explicit={...init,headers:{...init.headers,'iDempotency-Key':'caller-key'}};
  for(const url of [URL1,win.location.origin+'/v1/chat/completions']) {
    await fx(url,init);await fx(url,init);await fx(url,explicit);
  }
  assert.deepEqual(keys.slice(0,3),[null,null,'caller-key']);
  assert.match(keys[3],v4);assert.match(keys[4],v4);
  assert.notEqual(keys[3],keys[4]);
  assert.equal(keys[5],'caller-key');
  assert.equal(new Headers(init.headers).has('idempotency-key'),false);
}
{
  const ids=[];
  const {fx,win,calls}=boot({known:true,token:'jwt-user',direct:cors,relay:h=>{
    ids.push(JSON.parse(h.get('x-relay-h'))['x-warmth-dispatch']);
    return reply();
  }});
  await fx(URL1,init);await fx(URL1,init);
  assert.match(ids[0],v4);assert.match(ids[1],v4);assert.notEqual(ids[0],ids[1]);
  win.crypto={};
  assert.throws(()=>fx(URL1,init),/亂數/);
  assert.equal(calls.length,2);
}
// 只傳遞模型通訊協定需要的欄位。伺服器看不到瀏覽器診斷、任意憑證或假造的傳送碼。
{
  const {fx,calls}=boot({known:true,token:'jwt-user',direct:cors,relay:h=>{
    const extra=JSON.parse(h.get('x-relay-h'));
    assert.deepEqual(Object.keys(extra).sort(),['anthropic-beta','anthropic-version','x-api-key','x-warmth-dispatch']);
    assert.equal(extra['x-api-key'],'fixture');
    assert.equal(extra['anthropic-version'],'2023-06-01');
    assert.match(extra['x-warmth-dispatch'],v4);
    assert.notEqual(extra['x-warmth-dispatch'],'00000000-0000-4000-8000-000000000001');
    assert.equal(h.get('authorization'),'Bearer jwt-user');
    assert.equal(h.get('x-relay-key'),'Bearer sk-user');
    return reply();
  }});
  await fx(URL1,{...init,headers:{...init.headers,'anthropic-beta':'beta','AntHropIC-Version':'2023-06-01',
    'x-api-key':'fixture',cookie:'private','x-extra-token':'private','x-stainless-os':'private',
    'x-warmth-dispatch':'00000000-0000-4000-8000-000000000001'}});
  assert.equal(calls.length,1);
}
console.log('yw-relay ok');

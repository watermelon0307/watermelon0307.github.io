import {test} from 'node:test';
import assert from 'node:assert/strict';
import {html,lib} from './build.mjs';
import {start} from './bot.mjs';
import {signature,vault} from './gateway.mjs';
import {play} from '../../qqbot/world.mjs';
import {shortcuts,parse,commands} from '../../qqbot/commands.mjs';

class Bucket{
  records=new Map();
  get(k){return this.records.get(k)}
  put(k,v,{onlyIf}){
    const old=this.get(k);
    if(onlyIf.etagMatches?old?.etag!==onlyIf.etagMatches:old)return null;
    const rec={arrayBuffer:()=>v.buffer,etag:crypto.randomUUID()};
    this.records.set(k,rec);
    return rec;
  }
}
const actor=(text,user='u1',group='',role='user')=>({text,user,group,role,id:crypto.randomUUID(),now:Date.now()});
test('directory, shortcut panel, free academy assets, timing',()=>{
  assert.equal(shortcuts.length,24);
  for(const n of shortcuts)assert.ok(parse('/'+n),n);
  assert.equal(parse('帮我签到').name,'簽到');
  assert.equal(parse('／记忆列表').name,'記憶列表');
  assert.equal(parse('幫我練習日文').name,'學習');
  for(const c of commands)assert.ok(play({},actor('/'+c.name),lib)?.text,c.name);
  const times=[],s={};
  for(let i=0;i<1000;i++){
    const e=actor('/簽到','u'+i),start=performance.now();
    play(s,e,lib);
    times.push(performance.now()-start);
  }
  const p95=times.sort((a,b)=>a-b)[949];
  console.log('in-memory P95',p95.toFixed(2),'ms');
  assert.ok(p95<200);
  for(const [key,bank] of Object.entries(lib.banks)){
    assert.ok(bank.length);
    const scope={};
    play(scope,actor('/學習 '+key),lib);
    const q=bank.find(t=>t.id===scope.people.u1.study.current.id);
    assert.match(play(scope,actor('/答題 '+(q.a+1)),lib).text,/答對/);
    assert.equal(scope.people.u1.study.correct,1);
  }
});
test('group separation, deduplication, opt-in, room readiness and permissions',()=>{
  const group={},other={},send=(text,who='u1',role='user')=>play(group,actor(text,who,'g',role),lib)?.text;
  const msg=actor('/签到','u1','g');
  play(group,msg,lib);assert.equal(play(group,msg,lib),null);
  assert.equal(group.people.u1.flowers,3);
  assert.match(send('/群聊記憶開關 開'),/管理員/);
  assert.match(send('/記住 甜湯'),/未開啟/);
  send('/群聊記憶開關 開','u9','admin');send('/記住 甜湯');
  assert.doesNotMatch(send('/記憶','u2'),/甜湯/);
  assert.doesNotMatch(play(other,actor('/記憶'),lib).text,/甜湯/);
  send('/召喚 '+lib.roles[0].name);
  assert.doesNotMatch(send('/記憶'),/甜湯/);
  send('/猜動漫');send('/加入房間 1001','u2');
  assert.match(send('/開始遊戲'),/等待/);
  send('/準備','u2');assert.match(send('/開始遊戲'),/作答/);
  send('/TRPG','u3');assert.equal(Object.keys(group.rooms).length,2);
  send('/群聊記憶開關 關','u9','admin');
  assert.doesNotMatch(JSON.stringify(group),/甜湯/);
  assert.match(send('/郵件摘要','u2'),/私聊/);
  assert.match(send('/轉交 測試','u3'),/私聊/);
});
test('authenticated owner, encrypted credentials, signed events, private binding, MCP consent, duplicate suppression and revocation',async t=>{
  const site=start(html,lib,{supabaseUrl:'https://identity.test',supabasePublishableKey:'test'});
  const env={SITE_OWNER_EMAIL:'owner@example.test',BUCKET:new Bucket(),WRAP_KEY:'12'.repeat(32)};
  const origin='https://gateway.test',secret='testing-secret-value',calls=[],waiting=[];
  const headers={'oai-authenticated-user-id':'1','oai-authenticated-user-email':env.SITE_OWNER_EMAIL,origin,'content-type':'application/json'};
  const request=(path,h={},data)=>site.fetch(new Request(origin+path,{method:data?'POST':'GET',headers:h,body:data&&JSON.stringify(data)}),env,{waitUntil:p=>waiting.push(p)});
  t.mock.method(globalThis,'fetch',async (url,opts)=>{
    if(url==='https://bots.qq.com/app/getAppAccessToken')return Response.json({access_token:'sample',expires_in:600});
    if(url==='https://identity.test/auth/v1/user')return Response.json({id:'example'});
    if(url==='https://model.test/')return Response.json({choices:[{message:{content:'測試答案'}}]});
    assert.match(url,/^https:\/\/api\.sgroup\.qq\.com\/v2\//);
    calls.push(JSON.parse(opts.body));return Response.json({});
  });
  assert.equal((await request('/admin/api')).status,401);
  assert.equal((await request('/admin/api',{...headers,'oai-authenticated-user-email':'other'})).status,403);
  assert.equal((await request('/admin/api',{...headers,origin:'https://other.test'},{})).status,403);
  const config=await (await request('/admin/api',headers,{app:'123456789',secret,sync:true,memory:true,role:lib.roles[0].id})).json();
  assert.ok(config.callback);
  assert.ok(!JSON.stringify(config).includes(secret));
  assert.ok(!new TextDecoder().decode(env.BUCKET.get('account').arrayBuffer()).includes(secret));
  const path=new URL(config.callback).pathname,time=String(Math.floor(Date.now()/1000));
  const proof=await (await request(path,{},{op:13,d:{event_ts:time,plain_token:'challenge'}})).json();
  assert.equal(proof.signature,await signature(secret,time+'challenge'));
  await Promise.all(waiting.splice(0));
  assert.equal((await request(path,{},{op:0})).status,401);
  async function event(content,id=crypto.randomUUID(),group){
    const ev={op:0,t:group?'GROUP_AT_MESSAGE_CREATE':'C2C_MESSAGE_CREATE',d:{id,author:{user_openid:'test',member_openid:'test'},content,group_openid:group}};
    const sign=await signature(secret,time+JSON.stringify(ev));
    const res=await request(path,{'x-signature-timestamp':time,'x-signature-ed25519':sign},ev);
    assert.equal(res.status,200);
    await Promise.all(waiting.splice(0));
    return calls.at(-1).content;
  }
  const token=(await (await request('/admin/api',headers,{token:'create'})).json()).token;
  const rpc=(method,params,auth=token)=>request('/api/qq/mcp',{authorization:'Bearer '+auth},{method,params,id:1,jsonrpc:'2.0'});
  const call=async (name,args={})=>(await (await rpc('tools/call',{name,arguments:args})).json()).result;
  assert.equal((await rpc('initialize',{},secret)).status,401);
  assert.equal((await (await rpc('tools/list')).json()).result.tools.length,4);
  assert.match(await event('/签到','first'),/成功/);
  await event('/签到','first');assert.equal(calls.length,1);
  await event('/記住 保密');
  assert.doesNotMatch(await event('/記憶','second','g1'),/保密/);
  const code=(await event('/綁定餘溫')).split('\n').pop();
  const appHeaders={origin:'https://watermelon0307.github.io',authorization:'Bearer valid'};
  assert.equal((await request('/app/bind',appHeaders,{code})).status,200);
  assert.equal((await request('/app/bind',appHeaders,{code})).status,403);
  assert.match(await (await request('/app/command',appHeaders,{text:'/記憶'})).text(),/保密/);
  await event('你好');
  assert.equal((await call('qqbot_list_history')).content[0].text,'[]');
  await event('/訊息同步 開');await event('早安');
  const pending=JSON.parse((await call('qqbot_list_pending')).content[0].text);
  assert.equal(pending.length,1);assert.equal(pending[0].text,'早安');
  const args={event_id:pending[0].event_id,text:'收到'};
  assert.equal((await call('qqbot_reply_event',args)).isError,false);
  assert.equal((await call('qqbot_reply_event',args)).isError,true);
  await event('/訊息同步 關');assert.equal((await call('qqbot_list_history')).content[0].text,'[]');
  Object.assign(env,{WARMTH_MODELS:'model',WARMTH_AI_URL:'https://model.test/',WARMTH_AI_KEY:'demo'});
  assert.equal(await event('/聊天 你好'),'測試答案');
  await event('/解除綁定');
  assert.equal((await request('/app/command',appHeaders,{text:'/記憶'})).status,403);
  await request('/admin/api',headers,{token:'revoke'});assert.equal((await rpc('initialize')).status,401);
  await request('/admin/api',headers,{remove:true});
  assert.equal((await (await vault(env)).get('account')).value,null);
});

test('Worker transport refuses redirects, categorizes errors and never echoes the secret',async t=>{
  const env={SITE_OWNER_EMAIL:'owner@example.test',BUCKET:new Bucket(),WRAP_KEY:'11'.repeat(32)};
  const site=start(html,lib,{}),origin='https://gateway.test';
  const headers={'oai-authenticated-user-id':'1','oai-authenticated-user-email':env.SITE_OWNER_EMAIL,origin,'content-type':'application/json'};
  const secret='test-only-should-not-echo';
  let failure='offline',calls=0;
  t.mock.method(globalThis,'fetch',async(url,req)=>{
    calls++;
    assert.equal(req.redirect,'manual');
    assert.equal(url,'https://bots.qq.com/app/getAppAccessToken');
    if(failure==='offline')throw Error('network failure');
    if(failure==='redirect')return Response.redirect('https://other.test');
    return Response.json({code:100007,message:'appid invalid '+secret});
  });
  for(const [kind,expected] of [['offline',/伺服器連不到/],['redirect',/重新導向/],['badid',/QQ 100007/]]){
    failure=kind;
    const res=await site.fetch(new Request(origin+'/admin/api',{method:'POST',headers,body:JSON.stringify({app:'1234567',secret})}),env,{});
    assert.equal(res.status,422);
    const {error}=await res.json();
    assert.match(error,expected);
    assert.ok(!error.includes(secret));assert.equal(env.BUCKET.get('account'),undefined);
  }
  assert.equal(calls,3);
});

test('owner-only foreground session, QQ identification, private delivery, cancellation',async t=>{
  const env={SITE_OWNER_EMAIL:'owner@example.test',BUCKET:new Bucket(),WRAP_KEY:'57'.repeat(32)};
  const origin='https://gateway.test',site=start(html,lib,{});
  const headers={'oai-authenticated-user-id':'1','oai-authenticated-user-email':env.SITE_OWNER_EMAIL,origin,'content-type':'application/json'};
  const store=await vault(env);
  await store.put('account',{app:'123456',secret:'testing',hook:'testtemporary'});
  const open=h=>site.fetch(new Request(origin+'/admin/online',{method:'POST',headers:h,body:'{}'}),env,{});
  assert.equal((await open({})).status,401);
  assert.equal((await open({...headers,origin:'https://other.test'})).status,403);
  const listeners={},outbound=[],messages=[];
  let closed=false;
  const ws={accept(){},addEventListener(key,fn){listeners[key]=fn},send(payload){outbound.push(JSON.parse(payload))},close(){closed=true}};
  t.mock.method(globalThis,'fetch',async (url,opts)=>{
    if(url==='https://bots.qq.com/app/getAppAccessToken')return Response.json({access_token:'dummy-token',expires_in:600});
    if(url==='https://api.sgroup.qq.com/gateway')return Response.json({url:'wss://gateway.qq.com/bot'});
    if(url==='https://gateway.qq.com/bot')return {webSocket:ws};
    if(url==='https://api.sgroup.qq.com/v2/users/abc/messages'){messages.push(JSON.parse(opts.body));return Response.json({})}
    throw Error('unexpected');
  });
  const res=await open(headers);
  assert.equal(res.status,200);
  const packet=event=>listeners.message({data:JSON.stringify(event)});
  try{
    await packet({op:10,d:{heartbeat_interval:40000}});
    assert.equal(outbound[0].op,2);
    assert.equal(outbound[0].d.token,'QQBot dummy-token');
    await packet({op:0,t:'READY'});
    const e={op:0,t:'C2C_MESSAGE_CREATE',d:{id:'card-1',author:{user_openid:'abc'},content:'/狀態'}};
    await packet(e);await packet(e);
    assert.equal(messages.length,1);assert.match(messages[0].content,/餘溫在線/);
    assert.equal((await store.get('account')).value.app,'123456');
  }finally{await res.body.cancel()}
  assert.equal(closed,true);
});

test('QQ upgrade timeout stops once a live socket is returned',async t=>{
  const {connectQQ}=await import('./foreground.mjs');
  t.mock.timers.enable({apis:['setTimeout']});
  t.mock.method(AbortSignal,'timeout',ms=>{
    const controller=new AbortController();
    setTimeout(()=>controller.abort(),ms);
    return controller.signal;
  });
  let upgradeSignal;
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    if(url==='https://bots.qq.com/app/getAppAccessToken')return Response.json({access_token:'dummy',expires_in:600});
    if(url==='https://api.sgroup.qq.com/gateway')return Response.json({url:'wss://gateway.qq.com/bot'});
    if(url==='https://gateway.qq.com/bot'){
      upgradeSignal=options.signal;
      return {webSocket:{}};
    }
    throw Error('unexpected');
  });
  assert.ok((await connectQQ({app:'123456',secret:'testing',hook:'handshake-test'})).ws);
  t.mock.timers.tick(9500);
  assert.equal(upgradeSignal.aborted,false);
});

test('wake proof, lease exclusivity, session resume, event replay and owner pause',async t=>{
  const {hash,linkKey}=await import('./gateway.mjs');
  const {clock}=await import('../../supabase/functions/qq-link/index.ts');
  const proof='ae'.repeat(32),digest=await hash(proof);
  const env={QQ_WAKE_DIGEST:digest,SITE_OWNER_EMAIL:'owner@example.test',BUCKET:new Bucket(),WRAP_KEY:'69'.repeat(32)};
  const origin='https://test.invalid',site=start(html,lib,{});
  const headers={'oai-authenticated-user-id':'1','oai-authenticated-user-email':env.SITE_OWNER_EMAIL,origin,'content-type':'application/json'};
  const store=await vault(env),cfg={app:'987654',secret:'testing',hook:'test-daemon'};
  const key=await linkKey(cfg);
  await store.put('account',cfg);
  const listeners=[],outbound=[],jobs=[],sent=[];
  let opened=0,closed=0,triggered=0;
  const ctx={waitUntil:p=>jobs.push(p)};
  const request=(path,h={},body={})=>new Request(origin+path,{method:'POST',headers:h,body:JSON.stringify(body)});
  const wake=(s=proof)=>site.fetch(request('/internal/qq-link',{'x-qq-wake':s}),env,ctx);
  const admin=body=>site.fetch(body?request('/admin/api',headers,body):new Request(origin+'/admin/api',{headers}),env,ctx);
  for(const token of ['',digest,proof]){
    const res=await clock(request('/',{'x-qq-wake':token}),async()=>digest,()=>triggered++);
    assert.equal(res.status,token===proof?202:401);
  }
  assert.equal(triggered,1);
  assert.equal((await wake('')).status,401);
  assert.equal((await wake(digest)).status,401);
  assert.equal((await site.fetch(request('/admin/online',headers),env,ctx)).status,409);
  t.mock.method(globalThis,'fetch',async (url,opts)=>{
    if(url==='https://bots.qq.com/app/getAppAccessToken')return Response.json({access_token:'test',expires_in:600});
    if(url==='https://api.sgroup.qq.com/gateway')return Response.json({url:'wss://gateway.qq.com/bot'});
    if(url==='https://gateway.qq.com/bot'){
      const events={};listeners.push(events);
      return {webSocket:{accept(){opened++},addEventListener(k,fn){events[k]=fn},send(x){outbound.push(JSON.parse(x))},close(){closed++}}};
    }
    if(url==='https://api.sgroup.qq.com/v2/users/abc/messages'){sent.push(opts.body);return Response.json({})}
    throw Error('unexpected');
  });
  const message=event=>listeners.at(-1).message({data:JSON.stringify(event)});
  const hello={op:10,d:{heartbeat_interval:30000}};
  const incoming={op:0,t:'C2C_MESSAGE_CREATE',s:4,d:{id:'event1',author:{user_openid:'abc'},content:'/狀態'}};
  const connect=async()=>{
    const prior=opened;
    const res=await wake();
    assert.equal(res.status,200);
    for(let i=0;i<100&&opened===prior;i++)await new Promise(r=>setTimeout(r,3));
    assert.equal(opened,prior+1);
    await message(hello);
    return res.body;
  };
  let stream=await connect();
  try{
    assert.equal((await wake()).status,204);
    assert.equal(outbound[0].op,2);
    await message({op:0,t:'READY',s:1,d:{session_id:'sensitive-session'}});
    await message(incoming);
    await message({op:11});
    const state=await (await admin()).json();
    assert.equal(state.link.online,true);
    assert.ok(!JSON.stringify(state).includes('sensitive-session'));
    await stream.cancel();await Promise.all(jobs.splice(0));
    assert.equal(closed,1);
    stream=await connect();
    assert.deepEqual(outbound[1],{op:6,d:{token:'QQBot test',session_id:'sensitive-session',seq:4}});
    await message(incoming);
    await message({op:0,t:'RESUMED',s:5});
    assert.equal((await (await admin({background:false})).json()).link.enabled,false);
    assert.equal((await wake()).status,204);
    await message({...incoming,s:6,d:{...incoming.d,id:'event2'}});
    assert.equal((await store.get(key)).value,null);
  }finally{await stream.cancel();await Promise.all(jobs)}
  assert.equal(sent.length,1);
  assert.equal(closed,2);
  assert.equal((await (await admin({background:true})).json()).link.online,false);
});

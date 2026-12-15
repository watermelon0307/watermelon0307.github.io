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
    return calls.at(-1).content??calls.at(-1).markdown?.content;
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
    if(url==='https://api.sgroup.qq.com/v2/groups/test-group/messages'||url==='https://api.sgroup.qq.com/v2/users/abc/messages'){messages.push(JSON.parse(opts.body));return Response.json({})}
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
    assert.equal(messages.length,1);assert.match(messages[0].content??messages[0].markdown?.content,/餘溫在線/);
    await packet({op:0,t:'GROUP_AT_MESSAGE_CREATE',d:{id:'group-foreground',group_openid:'test-group',author:{member_openid:'abc'},content:'<@!123456> /狀態'}});
    assert.equal(messages.length,2);assert.match(messages.at(-1).content??messages.at(-1).markdown?.content,/群組代碼/);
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
    if(url==='https://api.sgroup.qq.com/v2/groups/test-group/messages'||url==='https://api.sgroup.qq.com/v2/users/abc/messages'){sent.push(opts.body);return Response.json({})}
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
    await message({op:0,t:'GROUP_AT_MESSAGE_CREATE',s:6,d:{id:'group-ws',group_openid:'test-group',author:{member_openid:'abc'},content:'/狀態'}});
    await jobs.at(-1);
    assert.match(JSON.parse(sent.at(-1)).markdown.content,/群組代碼/);
    assert.equal((await (await admin({background:false})).json()).link.enabled,false);
    assert.equal((await wake()).status,204);
    await message({...incoming,s:6,d:{...incoming.d,id:'event2'}});
    assert.equal((await store.get(key)).value,null);
  }finally{await stream.cancel();await Promise.all(jobs)}
  assert.equal(sent.length,2);
  assert.equal(closed,2);
  assert.equal((await (await admin({background:true})).json()).link.online,false);
});

test('Cloud QQ: signed official role replies, group routing, quote handling, privacy and a shared daily ceiling',async t=>{
  const {generateKeyPairSync}=await import('node:crypto');
  const {makeChat}=await import('../../supabase/functions/qq-chat/index.ts');
  const {privateKey,publicKey}=generateKeyPairSync('ed25519');
  const fake={SUPABASE_URL:'https://db.test',SUPABASE_SERVICE_ROLE_KEY:'test',WARMTH_LLM_KEY:'test-only',
    WARMTH_LLM_BASE:'https://model.test',QQ_GATEWAY_PUBLIC_KEY:Buffer.from(publicKey.export({format:'jwk'}).x,'base64url').toString('hex')};
  const jobs=[],sent=[],requests=[],prompts=[];
  let limit=false;
  const service=makeChat({get:k=>fake[k]},async (url,opts)=>{
    if(url.includes('warmth_config'))return Response.json([{value:{basic:'test'}}]);
    if(url.includes('warmth_qq_ai_slot'))return Response.json(limit?'limit':'reserved');
    assert.equal(url,'https://model.test/chat/completions');
    prompts.push(JSON.parse(opts.body).messages);
    return Response.json({choices:[{message:{content:'嗨！要去練團嗎？'}}]});
  });
  const site=start(html,lib,{}),origin='https://gate.test',env={QQ_WAKE_DIGEST:'',WRAP_KEY:'17'.repeat(32),BUCKET:new Bucket(),
    SITE_OWNER_EMAIL:'owner@test.invalid',QQ_CHAT_SIGNING_KEY:privateKey.export({type:'pkcs8',format:'der'}).toString('hex')};
  const cfg={cards:false,hook:'a1'.repeat(18),secret:'qq-secret',app:'987654',role:'official_mygo_anon',sync:true,inbox:'test'};
  const store=await vault(env);await store.put('account',cfg);
  const ctx={waitUntil:p=>jobs.push(p)};
  t.mock.method(globalThis,'fetch',async (url,opts)=>{
    if(url.endsWith('/qq-chat')){
      requests.push(JSON.parse(opts.body));
      return service(new Request(url,opts));
    }
    if(url.endsWith('getAppAccessToken'))return Response.json({access_token:'dummy',expires_in:600});
    assert.match(url,/\/v2\/(users|groups)\/[\w-]+\/messages$/);
    sent.push({url,...JSON.parse(opts.body)});return Response.json({id:'sent-'+sent.length});
  });
  async function publish(content,group='',kind,user='u1',extra={}){
    const before=sent.length;
    const event={op:0,id:kind==='GROUP_ADD_ROBOT'?'add-test-1':undefined,t:kind||(group?'GROUP_MESSAGE_CREATE':'C2C_MESSAGE_CREATE'),d:{
      id:crypto.randomUUID(),author:{member_openid:user,user_openid:user},group_openid:group||undefined,content,...extra}};
    const body=JSON.stringify(event),time=String(Math.floor(Date.now()/1000));
    const headers={'x-signature-timestamp':time,'x-signature-ed25519':await signature(cfg.secret,time+body)};
    const res=await site.fetch(new Request(origin+'/qq/'+cfg.hook,{method:'POST',headers,body}),env,ctx);
    assert.equal(res.status,200);
    await Promise.all(jobs.splice(0));
    return sent.slice(before);
  }
  await publish('/記住 私人資訊ABC');
  const dm=await publish('愛音醬');
  assert.equal(dm.length,1);
  assert.match(dm[0].content,/練團/);
  assert.match(dm[0].url,/users\/u1/);
  assert.match(prompts[0][0].content,/千早愛音/);
  assert.match(prompts[0][0].content,/私人資訊ABC/);
  assert.deepEqual(await publish('路人甲','g1'),[]);
  const first=await publish('<@!987654> 下午好','g1','GROUP_AT_MESSAGE_CREATE');
  assert.equal(first.length,1);
  assert.equal(first[0].msg_seq,1);assert.match(first[0].url,/groups\/g1/);
  assert.equal(prompts.at(-1).at(-1).content,'下午好');
  assert.doesNotMatch(JSON.stringify(prompts.at(-1)),/私人資訊ABC|愛音醬/);
  const reference='sent-'+sent.length;
  const used=requests.length;
  const noTag=await publish('免@测试','g1',undefined,'u4');
  assert.equal(noTag.length,1);
  assert.match(noTag[0].content,/已收到這則未 @ 的訊息/);
  assert.match(noTag[0].content,/自然接話/);
  assert.equal(requests.length,used);
  const ask=async text=>(await publish('<@!987654> '+text,'g1','GROUP_AT_MESSAGE_CREATE'))[0]?.content;
  assert.match(prompts.at(-1)[0].content,/節奏吉他手/);
  assert.match(prompts.at(-1)[0].content,/愛音給長崎爽世取的暱稱/);
  assert.match(await ask('角色库大全'),/角色庫 1/);
  assert.match(await ask('能发语音吗'),/只能打字/);
  assert.match(await ask('Soyorin 是誰？'),/我給她取的/);
  assert.match(await ask('谁取的？'),/是我取的/);
  assert.match(await ask('粉丝？不是你取的吗？'),/是我取的/);
  assert.equal(requests.length,used);
  assert.deepEqual(await publish('路人乙','g1',undefined,'u2'),[]);
  assert.deepEqual(await publish('路人甲','g2'),[]);
  assert.deepEqual(await publish('<@!someone> 好啊','g1'),[]);
  assert.equal((await publish('接著說呢','g1')).length,1);
  assert.equal((await publish('引用你','g1',undefined,'u2',{message_reference:{message_id:reference}})).length,1);
  assert.equal((await publish('爱音酱，今天練團嗎','g2')).length,1);
  assert.equal((await publish('<@!bot-id> /状态','g3',undefined,'u3',{mentions:[{id:'bot-id',is_you:true}]}))[0].content.includes('群組代碼'),true);
  assert.deepEqual(await publish('愛音','g1',undefined,'u2',{author:{bot:true,member_openid:'u2'}}),[]);
  assert.deepEqual(await publish('不應轉私聊','','GROUP_MESSAGE_CREATE'),[]);
  assert.equal((await store.get('inbox/test')).value,undefined);
  await publish('/角色茶話會 長崎爽世');
  const tea=prompts.at(-1);
  assert.equal(tea.length,2);
  assert.doesNotMatch(JSON.stringify(tea),/私人資訊ABC/);
  const pair=JSON.parse(tea[0].content.split('\n').at(-1));
  assert.equal(pair.character,'千早愛音');
  assert.match(pair.profile.voice,/先開一句玩笑/);
  assert.equal(pair.guest.character,'長崎爽世');
  assert.match(pair.guest.voice,/以輕聲問句/);
  await publish('/切換 長崎爽世');
  await publish('今天練習怎麼樣？');
  assert.match(prompts.at(-1)[0].content,/以輕聲問句/);
  assert.doesNotMatch(JSON.stringify(prompts.at(-1)),/私人資訊ABC|先開一句玩笑/);
  limit=true;
  const max=await publish('繼續','g1');
  assert.equal(max.length,1);
  assert.match(max[0].content,/200 次/);
  assert.equal(requests.length,prompts.length+1);
  const headers={origin,'oai-authenticated-user-id':'owner','oai-authenticated-user-email':env.SITE_OWNER_EMAIL,'content-type':'application/json'};
  const settings=body=>site.fetch(new Request(origin+'/admin/api',{method:'POST',headers,body:JSON.stringify(body)}),env,ctx);
  assert.equal((await settings({groupMode:'wrong'})).status,400);
  const data=await (await settings({groupMode:'mentions'})).json();
  assert.equal(data.groupsSeen.length,3);assert.equal(data.groupDelivery.accepted,true);
  assert.ok(data.groupsSeen.some(row=>row.plain>0));
  assert.equal(data.chat,true);assert.ok(!JSON.stringify(data).includes('私人資訊ABC'));
  assert.deepEqual(await publish('愛音','g1'),[]);
  assert.deepEqual(await publish('免@測試','g1'),[]);
  assert.equal((await publish('/狀態','g1','GROUP_AT_MESSAGE_CREATE')).length,1);
  await settings({groupMode:'natural'});
  const count=requests.length;
  const panel=(await publish('菜单','g1',undefined,'menu-user'))[0];
  assert.match(panel.content,/千早愛音.*今日精選/);
  const next=panel.keyboard.content.rows.flatMap(r=>r.buttons).find(b=>b.render_data.label==='下一頁').action;
  assert.equal(next.type,2);assert.equal(next.enter,true);
  assert.match((await publish(next.data,'g1',undefined,'menu-user'))[0].content,/角色時光/);
  assert.match((await publish('下一页','g1',undefined,'menu-user'))[0].content,/遊戲與學習/);
  assert.deepEqual(await publish('下一页','g1',undefined,'fresh'),[]);
  assert.deepEqual(await publish('大家吃飯了嗎','g1',undefined,'menu-user'),[]);
  assert.deepEqual(await publish('','g4','GROUP_ADD_ROBOT'),[]);
  await settings({groupMode:'natural',welcome:true});
  const greeting=await publish('','g4','GROUP_ADD_ROBOT');
  assert.equal(greeting.length,1);
  assert.equal(greeting[0].event_id,'add-test-1');
  assert.match(greeting[0].content,/大家好，我是千早愛音/);
  assert.deepEqual(await publish('','g4','GROUP_ADD_ROBOT'),[]);
  assert.equal(requests.length,count);
  await settings({groupMode:'off'});
  assert.deepEqual(await publish('/狀態','g1','GROUP_AT_MESSAGE_CREATE'),[]);
});

test('untagged QQ chat separates ordinary message IDs from quotes and follows only the speaker',async()=>{
  const {addressed,groupText,rememberAnswer,groupStatus,groupRecord,notePlain}=await import('./groups.mjs');
  const cfg={role:'official_mygo_anon',app:'123456'};
  const s={people:{one:{},two:{}}},time=Date.now();
  const check=(content,extra={},who='one',delay=0,mode='natural')=>{
    const event=groupText({t:'GROUP_MESSAGE_CREATE',d:{content,...extra}},cfg);
    return addressed(event,{...cfg,groupMode:mode},s,who,lib,time+delay);
  };
  for(const name of ['爱音酱在吗？','你好，愛音','你在嗎愛音？','欸，千早愛音☆','Anon，午安']){
    assert.ok(check(name,{message_type:0,msg_elements:[{msg_idx:'own-index'}]}),name);
  }
  assert.equal(check('今天天氣好'),false);
  assert.equal(check('愛音',{message_type:103,msg_elements:[{msg_idx:'not-the-bot'}]}),false);
  assert.equal(check('愛音',{mentions:[{member_openid:'someone'}]}),false);
  s.people.one.qqChatStarted=time;
  assert.ok(check('我還沒說完',{},'one',2000));
  assert.equal(check('我還沒說完',{},'two',2000),false);
  rememberAnswer(s,'one',{msg_idx:112,id:'answer-1'},time+15000);
  assert.ok(check('接著呢',{},'one',310000));
  assert.equal(check('接著呢',{},'one',316000),false);
  assert.equal(check('接著呢',{message_scene:{ext:['ref_msg_idx = other']}},'one',20000),false);
  assert.ok(check('這段',{message_type:103,msg_elements:[{}, {msg_idx:'112'}]},'two',30000));
  assert.ok(check('同意',{message_scene:{ext:['ref_msg_idx = answer-1']}},'two',30000));
  assert.equal(check('愛音',{},'one',20000,'mentions'),false);
  assert.equal(check('免@測試',{},'one',20000,'off'),false);
  assert.match(groupStatus(cfg,{},true,false),/获取群内全部消息/);
  const store=await vault({WRAP_KEY:'43'.repeat(32),BUCKET:new Bucket()});
  assert.equal(await notePlain(store,'book','other',time),undefined);
  const initial=await groupRecord(store,'book','known','GROUP_MESSAGE_CREATE',time,true);
  assert.equal(initial[0].plain,undefined);
  const observed=await notePlain(store,'book','known',time+500);
  assert.equal(observed[0].plain,time+500);
  assert.equal(observed[0].seen,time);
  assert.equal(await notePlain(store,'book','known',time+800),undefined);
  assert.equal(await notePlain(store,'book','unrelated',time+800),undefined);
});

test('proactive group messages require opt-in, honor QQ rejection, daytime and monthly cap',async()=>{
  const {takeTopic,groupRecord}=await import('./groups.mjs');
  const store=await vault({WRAP_KEY:'36'.repeat(32),BUCKET:new Bucket()});
  const now=Date.parse('2026-12-15T06:00:00Z');
  const rows=await groupRecord(store,'book','example','GROUP_AT_MESSAGE_CREATE',now-3600000);
  rows[0].next=now;
  assert.equal(takeTopic(rows,now),undefined);
  rows[0].topics=true;
  assert.equal(takeTopic(rows,now+8*3600000),undefined);
  assert.equal(takeTopic(rows,now).count,1);
  assert.equal(takeTopic(rows,now),undefined);
  Object.assign(rows[0],{next:now,count:4,sent:now-2*86400000});
  assert.equal(takeTopic(rows,now),undefined);
  const rejected=await groupRecord(store,'book','example','GROUP_MSG_REJECT',now);
  assert.equal(rejected[0].blocked,true);assert.equal(rejected[0].topics,false);
  assert.deepEqual(await groupRecord(store,'book','example','GROUP_DEL_ROBOT',now),[]);
});

test('published dialogue profiles are isolated, bounded and grounded in the selected role',async()=>{
  const {checkedDialogue,roleMessages,localChat,qqIntent}=await import('./chat.mjs');
  const role='official_mygo_anon';
  const job={role,name:'聊天',persona:{name:'千早愛音'},group:true,limit:180,input:'你和 Soyorin 熟嗎？'};
  const card=lib.profiles[role];
  const prompt=roleMessages(job,card)[0].content;
  assert.match(prompt,/先開一句玩笑/);
  assert.match(prompt,/水果三明治/);
  assert.match(prompt,/介意｜梅乾/);
  assert.match(prompt,/生日 9 月 8 日/);
  assert.match(prompt,/小虎牙/);
  assert.doesNotMatch(prompt,/日語配音/);
  assert.match(prompt,/最肯聽她說話/);
  assert.match(prompt,/沒有親身參與 CRYCHIC/);
  assert.doesNotMatch(prompt,/讓爽世很難繼續維持客氣|systemExtra|voiceId|secrets/);
  assert.equal(localChat(job,false,card),undefined);
  assert.match(checkedDialogue(job,'Soyorin 是粉絲對長崎爽世的暱稱',card),/我給她取的/);
  const accurate='Soyorin 是我取的，不是粉絲給她取的。';
  assert.equal(checkedDialogue(job,accurate,card),accurate);
  for(const name of ['Soyorin','そよりん','Soyo-rin']){
    const a=localChat({...job,input:name+'是谁起的外号？'},false,card);
    assert.match(a,/我給她取的/);
  }
  assert.match(localChat({...job,input:'你可以發語音嗎？'},true),/語音/);
  assert.equal(localChat({...job,input:'我昨天轉了一段語音給她'},false),undefined);
  assert.equal(qqIntent('角色庫大全'),'/角色列表');
  assert.equal(qqIntent('/角色列表 爽世'),'/角色列表 爽世');
  const other={...job,role:'official_mygo_soyo',persona:{name:'長崎爽世'},input:'Soyorin 是誰？'};
  assert.match(localChat(other,false,lib.profiles[other.role]),/愛音給我取的/);
  assert.doesNotMatch(roleMessages(other,lib.profiles[other.role])[0].content,/我給她取的/);
  assert.equal(Object.keys(lib.profiles).length,lib.roles.length);
  const longJob={...job,input:'問'.repeat(1600),history:Array.from({length:6},(_,i)=>({
    role:i%2?'assistant':'user',text:'想'.repeat(1600)
  })),memo:Array.from({length:10},()=>({text:'記'.repeat(300)}))};
  const messages=roleMessages(longJob,card);
  assert.ok(Buffer.byteLength(JSON.stringify({id:'a'.repeat(64),messages}))<=48000);
  assert.match(messages[0].content,/先開一句玩笑/);
  assert.equal(messages.at(-1).content,longJob.input);
  assert.equal(messages[1].role,'user');
  for(const r of lib.roles){
    assert.ok(lib.profiles[r.id].persona);
    if(!r.brief)assert.ok(lib.profiles[r.id].voice);
    const messages=roleMessages({...job,role:r.id,persona:{name:r.name,tags:r.tags,world:lib.worlds[r.book]?.anime},
      memo:Array.from({length:10},()=>({day:'2026-01-01',text:'字'.repeat(300)}))},lib.profiles[r.id]);
    assert.ok(messages[0].content.length<=8000,r.id);
  }
});

test('only published settings for the selected work refresh and a missing card falls back safely',async t=>{
  const {currentProfile,readProfile}=await import('./profiles.mjs');
  const {readFileSync}=await import('node:fs');
  const {roleMessages}=await import('./chat.mjs');
  const active={...lib,liveProfiles:true},anon='official_mygo_anon',soyo='official_mygo_soyo';
  const doc=readFileSync(new URL('../../docs/characters-mygo.md',import.meta.url),'utf8');
  const changed=doc.replace(lib.profiles[anon].voice,'角色庫新語氣測試');
  let calls=0;
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    calls++;
    assert.equal(url,'https://watermelon0307.github.io/docs/characters-mygo.md');
    assert.equal(opts.redirect,'manual');assert.equal(opts.body,undefined);assert.equal(opts.headers,undefined);
    if(calls===1)throw Error('offline');
    return new Response(calls===2?changed:doc);
  });
  const now=Date.now();
  assert.equal(await currentProfile(active,anon,now),lib.profiles[anon]);
  assert.equal(await currentProfile(active,'not-a-public-card',now),undefined);
  assert.equal(calls,1);
  const fresh=await currentProfile(active,anon,now+70000);
  const original=await currentProfile(active,soyo,now+73000);
  assert.equal(calls,2);
  assert.equal(fresh.voice,'角色庫新語氣測試');
  assert.equal(original.voice,lib.profiles[soyo].voice);
  const task={name:'聊天',role:anon,persona:{name:'千早愛音'},input:'今天怎麼樣',limit:150};
  assert.match(roleMessages(task,fresh)[0].content,/角色庫新語氣測試/);
  assert.equal((await currentProfile(active,anon,now+680000)).voice,lib.profiles[anon].voice);
  assert.equal(calls,3);
  assert.equal(readProfile({name:'缺少的角色'},doc),undefined);
  assert.equal(readProfile({name:'千早愛音'},doc+'\n'+doc),undefined);
});

test('menu gracefully degrades without duplicating an ambiguous send',async t=>{
  const {qqSend}=await import('./transport.mjs');
  const {rolePanel}=await import('./menu.mjs');
  const cfg={app:'123499',secret:'fake-only',images:true};
  const panel=rolePanel(lib.roles.find(r=>r.id==='official_mygo_anon'));
  const calls=[];
  let fail=false;
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    if(url.endsWith('getAppAccessToken'))return Response.json({access_token:'dummy',expires_in:600});
    const body=JSON.parse(opts.body);
    calls.push(body);
    if(fail)throw Error('timeout');
    return body.keyboard?new Response('',{status:403}):Response.json({id:'done'});
  });
  const route={user:'dummy',id:'one',panel};
  assert.equal((await qqSend(cfg,route,panel.text)).id,'done');
  assert.deepEqual(calls.map(x=>x.msg_type),[2,0,0]);
  assert.ok(calls.every(x=>x.msg_id==='one'&&x.msg_seq===1));
  assert.match(calls[0].markdown.content,/angel-hub\.png/);
  assert.match(calls[2].content,/菜單 2/);
  fail=true;
  await assert.rejects(qqSend(cfg,route,panel.text),/timeout/);
  assert.equal(calls.length,4);
});

test('follow-ups use public subjects only',async()=>{
  const {followTopic,roleMessages}=await import('./chat.mjs');
  const card=lib.profiles.official_mygo_anon;
  const job={name:'聊天',group:true,persona:{name:'千早愛音'},input:'真的嗎？',lastPublicAnswer:'test-secret 倫敦',limit:120};
  job.topic=followTopic(job,card);
  assert.equal(job.topic,'倫敦');
  const prompt=JSON.stringify(roleMessages(job,card));
  assert.match(prompt,/剛提到的「倫敦」/);
  assert.doesNotMatch(prompt,/test-secret/);
  assert.equal(followTopic({...job,input:'那節奏吉他呢'},card),undefined);
  assert.equal(followTopic({...job,lastPublicAnswer:'倫敦和燈燈'},card),undefined);
});

test('ANGEL menus round trip through the command router with real action and permission boundaries',async()=>{
  const {rolePanel}=await import('./menu.mjs');
  const {studioParse,studioDispatch,studioDecorate}=await import('./studio.mjs');
  const {angelDay,panelCommand,allowedTap,safeArt}=await import('./panels.mjs');
  const {deskConfig,deskDefaults}=await import('./concierge.mjs');
  for(const command of '欢迎设置 欢迎开启 欢迎关闭 欢迎预览 欢迎文案 欢迎图片 欢迎角色 欢迎主题 欢迎按钮 欢迎标注 欢迎延迟 欢迎头像 新人礼包 已读群规 自我介绍 认识大家 签到记录 主题 个人中心 今日吃什么 记录'.split(' '))assert.ok(studioParse('/'+command),command);
  assert.equal(safeArt('https://qpic.cn.attacker.invalid/link'),undefined);
  assert.equal(safeArt('https://example.com@abc.qpic.cn/face'),undefined);
  assert.equal(deskConfig({...deskDefaults(),labels:['其他']}),undefined);
  const services={lookup:studioParse,dispatch:studioDispatch,callback:true,defaultRole:lib.roles[0].id};
  function verify(card,group,trusted){
    assert.ok(card?.keyboard,card?.text);
    assert.ok(card.keyboard.content.rows.length<=5);
    assert.match(card.markdown,/\.png\)/);
    for(const {buttons} of card.keyboard.content.rows){
      assert.ok(buttons.length<=2);
      for(const {action} of buttons){
        const raw=action.type===1?panelCommand(action.data):action.data;
        if(action.type===1)assert.ok(group&&allowedTap(raw),raw);
        const cmd=studioParse(raw)||parse(raw);
        assert.ok(cmd,raw);
        if(!trusted)assert.ok(!['管理面板','歡迎設定'].includes(cmd.name));
        if(group)assert.notEqual(cmd.category,'工具');
      }
    }
  }
  const s={};let tick=Date.now();
  function ask(text,user='m',trusted=false,group='g',state=s){
    const e={...actor(text,user,group,trusted?'admin':'user'),now:tick+=11500};
    const reply=play(state,e,lib,services);
    const {name:n,arg}=reply.action||{};
    assert.ok(n,text);
    const card=studioDecorate({s:state,p:state.people[user],e,n,arg,today:angelDay(e.now),reply,trusted,services,lib});
    assert.ok(card,text);
    verify(card,group,trusted);
    return card;
  }
  for(const group of [false,true])for(const trusted of [false,true])for(let page=1;page<=4;page++)
    verify(rolePanel(null,page,false,{group,trusted,callback:true,services}),group,trusted);
  for(const n of '角色 角色資料 游戏 签到 档案 个人中心 每日任务 签到记录 学习 表情 群规 帮助 运势 天气 音乐 吃什么 食谱 宠物 成就 排行 主题 记录 状态 设置 新人旅程 认识大家'.split(' '))ask('/'+n);
  for(const n of ['MCP','工作流','工具列表','歡迎預覽'])ask('/'+n,'d',false,'',{});
  assert.match(ask('/学习 日文').text,/答題 A/);
  assert.match(ask('/答题 A').text,/正解是/);
  assert.match(ask('/欢迎开启 确认').text,/需要群管理權限/);
  assert.equal(s.reception,undefined);
  assert.match(ask('/欢迎开启','a',true).text,/允許本群/);
  assert.equal(s.reception,undefined);
  ask('/歡迎主題 7','a',true);
  assert.equal(ask('/主题 3').theme,'rabbit');
  assert.equal(ask('/簽到','b').theme,'sakura');
  assert.equal(ask('/欢迎预览').theme,'sakura');
  ask('/歡迎設定','a',true);
  ask('/管理','a',true);
  assert.match(ask('/已读群规','b').text,/重新閱讀/);
  ask('/群規','b');ask('/群規 友善交流','a',true);
  assert.match(ask('/已读群规','b').text,/重新閱讀/);
  ask('/群規','b');ask('/已读群规','b');
  ask('/自我介绍 公开 喜歡彈琴','b');
  assert.match(ask('/认识大家','c').text,/喜歡彈琴/);
  assert.match(ask('/新人礼包','b').text,/\+100/);
  assert.match(ask('/新人礼包','b').text,/已領取/);
  assert.equal(s.people.b.stars,100);
  assert.match(ask('/新人礼包','b',false,'other',{}).text,/還差 3/);
  ask('/自我介绍 撤回','b');
  assert.doesNotMatch(ask('/认识大家','c').text,/喜歡彈琴/);
});

test('signed membership with verified opt-in, batching, scoped owner controls and QQ button replay',async t=>{
  const {hash}=await import('./gateway.mjs');
  const {groupSpace,receptionTick}=await import('./arrival.mjs');
  const {angelDay}=await import('./panels.mjs');
  const {groupTag}=await import('./groups.mjs');
  const env={WRAP_KEY:'b1'.repeat(32),BUCKET:new Bucket(),SITE_OWNER_EMAIL:'owner@unit.invalid'};
  const cfg={app:'301123',hook:'dc'.repeat(18),secret:'unit-test-only',role:lib.roles[0].id};
  const store=await vault(env);await store.put('account',cfg);
  const site=start(html,lib,{}),origin='https://gate.test',sent=[],acks=[];
  let proactive=true;
  t.mock.method(globalThis,'fetch',async (url,opts)=>{
    if(url.endsWith('/getAppAccessToken'))return Response.json({access_token:'unit',expires_in:300});
    if(url.endsWith('/bot_state'))return proactive===null?Response.json({code:11253},{status:403}):Response.json({allow_proactive_msg:proactive});
    if(url.endsWith('/info'))return Response.json({group_name:'星空同好會',group_member_num:12});
    if(url.includes('/members/'))return Response.json({username:'小星',avatar:'https://qlogo.cn/abc.jpg'});
    const msg=JSON.parse(opts.body);
    if(url.includes('/interactions/')){assert.equal(opts.method,'PUT');acks.push(msg);return new Response(null,{status:204})}
    assert.ok(url.endsWith('/messages'));
    sent.push(msg);return Response.json({id:'msg'+sent.length});
  });
  const event=async (type,data,id=crypto.randomUUID())=>{
    const pending=[],time=String(Math.floor(Date.now()/1000)),body=JSON.stringify({op:0,t:type,id,d:data});
    const headers={'x-signature-timestamp':time,'x-signature-ed25519':await signature(cfg.secret,time+body)};
    const res=await site.fetch(new Request(origin+'/qq/'+cfg.hook,{method:'POST',headers,body}),env,{waitUntil:p=>pending.push(p)});
    assert.equal(res.status,200);
    await Promise.all(pending);
  };
  const group='qq_group_1';
  const join=(member_openid,group_openid=group,timestamp=Math.floor(Date.now()/1000))=>event('GROUP_MEMBER_ADD',{group_openid,member_openid,timestamp});
  const say=(content,member_role='owner')=>event('GROUP_AT_MESSAGE_CREATE',{id:crypto.randomUUID(),group_openid:group,author:{member_openid:member_role,member_role},content});
  const tag=await groupTag(group);
  const owner=(body)=>site.fetch(new Request(origin+'/admin/api',{method:'POST',body:JSON.stringify(body),headers:{origin,'content-type':'application/json','oai-authenticated-user-id':'test','oai-authenticated-user-email':env.SITE_OWNER_EMAIL}}),env,{});
  await say('/欢迎开启 确认','member');
  assert.match(sent.at(-1).markdown.content,/需要群管理權限/);
  await join('newbie');assert.equal(sent.length,1);
  await say('/欢迎延迟 0');
  await say('/欢迎开启 确认');
  const query={deskTag:tag};
  const settings=await (await owner(query)).json();
  assert.equal(settings.desk.enabled,true);
  assert.equal(settings.desk.delay,0);
  assert.ok(!JSON.stringify(settings).includes(group));
  assert.equal((await owner({deskTag:'0123456789'})).status,404);
  assert.equal((await owner({...query,desk:{...settings.desk,art:'https://evil.invalid/?a'},original:settings.desk})).status,400);
  const update={...query,desk:{...settings.desk,host:'星澄',copy:'{group_name} · {host}歡迎{nickname} · 第{member_count}位'},original:settings.desk};
  assert.equal((await owner(update)).status,200);
  assert.equal((await owner(update)).status,409);
  const now=Math.floor(Date.now()/1000);
  await join('a','another');await join('a',group,now-3600);
  assert.equal(sent.length,3);
  await join('a',group,now);await join('a',group,now);
  assert.equal(sent.length,4);
  const welcome=sent.at(-1);
  assert.match(welcome.markdown.content,/星澄歡迎小星/);
  assert.match(welcome.markdown.content,/星空同好會/);
  assert.match(welcome.markdown.content,/<qqbot-at-user id="a" \/>/);
  assert.equal(welcome.msg_id,undefined);assert.equal(welcome.event_id,undefined);
  assert.equal(welcome.keyboard.content.rows.length,3);
  proactive=false;
  await join('later');assert.equal(sent.length,4);
  assert.match((await (await owner(query)).json()).delivery,/未確認主動發言/);
  proactive=true;
  await say('/欢迎延迟 1');
  await Promise.all([join('batch1'),join('batch2')]);
  assert.equal(sent.length,6);
  assert.match(sent.at(-1).markdown.content,/本次加入 2 人/);
  const click={id:'tap1',chat_type:1,type:11,group_openid:group,group_member_openid:'a',data:{resolved:{button_data:'angel:/菜單 2'}}};
  await event('INTERACTION_CREATE',click,'click-id');await event('INTERACTION_CREATE',click,'click-id');
  assert.deepEqual(acks,[{code:0}]);assert.equal(sent.length,7);
  assert.equal(sent.at(-1).event_id,'click-id');assert.equal(sent.at(-1).msg_id,undefined);
  assert.match(sent.at(-1).markdown.content,/角色時光/);
  await event('INTERACTION_CREATE',{...click,id:'malformed',data:{resolved:{button_data:'angel:/歡迎關閉'}}});
  assert.equal(sent.length,7);assert.deepEqual(acks.at(-1),{code:1});
  await say('/欢迎关闭');await join('later2');
  assert.equal(sent.length,8);
  const date=angelDay(Date.now());
  await say('/生日祝福 同意 '+date.slice(5),'member');
  const midday=Date.parse(date+'T12:00:00+08:00');
  await receptionTick(store,cfg,midday);await receptionTick(store,cfg,midday);
  assert.equal(sent.length,10);
  assert.match(sent.at(-1).markdown.content,/生日快樂/);
  await say('/生日祝福 同意 '+date.slice(5),'member');await receptionTick(store,cfg,midday);
  assert.equal(sent.length,11);
  proactive=null;
  await say('/歡迎開啟 確認');await say('/歡迎延遲 0');
  await join('unverified');assert.equal(sent.length,13);
  const flag={group_openid:group,timestamp:Math.floor(Date.now()/1000)};
  await event('GROUP_BOT_PROACTIVE_MSG_CHANGE',{...flag,allow_proactive_msg:true});
  await join('granted');assert.equal(sent.length,14);
  await event('GROUP_BOT_PROACTIVE_MSG_CHANGE',{...flag,allow_proactive_msg:false});
  await event('GROUP_BOT_PROACTIVE_MSG_CHANGE',{...flag,allow_proactive_msg:true});
  await join('revoked');assert.equal(sent.length,14);
  await say('/歡迎關閉');
  assert.equal((await store.get(await groupSpace(cfg,group))).value.reception.enabled,false);
  assert.equal((await store.get('groups/'+await hash(cfg.hook))).value[0].incoming,false);
  await say('/连线测试','member');
  assert.equal(sent.at(-1).msg_type,0);
  assert.match(sent.at(-1).content,/已收到這則群聊測試/);
  assert.ok(!sent.at(-1).markdown&&!sent.at(-1).keyboard);
  await say('/文字菜单','member');
  assert.equal(sent.at(-1).msg_type,0);
  assert.equal(sent.at(-1).keyboard,undefined);
  assert.match(sent.at(-1).content,/今日精選/);
  await say('\u200b/菜\u200b单','member');
  assert.match(sent.at(-1).markdown.content,/今日精選/);
  await event('C2C_MESSAGE_CREATE',{id:'dm-ping',author:{user_openid:'owner'},content:'/連線測試'});
  assert.match(sent.at(-1).content,/已收到這則私聊測試/);
  assert.equal(sent.at(-1).msg_type,0);
});

test('QQ rich-message rejections downgrade once, explicit refusals and unknown results never replay',async t=>{
  const {qqSend,deliveryReason}=await import('./transport.mjs');
  const {rolePanel}=await import('./menu.mjs');
  const cfg={hook:'test-format',app:'987655',secret:'fake'};
  const panel=rolePanel(null,1,false,{group:true,callback:true});
  const route={group:'mock',id:'incoming',panel};
  const calls=[];
  let replies;
  t.mock.method(globalThis,'fetch',async (url,opts)=>{
    if(url.endsWith('getAppAccessToken'))return Response.json({access_token:'unit',expires_in:600});
    const body=JSON.parse(opts.body);
    calls.push(body);
    const [code,status]=replies.shift()||[0,200];
    if(code===-1)throw new DOMException('timeout','TimeoutError');
    return Response.json(code?{code,message:'private data'}:{id:'done'},{status});
  });
  for(const [code,status] of [[304036,403],[40034008,400],[11253,403],[340069,400],[40034124,200],[305007,400]]){
    calls.length=0;replies=[[code,status],[305007,400]];
    assert.equal((await qqSend(cfg,route,panel.text)).id,'done');
    assert.deepEqual(calls.map(b=>b.msg_type),[2,0,0]);
    assert.ok(calls.every(b=>b.msg_id==='incoming'&&b.msg_seq===1));
    assert.ok(!calls[2].keyboard&&!calls[2].markdown);
    assert.match(calls[2].content,/菜單 2/);
  }
  calls.length=0;replies=[[40034141,400]];
  await qqSend(cfg,route,panel.text);
  assert.equal(calls.length,2);
  assert.equal(calls[1].msg_type,0);
  assert.ok(!calls[1].keyboard&&!calls[1].markdown);
  assert.match(calls[1].content,/今日精選/);
  for(const code of [40034004,40034011,40054010]){
    calls.length=0;replies=[[code,400]];
    await qqSend(cfg,route,panel.text);
    assert.equal(calls.length,2);
    assert.doesNotMatch(calls[1].markdown.content,/https:/);
    assert.ok(calls[1].keyboard);
  }
  for(const [code,status] of [[40034006,400],[40034024,400],[40034105,403],[40054005,400],[40034100,429],[50055001,500],[-1,0]]){
    calls.length=0;replies=[[code,status]];
    await assert.rejects(qqSend(cfg,route,panel.text),err=>{
      assert.equal(deliveryReason(err),code===-1?'timeout':'http-'+status+'-'+code);
      return true;
    });
    assert.equal(calls.length,1);
  }
});

test('native welcome uploads pinned art only, caches the QQ reference and delivers a PNG on explicit format rejection',async t=>{
  const {createHash}=await import('node:crypto');
  const {readFileSync}=await import('node:fs');
  const {nativePoster,posterManifest}=await import('./material.mjs');
  const {artRoot,angelPanel}=await import('./panels.mjs');
  const {welcomeSpec,deskDefaults}=await import('./concierge.mjs');
  const {qqSend}=await import('./transport.mjs');
  const {studioParse}=await import('./studio.mjs');
  assert.equal(studioParse('/欢迎卡').name,'歡迎預覽');
  const cfg={hook:'test-art',app:'123456733',secret:'fake'};
  const store=await vault({WRAP_KEY:'a2'.repeat(32),BUCKET:new Bucket()});
  const url=artRoot+'angel-welcome.png',bytes=readFileSync(new URL('../../qqbot/angel/angel-welcome.png',import.meta.url));
  const digest=a=>createHash(a).update(bytes).digest('hex');
  posterManifest[url]={size:bytes.length,md5:digest('md5'),sha1:digest('sha1'),sha256:digest('sha256')};
  t.after(()=>{delete posterManifest[url]});
  const ref='qqbot-media://image/v1/qq_demo_token';
  let uploaded=0,prepared=0,reject=false,images=0,timeout=false;
  const sent=[];
  t.mock.method(globalThis,'fetch',async (u,opts)=>{
    if(u.endsWith('getAppAccessToken'))return Response.json({access_token:'mock-token',expires_in:600});
    if(u===url){assert.equal(opts.redirect,'manual');return new Response(bytes)}
    if(u.startsWith('https://test.cos.ap-guangzhou.myqcloud.com/')){
      assert.equal(opts.method,'PUT');
      assert.equal(new Headers(opts.headers).has('authorization'),false);
      assert.ok(Buffer.from(opts.body).equals(bytes));
      uploaded++;return new Response(null,{headers:{etag:'"'+digest('md5')+'"'}});
    }
    const data=JSON.parse(opts.body);
    if(u.endsWith('/prepare')){
      assert.equal(opts.redirect,'manual');
      assert.equal(data.file_size,bytes.length);
      assert.equal(data.sha1,digest('sha1'));prepared++;
      return Response.json({presigned_url:'https://test.cos.ap-guangzhou.myqcloud.com/upload',upload_id:'mock'});
    }
    if(u.endsWith('/complete')){
      assert.equal(data.md5,digest('md5'));
      return Response.json({url:ref,ttl:7776000});
    }
    if(u.endsWith('/files')){
      assert.equal(data.srv_send_msg,false);assert.equal(data.url,undefined);
      assert.ok(Buffer.from(data.file_data,'base64').equals(bytes));images++;
      return Response.json({file_info:'qq-demo-file'});
    }
    assert.ok(u.endsWith('/messages'));sent.push(data);
    if(reject&&data.msg_type===2)return Response.json({code:40034141},{status:400});
    if(timeout&&data.msg_type===7)throw Error('timeout');
    return Response.json({id:'msg'});
  });
  assert.equal(await nativePoster(store,cfg,'https://untrusted.invalid/card.png',true),undefined);
  assert.equal(await nativePoster(store,cfg,url,true),ref);
  assert.equal(await nativePoster(store,cfg,url,true),ref);
  assert.equal(prepared,1);assert.equal(uploaded,1);
  const panel=angelPanel({...welcomeSpec(deskDefaults(),{preview:true}),group:true,callback:true});
  const route={id:'original',group:'group',panel};
  const send=r=>qqSend(cfg,r,panel.text,1,undefined,store);
  await send(route);
  assert.ok(sent[0].markdown.content.includes(ref));assert.ok(sent[0].keyboard);
  assert.ok(!sent[0].markdown.content.includes('https://'));
  reject=true;sent.length=0;
  await send(route);assert.equal(images,1);
  assert.deepEqual(sent.map(s=>s.msg_type),[2,7,0]);assert.equal(sent[1].media.file_info,'qq-demo-file');
  assert.equal(sent[2].msg_seq,2);assert.ok(sent[2].content.includes('新人旅程'));
  sent.length=0;
  await send({group:'group',panel,proactive:true});
  assert.deepEqual(sent.map(s=>s.msg_type),[2,7]);
  sent.length=0;timeout=true;
  await assert.rejects(send(route),/timeout/);
  assert.deepEqual(sent.map(s=>s.msg_type),[2,7]);
});

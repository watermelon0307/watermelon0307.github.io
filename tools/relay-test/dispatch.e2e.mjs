// 真實瀏覽器、本機 API、模型用戶端與 SQLite。測試伺服器讀完整個本文才斷線。
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {makeHandler} from '../../supabase/functions/relay/index.ts';
import {localBrowser} from '../check/browser-fixture.mjs';

const attempts=[],errors=[],receipts=new Set(),forwarded=[],copies=[],sdk=[];
let streams=0;
let closeStream;
const closed=new Promise(resolve=>{closeStream=resolve;});
const sse = model => [
  {type:'message_start',message:{type:'message',id:'m1',role:'assistant',content:[],model,usage:{input_tokens:2,output_tokens:0}}},
  {type:'content_block_start',index:0,content_block:{type:'text',text:''}},
  {type:'content_block_delta',index:0,delta:{type:'text_delta',text:'已收到'}},
  {type:'content_block_stop',index:0},
  {type:'message_delta',delta:{stop_reason:'end_turn',stop_sequence:null},usage:{output_tokens:2}},
  {type:'message_stop'}
].map(x=>'event: '+x.type+'\ndata: '+JSON.stringify(x)+'\n\n').join('');
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
// 另有 relay-receipts.test.mjs 驗證真實 PostgreSQL。這裡用相同協定，不在 CI 瀏覽器環境開資料庫。
const env={SUPABASE_URL:'https://auth.invalid',SUPABASE_SERVICE_ROLE_KEY:'local-service',SUPABASE_ANON_KEY:'local-public'};
const relay=makeHandler({get:k=>env[k]},async(url,init)=>{
  if(url===env.SUPABASE_URL+'/auth/v1/user')return Response.json({id:'local-user'});
  if(url===env.SUPABASE_URL+'/rest/v1/rpc/warmth_relay_claim'){
    const {p_dispatch:id}=JSON.parse(init.body);
    assert.match(id,uuid);
    if(receipts.has(id))return Response.json({state:'duplicate'});
    receipts.add(id);
    return Response.json({state:'accepted'});
  }
  if(url.startsWith('https://provider.invalid/v1/messages')) {
    const body=await new Response(init.body).json();
    sdk.push({id:init.headers.get('idempotency-key'),key:init.headers.get('x-api-key')==='fixture',version:!!init.headers.get('anthropic-version'),
      auth:init.headers.get('authorization')==='Bearer fixture',model:body.model,stream:body.stream});
    if(body.model==='fixture-reject')return Response.json({type:'error',error:{type:'invalid_request_error',message:'invalid image'}},
        {status:400,headers:{'x-should-retry':'false'}});
    if(body.model==='fixture-lost')throw new TypeError('local disconnect');
    return new Response(sse(body.model),{headers:{'content-type':'text/event-stream'}});
  }
  assert.equal(url,'https://provider.invalid/v1/chat/completions');
  forwarded.push(init.headers.get('idempotency-key'));
  return Response.json({ok:true});
});
const {browser,context,page,base,srv}=await localBrowser(undefined,[],{
  async serve(req,res,path){
    if(path==='provider/v1/stream'){
      streams++;
      res.on('close',closeStream);
      res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-store'});
      res.write('data: partial\n\n');
      return true;
    }
    if(path==='functions/v1/relay'){
      if(req.method==='GET'){
        assert.equal(req.headers['x-relay-to'],'https://provider.invalid/v1/models');
        res.writeHead(200,{'x-warmth-relay':'2','content-type':'application/json'}).end('{"data":[]}');
        return true;
      }
      let body='';
      for await(const chunk of req)body+=chunk;
      copies.push(JSON.parse(req.headers['x-relay-h'])['x-warmth-dispatch']);
      const result=await relay(new Request('https://auth.invalid/functions/v1/relay',{method:'POST',headers:req.headers,body}));
      if(result.status===200 && req.headers['x-relay-to'].includes('/chat/completions'))req.socket.destroy();
      else res.writeHead(result.status,Object.fromEntries(result.headers)).end(await result.text());
      return true;
    }
    if(path!=='provider/v1/chat/completions')return false;
    let buffer='';
    for await(const part of req)buffer+=part;
    const payload=JSON.parse(buffer);
    attempts.push({key:req.headers['idempotency-key'],digest:createHash('sha256').update(buffer).digest('hex'),
      method:req.method,model:payload.model,stream:payload.stream,hasPrompt:payload.messages.length>0});
    req.socket.destroy();
    return true;
  }
});
try{
  const source=await readFile(new URL('../../index.app.js',import.meta.url),'utf8');
  const start='e.scheduler.start(5e3)';
  assert.equal(source.split(start).length,2);
  await context.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',
    body:source.replace(start,'(window.dispatchLab={client:mdA,claude:QdA,queue:ywBurstState})')}));
  await context.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>window.fixtureConfig||{},set(){}});
    for(const k of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'dispatch_local',login:'fixture',nick:'測試'}));
    localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({user:{id:'dispatch_local'},refresh_token:'fixture-only'}));
    sessionStorage.setItem('warmth.intro.session','1');
  });
  let sdkLoads=0;
  const sdkGate=Promise.withResolvers();
  await context.route('**/os/models/anthropic.mjs*',async r=>{
    if(++sdkLoads===1)return r.fulfill({status:503,contentType:'text/plain',body:'offline'});
    await sdkGate.promise;
    return r.continue();
  });
  page.on('pageerror',e=>errors.push(e.name));
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.YWVecMemApp && window.dispatchLab,null,{timeout:45000});
  const room=await page.evaluate(async()=>{
    const e=YWVecMemApp;
    e.db.setSetting('yw:initMode','none');
    e.db.setSetting('angel:sim',false);
    e.data.tuning.chat.voiceMessageChance=0;
    const p=new dispatchLab.client('fixture',location.origin+'/provider/v1','offline-model',false,false);
    const gen=p.stream.bind(p),rawFetch=window.fetch;
    window.traces={generations:0,complete:0,network:0};
    window.fetch=(url,init)=>{if(String(url).includes('/provider/'))traces.network++;return rawFetch(url,init);};
    const complete=p.complete.bind(p);
    p.complete=(...args)=>{traces.complete++;return complete(...args);};
    // 輔助工作不送測試服務，聊天沿用實際的模型串流、參數相容處理和額度判斷。
    p.stream=(a,...args)=>{if(a.purpose!=='chat')return Promise.resolve('');traces.generations++;return gen(a,...args);};
    e.llm.get=()=>p;
    const api=async(path,body,method='POST')=>{
      const res=await fetch(path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      if(!res.ok)throw Error(path+' '+res.status);
      return res.json();
    };
    const {conversationId:cid}=await api('/api/characters',{name:'阿禾',data:{persona:'參加讀書會。',proactiveOff:true,opening:''}});
    const path='/api/conversations/'+cid;
    await api(path,{settings:{burst:'manual'}},'PUT');
    const send={text:'圖書館幾點開門？',operationId:crypto.randomUUID()};
    const first=await api(path+'/messages',send),duplicate=await api(path+'/messages',send);
    if(!duplicate.dup||duplicate.id!==first.id)throw Error('duplicate');
    if(!(await api(path+'/burst',{})).went)throw Error('not accepted');
    return {cid,path};
  });
  await page.waitForFunction(id=>!dispatchLab.queue(YWVecMemApp).active.has(id),room.cid,{timeout:30000});
  const state=await page.evaluate(async({cid,path})=>{
    const {db}=YWVecMemApp;
    const rows=db.all('SELECT sender,meta FROM messages WHERE conversation_id=? AND deleted_at IS NULL',cid);
    const issues=rows.filter(x=>x.sender==='system').map(x=>JSON.parse(x.meta)).filter(m=>m.error);
    await __yuwenLocal.flush();
    return {users:rows.filter(x=>x.sender==='user').length,issues:issues.length,title:issues[0]?.errTitle,
      hint:issues[0]?.errHint?.includes('用量'),secrets:JSON.stringify(issues).includes('fixture'),
      sentAgain:(await (await fetch(path+'/burst',{method:'POST',headers:{'content-type':'application/json'},body:'{}'})).json()).went};
  },room);
  assert.deepEqual(await page.evaluate(()=>traces),{generations:1,complete:1,network:1});
  // Chromium 可能使用連線池裡的另一條連線重送相同 HTTP 本文。不能把程式呼叫數當成實體傳輸數。
  assert.ok(attempts.length>=1);
  const {key,digest}=attempts[0];
  assert.match(key,uuid);
  for(const a of attempts)assert.deepEqual(a,{key,digest,method:'POST',model:'offline-model',stream:true,hasPrompt:true});
  const beforeReload=attempts.length;
  assert.deepEqual(state,{users:1,issues:1,title:'這次傳送尚未確認',hint:true,secrets:false,sentAgain:false});
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>!!(window.__yuwenLocal?.ok && window.dispatchLab && window.YWVecMemApp),null,{timeout:45000});
  const restored=await page.evaluate(async({cid,path})=>{
    const rows=YWVecMemApp.db.all('SELECT sender,meta FROM messages WHERE conversation_id=? AND deleted_at IS NULL',cid);
    return {users:rows.filter(x=>x.sender==='user').length,
      pending:(await (await fetch(path+'/burst')).json()).n,
      uncertain:rows.filter(x=>JSON.parse(x.meta).errTitle==='這次傳送尚未確認').length};
  },room);
  assert.deepEqual(restored,{users:1,pending:0,uncertain:1});
  assert.equal(attempts.length,beforeReload);
  console.log('✓ 同源生成只呼叫一次 fetch，HTTP 傳輸',attempts.length,'次，本文及去重鍵一致。重開保留未確認紀錄，連發不重送');
  const check=await page.evaluate(async()=>{
    window.fixtureConfig={supabaseUrl:location.origin,supabasePublishableKey:'public-fixture'};
    window.YowenID={accessToken:async()=>'test.local.login'};
    const origin='https://provider.invalid/v1',headers={authorization:'Bearer fixture','content-type':'application/json'};
    await ywFx(origin+'/models',{headers});
    const codes=[];
    for(let i=0;i<2;i++){
      try{await ywFx(origin+'/chat/completions',{method:'POST',headers,body:'{"model":"fixture"}'});}
      catch(e){codes.push(e.ywRelay);}
    }
    return codes;
  });
  assert.deepEqual(check,['unconfirmed','unconfirmed']);
  assert.equal(forwarded.length,2);
  assert.equal(new Set(forwarded).size,2);
  assert.deepEqual([...new Set(copies)],forwarded);
  assert.ok(forwarded.every(id=>uuid.test(id)&&id!==key));
  assert.deepEqual(errors,[]);
  console.log('✓ 兩次獨立轉送、HTTP 傳輸',copies.length,'次，上游執行',forwarded.length,'次，傳輸副本不另計');
  // The default provider and an unused configuration must not import
  // the SDK. A missing local module fails before forwarding any message.
  assert.equal(sdkLoads,0);
  const initial=await page.evaluate(async()=>{
    const make=()=>new dispatchLab.claude('fixture','fixture-good','low','low','https://provider.invalid/v1');
    const prompt={purpose:'chat',system:'fixture',maxTokens:30,messages:[{role:'user',content:'test'}]};
    const cancelled=new AbortController();cancelled.abort();
    const provider=make();
    window.sdkFixture={make,prompt,provider};
    try { await provider.getClient(cancelled.signal); } catch(e) { return [e.name,provider.client===undefined]; }
  });
  assert.deepEqual(initial,['AbortError',true]);
  assert.equal(sdkLoads,0);
  const failure=await page.evaluate(async()=>{
    try { await sdkFixture.provider.stream(sdkFixture.prompt); }
    catch(e){return [e.ywCode,e.ywNoRetry,sdkFixture.provider.client===undefined];}
  });
  assert.deepEqual(failure,['model_client',true,true]);
  assert.equal(sdkLoads,1);
  assert.equal(sdk.length,0);
  const waiting=page.waitForRequest(r=>new URL(r.url()).pathname==='/os/models/anthropic.mjs');
  try{
    await page.evaluate(()=>{
      const {make,prompt,provider}=sdkFixture;
      const cancel=new AbortController();
      const stopped=provider.stream({...prompt,signal:cancel.signal});
      const other=make();
      const separate=make();
      const clients=Promise.all([other.getClient(),other.getClient(),separate.getClient()]);
      Object.assign(sdkFixture,{cancel,stopped,clients});
    });
    await waiting;
    const outcome=await page.evaluate(async()=>{
      const {cancel,stopped}=sdkFixture;
      cancel.abort();
      let timer;
      const hung=new Promise(resolve=>{timer=setTimeout(()=>resolve('hung'),2500);});
      try {return await Promise.race([stopped,hung]);} finally {clearTimeout(timer);}
    });
    assert.equal(outcome,'');
  } finally { sdkGate.resolve(); }
  assert.deepEqual(await page.evaluate(async()=>{
    const [a,b,c]=await sdkFixture.clients;
    const result=[a===b,a!==c,sdkFixture.provider.client===undefined];
    delete window.sdkFixture;
    return result;
  }),[true,true,true]);
  assert.equal(sdkLoads,2);
  assert.equal(sdk.length,0);
  console.log('✓ 用到才載入、下載中止、手動重試與並行共用，取消不會建立連線或轉送訊息');
  // 執行網站內建的真實 SDK，包括串流、不可重試的圖片拒絕，以及傳輸失敗的錯誤封裝。
  const sdkResults=await page.evaluate(async()=>{
    const run=async model=>{
      const p=new dispatchLab.claude('fixture',model,'low','low','https://provider.invalid/v1');
      const text={type:'text',text:'fixture'},attachment={type:'image',mime:'image/png',data:'AAAA'};
      const content=model==='fixture-reject'?[text,attachment]:[text];
      const chunks=[];
      try {
        const result=await p.stream({purpose:'chat',system:'fixture',maxTokens:120,messages:[{role:'user',content}]},
          x=>chunks.push(x));
        return {result,chunks};
      } catch(e) {
        return {status:e.status,noRetry:e.ywNoRetry,kind:e.ywRelay};
      }
    };
    return [await run('fixture-reject'),await run('fixture-lost'),await run('fixture-good')];
  });
  assert.equal(sdkLoads,2);
  assert.equal(sdkResults[0].status,400);
  assert.equal(sdkResults[0].noRetry,true);
  assert.equal(sdkResults[1].kind,'unconfirmed');
  assert.deepEqual(sdkResults[2],{result:'已收到',chunks:['已收到']});
  assert.deepEqual(sdk.map(s=>s.model),['fixture-reject','fixture-lost','fixture-good']);
  assert.ok(sdk.every(s=>uuid.test(s.id)&&s.key&&s.auth&&s.version&&s.stream), JSON.stringify(sdk.map(s=>({...s,id:uuid.test(s.id)}))));
  assert.equal(new Set([...sdk.map(s=>s.id),...forwarded]).size,5);
  assert.deepEqual(errors,[]);
  console.log('✓ Claude 相容 SDK 的模型轉送、拒絕重試標頭與串流，三次操作各抵達上游一次');
  const ownerStream=await page.evaluate(async()=>{
    const url=location.origin+'/provider/v1/stream';
    const controller=new AbortController();
    const response=await ywFx(url,{method:'POST',body:'{}',signal:controller.signal});
    const reader=response.body.getReader();
    const chunk=await reader.read();
    const text=new TextDecoder().decode(chunk.value);
    const pending=reader.read().then(()=>'',e=>e.name);
    document.dispatchEvent(new CustomEvent('yw:owner-leaving'));
    let stopped;
    try{
      stopped=await Promise.race([pending,new Promise(resolve=>setTimeout(()=>resolve('timeout'),3000))]);
    } finally{controller.abort();}
    const blocked=await ywFx(url,{method:'POST',body:'{}'}).then(()=>'',e=>e.ywRelay);
    return {text,stopped,blocked};
  });
  assert.deepEqual(ownerStream,{text:'data: partial\n\n',stopped:'AbortError',blocked:'account'});
  assert.equal(streams,1);
  await Promise.race([closed,page.waitForTimeout(4000).then(()=>{throw Error('舊帳號的連線仍在傳送');})]);
  assert.deepEqual(errors,[]);
  console.log('✓ 回覆途中切換帳號，停止讀取、關閉連線，舊分頁不能繼續發送');
}finally{await browser.close();srv.closeAllConnections();srv.close();}

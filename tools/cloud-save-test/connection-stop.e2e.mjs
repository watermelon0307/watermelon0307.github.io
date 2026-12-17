// Hold real loopback replies at the boundary between the first request and
// the next. The application must not advance a stopped connection.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const calls=[],errors=[];
let barrier;
const {browser,page,base,srv}=await localBrowser(undefined,[],{
  async serve(req,res,path){
    if(!path.startsWith('fixture/'))return false;
    let raw='';
    for await(const part of req)raw+=part;
    const body=raw?JSON.parse(raw):{};
    const operation=body.method||path.slice('fixture/'.length);
    calls.push(operation);
    const stop=barrier;
    if(stop?.at===operation){
      barrier=null;
      stop.arrive();
      await stop.wait;
    }
    const json=data=>res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify(data));
    if(path.endsWith('/models'))json({data:[{id:'test'}]});
    else if(path.endsWith('/chat/completions')){
      if(body.stream) res.writeHead(200,{'content-type':'text/event-stream'}).end('data: '+JSON.stringify({choices:[{delta:{content:'白'}}]})+'\n\ndata: [DONE]\n\n');
      else json({choices:[{message:{content:'收到'}}]});
    }else if(path.endsWith('/images/generations')){
      json({data:[{url:base+'/fixture/derived.png'}]});
    }else if(path.endsWith('/mcp')){
      if(body.method==='notifications/initialized')res.writeHead(202).end();
      else json({jsonrpc:'2.0',id:body.id,result:body.method==='tools/list'?
        {tools:[{name:'library_hours',inputSchema:{type:'object'}}]}:{protocolVersion:'2025-03-26',capabilities:{tools:{}}}});
    }else res.writeHead(404).end();
    return true;
  }
});
let release;
try {
  page.on('pageerror',e=>errors.push(e.name));
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {};},set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'u_test',login:'test',nick:'測試'})
    }))localStorage.setItem(k,v);
    window.requestFixture=async(path,method='POST',data={})=>{
      const opts={method,headers:{'Content-Type':'application/json'}};
      if(method!=='GET')opts.body=JSON.stringify(data);
      const r=await fetch('/api/'+path,opts),result=await r.json();
      return {id:result.id,ok:result.ok,status:r.status,tools:result.tools,models:result.models};
    };
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.YWVecMemApp?.db && window.WarmthOS?.homeReady,null,{timeout:45000});
  const call=(...a)=>page.evaluate(args=>requestFixture(...args),a);
  async function change(at,start,edit){
    calls.length=0;
    let arrive,tm;
    const seen=new Promise(ok=>arrive=ok);
    const wait=new Promise(ok=>release=ok);
    barrier={at,arrive,wait};
    try {
      await page.evaluate(args=>{window.attempt=requestFixture(...args);},start);
      await Promise.race([seen,new Promise((_,fail)=>tm=setTimeout(()=>fail(Error('missing operation '+at)),7000))]);
      await edit();
      release();
      const result=await page.evaluate(()=>attempt);
      return {operations:calls.slice(),result};
    } finally {clearTimeout(tm);release();barrier=null;}
  }
  const addr=base+'/fixture/v1',key='local-first-end',key2='local-second-end';
  const provider={baseUrl:addr,kind:'openai',model:'small',name:'測試',apiKey:key,vision:true};
  provider.id=(await call('providers','POST',provider)).id;
  assert.ok(provider.id);
  const reset=async()=>{assert.equal((await call('providers','POST',{...provider,apiKey:key2})).status,200);
    assert.equal((await call('providers','POST',provider)).status,200);};
  const probe={id:provider.id};
  const generation=await change('v1/models',['providers/test','POST',probe],reset);
  console.log('probe',generation.operations);
  assert.deepEqual(generation.operations,['v1/models']);
  assert.equal(generation.result.ok,false);
  const catalog=await change('v1/models',['providers/'+provider.id+'/models','GET'],reset);
  assert.deepEqual(catalog.result.models,[]);
  console.log('✓ 載入清單時更換再恢復金鑰，舊測試沒有繼續生成，舊清單也沒有回填');
  const vision=await change('v1/chat/completions',['providers/test-vision','POST',probe],reset);
  console.log('vision',vision.operations);
  assert.deepEqual(vision.operations,['v1/chat/completions']);
  assert.equal(vision.result.ok,false);
  assert.equal(await page.evaluate(id=>YWVecMemApp.llm.configs().find(x=>x.id===id).vision,provider.id),true);
  console.log('✓ 看圖測試中斷後停止第二次生成，原能力標記未改變');
  const service={name:'資料',url:base+'/fixture/mcp',token:key,enabled:true};
  service.id=(await call('mcp','POST',service)).id;
  const test='mcp/'+service.id+'/test';
  const revoke=async()=>{
    assert.equal((await call('mcp','POST',{...service,enabled:false})).status,200);
    assert.equal((await call('mcp','POST',service)).status,200);
  };
  for(const [step,count] of [['initialize',1],['notifications/initialized',2],['tools/list',3]]){
    const stopped=await change(step,[test],revoke);
    console.log(step,stopped.operations);
    assert.deepEqual(stopped.operations,['initialize','notifications/initialized','tools/list'].slice(0,count));
    assert.equal(stopped.result.ok,false);
    assert.deepEqual(stopped.result.tools,[]);
  }
  calls.length=0;
  assert.deepEqual((await call(test)).tools,['library_hours']);
  assert.deepEqual(calls,['initialize','notifications/initialized','tools/list']);
  console.log('✓ 工具初始化、確認與清單各階段停用後立即重開，舊工作都停止，新測試可用');
  const img={baseUrl:addr,model:'images',apiKey:key};
  assert.equal((await call('settings/image','PUT',img)).status,200);
  const pic=await change('v1/images/generations',['settings/image/test'],async()=>{
    assert.equal((await call('settings/image','PUT',{...img,apiKey:key2})).status,200);
  });
  assert.deepEqual(pic.operations,['v1/images/generations']);
  assert.equal(pic.result.ok,false);
  console.log('✓ 換金鑰後不再讀取舊生成結果指向的下載網址');
  const gone=await change('v1/models',['providers/test','POST',probe],async()=>{
    await page.evaluate(()=>document.dispatchEvent(new CustomEvent('yw:owner-leaving')));
  });
  assert.deepEqual(gone.operations,['v1/models']);
  assert.equal(gone.result.ok,false);
  console.log('✓ 離開帳號會停止尚未完成的服務測試');
  assert.deepEqual(errors,[]);
} finally {release?.();await browser.close();srv.close();}

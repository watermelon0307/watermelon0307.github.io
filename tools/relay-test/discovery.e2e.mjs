// 用網站本身的資料庫路由與模型客戶端，在本機服務器核對清單、手動生成和中途停止的請求數。
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localBrowser} from '../check/browser-fixture.mjs';
const calls=[],errors=[];
let onList,release;
const {browser,page,context,base,srv}=await localBrowser(undefined,[],{
  async serve(req,res,path){
    if(!path.startsWith('service/'))return false;
    const route=path.slice('service/'.length);
    const list=route==='v1/models';
    let body='';
    for await(const part of req)body+=part;
    const payload=body?JSON.parse(body):null;
    calls.push({method:req.method,route,model:payload?.model||'',auth:req.headers.authorization==='Bearer offline'});
    if(list&&onList){
      const wait=new Promise(resolve=>{release=resolve;});
      onList();onList=null;
      await wait;
    }
    const reply=(data,status=200,headers={})=>res.writeHead(status,{'content-type':'application/json',...headers}).end(JSON.stringify(data));
    if(list)reply({data:[{id:'first'},{id:'second'}]});
    else if(payload?.model==='deny')reply({error:{message:'invalid request'}},400,{'x-should-retry':'false'});
    else if(payload?.model==='blank')res.writeHead(200,{'content-type':'text/html'}).end('<html>gateway</html>');
    else if(route==='v1/messages')reply({content:[{type:'text',text:'收到'}]});
    else reply({choices:[{message:{content:'收到'}}]});
    return true;
  }
});
try {
  const source=await readFile(new URL('../../index.app.js',import.meta.url),'utf8');
  const mark='e.scheduler.start(5e3)';
  assert.equal(source.split(mark).length,2);
  const view=await readFile(new URL('../../os/classic/chat.mjs',import.meta.url),'utf8');
  assert.ok(view.includes("ywProviderModels(r,signal)"));
  const shell=await readFile(new URL('../../os/classic/shell.mjs',import.meta.url),'utf8');
  assert.ok(source.includes('new URL("./os/classic/shell.mjs"') && view.includes("ywProviderModels") &&
    shell.includes('ywViewGroup("./os/classic/chat.mjs"'));
  await context.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',
    body:source.replace(mark,'(window.probes={catalog:ywProviderModels,request:fh})')}));
  await context.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])localStorage.setItem(k,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'probe_local',login:'fixture',nick:'測試'}));
    localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({user:{id:'probe_local'},refresh_token:'fixture-only'}));
    sessionStorage.setItem('warmth.intro.session','1');
  });
  page.on('pageerror',e=>errors.push(e.name));
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVecMemApp&&window.probes,null,{timeout:45000});
  await page.evaluate(()=>{
    const configs=['openai','anthropic'].map(kind=>({id:'fixture-'+kind,baseUrl:location.origin+'/service/v1',kind,
      apiKey:'offline',model:'saved',preset:'relay',name:'local'}));
    YWVecMemApp.llm.configs=()=>configs;
    window.manual=(kind,extra,signal)=>probes.request('POST','/api/providers/test',{id:'fixture-'+kind,...extra},signal);
  });
  const list={method:'GET',route:'v1/models',model:'',auth:true};
  const gen=(kind,model)=>({method:'POST',route:kind==='openai'?'v1/chat/completions':'v1/messages',model,auth:true});
  const trace=[];
  for(const kind of ['openai','anthropic']){
    const names=await page.evaluate(k=>probes.catalog('fixture-'+k),kind);
    assert.deepEqual(names,['first','second']);
    trace.push(calls.splice(0));
  }
  console.log('角色查詢已儲存的兩個模型供應商',JSON.stringify(trace));
  assert.deepEqual(trace,[[list],[list]]);
  assert.deepEqual(await page.evaluate(()=>probes.catalog('missing')),[]);
  assert.deepEqual(calls,[]);
  for(const kind of ['openai','anthropic']){
    const test=await page.evaluate(k=>manual(k),kind);
    assert.equal(test.reply,'收到');
    assert.equal(test.ok,true);
    assert.deepEqual(calls.splice(0),[list,gen(kind,'saved')]);
    const empty=await page.evaluate(k=>manual(k,{model:''}),kind);
    assert.deepEqual(empty.models,['first','second']);
    assert.deepEqual(calls.splice(0),[list]);
    for(const model of ['deny','blank']){
      const failed=await page.evaluate(({k,m})=>manual(k,{model:m}),{k:kind,m:model});
      assert.equal(failed.ok,false);
      assert.deepEqual(calls.splice(0),[list,gen(kind,model)]);
    }
    const arrived=new Promise(resolve=>{onList=resolve;});
    await page.evaluate(k=>{
      window.controller=new AbortController();
      window.running=manual(k,{},controller.signal).catch(e=>({ok:false,error:{code:e.name}}));
    },kind);
    await Promise.race([arrived,page.waitForTimeout(6000).then(()=>{throw Error('清單沒有抵達');})]);
    await page.evaluate(()=>controller.abort());
    release();
    const cancelled=await page.evaluate(()=>running);
    assert.equal(cancelled.ok,false);
    assert.deepEqual(calls.splice(0),[list]);
  }
  assert.deepEqual(errors,[]);
  console.log('✓ 角色查詢只讀清單。兩種協定都能明確測試生成，取消、拒絕、閘道錯頁不會觸發額外生成');
}finally{
  release?.();
  await browser.close();srv.close();
}

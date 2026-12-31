// Real parent shell, settings store, auth adapter, model router and planner.
// All accounts, providers and health replies are local fixtures.
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {localBrowser} from './browser-fixture.mjs';
const width=Number(process.env.WIDTH)||390;
const prefix='functions/v1/llm';
const shots=process.env.BLUU_SHOTS;

async function signedOut(){
  async function serve(req,res,path){
   if(path!=='intro')return false;
   res.writeHead(200,{'content-type':'text/html;charset=utf-8'}).end(await readFile(new URL('../../intro/index.html',import.meta.url)));
   return true
  }
  const {page,context,browser,base,srv}=await localBrowser({width:390,height:844},['--disable-webgl'],{mobileTouch:true,serve});
  const key='b'.repeat(32);
  const errors=[];
  let fetched=false;
  context.on('request',r=>{if(r.url().split('?')[0]===base+'/os/Bluu.html')fetched=true});
  page.on('pageerror',e=>errors.push(e.name));
  try{
   await page.goto(base+'/index.html?bluu=travel&bluuPlan='+key,{waitUntil:'commit'});
   await page.waitForURL(url=>url.pathname==='/intro/',{waitUntil:'load',timeout:50000});
   assert.equal(fetched,false);
   console.log('Account restoration precedes the planner.');
   const pending=await page.evaluate(()=>sessionStorage.getItem('warmth.intro.bluu.plan'));
   assert.match(pending, new RegExp('^[0-9]{13}:'+key+'$'));
   const duration=Number(pending.split(':')[0])-Date.now();
   assert.ok(duration>0&&duration<=15*60*1000);
   await page.addInitScript(()=>{
     if(top!==window)return;
     Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {}},set(){}});
     for(const k of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])localStorage.setItem(k,'1');
     localStorage.setItem('warmth.official.auto2','done');
     localStorage.setItem('warmth.create.auto','off');
     localStorage.setItem('warmth.tutorial',JSON.stringify({steps:{},hints:false}));
     localStorage.setItem('yowen_session',JSON.stringify({id:'u_test',login:'tester',nick:'測試'}));
   });
   await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>window.WarmthOS&&window.YWVecMem?._app?.(),null,{timeout:40000});
   await page.waitForFunction(()=>Array.from(document.querySelectorAll('iframe')).some(f=>f.contentDocument?.getElementById('bw-app')?.contentWindow?.BluuShell?.tripAI),null,{timeout:18000});
   const fr=page.frames().find(f=>f.url().includes('/bluu/index.html'));
   // A wrong claim cannot inject any prefilled text into the planner.
   await page.evaluate(()=>{
     const test=new MessageChannel();
     window.postMessage({type:'bluu:planner:v1',key:'a'.repeat(32)},location.origin,[test.port2]);
     test.port1.onmessage=()=>test.port1.postMessage({dest:'INVALID'});
   });
   await fr.waitForSelector('#modal [name=dest]',{timeout:19000});
   assert.equal(await fr.locator('#modal [name=mode]').inputValue(),'online');
   assert.equal(await fr.locator('#modal [name=dest]').inputValue(),'');
   assert.equal(await fr.evaluate(()=>BluuTravel.list().length),0);
   assert.doesNotMatch(page.url(),/bluu|intro/);
   assert.equal(await page.evaluate(()=>sessionStorage.getItem('warmth.intro.bluu.plan')),null);
   console.log('Opened empty AI form once, without transferring an expired draft.');
   assert.deepEqual(errors,[]);
  }finally{await browser.close();srv.closeAllConnections?.();srv.close()}
}

async function verify(custom,direct=false,expire=false){
  const errors=[],calls=[];
  let service='ok',action='normal',probes=0,quotaReads=0;
  let release;
  const ready=new Promise(done=>release=done);
  async function serve(req,res,path){
   if(!path.startsWith(prefix)&&!path.startsWith('local-model/'))return false;
   const reply=(obj,status=200)=>{res.writeHead(status,{'content-type':'application/json'}).end(JSON.stringify(obj));return true};
   if(path===prefix){
     probes++;
     if(service==='ok'&&!custom)await ready;
     if(service==='down')return reply({},503);
     return reply({ok:true,ready:true})
   }
   if(path===prefix+'/quota'){
    if(custom){quotaReads++;await ready}
    if(res.destroyed)return true;
    return reply({tier:'lite',limits:{ownApi:true,chat:50},used:{chat:0},items:[]})
   }
   if(path!==(custom?'local-model/v1':prefix+'/v1')+'/chat/completions')return reply({},404);
   let raw='';
   for await(const x of req)raw+=x;
   const q=JSON.parse(raw);
   calls.push(q);
   if(custom&&q.max_tokens>2048)return reply({error:{message:'max_tokens must be <= 2048'}},400);
   if(action==='quota')return reply({error:{message:'private-sample',code:'quota'},warmth:{cat:'multi'}},402);
   if(action==='auth')return reply({error:{message:'private-sample',code:'denied'}},403);
   if(action==='limited')return reply({error:{message:'private-sample',code:'too_fast'}},429);
   const content='1|09:00|60|上野公園|公園\n1|11:00|60|國立科學博物館|歷史文化\n2|12:00|60|淺草寺|歷史文化';
   const out=[{index:0,delta:{role:'assistant',content:action==='empty'?'':content},finish_reason:null},{index:0,delta:{},finish_reason:action==='cut'?'length':'stop'}];
   res.writeHead(200,{'content-type':'text/event-stream'}).end(out.map(c=>'data: '+JSON.stringify({id:'test',object:'chat.completion.chunk',model:q.model,choices:[c]})+'\n\n').join('')+'data: [DONE]\n\n');
   return true
  }
  const {page,context,browser,base,srv}=await localBrowser({width,height:width>720?1080:844},['--disable-webgl'],{serve,timezoneId:'Asia/Taipei',mobileTouch:true});
  let fr;
  const wait=(fn,timeout=30000)=>fr.waitForFunction(fn,null,{timeout});
  const tap=a=>fr.locator('[data-a="'+a+'"]').first().click();
  const fill=(k,v)=>fr.locator('#modal [name='+k+']').fill(v);
  const send=()=>fr.locator('#modal footer button.wide:visible').click();
  const status=async()=>fr?.evaluate(()=>({hint:document.querySelector('.trAiStatus')?.innerText,model:document.querySelector('.trAiModel')?.innerText,commit:!!document.querySelector('[data-a=trConfirm]'),step:document.querySelector('#modal header')?.innerText.slice(0,55)}));
  async function snap(name){
   if(fr){
    const sizes=await fr.evaluate(()=>{const b=document.querySelector('#modal .body');return [innerWidth,document.documentElement.scrollWidth,b?.clientWidth,b?.scrollWidth]});
    assert.ok(sizes[0]+1>=sizes[1]&&(!sizes[2]||sizes[2]+1>=sizes[3]),'width '+sizes)
   }
   if(shots)await page.screenshot({path:shots+'/'+name+'.png',animations:'disabled'})
  }
  page.setDefaultTimeout(18000);
  page.on('pageerror',e=>errors.push(e.message.slice(0,124)));
  async function initialize(){
   await context.addInitScript(({base,custom})=>{
     if(!location.href.startsWith(base+'/'))return;
     if(Object.getOwnPropertyDescriptor(window,'YOWEN_AUTH_CONFIG')?.configurable!==false)
      Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {supabaseUrl:base,supabasePublishableKey:'test'}},set(){},configurable:false});
     if(top!==window)return;
     for(const k of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])localStorage.setItem(k,'1');
     if(custom)localStorage.setItem('warmth.official.auto2','done');
     localStorage.setItem('warmth.create.auto','off');
     localStorage.setItem('warmth.tutorial',JSON.stringify({steps:{},hints:false}));
     localStorage.setItem('yowen_session',JSON.stringify({id:'u_test',login:'tester',nick:'測試'}));
     localStorage.setItem('yowen_supabase_auth_v1', JSON.stringify({access_token:'demo-lease',user:{id:'u_test'}}));
     sessionStorage.setItem('warmth.intro.session','1');
   },{base,custom});
  }
  async function open(){
   await page.goto(base+'/index.html?bluu=travel',{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>window.__yuwenLocal&&window.WarmthOS&&window.YWVecMem?._app?.()&&window.YWOfficial,null,{timeout:90000});
   await page.waitForFunction(()=>Array.from(document.querySelectorAll('iframe')).some(f=>f.src.includes('Bluu.html')&&f.contentDocument?.getElementById('bw-app')?.contentWindow?.BluuShell?.tripAI),null,{timeout:45000});
   fr=page.frames().find(f=>f.url().includes('/bluu/index.html'));
   await wait(()=>window.BluuShell.tripAI.current()&&UI.tab==='travel'&&document.querySelector('[data-a=trNewAI]'));
   assert.ok(await page.evaluate(()=>YWOfficial.signedIn));
  }
  async function begin(){
   await tap('trNewAI');
   await fill('dest','東京');await fill('start','2027-03-05');await fill('end',custom?'2027-03-05':'2027-03-06');
   await send();
   await wait(()=>document.querySelector('.trAiModel b')?.textContent);
  }
  async function transfer(){
   const urls=[];
   context.on('request',r=>urls.push(decodeURI(r.url())));
   context.on('page',p=>p.on('pageerror',e=>errors.push(e.message.slice(0,100))));
   await context.route(u=>u.pathname==='/'&&u.origin===base&&u.searchParams.has('bluu'),r=>r.continue({url:r.request().url().replace('/?','/index.html?')}));
   await page.goto(base+'/bluu/index.html#travel',{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>window.BluuShell&&!BluuShell.tripAI&&document.querySelector('#trQuick'));
   const screenshot=(p,k)=>shots?p.screenshot({path:shots+'/'+k+'.png'}):null;
   async function hand(button,dest,start,end,size,draftDays){
    const created=context.waitForEvent('page',{timeout:15000});
    await page.locator(button).first().click();
    const peer=await created;
    try{
     await peer.waitForFunction(()=>window.WarmthOS&&window.YWVecMem?._app?.(),null,{timeout:42000});
     await peer.waitForFunction(()=>Array.from(document.querySelectorAll('iframe')).some(f=>f.contentDocument?.getElementById('bw-app')?.contentWindow?.BluuShell?.tripAI),null,{timeout:34000});
     const fr=peer.frames().find(f=>f.url().includes('/bluu/index.html'));
     await fr.waitForSelector('#modal [name=dest]',{timeout:19000});
     assert.equal(await peer.evaluate(()=>opener===null),true);
     assert.doesNotMatch(peer.url(),/bluuPlan|SECRET|東京|2027/);
     assert.deepEqual(await fr.evaluate(()=>[...document.querySelectorAll('#modal [name]')].filter(el=>['dest','start','end','size','mode','per','must','name','needs','origin'].includes(el.name)).map(el=>el.value)),['online',dest,start,end,''+size,'','','','','']);
     if(dest){
      await page.waitForFunction(()=>document.querySelector('.trCarryStatus')?.textContent.startsWith('已帶入'),null,{timeout:12000});
      assert.equal(await page.locator('[data-a="trAiStopCarry"]').isVisible(),false);
      assert.equal(await page.locator('[data-a="trAiContinue"]').isEnabled(),true);
     }
     if(draftDays)assert.equal(await fr.locator('[name=start]').getAttribute('data-days'),''+draftDays);
     assert.equal(await fr.evaluate(()=>BluuTravel.list().length),0);
     assert.equal(calls.length,0);
     await screenshot(peer,dest?'received-'+size:'blank');
     if(start){
      await fr.locator('#modal footer button.wide').last().click();
      await fr.waitForFunction(()=>document.querySelector('.trAiModel')?.textContent.includes('warmth-binary'),null,{timeout:18000});
      assert.equal(calls.length,0);
      await fr.locator('#modal footer button.wide').last().click();
      await fr.waitForFunction(()=>document.querySelector('[data-a=trConfirm]'));
      assert.equal(calls.length,1);
      assert.doesNotMatch(JSON.stringify(calls[0]),/SECRET|2027-03-0[56]|44444/);
      assert.equal(await fr.evaluate(()=>BluuTravel.list().length),0);
     }
     assert.deepEqual(errors,[]);
    }catch(e){
     console.log('recipient failure',errors);
     await screenshot(peer,'issue');
     throw e
    }finally{await peer.close()}
   }
   await page.locator('[data-a=trNewAI]').first().click();
   await hand('#modal a','','','',1);
   console.log('Direct visit opened an empty AI planner, no automatic request.');
   await page.evaluate(()=>Sheet.closeAll());
   await page.reload({waitUntil:'domcontentloaded'});
   await page.locator('#trQuick').fill('東京 4 天 2 人 美食 SECRET');
   await page.locator('[data-a=trNewAI]').first().click();
   await screenshot(page,'offer');
   assert.doesNotMatch(await page.locator('#modal').innerText(),/SECRET/);
   await hand('#modal [data-a=trAiContinue]','東京','','',2,4);
   console.log('Quick preferences arrived without any of the original text or credentials.');
   await page.reload({waitUntil:'domcontentloaded'});
   await page.waitForSelector('#trQuick');
   await page.evaluate(()=>{
    Sheet.closeAll();
    const p=BluuTravel.plan({dest:'東京',start:'2027-03-05',end:'2027-03-06',size:3,per:44444,needs:'SECRET',must:'SECRET',name:'SECRET',origin:'SECRET'});
    p.stops.push(BluuTravel.slot(p.start,'09:00','SECRET',30,'活動',{booking:true}));
    BluuJournal.online(p,()=>{throw Error('original trip should not change')},{existing:true,text:'SECRET'});
   });
   assert.doesNotMatch(await page.locator('#modal').innerText(),/SECRET|44444/);
   await screenshot(page,'saved');
   await hand('#modal [data-a=trAiContinue]','東京','2027-03-05','2027-03-06',3);
   assert.equal(await page.evaluate(()=>BluuTravel.list().length),0);
   assert.equal(urls.filter(x=>/SECRET|東京|2027-03-0[56]/.test(x)).length,0);
   console.log('Only visible fields transferred. Confirmed once, no private request text in the URL or the model payload.');
  }
  try{
   await initialize();
   if(direct){release();await transfer();return}
   await open();
   if(custom)await page.evaluate(()=>{
    const llm=YWVecMem._app().llm;
    const chosen=llm.save({kind:'openai',preset:'custom',name:'測試服務',baseUrl:location.origin+'/local-model/v1',apiKey:'fixture-key',model:'saved-model'});
    llm.setDefault(chosen.id);
   });
   await begin();
   // Capture the pending UI within one render. A provider timeout can
   // otherwise interleave separate WebKit reads under load.
   const checking=await wait(()=>{
    if(!document.querySelector('.trAiModel')?.textContent.includes('正在確認'))return false;
    const submit=document.querySelectorAll('#modal footer button[data-a^="sub:"]');
    const cancel=document.querySelector('#modal [data-a="trAiCancel"]');
    const visible=el=>!!el&&el.getClientRects().length>0&&getComputedStyle(el).visibility==='visible';
    return [submit.length,submit[0]?.matches(':disabled'),visible(submit[0]),visible(cancel),cancel?.matches(':enabled'),cancel?.innerText];
   });
   assert.deepEqual(await checking.jsonValue(),[1,true,false,true,true,'停止檢查']);
   await checking.dispose();
   await fill('request','公園與博物館');
   assert.equal(calls.length,0);
   // Optional slow path. Let the actual foreground membership read
   // expire. Never accelerate or replace the shell's production clock.
   if(expire){
    await wait(()=>/核對模型權限|模型逾時/.test(document.querySelector('.trAiStatus')?.textContent),21500);
    assert.equal(await fr.locator('#modal [name=request]').inputValue(),'公園與博物館');
    assert.ok(await fr.locator('#modal footer button[data-a^="sub:"]').isDisabled());
    assert.ok(await fr.locator('[data-a="trAiRefresh"]').isVisible());
    assert.ok(quotaReads>0);
    assert.equal(calls.length,0);
    assert.equal(await fr.evaluate(()=>BluuTravel.list().length),0);
    await snap('access-retry');
   }
   release();
   if(expire)await tap('trAiRefresh');
   await page.waitForFunction(()=>YWVecMem._app().llm.configs().length,null,{timeout:16000});
   if(custom){
    await wait(()=>document.querySelector('.trAiModel')?.textContent.includes('saved-model'),10000);
    assert.equal(calls.length,0);
    if(expire){
     assert.ok(quotaReads>=2);
     assert.equal(await fr.locator('#modal [name=request]').inputValue(),'公園與博物館');
     assert.equal(await fr.evaluate(()=>BluuTravel.list().length),0);
     console.log('Recovered on explicit retry after quota timeout. Input unchanged, no generation or saved trip.');
    }
    await send();
    await wait(()=>document.querySelector('[data-a=trConfirm]')||document.querySelector('.trAiStatus')?.textContent&&!/正在/.test(document.querySelector('.trAiStatus').innerText));
    assert.equal(calls.length,1);
    assert.equal(calls[0].model,'saved-model');
    assert.ok(calls[0].max_tokens>0&&calls[0].max_tokens<=2048,'single day request '+calls[0].max_tokens);
    assert.ok((await status()).commit);
    assert.equal(await fr.evaluate(()=>BluuTravel.list().length),0);
    assert.deepEqual(errors,[]);
    console.log('Waited for authorization, then used only the saved custom provider.');
    return
   }
   const selected=()=>wait(()=>document.querySelector('.trAiModel')?.textContent.includes('warmth-binary'),9000);
   const disconnected=()=>wait(()=>document.querySelector('[data-a=trAiConnect]'),6000);
   await selected();
   assert.equal(await fr.locator('[name=request]').inputValue(),'公園與博物館');
   assert.ok(probes>=1);
   assert.equal(await page.evaluate(()=>YWVecMem._app().llm.configs().length),1);
   await snap('ready');
   assert.equal(calls.length,0);
   await send();
   await wait(()=>document.querySelector('[data-a=trConfirm]')||/失敗|額度|模型未|設定|問題|格式|更換/.test(document.querySelector('.trAiStatus')?.textContent));
   assert.ok(JSON.stringify(calls[0]).includes('公園與博物館'));
   assert.equal(calls.length,1);
   assert.equal(calls[0].warmth.distinct,true);
   assert.ok((await status()).commit);
   assert.equal(await fr.evaluate(()=>BluuTravel.list().length),0);
   console.log('Cold start waited for the shell. One provider, one confirmed request and a draft only.');
   await fr.evaluate(()=>Sheet.closeAll());
   assert.equal(await page.evaluate(()=>localStorage.getItem('warmth.official.auto2')),'done');
   const count=()=>page.evaluate(()=>YWVecMem._app().llm.configs().length);
   const reset=()=>page.evaluate(()=>{
    const llm=YWVecMem._app().llm;
    for(const row of llm.configs())llm.remove(row.id)
   });
   await reset();
   await begin();
   await disconnected();
   assert.equal(await count(),0);
   await fill('request','補上兩天的行程');
   await snap('empty');
   service='down';
   await tap('trAiConnect');
   await wait(()=>document.querySelector('.trAiStatus')?.textContent.includes('暫時'),6000);
   assert.equal(await count(),0);
   assert.equal(calls.length,1);
   await snap('down');
   service='ok';
   await tap('trAiRefresh');
   await disconnected();
   await tap('trAiConnect');
   await selected();
   assert.equal(await count(),1);
   assert.equal(calls.length,1);
   assert.equal(await fr.locator('[name=request]').inputValue(),'補上兩天的行程');
   console.log('Repaired empty setup after outage without losing user input or replaying a request.');
   for(const [type,label] of [['auth','授權'],['limited','請求過多'],['quota','額度'],['cut','逐天'],['empty','沒有回覆']]){
    action=type;
    const old=calls.length;
    await send();
    await fr.waitForFunction(s=>document.querySelector('.trAiStatus')?.innerText.includes(s),label,{timeout:13500});
    assert.equal(calls.length,old+1,type);
    assert.doesNotMatch(await fr.locator('#modal').innerText(),/private-sample|demo-lease/);
    assert.equal(await fr.evaluate(()=>BluuTravel.list().length),0);
   }
   console.log('Auth, throttling, quota, truncation and empty replies are distinct. Provider details stayed out of the planner.');
   await fr.evaluate(()=>Sheet.closeAll());
   await context.setOffline(true);
   await begin();
   await wait(()=>document.querySelector('.trAiStatus')?.textContent.includes('離線'),5000);
   await snap('offline');
   const next=calls.length;
   await context.setOffline(false);
   await selected();
   assert.equal(calls.length,next);
   console.log('Online event restored selected route only.');
   await fr.evaluate(()=>Sheet.closeAll());
   await page.evaluate(()=>localStorage.removeItem('yowen_supabase_auth_v1'));
   await begin();
   await wait(()=>document.querySelector('[data-a=trAiAccount]'),7000);
   await snap('login');
   assert.equal(await fr.locator('#modal footer button.wide').isVisible(),false);
   assert.equal(calls.length,next);
   console.log('Missing session opens account guidance and blocks submit.');
   await fr.evaluate(()=>Sheet.closeAll());
   await page.evaluate(()=>localStorage.setItem('yowen_supabase_auth_v1', JSON.stringify({access_token:'demo-lease',user:{id:'u_test'}})));
   await reset();
   await begin();
   await disconnected();
   // The default can be chosen in another part of WARMTH while a reconnect
   // sheet is still open. The button must never replace that choice.
   await page.evaluate(()=>{
    const llm=YWVecMem._app().llm;
    const chosen=llm.save({kind:'openai',preset:'custom',name:'測試服務',baseUrl:location.origin+'/local',apiKey:'fixture-key',model:'pinned-model'});
    llm.setDefault(chosen.id);
   });
   const before=probes;
   await tap('trAiConnect');
   await wait(()=>document.querySelector('.trAiModel')?.textContent.includes('pinned-model'),7000);
   assert.equal(probes,before);
   assert.equal(await count(),1);
   assert.equal(calls.length,next);
   console.log('Preserved a different choice on reconnect, including the provider and its count.');
   assert.deepEqual(errors,[]);
  } catch (e) {
   await snap('issue').catch(()=>{});
   console.log('Failure',fr?await status():null,errors);
   throw e
  } finally {release(); await browser.close();srv.closeAllConnections?.();srv.close()}
}

await signedOut();
await verify(true);
if(process.env.BLUU_SLOW_CHECK==='1')await verify(true,false,true);
await verify(false);
await verify(false,true);

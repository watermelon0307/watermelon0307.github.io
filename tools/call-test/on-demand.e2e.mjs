// Local SQLite call records, the real router and browser resource loader.
// No media, AI service, fixture call API or payment endpoint is required.
import assert from 'node:assert/strict';
import {statSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';

const names=["yw-call-monitor.js","os/call-panel.js","os/call-singing.js","os/call-panel.css","os/call-rhythm.js","os/call-sense.js","os/call-language.js","yw-call-monitor.css","yw-call-extras.js","yw-call-extras.css","yw-call-l2d.js","yw-call-l2d.css","yw-call-avatar.js","yw-moss-live.js"];
const baseline=process.env.CALL_START_BASELINE==='1';
const requests=[],errors=[];
let block=false,mode='ok',release;
const late=process.env.CALL_LATE_LIVE==='1';
let liveRelease, failLive=late,releaseVisual;
async function serve(req,res,path,type){
  if (!names.includes(path))return;
  requests.push(path);
  if(path==='yw-call-l2d.js'&&!releaseVisual)await new Promise(ok=>{releaseVisual=ok});
  if (path==='yw-moss-live.js' && failLive) {
    if (!liveRelease) await new Promise(ok=>{liveRelease=ok});
    res.writeHead(503,{'Content-Type':type,'Cache-Control':'no-store'}).end('offline');
    return true;
  }
  if (path==='yw-call-monitor.js' && block) await new Promise(ok=>{release=ok});
  if (path!=='yw-call-monitor.js' || mode==='ok')return;
  if (mode==='empty')res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'}).end('/* incomplete */');
  else res.writeHead(503,{'Cache-Control':'no-store'}).end('busy');
  return true;
}
const {base,browser,context,page,srv}=await localBrowser(undefined,[],{serve});
try {
  page.setDefaultTimeout(30000);
  page.on('pageerror',err=>errors.push(err.message));
  await page.addInitScript(()=>{
    if(top!==window)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    Object.assign(localStorage,{
      'warmth.intro.v3':'1','warmth.intro.seen':'1','warmth.create.auto':'off',
      'warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_test',login:'tester',nick:'測試'})
    });
    sessionStorage.setItem('warmth.intro.session','1');
    window.permissionsAsked=0;
    Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{
      getUserMedia(){permissionsAsked++;throw Error('Unexpected media request');}
    }});
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady && window.__yuwenLocal?.ok && window.YWVecMemApp?.db);
  const set=names.map(file=>[file,statSync(new URL('../../'+file,import.meta.url)).size]);
  const bytes=requests.reduce((sum,file)=>sum+new Map(set).get(file),0);
  console.log('Call assets at home',JSON.stringify({requests:requests.length,bytes}));
  assert.deepEqual([...requests].sort(),baseline?[...names].sort():[]);
  if(!baseline){
    assert.equal(await page.evaluate(()=>!!window.YWMossLive),false);
    const id=await page.evaluate(async()=>{
      const post=(path,data)=>fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
      const {character}=await (await post('/api/characters',{name:'曉文',data:{opening:'你好。'}})).json();
      return character.id;
    });
    async function dial(key,status='ringing'){
      await page.evaluate(({key,id,status})=>{
        const now=Date.now();
        const state={id:key,status,kind:'wake',attempt:1,reason:'只在本機的測試通話',transcript:[],
          characterId:id,createdAt:now,ringingAt:now};
        YWVecMemApp.db.run("INSERT INTO collection(kind,id,data,created_at) VALUES('call',?,?,?)",key,JSON.stringify(state),now);
        WarmthOS.openApp('#/call/'+key);
      },{key,id,status});
    }
    async function decline(key){
      await page.locator('#root .call button').filter({hasText:/拒接/}).first().click();
      await page.waitForFunction(()=>!document.querySelector('#root .call'));
      assert.equal(await page.evaluate(async key=>(await (await fetch('/api/calls/'+key)).json()).status,key),'declined');
    }
    const accept=page.locator('#root .call button').filter({hasText:/接聽|接起|接通/}).first();
    const retry=page.locator('#root .call [role=alert] button').filter({hasText:'重試'});
    // Delay imports, then cancel during loading. A late module must not
    // resurrect the previous call or try to obtain the camera or microphone.
    block=true;
    mode='busy';
    await dial('pending_call');
    await page.locator('#root .call [aria-busy=true]').waitFor();
    await decline('pending_call');
    for(let i=0;i<300 && !release;i++)await new Promise(ok=>setTimeout(ok,20));
    assert.ok(release);
    block=false;
    release();
    await page.waitForFunction(()=>performance.getEntriesByType('resource').some(e=>e.name.includes('/yw-call-monitor.js')));
    assert.equal(await page.evaluate(()=>!!window.YWCall?.state?.id),false);
    await dial('retry_call');
    await retry.waitFor();
    assert.equal(await accept.count(),0);
    mode='empty';
    await retry.click();
    await retry.waitFor();
    assert.equal(await accept.count(),0);
    mode='ok';
    await retry.click();
    await accept.waitFor();
    const visuals=['yw-call-l2d.css','yw-call-avatar.js','yw-call-l2d.js'];
    assert.ok(![...visuals,'yw-moss-live.js'].some(f=>requests.includes(f)));
    if(late){
      await decline('retry_call');
      await page.evaluate(()=>localStorage.setItem('yw_call_engine','moss'));
      await dial('live_retry');
      await page.locator('#root .call [aria-busy=true]').waitFor();
      for(let i=0;i<300&&!liveRelease;i++)await new Promise(ok=>setTimeout(ok,20));
      assert.ok(liveRelease);
      assert.equal(await accept.count(),0);
      liveRelease();
      await retry.waitFor();
      assert.equal(await accept.count(),0);
      failLive=false;
      await retry.click();
      await accept.waitFor();
      assert.equal(await page.evaluate(()=>YWMossLive.enabled()),true);
    }
    const loaded=await page.evaluate(()=>[!!window.YWCall?.__moss,!!window.YWCallAvatar,!!window.YWCallL2D,!!window.YWCallExtra,
      ...['monitor','l2d','extras'].map(key=>document.querySelectorAll('link[rel=stylesheet][href*="yw-call-'+key+'.css"]').length)]);
    assert.deepEqual(loaded,[late,false,false,true,1,0,1]);
    await decline(late?'live_retry':'retry_call');
    const size=requests.length;
    await dial('hot_call');
    await accept.waitFor();
    await decline('hot_call');
    assert.equal(requests.length,size);
    assert.ok(!visuals.some(f=>requests.includes(f)),"ringing should never fetch a stage");
    // The call is already active. Block the renderer until after hangup,
    // then make sure its late evaluation cannot reopen the call.
    await dial('render_late','active');
    const hangup=page.locator('#root .call button').filter({hasText:'掛斷'}).first();
    await hangup.waitFor();
    for(let i=0;i<300&&!releaseVisual;i++)await new Promise(ok=>setTimeout(ok,20));
    assert.ok(releaseVisual);
    await hangup.click();
    await page.waitForFunction(()=>!document.querySelector('#root .call'));
    releaseVisual();
    await page.waitForFunction(()=>window.YWCallAvatar&&window.YWCallL2D);
    assert.equal(await page.evaluate(()=>!!(window.YWCall?.state?.id||document.querySelector('.ycl-stage'))),false);
    for(const file of names.slice(1))assert.equal(requests.filter(r=>r===file).length,file==="yw-moss-live.js"?(late?2:0):1,file);
    assert.equal(await page.evaluate(()=>permissionsAsked),0);
    console.log('PASS cancel while loading, retry 503 and incomplete module, hot reuse, declined records, no device access');
  }
  assert.deepEqual(errors,[]);
}finally{
  if(release)release();
  if(liveRelease)liveRelease();
  if(releaseVisual)releaseVisual();
  await context.close();await browser.close();srv.close();
}

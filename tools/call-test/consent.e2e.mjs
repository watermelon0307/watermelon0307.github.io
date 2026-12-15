// Test first-use and dismissal with the real Live2D controller. The neutral
// test profile has no model files. Never accept terms or load the vendor SDK.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,context,page,base,srv}=await localBrowser({width:390,height:844},['--use-angle=swiftshader','--enable-unsafe-swiftshader']);
const errors=[],requests=[];
try {
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if (!r.url().startsWith(base+'/'))requests.push(r.url());});
  await page.route(base+'/__no-model.html',r=>r.fulfill({
    contentType:'text/html',body:'<!doctype html><meta charset="UTF-8"><main id="host" style="width:300px;height:400px"></main>'
  }));
  await page.route('**/qa/profile.json',r=>r.fulfill({json:{
    name:'測試',model:'qa.json',moc:{path:'qa.moc'},textures:{default:'std',tiers:{std:{files:[]}}},files:[]
  }}));
  await page.route('**/qa/poster.webp',r=>r.fulfill({status:404}));
  await page.goto(base+'/__no-model.html');
  await page.addScriptTag({url:base+'/os/l2d.js'});
  assert.equal(await page.evaluate(()=>YWLive2D.supported()),true,'WebGL is required to test the first-use screen');
  const result=await page.evaluate(async()=>{
    const L=window.YWLive2D,host=document.getElementById('host');
    const ac=new AbortController();
    const first=L.consent.ask(host,{signal:ac.signal});
    const shown=!!host.querySelector('.l2d-consent');
    ac.abort();
    const dismissed=await first;
    const again=await L.consent.ask(host,{signal:ac.signal});
    const after=host.childElementCount;
    const stage={type:'live2d',model:'./qa/qa.json'};
    let replies=0;
    const h=L.mount(host,{stage,ui:false,onState(d,handle){
      if(d.state==='consent'){replies++;handle.answerConsent(false);}
    }});
    const race=await Promise.race([h.ready.then(()=>h.reason),new Promise(r=>setTimeout(()=>r('timeout'),3000))]);
    h.destroy();
    const wait=async test=>{
      const start=performance.now();
      while(!test()){
        if(performance.now()-start>3500)throw Error('Expected '+test+'; state='+host.dataset.l2dState);
        await new Promise(r=>setTimeout(r,10));
      }
    };
    const h2=L.mount(host,{stage,ui:true});
    await wait(()=>host.querySelector('.l2d-consent'));
    h2.retry();
    await wait(()=>host.querySelector('.l2d-consent'));
    const sheets=host.querySelectorAll('.l2d-consent').length;
    host.querySelector('[data-a="no"]').click();
    await h2.ready;
    const reason=h2.reason;
    h2.destroy();
    const h3=L.mount(host,{stage,ui:false});
    await wait(()=>h3.state==='consent');
    h3.destroy();h3.destroy();
    await h3.ready;
    const settled=!h3._consentResolve;
    return {shown,dismissed,again,after,race,replies,sheets,reason,settled,children:host.childElementCount,
      handles:L.instances().length,granted:L.consent.given()};
  });
  await page.evaluate(()=>{
    localStorage.setItem('yw_call_idle','off');
    localStorage.setItem('yw_call_hum','off');
    const get=window.fetch;
    window.fetch=(url,opt)=>url==='/api/characters/qa'?Promise.resolve(Response.json({
      id:'qa',name:'測試',data:{stage:{type:'live2d',model:'./qa/qa.json'}}
    })):get(url,opt);
  });
  for(const file of ['yw-call-monitor.js','yw-call-l2d.js','yw-call-avatar.js'])
    await page.addScriptTag({url:base+'/'+file});
  await page.evaluate(()=>{
    const el=document.getElementById('host');
    el.className='call';
    window.YWCall.view(el);
    window.YWCall.speak({id:'first',ch:{id:'qa'},line(){},toast(){},mine(){},typing(){},mic(){}},'');
  });
  await page.waitForFunction(()=>document.querySelector('.ycl-chip:not(:disabled)'));
  await page.evaluate(()=>document.querySelector('.ycl-chip').click());
  await page.waitForFunction(()=>document.querySelector('.ycl-consent .l2d-consent'));
  const closed=await page.evaluate(async()=>{
    const pending=window.YWCallL2D.handle;
    window.YWCall.stop('first');
    await pending.ready;
    return {state:pending.state,prompt:!!document.querySelector('.ycl-consent,.l2d-consent,.ycl-chip'),
      handles:YWLive2D.instances().length,granted:YWLive2D.consent.given(),settled:!pending._consentResolve};
  });
  console.log(JSON.stringify({result,closed,errors,requests}));
  if(process.env.CALL_CONSENT_OUT)writeFileSync(process.env.CALL_CONSENT_OUT,JSON.stringify({result,closed,errors,requests},null,2)+'\n');
  assert.deepEqual(result,{shown:true,dismissed:false,again:false,after:0,race:'declined',replies:1,
    sheets:1,reason:'declined',settled:true,children:0,handles:0,granted:false});
  assert.deepEqual(closed,{state:'destroyed',prompt:false,handles:0,granted:false,settled:true});
  assert.deepEqual(errors,[]);
  assert.deepEqual(requests,[]);
}finally{await context.close();await browser.close();srv.close();}

// Only the three production controllers under test are loaded in this local
// document. No credentials, remote calls, or real notifications.
import {strict as assert} from 'node:assert';
import {localBrowser} from './browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser(undefined,[],{serve(req,res){
  if(req.url!=='/test-background')return false;
  res.writeHead(200,{'content-type':'text/html;charset=UTF-8'});
  res.end('<!doctype html><html lang="zh-Hant"><title>local</title><body></body></html>');
  return true;
}});
const errors=[];
page.on('pageerror',e=>errors.push(e.name));
try{
  await page.goto(base+'/test-background');
  await page.evaluate(()=>{
    window.WarmthOS={current:'Home',homePage:'Home',depth:0,visible:true,homeReady:true};
    window.YOWEN_AUTH_CONFIG={};
    window.quickIntervals=[];
    window.quickCalls=0;
    const register=window.setInterval, timeout=window.setTimeout;
    window.setInterval=(cb,n,...args)=>{
      if(n<=5000)quickIntervals.push(n);
      return register(cb,n,...args);
    };
    window.setTimeout=(cb,n,...args)=>timeout(typeof cb==='function'&&n<=3000?
      function(...values){quickCalls++;return cb.apply(this,values);}:cb,n,...args);
    window.front=name=>{
      WarmthOS.current=name;
      WarmthOS.depth=name==='Home'?0:1;
      dispatchEvent(new Event('wos:front'));
    };
    window.hiddenState=hidden=>{
      Object.defineProperty(document,'hidden',{configurable:true,value:hidden});
      Object.defineProperty(document,'visibilityState',{configurable:true,value:hidden?'hidden':'visible'});
      document.dispatchEvent(new Event('visibilitychange'));
    };
  });
  for(const script of ['yw-diag.js','yw-cloud-save.js','yw-notice.js'])
    await page.addScriptTag({url:base+'/'+script});
  assert.deepEqual(await page.evaluate(()=>quickIntervals),[]);
  const trail=await page.evaluate(async()=>{
    front('Main');front('Settings');front('Settings');
    front('private-text-do-not-record');front('Home');
    return (await YWDiag.snapshot()).pages;
  });
  assert.deepEqual(trail,['Home','Main','Settings','Home']);
  console.log('✓ fast switches captured without polling, duplicates and unlisted names excluded');
  await page.evaluate(()=>{
    const host=document.createElement('iframe');
    host.id='shell';
    host.srcdoc='<iframe id="nested" srcdoc="<input>"></iframe>';
    document.body.appendChild(host);
  });
  const host=page.frameLocator('#shell'), nested=host.frameLocator('#nested');
  await nested.locator('input').waitFor();
  assert.equal(await nested.locator('input').evaluate(el=>el.ownerDocument.defaultView.__ywclAct),1);
  await nested.locator('input').evaluate(el=>el.dispatchEvent(new Event('input',{bubbles:true})));
  assert.equal(await page.evaluate(()=>localStorage.getItem('warmth.cloud.act')),null);
  await nested.locator('input').press('a');
  assert.ok(await page.evaluate(()=>Number(localStorage.getItem('warmth.cloud.act'))>0));
  await host.locator('#nested').evaluate(el=>{el.srcdoc='<textarea></textarea>';});
  await nested.locator('textarea').waitFor();
  assert.equal(await nested.locator('textarea').evaluate(el=>el.ownerDocument.defaultView.__ywclAct),1);
  console.log('✓ trusted input in new or replaced nested documents is observed immediately');
  await page.evaluate(()=>{
    front('FirstChat');
    localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({access_token:'local'}));
    document.dispatchEvent(new Event('yowen:authenticated'));
    hiddenState(true);
    quickCalls=0;
  });
  await page.waitForTimeout(3100);
  assert.equal(await page.evaluate(()=>quickCalls),0,'no background probes while hidden');
  await page.evaluate(()=>hiddenState(false));
  await page.waitForTimeout(1900);
  assert.equal(await page.locator('#ywn').count(),0);
  assert.equal(await page.evaluate(()=>quickCalls),1,'one visibility check, no recurring work inside the tutorial');
  await page.evaluate(()=>{
    const box=document.createElement('div');box.id='ywgift';document.body.appendChild(box);
    front('Home');front('Home');
  });
  await page.waitForTimeout(2200);
  assert.equal(await page.locator('#ywn').count(),0,'a gift is already open');
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('warmth.notice.shown')),null);
  await page.evaluate(()=>document.getElementById('ywgift').remove());
  await page.locator('#ywn').waitFor({timeout:23000});
  assert.equal(await page.locator('#ywn').count(),1);
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('warmth.notice.shown')),'1');
  await page.evaluate(()=>{
    document.getElementById('ywn').remove();
    front('Main');front('Home');hiddenState(true);hiddenState(false);
    quickCalls=0;
  });
  await page.waitForTimeout(900);
  assert.equal(await page.evaluate(()=>quickCalls),0);
  assert.equal(await page.locator('#ywn').count(),0);
  assert.deepEqual(errors,[]);
  console.log('✓ hidden timers stopped, local notice appeared once on Home and never over the tutorial');
}finally{await browser.close();srv.close();}

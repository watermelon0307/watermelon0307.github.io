// Real launcher, local assets and IndexedDB. No external connections or media jobs.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const errors=[],status=[],edits=[];
let loads=0,release,hold=false,fail=true;
const {browser,page,base,srv}=await localBrowser({width:390,height:844},[],{mobileTouch:true,
  async serve(req,res,path){
    if(path==='os/pc-studio.mjs'){
      loads++;
      if(fail){fail=false;res.writeHead(503).end();return true}
      if(hold)await new Promise(resolve=>{release=resolve});
    }
    if(path.startsWith('studio-test/')){
      if(path==='studio-test/status' && req.method==='GET')status.push(res);
      else {edits.push(req.method+' '+path);res.writeHead(403).end()}
      return true;
    }
    if(/\.(mp3|aac|wav|ogg|m4a|opus)$/.test(path)){res.writeHead(403).end();return true}
  }
});
const finish=(n,code)=>status[n].writeHead(code,{'Content-Type':'application/json'}).end('{"jobs":[]}');
const until=async condition=>{
  const start=Date.now();
  while(!condition()){
    assert(Date.now()-start<12000,'Expected local request did not arrive');
    await new Promise(r=>setTimeout(r,35));
  }
};
try{
  page.setDefaultTimeout(25000);
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
    if(top!==window||!location.protocol.startsWith('http'))return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const key of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(key,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_studio',login:'fixture',nick:'測試'}));
    window.__wt={studioBase:location.origin+'/studio-test',studioToken:'local-only'};
  });
  const start=async(extra='')=>{
    await page.goto(base+'/index.html?from=intro'+extra,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.WarmthOS?.homeReady && WarmthOS.visible && window.YWPCStudio,null,{timeout:45000});
  };
  await start();
  const summary=page.evaluate(()=>Promise.all([YWPCStudio.status(),YWPCStudio.status(),YWPCStudio.covers()]));
  await until(()=>status.length===1);
  finish(0,200);
  const [first,second,covers]=await summary;
  assert.deepEqual(first,second);
  assert.equal(first.ok,true);
  assert.deepEqual(covers,[]);
  assert.equal(status.length,1);
  assert.equal(loads,0,'summary must not pull in the editor');
  const dialog=page.locator('dialog[aria-label="家裡的錄音室"]');
  const retry=dialog.getByRole('button',{name:'重試'});
  await page.evaluate(()=>WarmthOS.nav('Notes.dc.html'));
  await page.waitForFunction(()=>document.querySelector('.wos-win.top.ready[data-page="Notes"] iframe')?.contentWindow.WOS?.instance());
  const launch=()=>page.evaluate(()=>{
    const source=document.querySelector('.wos-win.top.ready iframe').contentWindow;
    YWPCStudio.open({},source);YWPCStudio.open({},source);
  });
  await launch();
  await retry.waitFor();
  assert.equal(loads,1);
  assert.equal(await page.evaluate(()=>YWPCStudio.state.view),'failed');
  hold=true;
  await retry.click();
  await until(()=>!!release);
  await dialog.waitFor();
  await page.evaluate(()=>WarmthOS.home());
  await dialog.waitFor({state:'detached'});
  hold=false;
  release();
  await page.waitForFunction(()=>!WarmthOS.depth && !document.querySelector('.wos-moving'));
  assert.equal(await page.evaluate(()=>YWPCStudio.state),null);
  assert.equal(status.length,1);
  await launch();
  await until(()=>status.length===2);
  await page.locator('.ypc-root .ypc-x').waitFor();
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!YWPCStudio.state);
  await launch();
  await until(()=>status.length===3);
  finish(2,200);
  await page.waitForFunction(()=>YWPCStudio.state?.view==='home');
  finish(1,503);
  await page.waitForFunction(()=>document.querySelectorAll('.ypc-root').length===1);
  assert.equal(await page.evaluate(()=>YWPCStudio.state.view),'home');
  assert.equal(loads,2,'the successful import is reusable');
  await page.locator('.ypc-root .ypc-x').click();
  await page.waitForFunction(()=>!YWPCStudio.state);
  assert.equal(await page.locator('#ypc-css').count(),1);
  console.log('PASS lazy load, single-flight summary, retry, leave during import, reopen with a stale request');

  // Deep links are explicit opens. A pending import loses permission on sign-out.
  hold=true;release=null;
  await start('&pcstudio=1&opaque=skip');
  await until(()=>!!release);
  await dialog.waitFor();
  assert.equal(new URL(page.url()).search,'');
  const prev=status.length;
  await page.evaluate(()=>document.dispatchEvent(new CustomEvent('yw:owner-leaving')));
  await dialog.waitFor({state:'detached'});
  hold=false;release();
  await page.evaluate(()=>YWPCStudio.open({}));
  assert.equal((await page.evaluate(()=>YWPCStudio.status())).ok,false);
  assert.equal(status.length,prev);
  assert.equal(await page.evaluate(()=>YWPCStudio.state),null);
  assert.equal(await page.locator('.ypc-root').count(),0);
  await start('#pcstudio');
  await until(()=>status.length===prev+1);
  assert.equal(new URL(page.url()).hash,'');
  finish(prev,200);
  await page.waitForFunction(()=>YWPCStudio.state?.view==='home');
  await page.evaluate(()=>document.dispatchEvent(new CustomEvent('yw:writer-paused')));
  assert.equal(await page.locator('.ypc-root').count(),0);
  assert.equal(await page.evaluate(()=>YWPCStudio.state),null);
  assert.deepEqual(edits,[]);
  assert.deepEqual(errors,[]);
  console.log('PASS both deep links, owner switch, writer release, no external processing');
}finally{
  hold=false;release?.();
  status.forEach(res=>{if(!res.writableEnded)res.end()});
  await browser.close();
  srv.close();
}

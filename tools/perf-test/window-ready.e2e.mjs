// The real shell's generic 1500 ms timeout can hide a missing bridge signal.
// Observe the actual call, hold the first database read, then exercise a tab.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,base,srv}=await localBrowser();
const shell=await readFile(new URL('../../warmth-os.js',import.meta.url),'utf8');
const store=await readFile(new URL('../../os/album-store.js',import.meta.url),'utf8');
const signal='screenReady(page, title, win) {';
assert.ok(shell.includes(signal));
const results=[],errors=[];
async function run(width,height,fault=false){
  const context=await browser.newContext({serviceWorkers:'block',locale:'zh-TW',viewport:{width,height}});
  try{
    await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
    const page=await context.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror',err=>errors.push(err.message));
    await page.addInitScript(()=>{
      if(window!==top)return;
      Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
      for(const k of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
        localStorage.setItem(k,'1');
      localStorage.setItem('warmth.create.auto','off');
      localStorage.setItem('yowen_session',JSON.stringify({id:'album_test',login:'tester',nick:'測試'}));
      sessionStorage.setItem('warmth.intro.session','1');
      window.signals=[];
    });
    await page.route('**/warmth-os.js*',route=>route.fulfill({contentType:'text/javascript',
      body:shell.replace(signal,signal+`
        if(page==="Album") window.signals.push({
          available:!!win.AL?.S.ready && !!win.document.querySelector('#al-nav button[aria-current="page"]'),
          failed:!!win.document.querySelector('#al-tabs .empty b')?.textContent.includes('打不開')
        });`)}));
    await page.route('**/album-store.js*',route=>route.fulfill({contentType:'text/javascript',body:store+`
      const api=WOS.api;
      const characters=new Promise(ok=>{window.releaseCharacters=()=>ok([{id:'late',name:'色票'}]);});
      WOS.api=(path,...rest)=>path==='/api/characters'?characters:api(path,...rest);
      const original=WarmthAlbum.all;
      const read=new Promise((resolve,reject)=>{window.completeRead=ok=>ok?resolve():reject(Error('fixture blocked'));});
      WarmthAlbum.all=(...args)=>{
        WarmthAlbum.all=original;
        return read.then(()=>original(...args));
      };`}));
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.WarmthOS?.homeReady);
    await page.evaluate(()=>{WarmthOS.nav('Album.html');});
    const frame=page.locator('.wos-win[data-page="Album"] iframe').last();
    await frame.waitFor({state:'attached'});
    const album=await (await frame.elementHandle()).contentFrame();
    await album.waitForFunction(()=>window.completeRead && document.readyState==='complete');
    // The loading iframe can have opacity 0 and WebKit can suspend its
    // animation frames. Observe two paints in the visible shell instead,
    // with a bounded wait. Keep the actual album database read blocked.
    await page.evaluate(()=>{
      window.testFrames=0;
      requestAnimationFrame(()=>{testFrames++;requestAnimationFrame(()=>testFrames++);});
    });
    await page.waitForFunction(()=>window.testFrames>=2);
    const early=await page.evaluate(()=>signals.length);
    await album.evaluate(ok=>completeRead(ok),!fault);
    await page.waitForFunction(()=>document.querySelector('.wos-win.top.ready[data-page="Album"]'));
    if(fault)await album.getByText('相簿打不開',{exact:true}).waitFor();
    else {
      // A late list of characters must not detach the first usable action.
      const search=album.locator('[data-tab="photos"] [data-a="search"]');
      await search.focus();
      await search.evaluate(el=>{window.originalSearch=el;releaseCharacters();});
      await album.waitForFunction(()=>AL.S.CH.some(c=>c.id==='late'));
      assert.ok(await album.evaluate(()=>originalSearch.isConnected&&document.activeElement===originalSearch));
      const tabs=album.locator('#al-nav button');
      await tabs.nth(1).click();
      await album.waitForFunction(()=>document.querySelectorAll('#al-nav button')[1]?.getAttribute('aria-current')==='page');
    }
    const metrics=await album.evaluate(()=>{
      const bounds=document.getElementById('al').getBoundingClientRect();
      return {width:innerWidth,height:innerHeight,contentWidth:Math.round(bounds.width),
        centered:Math.abs(bounds.x+bounds.width/2-innerWidth/2)<=1,
        fullHeight:Math.abs(bounds.height-innerHeight)<=1};
    });
    const signals=await page.evaluate(()=>window.signals);
    const result={width,height,fault,early,signals,metrics};
    console.log(JSON.stringify(result));
    results.push(result);
    if(process.env.WINDOW_SHOTS)await album.locator('#al').screenshot({
      path:process.env.WINDOW_SHOTS+'/album-'+width+(fault?'-error':'')+'.png',animations:'disabled'});
    if(fault){
      await album.getByRole('button',{name:'重新讀取'}).click();
      await album.waitForFunction(()=>AL.S.ready && document.activeElement.matches('#al-nav [aria-current="page"]'));
      assert.equal(await album.locator('[role="alert"]').count(),0);
      await album.locator('#al-nav button').nth(1).click();
      await album.waitForFunction(()=>AL.S.tab==='albums');
    }
  } finally {await context.close();}
}
try{
  await run(1440,960);
  await run(390,844);
  await run(320,680);
  await run(768,1024,true);
  const fixture=await browser.newPage({serviceWorkers:'block'});
  await fixture.route('**/*',route=>route.request().url()===base+'/store-only'
    ?route.fulfill({contentType:'text/html',body:'<!doctype html><title>Album test</title>'}):route.abort());
  await fixture.goto(base+'/store-only');
  await fixture.addScriptTag({content:store});
  const blocked=await fixture.evaluate(async()=>{
    const original=IDBFactory.prototype.open;
    let opens=0,closed=0;
    IDBFactory.prototype.open=function(...args){
      const req=original.apply(this,args);
      if(++opens===1) {
        // Abandon the first open before the browser's real success callback.
        queueMicrotask(()=>req.dispatchEvent(new Event('blocked')));
        req.addEventListener('success',()=>{
          const connection=req.result,close=connection.close;
          connection.close=function(){closed++;return close.call(this);};
        });
      }
      return req;
    };
    let error;
    try {await WarmthAlbum.all();}catch(e){error=e.name;}
    const rows=await WarmthAlbum.all();
    return {error,opens,closed,count:rows.length};
  });
  assert.deepEqual(blocked,{error:'BlockedError',opens:2,closed:1,count:0});
  await fixture.close();
  if(process.env.WINDOW_OUT)await writeFile(process.env.WINDOW_OUT,JSON.stringify({results,errors},null,2)+'\n');
  assert.deepEqual(errors,[]);
  for(const {fault,early,signals,metrics} of results){
    assert.equal(early,0,'a loading view is not ready');
    assert.deepEqual(signals,[{available:!fault,failed:fault}]);
    assert.ok(metrics.centered&&metrics.fullHeight&&metrics.contentWidth===Math.min(600,metrics.width));
  }
  console.log('Album ready and error states verified across four viewports');
} finally {await browser.close();srv.close();}

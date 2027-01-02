// Real local SW and search code. A failed request must not pin a rejection
// or strand a successful retry under an address the next load never reads.
import assert from 'node:assert/strict';
import {localBrowser,goOffline,waitForPageState} from '../check/browser-fixture.mjs';
const paths=['os/chat-search-index.mjs','os/finder/catalog.mjs','os/finder/shortcuts.mjs','os/finder/pinyin.mjs'];
const logs=[],errors=[];
let down=false,stall=false;
const held=Promise.withResolvers();
const {browser,page,context,base,srv}=await localBrowser(undefined,[],{
  serviceWorkers:'allow',persistentWebKit:true,
  serve(req,res,path){
    if(path==='search-retry.html'){
      res.writeHead(200,{'content-type':'text/html;charset=utf-8'}).end('<!doctype html><meta charset="utf-8"><title>Search</title>');
      return true;
    }
    if(!paths.includes(path))return;
    logs.push(req.url);
    if(stall && path===paths[0]){
      stall=false;
      return held.promise.then(()=>{
        res.writeHead(503,{'Cache-Control':'no-store'}).end();
        return true;
      });
    }
    if(down) {
      res.writeHead(503,{'Cache-Control':'no-store'}).end();
      return true;
    }
    res.setHeader('Cache-Control','no-cache');
  }
});
page.on('pageerror',error=>errors.push(error.message));
try{
  page.setDefaultTimeout(40000);
  await page.goto(base+'/search-retry.html');
  await page.evaluate(async()=>{await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready;});
  const open=async name=>{
    await page.goto(base+'/search-retry.html?'+name);
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    for(const path of ['os/chat-search.js','yw-quick-core.js','yw-quick.js'])
      await page.addScriptTag({url:base+'/'+path});
    await page.waitForFunction(()=>window.WarmthSearch&&window.YWQuickHub);
  };
  await open('first');
  // Only the disposable profile is primed. Other shell assets stay intact.
  await page.evaluate(async paths=>{
    for(const name of await caches.keys()){
      const cache=await caches.open(name);
      for(const path of paths)await cache.delete('/'+path);
    }
  },paths);
  logs.length=0;
  const find=()=>page.evaluate(async()=>{
    const [index,lib,match]=await Promise.all([
      WarmthSearch.indexModule(undefined,true),
      WarmthSearch.catalog().catch(()=>null),
      WarmthSearch.nameMatcher('huayin')
    ]);
    return [typeof index?.findPositions==='function', typeof lib?.chatPreviews==='function',!!(match?.('花音')>0)];
  });
  down=true;
  const retry=page.locator('.yq-spot [data-q=load]');
  await page.evaluate(()=>YWQuickHub.spot());
  await retry.waitFor();
  assert.deepEqual(await find(),[false,false,false]);
  const misses=logs.length;
  assert.ok(paths.every(p=>logs.includes('/'+p)));
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  down=false;
  await retry.click();
  const ready=()=>page.waitForFunction(()=>document.querySelector('.yq-spot .yq-state')?.hidden);
  await ready();
  // Use the real dictionary backoff. A failing service should stay quiet
  // while the user continues typing.
  await waitForPageState(page,async()=>!!(await WarmthSearch.nameMatcher('huayin')),null,{polling:225});
  assert.deepEqual(await find(),[true,true,true]);
  assert.equal(logs.length,misses+paths.length);
  const successful=logs.slice(misses).sort();
  assert.deepEqual(successful,paths.map(p=>'/'+p).sort());
  // Hold a genuine module transfer open past the 1.5 s deadline.
  // A second request must not wait for the first transfer to resolve.
  await open('interrupted');
  const index='/'+paths[0];
  await page.evaluate(async url=>{
    for(const name of await caches.keys())await (await caches.open(name)).delete(url);
  },index);
  logs.length=0;
  stall=true;
  assert.equal(await page.evaluate(async()=>!!(await WarmthSearch.indexModule(undefined,true))),false);
  assert.deepEqual(logs,[index]);
  assert.equal(await page.evaluate(async()=>{
    dispatchEvent(new Event('online'));
    const recovered=await WarmthSearch.indexModule(undefined,true);
    return !!recovered && typeof recovered.findPositions==='function' &&
      recovered===await import('/os/chat-search-index.mjs?resume=1');
  }),true);
  assert.deepEqual(logs,[index,index]);
  held.resolve();
  await waitForPageState(page,async url=>!!(await caches.match(url)),index);
  // A late failure must not undo recovery or leave per-attempt cache keys.
  assert.equal(await page.evaluate(async url=>!!(await caches.match(url+'?resume=1')),index),false);
  await open('another');
  down=true;
  await goOffline({context,page,srv});
  const result=await find();
  await page.evaluate(()=>YWQuickHub.spot());
  await page.waitForFunction(()=>{
    const el=document.querySelector('.yq-spot .yq-state');
    return el && (el.hidden || el.querySelector('[data-q=load]'));
  });
  const status=await page.locator('.yq-spot .yq-state').evaluate(el=>el.hidden);
  console.log('Offline index, catalog, pinyin, Spotlight', [...result,status], successful);
  assert.deepEqual([...result,status],[true,true,true,true]);
  assert.deepEqual(errors,[]);
} finally {
  held.resolve();
  if(process.env.CHECK_WEBKIT==='1')await context.close();
  else await browser.close();
  if(srv.listening)srv.close();
}

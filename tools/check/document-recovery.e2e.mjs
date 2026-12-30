// Test real navigations. No user data, account, model or external requests.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {localBrowser,waitForPageState,goOffline,disconnectOrigin as disconnect} from './browser-fixture.mjs';

const build=(await readFile(new URL('../../sw.js',import.meta.url),'utf8')).match(/^const VERSION = "([^"]+)"/m)[1];
const shell='yw-shell-'+build;
const control=process.env.ASSET_CONTROL==='1';
const paths=['os/Angel.html','os/Workspace.html','os/LifeFile.html'];
const skip=['os/TaPhone.html?c=local','os/Settings.dc.html?build=test','os/Help.html','os/WorldBook.html'];
const extra='os/Settings.dc.html';
const calls=[];
const {page,context,browser,base,srv}=await localBrowser(undefined,[],{serviceWorkers:'allow',mobileTouch:true,persistentWebKit:disconnect,
  async serve(req,res,path){
    if(path==='check.html'){
      res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'}).end('<!doctype html><title>local</title>');
      return true;
    }
    const key=req.url.slice(1);
    if(![...paths,...skip,extra,'api/chat','api/wallet/charge','api/messages.js'].includes(key))return false;
    const n=calls.filter(x=>x.key===key).length;
    const status=n&&n%2===1?200:503;
    calls.push({key,status,method:req.method,cookie:!!req.headers.cookie,referrer:!!req.headers.referer});
    res.writeHead(status,{'Content-Type':'text/html','Cache-Control':'max-age=0,public',ETag:'"local"'})
      .end('<!doctype html><main>'+(status===200?'recovered':'temporary')+'</main>');
    return true;
  }
});
const report={build,control,calls,disconnect,browser:browser.version()};
if(!process.env.CHECK_WEBKIT)report.chromium=report.browser;
const request=async key=>page.evaluate(key=>new Promise((resolve,reject)=>{
  const frame=document.createElement('iframe');
  const timer=setTimeout(()=>{
    frame.remove();
    reject(Error('No navigation response for '+key));
  },12000);
  frame.onload=()=>{
    clearTimeout(timer);
    try{resolve(frame.contentDocument?.querySelector('main')?.textContent||'missing');}
    catch(error){reject(error);}
    finally{frame.remove();}
  };
  frame.src='/'+key;
  document.body.append(frame);
}),key);
const attempts=key=>calls.filter(c=>c.key===key);
try{
  await page.goto(base+'/check.html');
  await page.evaluate(async()=>{
    document.cookie='fixture=local; SameSite=Lax; path=/';
    await navigator.serviceWorker.register('sw.js');
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await page.evaluate(async()=>{
    await Promise.all([fetch('/api/chat',{method:'POST',body:'fixture'}),
      fetch('/api/wallet/charge',{method:'POST',body:'fixture'}),fetch('/api/messages.js')]);
  });
  for(const key of ['api/chat','api/wallet/charge','api/messages.js']){
    assert.deepEqual(attempts(key).map(c=>c.method),[key.endsWith('.js')?'GET':'POST']);
  }
  for(const key of skip){
    await request(key);
    assert.deepEqual(attempts(key).map(c=>c.status),[503]);
  }
  for(const key of paths){
    const result=await request(key);
    const seen=attempts(key);
    assert.deepEqual(seen.map(c=>c.status),control?[503]:[503,200]);
    assert.equal(seen[0].cookie,true);
    if(!control){
      assert.equal(result,'recovered');
      assert.equal(seen[1].cookie,false);
      assert.equal(seen[1].referrer,false);
      assert.equal(seen[1].method,'GET');
    }
  }
  await request(extra);
  assert.deepEqual(attempts(extra).map(c=>c.status),[503],'retry budget across all frames');
  if(!control){
    await waitForPageState(page,async({paths,shell})=>{
      const cache=await caches.open(shell);
      for(const path of paths)if(!(await cache.match('/'+path))?.ok)return false;
      return true;
    },{paths,shell});
    // A warm refresh gets a 503 and should use the good copy without replay.
    assert.equal(await request(paths[0]),'recovered');
    assert.deepEqual(attempts(paths[0]).map(c=>c.status),[503,200,503]);
    const count=calls.length;
    await goOffline({page,context,srv});
    for(const key of paths)assert.equal(await request(key),'recovered');
    assert.equal(calls.length,count);
  }
  console.log('✓',control?'reproduced 3 cold document failures':'recovered 3 static pages without cookies or referrers and reopened offline',
    '· no API, private query or fourth retry');
}finally{
  if(process.env.ASSET_OUT)await writeFile(process.env.ASSET_OUT,JSON.stringify(report,null,2)+'\n');
  await browser.close();
  if(srv.listening)srv.close();
}

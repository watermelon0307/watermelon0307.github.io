// Header stalls: a real browser worker must serve the committed copy
// without making a cache miss, uncached request or manual refresh disappear.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localBrowser,waitForPageState} from './browser-fixture.mjs';
const worker=await readFile(new URL('../../sw.js',import.meta.url),'utf8');
const build=worker.match(/const VERSION = "([^"]+)"/)[1];
const shell='yw-shell-'+build;
let mode='ready';
const paths=['index.html','index.app.js'];
// Like the real entry page, keep the icon inline. Otherwise Chromium
// can schedule an unsolicited /favicon.ico during the zero-probe window.
const inlineIcon='<link rel="icon" href="data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20viewBox=%220%200%201%201%22/%3E">';
const waiting=Promise.withResolvers(),history=[];
const late=Promise.withResolvers(), probes=[];
const heldCSS=Promise.withResolvers(),cssRequests=[];
const {browser,context,page,base,srv}=await localBrowser(undefined,[],{serviceWorkers:'allow',
  async serve(req,res,path,type){
    if(path==='sw.js'){
      res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-cache'}).end(worker);
      return true;
    }
    if(path==='empty.html'){
      res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'}).end('<!doctype html>'+inlineIcon+'<title>Local cache</title>');
      return true;
    }
    const phase=mode;
    const tag=phase==='live'?'fresh':'stored';
    const finish=()=>{
      const body=path==='index.html'?inlineIcon+'<meta name="yw-build" content="'+build+'"><title>'+tag+'</title>':'/* '+tag+' */';
      res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-cache',
        ETag:'"'+tag+'"',Date:new Date(Date.now()-7200000).toUTCString()}).end(body);
    };
    if(path==='late.js'){
      late.resolve(finish);
      return true;
    }
    if(phase==='disconnected'&&path==='index.app.css'){
      res.writeHead(503,{'Cache-Control':'no-store'}).end();
      return true;
    }
    if(phase==='probe')probes.push(path);
    if(phase==='miss'){
      const timer=setTimeout(finish,2500);
      res.once('close',()=>clearTimeout(timer));
    } else if(paths.includes(path)&&(phase==='stalled'||phase==='warm')){
      const note={path,phase,aborted:false};
      history.push(note);
      if(phase==='warm'&&paths.every(name=>history.some(h=>h.phase===phase&&h.path===name)))waiting.resolve();
      const timer=setTimeout(()=>res.writeHead(503).end('unavailable'),4800);
      res.once('close',()=>{clearTimeout(timer);note.aborted=!res.writableEnded;});
    } else if(phase==='warm'&&path==='index.app.css'){
      const note={aborted:false};
      cssRequests.push(note);
      if(cssRequests.length===1){
        heldCSS.resolve();
        const timer=setTimeout(()=>res.writeHead(503).end(),10000);
        res.once('close',()=>{clearTimeout(timer);note.aborted=!res.writableEnded;});
      }else finish();
    } else if(phase==='warm'){
      // Keep the other preload slots busy until this test ends.
      const timer=setTimeout(()=>res.writeHead(503).end(),12000);
      res.once('close',()=>clearTimeout(timer));
    } else finish();
    return true;
  }
});
async function visit(tab,cache) {
  const since=performance.now();
  const [script,document]=await Promise.all([
    page.evaluate(async cache=>{
      const res=await fetch('/index.app.js',{cache});
      return {status:res.status,body:await res.text()};
    },cache),
    tab.goto(base+'/index.html?phase='+mode,{waitUntil:'domcontentloaded'})
  ]);
  const duration=Math.round(performance.now()-since);
  return {ms:duration,script,doc:document.status(),title:await tab.title()};
}
async function within(job,message){
  const deadline=AbortSignal.timeout(15000);
  return Promise.race([job,new Promise((_,reject)=>deadline.addEventListener('abort',()=>reject(Error(message)),{once:true}))]);
}
try {
  // Chromium routing forces Request.cache to reload even on a plain fetch.
  // This fixture serves only synthetic, same-origin pages and scripts.
  await context.unrouteAll({behavior:'wait'});
  await page.goto(base+'/empty.html');
  await page.evaluate(async key=>{
    await navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'});
    await navigator.serviceWorker.ready;
    const files=await caches.open(key);
    await files.addAll(['/index.app.js','/index.html']);
  },shell);
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const tab=await context.newPage();
  await tab.goto(base+'/empty.html');
  await tab.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await page.evaluate(()=>{
    window.pendingAsset=fetch('/late.js',{cache:'reload'}).then(r=>r.text());
  });
  const release=await within(late.promise,'late request did not start');
  mode='stalled';
  const blocked=await visit(tab,'no-cache');
  // A request already in flight when the connection failed must not
  // reactivate the origin. A later confirmed fetch should do so at once.
  mode='probe';
  release();
  assert.equal(await page.evaluate(()=>pendingAsset),'/* stored */');
  assert.equal(await page.evaluate(()=>fetch('/index.app.js').then(r=>r.text())),'/* stored */');
  assert.deepEqual(probes,[]);
  mode='miss';
  const miss=await page.evaluate(async()=>{
    const r=await fetch('/not-yet-cached.js');
    return {status:r.status,body:await r.text()};
  });
  mode='live';
  const live=await visit(tab,'reload');
  await waitForPageState(page,async name=>{
    const files=await caches.open(name);
    return (await files.match('/index.app.js'))?.headers.get('ETag')==='"fresh"'&&
      (await files.match('/index.html'))?.headers.get('ETag')==='"fresh"';
  },shell);
  await page.evaluate(async name=>(await caches.open(name)).delete('/index.app.css'),shell);
  mode='warm';
  await page.evaluate(()=>navigator.serviceWorker.controller.postMessage({type:'yw-warm'}));
  await within(waiting.promise,'preload did not run');
  const warming=await visit(tab,'default');
  await within(heldCSS.promise,'missing stylesheet preload did not start');
  const since=performance.now();
  const css=await page.evaluate(async()=>{
    const r=await fetch('/index.app.css');
    return {status:r.status,body:await r.text()};
  });
  const cssMS=Math.round(performance.now()-since);
  console.log(JSON.stringify({browser:browser.version(),blocked,miss,live,warming,history,cssRequests,cssMS}));
  assert.deepEqual(css,{status:200,body:'/* stored */'});
  assert.equal(cssRequests.length,2);
  assert.ok(cssMS<4500,'a missing stylesheet should not wait for the whole background timeout');
  await waitForPageState(page,async name=>{
    const file=await (await caches.open(name)).match('/index.app.css');
    return await file?.text()==='/* stored */';
  },shell);
  // A 200 navigation deliberately forces revalidation for two minutes.
  // Simulate losing the server during that check: use the committed copy.
  mode='disconnected';
  assert.equal(await page.evaluate(()=>fetch('/index.app.css').then(r=>r.text())),'/* stored */');
  for(const [result,tag] of [[blocked,'stored'],[live,'fresh'],[warming,'fresh']]){
    assert.deepEqual(result.script,{status:200,body:'/* '+tag+' */'});
    assert.equal(result.doc,200);
    assert.equal(result.title,tag);
  }
  assert.deepEqual(miss,{status:200,body:'/* stored */'});
  assert.equal(history.filter(h=>h.phase==='stalled'&&h.aborted).length,2);
  assert.equal(history.filter(h=>h.phase==='warm').length,2);
  assert.ok(blocked.ms<3500,'cached requests waited for the stalled connection');
  assert.ok(warming.ms<2000,'background work blocked a cached foreground request');
  console.log('✓ 網路遲遲沒有回應時沿用已存的頁面與主程式。未存過的檔案仍能正常下載，連線恢復後可更新');
  console.log('✓ 同一檔案正在背景預載時，前景立即取用先前完整的內容');
}finally{
  await browser.close();
  srv.closeAllConnections();
  srv.close();
}

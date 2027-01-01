// Measure a Pages-style redeploy. Its public files get fresh validators even
// when only one page changes. Read actual application files in an empty profile.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {localBrowser} from './browser-fixture.mjs';

const root=new URL('../../',import.meta.url);
const read=path=>readFile(new URL(path,root));
const worker=(await read('sw.js')).toString();
const version=worker.match(/const VERSION = "([^"]+)"/)[1];
const old='increment-before', oldShell='yw-shell-'+old, shell='yw-shell-'+version;
const digest=data=>createHash('sha256').update(data).digest('hex');
const pins=JSON.parse(worker.split('const PATCH_FILES = ')[1].split('; // release patches')[0]);
const tracked=pins.map(([path])=>path);
assert.equal(new Set(tracked).size,tracked.length);
for(const file of ['index.app.js','index.classic.css','yw-sqlite.wasm','os/bridge.js','os/chat-search-worker.js',
  'os/chat-search-index.mjs','os/tone-text.js','os/todo-editor.css','yw-tutorial.js']){
  assert.ok(tracked.includes(file),file);
}
const stamped=process.env.INCREMENT_STAMP==='1';
const alias=stamped?(await read('index.html')).toString().match(/src="\.\/index\.app\.js(\?v=[a-f0-9]{20})"/)[1]:'';
const fault=process.env.INCREMENT_CASE==='damaged';
const mixed=fault||process.env.INCREMENT_CASE==='mixed';
const invalid=new Set(mixed?[
  'index.app.js','index.app.css','yw-sqlite.wasm','os/Home.dc.html',
  'warmth-os.css','warmth-os.js','os/chat-menu.js','os/bridge.js','os/i18n.js',
  'os/chat-search-worker.js','os/chat-search-index.mjs','os/tone-text.js','os/todo-editor.css'
]:[]);
const data=new Map(await Promise.all(tracked.map(async path=>[path,await read(path)])));
const same=tracked.filter(path=>!invalid.has(path));
let phase='before';
const requests=[];
const {browser,page,context,base,srv}=await localBrowser(undefined,[],{
  serviceWorkers:'allow',persistentWebKit:true,
  async serve(req,res,path,type){
    if(path==='probe.html'){
      res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'}).end('<!doctype html><title>Patch</title>');
      return true;
    }
    const prior=phase==='before';
    if(path==='sw.js'){
      const src=prior?worker.replace('const VERSION = "'+version+'"','const VERSION = "'+old+'"'):worker;
      res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-cache'}).end(src);
      return true;
    }
    if(path==='index.html'){
      if(phase==='fail')res.writeHead(503).end('interrupted after staging');
      else {
        const source=(await read(path)).toString();
        res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-cache'})
          .end(prior?source.replace('name="yw-build" content="'+version+'"','name="yw-build" content="'+old+'"'):source);
      }
      return true;
    }
    if(!data.has(path))return false;
    let body=data.get(path);
    const tag='"'+(prior?'previous':'current')+'-'+body.length+'"';
    const headers={'Content-Type':type,'Cache-Control':'max-age=600',ETag:tag,Vary:'Accept-Encoding'};
    // The prior response is stale even for background preloading. A
    // browser restart may also make its ordinary HTTP cache unavailable.
    if(prior)headers.Date=new Date(Date.now()-86400000).toUTCString();
    if(prior&&invalid.has(path)){
      if(path==='index.app.js'){
        body=Buffer.from(body);body[body.length-1]^=1; // wrong same-size body and misleading tag
        headers.ETag='"current-'+body.length+'"';
      }
      if(path==='index.app.css')body=body.subarray(0,-9);
      if(path==='yw-sqlite.wasm')headers['Cache-Control']='private, max-age=600';
      if(path==='os/bridge.js')headers.Vary='Accept-Encoding, Cookie';
      if(path==='os/i18n.js')headers.Vary='X-Profile';
      if(path==='warmth-os.js')headers['Cache-Control']='no-cache, max-age=600';
      if(path==='warmth-os.css')headers['Content-Type']='text/html';
      if(path==='os/chat-menu.js')headers['Content-Range']='bytes 0-1/3';
      if(path==='os/chat-search-worker.js'){body=Buffer.from(body);body[body.length-1]^=1;}
      if(path==='os/chat-search-index.mjs')headers['Content-Type']='text/html';
      if(path==='os/tone-text.js')headers['Cache-Control']='must-revalidate, max-age=600';
      if(path==='os/todo-editor.css')headers.Vary='X-Profile';
    }
    if(phase==='damaged'&&path==='index.app.js'){
      body=Buffer.from(body);body[body.length-1]^=1;
    }
    const payload=gzipSync(body);
    headers['Content-Encoding']='gzip';headers['Content-Length']=payload.length;
    const status=req.headers['if-none-match']===headers.ETag?304:200;
    if(!prior)requests.push({path,phase,status,bytes:status===200?payload.length:0});
    res.writeHead(status,headers).end(status===200?payload:undefined);
    return true;
  }
});
async function update() {
  return page.evaluate(async()=>{
    const reg=await navigator.serviceWorker.getRegistration();
    const start=reg.active;
    return new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>finish(null,new Error('Service worker did not reach a terminal state')),50000);
      let next;
      function finish(result,error) {
        clearTimeout(timeout);
        reg.removeEventListener('updatefound',observe);
        next?.removeEventListener('statechange',changed);
        if(error) reject(error); else resolve(result);
      }
      function changed() {
        if (next?.state==='activated'||next?.state==='redundant')finish(next.state);
      }
      function observe(){
        const worker=reg.installing || reg.waiting || (reg.active!==start && reg.active);
        if (!worker||worker===next) return;
        next=worker;
        next.addEventListener('statechange',changed);
        changed();
      }
      reg.addEventListener('updatefound',observe);
      reg.update().then(observe,error=>finish(null,error));
    });
  });
}
try{
  const session=process.env.CHECK_WEBKIT==='1'?null:await context.newCDPSession(page);
  await page.goto(base+'/probe.html');
  await page.evaluate(async({oldShell,tracked,mixed,alias})=>{
    const cache=await caches.open(oldShell);
    // Populate from the network before any fetch interception.
    const paths=['index.html',...tracked];
    for(let i=0;i<paths.length;i+=6)await Promise.all(paths.slice(i,i+6).map(async path=>{
      const query=path==='index.app.js'?alias:mixed&&path==='os/Home.dc.html'?'?room=prior':'';
      const response=await fetch('/'+path+query);
      await cache.put('/'+path,response);
    }));
    await navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'});
    await navigator.serviceWorker.ready;
  },{oldShell,tracked,mixed,alias});
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  if(fault){
    phase='damaged';
    await session?.send('Network.clearBrowserCache');
    assert.equal(await update(),'redundant','a corrupt CDN response must never activate');
    const keys=await page.evaluate(()=>caches.keys());
    assert.ok(keys.includes(oldShell));
    assert.ok(!keys.includes(shell));
    assert.ok(requests.some(hit=>hit.phase===phase&&hit.path==='index.app.js'&&hit.status===200));
    console.log('✓ 伺服器錯誤內容回覆 200，仍保留上一個版本');
  }
  for(phase of ['fail','success']){
    await session?.send('Network.clearBrowserCache');
    const status=await update();
    const failed=phase==='fail';
    assert.equal(status,failed?'redundant':'activated');
    const keys=await page.evaluate(()=>caches.keys());
    assert.ok(keys.includes(failed?oldShell:shell));
    assert.ok(!keys.includes(failed?shell:oldShell));
    const hits=requests.filter(r=>r.phase===phase);
    console.log(JSON.stringify({phase,mixed,requests:hits.length,bytes:hits.reduce((n,r)=>n+r.bytes,0),
      avoided:same.filter(path=>!hits.some(hit=>hit.path===path)).length}));
  }
  const files=await page.evaluate(async({shell,tracked})=>{
    const cache=await caches.open(shell);
    return await Promise.all(tracked.map(async path=>{
      const hit=await cache.match('/'+path,{ignoreVary:true});
      const hex=hash=>Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
      return [path,hit?.url,hit&&hex(await crypto.subtle.digest('SHA-256',await hit.arrayBuffer()))];
    }));
  },{shell,tracked});
  for(const [path,url,hash] of files){
    // A verified stamped response retains its exact URL under the
    // canonical cache key. A corrupt file has to be fetched again.
    const original=path==='index.app.js'&&!mixed?alias:'';
    assert.equal(url,base+'/'+path+original,path);
    assert.equal(hash,digest(data.get(path)),path);
  }
  for(const step of ['fail','success']){
    const hits=requests.filter(r=>r.phase===step);
    assert.deepEqual(hits.map(r=>r.path).sort(),[...invalid].sort(),step+' must only request changed or untrusted files');
    // On retry a new, verified response from the first attempt may
    // legitimately be revalidated by the worker or WebKit's HTTP cache.
    if(!fault&&step==='fail')assert.ok(hits.every(r=>r.status===200));
  }
  phase='reopen';
  // Routing turns an ordinary Chromium fetch into cache:"reload". Use
  // the browser default for the local probe, then test real reload below.
  // The probe has no subresources and fetches only the named local paths.
  if(session)await context.unrouteAll({behavior:'wait'});
  await session?.send('Network.clearBrowserCache');
  const open=await page.evaluate(async paths=>Promise.all(paths.map(async path=>{
    const res=await fetch('/'+path);
    return [res.status,(await res.arrayBuffer()).byteLength];
  })),same);
  assert.deepEqual(open,same.map(p=>[200,data.get(p).length]));
  assert.deepEqual(requests.filter(r=>r.phase===phase),[],'no duplicate transfer at first reopen');
  phase='reload';
  await page.evaluate(async()=>{await (await fetch('/index.app.js',{cache:'reload'})).arrayBuffer()});
  assert.equal(requests.filter(r=>r.phase===phase&&r.path==='index.app.js').length,1,'explicit reload still consults the network');
  console.log('✓ 換版核對公開檔案，保留失敗回退、正確內容與手動重新整理');
}finally{
  await browser.close();
  srv.close();
}

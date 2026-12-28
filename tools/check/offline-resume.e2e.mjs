// Interrupt a real service worker twice after downloading the main program.
// Chromium clears its HTTP cache between attempts. WebKit uses a disposable
// profile. Both must issue the expected conditional requests to the server.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {localBrowser} from './browser-fixture.mjs';

const source=new URL('../../',import.meta.url);
const worker=await readFile(new URL('sw.js',source),'utf8');
const version=worker.match(/const VERSION = "([^"]+)"/)[1];
// Use the real public pack declaration. The worker requires the HTML,
// program and verified catalog to belong to one installable release.
const roster=(await readFile(new URL('index.html',source),'utf8')).match(/data-yw-roster="\.\/roles\/packs\/[0-9a-f]{64}\.bin"/)?.[0];
assert.ok(roster,'missing immutable roster');
const previous='resume-start', oldShell='yw-shell-'+previous, shell='yw-shell-'+version;
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const etag=bytes=>'"'+digest(bytes)+'"';
const core=await readFile(new URL('index.app.js',source));
const starting=Buffer.from("/* initial app */");
const replacement=Buffer.concat([core,Buffer.from('\n/* later representation */')]);
const replace=process.env.REPLACE_STAGED==='1';
const evict=process.env.EVICT_STAGED==='1';
let attempt=0, offline=false;
const requests=[], markers=[], items=new Map();
const {browser,context,page,base,srv}=await localBrowser(undefined,[],{
  serviceWorkers:'allow',persistentWebKit:!evict,
  async serve(req,res,path,type) {
    if (path==='probe.html') {
      res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'}).end('<!doctype html><title>Offline upgrade test</title>');
      return true;
    }
    if (offline) {
      if(offline==='gateway')res.writeHead(503).end('gateway unavailable');
      else req.socket.destroy();
      return true;
    }
    if (path==='index.html' && attempt>0 && attempt<3) {
      markers.push(attempt);
      res.writeHead(503).end('interrupted at the final file');
      return true;
    }
    let data;
    switch(path) {
      case 'sw.js':
        data=Buffer.from(attempt ? worker : worker.replace('const VERSION = "'+version+'"','const VERSION = "'+previous+'"'));
        break;
      case 'index.html':
        data=Buffer.from('<!doctype html><meta name="yw-build" content="'+(attempt?version:previous)+'"><script '+roster+'></script>');
        break;
      case 'index.app.js':
        data=attempt===0 ? starting : (attempt===3&&replace ? replacement : core);
        break;
      default: {
        if (!items.has(path))items.set(path,await readFile(new URL(path,source)));
        data=items.get(path);
      }
    }
    const tag=etag(data), conditional=req.headers['if-none-match']||'';
    const status=conditional===tag ? 304 : 200;
    const bytes=status===200 ? data.length : 0;
    if (path==='index.app.js' && attempt>0) requests.push({attempt,conditional,tag,status,bytes});
    res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-cache',ETag:tag});
    res.end(status===200 ? data : undefined);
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
async function verify(key,build,data) {
  offline=true;
  try {
    const result=await page.evaluate(async key=>{
      const cache=await caches.open(key);
      const hex=async response=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',await response.arrayBuffer()))]
        .map(x=>x.toString(16).padStart(2,'0')).join('');
      const root=await cache.match('/index.html'),app=await cache.match('/index.app.js');
      const fallback=await fetch('/index.app.js');
      return {root:await root.text(),app:await hex(app),fallback:await hex(fallback),names:await caches.keys()};
    },key);
    assert.match(result.root,/name="yw-build"/);
    assert.ok(result.root.includes('content="'+build+'"'));
    assert.equal(result.app,digest(data));
    assert.equal(result.fallback,result.app);
    offline='gateway';
    const reloaded=await page.evaluate(async()=>{
      const response=await fetch('/index.app.js',{cache:'reload'});
      return [response.status,(await response.arrayBuffer()).byteLength];
    });
    assert.deepEqual(reloaded,[200,data.length],'keep the last valid file on a failed explicit reload');
    return result.names;
  } finally {offline=false;}
}
try {
  const session=process.env.CHECK_WEBKIT==='1'?null:await context.newCDPSession(page);
  await page.goto(base+'/probe.html');
  await page.evaluate(async key=>{
    await navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'});
    await navigator.serviceWorker.ready;
    const cache=await caches.open(key);
    await cache.addAll(['/index.html','/index.app.js']);
  },oldShell);
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  for (attempt=1;attempt<=3;attempt++) {
    await session?.send('Network.clearBrowserCache');
    if (attempt>1&&evict) {
      // Exercise the same loss on either engine, independent of when a
      // particular browser decides to release an unused cache.
      await page.evaluate(async()=>{
        const names=await caches.keys();
        for(const name of names) if(name.startsWith('yw-update-core-v1:'))await caches.delete(name);
      });
    }
    const status=await update();
    if(attempt<3) {
      assert.equal(status,'redundant');
      const names=await verify(oldShell,previous,starting);
      assert.ok(!names.includes(shell));
    } else {
      assert.equal(status,'activated');
      const names=await verify(shell,version,replace ? replacement : core);
      assert.deepEqual(names.filter(n=>n.startsWith('yw-')&&!n.startsWith('yw-pages-')),[shell]);
    }
  }
  const total=requests.reduce((n,r)=>n+r.bytes,0);
  console.log(JSON.stringify({version,browser:browser.version(),replace,evict,requests,total,bytes:core.length}));
  assert.deepEqual(markers,[1,2]);
  assert.deepEqual(requests.map(r=>r.attempt),[1,2,3]);
  assert.deepEqual(requests.map(r=>r.status),evict ? [200,200,200] : replace ? [200,304,200] : [200,304,304]);
  assert.deepEqual(requests.map(r=>r.conditional),evict ? Array(3).fill(etag(starting)) : [etag(starting),etag(core),etag(core)]);
  assert.equal(total,evict?2*core.length+(replace?replacement:core).length:core.length+(replace?replacement.length:0));
  console.log(evict?'✓ 暫存被清除仍能保留舊版，取得完整新檔後才更新':'✓ 兩次中斷均保留可用的舊版，重新確認已下載的主程式，啟用後清除續傳檔');
  if(replace)console.log('✓ 同版主程式內容改變時使用最新檔案');
}finally{
  await browser.close();
  srv.close();
}

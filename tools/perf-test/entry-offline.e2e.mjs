// Exercise an actual service worker and the opening page, with real modules.
// Disable WebGL to isolate the module and document cache from GPU availability.
import assert from 'node:assert/strict';
import {statSync} from 'node:fs';
const vaporSize=statSync('os/opening/vapor.mjs').size;
import {localBrowser,waitForPageState} from '../check/browser-fixture.mjs';
const requests=[],errors=[],outbound=[],faces=new Set();
let blocked=false,stale=false;
// WebKit's automation offline switch fails before FetchEvent dispatch,
// including for an in-memory service worker. Stop the origin until reconnect.
const failure=process.env.ENTRY_OUTAGE||(process.env.CHECK_WEBKIT==='1'?'disconnect':'offline');
assert.ok(['offline','disconnect','503'].includes(failure));
const {browser,context,page,base,srv}=await localBrowser(undefined,[],{
  serviceWorkers:'allow',persistentWebKit:true,
  serve(req,res,path){
    if(blocked){
      res.writeHead(503);res.end();
      return true;
    }
    if(path==='entry-fixture.html'){
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
      res.end('<!doctype html><title>Opening cache fixture</title>');return true;
    }
    if(path.startsWith('os/opening/'))requests.push(path);
    if(path.startsWith('os/fonts/') && path.endsWith('.woff2'))faces.add(path);
    if(stale && path==='os/opening/vapor.mjs'){
      if(stale==='incomplete'){
        // Headers were received, but the rest of the body never arrives.
        res.writeHead(200,{'Content-Type':'text/javascript','Content-Length':vaporSize,'Cache-Control':'no-cache'});
        res.write('// interrupted');
        const timer=setTimeout(()=>res.destroy(),9000);
        res.on('close',()=>clearTimeout(timer));
        return true;
      }
      // Syntactically valid obsolete bundle of exactly the same length.
      res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-cache'});
      res.end('// old build'.padEnd(vaporSize));return true;
    }
    if(req.method!=='GET'||/\.(mp3|wav|m4a|ogg|aac)$/.test(path)){
      outbound.push(path);res.writeHead(403);res.end();return true;
    }
    return false;
  }
});
page.on('pageerror',e=>errors.push(e.message));
page.setDefaultTimeout(30000);
await page.addInitScript(()=>{
  Object.defineProperty(HTMLCanvasElement.prototype,'transferControlToOffscreen',{value:undefined});
  const fn=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(kind,...args){
    return /webgl/.test(kind)?null:fn.call(this,kind,...args);
  };
});
const scene='os/opening/gothic.mjs',tools='os/opening/season.mjs';
async function inspect(theme,fallback){
  const r=await page.evaluate(()=>({
    theme:document.documentElement.dataset.theme,alternative:document.documentElement.dataset.openingFallback||'',
    stored:JSON.parse(localStorage.getItem('warmth.intro.settings')).theme,
    gate:document.querySelector('#app')?.dataset.state,online:navigator.onLine
  }));
  assert.deepEqual(r,{theme:fallback?'abyss':theme,alternative:fallback?theme:'',stored:theme,gate:'gate',online:!blocked||failure!=='offline'});
}
async function load(theme,fallback=false){
  const persisted=await page.evaluate(t=>{
    sessionStorage.removeItem('warmth.intro.session');
    localStorage.setItem('warmth.intro.v3','1');
    localStorage.setItem('warmth.intro.settings',JSON.stringify({
      v:3,theme:t,intro:'full',quality:'low',sound:false,reduce:false
    }));
    return JSON.parse(localStorage.getItem('warmth.intro.settings')).theme;
  },theme);
  assert.equal(persisted,theme);
  const response=await page.goto(base+'/os/Abyss.html',{waitUntil:'domcontentloaded'});
  assert.equal(response.status(),200);
  assert.ok(response.fromServiceWorker());
  await page.waitForFunction(()=>window.__ready);
  await inspect(theme,fallback);
  if(theme!=='abyss' && !fallback)assert.equal(await page.evaluate(()=>document.documentElement.dataset.scene),'ready');
}
try{
  await page.goto(base+'/entry-fixture.html');
  await page.evaluate(async()=>{
    await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await load('abyss');
  assert.deepEqual(requests,[]);
  if(failure==='offline'||failure==='disconnect'){
    // A deployment can serve a valid JS file from the wrong release. Reject
    // it on a cold visit, then recover on the next normal navigation.
    const key='/os/opening/vapor.mjs';
    stale='incomplete';
    const started=Date.now();
    assert.equal(await page.evaluate(async k=>(await fetch(k,{cache:'reload'})).status,key),503);
    assert.ok(Date.now()-started<7500,'do not wait for a stalled body to disconnect');
    stale=true;
    assert.equal(await page.evaluate(async k=>(await fetch(k)).status,key),503);
    await load('vapor',true);
    assert.equal(await page.evaluate(async k=>!!(await caches.match(k)),key),false);
    stale=false;
    await load('vapor');
    await waitForPageState(page,async k=>(await caches.match(k))?.ok,key);
    stale=true;
    const kept=await page.evaluate(async k=>{
      const old=await caches.match(k);
      const r=await fetch(k,{cache:'reload'});
      return r.status===200&&(await r.text())===(await old.text());
    },key);
    assert.ok(kept,'retain a verified cached module when the server sends another release');
    stale=false;
    requests.length=0;
    console.log('version mismatch rejected, recovered online and retained the matching cached module');
  }
  await load('gothic');
  // The opening is interactive before its CSS faces finish loading. A
  // warm-cache outage must follow the first paint and the corresponding
  // cache commits, without preloading fonts the visitor never used.
  await page.evaluate(async()=>{
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    await document.fonts.ready;
  });
  assert.ok(faces.size,'opening fonts were requested');
  // A Promise can satisfy waitForFunction before CacheStorage has
  // committed the new scene. Wait for the actual response bodies.
  await waitForPageState(page,async files=>(await Promise.all(files.map(async path=>{
    const copy=await caches.match('/'+path);
    return copy?.ok && (await copy.arrayBuffer()).byteLength>0;
  }))).every(Boolean),
    [scene,tools,'os/Abyss.html','os/abyss-bridge.js','os/abyss-scene.js',...faces]);
  assert.deepEqual([...new Set(requests)].sort(),[scene,tools]);
  // Use the same outage as the other WebKit cold-open checks. Repeated
  // mid-request socket resets can also reset WebKit's storage session,
  // invalidating the very preference and cache we want to observe.
  const port=srv.address().port;
  blocked=true;
  if(failure==='disconnect'){
    await new Promise(resolve=>{
      srv.close(resolve);
      srv.closeAllConnections();
    });
  }
  if(failure==='offline'){
    await context.setOffline(true);
    await page.waitForFunction(()=>!navigator.onLine);
  }
  await load('gothic');
  await load('christmas',true);
  await load('gothic');
  // The OS settings can change after the opening page has read its copy.
  // A mute action must not roll the other choices back to that snapshot.
  await page.evaluate(()=>{
    const k='warmth.intro.settings';
    localStorage.setItem(k,JSON.stringify({...JSON.parse(localStorage.getItem(k)),theme:'christmas',intro:'short',sound:true}));
  });
  await page.locator('#gateQuiet').click();
  await page.waitForFunction(()=>document.querySelector('#app').dataset.state==='intro');
  assert.deepEqual(await page.evaluate(()=>{
    const {theme,intro,sound}=JSON.parse(localStorage.getItem('warmth.intro.settings'));
    return {theme,intro,sound};
  }),{theme:'christmas',intro:'short',sound:false});
  blocked=false;
  if(failure==='disconnect'){
    await new Promise((resolve,reject)=>{
      srv.once('error',reject);
      srv.listen(port,'127.0.0.1',()=>{
        srv.off('error',reject);
        resolve();
      });
    });
  }
  if(failure==='offline'){
    await context.setOffline(false);
    await page.waitForFunction(()=>navigator.onLine);
  }
  await load('christmas');
  assert.ok(requests.includes('os/opening/christmas.mjs'),'the absent theme must load after reconnect');
  assert.deepEqual(errors,[]);
  assert.deepEqual(outbound,[]);
  console.log(failure,'Offline desktop loads the chosen scene twice, preserves an uncached preference and still accepts entry.');
}finally{
  await context.setOffline(false).catch(()=>{});
  await browser.close();
  srv.close();
}

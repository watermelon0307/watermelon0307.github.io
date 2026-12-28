// Exercise an actual service worker and the opening page, with real modules.
// Disable WebGL to isolate the module and document cache from GPU availability.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const requests=[],errors=[],outbound=[];
let blocked=false;
// WebKit's automation offline switch fails before FetchEvent dispatch,
// including for an in-memory service worker. Close the socket instead.
const failure=process.env.ENTRY_OUTAGE||(process.env.CHECK_WEBKIT==='1'?'disconnect':'offline');
assert.ok(['offline','disconnect','503'].includes(failure));
const {browser,context,page,base,srv}=await localBrowser(undefined,[],{
  serviceWorkers:'allow',persistentWebKit:true,
  serve(req,res,path){
    if(blocked){
      if(failure==='disconnect')req.socket.destroy();
      else {res.writeHead(503);res.end();}
      return true;
    }
    if(path==='entry-fixture.html'){
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
      res.end('<!doctype html><title>Opening cache fixture</title>');return true;
    }
    if(path.startsWith('os/opening/'))requests.push(path);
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
  await page.evaluate(t=>{
    sessionStorage.removeItem('warmth.intro.session');
    localStorage.setItem('warmth.intro.v3','1');
    localStorage.setItem('warmth.intro.settings',JSON.stringify({
      v:3,theme:t,intro:'full',quality:'low',sound:false,reduce:false
    }));
  },theme);
  const response=await page.goto(base+'/os/Abyss.html',{waitUntil:'domcontentloaded'});
  assert.equal(response.status(),200);
  assert.ok(response.fromServiceWorker());
  await page.waitForFunction(()=>window.__ready);
  await inspect(theme,fallback);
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
  await load('gothic');
  await page.waitForFunction(async files=>(await Promise.all(files.map(path=>caches.match('/'+path)))).every(r=>r?.ok),
    [scene,tools,'os/Abyss.html','os/abyss-bridge.js']);
  assert.deepEqual([...new Set(requests)].sort(),[scene,tools]);
  blocked=true;
  if(failure==='offline'){
    await context.setOffline(true);
    await page.waitForFunction(()=>!navigator.onLine);
  }
  await load('gothic');
  await load('christmas',true);
  await load('gothic');
  await page.locator('#gateQuiet').click();
  await page.waitForFunction(()=>document.querySelector('#app').dataset.state==='intro');
  blocked=false;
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

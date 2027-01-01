// Keep a single browser context alive but remove its last document.
// Use real Cache Storage, the production service worker and the public
// pack / stage APIs. No microphone, model, inference or CDN is involved.
import assert from 'node:assert/strict';
import {localBrowser,goOffline} from './browser-fixture.mjs';

const errors=[],outside=[];
const {browser,context,page,base,srv}=await localBrowser(undefined,[],{
  serviceWorkers:'allow',
  serve(req,res,path) {
    if(path==='local-packs.html'){
      res.writeHead(200,{'content-type':'text/html;charset=utf-8'})
        .end('<!DOCTYPE html><meta charset="utf-8"><title>Device pack fixture</title>');
      return true;
    }
    if(path==='sample/profile.json'){
      res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify(profile));
      return true;
    }
    if(path.startsWith('sample/')&&Object.hasOwn(payloads,path.slice(7))){
      res.writeHead(200,{'content-type':'application/octet-stream'}).end(payloads[path.slice(7)]);
      return true;
    }
    return false;
  }
});
const url=base+'/local-packs.html';
// Just local byte markers. The stage downloader can verify/cache them
// without loading a renderer, model SDK, image decoder or audio source.
const payloads={'map.json':'{}','sample.moc3':'fixture','art/tile.webp':'asset','poster.webp':'poster'};
const profile={name:'測試 · そら',version:'a',model:'map.json',moc:{path:'sample.moc3'},
  textures:{default:'std',tiers:{std:{files:['art/tile.webp']}}},
  files:Object.entries(payloads).map(([path,s])=>({path,bytes:s.length}))};
const bytes=new TextEncoder().encode(JSON.stringify(profile)).length+
  profile.files.reduce((n,row)=>n+row.bytes,0);
// WebKit exposes local new Response(blob) reads as blob: requests.
context.on('request',r=>{
  const {origin}=new URL(r.url());
  if(origin!==base)outside.push(origin);
});
function observe(p){p.on('pageerror',e=>errors.push(e.message));}
async function load(p) {
  await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await p.addScriptTag({url:base+'/os/l2d.js'});
  await p.evaluate(async()=>{
    window.voice=await import('/os/call-pack.mjs');
    window.stage={type:'live2d',model:'./sample/test.json'};
  });
}
async function inspect(p,expected){
  const data=await p.evaluate(async()=>{
    const portrait=await YWLive2D.profile(stage).catch(()=>null);
    if(portrait)await YWLive2D.preload(stage);
    const stores=await caches.keys(),matches=[];
    for(const name of stores){
      const c=await caches.open(name);
      const count=(await c.keys()).filter(r=>new URL(r.url).pathname.startsWith('/sample/')).length;
      if(count)matches.push(count);
    }
    return {
      portrait,matches,bytes:(await YWLive2D.cache.usage(stage)).bytes,
      packs:await Promise.all([voice,voice.turnPack,voice.widePack,voice.soundPack].map(async pack=>[
        await pack.installed(),await pack.limited()
      ]))
    };
  });
  assert.deepEqual(data,expected?{portrait:profile,matches:[5],bytes,packs:[[true,false],[true,true],[true,false],[true,true]]}:
    {portrait:null,matches:[],bytes:0,packs:Array(4).fill([false,false])});
}
try{
  observe(page);
  await page.goto(url);
  await page.evaluate(async()=>{
    await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await page.reload();
  await load(page);
  const stats=await page.evaluate(async()=>{
    // Pretend a local worker completed its checks. Only the public
    // status keys and a few bytes are needed for this lifetime test.
    const RealWorker=window.Worker;
    try{
      window.Worker=class {
        async postMessage(m){
          if(!m.install)throw Error('unexpected worker operation');
          const f=m.turn?voice.turnFiles:m.wide?voice.wideFiles:m.sound?voice.soundFiles:voice;
          const cache=await caches.open(f.cacheName);
          for(const part of f.parts)await cache.put(f.key(part.name),new Response(part.name));
          this.onmessage({data:{ready:true,slow:!!(m.turn||m.sound)}});
        }
        terminate(){}
      };
      const signal=new AbortController().signal;
      for(const pack of [voice,voice.turnPack,voice.widePack,voice.soundPack])await pack.install(signal);
      await YWLive2D.preload(stage);
      return await YWLive2D.cache.usage(stage);
    } finally {window.Worker=RealWorker;}
  });
  assert.equal(stats.backend,'cache');
  assert.equal(stats.bytes,bytes);
  assert.equal(stats.files,5);
  await goOffline({page,context,srv});
  await inspect(page,true);
  await page.close();
  const fresh=await context.newPage();
  observe(fresh);
  await fresh.goto(url);
  await load(fresh);
  await inspect(fresh,true);
  await fresh.evaluate(async()=>{
    for(const pack of [voice,voice.turnPack,voice.widePack,voice.soundPack])await pack.remove();
    await YWLive2D.cache.clear(stage);
  });
  await fresh.reload();
  await load(fresh);
  await inspect(fresh,false);
  assert.deepEqual(errors,[]);
  assert.deepEqual(outside,[]);
  console.log('✓ 離線重開保留四種語音包狀態與角色設定，主動移除後不復活');
}finally{await browser.close();srv.close();}

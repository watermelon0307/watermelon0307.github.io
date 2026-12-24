// Two local colour swatches, persisted in the real album. No fixtures in the live app.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

export const files=['os/travel/from-wander.mjs','os/album-store.js'];
async function open(page){
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  await page.evaluate(()=>{if(WarmthOS.depth)WarmthOS.home();});
  await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving'));
  await page.evaluate(()=>WarmthOS.nav('Travel.html'));
  const owner=await page.locator('.wos-win.top.ready[data-page="Travel"] iframe').elementHandle({timeout:30000});
  const frame=await owner.contentFrame();
  await frame.waitForSelector('#tv-stage.on',{state:'attached',timeout:30000});
  await frame.evaluate(async()=>{
    const {keep}=await import('./travel/from-wander.mjs');
    await import('./album-store.js');
    await WarmthAlbum.all();
    window.recordPage=day=>{
      const canvas=document.createElement('canvas'),g=canvas.getContext('2d');
      canvas.width=canvas.height=18;
      g.fillStyle=day?'#d93':'#359';g.fillRect(0,0,18,18);
      return keep({id:'port',name:'海灣',country:'日本',lat:33,lng:132},new Date(2028,4,2+day,11).getTime(),[
        {who:{id:'offline_walker',name:'澈'},diary:'河岸日記',events:[{h:12,place:'岸邊',text:'雲影'+day,photo:canvas.toDataURL('image/jpeg')}]}
      ]);
    };
  });
  return frame;
}
async function read(frame){
  return frame.evaluate(async()=>{
    const s=JSON.parse(localStorage.getItem('warmth.travel.v1'));
    const out=[];
    for(const t of s.trips.filter(t=>t.cid==='offline_walker')){
      const {photo,text}=t.stops[0],id=photo?.id;
      const blob=id&&await WarmthAlbum.fullBlob(id);
      if(!blob?.size)throw Error('Missing original photo');
      out.push({id,text,digest:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())))});
    }
    return out;
  });
}
let first;
export async function prepare(page){
  const frame=await open(page);
  assert.deepEqual(await frame.evaluate(()=>recordPage(0)),{added:1,missed:0});
  first=await read(frame);
  assert.equal(first.length,1);
  assert.equal(first[0].text,'雲影0');
}
export async function rollback(page){
  const frame=await open(page);
  assert.deepEqual(await read(frame),first);
  assert.deepEqual(await frame.evaluate(()=>recordPage(0)),{added:0,missed:0});
}
// Exercise the installed Chromium worker. Interrupt each app file's first
// cache read while the browser and the server are offline. Never supply a
// replacement response from the fixture.
async function interruptedOpen(page){
  // A failed installation can still appear first in serviceWorkers().
  // Ask the controller of this page which worker actually receives requests.
  const workers=page.context().serviceWorkers().filter(w=>new URL(w.url()).pathname==='/sw.js');
  const token='test-trip-reader-'+Date.now();
  await Promise.all(workers.map((w,i)=>w.evaluate(({i,token})=>{
    function respond(event){
      if(event.data!==token)return;
      self.removeEventListener('message',respond);
      event.ports[0].postMessage(i);
    }
    self.addEventListener('message',respond);
  },{i,token}).catch(()=>{})));
  const index=await page.evaluate(token=>new Promise((resolve,reject)=>{
    const c=new MessageChannel();
    const timer=setTimeout(()=>reject(Error('No active trip reader')),5000);
    c.port1.onmessage=e=>{clearTimeout(timer);c.port1.close();resolve(e.data);};
    navigator.serviceWorker.controller.postMessage(token,[c.port2]);
  }),token);
  console.log('Travel worker',index+1,'of',workers.length);
  const worker=workers[index];
  assert(worker,'A running service worker must own this profile');
  const version=await page.locator('meta[name=yw-build]').getAttribute('content');
  await worker.evaluate(({paths,version})=>{
    if(typeof VERSION==='undefined'||VERSION!==version)throw Error('Wrong active worker');
    const expected=new Set(paths.map(p=>new URL(p,self.registration.scope).href));
    const read=Cache.prototype.match,reopen=CacheStorage.prototype.match;
    const dropped=[],named=[];
    Cache.prototype.match=async function(key,...args){
      const url=typeof key==='string'?key:key.url;
      if(expected.delete(url)){
        dropped.push(url);
        throw new DOMException('Interrupted cache lookup','AbortError');
      }
      return read.call(this,key,...args);
    };
    CacheStorage.prototype.match=function(key,options){
      const url=typeof key==='string'?key:key.url;
      if(dropped.includes(url))named.push([url,options?.cacheName]);
      return reopen.call(this,key,options);
    };
    self.endTripRead=()=>{
      Cache.prototype.match=read;
      CacheStorage.prototype.match=reopen;
      delete self.endTripRead;
      return {dropped,named};
    };
  },{paths:files,version});
  let frame,observed;
  try{
    // Explicit fetches still reach the worker when a renderer has a warm
    // module map. Require complete responses for both app dependencies.
    await page.evaluate(async paths=>{
      for(const path of paths){
        const r=await fetch('/'+path,{cache:'reload'});
        if(!r.ok||!(await r.arrayBuffer()).byteLength)throw Error('Empty '+path);
      }
    },files);
    frame=await open(page);
  }finally{observed=await worker.evaluate(()=>self.endTripRead());}
  const expected=files.map(file=>new URL('/'+file,page.url()).href).sort();
  assert.deepEqual(observed.dropped.sort(),expected);
  assert.deepEqual(observed.named.sort(),expected.map(url=>[url,'yw-shell-'+version]));
  console.log('✓ 轉存與相簿程式各中斷一次，從當前版本精確重讀各一次');
  return frame;
}
export async function verify(page,reopen){
  const frame=process.env.OFFLINE_TRIPS_RECHECK==='1'?await interruptedOpen(page):await open(page);
  assert.equal(await frame.evaluate(()=>navigator.onLine),false);
  for(const file of files){
    const local=await readFile(new URL('../../'+file,import.meta.url));
    const cached=await page.evaluate(async name=>{
      const r=await fetch('/'+name);
      return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await r.arrayBuffer())));
    },file);
    assert.deepEqual(cached,[...createHash('sha256').update(local).digest()],file);
  }
  assert.deepEqual(await read(frame),first);
  assert.deepEqual(await frame.evaluate(()=>recordPage(1)),{added:1,missed:0});
  const rows=await read(frame);
  assert.equal(rows.length,2);
  assert.equal(rows[1].text,'雲影1');
  assert.notDeepEqual(rows[0].digest,rows[1].digest);
  await reopen();
  const fresh=await open(page);
  assert.deepEqual(await read(fresh),rows);
  assert.deepEqual(await fresh.evaluate(()=>recordPage(1)),{added:0,missed:0});
  assert.deepEqual(await read(fresh),rows);
  return {checked:rows.length};
}

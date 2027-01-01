// Real same-origin Cache Storage and IndexedDB. Only test profile text is
// downloaded. Synthetic index sizes exercise the cap without large files.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,context,page,base,srv}=await localBrowser();
const errors=[],summary={};
try {
  page.on('pageerror',err=>errors.push(err.message));
  await page.route(base+'/__cache.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><main></main>'}));
  for(const backend of ['cache','idb','denied','none']){
    await page.goto(base+'/__cache.html');
    await page.evaluate(kind=>{
      localStorage.removeItem('warmth.l2d.cache');
      if(kind==='denied')Object.defineProperty(window,'caches',{get(){throw new DOMException('blocked','SecurityError');}});
      else if(kind!=='cache') Object.defineProperty(window,'caches',{value:undefined});
      if(kind==='none') Object.defineProperty(window,'indexedDB',{value:undefined});
      window.network={reads:0,online:true};
      window.fetch=async url=>{
        if (!network.online) throw new TypeError('offline');
        network.reads++;
        return Response.json({name:'晨雪🌙'+new URL(url,location.href).pathname});
      };
    },backend);
    await page.addScriptTag({url:base+'/os/l2d.js'});
    const stats=await page.evaluate(async()=>{
      const L=YWLive2D, stage=i=>({type:'live2d',model:'./sample-'+i+'/test.json'});
      const one=stage(1),two=stage(2);
      const accessed=await Promise.all([L.profile(one),L.profile(two),L.profile(one)]);
      const first=await L.cache.usage();
      const reads=network.reads;
      const actualBytes=new TextEncoder().encode(JSON.stringify({name:accessed[0].name})+JSON.stringify({name:accessed[1].name})).byteLength;
      if(first.backend!=='none' && first.bytes!==actualBytes)throw Error('incorrect UTF-8 profile size in '+first.backend);
      await L.cache.clear(one);
      const remaining=await L.cache.usage();
      // A new in-memory owner cannot reuse a reference from the first one.
      document.dispatchEvent(new Event('yw:owner-leaving'));
      network.online=false;
      const offline=await L.profile(two).then(p=>p.name===accessed[1].name && p.name.startsWith('晨雪🌙'),()=>false);
      const cleared=await L.profile(one).then(()=>true,()=>false);
      network.online=true;
      await L.cache.clear();
      const last=await L.cache.usage();
      return {backend:first.backend,files:[first.files,remaining.files,last.files],reads,isolated:accessed[0]!==accessed[2],
        offline,cleared,maxFiles:first.maxFiles,maxBytes:first.maxBytes};
    });
    assert.deepEqual(stats,{backend:backend==='denied'?'idb':backend,files:backend==='none'?[0,0,0]:[2,1,0],reads:2,isolated:true,
      offline:backend!=='none',cleared:false,maxFiles:1024,maxBytes:128*1024*1024});
    summary[backend]=stats;
    if(backend==='idb'){
      const result=await page.evaluate(async()=>{
        const cache=YWLive2D._store, url=location.origin+'/sample-3/asset.bin';
        const sample=new Blob([Uint8Array.of(0,1,125,255)],{type:'application/octet-stream'});
        const proto=IDBObjectStore.prototype, original=proto.put;
        let quotaWrites=0, formats=[];
        try {
          proto.put=function(){
            quotaWrites++;
            throw new DOMException('full','QuotaExceededError');
          };
          const refused=await cache.put(url,sample);
          const afterQuota=await YWLive2D.cache.usage();
          // Use this browser's native implementation, including WebKit's
          // asynchronous failure or Chromium's legacy Blob representation.
          proto.put=original;
          const normal=await cache.put(url,sample);
          const native=await cache.get(url);
          await cache.del([url]);
          proto.put=function(value,key){
            formats.push(value instanceof Blob?'blob':value.format);
            if(value instanceof Blob)throw new DOMException('unsupported','DataCloneError');
            return original.call(this,value,key);
          };
          const saved=await cache.put(url,sample);
          const loaded=await cache.get(url);
          proto.put=original;
          // A partial record is a miss. Don't pass corrupted bytes on to a decoder.
          await new Promise((resolve,reject)=>{
            const open=indexedDB.open('warmth-l2d');
            open.onsuccess=()=>{
              const db=open.result,tx=db.transaction('files','readwrite');
              tx.oncomplete=()=>{db.close();resolve();};
              tx.onabort=()=>reject(tx.error);
              tx.objectStore('files').put({format:'buffer-v1',bytes:new ArrayBuffer(3),size:4,type:sample.type},url);
            };
            open.onerror=()=>reject(open.error);
          });
          const invalid=await cache.get(url);
          const bytes=async b=>Array.from(new Uint8Array(await b.arrayBuffer()));
          return {quotaWrites,refused,count:afterQuota.files,normal,native:await bytes(native),
            saved,bytes:await bytes(loaded),type:loaded.type,invalid,formats};
        }finally{proto.put=original;await cache.del([url]);}
      });
      const {formats,...stored}=result;
      assert.deepEqual(formats.at(-1),'buffer-v1');
      assert.deepEqual(stored,{quotaWrites:1,refused:false,count:0,normal:true,native:[0,1,125,255],
        saved:true,bytes:[0,1,125,255],type:'application/octet-stream',invalid:null});
      summary.binary=result;
    }
    if(backend==='cache'){
      const cap=await page.evaluate(async()=>{
        const L=YWLive2D,stage=i=>({type:'live2d',model:'./limit-'+i+'/test.json'});
        const key='warmth.l2d.cache';
        const set=x=>localStorage.setItem(key,JSON.stringify(x));
        const before={old:{b:128*1024*1024,g:'previous'}};
        set(before);
        const first=await L.profile(stage('a'));
        const bytes=(await L.cache.usage()).files,keptBytes=localStorage.getItem(key)===JSON.stringify(before);
        const files=Object.fromEntries(Array.from({length:1024},(_,i)=>['old'+i,{b:1,g:'previous'}]));
        set(files);
        const second=await L.profile(stage('b'));
        const count=(await L.cache.usage()).files,keptFiles=localStorage.getItem(key)===JSON.stringify(files);
        set({});
        const put=Cache.prototype.put;
        Cache.prototype.put=async()=>{throw new DOMException('full','QuotaExceededError');};
        const third=await L.profile(stage('c'));
        const failed=(await L.cache.usage()).files;
        Cache.prototype.put=put;
        await L.profile(stage('d'));
        const recovered=(await L.cache.usage()).files;
        await L.cache.clear();
        return {bytes,count,keptBytes,keptFiles,failed,recovered,renderable:[first,second,third].every(p=>!!p.name)};
      });
      assert.deepEqual(cap,{bytes:0,count:0,keptBytes:true,keptFiles:true,failed:0,recovered:1,renderable:true});
      summary.limits=cap;
    }
  }
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify(summary));
  if(process.env.L2D_CACHE_REPORT)writeFileSync(process.env.L2D_CACHE_REPORT,JSON.stringify(summary,null,2)+'\n');
}finally{await context.close();await browser.close();srv.close();}

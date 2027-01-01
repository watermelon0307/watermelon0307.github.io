// Scope and account-free lifetime tests for downloaded copies only.
// The example models are opaque text markers, never rendered.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,context,base,srv}=await localBrowser(undefined,[],{serve(req,res,path){
  if(path==='storage.html'){
    res.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><title>Stage cache</title>');
    return true;
  }
}});
const errors=[];
async function host(backend){
  const p=await context.newPage();
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base+'/storage.html');
  await p.evaluate(kind=>{
    if(kind==='idb')Object.defineProperty(window,'caches',{value:undefined});
    window.indexKey='warmth.l2d.cache';
    window.stage=path=>({type:'live2d',model:location.origin+path+'map.json'});
    window.main=stage('/model/');
    window.sub=stage('/model/child/');
    window.one=stage('/sibling/');
    window.spec={version:'1',model:'map.json',moc:{path:'shape.moc3'},files:[
      {path:'map.json',bytes:2},{path:'shape.moc3',bytes:1},{path:'art/texture.webp',bytes:3}
    ],textures:{default:'std',tiers:{std:{files:['art/texture.webp']}}}};
    window.offline=false;
    window.fetch=async path=>{
      if(offline)throw Error('offline');
      const file=new URL(path).pathname.split('/').at(-1);
      if(file==='profile.json')return Response.json(spec);
      if(file==='map.json')return new Response('{}');
      if(file==='shape.moc3')return new Response('m');
      if(file==='texture.webp')return new Response('abc');
      throw Error('unexpected file');
    };
  },backend);
  await p.addScriptTag({url:base+'/os/l2d.js'});
  await p.evaluate(()=>{
    window.L=YWLive2D;
    window.count=async s=>(await L.cache.usage(s)).files;
    window.totals=async()=>Promise.all([count(main),count(sub),count(one),count()]);
  });
  return p;
}
try{
  for(const kind of ['cache','idb']){
    const a=await host(kind);
    const initial=await a.evaluate(async()=>{
      localStorage.removeItem(indexKey);
      for(const s of [main,sub,one])await L.preload(s);
      return [await totals(),await L.cache.usage()];
    });
    assert.equal(initial[1].backend,kind);
    assert.deepEqual(initial[0],[4,4,4,12],kind+' counts each file once');
    const unchanged=await a.evaluate(async()=>{
      const failed=[];
      for(const invalid of [{},false,null,{type:'live2d'},{type:'live2d',model:'  '},{type:'live2d',model:'http://['},{type:'live2d',model:'data:,'}]) {
        failed.push(await L.cache.clear(invalid).then(()=>false,()=>true));
      }
      return [failed,await totals()];
    });
    assert.deepEqual(unchanged,[Array(7).fill(true),[4,4,4,12]]);
    const cost=await a.evaluate(async kind=>{
      const proto=kind==='cache'?Cache.prototype:IDBObjectStore.prototype;
      const method=kind==='cache'?'match':'get';
      const read=proto[method];
      let n=0;
      proto[method]=function(...args){n++;return read.apply(this,args);};
      try{
        const summary=await L.cache.usage();
        const first=(await L.cache.usage(main)).bytes;
        await L.cache.clear(main);
        return [summary.bytes===3*first,n];
      }finally{proto[method]=read;}
    },kind);
    assert.deepEqual(cost,[true,0],'indexed counts and clear do not read model bodies');
    assert.deepEqual(await a.evaluate(()=>window.totals()),[0,4,4,8]);
    await a.evaluate(async()=>{
      await L.preload(main);
      await L.cache.usage();
      localStorage.removeItem(indexKey);
    });
    // The sole index is gone. Rebuild ownership from actual cached keys
    // in another window, without a remote request or a forced reload.
    const b=await host(kind);
    const restore=await b.evaluate(async()=>{
      window.offline=true;
      const n=await totals();
      const ok=await L.cache.has(sub);
      await L.cache.clear(main);
      await L.preload(sub);
      return [n,ok,await totals(),(await L.cache.usage()).bytes];
    });
    assert.deepEqual(restore,[[4,4,4,12],true,[0,4,4,8],initial[1].bytes*2/3]);
    const presence=await b.evaluate(async()=>{
      const file=location.origin+'/model/child/shape.moc3?v=1';
      const dir=location.origin+'/model/child/';
      await L._store.put(file,'oops',dir);
      const damaged=await L.cache.has(sub);
      await L._store.put(file,'m',dir);
      const valid=await L.cache.has(sub);
      if(window.caches)await (await caches.open('warmth-l2d-v1')).delete(file);
      else await new Promise((ok,fail)=>{
        const rq=indexedDB.open('warmth-l2d');
        rq.onerror=()=>fail(rq.error);
        rq.onsuccess=()=>{
          const tx=rq.result.transaction('files','readwrite');
          tx.objectStore('files').delete(file);
          tx.oncomplete=()=>{rq.result.close();ok();};
          tx.onabort=()=>fail(tx.error);
        };
      });
      const gone=await L.cache.has(sub);
      return [damaged,valid,gone,await totals()];
    });
    assert.deepEqual(presence,[false,true,false,[0,3,4,7]]);
    const finish=await b.evaluate(async()=>{
      const flag=location.origin+'/sibling/shape.moc3?v=1';
      const original=window.caches&&Cache.prototype.delete;
      let rejected=true;
      if(original){
        Cache.prototype.delete=function(x,...rest){
          return String(x)===flag?Promise.reject(new Error('denied')):original.call(this,x,...rest);
        };
        try {rejected=await L.cache.clear(one).then(()=>false,()=>true);}
        finally {Cache.prototype.delete=original;}
      }
      await L.cache.clear();
      return [rejected,await totals()];
    });
    assert.deepEqual(finish,[true,[0,0,0,0]]);
    await a.close();await b.close();
    console.log('✓',kind,'快取數量、巢狀角色隔離、索引遺失還原、實際檔案驗證與清理重試');
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();srv.close();}

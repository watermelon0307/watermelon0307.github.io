import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {localBrowser} from '../check/browser-fixture.mjs';
import {createHash} from 'node:crypto';
import * as m from '../../os/quill/reel-model.mjs';
// Optional real prior checkout alongside the current editor on the same
// loopback origin. Only these three static modules are exposed.
const legacy=process.env.CUT_LEGACY_ROOT;
const modules=['os/shared/uuid.mjs','os/quill/reel-store.mjs','os/quill/reel-model.mjs'];
const {base,browser,page:a,srv,context}=await localBrowser({width:380,height:700},[],{serve:async(_req,res,path,type)=>{
  if(legacy&&path.startsWith('legacy/')&&modules.includes(path.slice(7))){
    res.writeHead(200,{'content-type':type}).end(await readFile(join(legacy,path.slice(7))));
    return true;
  }
  if(path==='cuts.html'){res.writeHead(200,{'content-type':'text/html'}).end('<title>cut store</title>');return true;}
}});
const hash=createHash('sha256').update('temporary bytes').digest('hex');
const media={kind:'photo',hash,ticks:m.limit,bytes:15};
const doc=m.edit(m.create('小站'),'add',0,m.frame(media));
try{
  const b=await context.newPage();
  async function boot(p){
    await p.goto(base+'/cuts.html');
    await p.evaluate(async()=>{
      const {library}=await import('/os/quill/reel-store.mjs');
      window.active=true;window.write=true;
      const profile=owner=>library({owner,live:()=>window.active,writable:()=>window.write});
      window.cuts=profile('owner-one');
      window.another=profile('owner-two');
      window.attempt=async promise=>promise.catch(e=>e.message);
    });
  }
  await Promise.all([boot(a),boot(b)]);
  const first=await a.evaluate(d=>cuts.save(null,d,{media:d.clips[0].media,file:new Blob(['temporary bytes'])}),doc);
  assert.equal(first.bytes,15);assert.deepEqual(first.ready,[hash]);
  assert.equal(await b.evaluate(async row=>(await cuts.read(row,row.doc.clips[0].media)).text(),first),'temporary bytes');
  const fork=async(p,title)=>p.evaluate(({row,title})=>attempt(cuts.save(row,{...row.doc,title})),{row:first,title});
  const writes=await Promise.all([fork(a,'A'),fork(b,'B')]);
  assert.equal(writes.filter(x=>x==='CUT_STALE').length,1);
  const saved=writes.find(v=>v?.rev===2);
  assert.deepEqual(await b.evaluate(()=>cuts.list()),[saved]);
  const cannot=await a.evaluate(async row=>{
    const m=row.doc.clips[0].media;
    const results=[(await another.list()).length,await attempt(another.read(row,m)),await attempt(another.save(row,null))];
    write=false;
    results.push(await attempt(cuts.save(row,null)));
    write=true;active=false;
    results.push(await attempt(cuts.read(row,m)));
    active=true;
    const stop=new AbortController(),pending=cuts.save(row,null,null,stop.signal);
    stop.abort();results.push(await attempt(pending));
    return results;
  },saved);
  assert.deepEqual(cannot,[0,'CUT_STALE','CUT_STALE','CUT_BUSY','CUT_SCOPE','CUT_SCOPE']);
  await boot(a);
  const [restored]=await a.evaluate(()=>cuts.list());
  assert.deepEqual(restored,saved);
  const copy=await a.evaluate(row=>cuts.save(null,row.doc),saved);
  assert.equal(copy.bytes,0);
  assert.equal(await a.evaluate(row=>attempt(cuts.read(row,row.doc.clips[0].media)),copy),'CUT_MISSING');
  const more=await a.evaluate(async row=>{
    const {edit}=await import('/os/quill/reel-model.mjs');
    const next=await cuts.save(row,edit(row.doc,'copy',0));
    return cuts.save(next,edit(next.doc,'remove',1));
  },saved);
  assert.equal(more.bytes,15);
  // A v1 installation must still be able to enumerate all of its own
  // projects. Use its exact key range while the other tab mixes layers.
  const older=()=>a.evaluate(()=>new Promise((resolve,reject)=>{
    const r=indexedDB.open('warmth.local.studio.cuts.v1');
    r.onsuccess=()=>{
      const db=r.result,key='owner-one';
      const q=db.transaction('cuts').objectStore('cuts').getAll(IDBKeyRange.bound([key],[key,[]]));
      q.onsuccess=()=>{db.close();resolve(q.result.map(item=>[item.id,item.doc.format]));};
      q.onerror=reject;
    };
    r.onerror=reject;
  }));
  assert.equal((await older()).length,2);
  const audio={kind:'audio',hash:createHash('sha256').update('tone').digest('hex'),ticks:13,bytes:4};
  const two=m.addSound(more.doc,audio,4);
  // WebKit can reject a Blob put. No project update may be waiting
  // behind it. Losing write access at the successful source callback must
  // roll the whole transition back, including the source itself.
  const loss=await a.evaluate(async({row,doc,media})=>{
    const store=IDBObjectStore.prototype,put=store.put,del=store.delete;
    let pending=false,queued=false;
    try{
      store.put=function(...args){
        queued||=pending;
        const request=put.apply(this,args);
        if(this.name==='sources'){
          pending=true;
          request.addEventListener('error',()=>{pending=false;});
          request.addEventListener('success',()=>{pending=false;window.write=false;});
        }
        return request;
      };
      store.delete=function(...args){queued||=pending;return del.apply(this,args);};
      const result=await attempt(cuts.save(row,doc,{media,file:new Blob(['tone'])}));
      return {result,queued};
    }finally{window.write=true;store.put=put;store.delete=del;}
  },{row:more,doc:two,media:audio});
  assert.deepEqual(loss,{result:'CUT_BUSY',queued:false});
  assert.deepEqual(await b.evaluate(row=>cuts.confirm(row),more),more);
  assert.equal((await older()).length,2);
  const updated=await b.evaluate(({row,doc,media})=>cuts.save(row,doc,{media,file:new Blob(['tone'])}),
    {row:more,doc:two,media:audio});
  assert.equal(updated.rev,more.rev+1);
  assert.deepEqual(await older(),[[copy.id,m.format]]);
  if(legacy){
    const prior=await b.evaluate(async row=>{
      const {library}=await import('/legacy/os/quill/reel-store.mjs');
      const {format,layerFormat}=await import('/legacy/os/quill/reel-model.mjs');
      window.oldCuts=library({owner:'owner-one',live:()=>true,writable:()=>true});
      return [format,!!layerFormat,await oldCuts.list(),await attempt(oldCuts.save(row,row.doc)),
        await attempt(oldCuts.save(row,null)),await attempt(oldCuts.read(row,row.doc.clips[0].media))];
    },more);
    assert.deepEqual(prior,[m.format,false,[copy],'CUT_STALE','CUT_STALE','CUT_STALE']);
  }
  assert.equal(await a.evaluate(row=>attempt(cuts.save(row,row.doc)),more),'CUT_STALE');
  assert.equal(await a.evaluate(row=>attempt(cuts.read(row,row.doc.clips[0].media)),more),'CUT_STALE');
  await boot(a);
  assert.equal((await a.evaluate(()=>cuts.list())).length,2);
  assert.deepEqual(await a.evaluate(()=>another.list()),[]);
  assert.equal(await a.evaluate(row=>attempt(another.read(row,row.doc.layers[0].media)),updated),'CUT_STALE');
  assert.equal(await a.evaluate(row=>cuts.read(row,row.doc.layers[0].media).then(blob=>blob.text()),updated),'tone');
  assert.equal(await a.evaluate(row=>cuts.read(row,row.doc.clips[0].media).then(blob=>blob.text()),updated),'temporary bytes');
  const restoredV1=await a.evaluate(({row,doc})=>cuts.save(row,doc),{row:updated,doc:m.editSound(two,'delete',0)});
  if(legacy){
    const previous=await b.evaluate(async row=>{
      const found=(await oldCuts.list()).find(item=>item.id===row.id);
      return [found,await (await oldCuts.read(found,row.doc.clips[0].media)).text()];
    },restoredV1);
    assert.deepEqual(previous,[restoredV1,'temporary bytes']);
    console.log('The legacy reader cannot overwrite a multitrack cut and can reopen it after the last sound is removed.');
  }
  assert.equal(restoredV1.id,more.id);
  assert.deepEqual(restoredV1.doc,more.doc);
  assert.deepEqual(restoredV1.ready,more.ready);
  assert.equal((await older()).length,2);
  assert.equal(await b.evaluate(row=>attempt(cuts.save(row,null)),updated),'CUT_STALE');
  await b.evaluate(row=>cuts.save(row,null),restoredV1);
  assert.deepEqual(await a.evaluate(()=>cuts.list()),[copy]);
  assert.equal(await a.evaluate(()=>new Promise((resolve,reject)=>{
    const r=indexedDB.open('warmth.local.studio.cuts.v1');
    r.onsuccess=()=>{
      const db=r.result;
      const q=db.transaction('sources').objectStore('sources').count();
      q.onsuccess=()=>{db.close();resolve(q.result);};
      q.onerror=reject;
    };
    r.onerror=reject;
  })),0);
  const max=await a.evaluate(async doc=>{for(let i=0;i<11;i++)await cuts.save(null,doc);
    return attempt(cuts.save(null,(await cuts.list())[0].doc));},two);
  assert.equal(max,'CUT_COUNT');
  console.log('Real IndexedDB: two tabs, two profiles, lost write permission, cancellation, restart, reference counts and limits passed.');
}finally{await browser.close();srv.close();}

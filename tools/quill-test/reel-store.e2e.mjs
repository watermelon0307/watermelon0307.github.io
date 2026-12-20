import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
import {createHash} from 'node:crypto';
import * as m from '../../os/quill/reel-model.mjs';
const {base,browser,page:a,srv,context}=await localBrowser({width:380,height:700},[],{serve:(_req,res,path)=>{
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
  await b.evaluate(row=>cuts.save(row,null),more);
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
  const max=await a.evaluate(async()=>{for(let i=0;i<11;i++)await cuts.save(null,(await cuts.list())[0].doc);
    return attempt(cuts.save(null,(await cuts.list())[0].doc));});
  assert.equal(max,'CUT_COUNT');
  console.log('Real IndexedDB: two tabs, two profiles, lost write permission, cancellation, restart, reference counts and limits passed.');
}finally{await browser.close();srv.close();}

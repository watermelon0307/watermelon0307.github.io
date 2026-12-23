// Two independent tabs share a real album, lock manager and local trip store.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const path='/os/wander-storage-fixture.html';
const serve=(req,res)=>{
  if(req.url!==path)return false;
  res.writeHead(200,{'content-type':'text/html; charset=utf-8'}).end(
    '<!doctype html><html><head><script src="album-store.js"></script></head><body></body></html>');
  return true;
};
const {context,browser,page,base,srv}=await localBrowser({width:390,height:844},[],{serve});
try{
  const other=await context.newPage();
  const open=async p=>{
    await p.goto(base+path);
    await p.evaluate(async()=>{
      if(!navigator.locks?.request)throw Error('Web Locks unavailable');
      const {keep}=await import('./travel/from-wander.mjs');
      await WarmthAlbum.all();
      const canvas=document.createElement('canvas'),g=canvas.getContext('2d');
      canvas.width=canvas.height=16;
      g.fillStyle='#5aa';g.fillRect(0,0,16,16);
      const photo=canvas.toDataURL('image/jpeg');
      const city={id:'bay',name:'海灣',country:'日本',lat:33,lng:132};
      const day=new Date(2028,4,2,11).getTime();
      window.storeDay=(i,allow=()=>true)=>keep(city,day+i*86400000,[
        {who:{name:'澈',id:'one'},diary:'海邊',events:[{h:12,place:'港口',text:'晴天',photo}]}
      ],allow);
    });
  };
  await Promise.all([open(page),open(other)]);
  const results=await Promise.all([page,other].map(p=>p.evaluate(()=>window.storeDay(0))));
  assert.deepEqual(results.map(r=>r.added).sort(),[0,1]);
  assert.equal(results.reduce((sum,r)=>sum+r.missed,0),0);
  await open(page);
  const total=()=>page.evaluate(async()=>{
    const trips=JSON.parse(localStorage.getItem('warmth.travel.v1')).trips;
    const all=await WarmthAlbum.all();
    return {trips:trips.length,photos:all.length,linked:trips.every(t=>all.some(p=>p.id===t.stops[0].photo?.id))};
  });
  assert.deepEqual(await total(),{trips:1,photos:1,linked:true});
  // Lose the grant between decoding the picture and the transaction.
  const denied=await page.evaluate(async()=>{
    let allowed=true;
    const add=WarmthAlbum.add;
    WarmthAlbum.add=(...args)=>{const job=add(...args);allowed=false;return job;};
    try{await window.storeDay(1,()=>allowed);return '';}
    catch(e){return e.message;}
    finally{WarmthAlbum.add=add;}
  });
  assert.equal(denied,'profile_changed');
  await open(page);
  assert.deepEqual(await total(),{trips:1,photos:1,linked:true});
  // The photo can commit even when the trip text no longer fits.
  const space=await page.evaluate(async()=>{
    const set=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(k==='warmth.travel.v1')throw new DOMException('full','QuotaExceededError');
      set.call(this,k,v);
    };
    try{await storeDay(1);return '';}
    catch(e){return e.why;}
    finally{Storage.prototype.setItem=set;}
  });
  assert.equal(space,'space');
  await open(page);
  assert.deepEqual(await total(),{trips:1,photos:2,linked:true});
  assert.deepEqual(await page.evaluate(()=>storeDay(1)),{added:1,missed:0});
  await open(page);
  assert.deepEqual(await total(),{trips:2,photos:2,linked:true});
  console.log('✓ Two tabs, one album write, revoked decode, real quota recovery and reload');
  // Force a delayed notification without mocking the album, locks or the database.
  // A second renderer can keep an old in-memory index even after a successful IDB commit.
  const delayed=await context.newPage();
  await delayed.addInitScript(()=>{
    addEventListener('storage',e=>{
      if(e.key==='warmth.album.changed')e.stopImmediatePropagation();
    },true);
  });
  await open(delayed);
  const orphan=async i=>page.evaluate(async day=>{
    const set=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(k==='warmth.travel.v1')throw new DOMException('full','QuotaExceededError');
      set.call(this,k,v);
    };
    try{await storeDay(day);throw Error('text unexpectedly saved');}
    catch(e){if(e.why!=='space')throw e;}
    finally{Storage.prototype.setItem=set;}
    const photos=await WarmthAlbum.all();
    return photos.find(p=>p.at===new Date(2028,4,2,11).getTime()+day*86400000)?.id;
  },i);
  const publicPhoto=await orphan(2);
  assert.ok(publicPhoto);
  assert.equal(await delayed.evaluate(id=>!!WarmthAlbum.byId(id),publicPhoto),false);
  const rescued=await delayed.evaluate(()=>storeDay(2));
  assert.deepEqual(rescued,{added:1,missed:0},'Find the persisted image before the other tab receives storage events');
  await open(page);
  assert.deepEqual(await total(),{trips:3,photos:3,linked:true});
  const hidden=await orphan(3);
  assert.ok(hidden);
  await open(delayed);
  assert.equal(await delayed.evaluate(id=>WarmthAlbum.byId(id)?.priv,hidden),false);
  await page.evaluate(id=>WarmthAlbum.trash([id]),hidden);
  assert.ok(!await delayed.evaluate(id=>WarmthAlbum.byId(id)?.del,hidden),'This tab still thinks the image is public');
  const skipped=await delayed.evaluate(()=>storeDay(3));
  assert.deepEqual(skipped,{added:1,missed:1},'Never link a removed image, even with an old public index');
  await open(page);
  const last=await page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.travel.v1')).trips.at(-1));
  assert.equal(last.stops[0].photo,undefined);
  assert.equal(last.stops[0].text,'晴天');
  assert.deepEqual(await total(),{trips:4,photos:4,linked:false});
  const priv=await orphan(4);
  assert.ok(priv);
  await open(delayed);
  assert.equal(await delayed.evaluate(id=>WarmthAlbum.byId(id)?.priv,priv),false);
  await page.evaluate(id=>WarmthAlbum.patch([id],p=>{p.priv=true;}),priv);
  assert.equal(await delayed.evaluate(id=>WarmthAlbum.byId(id)?.priv,priv),false);
  assert.deepEqual(await delayed.evaluate(()=>storeDay(4)),{added:1,missed:1});
  await open(page);
  assert.equal(await page.evaluate(id=>WarmthAlbum.byId(id)?.priv,priv),true);
  assert.equal(await page.evaluate(id=>localStorage.getItem('warmth.travel.v1').includes(id),priv),false);
  assert.deepEqual(await total(),{trips:5,photos:5,linked:false});
  await delayed.close();
  console.log('✓ Recovered a missing link across tabs without reviving removed or private photos');
}finally{await (browser||context).close();srv.close();}

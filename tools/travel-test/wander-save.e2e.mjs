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
}finally{await (browser||context).close();srv.close();}

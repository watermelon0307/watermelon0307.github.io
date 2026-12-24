// Exercise the real trip converter, storage contract and local save queue.
// Album decode and the storage quota can fail independently of one another.
import test from 'node:test';
import assert from 'node:assert/strict';
import {keep,tripId} from '../../os/travel/from-wander.mjs';
import {KEY,read,change} from '../../os/travel/store.mjs';

const city={id:'harbour',name:'岸邊',en:'Harbour',country:'日本',lat:33,lng:132};
const date=new Date(2028,6,18,11).getTime();
const photo='data:image/jpeg;base64,AQID';
const party=(picture=photo)=>[{who:{id:'one',name:'澈'},diary:'散步',events:[{h:10,place:'港口',text:'看到了船。',photo:picture}]}];
function setup(t){
  const values=new Map(), photos=new Map();
  const scene={values,photos,live:true,allowed:()=>scene.live};
  const localStorage={
    getItem:k=>values.get(k)??null,
    setItem(k,v){if(scene.full)throw Error('quota');values.set(k,String(v));}
  };
  const WarmthAlbum={
    async all(){return [...photos.values()];},
    byId:id=>photos.get(id),
    async travelLinks(ids){
      scene.reads=(scene.reads||0)+1;
      if(scene.verify)await scene.verify();
      return new Set(ids.filter(id=>{const p=photos.get(id);return p?.src==='travel'&&!p.del&&!p.priv;}));
    },
    async add(blob,meta,source,allowed){
      assert.equal(blob.type,'image/jpeg');
      assert.equal(source,undefined);
      assert.equal(typeof allowed,'function');
      if(scene.before)await scene.before();
      if(!allowed())throw Error('changed');
      if(scene.noSpace)throw Error('space');
      assert.ok(meta.id);
      assert.equal(photos.has(meta.id),false);
      photos.set(meta.id,meta);
      return meta;
    }
  };
  globalThis.window={WarmthAlbum};
  globalThis.localStorage=localStorage;
  t.after(()=>{delete globalThis.window;delete globalThis.localStorage;});
  return scene;
}
test('Two overlapping saves write one trip and one photo. A later attempt stays idempotent.',async t=>{
  const f=setup(t);
  const [one,two]=await Promise.all([keep(city,date,party()),keep(city,date,party())]);
  assert.deepEqual([one.added,two.added].sort(),[0,1]);
  assert.equal(one.missed+two.missed,0);
  assert.equal(f.photos.size,1);
  const [trip]=read().trips;
  assert.equal(f.photos.has(trip.stops[0].photo.id),true);
  assert.equal(read().trips.length,1);
  assert.doesNotMatch(f.values.get(KEY),/base64/);
  assert.deepEqual(await keep(city,date,party()),{added:0,missed:0});
});
test('A denied or revoked profile cannot write a photo or a trip',async t=>{
  const f=setup(t);
  await assert.rejects(keep(city,date,party(),()=>false),/profile_changed/);
  f.before=async()=>{f.live=false;};
  await assert.rejects(keep(city,date,party(),f.allowed),/profile_changed/);
  assert.equal(f.photos.size,0);
  assert.equal(f.values.size,0);
});
test('Retry after text quota exhaustion reuses the exact album image without overwriting it',async t=>{
  const f=setup(t);
  f.full=true;
  await assert.rejects(keep(city,date,party()),{why:'space'});
  assert.equal(f.photos.size,1);
  assert.equal(f.values.size,0);
  const [saved]=f.photos.values();
  saved.name='相片已改名';
  f.full=false;
  assert.deepEqual(await keep(city,date,party()),{added:1,missed:0});
  assert.equal(f.photos.size,1);
  assert.equal(f.photos.get(saved.id).name,'相片已改名');
  assert.equal(read().trips[0].stops[0].photo.id,saved.id);
});
test('A photo moved to private storage is not attached on retry',async t=>{
  const f=setup(t);
  f.full=true;
  await assert.rejects(keep(city,date,party()),{why:'space'});
  f.full=false;
  const [saved]=f.photos.values();
  saved.priv=true;
  assert.deepEqual(await keep(city,date,party()),{added:1,missed:1});
  assert.equal(f.photos.size,1);
  assert.equal(read().trips[0].stops[0].photo,undefined);
});
test('Full album keeps text and reports a missing photo. Never request a remote image.',async t=>{
  const f=setup(t);
  f.noSpace=true;
  assert.deepEqual(await keep(city,date,party()),{added:1,missed:1});
  assert.equal(read().trips[0].stops[0].text,'看到了船。');
  const network=t.mock.method(globalThis,'fetch',()=>{throw Error('external');});
  assert.deepEqual(await keep(city,date+86400000,party('https://invalid.example/img')),{added:1,missed:1});
  assert.equal(network.mock.callCount(),0);
});
test('Only one authoritative album read for multiple pictures. A late change of profile cancels the trip.',async t=>{
  const f=setup(t);
  const guests=party();
  guests[0].events.push({...guests[0].events[0],h:14});
  f.verify=async()=>{f.live=false;};
  await assert.rejects(keep(city,date,guests,f.allowed),/profile_changed/);
  assert.equal(f.reads,1);
  assert.equal(f.photos.size,2);
  assert.equal(f.values.size,0);
  f.verify=undefined;
  f.live=true;
  assert.deepEqual(await keep(city,date,guests,f.allowed),{added:1,missed:0});
  assert.equal(f.reads,2);
  assert.equal(f.photos.size,2);
  assert.equal(new Set(read().trips[0].stops.map(s=>s.photo.id)).size,2);
});
test('Do not report missed images for a trip already saved in the other window',async t=>{
  const f=setup(t);
  f.verify=async()=>{
    change(s=>s.trips.push({id:tripId(city.id,date,'one'),city,stops:[{text:'別的分頁'}]}));
    throw Error('no album access');
  };
  assert.deepEqual(await keep(city,date,party()),{added:0,missed:0});
  assert.equal(read().trips.length,1);
  assert.equal(read().trips[0].stops[0].text,'別的分頁');
});
test('Keep text alone on a failed final read, even if the image was just saved',async t=>{
  const f=setup(t);
  f.verify=async()=>{throw Error('unavailable');};
  assert.deepEqual(await keep(city,date,party()),{added:1,missed:1});
  assert.equal(f.photos.size,1);
  assert.equal(read().trips[0].stops[0].photo,undefined);
  assert.equal(read().trips[0].stops[0].text,'看到了船。');
});
test('Malformed or newer storage is never rewritten. Known records keep extra fields.',async t=>{
  const f=setup(t);
  for(const bad of ['{','', 'null','[]','{"v":1,"trips":[null]}','{"v":1,"trips":[],"set":false}','{"v":2,"trips":[]}']){
    f.values.set(KEY,bad);
    await assert.rejects(keep(city,date,party()));
    assert.throws(()=>change(s=>{s.trips=[];}));
    assert.equal(f.values.get(KEY),bad);
    assert.equal(f.photos.size,0);
  }
  f.values.set(KEY,'{"v":1,"extra":{"id":2},"trips":[]}');
  await keep(city,date,party());
  assert.deepEqual(JSON.parse(f.values.get(KEY)).extra,{id:2});
});

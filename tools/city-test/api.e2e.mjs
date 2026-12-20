// Actual browser SQLite and core handlers in a disposable local profile.
import {withAngel} from '../check/angel-fixture.mjs';
import assert from 'node:assert/strict';

await withAngel(async(page,base)=>{
  const info=await page.evaluate(async()=>{
    angelAdd('coast-a',{persona:'PRIVATE_TEST_SCOPE'});
    angelAdd('coast-b');
    await api('core/permissions',{source:'journey',on:true,revision:0},'PUT');
    const db=YWVecMemApp.db;
    const city=payload=>api('core/voyage/coast',payload);
    const actor=(await api('core/voyage')).actors.find(c=>c.cid==='coast-a');
    const base=await api('core/voyage/create',{cid:actor.cid,born:actor.born,key:crypto.randomUUID(),title:'海岸之行',confirm:true});
    const {line,cid,created,born}=base;
    window.scope={line,cid,created,born};
    const {pins,routes}=await import('./os/city/grid.mjs');
    let trip=await city(scope);
    const initial=trip.coast;
    const send=async(op,payload)=>trip=await city({...scope,revision:trip.revision,key:crypto.randomUUID(),op,payload});
    const command={...scope,revision:0,op:'ride',payload:{area:3},key:crypto.randomUUID()};
    trip=await city(command);
    const duplicate=(await city(command)).duplicate;
    const state=await city(scope);
    for(const n of [27,29,30,24])await send('walk',{moves:routes(trip.coast.at).path(pins[n].at)});
    await send('district',{area:3,confirm:true});
    const fake=await fetch('/api/core/voyage/coast',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({...scope,revision:trip.revision,key:crypto.randomUUID(),op:'walk',payload:{moves:'S'.repeat(45)}})});
    const mismatch=await fetch('/api/core/voyage/coast',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({...scope,cid:'coast-b'})});
    const saved=db.get('SELECT coast FROM world_journals WHERE line=?',line);
    await __yuwenLocal.flush();
    return {initial,duplicate,count:state.coast.rings,code:trip.code,wrong:[fake.status,mismatch.status],
      equal:saved.coast===JSON.stringify(trip.coast),revision:trip.revision,
      event:db.all("SELECT * FROM core_events WHERE topic='journey.stamp'").length,
      leak:JSON.stringify(trip).includes('PRIVATE_TEST_SCOPE'),calls:sim.calls};
  });
  assert.equal(info.duplicate,true);assert.equal(info.event,1);assert.equal(info.leak,false);
  assert.equal(info.count,1);assert.equal(info.calls,0);assert.equal(info.equal,true);
  assert.equal(info.code,'city-harbor');assert.deepEqual(info.wrong,[400,409]);
  const ref=await page.evaluate(()=>scope);
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal&&window.WarmthOS?.homeReady&&!!window.YWVecMemApp?.db,null,{timeout:48000});
  const after=await page.evaluate(async input=>{
    const q=await fetch('/api/core/voyage/coast',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});
    return q.json();
  },ref);
  assert.equal(after.revision,info.revision);assert.equal(after.coast.rings,1);
  assert.equal(after.state.album[0].code,'city-harbor');
  console.log('PASS actual browser SQLite reload, same album and one shared event. No real account, model or device.');
},{width:390,height:844});

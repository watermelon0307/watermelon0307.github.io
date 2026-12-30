// The menu uses syncOnly to build accounts. Neither that read nor a
// paused/quiet tick should need the optional planner. Only local fixtures.
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';

await withAngel(async page=>{
  let downloads=0, release, arrived;
  const requested=new Promise(resolve=>{arrived=resolve;});
  const hold=new Promise(done=>{release=done;});
  await page.route('**/yw-angel-room.js*',async route=>{
    downloads++;
    if(downloads===1)return route.fulfill({status:503,body:'Unavailable'});
    if(downloads===2){arrived(true);await hold;}
    return route.continue();
  });
  const update=(body={})=>page.evaluate(async body=>{
    const r=await fetch('/api/an/tick',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    const data=await r.json();
    return [r.status,data.synced?'sync':data.busy?'busy':data.quiet?'quiet':data.paused?'paused':data.error?'error':'done'];
  },body);
  const config=(freq,quiet=false)=>page.evaluate(({freq,quiet})=>{
    YWVecMemApp.db.setSetting('an:cfg',{freq,ai:false,quiet:{on:quiet,from:'13:00',to:'15:00'}});
  },{freq,quiet});
  const state=()=>page.evaluate(()=>{
    const db=YWVecMemApp.db;
    return {posts:db.get('SELECT COUNT(*) n FROM an_posts').n,calls:sim.calls,ready:!!window.YWAngelRoom};
  });
  await page.evaluate(()=>{
    angelAdd('安禾');
    YWVecMemApp.db.setSetting('an:live.cfg',{auto:{on:true}});
  });
  await config('normal');
  const first=await update({sync:true,syncOnly:true});
  console.log('account sync',first,'planner requests',downloads);
  assert.deepEqual(first,[200,'sync']);
  assert.ok(await page.evaluate(()=>YWVecMemApp.db.get('SELECT id FROM an_accounts WHERE id=?','安禾')));
  await config('off');
  assert.deepEqual(await update({force:true}),[200,'paused']);
  await config('normal',true);
  assert.deepEqual(await update({force:true}),[200,'quiet']);
  assert.equal(downloads,0);
  const baseline=await state();
  assert.equal(baseline.calls,0);
  assert.equal(baseline.ready,false);
  await config('normal');
  assert.deepEqual(await update(),[503,'error']);
  assert.equal(downloads,1);
  assert.deepEqual(await update({syncOnly:true}),[200,'sync']);
  assert.equal(downloads,1);
  assert.deepEqual(await state(),baseline);

  // Allow a real retry, then disable while the requested script is held.
  const pending=update();
  try {
    assert.equal(await Promise.race([requested,pending]),true);
    assert.deepEqual(await update(),[200,'busy']);
    await config('off');
  } finally { release(); }
  assert.deepEqual(await pending,[200,'paused']);
  assert.equal(downloads,2);
  assert.deepEqual(await state(),{...baseline,ready:true});
  await page.evaluate(()=>YWVecMemApp.db.setSetting('an:live.cfg',{auto:{on:false}}));
  await config('low');
  assert.deepEqual(await update(),[200,'done']);
  assert.equal(downloads,2);
  assert.equal((await state()).calls,0);
  console.log('PASS sync while offline, paused, quiet, load error, busy, changed permission, resume');
},{width:390,height:844});

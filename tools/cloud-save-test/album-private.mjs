import {album,createAccount,withDevices,rejects} from './album-devices.mjs';
import assert from 'node:assert/strict';
await withDevices(async open=>{
  const user=await createAccount(),a=await album(await open(user.first));
  const b=await album(await open(await user.signIn(),{phone:true,width:390}));
  await a.add('visible','#b7946c');
  await a.add('personal','#c5778f',true);
  await a.call('enable');
  await b.call('enable');
  await rejects(a.call('privacy',true),'ALBUM_CHANGED');
  assert.equal(await a.f.evaluate(async()=>!!(await WarmthAlbum.prefs()).cloudPriv),false);
  await a.f.evaluate(()=>WarmthAlbum.setLock('936781'));
  await a.call('privacy',true);
  assert.equal((await a.call('sync')).rev,2);
  const first=await a.history();
  assert.equal((await a.call('listVersion',first[0].token)).length,2);
  await a.f.evaluate(()=>WarmthAlbum.lock());
  assert.equal((await a.call('listVersion',first[0].token)).length,1);
  await rejects(a.call('restore',first[0].token,['personal']),'LOCKED');
  const getBytes=d=>d.requests.filter(x=>x.method==='GET'&&x.path.includes('/album/v2/o/')).length;
  const had=getBytes(b);
  assert.equal((await b.call('sync')).rev,2);
  assert.deepEqual((await b.rows()).map(x=>x[0]),['visible']);
  assert.equal(getBytes(b),had);
  assert.equal((await b.call('listVersion',first[0].token)).length,1);
  await b.f.evaluate(()=>WarmthAlbum.setLock('548039'));
  await b.call('privacy',true);
  await b.call('sync');
  assert.equal(getBytes(b),had+1);
  assert.ok(await b.digest('personal'));
  await b.f.evaluate(()=>WarmthAlbum.lock());
  assert.equal(await b.digest('personal'),null);
  await b.call('privacy',false);
  assert.equal((await b.call('sync')).rev,2);
  await a.call('privacy',false);
  assert.equal((await a.call('sync')).rev,2);
  console.log('✓ remote private backup preserved without opt-in, no private download, independent device PIN required');
  await a.f.evaluate(()=>WarmthAlbum.patch('visible',p=>{p.priv=true;p.note='LOCAL_AFTER_HIDE';}));
  // A locally hidden photo is protected even while the server still has
  // a public version. Neither listing nor restoring may release its bytes.
  const files=getBytes(b),firstBytes=getBytes(a);
  assert.deepEqual(await a.call('listVersion',first[0].token),[]);
  await rejects(a.call('restore',first[0].token,['visible']),'LOCKED');
  assert.equal(getBytes(a),firstBytes);
  assert.equal((await a.call('sync')).rev,3);
  // A different device has not synchronized yet, so it has to consult
  // the newer remote labels before showing this older version.
  assert.deepEqual(await b.call('listVersion',first[0].token),[]);
  await rejects(b.call('restore',first[0].token,['visible']),'LOCKED');
  assert.equal(getBytes(b),files);
  assert.equal((await b.call('sync')).rev,3);
  assert.ok((await b.rows()).every(x=>x[2]));
  assert.ok((await b.rows()).every(x=>x[1]!=='LOCAL_AFTER_HIDE'));
  assert.equal(getBytes(b),files);
  assert.equal(await b.digest('visible'),null);
  await b.f.evaluate(async()=>{
    if(!await WarmthAlbum.unlock('548039'))throw Error('pin');
    await WarmthAlbum.patch('visible',p=>{p.note='change on second';});
  });
  await b.call('sync');
  assert.equal((await a.rows()).find(x=>x[0]==='visible')[1],'LOCAL_AFTER_HIDE');
  console.log('✓ backup gets a restrictive label only, no newly private note leaves its device');
  // A scan with private backup turned off has not synchronized either
  // edit. Only after reauthorization can we compare and save both notes.
  await a.call('sync');
  await b.call('sync');
  assert.ok(await a.f.evaluate(()=>WarmthAlbum.unlock('936781')));
  await a.call('privacy',true);
  assert.equal((await a.call('sync')).rev,4);
  assert.equal((await b.call('sync')).rev,4);
  assert.equal((await b.rows()).find(x=>x[0]==='visible')[1],'change on second');
  assert.equal(getBytes(b),files);
  await b.call('privacy',true);
  const review=await rejects(b.call('sync'),'REVIEW');
  assert.ok(review.review);
  assert.equal((await b.history())[0].rev,4);
  const saved=await b.call('sync',{review:review.review});
  assert.equal(saved.conflicts,1);
  assert.equal(saved.rev,5);
  assert.equal((await a.call('sync')).rev,5);
  assert.equal((await b.call('sync')).rev,5);
  for(const device of [a,b]){
    const items=await device.rows();
    assert.ok(items.every(x=>x[2]));
    assert.deepEqual(items.map(x=>x[1]).sort(),['LOCAL_AFTER_HIDE','LOCAL_ONLY','change on second']);
    await device.f.evaluate(()=>WarmthAlbum.lock());
    for(const [id] of items)assert.equal(await device.digest(id),null);
  }
  console.log('✓ opt-in resumes skipped private edits, confirms once, both devices keep both locked versions');
  assert.ok(await b.f.evaluate(()=>WarmthAlbum.unlock('548039')));
  assert.ok((await b.call('listVersion',first[0].token)).every(x=>x.private));
  assert.equal(await b.call('restore',first[0].token,['visible']),1);
  const restored=await b.rows();
  assert.equal(restored.length,4);
  assert.ok(restored.every(x=>x[2]));
  await b.f.evaluate(()=>WarmthAlbum.lock());
  for(const [id] of restored)assert.equal(await b.digest(id),null);
  console.log('✓ local and newer cloud labels restrict older revisions and restored copies');
  const calls=a.requests.length;
  const other=await createAccount();
  await a.page.evaluate(s=>localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify(s)),other.first);
  await rejects(a.call('sync'));
  assert.equal(a.requests.slice(calls).filter(x=>x.method==='POST'&&x.path.includes('/album/')).length,0);
  console.log('✓ account change cannot reuse the album before the shell closes');
});

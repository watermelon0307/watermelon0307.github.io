// Two origins of change, separate real sessions. Only delay an outgoing
// commit. The other device must win the version race on the live test DB.
import {album,createAccount,withDevices,rejects} from './album-devices.mjs';
import assert from 'node:assert/strict';

await withDevices(async open=>{
  const user=await createAccount();
  const a=await album(await open(user.first));
  const b=await album(await open(await user.signIn(),{phone:true,width:390}));
  await a.add('harbor','#574da5');
  await a.add('lamp','#645b49');
  assert.equal((await a.call('enable')).rev,1);
  assert.equal((await b.call('enable')).rev,1);
  const pending=d=>d.requests.filter(r=>r.path.endsWith('/warmth_album_commit')).length;
  function commitFirst(other){
    let calls=0;
    a.intercept=async(route,path)=>{
      if(path.endsWith('/warmth_album_commit')&&++calls===1)await other();
      return false;
    };
    return ()=>{a.intercept=null;return calls;};
  }

  await a.patch('harbor','碼頭的波紋');
  await b.patch('lamp','小船的夜燈');
  const commits=commitFirst(async()=>assert.equal((await b.call('sync')).rev,2));
  const combined=await a.call('sync');
  assert.equal(commits(),2);
  assert.equal(combined.rev,3);
  assert.equal(combined.conflicts,0);
  assert.equal((await b.call('sync')).rev,3);
  assert.deepEqual(await a.rows(),await b.rows());
  assert.deepEqual((await b.rows()).map(x=>x[1]),['碼頭的波紋','小船的夜燈']);
  console.log('✓ simultaneous disjoint edits recompare once against a committed revision');

  await a.patch('lamp','這邊的燈');
  await b.patch('lamp','對岸的燈');
  const conflict=commitFirst(async()=>assert.equal((await b.call('sync')).rev,4));
  const old=await rejects(a.call('sync'),'REVIEW');
  assert.ok(old.review);
  assert.equal(conflict(),1);
  assert.equal((await a.rows()).length,2);
  await b.patch('lamp','今晚對岸的燈');
  assert.equal((await b.call('sync')).rev,5);
  const sent=pending(a);
  await rejects(a.call('sync',{review:old.review}),'STALE');
  assert.equal(pending(a),sent);
  assert.equal((await a.rows()).length,2);
  const current=await rejects(a.call('sync'),'REVIEW');
  assert.ok(current.review&&old.review!==current.review);
  const decision=await a.call('sync',{review:current.review});
  assert.equal(decision.rev,6);
  assert.equal(decision.conflicts,1);
  assert.equal((await b.call('sync')).rev,6);
  assert.deepEqual(await a.rows(),await b.rows());
  assert.deepEqual((await a.rows()).map(x=>x[1]).sort(),['碼頭的波紋','這邊的燈','今晚對岸的燈'].sort());
  assert.equal((await a.call('sync')).rev,6);
  console.log('✓ same photo requires current confirmation, preserves latest versions without repeated copies');

  // A newer private label can appear after the history picker was opened
  // or while a selected image is in transit. Neither may create a copy.
  const version=(await a.history()).find(x=>x.rev===6);
  assert.ok((await a.call('listVersion',version.token)).some(x=>x.id==='harbor'));
  let hidden=false;
  a.intercept=async(route,path)=>{
    if(!hidden&&path.includes('/album/v2/o/')){
      hidden=true;
      await b.f.evaluate(()=>WarmthAlbum.patch('harbor',row=>{row.priv=true;}));
      assert.equal((await b.call('sync')).rev,7);
    }
    return false;
  };
  await rejects(a.call('restore',version.token,['harbor']),'STALE');
  a.intercept=null;
  assert.ok(hidden);
  assert.equal((await a.rows()).length,3);
  assert.equal((await a.call('listVersion',version.token)).some(x=>x.id==='harbor'),false);
  await rejects(a.call('restore',version.token,['harbor']),'LOCKED');
  assert.equal((await a.history()).length,6);
  console.log('✓ privacy change during restore cancels local import and restricts the historical listing');
});

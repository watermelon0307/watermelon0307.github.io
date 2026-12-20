// Real loopback browser transports. Drop an individual download, invalidate
// a permission in flight and lose a real committed reply. Never mock success.
import assert from 'node:assert/strict';
import {album,createAccount,withDevices,rejects} from './album-devices.mjs';
await withDevices(async open=>{
  const user=await createAccount();
  const a=await album(await open(user.first));
  const b=await album(await open(await user.signIn(),{phone:true,width:390}));
  await a.add('f1','#1fb594');
  await a.add('f2','#fa897c');
  assert.equal((await a.call('enable')).rev,1);
  let n=0;
  b.intercept=async(route,path)=>{
    if(!path.includes('/authenticated/')||!path.includes('/v2/o/')||++n!==2)return false;
    await route.abort('failed');
    return true;
  };
  await rejects(b.call('enable'),'NETWORK');
  b.intercept=null;
  assert.equal(n,2);
  assert.deepEqual(await b.rows(),[]);
  assert.equal(await b.f.evaluate(()=>WarmthAlbum.usage()),0);
  assert.equal(await b.f.evaluate(()=>WarmthAlbum.kv('albumBase')),null);
  assert.equal((await b.call('sync')).rev,1);
  assert.equal((await b.rows()).length,2);
  for(const id of ['f1','f2'])assert.equal(await b.digest(id),await a.digest(id));
  console.log('✓ second download interrupted, no partial album or receipt, exact retry');

  // Drop the response after the server has actually committed. Reopening
  // must recognise its original photo instead of generating a duplicate.
  await b.add('offline','#577baa');
  let reply;
  b.intercept=async(route,path)=>{
    if(!path.endsWith('/warmth_album_commit'))return false;
    const response=await route.fetch();
    reply=await response.json();
    await route.abort('failed');return true;
  };
  await rejects(b.call('sync'),'NETWORK');
  b.intercept=null;
  assert.equal(reply.rev,2);
  assert.equal((await b.history())[0].rev,2);
  assert.equal(await b.f.evaluate(async()=>(await WarmthAlbum.kv('albumBase')).rev),1);
  const retried=await b.call('sync');
  assert.equal(retried.conflicts,0);
  assert.equal(retried.rev,2);
  assert.equal((await b.rows()).length,3);
  console.log('✓ lost commit reply recognised from actual media; no second upload or revision');

  // While the new manifest is being fetched, change this device's row.
  await a.patch('f1','本機原稿');
  let blocked=false;
  a.intercept=async(route,path)=>{
    if(blocked||!path.endsWith('/warmth_album_state'))return false;
    blocked=true;
    await a.patch('f1','同步途中修改');
    return false;
  };
  await rejects(a.call('sync'),'ALBUM_CHANGED');a.intercept=null;
  assert.ok(blocked);
  assert.equal((await a.rows())[0][1],'同步途中修改');
  assert.equal((await b.history())[0].rev,2);
  assert.equal((await a.call('sync')).rev,3);

  const posts=d=>d.requests.filter(x=>x.method==='POST'&&x.path.includes('/album/v2/o/')).length;
  await a.add('hidden','#303044');
  const count=posts(a);
  let closed=false;
  a.intercept=async(route,path)=>{
    if(closed||!path.endsWith('/warmth_album_state'))return false;
    closed=true;
    await a.f.evaluate(()=>WarmthAlbum.patch('hidden',p=>{p.priv=true;}));return false;
  };
  await rejects(a.call('sync'),'ALBUM_CHANGED');a.intercept=null;
  assert.ok(closed);assert.equal(posts(a),count);
  assert.equal((await a.call('sync')).rev,3);
  assert.equal(posts(a),count);
  console.log('✓ concurrent note edit survives, newly hidden bytes never sent');

  // Abort during the permission read, before any new save is possible.
  await a.add('stop','#777aaa');
  let ready,start;
  const pause=new Promise(resolve=>{ready=resolve;});
  const grace=new Promise(resolve=>{start=resolve;});
  a.intercept=async(route,path)=>{
    if(!path.endsWith('/warmth_album_state'))return false;
    ready();await grace;
    await route.abort('failed').catch(()=>{});return true;
  };
  const pending=rejects(a.call('sync'),'CANCEL');
  await Promise.race([pause,new Promise((_,no)=>setTimeout(()=>no(Error('no request')),10000))]);
  await a.call('disable');start();await pending;a.intercept=null;
  assert.equal(posts(a),count);
  assert.equal((await b.history())[0].rev,3);
  assert.equal(await a.f.evaluate(async()=>(await WarmthAlbum.prefs()).cloud),false);
  console.log('✓ disabling cancels a pending sync without uploading or losing prior backups');
});

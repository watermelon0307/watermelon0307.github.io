// Two real editors. Only transport timing is controlled. All responses and
// accepted changes come from the isolated Studio backend.
import assert from 'node:assert/strict';
import {withJoint,screen,view,hash,preview} from './joint-fixture.mjs';
const endpoint='**/rest/v1/rpc/warmth_link_studio_cut';
const input=(u,key)=>u.get('#joint [name="'+key+'"]');
async function together(a,b){
  let pending=2,ready;
  const open=new Promise(resolve=>{ready=resolve;});
  const timer=setTimeout(ready,10000);
  const post=async route=>{
    pending--;if(!pending)ready();
    await open;await route.continue();
  };
  try{
    for(const u of [a,b])await u.p.route(endpoint,post,{times:1});
    await Promise.all([a.tap('sync'),b.tap('sync')]);
    assert.equal(pending,0);
  }finally{clearTimeout(timer);ready();}
}
await withJoint(async({a,b,id,peers,body})=>{
  const at=n=>Promise.all(peers.map(u=>u.wait(n)));
  await a.confirm('tracks');await b.wait(5);await b.confirm('tracks');await a.wait(6);
  await a.tap('source');await a.tap('select',0);
  await a.tap('tab','title');await a.submit('title',{caption:'晚班車',to:'2'});
  await a.tap('tab','layers');await a.get('.sound-bank summary').tap();await a.tap('layer-reuse',hash('audio'));
  await a.submit('layer',{start:'0',from:'0.3',to:'1.3',volume:'35'});
  await a.tap('proof');await a.confirm('submit');await b.wait(7);
  await b.tap('review');await b.confirm('approve');await a.wait(8);
  const accepted=await view(b,id,8);
  assert.equal(accepted.version,1);assert.equal(accepted.live,null);
  await a.confirm('pair');await b.wait(9);
  assert.equal(await a.key('studio').count(),0);assert.equal(await b.key('source').count(),0);
  assert.deepEqual((await view(b,id,9)).live,{mine:false,by_me:null});
  await b.confirm('pair');await a.wait(10);
  for(const u of peers){
    await u.tap('studio');
    assert.equal(await u.key('move').count(),0);assert.equal(await u.key('copy').count(),0);
  }
  await b.tap('choose',1);
  await a.submit('clip',{caption:'雨聲的方向'});
  await b.submit('clip',{caption:'河岸小站'});
  assert.equal((await view(a,id,10)).live.work.clips[1].caption,'晚班車');
  await screen(b,'live-before');
  await together(a,b);
  await at(12);
  const parallel=await view(a,id,12);
  assert.deepEqual(parallel.live.work.clips.map(c=>c.caption),['雨聲的方向','河岸小站']);
  assert.deepEqual(parallel.plan,accepted.plan);
  console.log('PASS overlapping submissions on two scene blocks without any change to the accepted plan');
  await b.tap('choose',0);await input(b,'caption').fill('第二次出發');
  await a.submit('clip',{caption:'月台的貓',to:'2.2'});await a.tap('sync');await b.wait(13);
  await b.get('[data-conflict]').waitFor();
  assert.equal(await input(b,'caption').inputValue(),'第二次出發');
  await b.submit('clip');await b.key('reconcile').waitFor();
  assert.equal(await b.key('sync').count(),0);
  await screen(b,'live-conflict');
  await b.tap('reconcile');await b.key('sync').waitFor();
  await a.tap('live-tab','music');await a.submit('music',{volume:'28'});await a.tap('sync');await b.wait(14);
  await b.tap('sync');await a.wait(15);
  const after=await view(b,id,15);
  assert.equal(after.live.work.clips[0].caption,'第二次出發');
  assert.equal(after.live.work.clips[0].to,22);
  assert.equal(after.live.work.music.volume,28);
  assert.equal(after.plan.music.volume,70);
  console.log('PASS typed input retained, explicit recheck merges changed fields only even after a music update');
  await b.tap('live-tab','layer');
  assert.equal(await b.key('layer-delete').count(),0);
  await b.submit('layer',{fadeIn:'0.2',volume:'47'});
  await b.tap('sync');await a.wait(16);await screen(b,'live-track');
  await a.tap('compare-live');await preview(a,true,false);
  await a.tap('finish');await input(a,'yes').check();
  await b.tap('live-tab','settings');await b.submit('settings',{title:'轉角的舊書店'});
  await b.tap('sync');await a.wait(17);await a.key('studio').waitFor();
  assert.equal(await a.form('confirm').count(),0);
  const last=await view(a,id,17);
  assert.equal(last.live.work.layers[0].volume,47);
  assert.equal(last.live.work.title,'轉角的舊書店');
  await a.tap('compare-live');await a.confirm('finish');await b.wait(18);
  const proposed=await view(b,id,18);
  assert.deepEqual(proposed.plan,accepted.plan);assert.deepEqual(proposed.proposal,last.live.work);
  assert.equal(proposed.live,null);await b.tap('review');await b.confirm('approve');await a.wait(19);
  const final=await view(a,id,19);
  assert.equal(final.version,2);assert.deepEqual(final.plan,last.live.work);
  console.log('PASS preview, track edits, stale approval invalidated and other authorized editor adopts the joint revision');
  await b.confirm('pair');await a.wait(20);await a.confirm('pair');await b.wait(21);
  await a.tap('studio');await b.tap('studio');
  await a.submit('clip',{caption:'回程'});
  let ack;
  await a.p.route(endpoint,async route=>{
    const response=await route.fetch();
    if(!response.ok())return route.fulfill({response});
    ack=await response.json();await route.abort('failed');
  },{times:1});
  await a.key('sync').tap();await a.act('lookup').waitFor();
  assert.equal(ack.tick,22);assert.equal(await a.act('retry').count(),0);
  await a.act('lookup').tap();await a.quiet();await a.wait(22);await a.enter();
  await b.wait(22);
  await input(b,'caption').fill('LOCAL_ONLY');
  await a.confirm('dissolve');await b.wait(23);await b.key('pair').waitFor();
  assert.equal(await input(b,'caption').count(),0);
  const untouched=await view(a,id,23);
  assert.deepEqual(untouched.plan,final.plan);assert.equal(untouched.live,null);
  assert.deepEqual((await a.rpc('studio_state',{p_id:id})).body,body);
  for(const u of peers){
    assert.deepEqual(u.leaks,[]);assert.equal(u.errors,0);
    const edits=u.posts.filter(o=>o.p_op==='patch');
    assert.equal(edits.length,4);
    for(const edit of edits)assert.doesNotMatch(JSON.stringify(edit),/LOCAL_ONLY|hash|media|audio|PRIVATE_SOURCE/);
  }
  console.log('PASS lost confirmation, receipt only, immediate disposal, no private typing or source sharing');
});

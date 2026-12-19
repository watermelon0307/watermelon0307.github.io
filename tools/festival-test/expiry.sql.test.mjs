import assert from 'node:assert/strict';
import {useFestival,stage,uuid,review,program,schedule} from './db.mjs';

await useFestival(async db=>{
  const {pg,host,viewer,other,rival,scalar}=db;
  const {read,act,id,book,tabs}=await stage(db);
  const select=text=>scalar('('+text+' where premiere=$1)',id);
  const rows=tbl=>select('select count(*)::int from warmth_air_private.'+tbl);
  const run=sql=>pg.query(sql,[id]);
  // Each viewer may have a limited number of suspended browser tabs.
  await read(host);
  for(let i=0;i<8;i++)assert((await read(viewer,0,uuid())).enrolled);
  assert(!(await read(viewer)).enrolled);
  await run("update warmth_air_private.watch set until_at=now()-interval '1 second' where premiere=$1");
  await Promise.all([host,viewer,other,rival].map(x=>read(x)));
  assert.equal(await rows('watch'),4);
  await act(host,1,'start');
  await act(viewer,2,'mark',null,'star');
  const race=await Promise.allSettled([act(rival,2,'mark',null,'flower'),act(host,2,'next')]);
  assert.equal(race[1].status,'fulfilled');
  const b=await read(viewer);
  assert.deepEqual(b.frames[0].counts.marks,[1,Number(race[0].status==='fulfilled'),0,0]);
  assert.deepEqual(b.totals.marks,[0,0,0,0]);
  await act(viewer,3,'vote',1);
  await act(rival,3,'vote',0);
  await pg.query('insert into public.warmth_link_blocks(user_id,blocked_id) values($1,$2)',[host.pid,rival.pid]);
  assert.deepEqual((await read(host)).totals.votes,[0,1,0,0,0,0]);
  assert.equal((await read(host)).audience,1);
  await assert.rejects(()=>read(rival),/LINK_FESTIVAL_ACCESS/);
  await assert.rejects(()=>act(rival,3,'vote',1),/LINK_FESTIVAL_ACCESS/);
  await run("update warmth_air_private.watch set until_at=now()-interval '1 second' where premiere=$1");
  await assert.rejects(()=>act(viewer,3,'vote',0),/LINK_FESTIVAL_SEAT/);
  await read(viewer);
  assert.equal(await rows('watch'),1);
  await pg.query("update warmth_air_private.premieres set started=now()-interval '3 hours' where id=$1",[id]);
  await assert.rejects(()=>act(viewer,3,'vote',0),/LINK_FESTIVAL_PHASE/);
  const closed=await Promise.all([read(viewer,1),read(other),read(host)]);
  for(const x of closed){
    assert.equal(x.phase,'ended');assert(x.ended);
    assert.deepEqual(x.frames.at(-1).counts.votes,[0,1,0,0,0,0]);
    assert.equal(x.frames.at(-1).chosen,null);
    assert.equal(x.mine,null);
  }
  assert.equal(await rows('watch'),0);
  assert.equal(await rows('responses'),0);
  assert.equal((await program(viewer,'ended')).items[0].id,id);
  await run("update warmth_air_private.receipts set at=now()-interval '8 days' where premiere=$1");
  const future=await schedule(host,book);
  assert.equal(await rows('receipts'),3); // one schedule, start and next
  const s=await host.call('festival_state',future.id,tabs.get(host),0,false);
  await host.call('festival_act',future.id,tabs.get(host),s.rev,uuid(),'cancel',null,'',true);
  assert.equal((await program(host,'mine')).items[0].phase,'cancelled');
  await assert.rejects(()=>read(rival),/LINK_FESTIVAL_ACCESS/);
  await review(host,book);
  await assert.rejects(()=>read(viewer),/LINK_FESTIVAL_ACCESS/);
  console.log('Seat and timeout boundaries, concurrent closure and reaction, live block, cancellation, revocation and receipt retention checked.');
});

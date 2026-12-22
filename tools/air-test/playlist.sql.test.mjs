// Disposable PG only. Validate a batch against the real mix clock, actor
// projection and cursor, including rollback after one successful append.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {onAir,uuid} from './db.mjs';
const sql=name=>readFileSync(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8');
const patch=sql('20270217_warmth_air_playlist');
const run=fn=>onAir(async t=>{
  const {pg,id,host,state,control}=t;
  for(const m of ['20270205_warmth_air_duet','20270211_warmth_air_panel','20270212_warmth_air_mix',
    '20270215_warmth_air_script','20270216_warmth_air_poll'])await pg.query(sql(m));
  await control('open');
  const old=await state();
  assert.equal(old.mix.playlist,undefined);
  await pg.query(patch);await pg.query(patch);
  const fresh=await state(host,old.cursor);
  assert.deepEqual(fresh.poll,old.poll);
  assert.equal(fresh.mix.script,1);
  assert.equal(fresh.mix.playlist,1);
  assert.equal(fresh.rev,old.rev);
  const send=(u,s,tracks,index=-1,n=uuid(),me=u.pid,other={})=>
    u.call('air_playlist',id,n,me,s.scope,s.edition,index,{tracks,...other});
  const mix=async(op,index=-1,body={})=>host.call('air_mix',id,uuid(),host.pid,op,(await state()).edition,index,body);
  await fn({...t,send,mix,fresh});
});
await run(async({id,host,group:[a],state,login,query,control,send,fresh})=>{
  const fn='public.warmth_link_air_playlist(uuid,uuid,uuid,text,bigint,int,jsonb)';
  const [grants]=await query(`select has_function_privilege('anon',$1,'execute') anon,
    has_function_privilege('service_role',$1,'execute') service,
    has_function_privilege('authenticated',$1,'execute') member`,[fn]);
  assert.deepEqual(grants,{anon:false,service:false,member:true});
  const e=['pool','rain'];
  const outsider=await login('outside');
  await assert.rejects(send(outsider,fresh,e),/LINK_AIR_ACCESS/);
  await assert.rejects(send(a,await state(a),e),/LINK_AIR_HOST/);
  await assert.rejects(send(a,fresh,e,-1,uuid(),host.pid),/LINK_AIR_ACCESS/);
  await assert.rejects(send(host,{...fresh,scope:'old'},e),/LINK_AIR_STALE/);
  await assert.rejects(send(host,{...fresh,edition:fresh.edition+1},e),/LINK_AIR_STALE/);
  await assert.rejects(send(host,fresh,e,0),/LINK_AIR_STALE/);
  await assert.rejects(send(host,fresh,e,-1,uuid(),host.pid,{title:'private'}),/LINK_AIR_INPUT/);
  for(const bad of [[],null,'pool',[''],['pool',null],['rain',true],[[]],['rain','http://example.org'],
    ['pool',{track:'rain'}],['rain','bad'],Array(9).fill('pool')]){
    await assert.rejects(send(host,fresh,bad),/LINK_AIR_INPUT/);
  }
  assert.equal((await state()).rev,fresh.rev);
  assert.deepEqual((await state(a)).mix.queue,[]);
  assert.deepEqual(await query("select act from warmth_air_private.actions where show_id=$1 and act in ('playlist','mix_append')",[id]),[]);
  const tracks=['pool','rain','pool','kite','midnight','signal','paper'];
  const nonce=uuid();
  const ack=await send(host,fresh,tracks,-1,nonce);
  assert.equal(ack.duplicate,false);
  const seen=await state(a);
  assert.deepEqual(seen.mix.queue,tracks);
  assert.equal(seen.mix.run,null);assert.deepEqual(seen.feed.map(e=>e.kind),['open']);
  assert.equal((await send(host,fresh,tracks,-1,nonce)).duplicate,true);
  await assert.rejects(send(host,fresh,[...tracks].reverse(),-1,nonce),/LINK_AIR_REUSE/);
  const last=await state();
  await assert.rejects(send(host,last,e),/LINK_AIR_FULL/);
  assert.equal((await state()).edition,last.edition);
  assert.deepEqual((await state(a)).mix.queue,tracks);
  const [n]=await query("select count(*)::int n from warmth_air_private.actions where show_id=$1 and act='mix_append'",[id]);
  assert.equal(n.n,7);
  await send(host,last,['garden']);
  assert.deepEqual((await state(a)).mix.queue,[...tracks,'garden']);
  await control('end');
  await assert.rejects(send(host,await state(),['garden']),/LINK_AIR_PHASE/);
  console.log('Live migration, scoped grants, duplicate IDs, ordering, one receipt and overflow rollback');
});
await run(async({id,host,state,login,query,group:[a],control,mix,send,fresh})=>{
  const batch=['orbit','signal'],nonce=uuid();
  const mirror=await login('host');
  const [one,two]=await Promise.all([host,mirror].map(u=>send(u,fresh,batch,-1,nonce)));
  assert.deepEqual([one.duplicate,two.duplicate].sort(),[false,true]);
  assert.deepEqual((await state()).mix.queue,batch);
  await mix('advance');
  const start=await state();
  await send(host,start,['rain','pool'],0);
  const playing=await state(a);
  assert.equal(playing.mix.run.seq,start.mix.run.seq);
  assert.equal(playing.mix.run.cue,start.mix.run.cue);
  assert.deepEqual(playing.mix.run.tracks,[...batch,'rain','pool']);
  await query(`update warmth_air_private.entries set cue=clock_timestamp()-interval '53 seconds'
    where show_id=$1 and kind='play'`,[id]);
  await assert.rejects(send(host,await state(),['garden'],0),/LINK_AIR_STALE/);
  await send(host,await state(),['garden','garden'],1);
  assert.deepEqual((await state()).mix.run.tracks,[...batch,'rain','pool','garden','garden']);
  await mix('stop',1);
  const stopped=await state();
  assert.deepEqual(stopped.mix.queue,['rain','pool','garden','garden']);
  await query('update warmth_air_private.shows set rev=2399 where id=$1',[id]);
  await assert.rejects(send(host,stopped,['orbit','paper']),/LINK_AIR_LIMIT/);
  const after=await state();
  assert.equal(after.rev,2399);assert.deepEqual(after.mix.queue,stopped.mix.queue);
  await control('end');
  const history=await state(a);
  assert.deepEqual(history.feed.filter(e=>e.kind==='play').map(e=>e.played.tracks),[batch]);
  console.log('Two devices, live append, position lock, partial-limit rollback and replay filtering');
});

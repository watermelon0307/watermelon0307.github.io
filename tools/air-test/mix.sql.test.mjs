// Throwaway database. Move only these test shows' clocks to test track
// boundaries, programme retirement, interruption and archived durations.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {onAir,uuid} from './db.mjs';
const sql=name=>readFileSync(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8');
const mix=sql('20270212_warmth_air_mix');
const test=async(go,legacy=false)=>onAir(async t=>{
  const {pg,host,id,state,query}=t;
  await pg.query(sql('20270205_warmth_air_duet'));
  await pg.query(sql('20270211_warmth_air_panel'));
  const upgrade=async()=>{await pg.query(mix);await pg.query(mix);};
  if(!legacy)await upgrade();
  const send=(u,op,body,ed,index=-1,n=uuid(),actor=u.pid)=>u.call('air_mix',id,n,actor,op,ed,index,body);
  const edit=async(op,body={},index=-1)=>send(host,op,body,(await state()).edition,index);
  const ask=(u,track='rain',text='')=>send(u,'ask',{track,text},null,null);
  const move=sec=>query(`update warmth_air_private.entries set cue=clock_timestamp()-interval '1 second'*$2
    where show_id=$1 and seq=(select music from warmth_air_private.shows where id=$1)`,[id,sec]);
  await go({...t,upgrade,send,edit,ask,move});
});

await test(async({id,host,login,control,group:[a,b,c],query,act,state,ask,send,edit,upgrade})=>{
  const fn='public.warmth_link_air_mix(uuid,uuid,uuid,text,bigint,int,jsonb)';
  const [grants]=await query(`select has_function_privilege('anon',$1,'execute') anon,
    has_function_privilege('authenticated',$1,'execute') signed,has_function_privilege('service_role',$1,'execute') service,
    (select bool_and(relrowsecurity) from pg_class where oid in
        ('warmth_air_private.decks'::regclass,'warmth_air_private.runs'::regclass)) rls`,[fn]);
  assert.deepEqual(grants,{anon:false,signed:true,service:false,rls:true});
  await assert.rejects(host.c.query('select * from warmth_air_private.decks'),/permission denied/);
  await assert.rejects(ask(a),/LINK_AIR_PHASE/);
  await control('open');
  const outside=await login('outside');
  await assert.rejects(ask(outside),/LINK_AIR_ACCESS/);
  const begin=await state();
  assert.deepEqual(begin.mix,{v:1,queue:[],run:null});
  await assert.rejects(send(a,'ask',{track:'paper',text:''},null,null,uuid(),host.pid),/LINK_AIR_ACCESS/);
  for(const op of ['append','play','advance','drop','front','up','down','stop']){
    await assert.rejects(send(a,op,{},begin.edition),/LINK_AIR_HOST/);
  }
  for(const body of [{track:'not-in-catalog'},{track:'paper',seq:1},{track:'rain',name:'secret'},
      {seq:-1},{seq:'2'},{seq:0.1},{track:null},{track:[]}])await assert.rejects(edit('append',body),/LINK_AIR_INPUT/);
  await assert.rejects(ask(a,'rain','字'.repeat(61)),/LINK_AIR_INPUT/);
  await assert.rejects(ask(a,'https://example.invalid'),/LINK_AIR_INPUT/);
  await control('mute',{pid:a.pid});
  await assert.rejects(ask(a),/LINK_AIR_MUTED/);
  await control('allow',{pid:a.pid});
  await ask(a,'garden','花園見');
  const {seq}= (await state()).feed.at(-1);
  await act(a,'erase',{seq});
  await assert.rejects(edit('front',{seq}),/LINK_AIR_ENTRY/);
  await ask(b,'rain','我的附言');
  const request=(await state()).feed.at(-1);
  await edit('append',{seq:request.seq});
  await act(b,'erase',{seq:request.seq});
  const got=await state(c);
  assert.deepEqual(got.mix.queue,['rain']);
  assert(!JSON.stringify(got).includes('我的附言'));
  await c.call('block',host.pid);
  await assert.rejects(ask(c),/LINK_AIR_ACCESS/);
  await assert.rejects(state(c),/LINK_AIR_ACCESS/);
  const before=await state(),n=uuid();
  const add=()=>send(host,'append',{track:'paper'},before.edition,-1,n);
  await add();
  assert((await add()).duplicate);
  await assert.rejects(send(host,'append',{track:'kite'},before.edition,-1,n),/LINK_AIR_REUSE/);
  await assert.rejects(send(host,'down',{slot:0},before.edition),/LINK_AIR_STALE/);
  await edit('front',{track:'midnight'});
  await edit('down',{slot:0});await edit('up',{slot:2});
  assert.deepEqual((await state()).mix.queue,['rain','paper','midnight']);
  await edit('drop',{slot:1});
  for(const track of ['pool','signal','orbit','kite','garden','sunrise'])await edit('append',{track});
  for(const op of ['append','front'])await assert.rejects(edit(op,{track:'kite'}),/LINK_AIR_FULL/);
  await assert.rejects(edit('down',{slot:7}),/LINK_AIR_INPUT/);
  const full=await state();
  await upgrade();
  assert.equal((await state(host,full.cursor)).same,true);
  assert.deepEqual((await state(b)).mix.queue,['rain','midnight','pool','signal','orbit','kite','garden','sunrise']);
  await control('end');
  assert.equal((await query('select 1 from warmth_air_private.decks where show_id=$1',[id])).length,0);
  assert.equal((await state()).mix,null);
  await assert.rejects(ask(a),/LINK_AIR_PHASE/);
  console.log('Rights, moderation, requests, withdrawal, blocking, idempotence, order, limit and repeat upgrade passed.');
});

await test(async({host,id,control,group:[a],state,query,edit,send,move,login})=>{
  await control('open');
  const other=await login('host');
  const e=(await state()).edition;
  const same=await Promise.allSettled([send(host,'append',{track:'paper'},e),send(other,'front',{track:'paper'},e)]);
  assert.equal(same.filter(r=>r.status==='fulfilled').length,1);
  assert.match(same.find(r=>r.status==='rejected').reason.message,/LINK_AIR_STALE/);
  await edit('append',{track:'orbit'});await edit('append',{track:'signal'});
  await edit('advance');
  const playing=await state(),{seq,cue}=playing.mix.run;
  assert.equal(playing.music.seq,seq);
  assert.deepEqual(playing.mix.run.tracks,['paper','orbit','signal']);
  assert(Date.parse(cue)>Date.parse(playing.now));
  await edit('front',{track:'rain'},0);
  assert.deepEqual((await state()).mix.run,{seq,cue,tracks:['paper','rain','orbit','signal']});
  await move(52);
  const next=await state(a);
  assert.equal(next.music,null);
  assert.equal(next.mix.run.seq,seq);
  await assert.rejects(edit('drop',{slot:0},0),/LINK_AIR_STALE/);
  await edit('drop',{slot:0},1);
  assert.deepEqual((await state()).mix.run.tracks,['paper','rain','signal']);
  await edit('append',{track:'pool'},1);
  await edit('advance',{},1);
  assert.deepEqual((await state()).mix.run.tracks,['signal','pool']);
  await edit('stop',{},0); // cancelled while counting down
  const pause=await state();
  assert.equal(pause.mix.run,null);
  assert.deepEqual(pause.mix.queue,['pool']);
  await edit('advance');
  await move(49);
  assert.equal((await state()).mix.run,null);
  await edit('append',{track:'sunrise'});
  await control('end');
  const plays=(await state(a)).feed.filter(e=>e.kind==='play');
  assert.deepEqual(plays.map(p=>p.played.tracks),[['paper','rain'],[],['pool']]);
  assert(plays[0].played.ms>=52000&&plays[0].played.ms<54000);
  assert.equal(plays[1].played.ms,0);
  assert.equal(plays[2].played.ms,48000);
  assert.equal((await query('select count(*)::int n from warmth_air_private.runs where show_id=$1',[id]))[0].n,3);
  console.log('Concurrent controls, live extension, slot change, skip, stop, late join, expiry and factual archive passed.');
});

await test(async({control,upgrade,state,edit,move,host,group:[a]})=>{
  await control('open');
  await control('play',{track:'paper'});
  const old=await state();
  assert(!old.mix);
  await upgrade();
  const after=await state();
  assert.equal(after.music.seq,old.music.seq);
  await edit('append',{track:'garden'},0);
  await edit('append',{track:'rain'},0);
  assert.deepEqual((await state(a)).mix.run.tracks,['paper','garden','rain']);
  await control('stop');
  assert.deepEqual((await state()).mix.queue,['garden','rain']);
  await control('play',{track:'orbit'});
  assert.deepEqual((await state()).mix.run.tracks,['orbit','garden','rain']);
  await move(100);
  const fresh=await state();
  assert.equal(fresh.mix.run.tracks.at(-1),'rain');
  assert((await state(host,fresh.cursor)).same);
  await control('end');
  console.log('A legacy presenter can keep the current cue and stop without losing the pending queue.');
},true);

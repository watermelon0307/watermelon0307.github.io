// Throwaway Postgres. No production show, outbound messaging or media.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {onAir,uuid} from './db.mjs';
const sql=name=>readFileSync(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8');
const patch=sql('20270216_warmth_air_poll');
const onlyLive=fn=>onAir(async t=>{
  const {pg,id,host,state,control,query}=t;
  for(const m of ['20270205_warmth_air_duet','20270211_warmth_air_panel','20270212_warmth_air_mix',
    '20270215_warmth_air_script'])await pg.query(sql(m));
  await control('open');
  const old=await state();
  assert.equal(old.poll,undefined);
  await pg.query(patch);
  await pg.query(patch);
  const fresh=await state(host,old.cursor);
  assert.deepEqual(fresh.poll,{v:1,stage:'idle',round:0});
  assert.equal(fresh.mix.script,1);
  const send=(u,op,round,ed,body={},nonce=uuid(),as=u.pid)=>u.call('air_poll',id,nonce,as,op,round,ed,body);
  const manage=async(op,body={})=>{
    const s=await state();
    return send(host,op,s.poll.round,s.edition,body);
  };
  const open=(tracks=['rain','paper','orbit'])=>manage('open',{tracks});
  const vote=async(u,choice)=>{
    const {poll}=await state(u);
    return send(u,'vote',poll.round,null,{choice,change:poll.change});
  };
  const rows=async()=>Number((await query('select count(*) n from warmth_air_private.ballots where show_id=$1',[id]))[0].n);
  await fn({...t,send,manage,open,vote,rows});
});

await onlyLive(async({query,login,host,pg,id,control,group:[a,b,c],open,state,send,manage,vote,rows})=>{
  const rpc='public.warmth_link_air_poll(uuid,uuid,uuid,text,bigint,bigint,jsonb)';
  const [grants]=await query(`select has_function_privilege('anon',$1,'execute') anon,
    has_function_privilege('authenticated',$1,'execute') ok,
    has_function_privilege('service_role',$1,'execute') service,
    (select bool_and(relrowsecurity) from pg_class where oid in
      ('warmth_air_private.polls'::regclass,'warmth_air_private.ballots'::regclass)) rls`,[rpc]);
  assert.deepEqual(grants,{anon:false,ok:true,service:false,rls:true});
  await assert.rejects(host.c.query('select * from warmth_air_private.ballots'),/permission denied/);
  await assert.rejects(a.c.query('select * from warmth_air_private.polls'),/permission denied/);
  const before=await state(),outside=await login('notinvited');
  await assert.rejects(send(outside,'vote',0,null,{choice:'rain',change:0}),/LINK_AIR_ACCESS/);
  await assert.rejects(send(a,'open',0,before.edition,{tracks:['rain','pool']},uuid(),host.pid),/LINK_AIR_ACCESS/);
  for(const op of ['open','close','cancel','append'])await assert.rejects(send(a,op,0,before.edition),/LINK_AIR_HOST/);
  for(const invalid of [[],['rain'],[null,'pool'],['pool','pool'],['signal','pool','garden','rain','orbit'],['pool','https://example.invalid']])
    await assert.rejects(open(invalid),/LINK_AIR_INPUT/);
  await assert.rejects(manage('open',{tracks:['pool','signal'],id:a.pid}),/LINK_AIR_INPUT/);
  const token=uuid(),body={tracks:['rain','paper','orbit']};
  const create=()=>send(host,'open',0,before.edition,body,token);
  await create();assert.equal((await create()).duplicate,true);
  const started=await state(),{round}=started.poll;
  assert.deepEqual(started.poll,{v:1,stage:'open',round,tracks:body.tracks});
  await assert.rejects(send(host,'vote',round,null,{choice:'paper',change:0}),/LINK_AIR_INPUT/);
  await assert.rejects(open(),/LINK_AIR_STALE/);
  await assert.rejects(vote(a,'pool'),/LINK_AIR_INPUT/);
  await assert.rejects(send(a,'vote',round,null,{choice:'paper',change:0,other:b.pid}),/LINK_AIR_INPUT/);
  const n=uuid(),first=()=>send(a,'vote',round,null,{choice:'rain',change:0},n);
  const a0=await state(a),b0=await state(b);
  await first();
  assert.equal((await first()).duplicate,true);
  await assert.rejects(send(a,'vote',round,null,{choice:'paper',change:0},n),/LINK_AIR_REUSE/);
  await assert.rejects(send(a,'vote',round,null,{choice:'orbit',change:0}),/LINK_AIR_STALE/);
  assert.deepEqual((await state(a,a0.cursor)).poll,{...started.poll,change:1,choice:'rain'});
  assert((await state(host,started.cursor)).same);
  assert((await state(b,b0.cursor)).same);
  assert.equal((await state()).poll.counts,undefined);
  await vote(a,'paper');
  assert.equal(await rows(),1);
  await vote(a,'');
  assert.deepEqual((await state(a)).poll,{...started.poll,change:3});
  await vote(a,'rain');
  await vote(b,'orbit');await vote(c,'orbit');
  await control('mute',{pid:b.pid});
  await assert.rejects(vote(b,'paper'),/LINK_AIR_MUTED/);
  await c.call('block',host.pid);
  await assert.rejects(state(c),/LINK_AIR_ACCESS/);
  await pg.query(patch);
  const last=await state(),nonce=uuid();
  const close=()=>send(host,'close',round,last.edition,{},nonce);
  await close();assert((await close()).duplicate);
  assert.equal(await rows(),0);
  const closed=(await state()).poll;
  assert.deepEqual(closed,{v:1,stage:'closed',round,tracks:body.tracks,counts:[1,0,0]});
  assert.deepEqual((await state(a)).poll,closed);
  await assert.rejects(send(a,'vote',round,null,{choice:'paper',change:4}),/LINK_AIR_STALE/);
  await assert.rejects(manage('append',{choice:'paper',index:-1}),/LINK_AIR_INPUT/);
  const ack=await state(),key=uuid();
  const append=()=>send(host,'append',round,ack.edition,{choice:'rain',index:-1},key);
  await append();assert((await append()).duplicate);
  await assert.rejects(manage('append',{choice:'rain',index:-1}),/LINK_AIR_STALE/);
  const queued=await state();
  assert.equal(queued.poll.queued,'rain');
  assert.deepEqual(queued.mix.queue,['rain']);
  assert.equal(queued.mix.run,null);
  assert.deepEqual(queued.feed.map(x=>x.kind),['open']);
  await open();
  await assert.rejects(send(a,'vote',round,null,{choice:'paper',change:0}),/LINK_AIR_STALE/);
  await vote(a,'paper');
  await control('end');
  assert.equal(await rows(),0);
  assert.equal((await state()).poll,null);
  assert.equal((await query('select * from warmth_air_private.polls where show_id=$1',[id])).length,0);
  console.log('Private votes, withdrawals, stable cursors, nonce checks, RLS, mute, block, aggregate, host-only queue and end cleanup');
});

await onlyLive(async({host,login,group:[a,b],state,open,vote,manage,send,rows,id,query})=>{
  await open(['pool','garden']);
  await manage('close');
  assert.deepEqual((await state()).poll.counts,[0,0]);
  await assert.rejects(manage('append',{choice:'pool',index:-1}),/LINK_AIR_INPUT/);
  await open(['garden','pool','sunrise','kite']);
  const {round}= (await state()).poll;
  const other=await login('listener0');
  const twins=await Promise.allSettled([a,other].map((user,i)=>send(user,'vote',round,null,
    {change:0,choice:i?'garden':'pool'})));
  assert.equal(twins.filter(x=>x.status==='fulfilled').length,1);
  assert.match(twins.find(x=>x.status==='rejected').reason.message,/LINK_AIR_STALE/);
  assert.equal(await rows(),1);
  const one=(await state(a)).poll;
  assert.equal(one.change,1);
  const second=one.choice==='garden'?'pool':'garden';
  await vote(b,second);
  await manage('close');
  const win=await state();
  assert.deepEqual(win.poll.counts,[1,1,0,0]);
  const edit=async(op,body={},i=-1)=>host.call('air_mix',id,uuid(),host.pid,op,(await state()).edition,i,body);
  for(const track of ['rain','sunrise','orbit','kite','midnight','signal','paper','rain'])
    await edit('append',{track});
  await assert.rejects(send(host,'append',round,win.edition,{choice:second,index:-1}),/LINK_AIR_STALE/);
  await assert.rejects(manage('append',{choice:second,index:-1}),/LINK_AIR_FULL/);
  const full=await state();
  assert.equal(full.poll.queued,undefined);
  assert.equal(full.mix.queue.length,8);
  await edit('advance');
  const playing=await state();
  await assert.rejects(manage('append',{choice:second,index:-1}),/LINK_AIR_STALE/);
  assert.equal((await state()).poll.queued,undefined);
  await query(`update warmth_air_private.entries set cue=clock_timestamp()-interval '51 seconds'
    where show_id=$1 and seq=$2`,[id,playing.mix.run.seq]);
  await assert.rejects(manage('append',{choice:'garden',index:0}),/LINK_AIR_STALE/);
  const both=await login('host');
  const result=await Promise.allSettled([host,both].map((u,i)=>send(u,'append',round,playing.edition,
    {choice:i?one.choice:second,index:1})));
  assert.equal(result.filter(x=>x.status==='fulfilled').length,1);
  assert.match(result.find(x=>x.status==='rejected').reason.message,/LINK_AIR_STALE/);
  const final=await state(a);
  assert.deepEqual(final.mix.run.tracks,[...playing.mix.run.tracks,final.poll.queued]);
  assert(['garden','pool'].includes(final.poll.queued));
  assert.equal(final.mix.run.seq,playing.mix.run.seq);
  assert.deepEqual(final.feed.map(x=>x.kind),['open','play']);
  console.log('Empty round, ties, simultaneous devices, stale index, full queue, rollback, live append and exact playhead');
});

await onlyLive(async({group:[a,b,c],state,open,vote,manage,control,send,rows,id,query,room,create,host})=>{
  await open();
  await vote(a,'rain');
  await control('mute',{pid:a.pid});
  await vote(a,'');
  await assert.rejects(vote(a,'orbit'),/LINK_AIR_MUTED/);
  await manage('cancel');
  const cancelled=(await state()).poll;
  assert.deepEqual(cancelled,{stage:'cancelled',round:cancelled.round,v:1});
  assert.equal(await rows(),0);
  await assert.rejects(manage('close'),/LINK_AIR_STALE/);
  await open();
  for(let i=0;i<20;i++)await vote(b,i%2?'orbit':'rain');
  await assert.rejects(vote(b,'paper'),/LINK_AIR_LIMIT/);
  await vote(b,'');
  assert.equal((await state(b)).poll.change,21);
  await assert.rejects(vote(b,''),/LINK_AIR_STALE/);
  await vote(c,'paper');
  await query(`update public.warmth_link_members set joined_at=joined_at+interval '1 second'
    where room_id=$1 and user_id=$2`,[room,c.pid]);
  await assert.rejects(state(c),/LINK_AIR_ACCESS/);
  await manage('close');
  assert.deepEqual((await state()).poll.counts,[0,0,0]);
  assert.equal(await rows(),0);
  await open();
  await vote(b,'rain');
  const {poll}=await state(b);
  await query(`update warmth_air_private.shows set started=clock_timestamp()-interval '3 hours' where id=$1`,[id]);
  await query(`update warmth_air_private.polls set until_at=clock_timestamp()-interval '1 second' where show_id=$1`,[id]);
  await assert.rejects(send(b,'vote',poll.round,null,{choice:'orbit',change:poll.change}),/LINK_AIR_PHASE/);
  assert.equal((await state()).poll,null);
  const fresh=(await create(host,'下一場')).id;
  const show=()=>host.call('air_state',fresh,null,null);
  await host.call('air_action',fresh,uuid(),'open',{},(await show()).edition);
  await host.call('air_poll',fresh,uuid(),host.pid,'open',0,(await show()).edition,{tracks:['pool','paper']});
  assert.equal(await rows(),0);
  assert.equal((await show()).poll.stage,'open');
  console.log('Muted withdrawal, cancellation, bounded changes, membership change, natural expiry and deferred purge');
});

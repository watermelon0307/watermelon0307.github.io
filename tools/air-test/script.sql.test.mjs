// Only the host-approved caption and melody reach the database. Exercise
// upgrades on a live show, duplicate deliveries and rollback in real PG.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {onAir,uuid} from './db.mjs';
const sql=name=>readFileSync(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8');
const script=sql('20270215_warmth_air_script');
const run=fn=>onAir(async t=>{
  const {pg,id,host,state,control}=t;
  for(const m of ['20270205_warmth_air_duet','20270211_warmth_air_panel','20270212_warmth_air_mix'])await pg.query(sql(m));
  await control('open');
  const before=await state();
  assert.equal(before.mix.script,undefined);
  await pg.query(script);await pg.query(script);
  const upgrade=await state(host,before.cursor);
  assert.equal(upgrade.mix.script,1);
  assert.equal(upgrade.rev,before.rev);
  const send=(u,s,text,track,index=-1,n=uuid(),me=u.pid)=>u.call('air_script',id,n,me,s.scope,s.edition,index,text,track);
  await fn({...t,send,upgrade});
});

await run(async({host,id,login,group:[a,b],state,query,send,upgrade,control,act})=>{
  const fn='public.warmth_link_air_script(uuid,uuid,uuid,text,bigint,int,text,text)';
  const [grants]=await query(`select has_function_privilege('anon',$1,'execute') anon,
    has_function_privilege('service_role',$1,'execute') service,
    has_function_privilege('authenticated',$1,'execute') member`,[fn]);
  assert.deepEqual(grants,{anon:false,service:false,member:true});
  const outside=await login('outside');
  await assert.rejects(send(outside,upgrade,'字','rain'),/LINK_AIR_ACCESS/);
  await assert.rejects(send(a,await state(a),'字','rain'),/LINK_AIR_HOST/);
  await assert.rejects(send(a,upgrade,'字','rain',-1,uuid(),host.pid),/LINK_AIR_ACCESS/);
  await assert.rejects(send(host,{...upgrade,scope:'old'},'字','rain'),/LINK_AIR_STALE/);
  for(const [text,track] of [['',''],[null,'pool'],['字',null],['\t試','pool'],['早\u202e安','pool'],
    ['a'.repeat(321),'pool'],['測試','other'],['開始\n準備','signal'],[' 字 ','']]){
    await assert.rejects(send(host,upgrade,text,track),/LINK_AIR_INPUT/);
  }
  await assert.rejects(send(host,upgrade,'曲目已過期','garden',0),/LINK_AIR_STALE/);
  assert.equal((await state()).rev,upgrade.rev);
  assert.deepEqual((await state(a)).feed.map(e=>e.kind),['open']);
  const [count]=await query("select count(*)::int n from warmth_air_private.actions where show_id=$1 and act='note'",[id]);
  assert.equal(count.n,0);
  const nonce=uuid();
  const other=await login('host');
  const [x,y]=await Promise.all([host,other].map(u=>send(u,upgrade,'潮水又來了','pool',-1,nonce)));
  assert.equal(x.rev,y.rev);assert.notEqual(x.duplicate,y.duplicate);
  await assert.rejects(send(host,upgrade,'另一段','pool',-1,nonce),/LINK_AIR_REUSE/);
  const visible=await state(a);
  assert.deepEqual(visible.feed.map(e=>e.kind),['open','note','play']);
  assert.equal(visible.feed[1].text,'潮水又來了');
  assert.deepEqual(visible.mix.run.tracks,['pool']);
  const initial=await state();
  await act(a,'chat',{text:'喜歡這首'});
  await send(host,initial,'字幕繼續','',0);
  assert.deepEqual((await state(b)).mix.run,visible.mix.run);
  await assert.rejects(send(host,initial,'其他頁面','',0),/LINK_AIR_STALE/);
  const next=await state();
  await b.call('block',host.pid);
  await assert.rejects(send(host,next,'收聽名單不同','rain',0),/LINK_AIR_STALE/);
  const fresh=await state();
  await send(host,fresh,'','rain',0);
  const out=await state(a);
  assert.deepEqual(out.feed.map(e=>e.kind),['open','note','play','chat','note','play']);
  assert(!JSON.stringify(out).includes('收聽名單不同'));
  await assert.rejects(state(b),/LINK_AIR_ACCESS/);
  const closing=await state();
  await control('end');
  await assert.rejects(send(host,closing,'字幕',''),/LINK_AIR_PHASE/);
  assert.equal((await send(host,upgrade,'潮水又來了','pool',-1,nonce)).duplicate,true);
  console.log('Presenter, visibility, input, version and receipt checks. No partial notes or duplicate cues.');
});

await run(async({host,query,id,state,send,group:[a]})=>{
  const edit=async(op,track)=>host.call('air_mix',id,uuid(),host.pid,op,(await state()).edition,-1,{track});
  await edit('append','garden');
  await edit('append','midnight');
  await send(host,await state(),'車站','sunrise');
  const s=await state();
  assert.deepEqual(s.mix.run.tracks,['sunrise','garden','midnight']);
  await query(`update warmth_air_private.entries set cue=clock_timestamp()-interval '57 seconds'
    where show_id=$1 and seq=$2`,[id,s.mix.run.seq]);
  await assert.rejects(send(host,s,'已過期','rain',0),/LINK_AIR_STALE/);
  assert.equal((await state()).rev,s.rev);
  const now=await state();
  await send(host,now,'提早換曲','signal',1);
  assert.deepEqual((await state(a)).mix.run.tracks,['signal','midnight']);
  await query('update warmth_air_private.shows set rev=2399 where id=$1',[id]);
  const last=await state();
  await assert.rejects(send(host,last,'不能留半段','paper',0),/LINK_AIR_LIMIT/);
  assert.equal((await state()).rev,2399);
  assert(!(await state(a)).feed.some(e=>e.text==='不能留半段'));
  console.log('A cue rolls back at the live boundary or show limit and preserves upcoming music.');
});

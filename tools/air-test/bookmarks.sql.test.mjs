// Real isolated Postgres, original membership snapshots and RPC identity.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {onAir,uuid} from './db.mjs';
const sql=name=>readFileSync(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8');
const patch=sql('20270218_warmth_air_bookmarks');
const target=(seq,slot=0,ms=0)=>({seq,slot,ms});
const exercise=fn=>onAir(async t=>{
  const {pg,id,host,state,control,act,group:[a,b]}=t;
  for(const m of ['20270205_warmth_air_duet','20270211_warmth_air_panel','20270212_warmth_air_mix',
    '20270215_warmth_air_script','20270216_warmth_air_poll','20270217_warmth_air_playlist'])await pg.query(sql(m));
  const call=(u,view,op='read',version=null,item={},n=op==='read'?null:uuid(),me=u.pid)=>
    u.call('air_bookmarks',id,me,view.cursor,op,version,n,item);
  await control('open');
  const {rev}=await act(b,'chat',{text:'冬天的海也很藍。'});
  const {rev:line}=await control('cast',{artist:'望潮',text:'刮北風的日子最適合讀信。'});
  await fn({...t,patch,call,guest:target(rev),artist:target(line),end:async()=>{
    await control('end');
    return state(a);
  }});
});
await exercise(async({id,host,call,control,login,end,group:[a,b],artist,guest,query,state,patch,pg})=>{
  const pre=await end();
  assert.equal(pre.bookmarks,undefined);
  await pg.query(patch);await pg.query(patch);
  const current=await state(a,pre.cursor);
  assert.equal(current.bookmarks,1);
  assert.deepEqual(current.feed,pre.feed);
  assert.equal(current.rev,pre.rev);
  const r='public.warmth_link_air_bookmarks(uuid,uuid,text,text,bigint,uuid,jsonb)';
  const [rights]=await query(`select has_function_privilege('anon',$1,'execute') a,
    has_function_privilege('service_role',$1,'execute') s,
    has_function_privilege('authenticated',$1,'execute') u,
    has_table_privilege('authenticated','warmth_air_private.bookmarks','select') raw,
    has_table_privilege('authenticated','warmth_air_private.bookmark_heads','update') head`,[r]);
  assert.deepEqual(rights,{a:false,s:false,u:true,raw:false,head:false});
  await assert.rejects(call(await login('outside'),current),/LINK_AIR_ACCESS/);
  await assert.rejects(call(b,current,'read',null,{},null,a.pid),/LINK_AIR_ACCESS/);
  await assert.rejects(call(a,pre,'put',0,artist),/LINK_AIR_STALE/);
  await assert.rejects(call(a,current,'other'),/LINK_AIR_INPUT/);
  await assert.rejects(call(a,current,'clear',null),/LINK_AIR_INPUT/);
  for(const bad of [null,{},[],{...artist,words:'x'},{...artist,seq:String(artist.seq)},target(0),target(2,1),
    target(artist.seq,0,1),target(artist.seq,1),target(artist.seq,0,-1),target(9000)]){
    await assert.rejects(call(a,current,'put',0,bad),/LINK_AIR_(INPUT|ENTRY)/);
  }
  assert.deepEqual((await call(a,current)).items,[]);
  assert.deepEqual(await query('select * from warmth_air_private.bookmark_heads'),[]);
  const h=await state(host);
  const before=await query('select count(*) n from warmth_air_private.actions');
  const n=uuid(),mirror=await login('listener0');
  const [x,y]=await Promise.all([a,mirror].map(u=>call(u,current,'put',0,artist,n)));
  assert.deepEqual([x.duplicate,y.duplicate].sort(),[false,true]);
  assert.equal(x.used,1);
  assert.deepEqual(x.items,[artist]);
  await assert.rejects(call(a,current,'put',0,guest,n),/LINK_AIR_REUSE/);
  assert.deepEqual((await call(host,h)).items,[]);
  assert.deepEqual((await call(b,await state(b))).items,[]);
  const race=await Promise.allSettled([call(a,current,'put',1,guest),call(mirror,current,'remove',1,artist)]);
  assert.equal(race.filter(e=>e.status==='fulfilled').length,1);
  assert.match(race.find(e=>e.status==='rejected').reason.message,/LINK_AIR_BOOKMARK_REV/);
  const snap=await call(a,current);
  assert.equal(snap.version,2);
  assert.deepEqual(snap,await call(mirror,current));
  assert((await state(a,current.cursor)).same);
  assert((await state(host,h.cursor)).same);
  assert.deepEqual(before,await query('select count(*) n from warmth_air_private.actions'));
  await pg.query(patch);
  assert.deepEqual(await call(a,current),snap);
  await call(a,current,'clear',snap.version);
  await assert.rejects(call(mirror,current,'put',0,artist,n),/LINK_AIR_BOOKMARK_REV/);
  assert.equal((await call(a,current)).version,3);
  assert.deepEqual((await call(a,current)).items,[]);
  console.log('Live upgrade, no leaked fields or side effects, RLS, duplicate and concurrent device edits');
});
await exercise(async({call,group:[a,b,c],control,guest,artist,act,pg,patch,state,query,room,end})=>{
  await pg.query(patch);
  await assert.rejects(call(a,await state(a)),/LINK_AIR_PHASE/);
  const others=[];
  for(let i=0;i<12;i++)others.push(target((await control('note',{text:'第 '+i+' 封信。'})).rev));
  const view=await end();
  let marks=await call(a,view,'put',0,guest);
  for(const item of others.slice(0,11))marks=await call(a,view,'put',marks.version,item);
  await assert.rejects(call(a,view,'put',marks.version,others[11]),/LINK_AIR_BOOKMARK_FULL/);
  assert.equal(marks.items.length,12);
  await call(c,await state(c),'put',0,guest);
  await a.call('block',b.pid);
  await assert.rejects(call(a,view),/LINK_AIR_STALE/);
  const blocked=await state(a);
  const reduced=await call(a,blocked);
  assert.equal(reduced.items.length,11);assert.equal(reduced.used,12);
  assert(!reduced.items.some(x=>x.seq===guest.seq));
  await assert.rejects(call(a,blocked,'put',marks.version,guest),/LINK_AIR_ENTRY/);
  await a.call('unblock',b.pid);
  assert.equal((await call(a,await state(a))).items.length,12);
  await act(b,'erase',{seq:guest.seq});
  await assert.rejects(call(a,view),/LINK_AIR_STALE/);
  const erased=await state(a);
  assert.equal((await call(a,erased)).used,11);
  assert.equal((await call(c,await state(c))).used,0);
  await assert.rejects(call(a,erased,'put',marks.version,guest),/LINK_AIR_ENTRY/);
  marks=await call(a,erased,'put',marks.version,artist);
  assert.equal(marks.items[0].seq,artist.seq);
  marks=await call(a,erased,'remove',marks.version,artist);
  assert.equal(marks.used,11);
  await a.call('leave',room);
  assert.deepEqual(await query('select seq from warmth_air_private.bookmarks where pid=$1',[a.pid]),[]);
  assert.deepEqual(await query('select version from warmth_air_private.bookmark_heads where pid=$1',[a.pid]),[]);
  await query('insert into public.warmth_link_members(room_id,user_id) values($1,$2)',[room,a.pid]);
  await assert.rejects(call(a,erased),/LINK_AIR_ACCESS/);
  console.log('Twelve positions per member, bilateral block, erasure, release, leave and rejoin');
});
await exercise(async({call,state,group:[a],id,host,pg,patch,query,end})=>{
  const first=await state();
  await pg.query(patch);
  const live=await state();
  assert.equal(live.bookmarks,undefined);
  assert.deepEqual(live.mix,first.mix);
  assert.equal(live.cursor,first.cursor);
  const tracks=['orbit','paper','orbit'];
  await host.call('air_playlist',id,uuid(),host.pid,live.scope,live.edition,-1,{tracks});
  await host.call('air_mix',id,uuid(),host.pid,'advance',(await state()).edition,-1,{});
  const [{seq}]=await query(`update warmth_air_private.entries set cue=clock_timestamp()-interval '53 seconds'
    where show_id=$1 and kind='play' returning seq::int`,[id]);
  const ended=await end();
  const {ms}=ended.feed.find(x=>x.seq===seq).played;
  assert(ms>=53000&&ms<60000);
  const part=target(seq,1,ms-48001);
  const one=await call(a,ended,'put',0,target(seq,0,47999));
  const two=await call(a,ended,'put',one.version,part);
  assert.deepEqual(two.items,[part,target(seq,0,47999)]);
  const next=await call(a,ended,'put',two.version,target(seq,1,900));
  assert.equal(next.used,2);
  await assert.rejects(call(a,ended,'remove',next.version,part),/LINK_AIR_BOOKMARK_REV/);
  for(const bad of [target(seq,1,ms-48000),target(seq,2),target(seq,0,48000),target(seq,0,1.1)]){
    await assert.rejects(call(a,ended,'put',next.version,bad),/LINK_AIR_(INPUT|ENTRY)/);
  }
  assert.deepEqual((await call(a,ended)).items,[target(seq,1,900),target(seq,0,47999)]);
  console.log('Identical live state, repeated tracks, withheld queue and last audible millisecond');
});

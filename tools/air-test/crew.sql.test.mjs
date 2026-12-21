import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {onAir,uuid} from './db.mjs';
const sql=name=>readFileSync(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8');
const patch=sql('20270219_warmth_air_crew');
const exercise=fn=>onAir(async t=>{
  const {host,room,id,pg,control,group:[a],state}=t;
  for(const m of ['20270205_warmth_air_duet','20270211_warmth_air_panel','20270212_warmth_air_mix',
    '20270215_warmth_air_script','20270216_warmth_air_poll','20270217_warmth_air_playlist','20270218_warmth_air_bookmarks']){
    await pg.query(sql(m));
  }
  await control('open');
  const page=(viewer,show=id)=>viewer.call('air_state',show,null,null);
  const lobby=async u=>(await u.call('air_list')).rooms.find(r=>r.id===room)?.crew;
  const seat=async(u,show=id)=>{
    const {duet}=await page(u,show);
    return duet.seat||duet.seats?.find(p=>p.id===u.pid);
  };
  const desk=async(user,action,peer,code=null,show=id,body={})=>
    user.call('air_duet',show,uuid(),user.pid,action,peer.pid,code,(await page(user,show)).edition,body);
  const open=async(peer,mode='panel',show=id)=>{
    await desk(host,mode,peer,null,show);
    const {ticket}=await seat(peer,show);
    await desk(peer,'accept',peer,ticket,show);
    return ticket;
  };
  const change=(viewer,op,peer,key,show=id,n=uuid(),me=viewer.pid)=>viewer.call('air_crew',show,n,me,op,peer.pid,key);
  const pair=async(peer,show=id)=>(await page(host,show)).crew.pairs.find(c=>c.id===peer.pid);
  const ask=async peer=>{
    const ticket=await open(peer);
    await change(peer,'ask',peer,ticket);
    return pair(peer);
  };
  const agree=async peer=>{
    const p=await ask(peer);
    await change(host,'keep',peer,p.key);
    return pair(peer);
  };
  const before=await state(a);
  await pg.query(patch);await pg.query(patch);
  await fn({...t,before,desk,seat,open,ask,agree,pair,lobby,change,page});
});

await exercise(async({host,room,id,pg,group:[a,b,c],query,login,state,desk,before,control,page,create,seat,pair,lobby,change})=>{
  const rights='public.warmth_link_air_crew(uuid,uuid,uuid,text,uuid,uuid)';
  const [access]=await query(`select has_function_privilege('anon',$1,'execute') anon,
    has_function_privilege('service_role',$1,'execute') service,
    has_function_privilege('authenticated',$1,'execute') member,
    has_table_privilege('authenticated','warmth_air_private.crew','select') raw`,[rights]);
  assert.deepEqual(access,{anon:false,service:false,member:true,raw:false});
  const up=await state(a);
  assert.equal(up.crew.v,1);
  assert.deepEqual(before.duet,up.duet);assert.deepEqual(before.mix,up.mix);assert.deepEqual(before.poll,up.poll);
  assert(!(await state(a,before.cursor)).same);
  await desk(host,'offer',a);
  const {ticket}=await seat(a);
  await assert.rejects(change(a,'ask',a,ticket),/LINK_AIR_DESK/);
  assert.equal((await state(a)).crew.eligible,false);
  await desk(a,'accept',a,ticket);
  const snapshot=await state(b),mine=await state(a);
  assert.equal(mine.crew.eligible,true);
  assert.equal((await state(host)).crew.eligible,false);
  await assert.rejects(change(a,'ask',a,uuid()),/LINK_AIR_CREW/);
  await assert.rejects(change(b,'ask',a,ticket),/LINK_AIR_ACCESS/);
  await assert.rejects(change(host,'ask',a,ticket),/LINK_AIR_DESK/);
  await assert.rejects(change(a,'ask',a,ticket,id,uuid(),host.pid),/LINK_AIR_ACCESS/);
  await assert.rejects(change(a,'other',a,ticket),/LINK_AIR_INPUT/);
  const twin=await login('listener0'),nonce=uuid();
  const retries=await Promise.all([a,twin].map(u=>change(u,'ask',a,ticket,id,nonce)));
  assert.deepEqual(retries.map(x=>x.duplicate).sort(),[false,true]);
  await assert.rejects(change(a,'drop',a,ticket,id,nonce),/LINK_AIR_REUSE/);
  const pending=await pair(a);
  assert(!pending.agreed);assert.notEqual(pending.key,ticket);
  assert.equal((await state(a)).crew.eligible,false);
  assert.equal((await state(a)).crew.pairs[0].name,host.me.nickname);
  assert.equal(pending.name,a.me.nickname);
  assert.deepEqual(await lobby(host),[]);
  assert.deepEqual(await lobby(a),[]);
  assert.deepEqual((await state(b)).crew.pairs,[]);
  assert((await state(b,snapshot.cursor)).same);
  assert.equal((await state(a)).edition,mine.edition);
  await assert.rejects(change(a,'keep',a,pending.key),/LINK_AIR_DESK/);
  await assert.rejects(change(c,'drop',a,pending.key),/LINK_AIR_ACCESS/);
  await assert.rejects(change(host,'keep',a,ticket),/LINK_AIR_CREW/);
  const keep=uuid();
  await change(host,'keep',a,pending.key,id,keep);
  assert.equal((await change(host,'keep',a,pending.key,id,keep)).duplicate,true);
  const team=await pair(a);
  assert(team.agreed);
  assert.notEqual(team.key,pending.key);
  await assert.rejects(change(a,'drop',a,pending.key),/LINK_AIR_CREW/);
  assert.deepEqual(await lobby(host),[team]);
  assert.deepEqual(await lobby(b),[]);
  assert((await state(b,snapshot.cursor)).same);
  assert.deepEqual((await state()).feed,mine.feed.map(e=>({...e,mine:e.author===host.pid})));
  await pg.query(patch);
  assert.deepEqual(await pair(a),team);
  await control('end');
  assert.equal((await state()).bookmarks,1);
  assert.equal((await state(a)).crew,undefined);
  assert.equal((await lobby(a)).length,1);
  const {id:next}=await create();
  const start=await page(host,next);
  await host.call('air_action',next,uuid(),'open',{},start.edition);
  assert.deepEqual(await pair(a,next),team);
  assert.equal(await seat(a,next),undefined);
  await assert.rejects(desk(a,'note',a,ticket,next,{text:'不可沿用上一場的主持席'}),/LINK_AIR_DESK/);
  await assert.rejects(change(host,'drop',a,team.key,next),/LINK_AIR_CREW/);
  await desk(host,'panel',a,null,next);
  const again=await seat(a,next);
  assert.equal(again.active,false);
  assert.notEqual(again.ticket,ticket);
  await desk(a,'accept',a,again.ticket,next);
  await change(a,'drop',a,team.key);
  assert.equal((await lobby(host)).length,0);
  assert.equal((await page(host,next)).crew.pairs.length,0);
  assert((await seat(a,next)).active);
  await desk(a,'note',a,again.ticket,next,{text:'這一場有自己的授權'});
  assert((await page(host,next)).feed.some(e=>e.text==='這一場有自己的授權'));
  console.log('Bilateral consent, private scope and nonce, new invitation per show, no permission inheritance');
});
await exercise(async({group:[a,b,c],host,control,desk,seat,ask,agree,pair,query,id,lobby,change,state})=>{
  const first=await ask(a),second=await ask(b),other=await agree(c);
  assert.equal((await state(a)).crew.pairs.length,1);
  assert.deepEqual((await state(a)).crew.pairs.map(p=>p.id),[a.pid]);
  await change(host,'drop',a,first.key);
  assert.equal((await state(a)).crew.eligible,false);
  await assert.rejects(change(a,'ask',a,(await seat(a)).ticket),/LINK_AIR_CREW/);
  await assert.rejects(change(host,'keep',a,first.key),/LINK_AIR_CREW/);
  await query("update warmth_air_private.duets set offered=clock_timestamp()-interval '1 hour',expires=clock_timestamp()-interval '1 second' where show_id=$1 and partner=$2",[id,b.pid]);
  assert.equal(await pair(b),undefined);
  await assert.rejects(change(host,'keep',b,second.key),/LINK_AIR_DESK/);
  assert.deepEqual(await lobby(host),[other]);
  await desk(c,'close',c,(await seat(c)).ticket);
  assert.deepEqual(await lobby(host),[other]);
  await control('mute',{pid:c.pid});
  assert.deepEqual(await lobby(host),[]);
  await control('end');
  assert.deepEqual(await query('select * from warmth_air_private.crew'),[]);
  console.log('One request per accepted seat, expiry, decline and mute');
});
await exercise(async({host,group:[a,b,c],query,lobby,agree,room,state,change})=>{
  const one=await agree(a),two=await agree(b),three=await agree(c);
  assert.equal((await lobby(host)).length,3);
  await a.call('block',host.pid);
  await a.call('unblock',host.pid);
  await query('update public.warmth_link_friends set invites_on=false where user_id=$1 and friend_id=$2',[host.pid,b.pid]);
  await query('update public.warmth_link_friends set invites_on=true where user_id=$1 and friend_id=$2',[host.pid,b.pid]);
  assert.deepEqual(await lobby(host),[three]);
  await assert.rejects(change(host,'drop',b,two.key),/LINK_AIR_CREW/);
  await c.call('leave',room);
  await query('insert into public.warmth_link_members(room_id,user_id) values($1,$2)',[room,c.pid]);
  assert.deepEqual(await lobby(host),[]);
  assert.deepEqual(await lobby(c),[]);
  assert.deepEqual(await query('select * from warmth_air_private.crew'),[]);
  assert(!JSON.stringify((await state()).crew).includes(one.key));
  console.log('Re-enabling invitations, unblocking and rejoining cannot restore consent');
});

await exercise(async({host,group:[a,b,c],query,lobby,agree,ask,desk,seat,pair,room,change})=>{
  const p=await ask(a);
  const active=await agree(b);
  const left=await agree(c);
  const competing=await Promise.allSettled([change(host,'keep',a,p.key),change(a,'drop',a,p.key)]);
  assert.equal(competing.filter(result=>result.status==='fulfilled').length,1);
  assert.match(competing.find(result=>result.status==='rejected').reason.message,/LINK_AIR_CREW/);
  if(await pair(a))await change(a,'drop',a,(await pair(a)).key);
  await query('update public.warmth_link_friends set messages_on=false where user_id=$1 and friend_id=$2',[b.pid,host.pid]);
  await query('update public.warmth_link_friends set messages_on=true where user_id=$1 and friend_id=$2',[b.pid,host.pid]);
  assert.deepEqual(await lobby(host),[left]);
  await assert.rejects(change(b,'drop',b,active.key),/LINK_AIR_CREW/);
  await query('update public.warmth_link_rooms set owner_id=$1 where id=$2',[a.pid,room]);
  await query('update public.warmth_link_rooms set owner_id=$1 where id=$2',[host.pid,room]);
  assert.deepEqual(await lobby(c),[]);
  assert.deepEqual(await lobby(host),[]);
  assert.deepEqual(await query('select * from warmth_air_private.crew'),[]);
  console.log('Simultaneous withdrawal vs approval, disabled messages and group ownership changes');
});

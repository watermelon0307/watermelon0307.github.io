import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {uuid} from './db.mjs';
import {exercise} from './crew-db.mjs';
const upgrade=readFileSync(new URL('../../supabase/migrations/20270220_warmth_air_shifts.sql',import.meta.url),'utf8');

const booking=(fn,count=3)=>exercise(async t=>{
  const {host,pg,query,create,room,control,group,page,agree,desk,seat}=t;
  const schedule=async (mins=45)=>{
    const time=new Date(Date.now()+mins*60000).toISOString();
    const {id}=await create(host,'山上的星光',uuid(),'radio',time);
    const read=u=>page(u,id);
    const get=async (u=host)=>(await read(u)).shifts?.pairs??[];
    const pair=async (p,u=host)=>(await get(u)).find(x=>x.id===p.pid);
    const command=(viewer,op,p,key,n=uuid(),me=viewer.pid,due=time)=>viewer.call('air_shift',id,n,me,op,p.pid,key,due);
    const send=async (viewer,op,p,n)=>command(viewer,op,p,(await pair(p,viewer))?.key,n);
    const start=async(op='open')=>host.call('air_action',id,uuid(),op,{},(await read(host)).edition);
    const list=async u=>(await u.call('air_list',room)).shows.find(s=>s.id===id);
    return {id,time,get,pair,command,send,read,start,list};
  };
  // Use real accepted text desks in the older schema. No fixture can
  // bypass crew admission or obtain a writing grant from the new table.
  for(const [n,peer] of group.entries()){
    if(n===3)await desk(group[0],'close',group[0],(await seat(group[0])).ticket);
    await agree(peer);
  }
  await control('end');
  const plan=await schedule();
  const initial=await plan.read(host);
  assert(!initial.shifts);
  await pg.query(upgrade);await pg.query(upgrade);
  await fn({...t,plan,schedule,initial});
},count);

await booking(async({plan:p,initial,host,group:[a,b,c],query,pg,room,login,seat,desk})=>{
  const rights='public.warmth_link_air_shift(uuid,uuid,uuid,text,uuid,uuid,timestamptz)';
  const [access]=await query(`select has_function_privilege('anon',$1,'execute') anon,
    has_function_privilege('service_role',$1,'execute') service,
    has_function_privilege('authenticated',$1,'execute') member,
    has_table_privilege('authenticated','warmth_air_private.shifts','select') raw`,[rights]);
  assert.deepEqual(access,{anon:false,service:false,member:true,raw:false});
  const stranger=await login('other');
  const before=await p.read(b),after=await p.read(host);
  assert.equal(after.rev,initial.rev);
  assert.equal(after.edition,initial.edition);
  assert.equal(after.shifts.pairs.length,3);
  assert.deepEqual(await p.get(a),[]);
  const key=(await p.pair(a)).key,n=uuid();
  await assert.rejects(p.command(stranger,'yes',a,key),/LINK_AIR_ACCESS/);
  await assert.rejects(p.command(a,'ask',a,key),/LINK_AIR_SHIFT/);
  await assert.rejects(p.command(host,'ask',a,key,n,a.pid),/LINK_AIR_ACCESS/);
  await assert.rejects(p.command(host,'ask',a,key,n,host.pid,new Date().toISOString()),/LINK_AIR_SHIFT/);
  await assert.rejects(p.command(host,'ask',a,(await p.pair(b)).key),/LINK_AIR_SHIFT/);
  const other=await login('host');
  const acks=await Promise.all([host,other].map(u=>p.command(u,'ask',a,key,n)));
  assert.deepEqual(acks.map(r=>r.duplicate).sort(),[false,true]);
  const ask=await p.pair(a,a);
  assert.equal(ask.stage,'asked');assert.notEqual(ask.key,key);
  assert.equal(ask.name,host.me.nickname);
  assert.deepEqual((await p.list(a)).shifts.pairs,[ask]);
  assert.equal((await p.list(c)).shifts,undefined);
  assert.deepEqual((await p.read(host)).feed,initial.feed);
  assert.equal((await p.read(host)).edition,initial.edition);
  assert((await b.call('air_state',p.id,before.cursor)).same);
  await assert.rejects(p.command(host,'cancel',a,ask.key,n),/LINK_AIR_REUSE/);
  await assert.rejects(p.command(host,'yes',a,ask.key),/LINK_AIR_SHIFT/);
  await assert.rejects(p.command(b,'yes',a,ask.key),/LINK_AIR_ACCESS/);
  await assert.rejects(p.command(a,'yes',a,key),/LINK_AIR_SHIFT/);
  const reply=uuid();
  await p.command(a,'yes',a,ask.key,reply);
  assert((await p.command(a,'yes',a,ask.key,reply)).duplicate);
  const ready=await p.pair(a);
  assert.equal(ready.stage,'ready');
  assert.notEqual(ready.key,ask.key);
  await assert.rejects(p.command(host,'cancel',a,ask.key),/LINK_AIR_SHIFT/);
  await p.send(host,'ask',b);
  await pg.query(upgrade);
  assert.deepEqual(await p.pair(a),ready);
  await p.start();
  assert.deepEqual(await p.get(),[{...ready,key:null}]);
  assert.equal((await p.get(a))[0].key,null);
  assert.deepEqual(await p.get(b),[]);
  const noSeat=await seat(a,p.id);
  assert(!noSeat?.active);
  await assert.rejects(p.command(a,'withdraw',a,ready.key),/LINK_AIR_SHIFT/);
  await assert.rejects(desk(a,'note',a,ready.key,p.id,{text:'不應出現'}),/LINK_AIR_/);
  await desk(host,'panel',a,null,p.id);
  const offered=await seat(a,p.id);
  assert(!offered.active);assert.notEqual(offered.ticket,ready.key);
  await desk(a,'accept',a,offered.ticket,p.id);
  assert((await seat(a,p.id)).active);
  await p.start('end');
  assert.equal((await p.read(host)).shifts,undefined);
  assert.deepEqual(await query('select * from warmth_air_private.shifts'),[]);
  console.log('Private schedule, duplicate receipts, approval rotation, no live privileges, lifecycle and idempotent upgrade');
});

await booking(async({host,group:[a,b,c,d],plan:p,query,login})=>{
  await p.send(host,'ask',a);
  await p.send(host,'ask',b);
  const another=await login('host');
  const race=await Promise.allSettled([p.send(host,'ask',c),p.send(another,'ask',d)]);
  assert.equal(race.filter(r=>r.status==='fulfilled').length,1);
  assert.match(race.find(r=>r.status==='rejected').reason.message,/LINK_AIR_SHIFT_FULL/);
  const left=race[0].status==='fulfilled'?d:c;
  assert.deepEqual(await p.get(left),[]);
  assert.equal((await p.get()).filter(v=>v.stage==='asked').length,3);
  const second=await login('listener0');
  const alternate=(await p.pair(a,a)).key;
  const answer=await Promise.allSettled([
    p.command(a,'yes',a,alternate),p.command(second,'no',a,alternate)]);
  assert.equal(answer.filter(r=>r.status==='fulfilled').length,1);
  assert.match(answer.find(r=>r.status==='rejected').reason.message,/LINK_AIR_SHIFT/);
  if((await p.pair(a)).stage==='ready')await p.send(a,'withdraw',a);
  assert.equal((await p.pair(a)).stage,'closed');
  await assert.rejects(p.command(host,'ask',a,alternate),/LINK_AIR_SHIFT/);
  assert.deepEqual(await p.get(a),[]);
  await p.send(host,'ask',left);
  const before=await p.pair(b,b);
  await p.send(host,'cancel',b);
  await assert.rejects(p.command(b,'yes',b,before.key),/LINK_AIR_SHIFT/);
  await p.send(left,'no',left);
  assert.equal((await p.pair(left)).stage,'closed');
  await p.start('cancel');
  assert.equal((await p.read(host)).phase,'cancelled');
  assert.deepEqual(await query('select * from warmth_air_private.shifts'),[]);
  console.log('Final opening race, independent device answers, decline, cancel, withdrawals and no re-invitations');
},4);

await booking(async({host,group:[a,b,c],plan:p,room,lobby,query,change})=>{
  for(const peer of [a,b,c]){
    await p.send(host,'ask',peer);
    await p.send(peer,'yes',peer);
  }
  const token=await p.pair(a);
  const crew=(await lobby(a))[0];
  await change(a,'drop',a,crew.key);
  assert.deepEqual(await p.get(a),[]);
  await assert.rejects(p.command(host,'cancel',a,token.key),/LINK_AIR_SHIFT/);
  await query('update public.warmth_link_friends set messages_on=false where user_id=$1 and friend_id=$2',[b.pid,host.pid]);
  await query('update public.warmth_link_friends set messages_on=true where user_id=$1 and friend_id=$2',[b.pid,host.pid]);
  assert.deepEqual((await p.get()).map(x=>x.id),[c.pid]);
  await c.call('leave',room);
  await query('insert into public.warmth_link_members(room_id,user_id) values($1,$2)',[room,c.pid]);
  await assert.rejects(p.read(c),/LINK_AIR_ACCESS/);
  assert.deepEqual(await p.get(),[]);
  assert.deepEqual(await query('select * from warmth_air_private.shifts'),[]);
  console.log('New crew, friendship or membership never inherit old acceptances');
});

await booking(async({host,group:[a,b],plan:p,schedule,query})=>{
  await p.send(host,'ask',a);
  const old=await p.pair(a);
  await query("update warmth_air_private.shows set due=due+interval '5 minutes' where id=$1",[p.id]);
  assert.equal((await p.pair(a)).stage,'free');
  await assert.rejects(p.command(a,'yes',a,old.key),/LINK_AIR_SHIFT/);
  const late=await schedule(-1);
  assert.deepEqual(await late.get(host),[]);
  const key=(await p.pair(b)).key;
  await assert.rejects(late.command(host,'ask',b,key),/LINK_AIR_SHIFT/);
  const early=await schedule();
  await early.send(host,'ask',a);
  await early.send(host,'ask',b);
  const token=await early.pair(b);
  await early.send(a,'yes',a);
  const accepted=await early.pair(a);
  await early.start();
  await assert.rejects(early.command(b,'yes',b,token.key),/LINK_AIR_SHIFT/);
  assert.deepEqual(await early.get(),[{...accepted,key:null}]);
  await a.call('block',host.pid);
  await a.call('unblock',host.pid);
  assert.deepEqual(await early.get(),[]);
  assert.deepEqual(await query('select * from warmth_air_private.shifts'),[]);
  console.log('Changed start time, overdue availability, early broadcast, blocked then unblocked');
});

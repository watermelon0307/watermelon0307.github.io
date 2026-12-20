import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {onAir,uuid} from './db.mjs';
const sql=readFileSync(new URL('../../supabase/migrations/20270205_warmth_air_duet.sql',import.meta.url),'utf8');
const eligible=async(fn,count=3)=>onAir(async t=>{
  const {pg,id,query,host,state,control}=t;
  const upgrade=()=>pg.query(sql);
  const before=await state();
  await upgrade();await upgrade();
  const after=await state();
  assert.equal(after.id,before.id);assert.equal(after.rev,before.rev);
  assert.equal(after.duet.v,1);
  const send=(u,op,peer,seat,edition,body={},nonce=uuid(),me=u.pid)=>
    u.call('air_duet',id,nonce,me,op,peer.pid,seat?.ticket??null,edition,body);
  const invite=async u=>send(host,'offer',u,null,(await state()).edition);
  const accept=async u=>{const s=await state(u);return send(u,'accept',u,s.duet.seat,s.edition);};
  const start=async u=>{
    await invite(u);await accept(u);return state(u);
  };
  const off=async user=>query("update public.warmth_link_friends set invites_on=false where user_id=$1 and friend_id=$2",[user.pid,host.pid]);
  const on=async user=>query("update public.warmth_link_friends set invites_on=true where user_id=$1 and friend_id=$2",[user.pid,host.pid]);
  await fn({...t,upgrade,send,invite,accept,start,off,on,open:()=>control('open')});
},count);
await eligible(async({host,group:[a,b,c],query,state,login,id,room,act,send,open,control,upgrade,invite,accept,off,on})=>{
  const outside=await login('outside');
  const fn='public.warmth_link_air_duet(uuid,uuid,uuid,text,uuid,uuid,bigint,jsonb)';
  const [access]=await query(`select has_function_privilege('anon',$1,'execute') anon,
    has_function_privilege('authenticated',$1,'execute') signed,
    has_function_privilege('service_role',$1,'execute') service,
    (select relrowsecurity from pg_class where oid='warmth_air_private.duets'::regclass) rls`,[fn]);
  assert.deepEqual(access,{anon:false,signed:true,service:false,rls:true});
  await assert.rejects(a.c.query('select * from warmth_air_private.duets'),/permission denied/);
  await assert.rejects(invite(a),/LINK_AIR_PHASE/);
  await open();
  await assert.rejects(invite(outside),/LINK_AIR_DESK/);
  await assert.rejects(invite(host),/LINK_AIR_ACCESS/);
  await off(a);
  await assert.rejects(invite(a),/LINK_AIR_DESK/);
  await on(a);
  const initial=await state(),e=initial.edition,n=uuid();
  await assert.rejects(send(a,'offer',a,null,e),/LINK_AIR_DESK/);
  await assert.rejects(send(host,'offer',a,null,e,{message:'private'}),/LINK_AIR_INPUT/);
  await assert.rejects(send(host,'offer',a,null,e,{},uuid(),c.pid),/LINK_AIR_ACCESS/);
  const [x,y]=await Promise.all([send(host,'offer',a,null,e,{},n),send(host,'offer',a,null,e,{},n)]);
  assert.equal(Number(x.duplicate)+Number(y.duplicate),1);
  assert.equal(x.rev,y.rev);
  await assert.rejects(send(host,'offer',c,null,e,{},n),/LINK_AIR_REUSE/);
  const owner=await state(),pending=await state(a),seat=pending.duet.seat;
  assert(seat.mine&&!seat.active&&seat.ticket);
  assert.equal(owner.duet.seat.ticket,seat.ticket);
  assert.deepEqual((await state(b)).duet,{v:1});
  assert(!JSON.stringify(await b.call('air_list')).includes(seat.ticket));
  assert.equal(pending.roster,null);assert.equal(pending.host,false);
  assert.equal(pending.feed.length,initial.feed.length);
  assert.equal((await state(a,pending.cursor)).same,true);
  await assert.rejects(send(b,'accept',a,seat,pending.edition),/LINK_AIR_ACCESS/);
  await assert.rejects(send(host,'accept',a,seat,pending.edition),/LINK_AIR_DESK/);
  await assert.rejects(send(a,'note',a,seat,pending.edition,{text:'提早'}),/LINK_AIR_DESK/);
  await assert.rejects(invite(c),/LINK_AIR_DESK/);
  await assert.rejects(send(a,'accept',a,{ticket:uuid()},pending.edition),/LINK_AIR_DESK/);
  await accept(a);
  const active=await state(a,pending.cursor),audience=await state(b);
  assert(active.duet.seat.active&&active.duet.seat.mine&&!active.host);
  assert(!active.roster);
  assert(audience.duet.seat.active&&!audience.duet.seat.mine);
  assert(!audience.duet.seat.ticket&&!audience.duet.tried);
  assert.equal(audience.duet.seat.id,a.pid);
  for(const op of ['end','allow','mute','pin','play','open','stop','cast','note']){
    await assert.rejects(act(a,op,{},active.edition),/LINK_AIR_HOST/);
  }
  for(const op of ['erase','play','end','allow','permission']){
    await assert.rejects(send(a,op,a,seat,active.edition),/LINK_AIR_INPUT/);
  }
  await assert.rejects(send(a,'note',a,seat,active.edition,{text:'短箋',actor:host.pid}),/LINK_AIR_INPUT/);
  await assert.rejects(send(a,'cast',a,seat,active.edition,{text:'短箋'}),/LINK_AIR_INPUT/);
  await assert.rejects(send(a,'cast',a,seat,active.edition,{text:'字'.repeat(641),artist:'名字'}),/LINK_AIR_INPUT/);
  const body={text:'雨天去聽音樂吧。'},nonce=uuid();
  await send(a,'note',a,seat,active.edition,body,nonce);
  assert((await send(a,'note',a,seat,active.edition,body,nonce)).duplicate);
  await assert.rejects(send(a,'note',a,seat,active.edition,body),/LINK_AIR_STALE/);
  const part={text:'雨落在公車站的屋簷。',artist:'阿羽'};
  const entry=await send(a,'cast',a,seat,(await state(a)).edition,part);
  await upgrade();
  const projection=await state(b);
  assert.equal(projection.feed.filter(row=>row.text===body.text).length,1);
  const cast=projection.feed.at(-1);
  assert.equal(cast.author,a.pid);assert.equal(cast.seq,entry.rev);
  assert.equal(cast.artist,part.artist);assert.equal(cast.text,part.text);
  assert.equal(cast.kind,'cast');assert.equal(cast.cohost,true);
  await assert.rejects(act(b,'erase',{seq:cast.seq}),/LINK_AIR_ENTRY/);
  await act(a,'erase',{seq:cast.seq});
  assert(!(await state()).feed.some(i=>i.seq===cast.seq));
  await send(a,'close',a,seat,pending.edition);
  assert(!(await state()).duet.seat);
  await assert.rejects(invite(a),/LINK_AIR_DESK/);
  await assert.rejects(send(a,'note',a,seat,(await state()).edition,body),/LINK_AIR_DESK/);
  const [posts]=await query('select count(*)::integer n from public.warmth_link_messages where room_id=$1 and body=$2',[room,body.text]);
  assert.equal(posts.n,0);
  await invite(c);
  const withdrawal=(await state()).duet.seat;
  await send(host,'close',c,withdrawal,e);
  await assert.rejects(send(c,'accept',c,withdrawal,(await state()).edition),/LINK_AIR_DESK/);
  await control('end');
  console.log('Offer privacy, consent, separate attribution, permissions, stale editions, retry, removal and withdrawal passed.',id.length);
});

await eligible(async({host,group:[a,b,c,d,e,f],id,room,query,open,state,control,invite,start,send,off,on,friend})=>{
  await open();
  const noSeat=async(u,seat)=>{
    assert(!(await state()).duet.seat);
    assert(!(await state(u)).duet.seat);
    await assert.rejects(send(u,'note',u,seat,(await state()).edition,{text:'舊授權'}),/LINK_AIR_DESK/);
  };
  const one=await start(a);
  await off(a);
  const lost=await state(a,one.cursor);
  assert(!lost.same&&!lost.duet.seat);
  await on(a);
  await noSeat(a,one.duet.seat);
  const two=await start(b);
  await control('mute',{pid:b.pid});
  await control('allow',{pid:b.pid});
  await noSeat(b,two.duet.seat);
  const three=await start(c);
  await c.call('block',host.pid);
  await assert.rejects(state(c),/LINK_AIR_ACCESS/);
  await c.call('unblock',host.pid);
  await friend(host,c);
  await noSeat(c,three.duet.seat);
  const four=await start(d);
  await query('update public.warmth_link_members set joined_at=joined_at+interval \'1 second\' where room_id=$1 and user_id=$2',[room,d.pid]);
  assert(!(await state()).duet.seat);
  await assert.rejects(state(d),/LINK_AIR_ACCESS/);
  await assert.rejects(send(d,'note',d,four.duet.seat,four.edition,{text:'已換身分'}),/LINK_AIR_ACCESS/);
  const five=await start(e);
  await send(e,'note',e,five.duet.seat,five.edition,{text:'海邊'});
  const s=await state(f);
  assert.equal(s.feed.at(-1).text,'海邊');
  await f.call('block',e.pid);
  const redacted=await state(f,s.cursor);
  assert(!redacted.same&&!redacted.duet.seat);
  assert(!redacted.feed.some(x=>x.author===e.pid));
  assert((await state()).duet.seat.active);
  await control('end');
  assert.equal((await state()).phase,'ended');
  assert(!(await state(e)).duet.seat);
  assert.equal((await query('select 1 from warmth_air_private.duets where show_id=$1 and closed is null',[id])).length,0);
  assert(!(await state(f)).feed.some(x=>x.author===e.pid));
  console.log('Invitation disabled, muted, blocked, rejoined, viewer-specific filtering, restored friendship and ended show passed.');
},6);

await eligible(async({host,group:[a,b,c,d,e],id,query,open,state,send,invite,start})=>{
  await open();
  const e0=(await state()).edition;
  const race=await Promise.allSettled([a,b].map(u=>send(host,'offer',u,null,e0)));
  assert.equal(race.filter(r=>r.status==='fulfilled').length,1);
  const [u,v]=race[0].status==='fulfilled'?[a,b]:[b,a];
  const initial=await state(u);
  await send(u,'close',u,initial.duet.seat,initial.edition);
  await assert.rejects(invite(u),/LINK_AIR_DESK/);
  await invite(v);
  const before=await state(v);
  await query("update warmth_air_private.duets set offered=now()-interval '11 minutes',expires=now()-interval '1 second' where show_id=$1 and closed is null",[id]);
  assert(!(await state(v,before.cursor)).same);
  assert(!(await state()).duet.seat);
  await assert.rejects(send(v,'accept',v,before.duet.seat,before.edition),/LINK_AIR_DESK/);
  const active=await start(c);
  await query("update warmth_air_private.duets set offered=now()-interval '55 minutes',expires=now()-interval '1 second' where show_id=$1 and closed is null",[id]);
  await assert.rejects(send(c,'cast',c,active.duet.seat,active.edition,{text:'舊句',artist:'旅人'}),/LINK_AIR_DESK/);
  const next=await start(d);
  const competing=await Promise.allSettled([
    send(host,'close',d,next.duet.seat,next.edition),
    send(d,'note',d,next.duet.seat,next.edition,{text:'同時送達'})
  ]);
  assert.equal(competing[0].status,'fulfilled');
  const result=await state(d);
  assert(!result.duet.seat);
  assert(result.feed.filter(x=>x.text==='同時送達').every(x=>x.seq<competing[0].value.rev));
  const end=await start(e);
  await query('update warmth_air_private.shows set rev=2400 where id=$1',[id]);
  await assert.rejects(send(e,'note',e,end.duet.seat,end.edition,{text:'超過上限'}),/LINK_AIR_LIMIT/);
  await send(e,'close',e,end.duet.seat,e0);
  assert(!(await state()).duet.seat);
  console.log('Competing hosts serialized. Decline, ticket expiry, stale close, revoke during send and cap withdrawal passed.');
},5);

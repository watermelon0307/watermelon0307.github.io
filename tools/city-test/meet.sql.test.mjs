// Disposable PostgreSQL. A live upgrade starts with people already on the
// mainland. No external account, existing database, or wall-clock sleeps.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID as uuid} from 'node:crypto';
import {withRoomDatabase} from '../link-test/rooms-postgres.mjs';
import {cityPlan} from '../../os/city/plan.mjs';
import {initial} from '../../os/city/engine.mjs';
import {harborPlan} from '../../os/city/harbor-model.mjs';

const sql=file=>readFileSync(new URL('../../supabase/migrations/'+file+'.sql',import.meta.url),'utf8');
const migration=sql('20270303_warmth_coast_meet');
const self=d=>d.players.find(p=>p.id===d.me);
const offer=(p,area=0)=>p.step('offer',{area,confirm:true});
const join=(p,sign)=>p.step('meet',{area:sign.area,turn:sign.turn,confirm:true});
const withdraw=(p,sign)=>p.step('withdraw',{turn:sign.turn});
const ride=(p,area)=>p.step('ride',{area});
const fail=(x,r)=>assert.rejects(x,r);
await withRoomDatabase(null,async({db,person,session})=>{
  const h=await person('小光'),a=await person('小帆'),b=await person('小帆'),outside=await person('藍天');
  for(const m of [a,b]){
    await h.call('request',m.code);
    await m.call('respond',(await m.call('requests')).incoming[0].id,true);
  }
  const {room}=await h.call('group_create','晴天美術部',[a.id,b.id]);
  for(const name of ['20270202_warmth_coast','20270206_warmth_glass','20270209_warmth_harbor'])
    await db.query(sql(name));
  const {id}=await h.call('coast_create',h.id,room,uuid(),cityPlan,true);
  const lobby=u=>u.call('coast_list');
  function admit(u,generation=1){
    const sid=uuid();
    const enter=async()=>u.call('coast_enter',u.id,id,sid,generation-1,JSON.stringify(initial().face),
      cityPlan,true,(await lobby(u)).rooms.find(r=>r.room===room).outing.badge);
    const state=(known=null)=>u.call('coast_state',id,sid,generation,known);
    const leave=()=>u.call('coast_leave',id,sid,generation);
    const raw=(seq,nonce,op,data,caller=u,actor=u.id)=>caller.call(
      ['offer','withdraw','meet'].includes(op)?'coast_meet':'coast_act',actor,id,sid,generation,seq,nonce,op,JSON.stringify(data));
    // Advance only the testing rate limit. Preserve all other leases and receipts.
    const ready=()=>db.query(`update warmth_coast_private.passes
      set moved=moved-interval '1 second',meet_started=meet_started-interval '6 seconds'
      where outing=$1 and pid=$2`,[id,u.id]);
    const step=async(op,data)=>{await ready();return raw((await state()).seq+1,uuid(),op,data);};
    return {u,sid,enter,state,raw,leave,step,ready};
  }
  const host=admit(h),one=admit(a),two=admit(b);
  const before=await host.enter();
  assert.equal(before.meet,undefined);
  await one.enter();
  await db.query(migration);
  const now=await host.state(before.cursor);
  assert(!now.same);
  assert.deepEqual(now.meet,{version:1,stamps:0});
  assert(now.harbor&&!now.harbor.inside);
  assert.equal((await host.state(now.cursor)).same,true);
  assert.equal((await lobby(b)).rooms[0].outing.meet,undefined);
  assert.equal((await lobby(outside)).rooms.length,0);
  const body={area:0,confirm:true},nonce=uuid();
  for(const bad of [{},null,{...body,confirm:false},{...body,area:2},{...body,area:'0'},{...body,pid:b.id}])
    await fail(one.raw(1,nonce,'offer',bad),/LINK_COAST_INPUT/);
  await fail(one.raw(1,nonce,'offer',body,outside),/LINK_COAST_INPUT/);
  await fail(one.raw(1,nonce,'offer',body,outside,outside.id),/LINK_COAST_GONE/);
  const opened=await one.raw(1,nonce,'offer',body),sign=self(opened).meet;
  assert.equal(sign.area,0);
  assert(Date.parse(opened.meet.readyAt)>Date.parse(opened.now));
  assert(Date.parse(sign.until)>Date.parse(opened.now)&&Date.parse(sign.until)-Date.parse(opened.now)<=90000);
  assert(!JSON.stringify(opened).includes(one.sid));
  await db.query(migration);
  const again=await one.raw(1,nonce,'offer',body);
  assert(again.duplicate);
  assert.deepEqual(self(again).meet,sign);
  await fail(one.raw(1,nonce,'withdraw',{turn:sign.turn}),/LINK_COAST_SEQ/);
  await fail(one.raw(2,uuid(),'offer',body),/LINK_COAST_SLOW/);
  await fail(offer(one),/LINK_COAST_TURN/);
  await fail(join(one,sign),/LINK_COAST_TURN/);
  await fail(withdraw(host,sign),/LINK_COAST_TURN/);
  const seen=await host.state(now.cursor);
  assert.deepEqual(seen.players.find(p=>p.id===a.id).meet,sign);
  assert.equal(seen.meet.readyAt,undefined);
  assert(!('readyAt' in seen.players.find(p=>p.id===a.id).meet));
  assert(!('meet' in (await lobby(b)).rooms[0].outing));
  assert(!JSON.stringify(await lobby(b)).includes(sign.turn));
  await two.enter();
  await ride(host,1);
  await fail(join(host,sign),/LINK_COAST_TURN/);
  await ride(host,0);
  await host.ready();
  const ackId=uuid(),accept={...body,turn:sign.turn};
  for(const data of [{...accept,area:2},{...accept,confirm:false},{...accept,turn:uuid()},{...accept,stamps:63}])
    await fail(host.raw(3,ackId,'meet',data),/LINK_COAST_TURN/);
  const receipt=await host.raw(3,ackId,'meet',accept);
  assert.equal(receipt.meet.stamps,1);
  assert((await host.raw(3,ackId,'meet',accept)).duplicate);
  assert.equal((await one.state()).meet.stamps,1);
  await fail(join(two,sign),/LINK_COAST_TURN/);
  const other=await two.state();
  assert.equal(other.meet.readyAt,undefined);
  assert.equal(other.meet.stamps,0);
  assert(!other.players.some(p=>p.meet||'stamps' in p||'meet_stamps' in p));
  console.log('OK upgrade, projection, membership, replay, separate stamp cards and station checks');

  // Two users confirm a single invitation at the same time.
  const shared=self(await offer(one)).meet;
  const both=await Promise.allSettled([join(two,shared),join(host,shared)]);
  assert.equal(both.filter(x=>x.status==='fulfilled').length,1);
  assert.match(both.find(x=>x.status==='rejected').reason.message,/LINK_COAST_TURN/);
  const stamps=(await two.state()).meet.stamps;
  assert.equal(stamps,both[0].status==='fulfilled'?1:0);
  for(let area=1;area<6;area++){
    await ride(host,area);
    await ride(one,area);
    const stamp=self(await offer(one,area)).meet;
    await join(host,stamp);
    for(const p of [one,host])assert.equal((await p.state()).meet.stamps,(2<<area)-1);
  }
  assert.equal((await two.state()).meet.stamps,stamps);
  const last=self(await offer(one,5)).meet;
  await withdraw(one,last);
  await fail(join(host,last),/LINK_COAST_TURN/);
  const moved=self(await offer(one,5)).meet;
  await one.step('walk',{moves:'E'});
  assert(!self(await one.state()).meet);
  await fail(join(host,moved),/LINK_COAST_TURN/);
  const ashore=self(await offer(one,5)).meet;
  const island=await one.step('embark',{confirm:true,map:harborPlan});
  assert(!self(island).meet&&!island.meet&&island.harbor.inside);
  await fail(offer(one),/LINK_COAST_PATH/);
  await fail(join(host,ashore),/LINK_COAST_TURN/);
  assert.equal((await one.step('land',{confirm:true,map:harborPlan})).meet.stamps,63);
  const first=self(await offer(one,5)).meet;
  await one.leave();
  const back=admit(a,2);
  assert.equal((await back.enter()).meet.stamps,63);
  assert(!self(await back.state()).meet);
  await fail(one.state(),/LINK_COAST_GONE/);
  await fail(join(two,first),/LINK_COAST_TURN/);
  console.log('OK one winner, six stations, withdrawal, walking, ferry and re-entry');

  const expire=self(await offer(back)).meet;
  await db.query("update warmth_coast_private.passes set meet_until=clock_timestamp()-interval '1 second' where pid=$1",[a.id]);
  assert(!self(await back.state()).meet);
  await fail(join(two,expire),/LINK_COAST_TURN/);
  const renamed=self(await offer(back)).meet;
  await db.query('update public.warmth_link_members set nick=$1 where room_id=$2 and user_id=$3',['別名',room,a.id]);
  await fail(back.state(),/LINK_COAST_GONE/);
  await db.query('update public.warmth_link_members set nick=$1 where room_id=$2 and user_id=$3',['小帆',room,a.id]);
  await fail(join(two,renamed),/LINK_COAST_TURN/);
  const blocked=self(await offer(back)).meet;
  await b.call('block',a.id);
  assert(!(await two.state()).players.some(p=>p.id===a.id));
  await fail(join(two,blocked),/LINK_COAST_TURN/);
  await b.call('unblock',a.id);
  await fail(join(two,blocked),/LINK_COAST_TURN/);
  const gone=self(await offer(back)).meet;
  await db.query("update warmth_coast_private.passes set until_at=clock_timestamp()-interval '1 second' where pid=$1",[a.id]);
  await fail(join(two,gone),/LINK_COAST_TURN/);
  await fail(back.state(),/LINK_COAST_GONE/);
  const peer=await session(a);
  await fail(peer.c.query('select * from warmth_coast_private.passes'),/permission denied/);
  await b.call('leave',room);
  await fail(two.state(),/LINK_COAST_GONE/);
  await h.call('coast_close',h.id,id,true);
  await fail(host.state(),/LINK_COAST_GONE/);
  assert.equal((await db.query('select count(*)::int n from warmth_coast_private.passes where outing=$1',[id])).rows[0].n,0);
  console.log('OK expiry, name changes, block, expired lease, departure, and end of outing');
});

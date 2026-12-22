// Fresh PostgreSQL, separate authenticated connections. No deployed account.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID as uuid} from 'node:crypto';
import {withRoomDatabase} from '../link-test/rooms-postgres.mjs';
import {cityPlan} from '../../os/city/plan.mjs';
import {initial} from '../../os/city/engine.mjs';
import {harborPlan} from '../../os/city/harbor-model.mjs';

const sql=name=>readFileSync(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8');
const migration=sql('20270304_warmth_coast_garden');
const plant=(area,species)=>({area,species,confirm:true});
const fail=(request,re)=>assert.rejects(request,re);
await withRoomDatabase(null,async({db,person,session})=>{
  const h=await person('小港'),a=await person('青葉'),b=await person('青葉'),late=await person('冬樹');
  for(const m of [a,b,late]){
    await h.call('request',m.code);
    await m.call('respond',(await m.call('requests')).incoming[0].id,true);
  }
  const {room}=await h.call('group_create','臨海園藝部',[a.id,b.id]);
  for(const name of ['20270202_warmth_coast','20270206_warmth_glass','20270209_warmth_harbor','20270303_warmth_coast_meet'])
    await db.query(sql(name));
  const create=async()=>(await h.call('coast_create',h.id,room,uuid(),cityPlan,true)).id;
  const close=id=>h.call('coast_close',h.id,id,true);
  const lobby=async u=>(await u.call('coast_list')).rooms.find(r=>r.room===room);
  function seat(u,id,generation=1){
    const sid=uuid();
    const enter=async()=>u.call('coast_enter',u.id,id,sid,generation-1,JSON.stringify(initial().face),
      cityPlan,true,(await lobby(u)).outing.badge);
    const state=(known=null)=>u.call('coast_state',id,sid,generation,known);
    const leave=()=>u.call('coast_leave',id,sid,generation);
    const raw=(seq,nonce,op,data,caller=u,actor=u.id)=>caller.call(
      op==='plant'?'coast_plant':'coast_act',actor,id,sid,generation,seq,nonce,op,JSON.stringify(data));
    const ready=()=>db.query(`update warmth_coast_private.passes set moved=moved-interval '1 second'
      where outing=$1 and pid=$2`,[id,u.id]);
    const step=async(op,data)=>{await ready();return raw((await state()).seq+1,uuid(),op,data);};
    return {u,sid,enter,state,raw,leave,step,ready};
  }
  const pluck=(u,area,mark,confirm=true,actor=u.id)=>u.call('coast_uproot',actor,room,area,mark,confirm);
  const id=await create(),host=seat(h,id),one=seat(a,id),two=seat(b,id);
  const original=await host.enter();
  assert.equal(original.garden,undefined);
  await one.enter();
  await db.query(migration);
  const start=await host.state(original.cursor);
  assert.deepEqual(start.garden,{version:1,beds:[]});
  assert.equal(start.meet.stamps,0);
  assert.equal((await one.state()).seq,0);
  assert.equal((await host.state(start.cursor)).same,true);
  for(const role of ['anon','authenticated','service_role']){
    for(const name of ['plants','garden_readers']){
      const perms=await db.query(`select has_table_privilege($1,$2,'select,insert,update,delete') as any`,[role,'warmth_coast_private.'+name]);
      assert.equal(perms.rows[0].any,false);
    }
    for(const fn of ['public.warmth_link_coast_plant(uuid,uuid,uuid,int,int,uuid,text,jsonb)',
      'public.warmth_link_coast_uproot(uuid,uuid,int,uuid,boolean)','warmth_coast_private.garden_of(uuid,uuid)',
      'warmth_coast_private.garden_lock(uuid)']){
      const perms=await db.query("select has_function_privilege($1,$2,'execute') as ok",[role,fn]);
      assert.equal(perms.rows[0].ok,role==='authenticated'&&fn.startsWith('public.'));
    }
  }
  assert.equal(await lobby(late),undefined);
  const nonce=uuid(),body=plant(0,0);
  for(const bad of [null,{},[],{...body,confirm:false},{...body,name:'x'},plant('0',0),plant(0,3),plant(-1,1),
    plant(0,1.5),plant(0,null),plant(0,false),{...body,species:'1'}])
    await fail(one.raw(1,nonce,'plant',bad),/LINK_COAST_INPUT/);
  await fail(one.raw(1,nonce,'plant',body,late,late.id),/LINK_COAST_GONE/);
  await fail(one.raw(1,nonce,'plant',body,a,h.id),/LINK_COAST_INPUT/);
  await fail(one.raw(1,nonce,'plant',plant(1,0)),/LINK_COAST_PATH/);
  await one.ready();
  const other=await session(a);
  const pair=await Promise.all([one.raw(1,nonce,'plant',body),one.raw(1,nonce,'plant',body,other)]);
  assert.equal(pair.filter(r=>r.duplicate).length,1);
  for(const r of pair)assert.deepEqual(r.garden.beds,[[0,1,0,0,0]]);
  await db.query(migration);
  assert.equal((await one.raw(1,nonce,'plant',body)).duplicate,true);
  await fail(one.raw(1,nonce,'plant',plant(0,2)),/LINK_COAST_SEQ/);
  await fail(one.step('plant',plant(0,1)),/LINK_GARDEN_GROWN/);
  const after=await host.state(start.cursor);
  assert.deepEqual(after.garden,{version:1,beds:[[0,1,0,0,-1]]});
  assert.equal((await host.state(after.cursor)).same,true);
  const [[area,flower,stamp]]=(await lobby(a)).myPlants;
  assert.equal(area+flower,0);
  assert.equal(stamp.length,36);
  assert(!JSON.stringify(after).includes(stamp));
  assert.equal((await lobby(h)).myPlants,undefined);
  assert.equal((await lobby(b)).myPlants,undefined);
  assert.deepEqual((await two.enter()).garden.beds,[[0,1,0,0,-1]]);
  await fail(pluck(a,0,stamp,false),/LINK_COAST_INPUT/);
  await fail(pluck(b,0,stamp,true,a.id),/LINK_COAST_INPUT/);
  await fail(pluck(late,0,stamp),/LINK_COAST_ACCESS/);
  await two.step('plant',plant(0,2));
  await fail(pluck(b,0,stamp),/LINK_COAST_STALE/);
  await one.leave();
  await fail(one.raw(1,nonce,'plant',body),/LINK_COAST_GONE/);
  const group=await host.state(after.cursor);
  assert.deepEqual(group.garden.beds,[[0,1,0,1,-1]]);
  assert(!JSON.stringify(group.garden).includes(a.id));
  await h.call('invite',room,[late.id]);
  await close(id);
  assert.equal((await lobby(a)).myPlants[0][2],stamp);
  console.log('✓ Existing sessions, privacy, exact consent, concurrent duplicate and private removal receipts');

  const next=await create(),lead=seat(h,next),again=seat(a,next),friend=seat(b,next),newcomer=seat(late,next);
  assert.deepEqual((await lead.enter()).garden.beds,[[0,1,0,1,-1]]);
  assert.deepEqual((await again.enter()).garden.beds,[[0,1,0,1,0]]);
  assert.deepEqual((await friend.enter()).garden.beds,[[0,1,0,1,2]]);
  assert.deepEqual((await newcomer.enter()).garden.beds,[]);
  await b.call('block',a.id);
  assert.deepEqual((await again.state()).garden.beds,[[0,1,0,0,0]]);
  assert.deepEqual((await friend.state()).garden.beds,[[0,0,0,1,2]]);
  await b.call('unblock',a.id);
  assert.deepEqual((await friend.state()).garden.beds,[[0,0,0,1,2]]);
  const counts=await lead.step('plant',plant(0,1));
  assert.deepEqual(counts.garden.beds,[[0,1,1,1,1]]);
  assert.deepEqual((await newcomer.state()).garden.beds,[[0,0,1,0,-1]]);
  const revisions=async()=>{
    const result=await db.query('select pid,rev from public.warmth_friend_pulse where pid=any($1::uuid[])',
      [[h.id,b.id,late.id]]);
    const map=new Map(result.rows.map(r=>[r.pid,Number(r.rev)]));
    assert.equal(map.size,3);
    return [h,b,late].map(u=>map.get(u.id));
  };
  const [leadRev,friendRev,newRev]=await revisions();
  await pluck(a,0,stamp);
  assert.deepEqual(await revisions(),[leadRev+1,friendRev,newRev],
    'only current participants who could see the removed flower need a refresh');
  assert.equal((await pluck(a,0,stamp)).duplicate,true);
  assert.deepEqual(await revisions(),[leadRev+1,friendRev,newRev]);
  assert.deepEqual((await lead.state(counts.cursor)).garden.beds,[[0,0,1,1,1]]);
  await again.step('plant',plant(0,0));
  assert.notEqual((await lobby(a)).myPlants[0][2],stamp);
  await fail(pluck(a,0,stamp),/LINK_COAST_STALE/);
  assert.deepEqual((await newcomer.state()).garden.beds,[[0,1,1,0,-1]]);
  await again.step('ride',{area:5});
  await again.step('plant',plant(5,2));
  const island=await again.step('embark',{confirm:true,map:harborPlan});
  assert(island.harbor.inside&&!island.garden);
  await fail(again.step('plant',plant(5,2)),/LINK_COAST_PATH/);
  for(let n=1;n<=5;n++){
    await lead.step('ride',{area:n});
    await lead.step('plant',plant(n,n%3));
  }
  assert.equal((await lobby(h)).myPlants.length,6);
  assert.equal((await friend.state()).garden.beds.length,6);
  console.log('✓ Six platforms survive closing. Later members cannot see earlier planting. Blocks hide both ways.');
  const old=(await lobby(b)).myPlants[0][2];
  await b.call('leave',room);
  await fail(pluck(b,0,old),/LINK_COAST_ACCESS/);
  const leaks=await db.query(`select count(*)::int n from warmth_coast_private.garden_readers
     where owner_id=$1 or viewer=$1`,[b.id]);
  assert.equal(leaks.rows[0].n,0);
  await h.call('invite',room,[b.id]);
  assert.equal((await lobby(b)).myPlants,undefined);
  await close(next);
  for(const [n,,mark] of (await lobby(h)).myPlants)await pluck(h,n,mark);
  assert.equal((await lobby(h)).myPlants,undefined);
  const third=await create();
  assert.deepEqual((await seat(b,third).enter()).garden.beds,[]);
  assert.deepEqual((await seat(h,third).enter()).garden.beds,[[0,1,0,0,-1],[5,0,0,1,-1]]);
  await db.query('update public.warmth_link_members set joined_at=clock_timestamp() where user_id=$1 and room_id=$2',[a.id,room]);
  assert.deepEqual((await seat(late,third).enter()).garden.beds,[]);
  await close(third);
  console.log('✓ Leaving, rejoining, membership replacement, stale receipt rejection and out-of-session withdrawal');
});

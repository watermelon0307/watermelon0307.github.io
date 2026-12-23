// Real group, distinct authenticated sessions, private PostgreSQL.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID as uuid} from 'node:crypto';
import {withRoomDatabase} from '../link-test/rooms-postgres.mjs';
import {cityPlan} from '../../os/city/plan.mjs';
import {initial} from '../../os/city/engine.mjs';
import {harborPlan} from '../../os/city/harbor-model.mjs';

const sql=name=>readFileSync(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8');
const migration=sql('20270306_warmth_coast_capacity');
const rejects=assert.rejects;
await withRoomDatabase(null,async({db,person,session})=>{
  const host=await person('春風'),users=[host];
  for(let i=1;i<=17;i++){
    const guest=await person('訪客'+i);
    await guest.call('request',host.code);
    await host.call('respond',(await host.call('requests')).incoming[0].id,true);
    users.push(guest);
  }
  const late=users.pop();
  const {room}=await host.call('group_create','環島觀察團',users.slice(1).map(u=>u.id));
  for(const name of ['20270202_warmth_coast','20270206_warmth_glass','20270209_warmth_harbor',
    '20270303_warmth_coast_meet','20270304_warmth_coast_garden'])await db.query(sql(name));

  const lobby=async u=>(await u.call('coast_list')).rooms.find(x=>x.room===room);
  const open=(size,ticket=uuid(),u=host,confirm=true,actor=u.id)=>
    u.call('coast_create',actor,room,ticket,cityPlan,confirm,...(size===undefined?[]:[size]));
  const close=id=>host.call('coast_close',host.id,id,true);
  async function seat(u,id){
    const {generation,badge}= (await lobby(u)).outing;
    const sid=uuid();
    return {
      u,sid,
      join:(size,confirm=true,actor=u.id)=>u.call('coast_enter',actor,id,sid,generation,
        JSON.stringify(initial().face),cityPlan,confirm,badge,...(size===undefined?[]:[size])),
      state:(cursor=null)=>u.call('coast_state',id,sid,generation+1,cursor),
      leave:()=>u.call('coast_leave',id,sid,generation+1),
      sail:()=>u.call('coast_act',u.id,id,sid,generation+1,1,uuid(),'embark',JSON.stringify({map:harborPlan,confirm:true}))
    };
  }

  // Install twice while the previous client is inside. Its pre-upgrade
  // badge, session and nonce must keep working, including on a lost ACK.
  const oldTicket=uuid(),old=(await open(undefined,oldTicket)).id;
  const prev=await seat(host,old);
  const before=await prev.join();
  await db.query(migration);
  await db.query(migration);
  assert.equal((await prev.state()).players.length,1);
  assert.equal((await prev.state(before.cursor)).same,true);
  assert.equal((await prev.join()).duplicate,true);
  assert.equal((await open(undefined,oldTicket)).id,old);
  await rejects(open(16,oldTicket),/LINK_COAST_STALE/);
  await rejects(prev.join(16),/LINK_COAST_PLAN/);
  assert.equal((await lobby(host)).outing.capacity,8);
  const eight=await Promise.all(users.slice(1,9).map(u=>seat(u,old)));
  for(const s of eight.slice(0,-1))await s.join();
  await rejects(eight.at(-1).join(),/LINK_COAST_FULL/);
  assert.equal((await prev.state()).players.length,8);
  await close(old);
  console.log('✓ Running eight-person session preserved, legacy admission and receipts intact');

  for(const name of ['create(uuid,uuid,uuid,text,boolean)','create(uuid,uuid,uuid,text,boolean,int)',
    'enter(uuid,uuid,uuid,int,jsonb,text,boolean,text)','enter(uuid,uuid,uuid,int,jsonb,text,boolean,text,int)','list()']){
    const fn='public.warmth_link_coast_'+name;
    const result=await db.query(`select prosecdef,has_function_privilege('authenticated',oid,'execute') member,
      has_function_privilege('anon',oid,'execute') guest,has_function_privilege('service_role',oid,'execute') worker
      from pg_proc where oid=$1::regprocedure`,[fn]);
    assert.deepEqual(result.rows,[{prosecdef:true,member:true,guest:false,worker:false}]);
  }
  for(const n of [1,0,null,9,17,50,-1])await rejects(open(n),/LINK_COAST_INPUT/);
  await rejects(open(16,uuid(),users[1]),/LINK_COAST_ACCESS/);
  await rejects(open(16,uuid(),users[1],true,host.id),/LINK_COAST_INPUT/);
  await rejects(open(16,uuid(),host,false),/LINK_COAST_INPUT/);
  const key=uuid(),other=await session(host);
  const pair=await Promise.all([open(16,key),open(16,key,{...other,id:host.id})]);
  assert.equal(pair[0].id,pair[1].id);
  assert.equal(pair.filter(x=>x.duplicate).length,1);
  const {id}=pair[0];
  await rejects(open(undefined,key),/LINK_COAST_STALE/);
  assert.equal((await host.call('coast_list')).maxCapacity,16);
  await host.call('invite',room,[late.id]);
  assert.equal((await lobby(late)).outing,undefined);
  const seats=await Promise.all(users.map(u=>seat(u,id)));
  const first=seats[0];
  await rejects(first.join(),/LINK_COAST_PLAN/);
  await rejects(first.join(8),/LINK_COAST_PLAN/);
  await rejects(first.join(16,false),/LINK_COAST_INPUT/);
  await rejects(first.join(16,true,late.id),/LINK_COAST_INPUT/);
  await rejects(first.join(null),/LINK_COAST_INPUT/);
  assert.equal((await lobby(host)).outing.inside,false);
  await first.join(16);
  await rejects(first.join(),/LINK_COAST_PLAN/);
  assert.equal((await first.join(16)).duplicate,true);
  console.log('✓ Explicit large-session consent, owner, membership cutoff and retry scope');

  // Fifteen remaining places, sixteen concurrent requests. Occupancy
  // counts people on both maps even if occupants cannot see one another.
  const start=performance.now();
  const results=await Promise.allSettled(seats.slice(1).map(s=>s.join(16)));
  const active=seats.slice(1).filter((_,i)=>results[i].status==='fulfilled');
  const waiting=seats[1+results.findIndex(r=>r.status==='rejected')];
  assert.equal(active.length,15);
  assert.match(String(results.find(r=>r.status==='rejected').reason),/LINK_COAST_PARTY_FULL/);
  const all=await first.state();
  assert.equal(all.players.length,16);
  assert.equal(new Set(all.players.map(p=>p.id)).size,16);
  assert(!JSON.stringify(all.players).includes(waiting.u.id));
  const elapsed=Math.round(performance.now()-start);
  const publicLobby=(await lobby(waiting.u)).outing;
  assert.deepEqual(Object.keys(publicLobby).sort(),['asName','badge','capacity','generation','id','inside','until']);
  assert.equal(publicLobby.inside,false);
  assert.equal(publicLobby.capacity,16);
  await rejects(waiting.state(),/LINK_COAST_GONE/);
  const cached=await first.state(all.cursor);
  assert(cached.same&&!cached.players);
  const [a,b,c]=active;
  await a.u.call('block',b.u.id);
  assert(!(await a.state()).players.some(p=>p.id===b.u.id));
  assert(!(await b.state()).players.some(p=>p.id===a.u.id));
  const ship=await c.sail();
  assert.equal(ship.players.length,1);
  assert.equal((await first.state()).players.length,15);
  await rejects(waiting.join(16),/LINK_COAST_PARTY_FULL/);
  await c.leave();
  assert.equal((await waiting.join(16)).players.length,16);
  await rejects(c.state(),/LINK_COAST_GONE/);
  await db.query(migration);
  assert.equal((await waiting.state()).players.length,16);
  await b.u.call('leave',room);
  await rejects(b.state(),/LINK_COAST_GONE|LINK_COAST_ACCESS/);
  assert.equal((await first.state()).players.length,15);
  await close(id);
  await rejects(first.state(),/LINK_COAST_GONE|LINK_COAST_ACCESS/);
  console.log('✓ Concurrent final seat, block, two-map limit, vacancy, removal and close',
    {elapsedMs:elapsed,bytes:Buffer.byteLength(JSON.stringify(all)),sameBytes:Buffer.byteLength(JSON.stringify(cached))});
});

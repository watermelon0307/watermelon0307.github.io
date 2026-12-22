import {test} from 'node:test';
import assert from 'node:assert/strict';
import {outing,uuid,self,pass} from './db.mjs';
import {initial,traits} from '../../os/city/engine.mjs';
import {cells,free,directions,near,next,pins} from '../../os/city/grid.mjs';
import {jobs} from '../../os/city/jobs.mjs';
import {cityPlan} from '../../os/city/plan.mjs';

test('schema, explicit consent, snapshot, lobby minimization and close',()=>outing(async t=>{
  const {guest,lobby,host,group:[a,b,c],room,query,close,id,create,ticket,login,friend,upgrade}=t;
  const [rights]=await query(`select count(*)::int n,
    bool_and(has_function_privilege('authenticated',p.oid,'execute')) auth,
    bool_or(has_function_privilege('service_role',p.oid,'execute')) admin,
    bool_or(has_function_privilege('anon',p.oid,'execute')) anon,
    bool_and(p.prosecdef) definer from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname like 'warmth_link_coast_%'`);
  assert.deepEqual(rights,{n:8,auth:true,anon:false,admin:false,definer:true});
  assert.deepEqual(await query(`select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='warmth_coast_private' and c.relkind='r' and not c.relrowsecurity`),[]);
  await assert.rejects(a.c.query('select * from warmth_coast_private.passes'),/permission denied/);
  const person=guest(a),other=guest(b),third=guest(c),late=await login('late');
  const safe=x=>assert.doesNotMatch(JSON.stringify(x),/CANARY|@example|friend_code|auth_key|device_id|latitude|longitude|journal/);
  await host.call('send',room,'text','CANARY_DO_NOT_SHARE',{});
  assert.equal((await create(host,ticket)).duplicate,true);
  await assert.rejects(create(a),/COAST_ACCESS/);
  await assert.rejects(create(host,uuid(),false),/COAST_INPUT/);
  await assert.rejects(create(host,uuid(),true,'old'),/COAST_INPUT/);
  await assert.rejects(create(),/COAST_OPEN/);
  await assert.rejects(person.enter(false),/COAST_INPUT/);
  await assert.rejects(person.enter(true,initial().face,'old'),/COAST_INPUT/);
  for(let i=0;i<traits.length;i++){
    const f=initial().face; f[i]=traits[i];
    await assert.rejects(person.enter(true,f),/COAST_INPUT/);
  }
  await assert.rejects(guest(late).enter(),/COAST_ACCESS/);
  safe(await person.enter());
  const outside=await lobby(b);
  assert.equal(outside.plan,cityPlan);
  assert.deepEqual(Object.keys(outside.rooms[0].outing).sort(),['asName','badge','generation','id','inside','until']);
  assert(!JSON.stringify(outside).includes(a.pid));safe(outside);
  assert.equal((await person.enter()).duplicate,true);
  await assert.rejects(guest(a).enter(),/COAST_SEAT/);
  await other.enter();await third.enter();await upgrade();
  const before=await person.state();safe(before);
  assert.equal(before.players.length,3);
  for(const p of before.players) assert.deepEqual(Object.keys(p).sort(),['cell','face','host','id','name']);
  assert(!JSON.stringify(before).includes(other.sid));
  const same=await person.state(before.cursor);
  assert(same.same&&!same.players&&same.lease===before.lease);
  await assert.rejects(guest(b,person.sid).state(),/COAST_GONE/);
  await assert.rejects(guest(late,person.sid).renew(),/COAST_GONE/);
  await a.call('block',b.pid);
  const now=await person.state(before.cursor);
  assert(!now.players.some(p=>p.id===b.pid));
  assert(!(await other.state()).players.some(p=>p.id===a.pid));
  await friend(host,late);await host.call('invite',room,[late.pid]);
  assert(!(await lobby(late)).rooms[0].outing);
  await assert.rejects(guest(late).enter(),/COAST_ACCESS/);
  await host.call('remove',room,c.pid);await host.call('invite',room,[c.pid]);
  await assert.rejects(third.state(),/COAST_GONE/);
  await assert.rejects(third.enter(),/COAST_ACCESS/);
  await a.call('block',host.pid);
  await assert.rejects(person.state(),/COAST_GONE/);
  await assert.rejects(person.step('wave',{code:1}),/COAST_GONE/);
  assert(!(await lobby(a)).rooms[0].outing);
  await a.call('unblock',host.pid);
  assert(!(await lobby(a)).rooms[0].outing);
  await assert.rejects(person.state(),/COAST_GONE/);
  await assert.rejects(guest(a,uuid(),2).enter(),/COAST_ACCESS/);
  assert.deepEqual(await person.leave(),{left:true});
  await assert.rejects(close(b),/COAST_ACCESS/);
  await assert.rejects(close(host,false),/COAST_INPUT/);
  assert.deepEqual(await close(),{closed:true});
  assert.equal((await close()).duplicate,true);
  assert.deepEqual(await query('select 1 from warmth_coast_private.passes where outing=$1',[id]),[]);
  await assert.rejects(other.state(),/COAST_GONE/);
  await assert.rejects(create(host,ticket),/COAST_STALE/);
}));

test('PostgreSQL and both renderers share all tiles, directions, stops and endpoints',()=>outing(async({query})=>{
  const [plan]=await query('select warmth_coast_private.version() plan');
  assert.equal(plan.plan,cityPlan);
  const grid=await query(`select n,warmth_coast_private.foot(n) f,warmth_coast_private.nearby(n) landmark,
    array(select warmth_coast_private.walk(n,d) from unnest(array['N','E','S','W']) as d) paths
    from generate_series(0,$1::int-1) n`,[cells]);
  assert.equal(grid.length,cells);
  assert.equal(grid.filter(g=>g.f).length,17776);
  for(const {n,f,landmark,paths} of grid){
    assert.equal(f,free(n),'walkable '+n);
    assert.equal(landmark,near(n)?.id??null,'pin '+n);
    for(const [i,d] of directions.entries())assert.equal(paths[i]??-1,next(n,d.k),d.k+n);
  }
  const stations=await query('select warmth_coast_private.spot(i) pos from generate_series(0,47) i');
  assert.deepEqual(stations.map(s=>s.pos),pins.map(p=>p.at));
  const points=await query(`select warmth_coast_private.endpoint(i,false) a,warmth_coast_private.endpoint(i,true) b
      from generate_series(0,17) i`);
  assert.deepEqual(points,jobs.map(j=>({a:j.source.id,b:j.target.id})));
}));

test('stale admission, expiry and renewal, generation, reentry and final cleanup',()=>outing(async({guest,lobby,host,group:[a,b],query,room})=>{
  const first=guest(a);
  await first.leave();
  await assert.rejects(first.enter(),/COAST_STALE/);
  const second=guest(a,first.sid,2);
  await second.enter();
  await first.leave();
  const data=await second.state();
  assert.equal(data.generation,2);
  assert.equal(data.lease,(await second.renew(data.cursor)).lease);
  await query("update warmth_coast_private.passes set until_at=until_at-interval '20 seconds' where pid=$1",[a.pid]);
  const old=await second.state();
  assert(Date.parse(old.lease)<Date.parse(data.lease));
  const renewed=await second.renew(old.cursor);
  assert(renewed.same&&Date.parse(renewed.lease)>Date.parse(old.lease));
  await assert.rejects(first.act(1,'wave',{code:2}),/COAST_GONE/);
  await second.step('wave',{code:3});
  await second.leave();
  assert.deepEqual(await second.leave(),{left:true});
  const [record]=await query('select face,sid,cell,gesture,nonce,receipt,turn_id,symbols,until_at from warmth_coast_private.passes where pid=$1',[a.pid]);
  assert(Object.values(record).every(x=>x===null));
  const newer=guest(a,first.sid,3);
  assert.equal((await newer.enter()).seq,0);
  await second.leave();
  assert.equal((await newer.state()).generation,3);
  await query("update warmth_coast_private.passes set until_at=clock_timestamp()-interval '1 second' where pid=$1",[a.pid]);
  await assert.rejects(newer.renew(),/COAST_GONE/);
  await assert.rejects(newer.act(1,'wave',{code:0}),/COAST_GONE/);
  assert.equal((await lobby(a)).rooms[0].outing.inside,false);
  const right=guest(b);
  assert.equal((await right.enter()).players.length,1);
  const [abandoned]=await query('select face,sid,cell from warmth_coast_private.passes where pid=$1',[a.pid]);
  assert(Object.values(abandoned).every(x=>x===null));
  await query('update public.warmth_link_rooms set owner_id=$1 where id=$2',[b.pid,room]);
  await assert.rejects(right.state(),/COAST_GONE/);
  assert(!(await lobby(host)).rooms[0].outing);
  await query('update public.warmth_link_rooms set owner_id=$1 where id=$2',[host.pid,room]);
  await assert.rejects(right.state(),/COAST_GONE/);
  assert(!(await lobby(host)).rooms[0].outing);
  assert.deepEqual(await query('select 1 from warmth_coast_private.passes where room=$1',[room]),[]);
}));

test('movement authority, retries and validated emotes',()=>outing(async({guest,host,group:[a],id,rewind})=>{
  const h=guest(),other=guest(a);
  await h.enter();await other.enter();
  const nonce=uuid();
  await assert.rejects(host.call('coast_act',a.pid,id,h.sid,1,1,nonce,'wave','{"code":2}'),/COAST_INPUT/);
  for(const [op,d] of [['walk',{moves:'NS',gps:true}],['ride',{area:6}],['walk',{moves:'NE'.repeat(257)}],
    ['walk',{moves:'e'}],['ride',{area:0}],['wave',{code:'0'}],['wave',{code:-1}],['wave',{code:5,photo:'test'}],
    ['signal',{job:0}],['deliver',{job:0}],['stop',{}],['move',{cell:999}],['walk',{moves:'E'.repeat(256)}]]){
    await assert.rejects(h.act(1,op,d),/COAST_(INPUT|TURN|PATH)/);
  }
  const ride=()=>h.act(1,'ride',{area:1},nonce);
  const [one,two]=await Promise.all([ride(),ride()]);
  assert.equal(self(one).cell,pins[8].at);
  assert.equal(two.duplicate,true);
  assert.equal(two.seq,1);
  assert.equal(two.lease,one.lease);
  await assert.rejects(h.act(1,'ride',{area:2},nonce),/COAST_SEQ/);
  await assert.rejects(h.act(2,'ride',{area:2},nonce),/COAST_SEQ/);
  await assert.rejects(h.act(3,'wave',{code:1}),/COAST_SEQ/);
  await h.walk(pins[12].at);
  await assert.rejects(h.step('ride',{area:1}),/COAST_PATH/);
  assert.equal(self(await h.step('wave',{code:0})).gesture,0);
  await assert.rejects(h.step('wave',{code:1}),/COAST_SLOW/);
  assert.equal((await other.state()).players.find(p=>p.id===host.pid).gesture,0);
  await rewind(host,9);
  assert(!('gesture' in self(await h.state())));
  await assert.rejects(ride(),/COAST_SEQ/);
}));

test('18 pairs end-to-end, sender and receiver remain independent. Two simultaneous deliveries commit once',()=>outing(async t=>{
  const {host,guest,group:[a,b],query,id,rewind}=t;
  const h=guest(),courier=guest(a),peer=guest(b);
  await Promise.all([h.enter(),courier.enter(),peer.enter()]);
  for(const j of jobs){
    const job=j.id;
    await h.walk(j.source.at);
    const sent=await h.step('signal',{job});
    const r=self(sent).relay;
    assert.equal(r.job,job);
    assert.deepEqual([...r.pattern].sort(),[0,1,2,3]);
    const signal=pass(r);
    await assert.rejects(h.step('deliver',signal),/COAST_PATH/);
    await assert.rejects(h.step('signal',{job}),/COAST_TURN/);
    await courier.walk(j.target.at);
    const receipt=(await courier.state()).players.find(x=>x.id===host.pid).relay;
    assert.deepEqual(receipt,r);
    await assert.rejects(courier.step('deliver',{...signal,turn:uuid()}),/COAST_TURN/);
    await assert.rejects(courier.step('deliver',{...signal,order:[3,3,3,3]}),/COAST_ORDER/);
    if(job===0){
      await peer.walk(j.target.at);
      await Promise.all([rewind(a),rewind(b)]);
      const results=await Promise.allSettled([courier,peer].map(p=>p.step('deliver',signal)));
      assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
      assert.match(results.find(x=>x.status==='rejected').reason.message,/COAST_DONE/);
    }else{
      const nonce=uuid(),seq=(await courier.state()).seq+1;
      const deliver=()=>courier.act(seq,'deliver',signal,nonce);
      assert.equal((await deliver()).done,(2<<job)-1);
      assert.equal((await deliver()).duplicate,true);
    }
    const now=await h.state();
    assert.equal(now.done,(2<<job)-1);
    assert(!now.players.some(p=>p.relay));
    await assert.rejects(h.step('signal',{job}),/COAST_DONE/);
  }
  await courier.leave();
  const back=await guest(a,uuid(),2).enter();
  assert.equal(back.done,262143);
  assert.equal(self(back).cell,pins[0].at);
  assert.equal((await query('select done from warmth_coast_private.outings where id=$1',[id]))[0].done,262143);
}));
test('withdrawal on movement or expiry, blocks and invitation removal invalidate a pending signal',()=>outing(async t=>{
  const {guest,group:[a,b],host,room,query}=t;
  const p=guest(a),q=guest(b);
  await p.enter();await q.enter();
  const job=jobs[7];
  await p.walk(job.source.at);
  await q.walk(job.target.at);
  const start=async()=>pass(self(await p.step('signal',{job:7})).relay);
  const reject=async r=>assert.rejects(q.step('deliver',r),/COAST_TURN/);
  let r=await start();
  await assert.rejects(p.step('stop',{turn:uuid()}),/COAST_TURN/);
  await p.step('stop',{turn:r.turn});await reject(r);
  r=await start();
  await p.step('walk',{moves:'NS'});await reject(r);
  assert(!self(await p.state()).relay);
  r=await start();
  await query("update warmth_coast_private.passes set signal_until=clock_timestamp()-interval '1 millisecond' where pid=$1",[a.pid]);
  await reject(r);
  r=await start();
  await p.leave();await reject(r);
  const back=guest(a,p.sid,2);
  await back.enter();
  await back.walk(job.source.at);
  r=pass(self(await back.step('signal',{job:7})).relay);
  await b.call('block',a.pid);
  assert(!(await q.state()).players.some(p=>p.id===a.pid));
  await reject(r);
  await host.call('remove',room,a.pid);await reject(r);
  assert.equal((await q.state()).done,0);
}));

test('eight seats per outing and fixed deadline. A blocked renew request rechecks server time after lock',()=>outing(async t=>{
  const {guest,group,id,query,connect}=t;
  const seats=group.map(u=>guest(u));
  const joined=await Promise.allSettled(seats.map(p=>p.enter()));
  assert.equal(joined.filter(r=>r.status==='fulfilled').length,8);
  const late=joined.findIndex(r=>r.status==='rejected');
  assert.match(joined[late].reason.message,/COAST_FULL/);
  await seats[(late+1)%9].leave();
  const p=seats[late];
  assert.equal((await p.enter()).players.length,8);
  const lock=await connect();
  await lock.query('begin');
  try{
    await lock.query('select 1 from warmth_coast_private.outings where id=$1 for update',[id]);
    await query("update warmth_coast_private.passes set until_at=clock_timestamp()+interval '240 milliseconds' where pid=$1",[p.u.pid]);
    const pending=assert.rejects(p.renew(),/COAST_GONE/);
    await lock.query('select pg_sleep(0.32)');
    await lock.query('commit');
    await pending;
  }finally{await lock.query('rollback')}
  await query("update warmth_coast_private.outings set until_at=clock_timestamp()-interval '1 second' where id=$1",[id]);
  await assert.rejects(seats[(late+2)%9].state(),/COAST_GONE/);
  await assert.rejects(seats[(late+2)%9].renew(),/COAST_GONE/);
},9));

test('the exact viewer-facing name is reviewed, including a cleared group nickname and a changed profile',()=>outing(async t=>{
  const {host,group:[a],room,lobby,guest,query}=t;
  const h=guest(),p=guest(a);
  const before=(await lobby(a)).rooms[0].outing;
  await h.enter();
  const update=nick=>query('update public.warmth_link_members set nick=$1 where room_id=$2 and user_id=$3',[nick,room,a.pid]);
  await update('燈塔小隊員');
  const permit=(await lobby(a)).rooms[0].outing;
  assert.equal(permit.asName,'燈塔小隊員');
  assert.notEqual(before.badge,permit.badge);
  await assert.rejects(p.enter(true,initial().face,cityPlan,before.badge),/COAST_NAME/);
  await p.enter();
  const key=await h.state();
  assert.equal(key.players.find(x=>x.id===a.pid).name,permit.asName);
  assert(!JSON.stringify(key).includes(permit.badge));
  await update('');
  const changed=await h.state(key.cursor);
  assert.equal(changed.players.length,1);
  assert.equal(changed.players[0].id,host.pid);
  await assert.rejects(p.renew(),/COAST_GONE/);
  const returned=(await lobby(a)).rooms[0].outing;
  assert.equal(returned.inside,false);
  assert.equal(returned.asName,before.asName);
  const another=guest(a,uuid(),2);
  await another.enter();
  await query("update public.warmth_link_profiles set nickname='PRIVATE_ALIAS_CANARY' where id=$1",[a.pid]);
  await assert.rejects(another.act(1,'wave',{code:1}),/COAST_GONE/);
  assert.equal((await h.state()).players.length,1);
}));

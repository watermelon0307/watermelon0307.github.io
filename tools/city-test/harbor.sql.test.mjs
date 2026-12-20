// Disposable PostgreSQL only. Exercise the real v1 outing, the glass
// extension and a rolling upgrade while three participants are present.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {outing,self,uuid} from './db.mjs';
import {cells,free,next,near,pier,pins,routes} from '../../os/city/tide-grid.mjs';
import {jobs,correct} from '../../os/city/tide-work.mjs';
import {harborPlan,survey,bayValid,atSea} from '../../os/city/harbor-model.mjs';
import {pins as mainland} from '../../os/city/grid.mjs';
const sql=name=>readFileSync(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8');
const glass=sql('20270206_warmth_glass'),harbor=sql('20270209_warmth_harbor');
const hand=data=>({map:harborPlan,...data});
const sail=(p,op,data={})=>p.step(op,hand(data));
const board=p=>sail(p,'embark',{confirm:true});
const home=p=>sail(p,'land',{confirm:true});
const reach=async(p,pin)=>{
  const before=await p.state(),from=self(before).cell;
  if(from===pin.at)return before;
  const moves=routes(from).path(pin.at);
  assert(moves.length>=1&&moves.length<=512);
  const d=await sail(p,'hike',{moves});
  assert.equal(self(d).cell,pin.at);return d;
};
const answers=[[2,0,1],[12,13,9,5,6,2,3],[1,3,2,2],[1,2,0],[12,8,9,5,4,0,1,2,3],
  [3,1,1,3],[2,1,0],[12,13,14,10,9,8,4,5,1,2,3],[2,2,3,1]];
const task=(j,turn)=>({job:j.id,answer:answers[(turn?j:survey(j)).id],...(turn?{turn}:{})});
const prepare=async t=>{
  await t.pg.query(glass);
  const [h,a,b]=[t.host,...t.group].slice(0,3).map(p=>t.guest(p));
  const prev=await h.enter();await a.enter();await b.enter();
  assert.equal(prev.harbor,undefined);
  await t.pg.query(harbor);await t.pg.query(harbor);
  return {h,a,b};
};

test('every island grid cell and its four directions agree, roles and active admissions survive the upgrade',()=>outing(async t=>{
  const {query}=t,{h}=await prepare(t);
  const current=await h.state();
  assert.equal(current.players.length,3);
  assert.deepEqual(current.harbor,{plan:harborPlan,inside:false,done:0});
  assert(bayValid(current.harbor));assert.equal(current.seq,0);
  assert.equal((await h.state(current.cursor)).same,true);
  const [permissions]=await query(`select
    has_function_privilege('authenticated','warmth_coast_private.isle_answer(int,boolean,jsonb)','execute') internal,
    has_table_privilege('authenticated','warmth_coast_private.passes','select,update') direct,
    has_function_privilege('anon','public.warmth_link_coast_act(uuid,uuid,uuid,int,int,uuid,text,jsonb)','execute') guest`);
  assert.deepEqual(permissions,{internal:false,direct:false,guest:false});
  const grid=await query(`select n,warmth_coast_private.isle_foot(n) f,warmth_coast_private.isle_nearby(n) mark,
    array(select warmth_coast_private.isle_walk(n,d) from unnest(array['N','E','S','W']) d) paths
    from generate_series(0,$1::int-1) n`,[cells]);
  assert.equal(grid.length,cells);assert.equal(grid.filter(g=>g.f).length,7036);
  for(const {n,f,mark,paths} of grid){
    assert.equal(f,free(n),'walkable '+n);assert.equal(mark,near(n)?.id??null,'location '+n);
    for(const [i,d] of [...'NESW'].entries())assert.equal(paths[i]??-1,next(n,d),'edge '+n+d);
  }
  const positions=await query('select warmth_coast_private.isle_spot(i) n from generate_series(0,23) i');
  assert.deepEqual(positions.map(r=>r.n),pins.map(p=>p.at));
  const points=await query(`select warmth_coast_private.isle_endpoint(i,false) a,warmth_coast_private.isle_endpoint(i,true) b
    from generate_series(0,8) i`);
  assert.deepEqual(points,jobs.map(j=>({a:j.source.id,b:j.target.id})));
  for(const j of jobs)assert(correct(j,answers[j.id]),String(j.id));
}));

test('travel requires consent at a station, separates avatars, keeps the mainland, and uses the original admission receipt',()=>outing(async t=>{
  const {h,a,b}=await prepare(t);
  const start=await h.state();
  await h.walk(mainland[1].at);
  await assert.rejects(board(h),/COAST_PATH/);
  await h.walk(mainland[24].at);
  for(const body of [{confirm:true},hand({}),hand({confirm:false}),hand({confirm:true,journal:{}}),{map:'x',confirm:true}])
    await assert.rejects(h.step('embark',body),/COAST_(INPUT|PLAN)/);
  const prev=await h.state(),nonce=uuid(),inbound=hand({confirm:true});
  const d=await h.act(prev.seq+1,'embark',inbound,nonce);
  assert(d.harbor.inside);assert.equal(d.lease,start.lease);assert.equal(d.generation,start.generation);
  assert.equal(d.players.length,1);assert.equal(self(d).cell,pier(0).at);
  assert(atSea(self(d),d.harbor,Date.parse(d.now)));
  const second=await h.act(prev.seq+1,'embark',inbound,nonce);
  assert(second.duplicate);assert.equal(second.cursor,d.cursor);
  await assert.rejects(h.act(prev.seq+1,'land',inbound,nonce),/COAST_SEQ/);
  for(const p of [a,b]){
    const other=await p.state();
    assert(!other.harbor.inside);assert.equal(other.players.length,2);
    assert(!other.players.some(q=>q.id===d.me));
    assert(!JSON.stringify(other).includes(h.sid));
  }
  await assert.rejects(h.step('walk',{moves:'N'}),/COAST_PATH/);
  await assert.rejects(h.step('ride',{area:2}),/COAST_PATH/);
  await assert.rejects(h.step('signal',{job:0}),/COAST_PATH/);
  await assert.rejects(sail(h,'sail',{area:0}),/COAST_PATH/);
  await assert.rejects(sail(h,'sail',{area:3}),/COAST_INPUT/);
  for(const moves of ['','S'.repeat(100),'E'.repeat(513),'N!','2S']){
    await assert.rejects(sail(h,'hike',{moves}),/COAST_PATH/);
  }
  assert.equal((await h.state(d.cursor)).same,true);
  const joined=await board(a);
  assert.equal(joined.players.length,2);
  assert((await h.state(d.cursor)).players.some(x=>x.id===a.u.pid));
  await h.step('wave',{code:1});
  assert.equal((await a.state()).players.find(x=>x.id===h.u.pid).gesture,1);
  assert.equal((await b.state()).players.length,1);
  for(const area of [1,2,0,2,1,0]){
    const ride=await sail(h,'sail',{area});assert.equal(self(ride).cell,pier(area).at);
  }
  await reach(h,pins[3]);
  await assert.rejects(sail(h,'sail',{area:1}),/COAST_PATH/);
  await assert.rejects(home(h),/COAST_PATH/);
  await reach(h,pier(1));await assert.rejects(sail(h,'land'),/COAST_INPUT/);
  const back=await home(h);
  assert.equal(self(back).cell,mainland[24].at);
  assert(!back.harbor.inside);assert.equal(self(back).gesture,undefined);
  assert((await b.state()).players.some(x=>x.id===h.u.pid));
  assert.equal((await a.state()).players.length,1);
  await assert.rejects(sail(h,'hike',{moves:'N'}),/COAST_PATH/);
  assert.equal(self(await h.step('ride',{area:2})).cell,mainland[16].at);
  await a.leave();
  const again=t.guest(a.u,uuid(),2);
  const reset=await again.enter();
  assert(!reset.harbor.inside);assert.equal(self(reset).cell,mainland[0].at);
  await assert.rejects(a.state(),/COAST_GONE/);
}));

test('two distinct people solve all nine linked projects with the server as the only writer, even with concurrent claims',()=>outing(async t=>{
  const {h,a,b}=await prepare(t);
  for(const p of [h,a,b])await board(p);
  for(const j of jobs){
    await reach(h,j.source);await reach(a,j.target);
    const first=task(j);
    await assert.rejects(sail(a,'light',first),/COAST_PATH/);
    await assert.rejects(sail(h,'light',{...first,answer:[77,77]}),/COAST_PUZZLE/);
    await assert.rejects(sail(h,'light',{...first,repair:true}),/COAST_INPUT/);
    await assert.rejects(sail(h,'light',{...first,turn:uuid()}),/COAST_INPUT/);
    if(j.id===0)first.answer=[12,13,9,5,6,7,3];
    const row=await sail(h,'light',first),own=self(row),signal=own.aid;
    assert.equal(signal.job,j.id);assert(atSea(own,row.harbor,Date.parse(row.now)));
    assert(Date.parse(signal.until)-Date.parse(row.now)<=180000);
    assert.deepEqual(Object.keys(signal).sort(),['job','turn','until']);
    assert.deepEqual((await a.state()).players.find(p=>p.id===h.u.pid).aid,signal);
    assert(!('relay' in own));
    const goal=task(j,signal.turn);
    await assert.rejects(sail(h,'light',first),/COAST_TURN/);
    await assert.rejects(sail(h,'repair',goal),/COAST_PATH/);
    await assert.rejects(sail(a,'repair',{...goal,answer:goal.answer.map(String)}),/COAST_PUZZLE/);
    await assert.rejects(sail(a,'repair',{...goal,turn:uuid()}),/COAST_TURN/);
    if(j.id===0){
      await reach(b,j.target);
      const results=await Promise.allSettled([sail(a,'repair',goal),sail(b,'repair',goal)]);
      assert.equal(results.filter(v=>v.status==='fulfilled').length,1);
      assert.match(results.find(v=>v.status==='rejected').reason.message,/COAST_DONE/);
    }else{
      if(j.id===1)goal.answer=[12,13,9,5,6,7,3];
      await t.rewind(a.u);
      const nonce=uuid(),seq=(await a.state()).seq+1;
      const applied=await a.act(seq,'repair',hand(goal),nonce);
      const same=await a.act(seq,'repair',hand(goal),nonce);
      assert.equal(applied.cursor,same.cursor);assert(same.duplicate);
      await assert.rejects(a.act(seq,'repair',hand({...goal,turn:uuid()}),nonce),/COAST_SEQ/);
    }
    const after=await h.state();
    assert.equal(after.harbor.done,(2<<j.id)-1);assert.equal(after.done,0);
    assert.equal(self(after).aid,undefined);
    await assert.rejects(sail(h,'light',first),/COAST_DONE/);
  }
  await t.pg.query(harbor);
  const end=await h.state();
  assert.equal(end.harbor.done,511);assert.equal(end.players.length,3);
  await reach(h,pier(0));const mainland=await home(h);
  assert.equal(mainland.done,0);assert.equal(mainland.harbor.done,511);
  assert(!JSON.stringify(await t.lobby()).includes('harbor'));
  await t.close();await assert.rejects(h.state(),/COAST_GONE/);
}));

test('an old invitation cannot repair after movement, cancellation, expiry, leaving, a block or a removed member',()=>outing(async t=>{
  const {h,a,b}=await prepare(t);await board(a);await board(b);
  const job=jobs[7];await reach(a,job.source);await reach(b,job.target);
  const start=async(p=a)=>self(await sail(p,'light',task(job))).aid.turn;
  const reject=turn=>assert.rejects(sail(b,'repair',task(job,turn)),/COAST_TURN/);
  let turn=await start();await assert.rejects(sail(a,'unlight',{turn:uuid()}),/COAST_TURN/);
  await sail(a,'unlight',{turn});await reject(turn);
  turn=await start();await sail(a,'hike',{moves:'NS'});await reject(turn);
  turn=await start();
  await t.query("update warmth_coast_private.passes set aid_until=now()-interval '1 second' where pid=$1",[a.u.pid]);
  assert.equal(self(await a.state()).aid,undefined);await reject(turn);
  turn=await start();await a.leave();await reject(turn);
  const [cleared]=await t.query('select island,aid,aid_id,aid_until from warmth_coast_private.passes where pid=$1',[a.u.pid]);
  assert.deepEqual(cleared,{island:null,aid:null,aid_id:null,aid_until:null});
  const recovered=t.guest(a.u,a.sid,2);
  await recovered.enter();await board(recovered);await reach(recovered,job.source);
  const other=await start(recovered);
  await reject(turn);
  await b.u.call('block',a.u.pid);
  assert(!(await b.state()).players.some(p=>p.id===a.u.pid));
  await reject(other);
  await t.host.call('remove',t.room,a.u.pid);await reject(other);
  assert.equal((await h.state()).harbor.done,0);
  await assert.rejects(recovered.state(),/COAST_GONE/);
}));

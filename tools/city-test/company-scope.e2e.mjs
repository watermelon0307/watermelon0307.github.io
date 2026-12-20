// Intercept the transport only after (or before) authentic requests. Never
// substitute a successful response or project a guessed player position.
import assert from 'node:assert/strict';
import {tour,until,sleep} from './company-fixture.mjs';
import {self} from './db.mjs';
import {pins} from '../../os/city/grid.mjs';

async function lose(u,op){
  let lost;
  await u.ctx.route('**/rest/v1/rpc/warmth_link_coast_'+op,async route=>{
    const response=await route.fetch();
    if(!response.ok())return route.fulfill({response});
    lost=await response.json();
    await route.abort('failed');
  },{times:1});
  return ()=>lost;
}
const idle=async u=>!(await u.rpc('coast_list')).rooms[0].outing?.inside;
const unshared=async u=>{
  await u.get('#city-view').waitFor({state:'detached',timeout:8500});
  assert.equal(await u.get('#coast canvas').count(),0);
  assert.doesNotMatch(await u.info(),/輕舟|岸邊/);
};
await tour(async(a,b,room)=>{
  assert.equal(await b.cmd('photo').count(),0);
  assert.equal(await b.cmd('face').count(),0);
  await b.dock('rail');
  assert.equal(await b.cmd('stamp').count(),0);
  assert.equal(await b.cmd('islands').count(),0,'solo journals must stay off group voyages');
  await b.panel('line',1);
  const getLost=await lose(b,'act');
  await b.panel('ride',1);await b.at(pins[8].at);
  const s=await b.state();
  assert.equal(s.nonce,getLost()?.nonce);
  assert.equal(self(s).cell,pins[8].at);
  assert.equal(b.logs.filter(r=>r.op==='act').length,1);
  assert(b.logs.some(r=>r.op==='state'&&!r.args.p_known));
  console.log('lost ride confirmation recovered by nonce without retry');
  if(await b.root.getAttribute('data-mode')==='3d')await b.tap('mode');
  await b.get('#coast[data-mode=flat]').waitFor();
  await a.dock('wave');await a.panel('greet',5);
  await b.dock('crew');
  await b.get('#city-sheet').getByText(/謝謝/).first().waitFor({timeout:5400});
  await b.panel('visit',a.me.id);
  await b.at(pins[0].at);
  await b.shot('flat');
  // A real window transition tears down the presence and leaves a clean
  // journal. Merely returning to this OS window cannot opt back in.
  await b.p.evaluate(()=>WarmthOS.nav('Files.html',{}));
  await unshared(b);
  await a.count(1);
  await until(()=>idle(b),'hidden peer persists');
  await b.p.evaluate(()=>WarmthOS.back());
  await b.get('[data-act="meet"]').waitFor();
  assert.equal(await b.get('#coast canvas').count(),0);
  const check=b.logs.filter(r=>r.op==='enter').length;
  await b.get('[data-act="meet"]').tap();
  await b.cmd('style',room).waitFor();
  assert.equal(b.logs.filter(r=>r.op==='enter').length,check);
  // Hold an admission request. A leave for that exact pending generation
  // must make a late delivery unusable.
  let begin,release,finished;
  const seen=new Promise(r=>begin=r),later=new Promise(r=>release=r);
  const completed=new Promise(r=>finished=r);
  await b.ctx.route('**/rest/v1/rpc/warmth_link_coast_enter',async route=>{
    begin();await later;
    try{
      const response=await route.fetch();
      finished(response.status());
      await route.fulfill({response});
    }catch{finished(0);}
  },{times:1});
  await b.panel('style',room);await b.panel('review');await b.panel('go');
  await seen;
  await b.p.evaluate(()=>WarmthOS.nav('Files.html',{}));
  await until(async()=>b.logs.filter(r=>r.op==='leave').length>=2,'missing cancel');
  await until(async()=>(await b.rpc('coast_list')).rooms[0].outing.generation===2,'pending generation not invalidated');
  release();
  assert.equal(await completed,400);
  await b.p.evaluate(()=>WarmthOS.back());
  await b.get('[data-act="meet"]').waitFor();
  await unshared(b);
  assert(await idle(b));
  console.log('leaving while entering suppresses late admission and drawing');
  await b.get('[data-act="meet"]').tap();await b.enter();await a.count(2);
  assert.equal((await b.state()).generation,3);
  await b.dock('crew');
  await b.cmd('wave').first().waitFor();
  await a.rpc('block',{p_user:b.me.id});
  await unshared(b);await a.count(1);
  assert(!(await a.state()).players.some(x=>x.id===b.me.id));
  assert(!JSON.stringify(await b.rpc('coast_list')).includes(a.me.id));
  assert(!b.ops.some(x=>x==='send'));
  console.log('block removes the peer, all displayed names and interactive geometry');
  await a.tap('exit');
  await until(()=>idle(a),'exit not confirmed');
  await a.p.evaluate(()=>WarmthOS.back());
  assert.equal(await a.input.inputValue({timeout:8000}),'DO_NOT_SEND_MY_DRAFT');
  await sleep(220);
  console.log('private group draft is unmodified');
});

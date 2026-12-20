import assert from 'node:assert/strict';
import {tour,until} from './company-fixture.mjs';

const ready=u=>u.get('[data-wall=home]').waitFor({timeout:14000});
const rows=(u)=>u.logs.filter(r=>r.op==='fit'&&r.args.p_action==='fit');
const fit='**/rest/v1/rpc/warmth_link_coast_fit';
async function second(u){
  await u.panel('gw-pick',0);
  for(let i=5;i<10;i++)await u.panel('gw-cell',i);
  await u.panel('gw-review');
}
async function before(a,b,room){
  const view=u=>u.rpc('coast_glass',{p_actor:u.me.id,p_room:room});
  for(const u of [a,b])await u.panel('glass',room);
  await a.panel('gw-start');await a.panel('gw-commit');
  await second(b);await b.cmd('gw-commit').waitFor();
  await a.panel('gw-pause');await a.panel('gw-commit');
  await ready(b);
  assert.equal(await b.cmd('gw-commit').count(),0);
  assert.equal(await b.cmd('gw-pick').count(),0);
  assert.equal(rows(b).length,0);
  assert(!('panels' in await view(b)));
  await a.panel('gw-start');await a.panel('gw-commit');
  await second(b);
  console.log('pause removed an open draft, no unsolicited install');
  let received;
  await b.ctx.route(fit,async route=>{
    const response=await route.fetch();
    assert(response.ok());
    received=await response.json();
    await route.abort('failed');
  },{times:1});
  await b.panel('gw-commit');
  await b.get('[data-wall=edit] [data-city=gw-cell][data-key="5"]:disabled').waitFor({timeout:10500});
  assert(received.changed);
  assert.equal(rows(b).length,1);
  const req=rows(b)[0].args;
  assert.equal(received.ack,req.p_nonce);
  assert(b.logs.some(r=>r.op==='glass'&&r.args.p_nonce===received.ack));
  assert.deepEqual(req.p_data,{panel:0,day:0,rows:[-1,31,-1,-1,-1]});
  assert.deepEqual(Object.keys(req).sort(),['p_action','p_actor','p_confirm','p_data','p_nonce','p_permit','p_room']);
  assert.equal((await view(b)).revision,4);
  console.log('query verified a committed installation without reissuing it');
  await b.panel('gw-cell',1);
  await b.p.evaluate(()=>WarmthOS.nav('Files.html',{}));
  await b.get('[data-wall]').waitFor({state:'detached',timeout:8500});
  assert.doesNotMatch(await b.info(),/黃昏小隊|gw-cell/);
  assert.equal(rows(b).length,1);
  await b.p.evaluate(()=>WarmthOS.back());
  await b.get('[data-act=meet]').tap();await b.panel('glass',room);
  await b.panel('gw-pick',0);
  assert.equal(await b.cmd('gw-cell',1).getAttribute('data-value'),'-1');
  assert(await b.cmd('gw-cell',5).isDisabled());
  await b.panel('return');await b.panel('return');await a.panel('return');
  for(const u of [a,b])assert(!u.logs.some(r=>['enter','create','act','renew'].includes(r.op)));
  console.log('no presence while editing, hidden panes clear uncommitted tiles only');
}
await tour(async(a,b,room)=>{
  assert.deepEqual((await a.state()).gallery[0],[-1,31,-1,-1,-1]);
  await a.dock('crew');await a.panel('leave');await b.count(1);
  await a.show();await a.panel('glass',room);
  await a.panel('gw-pause');await a.panel('gw-commit');
  await until(async()=>!(await b.state()).gallery,'still shared');
  await b.tap('spot',0,'#city-status ');
  await b.get('#city-sheet [data-glass="0"]').waitFor({state:'detached',timeout:13500});
  assert.equal(await b.get('[data-glass]').count(),0);
  await b.shot('paused');
  console.log('withdrawal removes the projection from an active trip');
},{before,link:false});

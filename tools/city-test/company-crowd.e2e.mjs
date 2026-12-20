// Eight distinct, real Link identities in a disposable local stack. Two
// web clients and six API clients. The ninth has no entry or roster.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {tour,sleep,until} from './company-fixture.mjs';
import {cityPlan} from '../../os/city/plan.mjs';
import {initial} from '../../os/city/engine.mjs';
import {pins} from '../../os/city/grid.mjs';
await tour(async(a,b,room,guests)=>{
  const p_id=(await b.state()).id;
  for(const [i,u] of guests.entries()){
    const face=initial().face;
    face[0]=i%6;face[2]=i;face[8]=i%4;face[9]=i;face[10]=i%4;
    u.q={p_id,p_sid:randomUUID(),p_generation:1};
    const {badge}=(await u.rpc('coast_list')).rooms.find(p=>p.room===room).outing;
    u.enter=err=>u.rpc('coast_enter',{...u.q,p_generation:0,p_actor:u.me.id,p_face:face,p_badge:badge,p_plan:cityPlan,p_confirm:true},err);
    u.ride=(area,seq)=>u.rpc('coast_act',{...u.q,p_actor:u.me.id,p_seq:seq,p_nonce:randomUUID(),p_op:'ride',p_data:{area}});
  }
  const arrived=guests.slice(0,6),last=guests.at(-1);
  await Promise.all(arrived.map(u=>u.enter()));
  await Promise.all([a.count(8),b.count(8)]);
  await last.enter(/LINK_COAST_FULL/);
  assert.equal((await last.rpc('coast_list')).rooms[0].outing.inside,false);
  await last.rpc('coast_state',last.q,/LINK_COAST_GONE/);
  await b.shot('eight');
  await b.dock('crew');
  await b.shot('eight-crew');
  const n=a.logs.length;
  const start=Date.now();
  const result=await Promise.all(arrived.map((u,i)=>u.ride(1+i%5,1)));
  assert(result.every(r=>r.players.length===8));
  await until(async()=>await b.get('#city-sheet [data-city=visit]').count()===6,'crew route count');
  const duration=Date.now()-start;
  const reads=a.logs.slice(n).filter(x=>['state','renew'].includes(x.op)).length;
  console.log('six commits to visible roster',duration,'ms. Incoming state reads',reads);
  assert(reads<=6);
  const state=await a.state();
  for(let i=0;i<6;i++)assert.equal(state.players.find(p=>p.id===guests[i].me.id).cell,pins[(1+i%5)*8].at);
  await arrived[0].rpc('coast_leave',arrived[0].q);
  await Promise.all([a.count(7),b.count(7)]);
  await last.enter();
  await Promise.all([a.count(8),b.count(8)]);
  assert(!(await b.state()).players.some(p=>p.id===arrived[0].me.id));
  await b.panel('close');
  await a.tap('exit');
  await b.count(7);
  await a.get('[data-act=meet]').tap();
  await a.panel('finish',room);
  await b.count(7);
  await a.panel('end');
  await b.get('#city-view').waitFor({state:'detached',timeout:9000});
  await last.rpc('coast_state',last.q,/LINK_COAST_GONE/);
  await sleep(150);
  console.log('new admission, previous seat erased and owner close validated');
},{link:false,extra:7});

// Two logged-in travelers, two viewports, real room state and two puzzles
// per job. Runs only against the isolated local services used by Coast.
import assert from 'node:assert/strict';
import {tour,sleep} from './company-fixture.mjs';
import {jobs,motifs} from '../../os/city/tide-work.mjs';
import {pier} from '../../os/city/tide-grid.mjs';
import {survey,harborPlan} from '../../os/city/harbor-model.mjs';
import {self} from './db.mjs';

const cards=[[2,0,1],[1,2,0],[2,1,0]];
const courses=[[13,9,5,6,2,3],[8,9,5,4,0,1,2,3],[13,14,10,9,8,4,5,1,2,3]];
const enter=async u=>{
  await u.dock('rail');
  assert.equal(await u.cmd('islands').count(),0);
  await u.panel('harbor');
  assert.equal(await u.cmd('tide-embark').count(),0);
  assert.equal((await u.state()).harbor.inside,false);
  await u.shot('embark');
  await u.panel('embark');
  await u.get('#coast[data-region=islands][data-mode]').waitFor({timeout:12000});
  await u.at(pier(0).at);
};
const land=async(u,at)=>{
  await u.dock('rail');await u.panel('return');await u.panel('land');
  await u.get('#coast[data-region=coast][data-mode]').waitFor();
  await u.at(at);
  assert.equal((await u.state()).harbor.inside,false);
};
const walk=async(u,pin)=>{
  await u.dock('index');
  await u.get('#city-query').fill(pin.code);await u.panel('spot',pin.id);
  assert.equal(await u.cmd('tide-note').count()+await u.cmd('wait').count()+await u.cmd('tide-dream').count(),0);
  await u.panel('walk',pin.id);await u.at(pin.at);
};
const open=async(u,j)=>{
  await u.dock('jobs');await u.panel('zone',j.area);await u.panel('job',j.id);
};
const solve=async(u,j)=>{
  if(j.k===0)for(const [i,n] of cards[j.area].entries())await u.panel('specimen',i*3+n);
  if(j.k===1)for(const n of courses[j.area])await u.panel('chart',n);
  if(j.k===2)for(const i of [0,2])for(let k=0;k<motifs[j.area][i];k++)await u.panel('tile',i);
};
const prepare=async(a,b,j)=>{
  await open(a,j);await a.panel('survey');await solve(a,survey(j));
  await a.panel('submit-repair');
  await a.cmd('unlight').waitFor({timeout:6500});
  const aid=self(await a.state()).aid;
  assert.equal(aid.job,j.id);
  await b.get('#city-status [data-city=job][data-key="'+j.id+'"]').waitFor();
  return aid;
};

await tour(async(a,b)=>{
  const origin=self(await a.state()).cell;
  await enter(a);await b.count(1);
  assert.equal((await a.state()).players.length,1);
  assert.equal((await b.state()).players.length,1);
  await enter(b);
  await Promise.all([a.count(2),b.count(2)]);
  console.log('two maps isolated, boarding agreed, island entry',await a.root.getAttribute('data-mode'),await b.root.getAttribute('data-mode'));
  await a.shot('pier');await b.shot('pier-small');
  await b.dock('crew');await b.shot('island-crew');await b.panel('close');
  for(const u of [a,b]){
    if(await u.root.getAttribute('data-mode')==='3d'){
      await u.tap('mode');await u.get('#coast[data-mode=flat]').waitFor();
    }
    assert.equal((await u.state()).harbor.plan,harborPlan);
    assert.equal(await u.cmd('log').count()+await u.cmd('photo').count(),0);
  }
  for(const area of [1,2,0,2,1,0]){
    await b.dock('rail');await b.panel('line',area);
    await sleep(180);await b.panel('ride',area);await b.at(pier(area).at);
  }
  console.log('six ferries across three islands');
  for(const j of jobs){
    await Promise.all([walk(a,j.source),walk(b,j.target)]);
    if(j.id===0){
      const old=await prepare(a,b,j);
      await b.tap('job',j.id);await b.panel('receive',old.turn);await b.panel('specimen',2);
      await a.shot('send');await b.shot('survey-answer');
      await a.panel('unlight');await a.get('#city-sheet').waitFor({state:'hidden'});
      await b.get('#city-puzzle').waitFor({state:'detached'});
      assert.match(await b.get('#city-sheet').innerText(),/訊號已結束/);
      assert.notEqual((await prepare(a,b,j)).turn,old.turn);
      assert.equal(await b.cmd('submit-repair').count(),0);
      await b.panel('close');
    }else await prepare(a,b,j);
    await b.tap('job',j.id);await b.panel('receive');
    if(j.id===0){
      await b.panel('specimen',1);await b.panel('submit-repair');
      await b.get('#city-feedback[data-bad=true]').waitFor();
      assert.match(await b.get('#city-feedback').innerText(),/作答已保留/);
      assert.equal((await a.state()).harbor.done,0);
      const before=await b.get('#city-puzzle').innerHTML();
      await a.panel('close');await a.dock('wave');await a.panel('greet',2);
      await b.get('#city-shouts div').first().waitFor({state:'attached',timeout:6000});
      assert.equal(await b.get('#city-puzzle').innerHTML(),before);
      await b.panel('clear');
    }
    await solve(b,j);await b.shot('repair-'+j.id);
    let receipt;
    if(j.id===0){
      await b.ctx.route('**/rest/v1/rpc/warmth_link_coast_act',async r=>{
        const actual=await r.fetch();
        assert(actual.ok());receipt=await actual.json();
        await r.abort('failed');
      },{times:1});
    }
    await b.panel('submit-repair');
    for(const u of [a,b])await u.get('#coast[data-done="'+(j.id+1)+'"]').waitFor({timeout:9900});
    const d=await b.state();
    if(j.id===0){
      assert.equal(receipt.nonce,d.nonce);
      assert.equal(b.logs.filter(r=>r.args.p_op==='repair'&&r.args.p_data?.answer?.[0]===2).length,1);
      console.log('replacement never adopted, answers survived wave, receipt recovered with no resubmission');
    }else await a.panel('close');
    assert.equal(d.harbor.done,(1<<(j.id+1))-1);
    assert.equal(d.done,0);
    assert(!d.players.some(p=>p.aid||p.relay));
    await b.panel('close');
  }
  await b.dock('jobs');await b.shot('restored');await b.panel('close');
  await Promise.all([walk(a,pier(1)),walk(b,pier(2))]);
  await land(a,origin);await b.count(1);await land(b,origin);
  await a.count(2);await b.count(2);
  assert.equal((await a.state()).harbor.done,511);
  await a.dock('jobs');await a.panel('job',0);await a.shot('back-on-coast');await a.panel('close');
  assert.equal(await a.input.inputValue(),'DO_NOT_SEND_MY_DRAFT');
  for(const u of [a,b]){
    assert.equal(u.logs.filter(r=>r.op==='enter').length,1);
    assert(!u.logs.some(r=>r.op==='leave'));
  }
  console.log('nine cooperative jobs on one admission, mainland state and draft unchanged');
});

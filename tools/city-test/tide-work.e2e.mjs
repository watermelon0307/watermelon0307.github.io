// Solve the nine restorations using the keyboard/touch UI, then collect all
// twelve observations, including both coast crossings with an open project.
import assert from 'node:assert/strict';
import {withCoast} from './fixture.mjs';
import {jobs,motifs} from '../../os/city/tide-work.mjs';
import {watch,tide} from '../../os/city/tide-engine.mjs';
import {pier} from '../../os/city/tide-grid.mjs';

const animals=[[2,0,1],[1,2,0],[2,1,0]];
const routes=[[13,9,5,6,2,3],[8,9,5,4,0,1,2,3],[13,14,10,9,8,4,5,1,2,3]];
await withCoast(async({page,q,dock,panel,use,shot,read,open,wk})=>{
  if(await q('#coast').getAttribute('data-mode')==='3d')await use('mode');
  const embark=async()=>{
    await dock('rail');await panel('islands');await panel('tide-embark');
    await q('#coast[data-region=islands][data-mode=flat]').waitFor();
  };
  await embark();
  const here=()=>use('spot',null,'#city-status ');
  const go=async p=>{
    if((await read()).tide.at===p.at)return;
    await dock('index');
    await q('#city-query').fill(p.code);await panel('spot',p.id);
    await panel('walk',p.id);
    assert.equal((await read()).tide.at,p.at);
  };
  const wait=async phase=>{
    if(tide((await read()).coast.clock).phase!==phase)await panel('wait',phase);
    assert.equal(tide((await read()).coast.clock).phase,phase);
  };
  const select=async j=>{
    await dock('jobs');await panel('zone',j.area);await panel('job',j.id);await panel('tide-accept',j.id);
  };
  await select(jobs[3]);await panel('drop',3);await panel('tide-drop',3);await panel('close');
  assert.equal((await read()).tide.task,null);
  for(const j of jobs){
    await select(j);
    await panel('walk',j.source.id);await use('active');await panel('tide-start',j.id);
    assert.equal((await read()).tide.at,j.source.at);
    if(j.id===2){
      await panel('close');await go(pier(0));await dock('rail');await panel('return');await panel('tide-return');
      await q('#coast[data-region=coast]').waitFor();
      await use('exit');await open();await embark();
      assert.deepEqual((await read()).tide.task,{id:j.id,started:true});
      await use('active');
    }
    await panel('walk',j.target.id);await use('active');
    await wait(j.phase);
    await panel('game',j.id);await shot('game'+j.id);
    if(j.k===0){
      for(const [i,n] of animals[j.area].entries())await panel('specimen',i*3+n);
    }else if(j.k===1){
      const a=routes[j.area];
      assert(await q('dialog [data-cell=rock]').first().isDisabled());
      assert(await q('dialog [data-city=erase]').isDisabled());
      await panel('chart',a[0]);await panel('erase');
      assert.equal(await q('dialog [data-cell=route]').count(),1);
      assert.match(await q('dialog [data-city=chart]').first().getAttribute('aria-label'),/橫列.*直行/);
      for(const n of a)await panel('chart',n);
      assert.equal(await q('dialog [data-cell=route]').count(),a.length+1);
      assert.equal(await q('dialog [data-city=chart]:enabled').count(),0);
    }else{
      const first=q('dialog [data-city=tile]').first();
      assert.match(await first.getAttribute('aria-label'),/樣板/);
      if(!wk){
        await first.press('Enter');
        assert(await first.evaluate(e=>e.matches(':focus')));
      }else await panel('tile',0);
      assert.equal(await first.innerText(),'→');
      await panel('clear');
      for(const i of [0,2])for(let k=0;k<motifs[j.area][i];k++)await panel('tile',i);
    }
    await shot('puzzle'+j.id);
    await panel('tide-complete',j.id);
    assert.equal((await read()).tide.done.length,j.id+1);
    await panel('vista');await shot('finished'+j.id);
  }
  for(const n of watch){
    await go(n.pin);await here();await wait(n.phase);
    await panel('tide-note',n.id);
    assert.equal(await q('[data-city="tide-note"]').count(),0);
    await panel('close');
  }
  for(let i=0;i<3;i++)await go(pier(i));
  const trip=await read();
  assert.equal(trip.tide.seen.length,24);
  assert.equal(trip.tide.done.length,9);
  assert.equal(trip.tide.notes.length,12);
  assert.equal(trip.tide.task,null);
  await use('time');await panel('rest',21);
  await dock('log');await shot('all');await panel('file-log');
  const text=await q('dialog .ti-log').innerText();
  assert.equal((text.match(/旅程日/g)||[]).length,21);
  for(const {name} of jobs)assert(text.includes(name));
  for(const n of watch)assert(text.includes(n.text));
  await panel('close');
  await use('exit');await open();
  assert.deepEqual((await read()).tide,trip.tide);
  console.log('9 projects, all 24 landmarks, 12 observations, reset, drop, round trip with tools and reopen passed');
});

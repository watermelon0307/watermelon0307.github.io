import {tour,wk} from './company-fixture.mjs';
import assert from 'node:assert/strict';
import {jobs} from '../../os/city/jobs.mjs';
import {survey} from './company-survey.mjs';
await tour(async(a,b,room)=>{
  const meter=survey(b),{inspect,issues}=meter;
  if(await b.root.getAttribute('data-mode')==='3d')await b.tap('mode');
  await b.get('#coast[data-mode=flat]').waitFor();
  await inspect('hud');
  for(const panel of ['help','crew','wave','jobs']){
    if(panel==='help')await b.tap('help');
    else await b.dock(panel);
    await inspect(panel);
    await b.panel('close');
  }
  await b.tap('exit');await a.count(1);
  await b.get('[data-act=meet]').tap();await b.cmd('style',room).waitFor();
  await inspect('lobby');
  await b.panel('style',room);await inspect('look');
  await b.panel('review');await inspect('confirm');
  await b.panel('go');await b.count(2);
  const j=jobs[2];
  await a.dock('jobs');await a.panel('job',2);await a.panel('walk',j.source.id);await a.at(j.source.at);
  await a.dock('jobs');await a.panel('job',2);await a.panel('signal');
  await b.get('#city-status [data-city=job][data-key="2"]').waitFor();
  await b.tap('job',2);await inspect('relay');
  await b.panel('walk',j.target.id);await b.at(j.target.at);
  await b.tap('job',2);await b.panel('sort');await inspect('board');
  assert.equal(await b.get('#ct-board [data-city=symbol]').count(),4);
  assert(a.logs.some(r=>r.op==='renew'),'standing user retained via lease renewal');
  const n=meter.count;
  assert.equal(n,300);
  console.log(wk?'WebKit':'Chromium',n,'live panel states');
  for(const issue of issues.slice(0,12))console.log(JSON.stringify(issue));
  assert.equal(issues.length,0);
},{link:false});

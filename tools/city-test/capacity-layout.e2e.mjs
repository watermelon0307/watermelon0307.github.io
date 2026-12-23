import assert from 'node:assert/strict';
import {tour,wk} from './company-fixture.mjs';
import {survey} from './company-survey.mjs';

let inspected=0;
async function inspect(u,name){
  const s=survey(u);
  await s.inspect(name);
  assert.deepEqual(s.issues,[]);
  inspected+=s.count;
}
await tour(async(a,b,room)=>{
  await b.dock('crew');
  await inspect(b,'crew');
  await b.panel('close');
  await b.tap('exit');
  await a.count(1);
  await b.get('[data-act=meet]').tap();
  await b.cmd('style',room).waitFor();
  await b.panel('style',room);
  await b.panel('review');
  await inspect(b,'review');
  await b.panel('return');
  await b.panel('return');
  assert.equal(b.logs.filter(x=>x.op==='enter').length,1);
  assert.equal((await a.state()).players.length,1);
  assert.equal(inspected,120);
  console.log(wk?'WebKit':'Chromium',inspected,'live capacity panels. Back did not join.');
},{link:false,limit:16,mobileHost:true,inspect});

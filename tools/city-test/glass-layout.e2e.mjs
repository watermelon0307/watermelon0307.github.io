import {tour,wk} from './company-fixture.mjs';
import {survey} from './company-survey.mjs';
import assert from 'node:assert/strict';

async function before(a,b,room){
  const meter=survey(b),{inspect,issues}=meter;
  await b.panel('glass',room);
  await b.get('[data-wall="home"]').waitFor();
  await inspect('inactive');
  await a.panel('glass',room);await a.panel('gw-start');await a.panel('gw-commit');
  await b.cmd('gw-pick',6).waitFor();
  await inspect('tiles');
  await b.panel('gw-shelf');await inspect('shelf');await b.panel('return');
  await b.panel('gw-pick',6);await inspect('daily');await b.panel('return');
  await b.panel('gw-pick',0);await inspect('window');
  await b.panel('gw-help');await inspect('help');await b.panel('gw-back');
  await b.panel('gw-hint');await inspect('tile hint');
  await b.panel('gw-cell',5);await b.panel('gw-cell',5);
  await inspect('issue');
  await b.panel('return');await inspect('discard');await b.panel('gw-back');
  await b.panel('gw-undo');
  for(const i of [6,7,8,9])await b.panel('gw-cell',i);
  await b.panel('gw-review');await inspect('install');
  for(const row of issues)console.log(JSON.stringify(row));
  assert.equal(meter.count,300);
  assert.equal(issues.length,0);
  console.log(wk?'WebKit':'Chromium',meter.count,'workshop layouts and languages');
  await b.panel('gw-commit');await b.get('[data-wall=edit]').waitFor();
  await b.panel('return');await b.panel('return');await a.panel('return');
}
await tour(async(a,b)=>{
  assert.deepEqual((await b.state()).gallery[0],[-1,31,-1,-1,-1]);
},{before,link:false});

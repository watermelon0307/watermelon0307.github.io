import assert from 'node:assert/strict';
import {tour,until} from './company-fixture.mjs';
import {pixels} from '../../os/city/glass-grid.mjs';

const sheet=(u,mode)=>u.get('#city-sheet[data-wall="'+mode+'"]').waitFor({timeout:12000});
const value=(u,i)=>u.cmd('gw-cell',i).getAttribute('data-value',{timeout:3000});
const train=[14,31,21,31,10];
async function lay(u,rows){
  const answer=pixels(train);
  for(const y of rows)for(let i=y*5;i<y*5+5;i++){
    await u.panel('gw-cell',i);
    if(answer[i]===0)await u.panel('gw-cell',i);
  }
}
async function before(a,b,room){
  const view=u=>u.rpc('coast_glass',{p_actor:u.me.id,p_room:room});
  await b.panel('glass',room);await sheet(b,'home');
  assert.equal(await b.cmd('gw-start').count(),0);
  await a.panel('glass',room);await a.panel('gw-start');
  assert(!(await view(a)).active);
  await a.panel('gw-commit');
  await b.cmd('gw-pick',0).waitFor({timeout:14500});
  await b.shot('glass');await a.shot('hall');
  for(const u of [a,b]){
    assert(!u.logs.some(x=>['enter','create'].includes(x.op)));
    await u.panel('gw-pick','0');
  }
  await b.panel('gw-help');await b.shot('manual');await b.panel('gw-back');
  await b.panel('gw-hint');await b.shot('prompt');
  await b.panel('gw-cell',5);await b.panel('gw-undo');assert.equal(await value(b,5),'-1');
  await lay(b,[1]);await b.panel('gw-review');await b.shot('fit');
  await lay(a,[0]);await a.panel('gw-review');await a.panel('gw-commit');
  await sheet(b,'edit');
  assert.equal(await value(b,5),'1');assert(await b.cmd('gw-cell',0).isDisabled());
  assert.equal(await b.cmd('gw-commit').count(),0);
  await b.shot('shared');
  await b.panel('gw-review');await b.panel('gw-commit');await sheet(b,'edit');
  await until(()=>a.cmd('gw-cell',5).isDisabled(),'second row missing');
  await lay(a,[2,3,4]);await a.panel('gw-review');await a.panel('gw-commit');
  await b.cmd('gw-back').waitFor({timeout:14000});
  await b.shot('lit');
  assert.deepEqual((await view(b)).panels[0].rows,train);
  for(const u of [a,b]){
    await u.panel('gw-back');await sheet(u,'home');await u.panel('return');
    await u.cmd('glass',room).waitFor();
  }
  console.log('persistent 5 strips, no presence, concurrent draft preserved, reviewed before install');
}
await tour(async(a,b,room)=>{
  assert.deepEqual((await b.state()).gallery[0],train);
  await b.shot('station');await a.shot('stationWide');
  console.log('live map',await a.root.getAttribute('data-mode'),await b.root.getAttribute('data-mode'));
  await b.tap('spot',0,'#city-status ');
  await b.get('[data-glass="0"]').waitFor({timeout:4000});
  await b.shot('framed');
  await b.panel('close');
  if(await b.root.getAttribute('data-mode')==='3d')await b.tap('mode');
  await b.get('#coast[data-mode=flat]').waitFor();
  await b.shot('paper');
  await b.dock('crew');await b.panel('leave');await a.count(1);
  await a.dock('crew');await a.panel('leave');
  await a.show();await a.panel('finish',room);await a.panel('end');
  await a.panel('glass',room);await a.panel('gw-pick',0);
  await a.cmd('gw-back').waitFor();
  await a.panel('gw-back');await a.panel('return');
  await a.panel('organize',room);await a.panel('new');await a.enter();
  assert.deepEqual((await a.state()).gallery[0],train);
  assert.equal((await a.state()).done,0);
  console.log('second outing with persistent mural and independent relay state');
},{before});

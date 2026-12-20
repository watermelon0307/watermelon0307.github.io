import assert from 'node:assert/strict';
import {withCoast} from './fixture.mjs';
import {pins,point} from '../../os/city/grid.mjs';
await withCoast(async({q,use,shot,panel,dock,read,page,wk,wait,at})=>{
  const view=q('#city-view canvas'),box=await view.boundingBox();
  // Orbit and wheel. Changing the camera must never move or save a character.
  if(await q('#coast').getAttribute('data-mode')==='3d'){
    const compass=()=>q('[data-city="north"] svg').evaluate(n=>n.style.transform);
    const before=await compass();
    const x=box.x+box.width*.35,y=box.y+box.height*.56;
    await page.mouse.move(x,y);await page.mouse.down();
    await page.mouse.move(x+92,y,{steps:5});await page.mouse.up();
    await q('[data-city="north"] svg').evaluate(n=>new Promise(resolve=>requestAnimationFrame(()=>resolve())));
    assert.notEqual(before,await compass());
    await use('north');await use('mode');
  }
  await q('#coast[data-mode=flat]').waitFor();
  assert.equal((await read()).revision,0);
  // Cross the canal and skip a long walk while in motion.
  await dock('index');await q('#city-query').fill('E1');await panel('spot',32);
  await panel('walk',32);await at(1);
  await q('#city-motion:not([hidden])').waitFor();
  assert.equal((await read()).coast.at,pins[32].at);
  await use('skip');
  await q('#city-motion').waitFor({state:'hidden'});
  assert.equal(await q('dialog[open]').count(),0);
  // Going around a corner on a three-link journey. Do not skip the ride.
  await dock('rail');await panel('line',2);await panel('ride',2);
  await q('#city-motion:not([hidden])').waitFor();
  await shot('ride');
  await q('#city-motion').waitFor({state:'hidden',timeout:9000});
  assert.equal((await read()).coast.at,pins[16].at);
  await use('pad');await use('step','S');
  await q('#city-motion').waitFor({state:'hidden'});await at(3);
  assert.deepEqual(point((await read()).coast.at),{x:165,z:34});
  await use('pad');
  await q('#city-view').press('ArrowDown');
  await at(4);await q('#city-motion').waitFor({state:'hidden'});
  const after=point((await read()).coast.at);
  assert.deepEqual(after,{x:165,z:35});
  // Tap the open street two tiles south, away from the portrait.
  const target={x:Math.round(box.width*.5),y:Math.round(box.height*.5+box.width*.1)};
  if(wk)await view.tap({position:target});else await view.click({position:target});
  await wait();await at(5);await q('#city-motion').waitFor({state:'hidden'});
  assert.deepEqual(point((await read()).coast.at),{x:165,z:37});
  await q('#city-view').press('m');await q('#city-sheet[open]').waitFor();
  await q('#city-title').press('Escape');await q('#city-sheet').waitFor({state:'hidden'});
  assert(await q('#coast').isVisible());
  // A held button groups adjacent tiles and releases when the pointer leaves.
  await use('pad');
  const b=await q('[data-city="step"][data-key="S"]').boundingBox();
  await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();
  try{
    await page.waitForFunction(()=>[...document.querySelectorAll('iframe')].some(n=>
      n.src.includes('/Voyage.html')&&Number(n.contentDocument?.querySelector('#coast')?.dataset.revision)>=7),
      null,{polling:10,timeout:4100});
  }finally{await page.mouse.up();}
  await q('#city-motion').waitFor({state:'hidden'});
  const end=await read();
  assert.deepEqual(point(end.coast.at),{x:165,z:41});
  assert.equal(end.revision,7);
  console.log('PASS camera, pointer, held step batches, keyboard, interrupted animation and multi-stop arrival.');
},{motion:true});

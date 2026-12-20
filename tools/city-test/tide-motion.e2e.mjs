import assert from 'node:assert/strict';
import {withCoast} from './fixture.mjs';
import {pier} from '../../os/city/tide-grid.mjs';

await withCoast(async({q,page,at,read,shot,dock,panel,use,open,target,click})=>{
  const control=key=>q('#city-sheet [data-city="'+key+'"]');
  const untrusted=async key=>control(key).evaluate(el=>el.click());
  const walk=async area=>{
    await dock('rail');await panel('line',area);await panel('ride',area);
    await q('#city-motion:not([hidden])').waitFor();
    assert.equal((await read()).tide.at,pier(area).at);
  };
  await dock('rail');await panel('islands');
  await untrusted('tide-embark');assert.equal((await read()).revision,0);
  await panel('tide-embark');await at(1);
  await walk(2);
  await shot('crossing');
  await use('skip');
  const state=async()=>q('#city-motion').waitFor({state:'hidden'});
  await state();await at(2);
  assert.equal((await read()).tide.sails,1);
  await use('photo');
  const image=q('dialog .ct-souvenir');
  await image.evaluate(e=>e.decode());
  await shot('piercard');
  assert.deepEqual(await image.evaluate(e=>[e.naturalWidth,e.naturalHeight]),[960,1200]);
  await panel('close');
  if(await q('#coast').getAttribute('data-mode')==='3d'){
    const lost=await q('#city-view canvas').evaluate(el=>{
      const ext=el.getContext('webgl2')?.getExtension('WEBGL_lose_context');
      if(!ext)return false;
      ext.loseContext();
      return true;
    });
    if(!lost)await use('mode');
    await q('#coast[data-mode=flat]').waitFor();
  }
  await walk(0);await shot('flat-crossing');await state();await at(3);
  await q('#city-view').press('ArrowUp');await at(4);await state();
  assert.equal((await read()).tide.steps,1);
  await dock('rail');await panel('return');
  await untrusted('tide-return');
  assert((await read()).tide.away);
  await panel('close');
  const revision=4;
  // A concurrent real write revokes the old chart, including a photo preview.
  await use('photo');
  const prior=await image.getAttribute('src');
  await page.evaluate(v=>api('core/voyage/coast',{...v,key:crypto.randomUUID(),op:'tide-ride',revision:4,payload:{area:1}}),target);
  await q('#dialog[open] [data-act=refresh]').waitFor();
  assert.equal(await q('#coast *').count(),0);
  assert(await q('#coast').evaluate((_,url)=>fetch(url).then(()=>false,()=>true),prior));
  await click('#dialog [data-act=refresh]');await open();await at(revision+1);
  assert.equal((await read()).tide.at,pier(1).at);
  // Once hidden the character's private chart, history and draft must vanish.
  await dock('jobs');await panel('job',3);
  await page.evaluate(()=>api('characters/coast-a/block',{on:true}));
  await q('main[data-view=error]').waitFor();
  await assert.rejects(read,/line_unavailable/);
  assert.equal(await q('#coast *').count(),0);
  assert.equal(await q('dialog[open]').count(),0);
  assert(!/潮汐列島|紅樹林圖鑑|海岸之行|PRIVATE_SCOPE/.test(await q('#voyage').textContent()));
  console.log('Depart and return require trusted clicks. 3D interruption, full flat crossing, photo, concurrent writer, block and disposal passed');
},{motion:true});

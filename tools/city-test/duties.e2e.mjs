import assert from 'node:assert/strict';
import {withCoast} from './fixture.mjs';
import {pins} from '../../os/city/grid.mjs';
await withCoast(async({q,use,shot,panel,dock,read,page,open,click})=>{
  // Lose a real WebGL context. The flat map must keep every interaction.
  const gl=await q('#city-view canvas').evaluate(canvas=>{
    const ext=canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context');
    if(ext)ext.loseContext();
    return !!ext;
  });
  if(!gl&&await q('#coast').getAttribute('data-mode')==='3d')await use('mode');
  await q('#coast[data-mode=flat]').waitFor();
  await shot('flat');
  const walk=async id=>{
    await dock('index');
    await q('#city-query').fill(pins[id].code);
    await panel('spot',id);await panel('walk',id);
    assert.equal((await read()).coast.at,pins[id].at);
  };
  // Central stamp only with an explicit write, no new stamp on a revisit.
  await walk(1);await walk(3);await walk(5);await walk(0);
  await use('spot',0,'#city-status ');
  await panel('stamp',0);await shot('stamp');
  assert.equal((await read()).state.album.length,0);
  await panel('close');
  await dock('rail');await panel('stamp',0);await panel('district',0);
  await q('#dialog[open]').waitFor();await shot('card');
  await click('[data-act="edit"]');await q('#note').fill('街角的海報');await click('[data-act="note"]');
  await click('#dialog [data-act="cancel"]');
  await open();
  await dock('rail');await panel('album',0);
  assert.match(await q('#dialog').innerText(),/街角的海報/);
  await click('#dialog [data-act="cancel"]');await open();
  if(await q('#coast').getAttribute('data-mode')==='3d')await use('mode');
  await dock('jobs');await panel('job',1);await panel('accept',1);
  await panel('drop',1);await panel('cancel',1);
  assert.equal((await read()).coast.task,null);await panel('close');
  for(const [id,from,to] of [[1,3,36],[2,5,30]]){
    await dock('jobs');await panel('zone',0);await panel('job',id);await panel('accept',id);
    await panel('walk',from);await use('active');await panel('pickup',id);
    await panel('walk',to);await use('active');await panel('game',id);
    await panel('deliver',id);
    assert(await q('#city-feedback').isVisible());
    assert.deepEqual((await read()).coast.task,{id,picked:true});
    if(id===1){
      for(const [i,n] of [[0,2],[1,5]]){
        const slider=q('[data-valve="'+i+'"]');
        for(let k=0;k<n;k++)await slider.press('ArrowRight');
      }
      await shot('valves');
    }else{
      for(const i of [0,3,4])await panel('bulb',i);
      await shot('lamps');
    }
    await panel('deliver',id);
    assert((await read()).coast.done.includes(id));
    await panel('vista');
  }
  assert.equal((await read()).state.album.length,1);
  const events=()=>page.evaluate(()=>YWVecMemApp.db.all("SELECT * FROM core_events WHERE topic='journey.stamp'"));
  assert.deepEqual(await events(),[]);
  await page.evaluate(()=>api('core/permissions',{source:'journey',on:true,revision:0},'PUT'));
  await walk(25);await walk(27);await walk(24);
  await dock('rail');await panel('stamp',3);await panel('district',3);
  await q('#dialog[open]').waitFor();
  assert.equal((await read()).state.album.length,2);
  const rows=await events();assert.equal(rows.length,1);
  assert.equal(rows[0].actor,'coast-a');assert.match(rows[0].ref,/^[a-f\d-]{36}$/);
  assert(!/街角的海報|海岸之行|PRIVATE_SCOPE|city-harbor/.test(JSON.stringify(rows)));
  console.log('PASS',gl?'context loss':'flat mode','consent, preserved note, two puzzles, cancelled job, two stamps and one opted-in event.');
});

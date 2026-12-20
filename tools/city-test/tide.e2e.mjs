import {withCoast} from './fixture.mjs';
import {near,pier} from '../../os/city/tide-grid.mjs';
import {tide} from '../../os/city/tide-engine.mjs';
import assert from 'node:assert/strict';

await withCoast(async({q,shot,dock,panel,use,read,paint,at,wait,page,open})=>{
  const files=()=>page.evaluate(()=>{
    const db=YWVecMemApp.db;
    return db.get("SELECT 1 FROM sqlite_schema WHERE name='os_documents'")?
      db.all("SELECT title,body FROM os_documents WHERE kind='text' AND removed IS NULL"):[];
  });
  const region=async name=>{
    await q('#coast[data-region="'+name+'"]').waitFor();
    await paint();await wait();
  };
  const start=async()=>{
    await dock('rail');await panel('islands');await shot('boarding');
    await panel('tide-embark');await region('islands');
  };
  await start();await at(1);
  const initial=await read();
  assert(initial.tide.away);
  assert.equal(initial.tide.at,pier(0).at);
  const mode=await q('#coast').getAttribute('data-mode');
  console.log('Tide mode',mode);
  await shot('pier');
  await dock('index');await shot('atlas');
  await q('#city-query').fill('G2');
  assert.equal(await q('#city-results .ct-item').count(),1);
  await panel('spot',1);await shot('station');
  await panel('job',0);await panel('tide-accept',0);
  await panel('walk',1);await use('active');await panel('tide-start',0);
  await panel('walk',2);await use('active');
  assert.equal(near((await read()).tide.at).id,2);
  await shot('tide');
  if(tide((await read()).coast.clock).phase!==0)await panel('wait',0);
  await panel('game',0);await panel('tide-complete',0);
  assert(await q('#city-feedback').isVisible());
  await shot('species');
  for(const key of [2,3,7])await panel('specimen',key);
  await panel('tide-complete',0);
  assert.equal((await read()).tide.done[0].id,0);
  await panel('vista');await shot('flowers');
  await use('spot',2,'#city-status ');
  await panel('tide-note',0);await panel('close');
  assert.equal((await read()).tide.notes.length,1);
  await dock('log');await shot('journal');await panel('file-log');
  await shot('export');await panel('back');await panel('close');
  assert.deepEqual(await files(),[]);
  await dock('log');await panel('file-log');
  // Reject the real write once. The preview must stay open and reusable.
  const draft=await q('dialog .ti-log').innerText();
  await page.evaluate(async()=>{
    await api('core/files');
    YWVecMemApp.db.raw.db.exec("CREATE TRIGGER reject_log BEFORE INSERT ON os_documents BEGIN SELECT RAISE(ABORT,'disk full'); END");
  });
  await panel('export-log');
  assert(await q('#city-feedback').isVisible());
  assert.equal(await q('dialog .ti-log').innerText(),draft);
  assert.deepEqual(await files(),[]);
  await page.evaluate(()=>{YWVecMemApp.db.raw.db.exec("DROP TRIGGER reject_log");});
  await panel('export-log');
  assert(!await q('dialog .ti-log').isVisible());
  const data=await files();
  assert.equal(data.length,1);
  assert.equal(data[0].body,draft);
  assert.match(data[0].body,/潮花蟹/);assert.match(data[0].body,/潮池圖鑑/);
  assert(!/PRIVATE_SCOPE|coast-a|海岸之行/.test(JSON.stringify(data)));
  await use('mode');await shot('alternate');
  if(mode==='3d')assert.equal(await q('#coast').getAttribute('data-mode'),'flat');
  await dock('rail');await panel('walk',0);
  await dock('rail');await panel('line',1);await panel('ride',1);await shot('clay');
  const before=await read();assert.equal(before.tide.at,pier(1).at);
  assert.equal(before.tide.sails,1);
  await use('exit');await open();await region('islands');
  assert.deepEqual((await read()).tide,before.tide);
  await dock('rail');await panel('return');await panel('tide-return');await region('coast');
  const back=await read();
  assert.equal(back.tide.away,false);
  assert.equal(back.coast.at,initial.coast.at);
  assert.equal(back.coast.clock,before.coast.clock+90);
  await start();
  assert.deepEqual((await read()).tide,before.tide);
  console.log('Round trip, virtual clock, job, observation, text export rollback and retry, cancel, two maps and reopen passed');
});

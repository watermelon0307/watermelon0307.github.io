// A note is never sent as a string through navigation. Approve only the
// displayed text, revalidate its line and reject concurrent modifications.
import assert from 'node:assert/strict';
import {withCoast} from './fixture.mjs';
import {watch,tide} from '../../os/city/tide-engine.mjs';
import {caption} from '../../os/city/tide-journal.mjs';

await withCoast(async({q,shot,dock,panel,use,read,wait,page,open,target,hit})=>{
  const other=await page.evaluate(({cid,born})=>api('core/voyage/create',{
    title:'海岸之行',cid,born,confirm:true,key:crypto.randomUUID()
  }).then(o=>o.line),target);
  const memory=(id=target.line)=>page.evaluate(id=>JSON.parse(
    YWVecMemApp.db.get('SELECT data FROM dl_lines WHERE id=?',id).data
  ).saga?.text||'',id);
  const d=page.frameLocator('iframe[src*="Dream.html"]').last();
  const save=d.locator('[data-s=append-trip]');
  const close=d.locator('[data-s=x]').last();
  const toVoyage=async()=>{
    await hit(d.locator('[data-t=menu]').first());
    await hit(d.locator('[data-s=voyage]'));
    await q('main[data-view=map]').waitFor();await wait();await open();
    await q('#coast[data-region=islands]').waitFor();
  };
  const preview=async(id=0)=>{
    await dock('log');await panel('spot',watch[id].pin.id);
    await q('dialog [data-city=tide-dream]').evaluate(el=>el.click());
    assert(await q('dialog [data-city=tide-dream]').isVisible());
    await hit(q('dialog [data-city=tide-dream][data-key="'+id+'"]'));
    await d.locator('#drTrip').waitFor();
    await d.locator('#drTrip ~ .dr-cut').waitFor();
  };
  await dock('rail');await panel('islands');await panel('tide-embark');
  for(const info of watch.slice(0,2)){
    const i=info.pin.id;
    await dock('log');await panel('spot',i);await panel('walk',i);
    await use('spot',i,'#city-status ');
    if(tide((await read()).coast.clock).phase!==info.phase)await panel('wait',info.phase);
    assert.equal(await q('dialog [data-city=tide-dream]').count(),0);
    await panel('tide-note',info.id);await panel('close');
  }
  const [a,b]=(await read()).tide.notes.map(caption);
  await preview();await save.waitFor();await shot('memo');
  const offered=await d.locator('#drTrip ~ .dr-cut').first().textContent();
  assert.equal(offered,a);
  assert(!offered.includes(watch[1].text)&&!/海岸之行|coast-a|PRIVATE_SCOPE/.test(offered));
  await save.evaluate(el=>el.click());
  assert.equal(await memory(),'');
  await hit(close);
  assert.equal(await memory(),'');
  await toVoyage();
  await preview();await save.waitFor();
  const {revision}=await read();
  await page.evaluate(({target,revision})=>api('core/voyage/coast',{
    ...target,revision,op:'rest',payload:{hour:21},key:crypto.randomUUID()
  }),{target,revision});
  await hit(save);await save.waitFor({state:'hidden'});
  assert.equal(await memory(),'');
  await toVoyage();
  for(const [id,text] of [[0,a],[1,a+'\n\n'+b]]){
    await preview(id);await save.waitFor();await hit(save);
    await save.waitFor({state:'hidden'});
    assert.equal(await memory(),text);
    assert.equal(await memory(other),'');
    await toVoyage();
  }
  await preview();
  assert.equal(await save.count(),0,'already present before the latest paragraph');
  await hit(close);
  assert.equal(await memory(),a+'\n\n'+b);
  assert.equal(await memory(other),'');
  console.log('Scoped island notes, untrusted clicks, cancellation, stale preview, append and duplicate protection passed.');
});

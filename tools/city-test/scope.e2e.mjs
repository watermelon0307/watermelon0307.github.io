import {withCoast} from './fixture.mjs';
import assert from 'node:assert/strict';

await withCoast(async({page,q,dock,panel,use,shot,open,click,target,read,at})=>{
  const arc=await page.evaluate(async data=>{
    const {born,cid}=data;
    const {created,line}=await api('core/voyage/create',{cid,born,title:'另一個世界',confirm:true,key:crypto.randomUUID()});
    return {cid,born,created,line};
  },target);
  await dock('rail');await panel('line',1);await panel('ride',1);await at(1);
  await dock('face');
  await click('[data-city="trait"][data-feature="0"][data-key="3"]');
  assert.equal((await read()).coast.face[0],1);
  // A different foreground writer commits. Nothing from the open editor
  // is applied to the changed revision without a fresh decision.
  await page.evaluate(v=>api('core/voyage/coast',{...v,key:crypto.randomUUID(),op:'ride',revision:1,payload:{area:4}}),target);
  await q('#dialog[open] [data-act=refresh]').waitFor();
  await q('#coast[hidden]').waitFor({state:'attached'});
  assert.equal(await q('#coast canvas, #coast input, #coast dialog').count(),0);
  await shot('version');
  await click('#dialog [data-act=refresh]');await open();await at(2);
  assert.equal((await read()).coast.face[0],1);
  await q('#city-status [data-city=spot][data-key="32"]').waitFor();
  assert.equal(await page.evaluate(v=>api('core/voyage/coast',v).then(o=>o.revision),arc),0);
  await page.evaluate(()=>WarmthOS.nav('Files.html',{}));
  await q('#voyage[hidden]').waitFor({state:'attached'});
  assert.equal(await q('#coast canvas').count(),0);
  await page.evaluate(()=>WarmthOS.back());
  await q('#voyage:not([hidden]) main[data-rev="2"]').waitFor();await open();
  // A real committed response is delayed, then the character becomes
  // unavailable before the editor can display the new position.
  await q('#coast').evaluate(el=>{
    const w=el.ownerDocument.defaultView,request=w.WOS.api;
    w.WOS.api=async(...args)=>{
      const result=await request(...args);
      if(args[0]==='/api/core/voyage/coast'&&args[1]?.body?.op==='ride'){
        await new Promise(resolve=>{w.resumeRide=resolve;});
      }
      return result;
    };
  });
  await dock('rail');await panel('line',3);
  await q('#city-sheet [data-city=ride]').click();
  await page.waitForFunction(()=>[...document.querySelectorAll('iframe')].some(f=>f.src.includes('Voyage.html')&&f.contentWindow.resumeRide));
  assert.equal((await read()).revision,3);
  await page.evaluate(()=>api('characters/coast-a/block',{on:true}));
  await assert.rejects(read,/line_unavailable/);
  await q('main[data-view=error]').waitFor();
  await q('#coast').evaluate(el=>el.ownerDocument.defaultView.resumeRide());
  await shot('blocked');
  assert.equal(await q('#coast *').count(),0);
  assert.equal(await q('dialog[open]').count(),0);
  assert(!/海岸之行|coast-a|PRIVATE_SCOPE/.test(await q('#voyage').textContent()));
  console.log('PASS foreground conflict, second world, covered app disposal and revocation during a committed ride.');
});

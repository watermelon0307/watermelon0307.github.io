import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';

await withAngel(async page=>{
  const before=await page.evaluate(async()=>{
    angelAdd('reed',{});
    angelAdd('mist',{memoryPrefs:{longTerm:false}});
    angelAdd('fog',{});
    const blocked=await api('characters/fog/block',{on:true,keepHistory:true});
    if (!blocked.data?.blocked?.at) throw Error('the public block command did not stick');
    await api('an/tick',{sync:true,syncOnly:true});
    const doc=await api('core/files',{op:'create',kind:'table',id:crypto.randomUUID(),title:'水鳥的信',text:'燈塔傳來一封信。\n這是另一段。'});
    const index=await api('core/events');
    await api('core/permissions',{revision:index.policy.revision,source:'memory',on:true},'PUT');
    const db=YWVecMemApp.db;
    const calls=await Promise.all([
      {characterId:'mist',characterName:'mist'},
      {characterId:'fog',characterName:'fog'},
      {characterName:'another'},
      {excerpt:'不在檔案的字'},
      {confirmed:false},
      {rev:0}
    ].map(async patch=>{
      const req=await fetch('/api/core/files/'+doc.id+'/remember',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({characterId:'reed',characterName:'reed',rev:doc.rev,confirmed:true,excerpt:'燈塔傳來一封信。',...patch})});
      return req.status;
    }));
    WarmthOS.nav('Files.html',{});
    return {doc,calls,mem:db.all("SELECT id FROM memories WHERE character_id IN ('reed','mist','fog')").length,
      posts:db.all("SELECT id FROM an_posts WHERE author='me'").length};
  });
  assert.equal(before.mem,0);
  assert.deepEqual(before.calls,[409,409,409,400,409,409]);
  const f=page.frameLocator('iframe[src*="Files.html"]').last();
  const click=op=>f.locator('[data-op="'+op+'"]').first().click();
  await click('open');
  await click('remember');
  const option=await f.locator('option').filter({hasText:'reed'}).first().getAttribute('value');
  await f.locator('select').selectOption(option);
  await f.locator('[name=excerpt]').fill('燈塔傳來一封信。');
  await f.locator('dialog [type=submit]').click();
  await f.locator('#feedback').filter({hasText:'已加入角色回憶'}).waitFor();
  const result=await page.evaluate(async doc=>{
    const other=await api('core/files/'+doc.id+'/remember',{characterId:'reed',characterName:'reed',
      rev:doc.rev,confirmed:true,excerpt:'燈塔傳來一封信。'});
    return {other,rows:YWVecMemApp.db.all("SELECT character_id,content,state FROM memories WHERE character_id IN ('reed','mist','fog')"),
      events:await api('core/events?source=memory')};
  },before.doc);
  assert.equal(result.other.duplicate,true);
  assert.equal(result.rows.length,1);
  assert.equal(result.rows[0].character_id,'reed');
  assert.equal(result.rows[0].content,'【虛構跑團回憶】燈塔傳來一封信。');
  assert.equal(result.events.items[0].topic,'memory.change');
  await click('open');
  await click('compose');
  await f.locator('[name=excerpt]').fill('今天的港口很安靜。');
  await f.locator('dialog [type=submit]').click();
  const angel=page.frameLocator('iframe[src*="Angel.html"]').last();
  await angel.locator('#an-c-t').waitFor();
  assert.equal(await angel.locator('#an-c-t').inputValue(),'WARMTH TABLE · 今天的港口很安靜。');
  const end=await page.evaluate(()=>({posts:YWVecMemApp.db.all("SELECT id FROM an_posts WHERE author='me'").length,
    draft:sessionStorage.getItem('an:compose'),calls:sim.calls}));
  assert.equal(end.posts,before.posts);assert.equal(end.draft,null);assert.equal(end.calls,0);
  console.log('PASS Files → one verified memory, stale/blocked/permission checks, duplicate guard, ANGEL opens only a draft');
});

// Local-only test. Delay the provider on purpose, even after its signal
// aborts. No generated text or billing service is used.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';

await withAngel(async page=>{
  await page.evaluate(()=>{
    angelAdd('reader',{proactiveOff:true});
    const {db}=YWVecMemApp;
    db.run("INSERT INTO memories(id,character_id,kind,content,source,created_at) VALUES('pick','reader','event','我很喜歡圖書館','user',?)",Date.now());
    const q=window.queries=[];
    YWVecMemApp.llm.get=()=>({name:'local-test',stream:({signal})=>new Promise(resolve=>{
      q.push({signal,resolve:word=>resolve(JSON.stringify({keywords:[{ref:'m1',keys:[word]}]}))});
    })});
    const read=window.fetch;
    window.responses=[];
    window.fetch=async function(path,opts){
      const r=await read.call(this,path,opts);
      if(String(path).endsWith('/memories/tidy')){
        responses.push(r.status);
        if(r.ok)window.proposal=await r.clone().json();
      }
      return r;
    };
    sessionStorage.setItem('warmth.memory.char','reader');
    WarmthOS.nav('Memory.html',{});
  });
  await page.waitForFunction(()=>WarmthOS.current==='Memory' && document.querySelector('.wos-win.top.ready'));
  const f=page.frames().find(f=>f.url().includes('/os/Memory.html'));
  await f.waitForFunction(()=>window.MM?.S.active[0]?.id==='pick' && !MM.S.loading);
  await f.evaluate(()=>MM.go('control'));
  const start=f.locator('#mtidy [data-mt=start]');
  const state=()=>page.evaluate(()=>({aborted:queries.map(q=>q.signal.aborted),responses,keys:YWVecMemApp.db.get("SELECT kwords FROM memories WHERE id='pick'").kwords}));
  const closed=()=>f.locator('#msheet').waitFor({state:'hidden'});
  await start.click();
  await page.waitForFunction(()=>queries.length===1);
  await f.locator('.mm-pull').click();
  await closed();
  const before=await state();
  console.log('DISMISS',before.aborted,await start.isEnabled());
  assert.deepEqual(before.aborted,[true]);
  assert.equal(await start.isEnabled(),true);
  await page.waitForFunction(()=>responses.length===1);
  assert.deepEqual((await state()).responses,[499]);
  // Reopen without waiting for the cancelled model, then cancel by button.
  await start.click();
  await page.waitForFunction(()=>queries.length===2);
  await f.getByRole('button',{name:'停止整理'}).click();
  await closed();
  await page.waitForFunction(()=>responses.length===2);
  await start.click();
  await page.waitForFunction(()=>queries.length===3);
  await page.evaluate(()=>{
    queries[2].resolve('書房');
    queries[0].resolve('第一輪');
    queries[1].resolve('第二輪');
  });
  await f.locator('.mt-kw').waitFor();
  assert.equal(await f.locator('.mt-kw').innerText(),'書房');
  const pending=await state();
  assert.deepEqual(pending.aborted,[true,true,false]);
  assert.deepEqual(pending.responses,[499,499,200]);
  assert.equal(pending.keys,before.keys);
  await f.locator('[data-mt=apply]').click();
  await closed();
  assert.deepEqual(JSON.parse((await state()).keys),['書房']);
  console.log('✓ Dismiss and explicit stop abort pending work. Only the new proposal can change memory after confirmation.');
  // Incomplete responses must not leave a blocked sheet or accept a previous plan.
  await f.evaluate(()=>{
    const api=MM.api;
    MM.api=async function(path,opts){
      MM.api=api;
      if (!path.endsWith('/memories/tidy')) throw new Error('unexpected request');
      return null;
    };
  });
  await start.click();
  await f.getByText('無法讀取整理建議，沒有更改任何記憶。').waitFor();
  assert.equal(await f.locator('[data-mt=apply]').count(),0);
  const retry=f.getByRole('button',{name:'再試一次'});
  await retry.click();
  await page.waitForFunction(()=>queries.length===4);
  await page.evaluate(()=>queries[3].resolve('書店'));
  await f.locator('.mt-kw').waitFor();
  assert.equal(await f.locator('.mt-kw').innerText(),'書店');
  await f.locator('[data-mt=skip]').click();
  await closed();
  assert.deepEqual(JSON.parse((await state()).keys),['書房']);
  // A stale tab that still has the old preview must not be able to apply it.
  const refused=await page.evaluate(async()=>{
    const {planId,items}=window.proposal;
    const r=await fetch('/api/characters/reader/memories/tidy/apply',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({planId,accept:items.map(item=>item.id)})
    });
    return r.status;
  });
  assert.equal(refused,400);
  assert.deepEqual(JSON.parse((await state()).keys),['書房']);
  console.log('✓ Unreadable proposal permits explicit retry. Dismissed proposal cannot be applied by another viewer.');
});

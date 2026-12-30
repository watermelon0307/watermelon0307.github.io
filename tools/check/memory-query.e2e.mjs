// The local vector provider, including ingestion and activation checks,
// is real. Hold an already computed response to reproduce stale deliveries.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';
await withAngel(async page=>{
  await page.evaluate(()=>{
    const {db}=YWVecMemApp, time=Date.now();
    YWVecMem.setCfg({mode:'local'});
    for(const who of ['book','pond']){
      db.run("INSERT INTO characters(id,kind,name,data,created_at,updated_at) VALUES(?,'custom',?,'{\"proactiveOff\":true}',?,?)",who,who,time,time);
      db.run("INSERT INTO memories(id,character_id,content,source,created_at) VALUES(?,?,?,'user',?)",who,who,who==='book'?'銀杏葉書籤和讀書筆記':'池塘邊的紫色小花',time);
    }
    sessionStorage.setItem('warmth.memory.char','book');
  });
  await page.evaluate(()=>{WarmthOS.nav('Memory.html',{});});
  const hall=await (await page.waitForSelector('.wos-win.top.ready[data-page=Memory] iframe')).contentFrame();
  await hall.waitForFunction(()=>window.MM?.S.active[0]?.id==='book'&&!MM.S.loading);
  await hall.evaluate(()=>{
    MM.go('control');
    const search=YWVecMem.search, lab=window.lab={calls:0,aborted:0,held:[],hold:true};
    YWVecMem.search=async function(id,q,options){
      lab.calls++;
      options.signal.addEventListener('abort',()=>lab.aborted++,{once:true});
      const result=await search.call(this,id,q,options);
      if(lab.hold){lab.hold=false;await new Promise(resolve=>lab.held.push(resolve));}
      return result;
    };
  });
  const q=hall.locator('#mv-q'), box=hall.locator('#mv-res'), search=hall.locator('[data-vm="try"]');
  const busy=()=>box.getAttribute('aria-busy');
  const done=()=>hall.waitForFunction(()=>!document.getElementById('mv-res')?.hasAttribute('aria-busy'));
  const counts=()=>hall.evaluate(()=>[lab.calls,lab.aborted]);
  const held=()=>hall.waitForFunction(()=>lab.held.length===1);
  const release=()=>hall.evaluate(()=>lab.held.shift()());
  await q.fill('銀杏葉書籤和讀書筆記');
  await q.dispatchEvent('keydown',{key:'Enter',isComposing:true});
  await q.dispatchEvent('keydown',{key:'Enter',repeat:true});
  assert.deepEqual(await counts(),[0,0]);
  await q.press('Enter');
  await held();
  assert.equal(await busy(),'true');
  await search.click();
  assert.deepEqual(await counts(),[1,0]);
  await q.fill('讀書筆記');
  await release();
  await done();
  assert.equal(await box.textContent(),'');
  assert.deepEqual(await counts(),[1,1]);
  await search.click();
  await box.locator('.mv-hit').first().waitFor();
  await done();
  assert.match(await box.innerText(),/銀杏葉書籤/);
  assert.doesNotMatch(await box.innerText(),/池塘/);
  // Editing the source revokes a displayed result before a fresh query.
  await q.focus();
  await hall.evaluate(()=>{
    const a=top.YWVecMemApp;
    a.db.run("UPDATE memories SET content='燈塔旁的海鷗' WHERE id='book'");
    YWVecMem.changed('book',['book']);
    a.bus.publish({type:'memory_change',characterId:'book'});
  });
  await hall.waitForFunction(()=>document.getElementById('mv-res').textContent==='');
  await hall.waitForFunction(()=>MM.byId('book').content==='燈塔旁的海鷗');
  assert.equal(await q.inputValue(),'讀書筆記');
  assert.equal(await q.evaluate(input=>document.activeElement===input),true);
  await q.fill('燈塔旁的海鷗');
  await hall.evaluate(()=>{lab.hold=true;});
  await q.press('Enter');
  await held();
  await hall.evaluate(()=>window.dispatchEvent(new Event('wos:cover')));
  await release();await done();
  await hall.evaluate(()=>window.dispatchEvent(new Event('wos:uncover')));
  assert.deepEqual(await counts(),[3,2]);
  assert.equal(await q.inputValue(),'燈塔旁的海鷗');
  assert.equal(await box.textContent(),'');
  await search.click();
  await box.locator('.mv-hit').first().waitFor();
  assert.match(await box.innerText(),/燈塔旁的海鷗/);
  assert.doesNotMatch(await box.innerText(),/銀杏/);
  await hall.locator('[data-m=next]').click();
  await hall.waitForFunction(()=>MM.S.cid==='pond'&&!MM.S.loading);
  assert.equal(await q.inputValue(),'');
  assert.equal(await box.textContent(),'');
  assert.equal(await page.evaluate(()=>sim.calls),0);
  console.log('Vector preview • IME, single request, edit, retraction, suspend, refresh and actor isolation');
});

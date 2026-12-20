import {withAngel} from '../check/angel-fixture.mjs';
import {screen} from './screen.mjs';
import assert from 'node:assert/strict';
await withAngel(async page=>{
  const {q,btn,tap,call,idle,act,send,shot,create,search,report}=screen(page);
  try{
    page.setDefaultTimeout(7000);
    const source=await page.evaluate(async()=>{
      localStorage.setItem('warmth.notes',JSON.stringify({v:2,notes:[
        {id:'memo7',title:'島上拾遺',at:Date.now(),blocks:[{t:'p',v:'這裡的路旁可以看見海藍色的窗口。'},
          ...['voice','draw','img','link','music','file','new'].map(t=>({t,v:'LEAK_PRIVATE'}))]},
        {id:'memo8',title:'LOCKED_PRIVATE',at:Date.now(),lock:true,blocks:[{t:'p',v:'hidden'}]}
      ]}));
      const s=await api('core/files',{op:'create',id:crypto.randomUUID(),kind:'text',title:'第一版',text:'海藍色的是什麼？'});
      WarmthOS.nav('Files.html',{});
      return s;
    });
    const files=page.frameLocator('iframe[src*="Files.html"]').last(),root=files.locator('#files');
    const go=async id=>{
      await tap(files.locator('button[data-op=open][data-id="'+id+'"]'));
      await files.locator('dialog[open]').waitFor();
    };
    const child=files.locator('dialog[open] [data-op=knowledge]');
    await go(source.id);
    await files.locator('dialog textarea').fill('尚未儲存');
    await tap(child);
    assert.equal(await child.isVisible(),true);
    assert.ok((await files.locator('#failure').innerText()).length);
    await files.locator('dialog textarea').fill('海藍色的是什麼？');
    await tap(child);
    await q('#page .lead').waitFor();await idle();
    const id=await create('散步地圖');
    await q('[data-form=attach]').waitFor();
    assert.equal(await q('#sheet pre').innerText(),'海藍色的是什麼？');
    assert.equal((await call({op:'view',id})).doc.cards.length,0);
    await send('attach');
    await act('attach');await act('sources','memo');
    assert.doesNotMatch(await q('#sheet').innerText(),/LOCKED_PRIVATE/);
    await act('inspect','memo7');
    assert.equal(await q('#sheet pre').innerText(),'這裡的路旁可以看見海藍色的窗口。');
    await shot('memo');await send('attach');
    const book=await call({op:'view',id});
    const [file,memo]=book.doc.cards;
    assert.equal(memo.kind,'memo');
    const raw=await page.evaluate(id=>api('core/files/'+id),id);
    assert.doesNotMatch(raw.body,/島上|海藍|窗口|PRIVATE|第一版/);
    await search('海藍');
    assert.equal(await q('.hit').count(),2);
    const setNote=lock=>page.evaluate(lock=>{
      const db=JSON.parse(localStorage.getItem('warmth.notes'));db.notes[0].lock=lock;
      localStorage.setItem('warmth.notes',JSON.stringify(db));
    },lock);
    await setNote(true);
    await q('.hit').first().waitFor({state:'detached'});await idle();
    assert.doesNotMatch(await q('#kb').innerText(),/窗口|島上/);
    await search('海藍');
    assert.equal(await q('.hit').count(),1);
    await act('tab','graph');await act('read',file.id);
    const mutate=body=>page.evaluate(body=>api('core/files',body),body);
    const v2=await mutate({op:'edit',id:source.id,rev:source.rev,text:'新版本 · 灰綠色'});
    await q('#sheet').waitFor({state:'hidden'});await idle();
    assert.doesNotMatch(await q('#kb').innerText(),/新版本|第一版|海藍|島上/);
    await act('read',file.id);await act('update',file.id);
    assert.equal(await q('#sheet pre').innerText(),'新版本 · 灰綠色');
    await send('attach');
    await search('灰綠');
    assert.equal(await q('.hit').count(),1);
    await act('read',file.id);
    await mutate({op:'trash',id:source.id,rev:v2.rev});
    await q('#sheet').waitFor({state:'hidden'});await idle();
    assert.doesNotMatch(await q('#kb').innerText(),/新版本|第一版|海藍|島上|窗口/);
    await act('tab','graph');
    assert.equal(await q('.node.unavailable').count(),2);
    await shot('missing');
    await act('back');await act('files');
    await root.waitFor();
    await go(id);
    assert.doesNotMatch(await files.locator('dialog textarea').inputValue(),/島上|海藍|窗口|PRIVATE|第一版/);
    await tap(child);
    await q('#page .desk').waitFor();await idle();
    assert.equal(await q('.node.unavailable').count(),2);
    await act('back');await act('files');await root.waitFor();
    await tap(files.locator('button[data-op=knowledge]').first());
    await btn('open',id).waitFor();
    console.log('Files launcher, unsaved warning, two-step attachment, lock, update, trash, stale projection and reopen passed.');
  }catch(e){await report(e);}
},{width:390,height:844});

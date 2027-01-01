// A receipt may be lost after the real local write. Retry through the
// normal comment UI and compare the underlying feed, detail and SQLite.
import {withAngel} from './angel-fixture.mjs';
import assert from 'node:assert/strict';

await withAngel(async page=>{
  page.setDefaultTimeout(15000);
  const id=await page.evaluate(async()=>{
    await api('an/tick',{syncOnly:true,sync:true});
    const {id}=await api('an/post',{text:'留言重試測試',vis:'private'});
    WarmthOS.nav('Angel.html',{});
    return id;
  });
  const element=page.locator('iframe[src*="Angel.html"]').last();
  const f=await (await element.elementHandle()).contentFrame();
  const button=f.locator('article:not([data-full])[data-post="'+id+'"] .an-act[data-a="open"]').first();
  const text=f.locator('.an-reply textarea');
  const submit=f.locator('.an-reply [type="submit"]');
  await button.click();
  await text.fill('收到，下午一起看看。');
  await f.evaluate(()=>{
    const request=AN.api;
    window.receipts=[];
    AN.api=async function(path,body){
      const result=await request.apply(this,arguments);
      if(path.endsWith('/comment')){
        receipts.push({id:body.operationId,duplicate:!!result.duplicate});
        if(receipts.length===1) throw Error('回應遺失');
      }
      return result;
    };
  });
  await submit.click();
  await f.waitForFunction(()=>receipts.length===1&&!document.querySelector('.an-reply button').disabled);
  assert.equal(await text.inputValue(),'收到，下午一起看看。');
  await f.locator('#ansheet [data-a="close"]').first().click();
  await text.waitFor({state:'hidden'});
  await button.click();
  await f.locator('.an-c').waitFor();
  assert.equal(await text.inputValue(),'收到，下午一起看看。');
  await submit.click();
  await f.waitForFunction(()=>receipts.length===2 && document.querySelector('.an-reply textarea')?.value==='');
  const calls=await f.evaluate(()=>receipts);
  assert.equal(calls[0].id,calls[1].id);
  assert.deepEqual(calls.map(x=>x.duplicate),[false,true]);
  assert.equal(await f.locator('.an-c').count(),1);
  assert.deepEqual(await page.evaluate(id=>[YWVecMemApp.db.get(
    "SELECT COUNT(*) n FROM an_comments WHERE post=? AND deleted=0",id).n,sim.calls],id),[1,0]);
  const visible=await button.getAttribute('aria-label');
  // An editor can start typing again while the successful submission's
  // detail refresh has yet to finish. Preserve the live value and caret.
  await f.evaluate(id=>{
    const request=AN.api;
    AN.api=async function(path){
      const result=await request.apply(this,arguments);
      const url=new URL(path,location.href);
      if(!window.resumeDetail && url.pathname==='/api/an/post/'+id && url.searchParams.get('thread')==='recent'){
        await new Promise(resolve=>window.resumeDetail=resolve);
      }
      return result;
    };
  },id);
  await text.fill('先送出這一句');
  await submit.click();
  await f.waitForFunction(()=>!!window.resumeDetail);
  await text.fill('這是接著寫的草稿');
  await text.evaluate(t=>{t.focus();t.setSelectionRange(1,3);});
  await f.evaluate(()=>window.resumeDetail());
  await f.waitForFunction(()=>document.querySelectorAll('.an-c').length===2);
  const live=await text.evaluate(t=>[t.value,t.selectionStart,t.selectionEnd,document.activeElement===t]);
  assert.deepEqual([visible,live],['留言（1）',['這是接著寫的草稿',1,3,true]]);
  assert.equal(await button.getAttribute('aria-label'),'留言（2）');
  await f.locator('#ansheet [data-a="close"]').first().click();
  await text.waitFor({state:'hidden'});
  await button.click();
  assert.equal(await text.inputValue(),'這是接著寫的草稿');
  console.log('✓ 留言回應遺失，關閉再開啟貼文重試。詳細頁、動態與本機資料庫均為一筆');
},{width:390,height:844});

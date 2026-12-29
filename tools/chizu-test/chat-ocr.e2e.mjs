import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

await withBrowser(async ({open})=>{
  const p=await open({size:'small',path:'/chizu/#/chat',reduced:true});
  p.setDefaultTimeout(30000);
  const dlg=p.locator('.is-photo-text'), edit=dlg.locator('textarea');
  const input=p.locator('.ch-in textarea'), files=p.locator('.ch-th');
  const btn=(n,root=dlg)=>root.getByRole('button',{name:n,exact:true}).first();
  await p.locator('html[data-ready]').waitFor({state:'attached'});
  const counts=()=>p.evaluate(async()=>{
    const [{store},{blobs}]=await Promise.all([import('./core/store.mjs'),import('./core/blobs.mjs')]);
    return [store.count('chat'),store.count('expense'),store.count('event'),(await blobs.keys()).length];
  });
  // 固定裝置介面的讀字與回傳順序。真實本機引擎另由 chat-print-pack 驗證。
  await p.evaluate(async()=>{
    window.reads=[];
    window.TextDetector=class {
      async detect(source) {
        const n=source.width;
        window.reads.push(n);
        if(window.delayRead)await new Promise(done=>{window.resumeRead=done;});
        const line=(rawValue,x,y)=>({rawValue,boundingBox:{x,y,width:8,height:10}});
        return n===100 ? [line('120 元',77,19),line('讀書會',0,0),line('文具',1,20)] : [line('明天 15:30',0,0)];
      }
    };
    const {session}=await import('./modules/chat/session.mjs');
    const {changeDraft}=await import('./modules/chat/drafts.mjs');
    const picture=async n=>{
      const c=document.createElement('canvas');c.width=n;c.height=42;
      const blob=await new Promise(done=>c.toBlob(done,'image/png'));
      return {id:'blob_test'+n,blob};
    };
    changeDraft(session(),{text:'原本的文字', imgs:await Promise.all([picture(100),picture(120)])});
  });
  const show=async()=>{await btn('圖片取字',p.locator('.ch-att')).click();await edit.waitFor();};
  await show();
  assert.deepEqual(await p.evaluate(()=>window.reads),[]);
  await p.evaluate(()=>{window.delayRead=true;});
  await btn('辨識這張').click();
  await p.waitForFunction(()=>!!window.resumeRead);
  await btn('停止').click();
  await edit.fill('手動輸入');
  await p.evaluate(()=>{window.delayRead=false;window.resumeRead();});
  await btn('下一張').click();
  await btn('上一張').click();
  assert.equal(await edit.inputValue(),'手動輸入');
  await p.keyboard.press('Escape');
  await dlg.waitFor({state:'detached'});
  assert.equal(await input.inputValue(),'原本的文字');
  assert.equal(await files.count(),2);
  assert.deepEqual(await counts(),[0,0,0,0]);
  console.log('✓ 本機辨識需明確啟動，停止後的回傳不覆蓋輸入，關閉不改圖片與文字');

  await show();
  await btn('辨識這張').click();
  await p.waitForFunction(()=>document.querySelector('.is-photo-text textarea')?.value.includes('120 元'));
  assert.equal(await edit.inputValue(),'讀書會\n文具 120 元');
  await edit.fill('讀書會\n文具 125 元');
  await btn('辨識其餘圖片').click();
  await p.waitForFunction(()=>document.querySelector('.is-photo-text textarea')?.value.includes('15:30'));
  await btn('上一張').click();
  assert.equal(await edit.inputValue(),'讀書會\n文具 125 元');
  assert.deepEqual(await p.evaluate(()=>window.reads),[100,100,120]);
  assert.deepEqual(await overflow(p),[]);
  await btn('用文字取代圖片').click();
  await dlg.waitFor({state:'detached'});
  assert.equal(await input.inputValue(),'原本的文字\n讀書會\n文具 125 元\n明天 15:30');
  assert.equal(await files.count(),0);
  assert.deepEqual(await counts(),[0,0,0,0]);
  console.log('✓ 逐張校對後依原始次序加入，略過已編輯頁，不代為送出、建日程或記帳');
  assert.deepEqual(p.errors,[]);
});

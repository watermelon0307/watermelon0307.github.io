// 用固定的文字區塊驗證裝置回傳後的流程，真實辨識品質由裝置決定。
import {withBrowser,overflow} from './browser.mjs';
import assert from 'node:assert/strict';

await withBrowser(async({open})=>{
  const p=await open({size:'small',path:'/chizu/money.html#/ledger/import'});
  p.setDefaultTimeout(30000);
  await p.locator('.le-bottom').waitFor();
  const button=(name,within=p)=>within.getByRole('button',{name,exact:true});
  const form=p.locator('.le-bat');
  const before=()=>p.evaluate(async()=>{
    const [{blobs},L]=await Promise.all(['core/blobs','modules/ledger/data'].map(x=>import('/chizu/'+x+'.mjs')));
    return {n:L.pick().length,text:L.pick().map(e=>[e.title,e.amount,e.date,!!e.receipt]),files:(await blobs.all()).length};
  });
  const empty=await before();
  await p.getByText('收據文字',{exact:true}).first().click();
  const paste=p.locator('.cz-sheet textarea').first();
  await paste.fill('尚未付款\n金額 TWD150');
  await button('預覽記帳').click();
  await p.getByRole('alert').first().waitFor();
  assert.deepEqual(await before(),empty);
  await paste.fill('商家名稱：月亮書店\n發票號碼 AB-12345678\n民國115年12月26日 14:02\n合計 NT$130');
  await button('預覽記帳').click();
  await form.waitFor();
  assert.deepEqual(await before(),empty);
  assert.equal(await form.locator('.le-bat-n input').inputValue(),'130');
  await p.keyboard.press('Escape');
  await form.waitFor({state:'detached'});
  assert.deepEqual(await before(),empty);
  await p.evaluate(async()=>{
    const {openScan}=await import('/chizu/modules/ledger/capture.mjs');
    const c=document.createElement('canvas');c.width=320;c.height=240;
    const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,320,240);
    const text=['月亮書店','2026/12/26','合計','NT$150'];
    g.font='20px sans-serif';g.fillStyle='#222';text.forEach((line,i)=>g.fillText(line,i===3?125:20,35+Math.min(i,2)*48));
    const blob=await new Promise(r=>c.toBlob(r));
    const file=new File([blob],'receipt.png',{type:'image/png'});
    window.reads=0;
    Object.defineProperty(window,'TextDetector',{configurable:true,value:class {
      async detect(){
        reads++;
        if(window.pauseOCR)await new Promise(r=>window.resumeOCR=r);
        return [...text,...(window.sensitive?['驗證碼 000000']:[])].map((rawValue,i)=>({rawValue,
          boundingBox:{x:i===3?125:20,y:i===3?132:35+i*48,height:22}})).reverse();
      }
    }});
    window.scanLocal=()=>{openScan('photo',[file]);};
  });
  const openPhoto=async()=>{await p.evaluate(()=>scanLocal());await button('裝置讀字').waitFor();};
  await openPhoto();
  assert.equal(await p.evaluate(()=>reads),0);
  assert.deepEqual(await overflow(p),[]);
  await p.getByRole('checkbox',{name:'儲存收據照片'}).click();
  await button('裝置讀字').click();
  await form.waitFor();
  assert.equal(await form.locator('.le-bat-n input').inputValue(),'150');
  assert.equal(await form.locator('img').count(),0);
  assert.deepEqual(await before(),empty);
  await form.locator('button[type=submit]').click();
  await form.waitFor({state:'detached'});
  const paid={...empty,n:1,text:[['月亮書店',150,'2026-12-26',false]]};
  assert.deepEqual(await before(),paid);
  await p.evaluate(()=>{window.sensitive=true;});
  await openPhoto();await button('裝置讀字').click();
  await form.getByText(/疑似包含敏感資料的圖片已移除/).waitFor();
  assert.doesNotMatch(await form.innerText(),/000000|驗證碼/);
  assert.equal(await form.locator('img').count(),0);
  await p.keyboard.press('Escape');await form.waitFor({state:'detached'});
  await p.evaluate(()=>{window.pauseOCR=true;});
  await openPhoto();await button('裝置讀字').click();
  await p.waitForFunction(()=>window.resumeOCR);
  await button('停止辨識').click();
  await p.locator('.le-scan').waitFor({state:'detached'});
  await p.evaluate(()=>resumeOCR());
  await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  assert.equal(await form.count(),0);
  assert.deepEqual(await before(),paid);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 收據貼字、讀字需主動選擇、預覽與取消、取消存圖、敏感檔案排除與終止');
});

import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';
import {makeScenes} from './stitch-scenes.mjs';

await withBrowser(async({open})=>{
  const clipboard=(process.env.CHIZU_BROWSER||'chromium')==='chromium';
  const p=await open({path:'/chizu/#/scan?tool=stitch',size:'phone',reduced:true,
    permissions:clipboard?['clipboard-read','clipboard-write']:[]});
  p.setDefaultTimeout(30000);
  const desk=p.locator('.ls-page'),panel=p.locator('.ls-form'),ask=p.locator('.cz-ask');
  const tap=(name,within=desk)=>within.getByRole('button',{name,exact:true}).last().click();
  const exit=async()=>{await p.keyboard.press('Escape');await panel.waitFor({state:'detached'});};
  const status=async msg=>{
    const note=await panel.locator('[role=alert],b[role=status]').first().innerText();
    assert.equal(note,msg);
  };
  const traffic=[];
  p.on('request',r=>{if(r.method()==='POST')traffic.push(r.url());});
  await desk.locator('.ls-start').waitFor();
  await p.evaluate(makeScenes);
  await p.evaluate(()=>{
    Object.defineProperty(globalThis,'TextDetector',{value:class {
      async detect(){
        return [{rawValue:'電話：0912345678',boundingBox:{x:63,y:120,width:209,height:31}},
          {rawValue:'一般對話',boundingBox:{x:0,y:0,width:100,height:16}}];
      }
    },configurable:true});
    window.shared=[];
    Object.defineProperties(navigator,{
      canShare:{configurable:true,value:({files})=>files?.length===1},
      share:{configurable:true,value:async({files})=>window.shared.push([files[0].name,files[0].size])}
    });
    const event=new Event('paste',{bubbles:true,cancelable:true});
    Object.defineProperty(event,'clipboardData',{value:{files:stitchScene.files.slice(0,2)}});
    document.body.dispatchEvent(event);
  });
  await desk.locator('.ls-art canvas:not([hidden])').waitFor();
  await tap('隱私');await tap('批次偵測');
  const detect=panel.getByRole('checkbox',{name:'加入遮罩'});
  await detect.waitFor();
  assert.equal(await detect.getAttribute('aria-checked'),'false');
  assert.equal(await panel.innerText().then(s=>s.includes('0912345678')),false);
  await tap('全選',panel);await tap('套用遮罩 · 2',panel);
  await panel.waitFor({state:'detached'});
  await desk.locator('.ls-art canvas:not([hidden])').waitFor();
  await tap('隱私');
  assert.equal(await desk.locator('.ls-covered').count(),2);
  await tap('下一個');
  assert.equal(await desk.locator('.ls-covered').count(),1);
  await tap('隱私');
  assert.equal(await desk.locator('.ls-size small').innerText(),'366 × 963');
  console.log('paste, review candidates before masking');
  await tap('儲存');
  if(clipboard){
    // 在新的隔離測試瀏覽器中只讀取剛才寫入的合成圖，驗證貼出來的像素也已經遮蔽。
    await tap('複製圖片',panel);await status('已複製圖片');
    assert.deepEqual(await p.evaluate(async()=>{
      const item=(await navigator.clipboard.read())[0];
      const blob=await item.getType('image/png'),image=await createImageBitmap(blob);
      const g=document.createElement('canvas').getContext('2d');
      g.drawImage(image,-100,-125);image.close();
      return [...g.getImageData(0,0,1,1).data];
    }),[27,30,35,255]);
  }
  await panel.getByPlaceholder('草稿名稱').fill('散步計畫');
  await tap('儲存草稿',panel);await tap('取消',ask);
  const records=()=>p.evaluate(async()=>{
    const {db}=await import('/chizu/core/db.mjs');
    return (await db.keys('kv')).filter(k=>String(k).startsWith('stitch:v1:'));
  });
  assert.deepEqual(await records(),[]);
  await tap('儲存草稿',panel);await tap('儲存草稿',ask);
  await status('已儲存草稿');
  await tap('存至本機相簿',panel);
  await status('已存到本機相簿');
  assert.equal((await records()).length,7);
  await tap('系統分享',panel);
  const share=await p.evaluate(()=>window.shared);
  assert.equal(share.length,1);assert.match(share[0][0],/\.png$/i);assert.ok(share[0][1]>1000);
  assert.equal(share[0][0].includes('private'),false);
  await exit();await tap('草稿與相簿');await tap('本機相簿',panel);
  await panel.locator('.ls-entry button').first().click();
  const preview=panel.locator('.ls-album-shot');
  await preview.evaluate(img=>img.decode());
  assert.deepEqual(await preview.evaluate(async img=>{
    await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
    const g=document.createElement('canvas').getContext('2d');
    g.drawImage(img,-100,-125);
    return [img.naturalWidth,img.naturalHeight,...g.getImageData(0,0,1,1).data];
  }),[366,963,27,30,35,255]);
  await exit();
  console.log('cancel, separate draft and redacted album, native share adapter');
  await p.reload();
  await desk.locator('.ls-start').waitFor();
  await tap('草稿與相簿');
  const entry=panel.locator('.ls-entry button').first();
  await entry.waitFor();
  assert.match(await entry.innerText(),/散步計畫/);
  await entry.click();
  await desk.locator('.ls-art canvas:not([hidden])').waitFor();
  await tap('隱私');
  assert.equal(await desk.locator('.ls-covered').count(),2);
  await tap('移除上一個');
  assert.equal(await desk.locator('.ls-covered').count(),1,'保留來自第二張的關聯遮罩');
  await tap('移除上一個');
  assert.equal(await desk.locator('.ls-covered').count(),0);
  await tap('復原');
  await tap('草稿與相簿');
  await tap('清空拼接',panel);await tap('清空',ask);
  await desk.locator('.ls-start').waitFor();
  assert.equal((await records()).length,7);
  await tap('草稿與相簿');
  await tap('刪除',panel);await tap('刪除',ask);
  await panel.locator('.ls-entry').waitFor({state:'detached'});
  assert.equal((await records()).length,3);
  await tap('本機相簿',panel);await tap('刪除',panel);await tap('刪除',ask);
  await panel.locator('.ls-entry').waitFor({state:'detached'});
  assert.deepEqual(await records(),[]);
  await exit();
  console.log('reopen, edit, clear, delete from local history');
  assert.deepEqual(traffic,[]);assert.deepEqual(await overflow(p),[]);assert.deepEqual(p.errors,[]);
});

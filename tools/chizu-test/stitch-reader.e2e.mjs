import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';
import {makeScenes} from './stitch-scenes.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/scan',size:'phone',reduced:true});
  const app=p.locator('.im-wrap'),desk=p.locator('.ls-page'),panel=p.locator('.ls-output');
  const tap=(name,root=desk)=>root.getByRole('button',{name,exact:true}).last().click();
  const text=app.getByRole('textbox',{name:'逐頁文字',exact:true});
  const ready=()=>desk.locator('.ls-art canvas:not([hidden])').first().waitFor();
  const openResult=async(split=false)=>{
    await tap('儲存');
    if(split)await panel.getByRole('spinbutton',{name:'分段高度',exact:true}).fill('300');
    await tap('在影像工具開啟',panel);
  };
  const requests=[];
  p.on('request',r=>{if(r.method()!=='GET'||/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(p.url()).origin)requests.push(r.method());});
  p.setDefaultTimeout(25000);
  await app.locator('.im-landing').waitFor();
  await p.evaluate(makeScenes);
  await p.evaluate(()=>{
    const e=new Event('paste',{bubbles:true,cancelable:true});
    Object.defineProperty(e,'clipboardData',{value:{files:stitchScene.files}});
    document.querySelector('.im-wrap').dispatchEvent(e);
  });
  await app.locator('.im-thumb').nth(2).waitFor();
  await text.fill('不交接舊文字');
  await app.locator('.im-stitch').click();
  await ready();await tap('隱私');await tap('套用');await ready();
  await openResult(true);
  await app.locator('.im-thumb').nth(4).waitFor();
  assert.equal(await text.inputValue(),'');
  assert.equal(await app.locator('.im-thumb').count(),5);
  assert.ok(p.url().endsWith('#/scan?tool=pages'));
  assert.doesNotMatch(await app.innerText(),/週末|private|不交接舊文字/);
  await tap('取消全選',app);await tap('全選',app);
  await app.getByText('已選 5 張',{exact:true}).first().waitFor();
  const result=await p.evaluate(async()=>{
    const {me}=await import('/chizu/core/account.mjs');
    const {activeTab}=await import('/chizu/core/router.mjs');
    const {finished}=await import('/chizu/modules/scan/draft.mjs');
    const room=window.firstOutput=finished.sessionFor('tab/'+activeTab.peek(),me.peek().id);
    const {pages}=room.data.peek();
    const g=stitchScene.canvas(366,1294).getContext('2d');
    let y=0;
    for(const page of pages){
      const img=new Image(),url=URL.createObjectURL(page.blob);img.src=url;
      await img.decode();g.drawImage(img,0,y);y+=img.naturalHeight;URL.revokeObjectURL(url);
    }
    const solid=[27,30,35,255];
    const data=g.getImageData(0,0,366,1294).data;
    const ref=stitchScene.expected.getContext('2d').getImageData(0,0,366,1294).data;
    let changed=0,other=0;
    for(let i=0;i<data.length;i+=4)if(solid.some((_,k)=>data[i+k]!==ref[i+k])){
      changed++;
      if(solid.some((v,k)=>data[i+k]!==v))other++;
    }
    return {changed,other,y,heights:pages.map(f=>f.height),all:pages.every(f=>f.checked&&!f.text&&!f.masks&&!f.blob.name)};
  });
  assert.deepEqual(result.heights,[300,300,300,300,94]);
  assert.ok(result.all&&result.changed>10000);
  assert.equal(result.y,1294);
  assert.equal(result.other,0);
  assert.deepEqual(await overflow(p),[]);
  await text.fill('成品自己的文字');
  const pdf=p.waitForEvent('download');await tap('存成 PDF',app);
  const bytes=await readFile(await (await pdf).path());
  assert.equal((bytes.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length,5);
  await tap('返回',p.locator('.im-page'));await ready();
  await openResult();
  const choice=p.locator('.ls-form').filter({hasText:'影像工具已有上一份拼接成品'});
  await tap('取消',choice);await choice.waitFor({state:'detached'});
  await tap('在影像工具開啟',panel);await tap('查看上一份',choice);
  assert.equal(await text.inputValue(),'成品自己的文字');
  await tap('返回',p.locator('.im-page'));await ready();
  await openResult();await tap('取代上一份',choice);
  assert.equal(await text.inputValue(),'');
  assert.equal(await app.locator('.im-thumb').count(),1);
  await tap('返回',p.locator('.im-page'));await ready();
  await tap('返回',desk);
  assert.equal(await text.inputValue(),'不交接舊文字');
  assert.equal(await app.locator('.im-thumb').count(),3);
  await p.evaluate(async()=>{
    const {me}=await import('/chizu/core/account.mjs');
    me.value={...me.peek(),id:'stitch-output-separate'};
  });
  await app.locator('.im-landing').waitFor();
  assert.equal(await p.evaluate(()=>firstOutput.live()||firstOutput.data.peek().pages.length>0),false);
  assert.deepEqual(requests,[]);
  console.log('✓ 只交接成品，五段完整保留遮罩，逐頁文字、重新開啟、取代、分頁 PDF 與帳號分離');
});

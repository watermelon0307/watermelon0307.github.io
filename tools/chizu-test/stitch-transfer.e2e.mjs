import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';
import {makeScenes} from './stitch-scenes.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/scan',size:'phone',reduced:true});
  p.setDefaultTimeout(32000);
  const app=p.locator('.im-wrap'),desk=p.locator('.ls-page');
  const launch=app.locator('.im-stitch'),panel=p.locator('.ls-output');
  const back=()=>p.evaluate(()=>longTest.router.go('#/scan'));
  const counts=()=>p.evaluate(()=>{
    const {doc}=longTest.current().data.peek();
    return doc.items.map(f=>[f.width,f.height,f.masks.length,f.text,f.blob instanceof Blob]);
  });
  await app.locator('.im-landing').waitFor();
  assert.doesNotMatch(await app.innerText(),/隱私保護|本機處理|編輯不影響|AI 讀取前/);
  assert.equal(await app.locator('.im-choices button').count(),4);
  await p.evaluate(makeScenes);
  await p.evaluate(async()=>{
    const router=await import('/chizu/core/router.mjs');
    const {me}=await import('/chizu/core/account.mjs');
    const {sessionFor,collect}=await import('/chizu/modules/scan/stitch/draft.mjs');
    const {versions,save}=await import('/chizu/modules/scan/stitch/library.mjs');
    const {handoff}=await import('/chizu/core/handoff.mjs');
    const next=handoff('scan',['scan']);
    const key=next.stage('scan','unsaved');
    const current=()=>sessionFor('tab/'+router.activeTab.peek(),me.peek().id);
    window.longTest={me,router,current,collect,save,versions,key,next};
    const event=new Event('paste',{bubbles:true,cancelable:true});
    Object.defineProperty(event,'clipboardData',{value:{files:stitchScene.files}});
    document.querySelector('.im-wrap').dispatchEvent(event);
  });
  await app.locator('.im-thumb').nth(2).waitFor();
  await app.getByRole('textbox',{name:'逐頁文字',exact:true}).fill('只留在原來的畫面');
  await app.getByRole('checkbox',{name:'勾選第 3 張'}).click();
  await launch.click();
  const ready=async()=>{
    await desk.locator('.ls-art canvas:not([hidden])').waitFor();
    await desk.locator('.ls-message').waitFor({state:'detached'});
    assert.deepEqual(await overflow(p),[]);
  };
  await ready();
  const clean=[366,620,0,undefined,true];
  assert.deepEqual(await counts(),[clean,clean]);
  assert.doesNotMatch(decodeURIComponent(p.url()),/週末|private|png|只留在/);
  assert.equal(await p.evaluate(()=>longTest.collect(new URLSearchParams(location.hash.split('?')[1]).get('from'))),undefined);
  await desk.getByRole('button',{name:'隱私',exact:true}).click();
  await desk.getByRole('button',{name:'套用',exact:true}).click();
  await ready();
  await back();await launch.click();await ready();
  const items=await counts();
  assert.equal(items.length,2,'同一份影像再次開啟不重複加入');
  assert.equal(items.reduce((n,row)=>n+row[2],0),1);
  await back();
  await app.getByRole('checkbox',{name:'勾選第 3 張'}).click();
  await launch.click();
  await desk.locator('.ls-count').getByText('3 張',{exact:true}).waitFor();
  await ready();
  assert.equal((await counts()).length,3);
  const proof=await p.evaluate(async()=>{
    const {current,me,versions,save}=longTest;
    const room=longTest.first=current(),doc=room.data.peek().doc;
    await save(room,{name:'私有草稿',doc,width:366,height:1294});
    return (await versions(room,'draft')).length;
  });
  assert.equal(proof,1);
  await desk.getByRole('button',{name:'儲存',exact:true}).click();
  await panel.waitFor();
  await p.evaluate(()=>{
    const {me}=longTest;
    me.value={...me.peek(),id:'stitch-separate-owner'};
  });
  await panel.waitFor({state:'detached'});
  await desk.locator('.ls-start').waitFor();
  const after=await p.evaluate(async()=>{
    const {first,versions,current,next,key}=longTest;
    let stopped;
    try{await versions(first,'draft');}catch(e){stopped=e.name;}
    return [first.live(),first.data.peek().doc.items.length,next.take(key,'scan'),(await versions(current(),'draft')).length,stopped];
  });
  assert.deepEqual(after,[false,0,undefined,0,'AbortError']);
  assert.deepEqual(await counts(),[]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 影像工具交接只帶勾選的圖片，原圖只交接一次，切換身分後清空預覽、遮罩和歷史');
});

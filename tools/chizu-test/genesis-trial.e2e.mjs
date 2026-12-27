import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {withBrowser,overflow} from './browser.mjs';
await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/genesis?use=plants',size:'phone'});
  p.setDefaultTimeout(50000);
  await p.waitForSelector('.gn-trial[data-tested=yes]');
  const button=(name,root=p)=>root.getByRole('button',{name,exact:true}).last();
  await button('試填看看').click();
  const iframe=p.locator('.gn-trial iframe');
  assert.equal(await iframe.getAttribute('sandbox'),'allow-scripts');
  const frame=await (await iframe.elementHandle()).contentFrame();
  assert.equal(await frame.evaluate(()=>{
    try{return !!parent.document||!!localStorage;}catch{return false;}
  }),false);
  await button('新增植物',frame).click();
  await frame.getByLabel('名字',{exact:true}).fill('試用資料不要保存');
  await button('加入試用資料',frame).click();
  await frame.getByText('試用資料不要保存',{exact:true}).waitFor();
  await button('編輯',frame).click();
  await frame.getByLabel('名字',{exact:true}).fill('修改後的項目');
  await button('儲存修改',frame).click();
  await frame.getByPlaceholder('搜尋試用資料').fill('找不到');
  assert.equal(await frame.getByText('修改後的項目').count(),0);
  await frame.getByPlaceholder('搜尋試用資料').fill('後的');
  await button('刪除',frame).click();
  assert.equal(await frame.getByText('修改後的項目').count(),0);
  const state=()=>p.evaluate(async()=>{
    const {store}=await import('/chizu/core/store.mjs');
    return ['capp','collection','record'].map(k=>store.all(k).length);
  });
  assert.deepEqual(await state(),[0,0,0]);
  await p.getByLabel('應用名稱').fill('');
  assert.equal(await button('做出來').isDisabled(),true);
  await p.getByLabel('應用名稱').fill('試用我的植物');
  await button('做出來').click();
  await p.waitForSelector('.gn-app');
  assert.deepEqual(await state(),[1,2,0]);
  await p.evaluate(async()=>{
    const {store}=await import('/chizu/core/store.mjs');
    const app=store.all('capp')[0];
    store.update(app.id,{note:'</script><i>設計</i>'});
    store.create('record',{title:'私人資料不能帶出',collectionId:app.tables[0]});
  });
  const [download]=await Promise.all([p.waitForEvent('download'),p.evaluate(async()=>{
    const {store}=await import('/chizu/core/store.mjs');
    await (await import('/chizu/modules/genesis/trial.mjs')).exportTrial(store.all('capp')[0].id);
  })]);
  const content=await readFile(await download.path(),'utf8');
  assert.doesNotMatch(content,/私人資料不能帶出|試用資料不要保存|<\/script><i>/);
  assert.match(content,/試用我的植物/);
  assert.deepEqual(await overflow(p),[]);
  await p.goto('about:blank');await p.setContent(content);
  await button('新增植物').click();await p.getByLabel('名字',{exact:true}).fill('第一筆');await button('加入試用資料').click();
  await p.getByText('第一筆',{exact:true}).waitFor();
  assert.deepEqual(p.errors,[]);
  console.log('✓ 隔離預演不可讀母頁、CRUD、設計改動重測、明確啟用、匯出 HTML 可離線試用且不含個資');
});

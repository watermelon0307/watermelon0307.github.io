import assert from 'node:assert/strict';
import { withBrowser,overflow } from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({size:'phone',path:'/chizu/#/things'});
  p.setDefaultTimeout(27000);
  const button=(name,r=p)=>r.getByRole('button',{name,exact:true});
  const field=name=>p.getByRole('textbox',{name,exact:true});
  const db=func=>p.evaluate(`Promise.all(['modules/things/data','modules/ledger/possessions','modules/ledger/lock','core/registry','core/store','core/blobs','core/settings'].map(k=>import('/chizu/'+k+'.mjs'))).then(([D,P,K,R,{store:S},{blobs:B},{settings:C}])=>(${func})({D,P,K,R,S,B,C}))`);
  const done=()=>p.locator('.lv-form,.le-item-form').waitFor({state:'detached'});
  await p.waitForSelector('.th-empty');
  await button('新增物品').click();await field('物品名稱').fill('吸塵器濾網');await field('購買金額').fill('430');
  await p.locator('.le-item-form summary').filter({hasText:'收納、庫存與衣櫃'}).click();await field('收納位置').fill('儲藏室第三格');
  await field('目前庫存').fill('3');await field('補貨門檻').fill('2');await button('儲存物品').click();await done();
  await button('庫存').click();await button('取用與補貨').click();await button('確認異動').click();await done();
  assert.deepEqual(await db(({D,S})=>{const x=D.goods()[0];return [x.qty,x.price,x.rack.stock,x.stockLog.length,S.all('expense').length];}),[1,430,2,2,0]);
  await button('包裹').click();await button('登記包裹').click();await p.getByRole('menuitemradio',{name:/吸塵器濾網/}).click();await field('物流商').fill('超商店取');await field('包裹單號').fill('TEST-095');
  await button('儲存包裹').click();await done();
  const log=await db(async({R,C})=>{
    const read=await R.runTool('find_belongings',{query:'儲藏室'});
    const shipments=await R.runTool('parcel_status',{active:true});
    let ai=false;try{await R.runTool('find_belongings',{query:'吸塵器濾網'},{source:'ai'});}catch{ai=true;}
    return [read.data.length,shipments.data[0].state,ai,JSON.stringify(C.get('log.tools'))];
  });
  assert.deepEqual(log.slice(0,3),[1,'待出貨',true]);assert.doesNotMatch(log[3],/吸塵器|儲藏室|095/);
  await button('物品').click();await button('查看吸塵器濾網').click();await button('記下報價').click();
  await field('比較來源').fill('小店');await field('報價（TWD）').fill('360');await button('儲存報價').click();await done();
  await p.getByText(/小店 · 每件最低/).waitFor();
  await db(async({P,B})=>{
    const cv=document.createElement('canvas');cv.width=cv.height=32;
    const c=cv.getContext('2d');c.fillStyle='#8bdcd7';c.fillRect(0,0,32,32);
    const id=await B.put(await new Promise(r=>cv.toBlob(r)));
    P.putItem({title:'相框測試',qty:1,photos:[id]});
    location.hash='#/things?tab=case';
  });
  await p.waitForSelector('.th-stage[data-ready],.th-wrap .lv-grid .lv-list');
  if(await p.locator('.th-stage').count()){
    await p.waitForSelector('.th-stage[data-ready]');await button('向右旋轉').click();
    await button('重設視角').click();
  }
  await p.locator('.th-wrap img').first().waitFor();
  assert.deepEqual(await overflow(p),[]);
  await button('衣櫃').click();await button('新增衣物').click();await field('物品名稱').fill('淺藍襯衫');await field('顏色').fill('藍');
  await button('儲存物品').click();await done();
  await button('穿搭').click();await button('新增穿搭').click();await field('穿搭名稱').fill('週末逛街');
  await p.getByRole('checkbox',{name:'淺藍襯衫'}).click();await button('儲存穿搭').click();await done();
  await button('今天穿這套').click();await button('記下穿搭').click();await button('已記下今天的穿搭').waitFor();
  const hidden=await db(async({D,K,R})=>{
    const o=D.outfits()[0];
    let again=false;try{D.wearOutfit(o);}catch{again=true;}
    const count=D.wardrobe()[0].uses.length;
    await K.setPin('485193');K.close();
    let denied=false;try{await R.runTool('outfit_list',{});}catch{denied=true;}
    return [again,count,D.outfits().length,D.wardrobe().length,denied];
  });
  assert.deepEqual(hidden,[true,1,0,0,true]);
  await button('打開起司錢包').waitFor();
  assert.doesNotMatch(await p.locator('body').innerText(),/淺藍襯衫|吸塵器|週末逛街/);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 庫存、包裹、報價、照片、收藏櫃、穿搭、鎖定與工具紀錄');
})

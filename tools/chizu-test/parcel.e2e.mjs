// 不送請求給物流商。只有本人按外部連結才離開頁面，單號不放進網址。
import {withBrowser,overflow} from './browser.mjs';
import assert from 'node:assert/strict';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger/orders',size:'small',fixedTime:'2026-12-27T12:00:00+08:00'});
  p.setDefaultTimeout(30000);
  const outside=[],host=new URL(p.url()).origin;
  await p.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.protocol.startsWith('http')&&u.origin!==host){outside.push(u.href);return r.abort();}
    return r.continue();
  });
  const btn=name=>p.getByRole('button',{name,exact:true}).last();
  const box=name=>p.getByRole('textbox',{name,exact:true}).last();
  const panel=p.locator('.le-parcel');
  const form=p.locator('.le-order-form');
  await btn('新增訂單').waitFor();
  await p.evaluate(async()=>{
    const [L,O,{settings},{store}]=await Promise.all(['modules/ledger/data','modules/ledger/order-data','core/settings','core/store']
      .map(k=>import('/chizu/'+k+'.mjs')));
    settings.set('ledger.currency','CNY');
    const a=L.saveAcc(null,{title:'零用錢',type:'cash',now:1000});
    const o=O.saveOrder({title:'星星筆記本',gross:120,shop:'文具店'});
    O.pay(o,{account:a.id});
    Object.assign(window,{L,O,store,settings,orderId:o.id,acc:a});
    location.hash='#/ledger/orders?id='+o.id;
  });
  const get=()=>p.evaluate(()=>store.peek(orderId));
  const before=await get();
  await btn('更新狀態').click();await btn('貼上物流通知').click();
  await box('物流通知').fill('【全家】您的包裹已到店，寄件編號 FA1234567890，請於 1/2 前取件。取件密碼 565655。https://malicious.invalid/ups');
  await btn('預覽進度').click();
  await btn('帶入表單').waitFor();
  assert.match(await panel.innerText(),/2027-01-02/);
  assert.doesNotMatch(await panel.innerText(),/FA123|565655|malicious/);
  assert.equal(await panel.locator('a,textarea').count(),0);
  assert.deepEqual(await get(),before);
  await btn('帶入表單').click();await panel.waitFor({state:'detached'});
  assert.equal(await box('物流編號末碼').inputValue(),'7890');
  assert.equal(await box('物流商').inputValue(),'全家店到店');
  await btn('官網查件').click();await panel.locator('a').waitFor();
  const a=await panel.locator('a').evaluate(el=>[el.href,el.target,el.referrerPolicy,el.rel]);
  assert.deepEqual(a,['https://fmec.famiport.com.tw/FP_Entrance/QueryBox','_blank','no-referrer','noreferrer noopener']);
  await panel.getByRole('button',{name:'關閉',exact:true}).click();await panel.waitFor({state:'detached'});
  assert.deepEqual(await get(),before);
  await btn('儲存狀態').click();await form.waitFor({state:'detached'});
  const after=await get(),s=after.shipment;
  assert.deepEqual([s.eta,s.state,s.number,s.carrier],['2027-01-02','待取件','7890','全家店到店']);
  assert.doesNotMatch(JSON.stringify(after),/FA123|565655|malicious/);
  assert.deepEqual(await p.evaluate(()=>[L.balance(acc),L.pick().length,L.total(L.pick()).out]),[880,1,120]);
  await btn('更新狀態').click();await btn('貼上物流通知').click();
  await box('物流通知').fill('【全家】寄件編號 FA8888567891，已領取');
  await btn('預覽進度').click();
  await panel.getByText('單號末碼不同，請核對包裹。').waitFor();
  assert.equal(await btn('帶入表單').count(),0);
  await box('物流通知').fill('【全家】寄件編號 FA1234567890，已領取');
  await btn('預覽進度').click();await btn('帶入表單').waitFor();
  await p.evaluate(()=>store.update(orderId,{note:'別處修改'}));
  await p.getByText('資料或權限已變動，請重新開啟。',{exact:true}).waitFor();
  assert.equal(await btn('帶入表單').count(),0);
  assert.deepEqual((await get()).shipment,s);
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(outside,[]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 物流通知、末碼核對、跨年取件、二次確認、防止過期更新、拒絕外部文字成為網址');
});

import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/ledger/orders',size:'small'});
  p.setDefaultTimeout(35000);
  const btn=name=>p.getByRole('button',{name,exact:true}).first();
  const tab=name=>p.getByRole('tab',{name,exact:true}).last();
  const text=name=>p.getByRole('textbox',{name,exact:true}).last();
  const values=()=>p.evaluate(async()=>{
    const [L,P,F,O]=await Promise.all(['data','position','forecast','order-data'].map(x=>import('/chizu/modules/ledger/'+x+'.mjs')));
    const w=P.netPosition().worth,acc=L.accounts()[0];
    return [w.n,w.minus,L.balance(acc),L.total(L.pick({})).out,F.predict(30).end,O.stage(O.orders()[0]),O.couponStatus(O.coupons()[0])];
  });
  await btn('新增訂單').waitFor();
  await p.evaluate(async()=>{
    const L=await import('/chizu/modules/ledger/data.mjs');
    L.saveAcc(null,{title:'銀行',type:'bank',now:15000});
  });
  await tab('優惠券錢包').click();await btn('新增優惠券').click();
  await text('優惠券名稱').fill('免運券');await text('折抵金額').fill('50');await text('最低消費').fill('500');
  await btn('儲存優惠券').click();await p.waitForSelector('.le-ticket');
  await tab('我的訂單').click();await btn('新增訂單').click();await text('商品名稱').fill('帆布包');
  await text('訂單原價').fill('1250');await btn('優惠券').click();
  await p.getByText(/免運券 · 折抵/).last().click();
  await p.getByLabel('列為應付款',{exact:true}).last().click();
  await btn('儲存訂單').click();await p.waitForSelector('.le-order-tile');
  const id=await p.evaluate(async()=>{
    const [T,O]=await Promise.all(['core/time','modules/ledger/order-data'].map(n=>import('/chizu/'+n+'.mjs')));
    const old=O.orders()[0],o=O.saveOrder({...old,due:T.addDays(T.today(),7)},old);
    return o.id;
  });
  assert.ok(id.startsWith('moneyorder_'));
  assert.deepEqual(await values(),[13800,1200,15000,0,13800,'待付款','已保留']);
  await p.locator('.le-order-tile').click();await btn('登記付款').click();await btn('確認已付款').click();
  await btn('更新狀態').waitFor();
  assert.deepEqual(await values(),[13800,0,13800,1200,13800,'待出貨','已使用']);
  await btn('更新狀態').click();await btn('物流狀態').click();await p.getByText('已收件',{exact:true}).last().click();
  await btn('儲存狀態').click();await btn('加入物品庫').click();
  await btn('查看物品').waitFor();
  assert.deepEqual(await overflow(p),[]);
  const checks=await p.evaluate(async()=>{
    const [L,O,P]=await Promise.all(['data','order-data','possessions'].map(x=>import('/chizu/modules/ledger/'+x+'.mjs')));
    const o=O.orders()[0],e=O.paid(o),flags=[P.items().length,P.items()[0].price,e.orderId===o.id];
    const rejects=fn=>{try{fn();return false;}catch{return true;}};
    flags.push(rejects(()=>O.saveOrder(o)),rejects(()=>O.pay(o)),rejects(()=>L.save({...e,amount:13})),!L.drop(e));
    L.refund(e,{amount:300});flags.push(O.stage(o));
    L.refund(e,{amount:900});flags.push(O.stage(o),P.statusOf(P.items()[0]));
    return flags;
  });
  assert.deepEqual(checks,[1,1200,true,true,true,true,true,'部分退款','已退款','refunded']);
  assert.deepEqual(await values(),[15000,0,15000,0,15000,'已退款','已使用']);
  const links=await p.evaluate(async()=>{
    const [L,O,P]=await Promise.all(['data','order-data','position'].map(x=>import('/chizu/modules/ledger/'+x+'.mjs')));
    const e=L.save({type:'out',title:'書',category:'study',amount:60,account:L.accounts()[0].id});
    const o=O.saveOrder({title:'書',gross:60,payable:true});
    O.pay(o,{record:e});
    const w=P.netPosition().worth;
    const before=L.pick({}).length;
    O.unlink(O.orders().find(x=>x.id===o.id));
    return [w.n,w.minus,before,L.pick({}).length,L.total(L.pick({})).out];
  });
  assert.deepEqual(links,[14940,0,4,4,60]);
  assert.deepEqual(p.errors,[]);
});

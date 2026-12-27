import assert from 'node:assert/strict';
import {test} from 'node:test';
import {couriers,findCourier,parseParcel} from '../../chizu/modules/things/parcel-model.mjs';

const read=(text,current={})=>parseParcel(text,current,'2026-12-27');
test('只提供固定官網，不把物流商欄位或通知中的網址組進查詢',()=>{
  const seen=new Set();
  for(const site of couriers){
    assert.equal(findCourier(site.name),site);
    assert.equal(seen.has(site.id),false);
    seen.add(site.id);
    const u=new URL(site.url);
    assert.equal(u.protocol,'https:');
    assert.equal(u.username+u.password+u.hash,'');
    assert.ok([...u.searchParams.keys()].every(k=>['type','loc'].includes(k)));
  }
  assert.equal(findCourier('全家 店到店').id,'family');
  assert.equal(findCourier('順豐').id,'sf');
  assert.equal(findCourier('DHL https://bad.example'),null);
  assert.equal(findCourier('FedEx / DHL'),null);
  assert.equal(findCourier(''),null);
  assert.equal(read('包裹配送中 https://invalid.example/ups/已取件').carrier,null);
});
test('跨年取件期限和收件碼只保留可核對的狀態及物流編號尾四碼',()=>{
  const info=read('【全家】您的包裹已到店，寄件編號 AB1234567890，請於 1/2 前取件。取件密碼 565655，逾期將退回寄件人。https://x.example/pickup');
  assert.deepEqual(info.next,{state:'待取件',carrier:'全家店到店',number:'7890',eta:'2027-01-02'});
  assert.equal(info.past,false);
  assert.equal(info.matched,false);
  assert.doesNotMatch(JSON.stringify(info),/AB|123456|565655|https|密碼/);
  assert.deepEqual(read('交貨便 物流編號末碼：３０４８ 已送達門市，取件期限 2026/12/31').next,
    {state:'待取件',carrier:'7-ELEVEN 交貨便',number:'3048',eta:'2026-12-31'});
  assert.deepEqual(read('黑貓宅急便，貨件號碼 9876-1234-0001，已出貨，預計明天送達').next,
    {state:'配送中',carrier:'黑貓宅急便',number:'0001',eta:'2026-12-28'});
  assert.deepEqual(read('全家：待取件，取件密碼：12345678，電話 0900000000。').next,
    {state:'待取件',carrier:'全家店到店',eta:null});
  assert.equal(read('已到店，請於 12/25 前取件。').past,true);
});
test('不能把不同的包裹、舊通知或尚未完成的狀態直接套上',()=>{
  const current={carrier:'順豐',number:'2782',state:'配送中',eta:'2026-12-29'};
  const ok=read('顺丰 运单号 SF9876542782 已签收',current);
  assert.equal(ok.matched,true);
  assert.deepEqual(ok.next,{state:'已收件',eta:null});
  for(const s of ['顺丰 运单号 SF9876542781 已签收','UPS 已送達','順豐 尚未簽收','DHL 配送中。順豐 已送達',
    '順豐待出貨','順豐 物流編號 25266782，運單號 SF9876542782 已出貨。','派送失敗，配送中','https://test.invalid/已出貨','x'.repeat(4097)]){
    assert.ok(read(s,current).problem,s);
  }
  assert.ok(read('已到店，請於1月1日前取件',{...current,state:'已收件'}).problem);
  assert.equal(read('已出貨，預計12/31送達',{state:'待取件'}).next,undefined);
  assert.equal(read('入庫 2026-12-25，包裹配送中').next.eta,undefined);
  for(const s of ['已到店，請於 02/30 前取件','已到店，取件期限 12月30日，另有取件期限 1月2日']){
    const r=read(s,current);
    assert.equal(r.unclear,true);
    assert.equal(r.next.eta,null);
  }
});
test('可讀簡中、日文與英文常用狀態，日期需有上下文',()=>{
  assert.equal(read('ヤマト運輸 配達中 お届け予定 12月30日').next.eta,'2026-12-30');
  assert.equal(read('日本郵便 配達完了').next.state,'已收件');
  assert.equal(read('DHL out for delivery. Expected 2026-12-30').next.eta,'2026-12-30');
  assert.equal(read('UPS ready for pickup. Pick up by 1/1').next.eta,'2027-01-01');
  assert.equal(read('中通快递 运单号 ZTO27820506 已发货 预计后天送达').next.eta,'2026-12-29');
});

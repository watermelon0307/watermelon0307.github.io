import assert from 'node:assert/strict';
import test from 'node:test';
import {arrange,defaultPins,groupsOf,matchingIds,tools} from '../../chizu/modules/ledger/tool-list.mjs';
import {incomeOf,discountOf,compareUnit,fxOf} from '../../chizu/modules/ledger/utility-math.mjs';

test('捷徑與工具箱版本更新保留順序、資料夾，不顯示已移除或隱藏的項目',()=>{
  assert.deepEqual(arrange().pins,defaultPins);
  const layout=arrange({pins:['desk','old','scan','bank','bank','reviews'],hidden:['scan'],folders:{bank:'旅行',scan:'旅行',move:'旅行'},order:['move','scan','bank']});
  assert.deepEqual(layout.pins,['desk','bank']);
  assert.equal(layout.order.length,tools.length);
  const list=groupsOf(layout,'旅行');
  assert.equal(list.length,1);
  assert.deepEqual(list[0].items.map(x=>x.id),['move','bank']);
  assert.equal(groupsOf(arrange({order:{},folders:null})).flatMap(g=>g.items).length,tools.length);
  assert.equal(new Set(tools.map(t=>t.id)).size,tools.length);
});
test('工具箱可用用途、別稱或繁簡混合字詞尋找，短名稱在整理頁也有效',()=>{
  const layout=arrange();
  for(const {name,short,id,hint} of tools){
    assert.ok(hint,id);
    assert.ok(matchingIds(layout,name).includes(id),name);
    assert.ok(matchingIds(layout,short).includes(id),short);
  }
  for(const [q,id] of [
    ['照片卡面','bank'],['3Ｄ　卡面','bank'],['3d卡面','bank'],['卡片帳單','credit'],
    ['订阅','subs'],['查账','desk'],['ＡＡ分账','books'],['退款追踪','refund'],
    ['待缴','bills'],['消费手帐','journal'],['csv 预览','import'],['导出 PDF','export']
  ]){
    assert.deepEqual(matchingIds(layout,q),[id],q);
  }
  assert.deepEqual(matchingIds(layout,'收据'),['scan','invoices']);
  assert.deepEqual(matchingIds(layout,' 　'),layout.order);
  assert.deepEqual(matchingIds(layout,'[.*]'),[]);
});
test('自訂資料夾可搭配用途搜尋，改名立即生效，隱藏只在整理出現',()=>{
  const layout=arrange({order:['invoices','scan','bank'],hidden:['scan'],folders:{bank:'東京',scan:'東京',invoices:'東京'}});
  assert.deepEqual(matchingIds(layout,'东京 收据'),['invoices','scan']);
  assert.deepEqual(groupsOf(layout,'东京 收据').flatMap(g=>g.items.map(t=>t.id)),['invoices']);
  assert.deepEqual(matchingIds(layout,'東京 卡面'),['bank']);
  layout.folders.bank='沖繩';
  assert.deepEqual(matchingIds(layout,'東京 卡面'),[]);
  assert.deepEqual(matchingIds(layout,'卡面 冲绳'),['bank']);
  assert.deepEqual(layout.order.slice(0,3),['invoices','scan','bank']);
});
test('工時與收入只在結算時依幣別取整，拒絕錯誤時數',()=>{
  assert.deepEqual(incomeOf({hours:'2',minutes:'30',wage:'180',bonus:'25',fee:'20'},'TWD'),{gross:475,fee:20,net:455,hours:2.5,wage:180,bonus:25});
  assert.equal(incomeOf({hours:'1',minutes:'60',wage:'95'},'CNY'),null);
  assert.equal(incomeOf({minutes:'45',wage:'55.5'},'CNY').gross,41.63);
  assert.equal(incomeOf({hours:2,wage:500,fee:1200},'TWD'),null);
  assert.equal(incomeOf({hours:2,wage:'NaN'},'TWD'),null);
});
test('折扣、單價和匯率換算不把未填欄位當零或無限大',()=>{
  assert.deepEqual(discountOf({price:'348',off:'20',less:'20'},'TWD'),{due:258,save:90});
  assert.deepEqual(discountOf({price:123.5,off:10},'CNY'),{due:111.15,save:12.35});
  assert.equal(discountOf({price:'128',off:''},'CNY'),null);
  assert.equal(compareUnit({a:'10',x:155,b:'20',y:'310'}).cheaper,'');
  assert.equal(compareUnit({a:2,x:0,b:3,y:2}),null);
  assert.equal(compareUnit({a:2,x:500,b:3,y:900}).cheaper,'B');
  assert.equal(fxOf({amount:'10',rate:'3.21'},'JPY'),32);
  assert.equal(fxOf({amount:200,rate:''},'USD'),null);
});

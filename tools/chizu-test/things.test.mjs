import test from 'node:test';
import assert from 'node:assert/strict';
import { rackInfo,stockChange,low,shipping,openPackage,outfitInfo,quoted,ranked,recentDeal } from '../../chizu/modules/things/model.mjs';

test('庫存計算保留購入規格，可識別零庫存且不會超領',()=>{
  const x={qty:9,rack:rackInfo({stock:'1.35',min:'0.5',group:'日用品'})};
  assert(!low(x));x.rack.stock=stockChange(x.rack.stock,-.85);
  assert.equal(x.rack.stock,.5);assert(low(x));assert.equal(x.qty,9);
  assert.throws(()=>stockChange(.5,-.51));
  assert.throws(()=>stockChange(1,0));assert.throws(()=>stockChange(1,1.0001));
  assert.equal(stockChange(.1,.2),.3);assert(low({rack:rackInfo({stock:0,min:0})}));
  assert.throws(()=>rackInfo({min:1}));
  assert.throws(()=>rackInfo({expires:'2027-02-29'}));
});
test('包裹歷史只記狀態變動，穿搭拒絕未知衣物',()=>{
  const a=shipping({number:' A123 ',state:'待取件'},null,'2026-12-26');
  const b=shipping({...a,pickup:'車站'},a,'2026-12-26');
  assert.equal(b.history.length,1);assert(openPackage({shipment:b}));
  const c=shipping({...b,state:'已收件'},b,'2026-12-27');
  assert.equal(c.history.length,2);assert(!openPackage({shipment:c}));assert.equal(b.history.length,1);
  const cloth={title:'週末',items:['shirt','shirt']};
  assert.deepEqual(outfitInfo(cloth,[{id:'shirt'}]).items,['shirt']);
  assert.throws(()=>outfitInfo(cloth,[]));
});
test('依單價排序，獨立比較幣別與單位，近期報價按時間而非最低價提醒',()=>{
  const item={price:60,currency:'TWD',qty:2,unit:'包'};
  const q=quoted({merchant:'乙',amount:87,qty:3},item,'2026-12-01');
  item.quotes=[{...q,unit:'盒',price:1},{...q,currency:'CNY',price:1},q];
  assert.equal(recentDeal(item),q);
  item.quotes.push({...q,merchant:'甲',price:35,qty:1,date:'2026-12-04'});
  assert.deepEqual(ranked(item).map(x=>x.each),[29,35]);assert(!recentDeal(item));
  assert.throws(()=>quoted({merchant:'甲',amount:9,qty:0},item,'2026-12-26'));
});

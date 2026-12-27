import test from 'node:test';
import assert from 'node:assert/strict';
import {itemHistory,repeatFields,spanOf,usageDates,validLife} from '../../chizu/modules/ledger/item-life.mjs';
import {checkedBackup} from '../../chizu/modules/ledger/restore-model.mjs';

const T='2026-12-27';
const item={id:'possession_blue',kind:'possession',title:'補充墨水',qty:500,unit:'ml',date:'2026-12-01',
  state:'empty',openedOn:'2026-12-03',finishedOn:'2026-12-27',price:100,currency:'CNY',uses:[{date:'2026-12-10'}]};

test('開封及用完日包含首尾，不假設購入日就是開封日',()=>{
  assert.deepEqual(spanOf(item,T),{days:25,daily:4});
  assert.deepEqual(spanOf({...item,openedOn:T},T),{days:1,daily:100});
  assert.deepEqual(spanOf({...item,state:'owned',price:null},'2026-12-05'),{days:3,daily:null});
  assert.equal(spanOf({...item,openedOn:null},T),null);
  assert.equal(spanOf({...item,state:'sold'},T),null);
  assert.equal(usageDates({...item,openedOn:null},T).openedOn,null);
  for(const data of [{openedOn:'2026-12-11'},{finishedOn:'2026-12-09'},{finishedOn:'2026-12-28'},
    {openedOn:'2026-11-30'},{openedOn:'2026-11-31'},{finishedOn:null},{finishedOn:'2026-12-02'}])
    assert.throws(()=>usageDates({...item,...data},T));
});

test('同帳本、幣別與名稱才能一起計，總價與同規格價格各有用途',()=>{
  const prior={...item,id:'possession_a',title:' 補充 墨水',date:'2026-11-01',openedOn:'2026-11-01',finishedOn:'2026-11-15',
    qty:1,unit:'L',price:220};
  const unknown={...prior,id:'possession_b',state:'retired',date:'2026-10-15',price:null};
  const list=[prior,unknown,item,...[{title:'螢光筆'},{bookId:'project'},{currency:'USD'},{state:'refunded'},{state:'wish'},
    {state:'requested'}].map((p,i)=>({...prior,id:String(i),...p}))];
  const h=itemHistory(item,list,T);
  assert.deepEqual(h.rows.map(x=>x.id),[item.id,prior.id,unknown.id]);
  assert.deepEqual([h.total,h.missing,h.avgDays,h.comparable,h.delta],[320,1,20,110,-10]);
  assert.equal(itemHistory(prior,list,T).previous,undefined);
});

test('回購時不複製舊支出、估值、收據、效期、照片或使用紀錄',()=>{
  const next=repeatFields({...item,shop:'雜貨店',expenseId:'expense_old',photos:['photo'],assessed:60,quotes:[{}],
    warranty:T,rack:{group:'文具',spot:'櫃子',stock:10,expires:T}});
  assert.deepEqual(next,{title:'補充墨水',qty:500,unit:'ml',price:100,shop:'雜貨店',currency:'CNY',bookId:undefined,
    tags:[],rack:{group:'文具',spot:'櫃子'}});
  const saved=checkedBackup({items:[item]}).items[0];
  assert.equal(saved.finishedOn,T);
  assert.ok(validLife({title:'舊物品'}));
  for(const data of [{state:'owned'},{uses:'資料格式不符'},{finishedOn:'2026-11-31'},{openedOn:'2026-12-15'}])
    assert.throws(()=>checkedBackup({items:[{...item,...data}]}),/開封與用完日期/);
});

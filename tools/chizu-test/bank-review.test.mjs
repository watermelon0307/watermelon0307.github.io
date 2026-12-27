import assert from 'node:assert/strict';
import test from 'node:test';
import {compareDrafts} from '../../chizu/modules/ledger/review-model.mjs';
const sample={amount:100,date:'2026-12-26',account:'a',type:'out',title:'日用品',category:'shop',currency:'TWD'};
const existing=[{...sample,id:'old',reference:'shop_1'}];
const status=(rows,known=existing)=>[...compareDrafts(rows.map((r,id)=>({...sample,id,...r})),known).values()].map(x=>x.state);
test('核對交易號碼、同額與商家差額，兩筆明確不同的編號必須保留',()=>{
  assert.deepEqual(status([{}]),['repeat']);
  assert.deepEqual(status([{amount:105}]),['gap']);
  assert.deepEqual(status([{title:'其他商品'}]),['check']);
  assert.deepEqual(status([{reference:'shop_1',amount:150}]),['mismatch']);
  assert.deepEqual(status([{reference:'shop_2'}]),['ready']);
  assert.deepEqual(status([{type:'in',refundOf:'external',originalRef:'shop_1'}]),['refund']);
  assert.deepEqual(status([{type:'in',amount:101,refundOf:'external',originalRef:'shop_1'}]),['excess']);
  assert.deepEqual(status([{category:null,account:'z'}]),['uncategorized']);
});
test('只合併唯一、不同帳戶且方向相反的轉帳候選，不誤合併一般收支',()=>{
  const a={title:'轉帳',transferHint:true},b={type:'in',account:'b',date:'2026-12-27'};
  assert.deepEqual(status([a,b],[]),['pair','pair']);
  assert.deepEqual(status([a,b,{...b,account:'c'}],[]),['transfer','ready','ready']);
  assert.deepEqual(status([{},b],[]),['ready','ready']);
  assert.deepEqual(status([a,{...b,account:'a'}],[]),['transfer','ready']);
  assert.deepEqual(status([a,b],[{...sample,type:'move',to:'b'}]),['matched','matched']);
});

test('手續費另列後重匯，依實際流入、流出金額核對，不重複補記',()=>{
  const fee={...sample,id:'fee',bankFeeFor:'old',amount:5,title:'手續費'};
  assert.deepEqual(status([{amount:105},{amount:105,reference:'shop_1'}],[...existing,fee]),['repeat','repeat']);
  assert.deepEqual(status([{amount:106}],[...existing,fee]),['check']);
  assert.deepEqual(status([{amount:95,type:'in'}],[{...existing[0],type:'in'},{...fee,bankFeeFor:null,incomeFeeFor:'old'}]),['repeat']);
  assert.deepEqual(status([{amount:105,title:'轉出'}],[{...existing[0],type:'move',to:'b'},{...fee,bankFeeFor:null,feeFor:'old'}]),['repeat']);
  assert.deepEqual(status([{amount:105,account:'b'}],[...existing,fee]),['ready']);
});

test('同日兩筆同店同額或同額轉帳不預選。另有交易編號則只對應指定的一筆',()=>{
  const find=(entries,row={})=>compareDrafts([{...sample,...row,id:'row'}],entries).get('row');
  const same=[...existing,{...sample,id:'other',reference:'shop_2'}];
  const dup=find(same);
  assert.equal(dup.match,undefined);
  assert.deepEqual(dup.options.map(x=>x.id),['old','other']);
  assert.equal(find(same,{reference:'shop_2'}).match.id,'other');
  assert.equal(find(same.map(e=>({...e,type:'move',to:'b'}))).options.length,2);
  const mixed=[...same,{...sample,id:'fee',amount:5,bankFeeFor:'old'}];
  assert.equal(find(mixed,{amount:105}).match.id,'old');
  assert.equal(find([...mixed,{...sample,id:'new',amount:105}],{amount:105}).options.length,2);
  const distinct=[{...sample,id:'one',reference:'r1',invoice:'inv1'},{...sample,id:'two',reference:'r2',invoice:'inv2'}];
  assert.equal(find(distinct,{reference:'r1',invoice:'inv2'}).state,'mismatch');
});
test('相同轉出金額也必須核對收款端的金額、日期與單號',()=>{
  const fx={...sample,type:'move',to:'b',targetCur:'USD',targetAmount:3,reference:'ab',targetDate:'2026-12-27',
    targetReference:'in-1',targetInvoice:'inv-1'};
  const changes=[{targetAmount:3.01},{targetDate:'2026-12-28'},{targetReference:'in-2'},{targetInvoice:'inv-2'},
    {amount:99},{reference:'cd'},{account:'c'},{targetCur:'JPY'},{to:'c'}];
  assert.deepEqual(status(changes.map(p=>({...fx,...p})),[fx]),changes.map(()=>'mismatch'));
  assert.deepEqual(status([fx],[fx]),['matched']);
  assert.deepEqual(status([{...fx,date:'2026-10-01',targetDate:null,reference:null,targetReference:null,targetInvoice:null}],[fx]),['ready']);
  // 已入帳的轉出方不可再和新轉入合併一次。
  assert.deepEqual(status([{transferHint:true},{type:'in',account:'b'}]),['repeat','check']);
});

test('超過同額候選上限時不能把部分結果當成唯一交易，也不會漏掉唯一的銀行編號',()=>{
  const list=Array.from({length:82},(_,i)=>({...sample,id:'x'+i,title:i===0||i===81?'日用品':'文具',reference:'src_'+i}));
  const check=(q,records=list)=>compareDrafts([{...sample,...q,id:'target'}],records).get('target');
  const crowded=check({});
  assert.equal(crowded.state,'check');
  assert.equal(crowded.match,undefined);
  assert.equal(check({reference:'src_81'}).match.id,'x81');
  const reused=list.map(r=>({...r,reference:'same'}));
  assert.equal(check({reference:'same'},reused).state,'check');
  assert.equal(check({reference:'same'},reused).match,undefined);
});
test('成批同額轉帳有多個對應方向候選時不能自動配對，一般同方向支出仍可核對',()=>{
  const outgoing={...sample,id:'outgoing',transferHint:true};
  const candidates=Array.from({length:84},(_,i)=>({...sample,id:'in'+i,type:'in',account:i===0||i===83?'b':'a',reference:'src_'+i}));
  const checks=compareDrafts([outgoing,...candidates],[]);
  for(const result of checks.values())assert.notEqual(result.state,'pair');
  const expenses=Array.from({length:100},(_,i)=>({...sample,id:'p'+i,reference:'id_'+i}));
  for(const result of compareDrafts(expenses,[]).values())assert.equal(result.state,'ready');
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {periodNeed,balanceClues} from '../../chizu/modules/ledger/period-clues.mjs';

const s={currency:'CNY',credit:false,from:'2026-12-01',to:'2026-12-27'};
const row=(id,value,date=s.to)=>({id,value,date});
test('差額線索先扣期初差額，信用卡方向轉為實際收付，未輸入期末時沒有線索',()=>{
  assert.equal(periodNeed(s,{gap:4,drift:4,movement:0}),null);
  assert.equal(periodNeed(s,{gap:null,movement:null}),null);
  assert.equal(periodNeed(s,{error:'錯誤'}),null);
  assert.equal(periodNeed(s,{gap:32,movement:13.6}),13.6);
  assert.equal(periodNeed({...s,credit:true},{gap:32,movement:13.6}),-13.6);
  assert.equal(periodNeed({...s,credit:true},{gap:-100}),100);
});
test('待確認要同向，帳內已記錄要反向，略過已核對、未換算、跨期和不同尾數',()=>{
  const exact=row('d',-201.08),inverse=row('i',201.08);
  const drafts=[exact,row('c',null),row('a',201.08),row('b',-201.07),row('f',-201.08,'2026-11-30')];
  const posted=[{...inverse,id:'ok',checked:true},inverse,row('e',-201.08)];
  assert.deepEqual(balanceClues(s,{gap:-201.08},posted,drafts),
    {items:[{kind:'draft',rows:[exact]},{kind:'posted',rows:[inverse]}],ambiguous:false});
});
test('最小幣別單位計算唯一兩筆組合，不會選取同一筆兩次或將多種可能表示成唯一答案',()=>{
  const a=row('a',-.1),b=row('b',-.2);
  const find=list=>balanceClues(s,{gap:-.3},[],list);
  assert.deepEqual(find([a,b]),{items:[{kind:'pair',rows:[a,b]}],ambiguous:false});
  assert.deepEqual(find([a,b,row('x',-.1)]),{items:[],ambiguous:true});
  assert.deepEqual(find([row('x',-.1),a,b]),{items:[],ambiguous:true});
  assert.deepEqual(find([row('a',-.15),row('a',-.15)]),{items:[],ambiguous:false});
  assert.deepEqual(find([row('c',-.6),row('f',.3)]),{items:[],ambiguous:false});
  assert.equal(balanceClues({...s,currency:'KWD'},{gap:1.003},[],[row('a',.002),row('b',1.001)]).items.length,1);
  assert.equal(balanceClues(s,{gap:10},[],Array.from({length:2000},(_,id)=>row('n'+id,5))).ambiguous,true);
});

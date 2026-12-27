import test from 'node:test';
import assert from 'node:assert/strict';
import {readSplit,portions} from '../../chizu/modules/ledger/split-entry.mjs';
import {divide,exact,validSplit} from '../../chizu/modules/ledger/apportion.mjs';

test('各自金額、代墊與存錢分配只接受完整的非負金額，不把錯字刪掉',()=>{
  const drafts={a:'¥1,200 + 30',b:'７．５×２',c:'',d:'0'};
  assert.deepEqual(portions(drafts,'CNY'),{a:1230,b:15,c:0,d:0});
  assert.equal(drafts.a,'¥1,200 + 30');
  assert.equal(validSplit({currency:'CNY',split:readSplit({mode:'amount',parts:drafts},'CNY')},1245),true);
  for(const raw of ['-50','５−５５','(50','50.0.0','10+','0x30','12,34','USD 50','50.009','5 0','5e1']){
    const parts=portions({a:raw,b:'50'},'CNY');
    assert.ok(Number.isNaN(parts.a),raw);
    assert.ok(!exact(parts,100,'CNY'));
    const payments={a:raw,b:'50'};
    const split=readSplit({mode:'even',parts:{a:1,b:1},payments},'CNY');
    assert.equal(validSplit({currency:'CNY',split},100),false,raw);
  }
});
test('品項金額依交易幣別解析，份數維持原意，計算結果符合付款總額',()=>{
  const draft={mode:'items',lines:[
    {name:'票',amount:'12×3',members:['a','b']},
    {name:'紙袋',amount:'1.125',members:['b']}
  ],payments:{a:'35−15',b:'17.125'}};
  const split=readSplit(draft,'BHD');
  assert.deepEqual(split.parts,{a:18,b:19.125});
  assert.deepEqual(split.payments,{a:20,b:17.125});
  assert.equal(split.lines[0].amount,36);
  assert.equal(draft.lines[0].amount,'12×3');
  assert.ok(validSplit({split,currency:'BHD'},37.125));
  assert.ok(!validSplit({split:readSplit(draft,'JPY'),currency:'JPY'},37));
  for(const amount of ['','-36','£36','36.0.0']){
    const s=readSplit({...draft,lines:[{...draft.lines[0],amount}]},'BHD');
    assert.ok(!validSplit({split:s,currency:'BHD'},36),amount);
  }
  const r={mode:'ratio',parts:{x:1,y:3}};
  assert.deepEqual(readSplit(r,'TWD'),r);
  assert.deepEqual([...divide(20,'TWD',r.parts)],[['x',5],['y',15]]);
});
test('大額及三位小數分攤不會因浮點尾差把原本已指定的分攤金額搬給別人',()=>{
  const parts={a:871229594430.29,b:19737052657.03};
  assert.deepEqual(Object.fromEntries(divide(890966647087.32,'CNY',parts)),parts);
  assert.deepEqual([...divide(100,'USD',{a:1e-7,b:3e-7})],[['a',25],['b',75]]);
  const many={a:999999999999.001,...Object.fromEntries(Array.from({length:999},(_,i)=>['m'+i,0.001]))};
  assert.ok(exact(many,1e12,'BHD'));
  assert.deepEqual(Object.fromEntries(divide(1e12,'BHD',many)),many);
  assert.ok(!exact({a:100},100.005,'TWD'));
  assert.deepEqual([...divide(1/0,'CNY',parts)],[]);
});

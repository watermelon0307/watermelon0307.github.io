import assert from 'node:assert/strict';
import test from 'node:test';
import {changeGoals,progressOf,mergeGoals,goalsData,isOwner} from '../../chizu/modules/ledger/shared-goals.mjs';
const alice={currency:'CNY',owner:'a',me:'a',members:[{id:'a',name:'小希'},{id:'b',name:'米粒'}]};
const first=()=>changeGoals(alice,null,{mode:'create',title:'一起看海',amount:'1000.73',due:'2027-07-12'});
test('離線各自追加的存取合併，重匯不會重算，不能取出別人的部分',()=>{
  const wishes=first(),id=wishes[0].id,bob={...alice,wishes,me:'b',role:'edit'};
  const a=changeGoals({...alice,wishes},id,{mode:'deposit',amount:'7.10'});
  const b=changeGoals(bob,id,{mode:'deposit',amount:22.41});
  const join=mergeGoals(a,b,{...alice,owner:false});
  assert.equal(join.added,1);
  assert.equal(mergeGoals(join.result,b,{...alice,owner:false}).added,0);
  const {members,have}=progressOf(join.result[0],'CNY');
  assert.deepEqual([have,members.get('a'),members.get('b')],[29.51,7.1,22.41]);
  assert.throws(()=>changeGoals({...bob,wishes:join.result},id,{mode:'withdraw',amount:22.42}),/超過/);
  const after=changeGoals({...bob,wishes:join.result},id,{mode:'withdraw',amount:12.41});
  assert.equal(progressOf(after[0],'CNY').have,17.1);
  assert.throws(()=>mergeGoals(a,changeAmount(a),alice),/重複編號/);
  function changeAmount(a){const b=structuredClone(a);b[0].logs[0].n=10;return b;}
});
test('權限、封存與欄位隔離',()=>{
  const wishes=first(),id=wishes[0].id,bob={...alice,wishes,me:'b',role:'edit'};
  assert.equal(isOwner(alice),true);
  assert.equal(isOwner(bob),false);
  assert.throws(()=>changeGoals(bob,id,{mode:'close'}),/擁有者/);
  assert.throws(()=>changeGoals({...bob,role:'view'},id,{mode:'deposit',amount:12}),/只能查看/);
  const shut=changeGoals({...alice,wishes},id,{mode:'close'});
  assert.throws(()=>changeGoals({...bob,wishes:shut},id,{mode:'deposit',amount:10}),/封存/);
  assert.throws(()=>goalsData([{...wishes[0],due:'2027-02-29'}],new Set(['a','b']),'CNY'));
  const row=goalsData([{...wishes[0],secret:'no',account:'private'}],new Set(['a','b']),'CNY');
  assert.deepEqual(row,wishes);
});

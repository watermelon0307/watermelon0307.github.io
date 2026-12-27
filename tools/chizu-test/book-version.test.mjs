import {test} from 'node:test';
import assert from 'node:assert/strict';
import {stamp,revision,received,describeVersion,compareUpdate,compareRemoval} from '../../chizu/modules/ledger/book-version.mjs';

const time='2026-12-26T09:15:32+08:00',same='2026-12-26T01:15:32.000Z',later='2026-12-26T01:15:33.000Z';
const a={updatedAt:time,version:3},base={...describeVersion(a,'a'),updatedAt:same};
const b={...received(base),version:1},changed={...b,updatedAt:time,version:2};
const send=(e,m)=>({...describeVersion(e,m),updatedAt:stamp(e.updatedAt)});

test('共同帳本在不同時區交換，完整時間相同就不重複匯入，更新一秒即可辨認',()=>{
  assert.equal(stamp(time),same);
  assert.equal(stamp('無日期'),'');
  assert.equal(compareUpdate(a,base,'a'),'same');
  assert.equal(compareUpdate(b,base,'b'),'same');
  assert.equal(compareUpdate(a,{updatedAt:later},'a'),'change');
  assert.equal(compareUpdate(a,{updatedAt:same},'a'),'same');
  assert.equal(compareRemoval(a,{base:same,at:later},'a'),'remove');
  assert.equal(compareRemoval({...a,updatedAt:'2026-12-25T20:15:33-05:00'},{base:same,at:later},'a'),'compare');
  assert.equal(compareRemoval(a,{at:same},'a'),'keep');
});
test('同一秒修改能辨別來源與版次，對方基於舊版刪除時要核對',()=>{
  const update=send(changed,'b');
  assert.deepEqual(send(b,'b'),base);
  assert.equal(compareUpdate(a,update,'a'),'change');
  assert.equal(compareUpdate({...a,version:4},update,'a'),'compare');
  const gone={base:same,basedOn:base.rev,at:later};
  assert.equal(compareRemoval(a,gone,'a'),'remove');
  assert.equal(compareRemoval({...a,version:4},gone,'a'),'compare');
  assert.equal(compareRemoval(b,{at:same,prior:'a.3'},'b'),'remove');
  assert.equal(compareRemoval(changed,{at:later},'b'),'compare');
  assert.equal(compareUpdate(changed,base,'b'),'keep');
});
test('連續編輯與重複匯入不會自己形成衝突，識別碼限已知成員',()=>{
  const edit=send(changed,'b'),seen={...received(edit,a),version:4};
  assert.equal(compareUpdate(seen,edit,'a'),'same');
  assert.equal(compareUpdate(seen,send({...changed,version:3},'b'),'a'),'change');
  assert.equal(compareUpdate({...seen,version:5},send({...changed,version:3},'b'),'a'),'compare');
  const ids=new Set(['a','b']);
  assert.equal(revision('a.3',ids),'a.3');
  for(const s of ['x.4','a.-1','a.04','b.011','a.44444444444','b.2.1',7,{},null])assert.equal(revision(s,ids),null);
});

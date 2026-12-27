import {test} from 'node:test';
import assert from 'node:assert/strict';
import {lips} from '../../chizu/modules/chat/lips.mjs';

const cue={type:'word',text:'你啊。我',index:0,at:40,rate:1};
test('語音暫停、句末、時間尚未到時，芝芝閉嘴',()=>{
  for(const type of ['pause','end','idle'])assert.equal(lips({...cue,type},100).open,0);
  for(const ms of [10,431,99999])assert.equal(lips(cue,ms).open,0);
  assert.equal(lips(null,360).open,0);
});
test('按字詞邊界與語速調整開口、圓唇與停頓',()=>{
  const thin=lips(cue,105),wide=lips(cue,258),round=lips({...cue,index:3},120);
  assert.ok(wide.open>thin.open&&wide.width>round.width&&round.open>0);
  assert.deepEqual(lips({...cue,rate:2},149),wide);
  assert.deepEqual(lips({...cue,type:'resume',index:3},120),round);
  assert.equal(lips({...cue,text:'𠮷我',index:1},120).open,round.open);
});

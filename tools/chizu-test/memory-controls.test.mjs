import assert from 'node:assert/strict';
import {test,beforeEach} from 'node:test';
import * as M from '../../chizu/ai/memory.mjs';
import {settings} from '../../chizu/core/settings.mjs';

globalThis.localStorage={setItem(){}};
beforeEach(()=>settings.set('ai.memory',[]));

test('回答、搜尋、匯出逐項選擇，私密、到期、停用都不能提供給模型或備忘錄',()=>{
  const a=M.putMemory({text:'畫海報',noPrompt:true}),b=M.putMemory({text:'挑顏色',noSearch:true,noShare:true});
  const hidden=[{private:true},{until:'2021-01-05'},{off:true}].map((o,i)=>M.putMemory({text:'線稿'+i,...o}));
  assert.deepEqual(M.forPrompt().map(m=>m.id),[b.id]);
  assert.deepEqual(M.memories().filter(M.searchable).map(m=>m.id),[a.id]);
  assert.deepEqual(M.memories().filter(M.shareable).map(m=>m.id),[a.id]);
  for(const md of [true,false]){
    const out=M.encode([a,b,...hidden],md);
    assert.doesNotMatch(out,/挑顏色|線稿0/);
    assert.equal(M.decode(out,md)[0].noPrompt,true);
    assert.ok(M.decode(out,md).every(m=>m.off));
  }
});
test('跨專案或跨私密等級不產生衝突提示，隱藏值不可被一般變更停用',()=>{
  const old=M.putMemory({text:'主色是藍色',private:true});
  M.putMemory({text:'主色是粉紅色',project:'二班'});
  const next={text:'主色是綠色'};
  assert.equal(M.conflicts(next).length,0);
  assert.equal(M.conflicts({...next,private:true})[0].id,old.id);
  assert.equal(M.conflicts({...next,project:'二班'}).length,1);
  assert.throws(()=>M.putMemory(next,[old.id]),/已變更/);
  assert.equal(M.memories().length,2);
  assert.ok(!M.memories()[0].off);
});
test('同秒的替換、刪除和分享拒絕舊版本，包含尚無版本碼的舊資料',()=>{
  const legacy={id:'a',at:'2026-12-26T00:00:00Z',text:'下一站是河堤'};
  settings.set('ai.memory',[legacy]);
  const first=M.putMemory({...legacy,text:'下一站是公園'});
  const second=M.putMemory({...first,text:'下一站是車站'});
  assert.notEqual(first.rev,second.rev);
  for(const item of [legacy,{...first,at:second.at}]){
    assert.throws(()=>M.putMemory({...item,off:true}),/已變更/);
    assert.throws(()=>M.verify([item],M.shareable),/已變更/);
    assert.throws(()=>M.forget(item),/已變更/);
  }
  assert.deepEqual(M.memories(),[second]);
});
test('確認後整組替換與復原，不覆蓋期間編輯的記憶',()=>{
  const old=M.putMemory({text:'封面是海報'}),input={text:'封面是相片'};
  const first=M.saveChecked(input,[old]);
  assert.deepEqual(M.forPrompt().map(m=>m.id),[first.item.id]);
  first.undo();
  assert.deepEqual(M.memories().map(m=>m.text),[old.text]);
  assert.throws(()=>first.undo(),/已變更/);
  const other=M.conflicts(input),extra=M.putMemory({text:'封面是插圖'});
  assert.throws(()=>M.saveChecked(input,other),/已變更/);
  M.forget(extra);
  const {item,undo}=M.saveChecked(input,M.conflicts(input));
  const edited=M.putMemory({...item,text:'封面是小貓'});
  assert.throws(()=>undo(),/已變更/);
  assert.deepEqual(M.forPrompt().map(m=>m.id),[edited.id]);
});
test('復原之前已有新內容時，舊記憶先保持停用',()=>{
  const old=M.putMemory({text:'出發日是星期二'});
  const restore=M.forget(old);
  const newer=M.putMemory({text:'出發日是星期五'});
  assert.equal(restore(),false);
  assert.deepEqual(M.forPrompt().map(m=>m.id),[newer.id]);
  assert.equal(M.memories().find(m=>m.id===old.id).off,true);
});
test('匯入逐條停用、去重且不攜帶來源、專案與外部識別碼',()=>{
  const imported={text:'看彗星',noShare:true,id:'not-local',source:'p1',project:'s1',off:false};
  assert.equal(M.importMemories([imported,imported]),1);
  const item=M.memories()[0];
  assert.notEqual(item.id,imported.id);
  assert.equal(item.source,undefined);
  assert.equal(item.project,undefined);
  assert.ok(item.off&&item.noShare);
  assert.deepEqual(M.forPrompt(),[]);
});

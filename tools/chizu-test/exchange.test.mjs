import {test} from 'node:test';
import assert from 'node:assert/strict';
import {acceptsNote,mdPath,safePath,incoming,outgoing,direction,fingerprint} from '../../chizu/modules/notes/exchange-plan.mjs';

test('只接受選定資料夾裡可見的 Markdown 路徑',()=>{
  assert.equal(mdPath('A/B/','..課堂? 12/29'),'A/B/課堂_ 12_29.md');
  for(const path of ['..','../etc','a/../b','/root','/.obsidian','.git','readme//hi','dir/.source','x:y','folder\\a'])
    assert.throws(()=>safePath(path));
});
test('版本比對使用文件內容，單端刪除不傳播',async()=>{
  const a=await fingerprint('A'),b=await fingerprint('B'),base={local:a,remote:b};
  assert.equal(direction(a,b,base),'same');assert.equal(direction(a,'x',base),'pull');
  assert.equal(direction('t',b,base),'push');assert.equal(direction('t','x',base),'conflict');
  assert.equal(direction(null,b,base),'missing');assert.equal(direction(a,null,base),'missing');
  assert.equal(direction('x','x',base),'pair');assert.equal(direction('a','a'),'pair');
  assert.equal(direction(null,'b'),'pull');assert.equal(direction('a',null),'push');
});
test('Markdown 標題和勾選項目可還原，外來嵌入或未知額外內容只以字面匯入',()=>{
  const text='# 筆記\n\n- [ ] 設計\n- [x] 整理\n';
  const n={kind:'note',...incoming(text,'demo.md')};
  assert.equal(n.literal,false);assert.equal(n.title,'筆記');assert.ok(acceptsNote(n));
  assert.match(outgoing(n),/\[x\] 整理/);
  for(const inactive of [{private:true},{secret:true},{deletedAt:'y'},{locked:true},{cipher:{}},{archived:true},{blocks:[{type:'video',blobId:'123'}]}])
    assert.throws(()=>outgoing({...n,...inactive}));
  for(const sample of ['![img](https://example.org/image)','---\ntags: []\n---\nHello','<iframe></iframe>','<!-- chizu {} -->','![[隱藏筆記]]']){
    const doc=incoming(sample,'a.md');
    assert(doc.literal);assert.equal(doc.blocks[0].type,'code');
    assert.equal(doc.blocks[0].content,sample);
  }
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {sources,locationOf,sourceRequest,sourceResult} from '../../chizu/connect/project-source.mjs';

test('固定服務網址，專案名稱不會變成另一個端點',()=>{
  const names=['me/work','group/test/alpha','abc','x2-4','be'.repeat(16)];
  sources.forEach(({id,host},i)=>{
    for(const raw of ['../..','a:b','a/b?token=x','https://invalid.test/'])assert.throws(()=>locationOf(id,raw));
    const r=sourceRequest(id,names[i],{limit:999});
    assert.equal(new URL(r.url).origin,'https://'+host);
    assert.equal(r.n,50);
  });
  assert.equal(sourceRequest('gitlab','group/work').url,'https://gitlab.com/api/v4/projects/group%2Fwork/issues');
});
test('GitHub、GitLab 排除合併請求與已結案項目，日期與標記需經清理',()=>{
  const r=sourceRequest('github','me/lib',{limit:2});
  const out=sourceResult(r,[{number:15,pull_request:{}},{number:12,title:'書單',body:'摘要![封面](https://example.test)',milestone:{due_on:'2026-02-30'}}]);
  assert.deepEqual(out,{items:[{id:'12',key:'github:me/lib:12',title:'書單',detail:'摘要封面',due:null,kind:'task'}],cursor:'2'});
  const git=sourceResult(sourceRequest('gitlab','12'),[{iid:3,state:'closed',title:'x'},{iid:4,state:'opened',title:'分配',due_date:'2026-12-24'}]);
  assert.equal(git.items.length,1);assert.equal(git.items[0].due,'2026-12-24');
});
test('Todoist 截止日期、Notion 文字待辦、Figma 留言與逐頁讀取',()=>{
  const T=sourceResult(sourceRequest('todoist','abc'),{results:[{id:'7',content:'設計',deadline:{date:'2026-10-10'},due:{date:'2026-09-01'}}],next_cursor:'f-7'});
  assert.equal(T.items[0].due,'2026-10-10');assert.equal(T.cursor,'f-7');
  const N=sourceResult(sourceRequest('notion','ad'.repeat(16)),{results:[{id:'n1',type:'to_do',to_do:{rich_text:[{plain_text:'驗收'}]}},{id:'n2',type:'image',image:{}}]});
  assert.deepEqual(N.items.map(v=>v.kind),['task']);
  const F=sourceResult(sourceRequest('figma','a-q',{limit:1,cursor:'2'}),{comments:[
    {id:'a',message:'已解決',resolved_at:'2026-08-08'},{id:'b',message:'第一頁'},{id:'c',message:'第二頁'}]});
  assert.deepEqual(F.items.map(v=>v.title),['第二頁']);assert.equal(F.cursor,'');
  assert.throws(()=>sourceResult(sourceRequest('github','me/lib'),{results:[]}));
});

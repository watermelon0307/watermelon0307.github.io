// Exercise the receipt matcher as shipped, including paged history where
// one part arrives before the other. There is no model or RPC involved.
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {readFile} from 'node:fs/promises';

const source=await readFile(new URL('../../os/link.js',import.meta.url),'utf8');
const match=source.match(/^  function directedPairs\(room, messages, sources\) \{[\s\S]*?^  \}/m);
assert(match);
const link=runInNewContext('('+match[0]+')',{}, {timeout:1000});
const q=(id,owner='A')=>Object.freeze({id,room:'books',kind:'text',meta:{to_guest:{owner,key:'g',name:'阿澄'}}});
const a=(id,answered,sender='A')=>Object.freeze({id,room:'books',sender,kind:'bot',meta:{answered,key:'g',name:'阿澄'}});
const first=q(1),second=q(2,'B'),late=a(8,1),early=a(5,2,'B');
const rows=Object.freeze([first,second,early,late]);
const sources=new Map();
const pairs=link('books',rows,sources);
assert.deepEqual([...sources.values()],rows);
const onlyVisible=new Map();
link('books',[first,{...q(3),pending:true},{...q(4),room:'elsewhere'},{...q(5),recalled:true}],onlyVisible);
assert.deepEqual([...onlyVisible.values()],[first]);
assert.equal(pairs.size,4);
for(const [question,answer] of [[first,late],[second,early]]){
  assert.equal(pairs.get(question.id),answer);
  assert.equal(pairs.get(answer.id),question);
}
for(const field of [ {recalled:true},{pending:true},{room:'another'},{kind:'system'},{id:NaN},{id:0} ]){
  for(const index of [0,3]){
    const cut=rows.slice();
    cut[index]={...cut[index],...field};
    const still=link('books',cut);
    assert.equal(still.size,2);
    assert.equal(still.get(second.id),early);
  }
}
for(const m of [a(8,1,'B'),a(8,'1'),a(8,2),a(1,1),{...late,meta:{...late.meta,name:'changed'}},
  {...late,meta:{...late.meta,key:'changed'}},{...late,meta:{}},{...late,kind:'text'}])
  assert.equal(link('books',[first,m]).size,0);
assert.equal(link('books',rows.slice(1)).size,2);
assert.equal(link('books',rows.slice(2)).size,0);
assert.equal(link('books',[...rows,a(9,1)]).size,4);
assert.equal(link('books',[first,late,a(9,1)]).get(1),late);
assert.equal(link('books',[late,first]).size,0);
const many=Array.from({length:5000},(_,i)=>[q(i*2+1),a(i*2+2,i*2+1)]).flat();
assert.equal(link('books',many).size,10000);
console.log('✓ Only a visible matching question and answer can link, including 5,000 pairs in sorted history');

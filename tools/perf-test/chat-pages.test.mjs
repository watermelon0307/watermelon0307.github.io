// node tools/perf-test/chat-pages.test.mjs
// Exercise the actual classic Worker and the same Unicode folding used by
// SQLite. The browser fixture separately exercises visibility and mutations.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=file=>readFileSync(new URL('../../os/'+file,import.meta.url),'utf8');
const ui=source('chat-search.js'), script=source('chat-search-worker.js');
const {fold}=runInNewContext(ui+'\nself.WarmthSearch',{self:{}});
function worker(memory=4) {
  let ret,id=0;
  const context={onmessage:null,navigator:{deviceMemory:memory},postMessage:data=>ret=data};
  context.self=context;
  context.importScripts=path=>{
    assert.equal(path,'./chat-search.js');
    runInNewContext(ui,context);
  };
  runInNewContext(script,context);
  return payload=>{
    ret=null;
    context.onmessage({data:{id:++id,...payload}});
    assert.equal(ret?.id,id);
    return Array.isArray(ret.value)?Array.from(ret.value):ret.value;
  };
}

let seed=8464;
const pick=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n};
const syll=['','a','  ','é','Æ','𩸽','猫','ゃっ','Ａ','ｴﾞ','ｶﾞ','ガ','キ','𐐏','✨','🪟','  ◀','䩋','食','あ','シ','主人','對話','Ｍ2','🧬','ⓐ','  ','ℎ℉','ｶ','～','Σ','Σδ','ΣΣΔ','最後一格','\u0000','\u200b','暮霞'];
const str=()=>Array.from({length:pick(8)},()=>syll[pick(syll.length)]).join('');
const many=Array.from({length:1568},(_,i)=>({pos:Number.MAX_SAFE_INTEGER-17*i,content:str(),sub:i%3?'':str(),caption:i%5?'':str()}));
const send=worker();
for(let i=0;i<many.length;i+=160) assert.equal(send({batch:many.slice(i,i+160)}),true);
const plain=many.map(x=>fold(x.content+' '+x.sub));
const full=many.map(x=>fold(x.content+' '+x.caption+' '+x.sub));
const cases=new Set(syll.map(fold));
for(let i=0;i<720;i++) {
  const s=(pick(2)?full:plain)[pick(many.length)], k=pick(s.length);
  cases.add(s.slice(k,k+1+pick(7)));
}
cases.delete('');
for(const needle of cases) for(const includeCaption of [true,false]) {
  const expected=[];
  (includeCaption?full:plain).forEach((s,i)=>{if(s.includes(needle))expected.push(many[i].pos)});
  assert.deepEqual(send({needle,includeCaption}),expected.length>1500?null:expected);
}
const index=worker(2);
for(let i=0;i<100000;i+=160) {
  const batch=[];
  for(let j=i;j<i+160;j++)batch.push({pos:j+1,content:'第'+j+'則 '+'午後散步去看海。'.repeat(1+j%7),caption:'',sub:''});
  assert.equal(index({batch}),true);
}
for(const k of [0,159,160,161,15999,16000,98081,99999]) {
  for(const includeCaption of [true,false]) assert.deepEqual(index({needle:'第'+k+'則',includeCaption}),[k+1]);
}
assert.equal(index({needle:'午後'}),null);
assert.deepEqual(index({needle:'  第',includeCaption:true}),[]);
assert.deepEqual(index({needle:'世界'}),[]);
const large={pos:102001,content:'海'.repeat(65536),sub:'',caption:''};
assert.equal(index({batch:Array(128).fill(large)}),false);
assert.equal(index({needle:'第1則'}),null); // Never use a truncated index.
assert.equal(index({batch:[large]}),false);
assert.equal(worker()({batch:[{...large,pos:Number.MAX_SAFE_INTEGER+1}]}),false);
console.log('chat pages OK · 100000 rows, Unicode comparisons',2*cases.size);

// The SQL bridge emits comma-separated JSON arrays in cursor order. A
// recalled row has no body. An oversize record has a placeholder and is
// always handed back to SQL, where the final predicates apply.
const packed=worker();
for(let i=0;i<many.length;i+=160) {
  const page=many.slice(i,i+160);
  const wire=page.map(({pos,content,sub,caption})=>JSON.stringify([pos,125,content,sub,caption])).join(',');
  const compact=page.map(({pos,content,sub,caption})=>JSON.stringify([pos,125,content,sub,caption])).join('\x1e');
  const hint=i%320===0?packed({packed:compact,separated:true}):packed({packed:wire});
  assert.equal(hint.pos,page.at(-1).pos);
  assert.equal(hint.ts,125);
  assert.equal(hint.rows,page.length);
  assert.equal(hint.visible,page.length);
}
for(const needle of cases) for(const includeCaption of [true,false])
  assert.deepEqual(packed({needle,includeCaption}),send({needle,includeCaption}));
const edge=worker();
const summary=edge({packed:'[4,99],[3,99,"讀書會"],[2,99,null],[1,98]'});
assert.equal(summary.rows,4);
assert.equal(summary.visible,1);
assert.equal(summary.pos,1);
assert.deepEqual(edge({needle:'讀書'}),[2,3]);
assert.deepEqual(edge({needle:'沒有'}),[2]);
for (const packed of ['[1,2,','[2,3,4]','[9007199254740992,1,"字"]','[1,1,null],'.repeat(192)+'[3,2,null]']) {
  const fail=worker();
  assert.equal(fail({packed}),false);
  assert.equal(fail({needle:'字'}),null);
}
const {mark}=runInNewContext(ui+'\nself.WarmthSearch',{self:{}});
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
assert.equal(mark('風<花>風','風',escape),'<mark>風</mark>&lt;花&gt;<mark>風</mark>');
assert.equal(mark('Ｆｏｏ','foo',escape),'<mark>Ｆｏｏ</mark>');
assert.equal(mark('e\u0301','é',escape),'<mark>e\u0301</mark>');
console.log('✓ compact pages, oversized and hidden records, exact Unicode spans',2*cases.size);

// Keep the same order and hit set when the tokenizer and deduplication change.
// RECALL_BASE=/path/to/other/yw-mind.js adds a byte-for-byte reference run.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const require=createRequire(import.meta.url);
const mind=require('../../yw-mind.js');
const baseline=process.env.RECALL_BASE?require(resolve(process.env.RECALL_BASE)):null;
const now=Date.UTC(2026,4,1);
let seed=887142;
function next(max){
  seed=(Math.imul(1664525,seed)+1013904223)>>>0;
  return seed%max;
}
function sample(a){return a[next(a.length)];}
const parts=['雪杉讀書會','去公園','週六晚點到','小貓咪的名字','那家咖啡廳',
  '河岸的陶藝工坊','天空','手搖飲少冰','珍奶','珍珠奶茶','英語課筆記',
  '１２０８','1208','ＡＺ','AbCD','우리','天気','3','x','z0','𠀀','🌳','圖書館','霧中造訪',
  '喜歡','ＯＫ！','上週','為什麼','…','兀','〇','豈﨑','㐀度','Tab_2','剩下（雨天）','AABB',
  '對方','還有','什麼','我們','共同','一起','-', '   ', '同じ物語', '','a!','111','特殊字元\n和\t空白'];
const line=()=>Array.from({length:1+next(8)},()=>sample(parts)).join(sample(['',' ','，','。','-',' / ']));
assert.deepEqual(mind.terms('今天Ａa0 Apple_27 42 我們和𠀀筆記'),['a0','apple','27','42','今','天','們','們和','筆','記','筆記']);
assert.deepEqual(mind.terms('㐀㐁豈﨑'),['㐀','㐁','豈','﨑','㐀㐁','㐁豈','豈﨑']);
const ids=rows=>rows.map(m=>m.id);
let checked=0;
for(let i=0;i<144;i++){
  const rows=Array.from({length:30+next(100)},(_,n)=>({
    id:'m'+n, content:line(),state:next(4)?'':line(),why:next(7)?'':line(),
    keys:next(3)?[]:[sample(parts),sample(parts)],imageName:next(9)?'':line(),title:next(5)?'':line(),
    importance:1+next(5),createdAt:now-next(30)*864e5,hits:next(20),
    kind:sample(['event','fact','preference']),source:next(7)?'chat':'keep',
    resolved:next(7)===0,pinned:next(9)===0,retracted:next(13)===0
  }));
  if(i%4===0) for(const m of rows) m.content='在雪杉咖啡廳看完珍奶調製手冊'+next(12);
  const query=i%4===0?'雪杉咖啡店':line(), opts={now,focus:line(),lexicalOnly:i%2===0};
  const pick={limit:next(7)+1,pinKeep:next(4),fill:next(3)};
  const rank=mind.rank(rows,query,opts), selection=mind.pm.pick(rows,rank,pick);
  // Compare cold, partially built and hot searches. The new array and
  // objects are intentional. Scores must use the current row and time.
  let pending;
  const termIndex={defer(build){ pending=build; }};
  const search=(input,q,o)=>{
    const actual=mind.rank(input,q,{...o,termIndex});
    const expected=(baseline||mind).rank(input,q,o);
    assert.deepEqual(ids(actual),ids(expected));
    for (const order of [actual,input,input.slice().reverse()]){
      const cached=mind.pm.pick(input,order,{...pick,termIndex});
      assert.deepEqual(ids(cached),ids((baseline||mind).pm.pick(input,order,pick)));
    }
    assert(actual.every(r=>input.includes(r)));
  };
  search(rows,query,opts);
  const interrupted=pending;
  for(let p=0;p<10;p++)pending();
  search(rows,query,opts);
  assert.equal(interrupted(),false);
  while(pending()){}
  search(rows,query,opts);
  assert.equal(termIndex.rows.size,rows.length);
  const revised=rows.slice(1).reverse().map((m,k)=>({...m,hits:k,importance:1+k%5}));
  revised[1].content='石階旁的樹葉';
  revised[2].state='改到明天早上';
  revised[3].keys=['new_terms','牽牛花'];
  revised.push({id:'added',content:'海風與藍天',importance:3});
  const revisedOpts={...opts,now:now+7200000,focus:'牽牛花',boost:m=>m.hits?2:1};
  search(revised,'牽牛花與樹葉',revisedOpts);
  assert.equal(termIndex.rows.has(rows[0].id),false);
  assert.equal(termIndex.rows.has(revised[1].id),false);
  while(pending()){}
  search(revised,'牽牛花與樹葉',revisedOpts);
  assert(selection.length<=pick.limit && selection.every(m=>rows.includes(m)&&!m.retracted));
  for(let k=0;k<selection.length;k++)
    assert(!selection.slice(0,k).some(m=>mind.pm.near(selection[k].content,m.content,.5)));
  if(baseline){
    for(const row of rows){
      assert.deepEqual(mind.terms(row.content),baseline.terms(row.content));
      assert.deepEqual(mind.pm.salient(row.content),baseline.pm.salient(row.content));
    }
    const expected=baseline.rank(rows,query,opts);
    assert.deepEqual(ids(rank),ids(expected));
    assert.deepEqual(ids(selection),ids(baseline.pm.pick(rows,expected,pick)));
    assert.deepEqual(mind.pm.profileParts(rows,{}),baseline.pm.profileParts(rows,{}));
  }
  checked+=rows.length;
}
{
  let next;
  const termIndex={defer(fn){next=fn;}};
  const rows=Array.from({length:700},(_,i)=>({id:'row'+i,
    content:Array.from({length:62},(_,j)=>'word'+(i*62+j)).join(' ')}));
  rows.push({id:'large',content:'枝葉'.repeat(900)},{id:'long',content:'m'.repeat(100)});
  const query='word269 word38888 枝葉';
  const expected=ids((baseline||mind).rank(rows,query,{now}));
  const run=()=>assert.deepEqual(ids(mind.rank(rows,query,{now,termIndex})),expected);
  run();while(next()){}
  assert(termIndex.words.size>=32768 && termIndex.words.size<36000);
  assert(!termIndex.rows.has('large') && !termIndex.rows.has('long'));
  run();
}
console.log('lexical selection',{checked,reference:!!baseline});

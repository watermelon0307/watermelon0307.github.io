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
console.log('lexical selection',{checked,reference:!!baseline});

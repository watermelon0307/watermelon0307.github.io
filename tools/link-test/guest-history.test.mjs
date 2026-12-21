import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {sharedDialogue} from './shared.mjs';

const history = runInNewContext((await sharedDialogue())+'\n;ywLinkHistory',{}, {timeout:1000});
const gap='【略去部分訊息】';
const select=(lines,options={})=>{
  const target=options.target||lines.at(-1);
  const chosen=history(lines,{
    target, anchors:[], crisis:false, quote:x=>lines.find(q=>q.id===x.reply&&q.id<x.id),
    same:x=>x.user===target.user, ours:x=>x.me===true, speech:x=>x.body,...options
  });
  return {text:Array.from(chosen.history), used:new Set(chosen.used)};
};
const page=(i,n=294,user=i)=>Object.freeze({id:i,user,body:'第'+i+'篇'+('海'.repeat(n))+'🏝'});
const list=Object.freeze(Array.from({length:20},(_,i)=>page(i)));
const original=JSON.stringify(list);
const excerpt=select(list);
assert.deepEqual(excerpt.text,[gap,list[17].body,list[18].body]);
assert.equal(excerpt.used.size,3);
assert.ok(excerpt.used.has(list[19]));
assert.equal(JSON.stringify(list),original);

const end={...list.at(-1),reply:0};
const first=[...list.slice(0,-1),end];
const pinned=select(first,{anchors:[first[7],first[8],first[8],first[12],undefined]});
assert.deepEqual(pinned.text,[first[0].body,gap,first[7].body,first[8].body,gap,first[12].body,gap,first[18].body]);
assert.equal(pinned.used.size,6);
assert(!pinned.used.has(list.at(-1)),'must not reuse an object outside this window');
const short=first.map((_,i)=>page(i,15));
assert.deepEqual(select(short).text,short.slice(0,-1).map(x=>x.body));
const full=select(first,{crisis:true, ahead:first[4], anchors:[first[9]]});
assert.deepEqual(full.text,first.map(x=>x.body));
assert.equal(full.used.size,20);
assert.equal(select([end]).text.length,0);

// Speaker labels collide. Only the verified sender contributes the
// earlier question. A label is not a room identity.
const sameName=first.map((x,i)=>({
  ...x, user:i===3?19:i, name:'讀者',body:(i===3||i===5)?page(i,60).body:x.body,
  me:i===5,reply:i===5?2:i===2?1:undefined
}));
const relevant=select(sameName);
assert(relevant.text.includes(sameName[3].body));
assert(relevant.text.includes(sameName[5].body));
assert(relevant.used.has(sameName[2]));
assert(!relevant.used.has(sameName[0]));
assert.equal(relevant.used.has(sameName[1]),relevant.text.includes(sameName[2].body));
const limited=sameName.slice(8);
limited.at(-1).reply=0;
const noOld=select(limited,{anchors:[sameName[5],{...limited[0]}]});
assert(!noOld.used.has(sameName[5]));
assert(noOld.text.every(t=>t===gap||limited.some(x=>x.body===t)));

// A long explicit quotation is a focused turn. Preserve the exact
// message, active speaker, last self reply, latest line and gap markers.
{
  const rows=Array.from({length:20},(_,i)=>({...page(i,110,i===4?19:i),me:i===9}));
  const original=select(rows);
  const focused=select([...rows.slice(0,-1),{...rows[19],reply:0}]);
  for (const k of [0,4,9,18]) assert(focused.text.includes(rows[k].body));
  assert(focused.text.includes(gap));
  assert(focused.text.join('').length<original.text.join('').length);
  const medium=rows.slice(0,7);
  medium[6].reply=0;
  assert.deepEqual(select(medium).text,medium.slice(0,-1).map(x=>x.body));
  const revoked=select([...rows.slice(0,-1),{...rows[19],reply:-1}]);
  assert.deepEqual(original.text,revoked.text);
}

// Rotate the target and first reply around a full window; every emitted
// speaker/utterance pair stays intact and in order, even with emoji.
let count=0;
for(let k=0;k<20;k++){
  for(let r=0;r<=k;r++){
    const rows=list.map((_,i)=>({...page(i,56+(i*23)%240,i%4),reply:i===k?r:undefined}));
    const target=rows[k],ahead=k<19?rows[19]:undefined;
    const result=select(rows,{target,ahead,anchors:[rows[Math.floor(k/2)]]});
    const used=result.text.filter(x=>x!==gap);
    if(r<k)assert(used.includes(rows[r].body));
    assert(!used.includes(target.body));
    if(ahead)assert(!used.includes(ahead.body));
    assert(!result.text.includes('�'));
    assert.equal(new Set(used).size,used.length);
    assert.deepEqual(used,rows.map(x=>x.body).filter(t=>used.includes(t)));
    for(const x of rows)if(used.includes(x.body))assert(result.used.has(x));
    assert(result.text.length===0||result.text.at(-1)!==gap);
    count++;
  }
}
console.log('✓',count,'target and quote positions, whole turns in order, trimmed speaker notes, short and crisis history unchanged');

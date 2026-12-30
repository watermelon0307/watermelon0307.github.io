import assert from 'node:assert/strict';
import {calculate,prepareLayout} from '../../os/memory-layout.mjs';

const rows=['蘋果','🌸第一','今天','日記','日記','蘋果','日記','日記']
  .map((text,i)=>({id:'A'+i,text,at:1688000000000+i*190000000,cat:i%2?'core':'talk'}));
// A fixed reference from the two renderers before moving the math to a
// worker. Dashed links connect dates only, never an assertion of relevance.
const links=[[0,5,1],[3,4,1],[3,6,1],[3,7,1],[4,6,1],[4,7,1],[6,7,1]];
const time=[[0,2,0.3,1],[2,4,0.3,1],[1,3,0.3,1],[3,5,0.3,1],[5,7,0.3,1]];
assert.deepEqual(calculate([],true),{edges:[],positions:[]});
assert.deepEqual(calculate(rows,false),{edges:links,positions:null});
for(const lite of [true,false]){
  const map=calculate(rows,true,lite);
  assert.deepEqual(map.edges,[...links,...time]);
  const first=lite?[-0.941622535,-1.230440237,-0.441356676]:[-0.712537022,-1.857189798,-0.243129467];
  first.forEach((v,i)=>assert.ok(Math.abs(map.positions[0][i]-v)<1e-8));
  const job=new AbortController();
  assert.deepEqual(await prepareLayout(rows,true,lite,job.signal),map);
  job.abort();
  assert.equal(await prepareLayout(rows,true,lite,job.signal),null);
}

// Compare the packed postings to a direct bigram intersection including
// surrogate pairs, ignored text, repeated pairs, date bonuses and ties.
const sample=Array.from({length:96},(_,i)=>({
  id:String(i),cat:'core',at:rows[i%rows.length].at,
  text:['我們','一起','我們一起','喜歡烏龍茶','喜歡🍓','桃子🍓','🍑','早安，早安','早a 1安',''][i%10]
}));
const words=sample.map(({text})=>{
  const t=text.replace(/[， a1]/g,'');
  const s=new Set();
  for(let i=1;i<t.length;i++){
    const two=t.slice(i-1,i+1);
    if(two!=='我們' && two!=='一起')s.add(two);
  }
  return s;
});
const expected=[],seen=new Set();
for(const [i,a] of words.entries()){
  const scores=[];
  for(const [j,b] of words.entries()){
    if(i===j)continue;
    const overlap=[...a].filter(p=>b.has(p)).length;
    const score=overlap/new Set([...a,...b]).size+(sample[i].at===sample[j].at?0.08:0);
    if(score>0.12)scores.push([j,score]);
  }
  scores.sort(([x,a],[y,b])=>b-a || Math.abs(x-i)-Math.abs(y-i));
  for(const [j,score] of scores.slice(0,3)){
    const key=[Math.min(i,j),Math.max(i,j)].join('-');
    if(!seen.has(key))expected.push([i,j,Math.min(1,score*2)]);
    seen.add(key);
  }
}
assert.deepEqual(calculate(sample,false).edges,expected);
console.log('✓ Layout parity, full/light solver, packed links across 96 records, cancelled job');

// Time actual ranking in one process. Optionally compare a second checkout of
// yw-mind.js with RECALL_BASE=/path/to/base/yw-mind.js. No account or network.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
const require=createRequire(import.meta.url);
const after=require('../../yw-mind.js');
const before=process.env.RECALL_BASE ? require(resolve(process.env.RECALL_BASE)) : null;
const now=Date.UTC(2026,11,16);
const subjects=['海邊看夕陽','圖書館借書','松山車站','週末打羽球','黑糖珍珠','畫水彩','讀小說','日文筆記','咖啡店','拍夜景','下雨帶傘','芝麻餅乾','社團演出','陽台種花','練鋼琴'];
const places=['公園','學校','小鎮','河畔','街角','山腳','西門','中央廣場'];
const rows=Array.from({length:1000},(_,i)=>({
  id:'m'+i, content:places[i%places.length]+'的日記第 '+i+' 頁，約好一起去'+subjects[i%subjects.length],
  state:i%5?'':'記得下週三帶筆記本', why:i%10?'':'對方主動提到', keys:i%7?[]:['Notebook','隨筆'],
  importance:1+i%5,createdAt:now-i*7200000,hits:i%13,pinned:i%90===0
}));
const prompts=[
  ['之前聊過夜景和海邊，記得我們去哪裡看夕陽嗎','海邊看夕陽'],
  ['借書那天約在哪裡？我想起中央廣場了','圖書館'],
  ['下週三要帶什麼筆記本','Notebook'],['今天下雨要記得帶傘',''],
  ['想在山腳練鋼琴或畫水彩，你覺得呢','鋼琴'],['松山車站 西門','松山車站'],
  ['籃球','籃球'],['日文筆記','下週三'],['咖啡 晚餐','芝麻餅乾'],['星雲',''],
  ['西門 河畔 約好一起','河畔'],['NOTEBOOK 隨筆','筆記本']
];
const timers={before:[],after:[]};
function measure(which,index){
  const [q,focus]=prompts[index%prompts.length];
  const start=performance.now();
  const result=(which==='before'?before:after).rank(rows,q,{focus,now});
  if(index>=prompts.length)timers[which].push(performance.now()-start);
  return result.map(x=>x.id);
}
for(let i=0;i<6*prompts.length;i++){
  if(!before){measure('after',i);continue;}
  const x=i%2?'after':'before',y=i%2?'before':'after';
  assert.deepEqual(measure(x,i),measure(y,i),prompts[i%prompts.length][0]);
}
for(const [k,values] of Object.entries(timers))if(values.length){
  values.sort((a,b)=>a-b);
  const at=p=>+values[Math.ceil(values.length*p)-1].toFixed(2);
  console.log(JSON.stringify({k,rows:rows.length,prompts:prompts.length,n:values.length,p50:at(.5),p95:at(.95),p99:at(.99)}));
}

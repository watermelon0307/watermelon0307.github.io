// Exercise the duplicate-heavy tail of a real selection, independently of
// SQLite and model latency. Optional RECALL_BASE points at another yw-mind.js.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const require=createRequire(import.meta.url);
const after=require('../../yw-mind.js');
const before=process.env.RECALL_BASE ? require(resolve(process.env.RECALL_BASE)) : null;
const size=Number(process.env.RECALL_ROWS||4000);
assert(Number.isSafeInteger(size) && size>=100 && size<=100000);

const captions=[
  '約好去圖書館找資料','退了兩本書，借到新的畫冊','隨筆記錄河畔的藍鵲',
  '觀察了溪旁的植物','有時去聽聽小提琴','拍下了石橋下的光影'
];
const high=Array.from({length:size},(_,i)=>({
  id:'m'+i,content:'週末第'+i+'次散步，沿著森林步道順著溪流走到小橋，途中記錄了好幾種植物。'+captions[i%captions.length]
}));
const rows=[{id:'pin',pinned:true,content:'約定去藍鵲書店'},...high,
  {id:'removed',content:'這句不應出現',retracted:true},
  {id:'new',content:'正準備春季日文考試'}];
const opts={limit:6,pinKeep:1,fill:0};
const expected=['pin','m0','new'];
const timings={after:[],before:[]};
function test(which,warm) {
  const lib=which==='before'?before:after;
  const cpu=process.cpuUsage(),start=performance.now();
  const result=lib.pm.pick(rows,rows,opts);
  const ms=performance.now()-start, us=process.cpuUsage(cpu);
  assert.deepEqual(result.map(m=>m.id),expected);
  if(warm)timings[which].push([ms,(us.user+us.system)/1000]);
}
for(let i=0;i<(before?28:3);i++){
  if(before && i%2) test('before',i>=4);
  test('after',i>=4);
  if(before && !(i%2)) test('before',i>=4);
}
for(const [version,values] of Object.entries(timings))if(values.length){
  const median=idx=>+values.map(a=>a[idx]).sort((a,b)=>a-b)[Math.ceil(values.length/2)-1].toFixed(2);
  console.log(JSON.stringify({version,size,samples:values.length,elapsedP50:median(0),cpuP50:median(1)}));
}
const content=[
  '珍奶（先不加糖）和手搖茶，咖啡廳看貓咪跟狗狗，對方記下 AbCd 1208',
  '珍珠奶茶和手搖飲茶，咖啡店看貓跟狗，記下 abcd 1208',
  '髮夾與橙色耳環都放在書房的木盒裡',
  '㐀㐁㐂㐃 同じ物語，車站、車站（未完！',
  '豈﨑 筆記 AAA aaa 001 022 100 100',
  '深山的一片雲、畫室練習手稿、週六動物園',
  '010 020 030 040 050 060 070', '020 030 040',
  '手搖飲和手搖、咖啡廳、男友和女友、珍奶',
  '今天很重要，對方（其實沒有）喜歡讀書；去年（回憶（第二頁）旅行）',
  'English 1208 ABC aba 小貓呼嚕呼嚕'.repeat(80)
].map((content,i)=>({id:'a'+i,content}));
const oracle=before||after;
for(const m of content) assert.deepEqual(after.pm.salient(m.content),oracle.pm.salient(m.content));
for(const a of content)for(const b of content){
  if(a===b)continue;
  let build;
  const termIndex={defer(fn){build=fn}};
  after.rank([a,b],'閱讀',{termIndex});
  const want=oracle.pm.near(a.content,b.content,.5)?[a]:[a,b];
  for(let step=0;step<=2;step++){
    assert.deepEqual(after.pm.pick([a,b],[a,b],{termIndex,limit:2,pinKeep:0}),want);
    if(step<2)build();
  }
}
console.log('✓ Repeated matches, late distinct memories, aliases, Unicode and mixed idle cache states');

// Crossing the small/large table boundaries must not change scores.
// Absent words affect which path is chosen but contribute no weight.
const now=1769000000000;
const phrase='木橋 植物 abc';
const options={now,focus:'小樹 abc',boost:m=>m.hits%2 ? .5 : 1};
const ids=(m,rows,query,o)=>m.rank(rows,query,o).map(r=>r.id);
for (const count of [63,64,65,187,5700]) {
  const pool=Array.from({length:count},(_,i)=>({
    id:'row'+i,content:i%5===0?'木橋植物 abc':i%2?'植物園 小樹':'abc 小樹木橋',
    state:i%3?'':'植物園',why:i%7?'':'木橋',importance:i%4+1,hits:i,createdAt:now-i%3
  }));
  const golden=ids(oracle,pool,phrase,options);
  assert.ok(golden.length);
  const slots=new Set([...after.terms(phrase),...after.terms(options.focus)]).size;
  for(const width of [95,96,97]){
    const q=phrase+' '+Array.from({length:width-slots},(_,i)=>'absent'+i).join(' ');
    let build;
    const termIndex={defer:f=>build=f};
    const run=()=>assert.deepEqual(ids(after,pool,q,{...options,termIndex}),golden);
    run();
    while(build()){}
    run();
  }
}
assert.deepEqual(after.pm.salient('對方（甲）'+'（'.repeat(32000)+'手搖飲'),
  after.pm.salient('手搖飲'));
console.log('✓ Stable rank across sparse, dense, cold, indexed and bounded queries');

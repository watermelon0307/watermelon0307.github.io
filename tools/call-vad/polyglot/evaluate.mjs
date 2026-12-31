// Pipe the public labelled transcripts from corpus.py. Print counters only.
// Always reset the previous-language hint, and never supply the ASR label.
import {readFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {runInNewContext} from 'node:vm';
import {strict as assert} from 'node:assert';

const file=name=>readFileSync(new URL('../../../os/call-'+name,import.meta.url));
const ctx={window:{}};
runInNewContext(file('language.js').toString(),ctx);
const L=ctx.window.WarmthPolyglot;
const {instance}=await WebAssembly.instantiate(file('text.wasm'),{});
const predict=L.textReader(instance.exports);
const time=[];
const classifier=s=>{
  const start=performance.now();
  const result=predict(s);
  time.push(performance.now()-start);
  return result;
};
const groups=new Map();
const track=(key,target,baseline,after)=>{
  if(!groups.has(key))groups.set(key,{
    n:0,original:0,priorErrors:0,correct:0,errors:0,abstained:0,selection:0,selectionErrors:0,regression:0
  });
  const g=groups.get(key);
  const matches=result=>!result.uncertain&&L.root(result.primary)===target;
  const first=matches(baseline),last=matches(after);
  g.n++;
  if(first)g.original++;
  else if(!baseline.uncertain)g.priorErrors++;
  if(last)g.correct++;
  else if(after.uncertain)g.abstained++;
  else g.errors++;
  if(after.evidence==="text-model"&&!after.uncertain){
    g.selection++;
    if(!last)g.selectionErrors++;
  }
  if(first&&!last)g.regression++;
};
let skipped=0;
for await(const line of createInterface({input:process.stdin,crlfDelay:Infinity})){
  if(!line.trim())continue;
  const [src,locale,ref,text]=JSON.parse(line);
  if(!L.locale(ref)){skipped++;continue}
  const baseline=L.detect(text,"zh-TW"),after=L.detect(text,"zh-TW",{},{classifier});
  track(src,ref,baseline,after);
  if(process.env.PER_LANGUAGE==='1')track(src+'-'+locale,ref,baseline,after);
}
for(const [key,counters] of groups) {
  const g=counters;
  assert.equal(g.correct+g.abstained+g.errors,g.n);
  console.log(key,JSON.stringify(counters));
}
assert.ok(groups.has("fleurs")&&groups.has("massive")&&time.length);
time.sort((a,b)=>a-b);
const q=p=>time[Math.ceil(time.length*p)-1];
console.log("unsupported",skipped,"classifier calls",time.length,"ms",JSON.stringify({p50:q(.5),p95:q(.95)}));

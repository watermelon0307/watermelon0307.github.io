// Offline comparison using the application binaries. The pre-selected audio
// comes from ../dialect/prepare-turn.py or ../dialect/extract.py. No transcript.
import {readFileSync,readdirSync} from "node:fs";
import {join} from "node:path";
const [, , cases, wav]=process.argv;
if(!cases)throw new Error("node replay.mjs cases [FLEURS/eval]");
async function load(name){
  const {instance}=await WebAssembly.instantiate(readFileSync(new URL("../../../os/"+name,import.meta.url)),
    {env:{sin:Math.sin,exp:Math.exp,log:Math.log}});
  return instance.exports;
}
const vad=await load("call-vad.wasm"), edge=await load("call-end.wasm");
const mic=new Float32Array(vad.memory.buffer,vad.init(),512);
const spectrum=new Float32Array(vad.memory.buffer,vad.spectrum(),516);
const input=new Float32Array(edge.memory.buffer,edge.init(),516);
const times=[],feeds=[];
function data(path){
  const b=readFileSync(path);
  let i=0,len=b.length;
  if(path.endsWith(".wav")){
    i=b.indexOf("data")+8;
    if(i<8||b.readUInt16LE(20)!==3||b.readUInt16LE(22)!==1||b.readUInt32LE(24)!==16000||b.readUInt16LE(34)!==32)
      throw Error("Expected float32 mono 16kHz");
    len=b.readUInt32LE(i-4);
  }
  return new Float32Array(b.buffer.slice(b.byteOffset+i,b.byteOffset+i+len));
}
// Independent landmark to align trailing silence across both labels.
// Does not simulate the decision to commit the transcript.
function landmark(x){
  const e=[];
  for(let i=x.length-128;i>=0&&e.length<500;i-=128){
    let r=0;
    for(let j=i;j<i+128;j++)r+=x[j]*x[j];
    e.push(r);
  }
  const m=e.map((v,t)=>v+(e[t+1]||0)+(e[t+2]||0)+(e[t-1]||0));
  const peak=Math.max(...m);
  let z=0;
  while(z<m.length-1&&m[z]<peak*.0025)z++;
  return x.length-z*128;
}
function score(x,trail=112){
  edge.reset();vad.reset();
  const cut=landmark(x)+trail*16;
  const n=Math.min(80,Math.floor(cut/512));
  for(let i=cut-512*n;i<cut;i+=512){
    mic.fill(0);mic.set(x.subarray(i,i+512));
    vad.score();
    const t=performance.now();
    input.set(spectrum);edge.feed();
    feeds.push(performance.now()-t);
  }
  const t=performance.now(),logit=edge.predict();
  times.push(performance.now()-t);
  if(!Number.isFinite(logit))throw Error("Invalid output");
  return logit<=-2.944439;
}
function summary(rows){
  const open=rows.filter(x=>!x.y),closed=rows.filter(x=>x.y);
  return {n:rows.length,open:open.length,saved:open.filter(x=>x.wait).length,
    complete:closed.length,unnecessary:closed.filter(x=>x.wait).length};
}
const names=JSON.parse(readFileSync(join(cases,"order.json")));
for(const ms of [112,48,192]){
  const rows=names.map(name=>{
    if(!/^(zho|jpn|eng|kor)-[01]-\d\d$/.test(name))throw Error("Unknown case");
    const [lang,y]=name.split("-");
    return {lang,y:+y,wait:score(data(join(cases,name+".bin")),ms)};
  });
  console.log(ms,summary(rows));
  if(ms===112)for(const lang of ["zho","eng","jpn","kor"])console.log(lang,summary(rows.filter(x=>x.lang===lang)));
}
if(wav){
  const all=[];
  for(const lang of ["cmn_hans_cn","ja_jp","en_us","yue_hant_hk","ko_kr"]){
    const list=readdirSync(wav).filter(x=>x.startsWith("test-"+lang+"-")&&x.endsWith(".wav"));
    const rows=list.map(x=>({y:1,wait:score(data(join(wav,x)))}));
    console.log(lang,summary(rows));all.push(...rows);
  }
  console.log("FLEURS",summary(all));
}
for(const [step,ts] of [["feed",feeds],["predict",times]]){
  ts.sort((a,b)=>a-b);
  console.log(step,ts.length,"P50 / P95 ms", [.5,.95].map(t=>ts[Math.floor(ts.length*t)]));
}

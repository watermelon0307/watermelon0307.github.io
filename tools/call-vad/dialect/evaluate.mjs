// Replay the held-out FLEURS reading subset through the deployed, local
// worker. No text, provider, connection, browser callbacks or microphone.
// Assumes each file is one continuous utterance. This is not ASR accuracy.
import {readFileSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
const path=resolve(process.argv[2]||'eval');
const snr=process.argv[3]==null||process.argv[3]==="--follow-up"?Infinity:Number(process.argv[3]);
assert.ok(snr>=0);
const read=file=>readFileSync(new URL('../../../os/'+file,import.meta.url));
const clips=readdirSync(path).filter(f=>/^test-(cmn_hans_cn|yue_hant_hk)-\d+\.wav$/.test(f));
const heldOut=process.argv.includes('--follow-up');
const count=heldOut?185:115;
for(const cfg of ['cmn_hans_cn','yue_hant_hk']){
  for(let i=0;i<count;i++){
    const key='test-'+cfg+'-'+(heldOut?115+i:i)+'.wav';
    assert.ok(clips.includes(key),'Missing '+key+' (extract.py --test)');
  }
}
const counts={};
let epoch=0,turn=0,packet,cue=false;
const times=[];
const self={location:{href:'https://warmth.invalid/os/call-vad-worker.js'},close(){throw Error('worker unavailable');}};
const ctx={self,performance,URL,WebAssembly,postMessage(value){
  if(value.turn===turn&&value.epoch===epoch&&typeof value.yue==='boolean')cue=value.yue;
  if(value.score!==undefined)packet=value;
},fetch:async url=>{
  assert.ok(['/os/call-vad.wasm','/os/call-yue.wasm'].includes(url.pathname));
  return new Response(read(url.pathname.slice(4)));
}};
const code=read('call-vad-worker.js').toString();
runInNewContext(code,ctx);
for(let i=0;i<250&&!runInNewContext('!!engine',ctx);i++)await new Promise(done=>setTimeout(done,4));
const send=data=>self.onmessage({data});
send({epoch,mode:1,turn});
for(let i=0;i<250&&!runInNewContext('!!hint',ctx);i++)await new Promise(done=>setTimeout(done,4));
assert.ok(runInNewContext('!!hint',ctx));
for(const name of clips.sort()){
  const number=Number(name.slice(name.lastIndexOf('-')+1,-4));
  if(heldOut?number<115||number>=300:number>=115)continue;
  const [lang]=name.split('-').slice(1);
  const row=counts[lang]??={total:0,selected:0,noEvidence:0,ms:0};
  const file=readFileSync(resolve(path,name)),start=file.indexOf('data')+8;
  const samples=new Float32Array(file.buffer.slice(file.byteOffset+start,file.byteOffset+start+file.readUInt32LE(start-4)));
  const std=Math.sqrt(samples.reduce((s,x)=>s+x*x,0)/samples.length*12)*10**(-snr/20);
  let seed=8244;
  if(std)for(let i=0;i<samples.length;i++) {
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    samples[i]+=(seed/4294967296-.5)*std;
  }
  cue=false;
  send({epoch,mode:2,turn:++turn});
  row.total++;row.ms+=samples.length/16;
  for(let i=0;i+320<=samples.length;i+=320){
    const a=performance.now();
    send({epoch,seq:1+i/320,audio:samples.subarray(i,i+320)});
    times.push(performance.now()-a);
    assert.equal(packet.seq,1+i/320);
  }
  assert.ok(!runInNewContext('unavailable||yueBudget.retryAt',ctx),'Device suspended optional analysis to keep up with audio');
  if(runInNewContext('history.length<2',ctx))row.noEvidence++;
  if(cue)row.selected++;
  send({epoch,mode:1,turn:++turn});
  runInNewContext('engine.reset();fill=0;',ctx);
}
times.sort((a,b)=>a-b);
send({epoch:++epoch,reset:true});
console.log(JSON.stringify({snr:Number.isFinite(snr)?snr:'clean',counts,frames:times.length,
  frameCpuP50:times[Math.floor(times.length*.5)],frameCpuP99:times[Math.floor(times.length*.99)]}));

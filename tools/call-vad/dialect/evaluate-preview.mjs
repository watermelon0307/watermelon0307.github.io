// Optional acoustic candidate only, before any transcript or reply.
// Replay a single utterance per file. The browser's pause/segmentation
// behavior and speaker/ASR quality must be tested separately.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {runInNewContext} from 'node:vm';

const dir=resolve(process.argv[2]||'eval');
const cfg=readFileSync(new URL('./preview-order.txt',import.meta.url),'utf8').trim().split('\n')
  .map(s=>s.split(' ')).filter(([split])=>split==='test');
const allowed=new Map([
  ['cmn_hans_cn','zh-TW'],['yue_hant_hk','yue-HK'],['ja_jp','ja-JP'],['en_us','en-US'],['ko_kr','ko-KR']
]);
const read=file=>readFileSync(new URL('../../../os/'+file,import.meta.url));
const counts={},times=[];
let epoch=0,turn=1,cue='',score=null;
const self={location:{href:'https://warmth.invalid/os/call-vad-worker.js'},close:assert.fail};
const ctx={self,URL,performance,WebAssembly,postMessage(data) {
  if(data.epoch!==epoch)return;
  if(data.turn===turn&&data.preview)cue=data.preview;
  if(data.seq!==undefined)score=data.score;
},fetch:async url=>{
  assert.ok(['/os/call-vad.wasm','/os/call-lid.wasm'].includes(url.pathname));
  return new Response(read(url.pathname.slice(4)));
}};
const run=code=>runInNewContext(code,ctx);
const send=data=>self.onmessage({data:{epoch,...data}});
async function ready(check){
  for(let i=0;i<300;i++) {
    if(run(check))return;
    await new Promise(done=>setTimeout(done,8));
  }
  assert.fail(check);
}
run(read('call-vad-worker.js').toString());
await ready('!!engine');
send({mode:4,turn});
await ready('!!lid');
let total=0,offered=0,correct=0;
for(const [split,name,count] of cfg){
  const expected=allowed.get(name)||'other';
  const row=counts[expected]??={files:0,offered:0,correct:0,noOnset:0};
  for(let i=0;i<Number(count);i++){
    const wav=readFileSync(resolve(dir,split+'-'+name+'-'+i+'.wav'));
    const start=wav.indexOf('data')+8;
    const bytes=wav.readUInt32LE(start-4);
    assert.ok(start>8&&start+bytes<=wav.length&&wav.readUInt32LE(24)===16000);
    const samples=new Float32Array(wav.buffer.slice(wav.byteOffset+start,wav.byteOffset+start+bytes));
    row.files++;total++;
    run('resetModel();fill=0;');
    cue='';score=null;
    let age=0,onset=0,consecutive=0;
    for(let k=0;k+320<=samples.length;k+=320) {
      send({seq:1+k/320,audio:samples.subarray(k,k+320)});
      if(!onset) {
        if(score!==null)consecutive=score>=.52?consecutive+1:0;
        if(consecutive===2) {
          onset=k+320;
          send({mode:8,turn:++turn});
        }
      } else {
        age=k+320-onset;
        if(cue||age>=96000)break;
      }
    }
    assert.ok(!run('unsupported||previewBudget.retryAt'),'Device suspended analysis to protect audio');
    if(!onset)row.noOnset++;
    if(cue){
      offered++;row.offered++;times.push(age/16);
      if(cue===expected){row.correct++;correct++;}
    }
    send({mode:4,turn:++turn});
  }
}
send({reset:true,epoch:++epoch});
times.sort((a,b)=>a-b);
console.log(JSON.stringify({total,offered,correct,medianMs:times[Math.floor(times.length/2)],counts}));
assert.equal(total,726);

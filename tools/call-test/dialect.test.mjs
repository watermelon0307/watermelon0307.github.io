// Voice hints are advisory, conditional on consent, and ephemeral.
// No outside recordings, model providers, local media access or network.
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
const read=file=>readFileSync(new URL('../../os/'+file,import.meta.url));
const expected='https://warmth.invalid/os/';
const yue=read('call-yue.wasm');
assert.ok(yue.length<145000);
const mod=await WebAssembly.compile(yue);
assert.deepEqual(WebAssembly.Module.imports(mod).map(x=>x.name),['log']);
const h=new WebAssembly.Instance(mod,{env:Math}).exports;
const spectra=new Float32Array(h.memory.buffer,h.init(),516);
assert.equal(h.predict(),0);
for(let n=0;n<96;n++){
  for(let k=0;k<spectra.length;k++)spectra[k]=Math.cos(.001*k*n)**12;
  h.feed();
  if(n<63)assert.equal(h.predict(),0);
}
// Review this fixture when changing the model. A transposition, output
// reversal or broken scale can silently change every dialect prediction.
assert.ok(Math.abs(h.predict()-2.234232)<.0001);
h.reset();assert.equal(h.predict(),0);assert.ok(spectra.every(v=>v===0));

const replies=[],reqs=[];
let ready=false,turn=0;
const self={location:{href:expected+'call-vad-worker.js'},close(){assert.fail('unexpected worker shutdown');}};
const env={URL,self,WebAssembly,Math,performance:{now:()=>0},postMessage:packet=>{
  if(packet.ready)ready=true;
  if('yue' in packet)replies.push(packet);
},fetch:async(url,opt)=>{
  assert.equal(opt.credentials,'omit');
  assert.equal(opt.redirect,'error');
  assert.equal(opt.mode,'same-origin');
  const name=String(url).slice(expected.length);
  assert.equal(String(url),expected+name);
  reqs.push(name);return new Response(read(name));
}};
runInNewContext(read('call-vad-worker.js').toString(),env);
const wait=async predicate=>{
  for(let i=0;i<160;i++){
    if(predicate())return;
    await new Promise(done=>setTimeout(done,10));
  }
  assert.fail('worker not ready');
};
await wait(()=>ready);
const send=data=>self.onmessage({data:{epoch:3,...data}});
const set=mode=>send({mode,turn:++turn});
const audio=new Float32Array(320);
send({reset:true});send({seq:1,audio});
assert.deepEqual(reqs,['call-vad.wasm']);
set(1);
await wait(()=>runInNewContext('!!hint',env));
assert.deepEqual(reqs,['call-vad.wasm','call-yue.wasm']);
// Inject positive logits at the output boundary. Real model quality is
// evaluated separately on the licensed FLEURS test data.
runInNewContext('hint={feed(){},predict:()=>4,reset(){}};',env);
set(2);
runInNewContext('for(let i=0;i<95;i++)updateHint(.9);',env);
assert.equal(replies.length,0);
runInNewContext('updateHint(.9);',env);
assert.deepEqual({...replies.shift()},{turn,epoch:3,yue:true});
set(1);
assert.equal(runInNewContext('history.length+elapsed',env),0);
set(2);
runInNewContext('for(let i=0;i<64;i++)updateHint(.9);',env);
assert.equal(replies.length,0);
// Occasional scheduler jitter over a long call must not trip a permanent
// circuit breaker. Two consecutive stalls withdraw the cue until a new
// turn after the recovery interval.
runInNewContext(`
  let clock=0,lag=0;
  performance.now=()=>clock;
  hint.predict=()=>{clock+=lag;return 4};
  function advance(ms) {
    lag=ms;
    const until=elapsed===256?32:24;
    for(let i=0;i<until;++i)updateHint(.95);
  }
  advance(45);advance(4);advance(57);
`,env);
assert.equal(runInNewContext('yueBudget.retryAt',env),0);
assert.equal(replies.at(-1).yue,true);
runInNewContext('advance(46);',env);
assert.equal(replies.at(-1).yue,false);
assert.ok(runInNewContext('yueBudget.retryAt>clock&&!history.length',env));
set(1);set(2);
runInNewContext('clock+=16000;for(let i=0;i<100;i++)updateHint(.95);',env);
assert.equal(runInNewContext('elapsed',env),0);
set(1);set(2);
runInNewContext('lag=3;for(let i=0;i<96;i++)updateHint(.95);',env);
assert.equal(replies.at(-1).yue,true);
set(0);
assert.equal(runInNewContext('hint||source||target',env),null);
send({mode:2,turn:++turn,epoch:2});
assert.equal(reqs.length,2);

// Stage a late hint after the caller begins a new turn or disables the
// feature. Neither the worker nor a transcript can revive an old hint.
let worker;
const ctx={URL,document:{currentScript:{src:expected+'call-sense.js'}},performance,WebAssembly,
  Worker:class{constructor(){worker=this;}postMessage(v){this.last=v;}terminate(){this.dead=true;}}
};
ctx.window=ctx;
runInNewContext(read('call-sense.js').toString(),ctx);
const gate=new ctx.WarmthVoiceSense.QuietGate();
const push=(active,prefs,playing=false)=>gate.push(audio,16000,.02,active,playing,true,null,prefs);
const opts={yueAudio:true};
push(true,{});
worker.onmessage({data:{ready:true}});
const epoch=worker.last.epoch;
worker.onmessage({data:{epoch,reset:true}});
push(true,{});
assert.equal(gate.activity.mode,0);
push(true,opts);
assert.equal(gate.activity.mode,2);
const suggestion={data:{turn:gate.activity.turn,epoch,yue:true}};
worker.onmessage(suggestion);
assert.equal(gate.yue,true);
push(false,opts);
worker.onmessage(suggestion);assert.equal(gate.yue,false);
push(true,opts,true);
assert.equal(gate.activity.mode,1);
push(true,opts);
worker.onmessage(suggestion);assert.equal(gate.yue,false);
push(true,{...opts,listen:'ja-JP'});
assert.equal(gate.activity.mode,0);
gate.close();assert.equal(gate.yue,false);assert.equal(worker.dead,true);
console.log('✓ Local reading cue, optional model, single-turn scope and clearing on withdrawal.');

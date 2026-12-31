// Render-quantum test of the actual receiver worklet. The FIFO must
// continue with the first unheard sample, across arbitrary ring wraps.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
const code=readFileSync(new URL("../../os/call-capture.js",import.meta.url),"utf8");
function graph(rate) {
  const states=[];
  let Gate;
  const context={sampleRate:rate,AudioWorkletProcessor:class {
    constructor(){this.port={postMessage:x=>states.push(x)};}
  },registerProcessor(name,p){if(name==="warmth-answer")Gate=p;}};
  runInNewContext(code,context);
  const gate=new Gate();
  const command=data=>gate.port.onmessage({data});
  const render=(inbound,n,alive=true)=>{
    const out=new Float32Array(n??inbound.length);
    assert.equal(gate.process([inbound?[inbound]:[]],[[out]]),alive);
    return out;
  };
  return {gate,states,command,render};
}
for(const rate of [8000,16000,44100,48000,96000]){
  const {gate,command,render,states}=graph(rate);
  const quiet=x=>assert.ok(x.every(v=>v===0));
  const signal=new Float32Array(128).fill(.5);
  quiet(render(signal));
  command({op:"start",id:1});
  let input=0,played=0;
  const next=()=>((input++%971)+40)/2048;
  const check=x=>{for(const v of x)assert.equal(v,((played++%971)+40)/2048);};
  for(let frame=0;frame<1700;frame++){
    const n=[64,128,256,128][frame%4];
    const block=Float32Array.from({length:n},next);
    if(frame===8||frame===89||frame===1130)command("hold");
    if(frame===12||frame===107||frame===1148)command("resume");
    if(gate.hold)quiet(render(block));
    else check(render(block));
    assert.equal(input-played,gate.n);
  }
  command("hold");command("end");
  quiet(render(signal));
  command("resume");
  while(played<input) {
    const size=Math.min(input-played,128);
    const out=render(signal);check(out.subarray(0,size));quiet(out.subarray(size));
  }
  assert.equal(states.at(-1).type,"ended");
  assert.equal(states.at(-1).id,1);
  assert.equal(played,input);
  assert.ok(states.every(m=>Object.values(m).every(x=>["string","number"].includes(typeof x))));
  assert.equal(gate.id,0);quiet(gate.fifo);
  command({op:"start",id:2});
  command("hold");quiet(render(signal));command("stop");quiet(gate.fifo);
  command("resume");quiet(render(signal));
  command({op:"start",id:3});
  command("hold");
  for(let n=0;n<rate*.07;n+=128)quiet(render(null,128));
  command("resume");
  for(let n=0;n<rate*.32;n+=128)quiet(render(null,128));
  assert.ok(gate.n<=256);
  command("hold");
  for(let n=0;n<rate*2+128;n+=128)quiet(render(signal));
  const warnings=states.filter(t=>t.type==="pressure"&&t.id===3);
  assert.equal(warnings.length,1);
  assert.ok(warnings[0].queued>=rate*1.5&&warnings[0].queued<rate*1.62);
  assert.equal(states.at(-1).type,"overflow");
  assert.equal(gate.id,0);quiet(gate.fifo);
  command({op:"start",id:4});
  command("hold");quiet(render(signal));
  command("close");command("resume");quiet(gate.fifo);
  quiet(render(signal,128,false));
}
console.log("✓ AI receiver FIFO at 5 rates, sample continuity, silent gap catch-up, bounded queue, cancellation, drain and close.");

// Reproduce a busy desktop during a long call without opening an audio device.
import assert from "node:assert/strict";
import {runInNewContext} from "node:vm";
import {readFileSync} from "node:fs";

let now=0,started=0,blocked=false;
const tickets=[],delivered=[];
const port=()=>({close(){this.closed=true;}});
class MessageChannel {
  constructor(){this.port1=port();this.port2=port();started++;}
}
class AudioWorkletNode {
  port={...port(),postMessage(m){if(m?.ticket)tickets.push(m.ticket);}};
  connect(n){return n;}
  disconnect(){}
}
const env={URL,MessageChannel,AudioWorkletNode,performance:{now:()=>now},
  document:{currentScript:{src:'https://warmth.invalid/os/call-stream.js'}}};
env.window=env;
runInNewContext(readFileSync(new URL('../../os/call-stream.js',import.meta.url),'utf8'),env);
const ctx={currentTime:1,sampleRate:48000,audioWorklet:{addModule:async()=>{}},
  createGain:()=>({gain:{},connect(){},disconnect(){}})};
const tap=new env.WarmthVoiceLink.Capture(ctx,a=>delivered.push(a),assert.fail);
await tap.prepare();
tap.toggle(true);
const w={postMessage(v){if(blocked)throw Error('No port transfer');assert.ok(v.port);}};
const frame=(data={})=>{
  now+=20;
  tap.node.port.onmessage({data:{epoch:tap.epoch,end:1,score:.8,audio:'sample',ticket:tickets.at(-1),...data}});
};
const sample=()=>tap.detector(w,3);
assert.equal(sample(),null);
frame();
assert.equal(sample(),.8);
const rises=[];
tap.onConfidence=p=>rises.push(p);
frame({seq:17});
const sent=delivered.length;
const signal=(data={})=>tap.node.port.onmessage({data:{confidence:.75,epoch:tap.epoch,
  end:1,seq:17,ticket:tickets.at(-1),...data}});
signal({seq:16});
signal({end:.95});
signal({ticket:-1});
signal({epoch:0});
signal({confidence:NaN});
ctx.currentTime=1.085;
signal();
assert.deepEqual(rises,[]);
ctx.currentTime=1.09;
frame({seq:18,end:1.09});
signal();
signal({seq:18,end:1.09});
assert.deepEqual(rises,[.75]);
assert.equal(delivered.length,sent+1,"a score edge never forwards an extra PCM block");
assert.equal(sample(),.8,"the turn decision keeps its normal score clock");
frame({stalled:true,score:null});
assert.equal(tap.sensor,null);
assert.equal(sample(),undefined);
assert.equal(started,1);
now+=2000;
assert.equal(sample(),null);
assert.equal(started,2);
// Old acknowledgements cannot overwrite a new detector's input score.
frame({ticket:1});
assert.equal(sample(),null);
frame();
assert.equal(sample(),.8);
frame({stalled:true});
now+=2000;
assert.equal(sample(),undefined);
now+=2000;
assert.equal(sample(),null);
assert.equal(started,3);
for(let i=0;i<50;i++)frame();
assert.equal(tap.delay,0);
frame({stalled:true});
const n=delivered.length,old=tap.epoch;
tap.toggle(false);
now+=30000;
frame({epoch:old});
assert.equal(sample(),undefined);
assert.equal(started,3);
tap.toggle(true);
assert.equal(sample(),null);
frame({epoch:old});
assert.equal(delivered.length,n);
assert.equal(started,4);
// A browser that cannot transfer ports uses the bounded page path
// without allocating a fresh channel on every audio frame.
blocked=true;
tap.toggle(true);
assert.equal(sample(),undefined);
assert.equal(tap.unsupported,true);
now+=60000;
assert.equal(sample(),undefined);
assert.equal(started,5);
tap.close();
assert.equal(sample(),undefined);
console.log('✓ Direct VAD recovery, expiring delays, device generations, muted and unsupported inputs.');

/* WARMTH | in-call voice activity. Dedicated worker, no microphone access.
   One same-origin model, one active input, no storage or audio uploads.
   Silero VAD 6.3 weights. MIT license in vendor/silero/LICENSE.txt. */
"use strict";
let engine,input,fill=0,epoch=0,link;

async function start() {
  // Some installed shells serve WASM as octet-stream. Compile from bytes
  // instead of requiring a specific Content-Type.
  const response=await fetch(new URL("call-vad.wasm",self.location.href),{
    credentials:"omit",mode:"same-origin",redirect:"error"
  });
  if(!response.ok)throw Error();
  const {instance}=await WebAssembly.instantiate(await response.arrayBuffer(),{env:{sin:Math.sin,exp:Math.exp}});
  engine=instance.exports;
  input=new Float32Array(engine.memory.buffer,engine.init(),512);
  postMessage({ready:true});
}

function feed(samples) {
  const scale=samples.BYTES_PER_ELEMENT===2?1/32768:1;
  let score=null;
  // Every incoming message spans 20 ms. The recurrent model advances in
  // exactly 32 ms windows on a 16 kHz clock, independently of device rate.
  const step=samples.length/320;
  for(let j=0;j<320;j++) {
    const from=j*step,to=j===319?samples.length:(j+1)*step;
    let sum=0;
    for(let i=Math.floor(from);i<to;i++)
      sum+=samples[i]*(Math.min(i+1,to)-Math.max(i,from));
    input[fill++]=sum*scale/step;
    if(fill===512) {
      score=engine.score();
      if(!Number.isFinite(score)||score<0||score>1)throw Error();
      fill=0;
    }
  }
  return score;
}

function detach() {
  if(link){link.onmessage=null;link.close();}
  link=null;
}
function bind(port) {
  detach();
  link=port;
  let last=0;
  port.onmessage=({data})=>{
    if(port!==link)return;
    if(data.seq!==last+1){engine.reset();fill=0;}
    last=data.seq;
    port.postMessage({seq:last,score:feed(data.audio)});
  };
}
self.onmessage=({data})=>{
  if(!engine)return;
  if(data.reset) {
    detach();engine.reset();fill=0;epoch=data.epoch;
    postMessage({reset:true,epoch});return;
  }
  if(data.epoch!==epoch){data.port?.close();return;}
  if(data.port){bind(data.port);return;}
  if(link){detach();engine.reset();fill=0;}
  const score=feed(data.audio);
  postMessage({epoch,seq:data.seq,score});
};
start().catch(()=>{postMessage({failed:true});self.close();});

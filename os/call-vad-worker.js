/* WARMTH | in-call voice activity. Dedicated worker, no microphone access.
   Same-origin models, one active input, no storage or audio uploads.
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

// Opt-in experimental cue for a long, ambiguous Mandarin/Cantonese
// transcript. The detector never waits for this optional model to load.
// Keep spectra in this worker only. No audio, speaker ID or model logits
// leave the worker. Mute, a turn boundary or any gap clears the context.
let hint,source,target,loading=false,unavailable=false,mode=0,turn=0;
let history=[],elapsed=0,silence=0,busy=0,retryAt=0,backoff=15000;
async function prepareHint() {
  if(loading||unavailable||hint||!engine?.spectrum)return;
  loading=true;
  try {
    const response=await fetch(new URL("call-yue.wasm",self.location.href),{
      credentials:"omit",mode:"same-origin",redirect:"error"
    });
    if(!response.ok)throw Error();
    const {instance}=await WebAssembly.instantiate(await response.arrayBuffer(),{env:{log:Math.log}});
    if(!mode)return;
    hint=instance.exports;
    target=new Float32Array(hint.memory.buffer,hint.init(),516);
    source=new Float32Array(engine.memory.buffer,engine.spectrum(),516);
  } catch {disableHint();}
  finally {loading=false;}
}
function disableHint() {
  unavailable=true;hint=source=target=null;
}
function clearHint(next=0,id=0) {
  if(elapsed&&hint)hint.reset();
  history=[];elapsed=0;silence=0;turn=id;mode=next;
  if(!mode)hint=source=target=null;
  else if(!hint)prepareHint();
  // Try again only at the boundary of another authorized turn.
  if(retryAt&&performance.now()>=retryAt)retryAt=0;
}
function updateHint(score) {
  if(!hint||mode!==2||retryAt)return;
  try{
    if(score<.14){
      if(!elapsed||++silence>11)return;
    } else silence=0;
    target.set(source);hint.feed();elapsed+=4;
    if(elapsed!==256&&(elapsed<384||elapsed%96))return;
    const start=performance.now();
    const value=hint.predict();
    // Never compromise input processing for language hints on slow devices.
    if(!Number.isFinite(value))throw Error();
    // Two unrelated scheduling stalls over a long call do not amount to
    // sustained overload. Back off only when consecutive inferences lag.
    if(performance.now()-start>38) {
      if(++busy>=2) {
        busy=0;hint.reset();history=[];elapsed=0;
        retryAt=performance.now()+backoff;backoff=Math.min(120000,backoff*2);
        postMessage({epoch,turn,yue:false});return;
      }
    } else {busy=0;backoff=15000;}
    history.push(value);
    if(history.length>4)history.shift();
    if(history.length<2)return;
    const mean=history.reduce((sum,v)=>sum+v,0)/history.length;
    postMessage({epoch,turn,yue:mean>=2&&history.every(x=>x>=.5)});
  } catch {disableHint();postMessage({epoch,turn,yue:false});}
}

// Prolonged high input can make recurrent features insensitive to a much
// softer next turn. Release that state once, after 512 ms without speech.
// Keep the loaded model, message port, input sample clock and adaptive
// noise floor. A short pause never flushes a pending conversational turn.
let release=0,strongFrames=0;
function resetModel() {
  release=strongFrames=0;engine.reset();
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
      if(mode===2)updateHint(score);
      // Do not repeatedly re-arm on taps or a stationary appliance.
      strongFrames=score>=.70?Math.min(5,strongFrames+1):0;
      if(strongFrames===5||release&&score>=.14)release=16;
      else if (release) {
        release--;
        if (!release) resetModel();
      }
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
    if(data.seq!==last+1){
      resetModel();fill=0;
      if(mode===2){clearHint(mode,turn);postMessage({epoch,turn,yue:false});}
    }
    last=data.seq;
    port.postMessage({seq:last,score:feed(data.audio)});
  };
}
self.onmessage=({data})=>{
  if(!engine)return;
  if(data.reset) {
    detach();clearHint();resetModel();fill=0;epoch=data.epoch;
    postMessage({reset:true,epoch});return;
  }
  if(data.epoch!==epoch){data.port?.close();return;}
  if(Number.isInteger(data.mode)){clearHint(data.mode,data.turn);return;}
  if(data.port){bind(data.port);return;}
  if(link){detach();resetModel();fill=0;}
  const score=feed(data.audio);
  postMessage({epoch,seq:data.seq,score});
};
start().catch(()=>{postMessage({failed:true});self.close();});

/* WARMTH | in-call voice activity. Dedicated worker, no microphone access.
   Same-origin models, one active input, no storage or audio uploads.
   Silero VAD 6.3 weights. MIT license in vendor/silero/LICENSE.txt. */
"use strict";
let engine,infer,input,fill=0,epoch=0,link;

// The optional 3 KiB kernel uses the scalar module's linear memory. Keep
// one set of coefficients and recurrent state, even on a non-SIMD engine.
function scorer(module,core) {
  try {
    const [code]=WebAssembly.Module.customSections(module,"warmth.simd");
    if(code) {
      const kernel=new WebAssembly.Module(code);
      const engine=new WebAssembly.Instance(kernel,{env:{memory:core.memory,exp:Math.exp}});
      return engine.exports.score.bind(null,core.base());
    }
  }catch{ /* Non-SIMD webview or stripped optional section. */ }
  return core.score;
}

async function start() {
  // Some installed shells serve WASM as octet-stream. Compile from bytes
  // instead of requiring a specific Content-Type.
  const response=await fetch(new URL("call-vad.wasm",self.location.href),{
    credentials:"omit",mode:"same-origin",redirect:"error"
  });
  if(!response.ok)throw Error();
  const {instance,module}=await WebAssembly.instantiate(await response.arrayBuffer(),{env:{sin:Math.sin,exp:Math.exp}});
  engine=instance.exports;
  infer=scorer(module,engine);
  input=new Float32Array(engine.memory.buffer,engine.init(),512);
  postMessage({ready:true});
}

// Optional acoustic cues share Silero's FFT. Only fresh frames from this
// microphone may contribute. No audio, embeddings or logits leave this worker.
// Each pair of bits is either zero (disabled), armed, or active. Arming
// downloads model bytes only, never analyses audio.
const YUE=2, PREVIEW=8, EDGE=32;
let mode=0,turn=0;
async function loadCue(name) {
  const response=await fetch(new URL(name,self.location.href),{
    credentials:"omit",mode:"same-origin",redirect:"error"
  });
  if(!response.ok)throw Error();
  const {instance}=await WebAssembly.instantiate(await response.arrayBuffer(),{env:{log:Math.log}});
  const model=instance.exports;
  const input=new Float32Array(model.memory.buffer,model.init(),516);
  const fft=new Float32Array(engine.memory.buffer,engine.spectrum(),516);
  return {model,input,fft};
}

// Two unrelated scheduling stalls over a long call are not sustained
// overload. Retry only at a later authorized boundary, never via a timer.
class Budget {
  busy=0;retryAt=0;backoff=15000;
  reset() {
    if(this.retryAt&&performance.now()>=this.retryAt)this.retryAt=0;
  }
  late(start) {
    if(performance.now()-start<=38) {
      this.busy=0;this.backoff=15000;return false;
    }
    if(++this.busy<2)return false;
    this.busy=0;
    this.retryAt=performance.now()+this.backoff;
    this.backoff=Math.min(120000,this.backoff*2);
    return true;
  }
}

// 21 kB ending cue. Shares the VAD spectrum and runs once at a
// tentative pause. The worker can only suggest waiting, never speaking.
// Training data and calibration: tools/call-vad/edge/README.md.
let edge,opening=false,failed=false;
async function prepareEdge(){
  if(opening||failed||edge||!engine?.spectrum)return;
  opening=true;
  try{
    const result=await loadCue("call-end.wasm");
    if(mode&48)edge=result;
  }catch{failed=true;}
  finally{opening=false;}
}
function clearEdge(){
  try{edge?.model.reset();}catch{failed=true;edge=null;}
  if(!(mode&48))edge=null;
  else prepareEdge();
}
function feedEdge(){
  if(!edge)return;
  try{
    edge.input.set(edge.fft);
    edge.model.feed();
  }catch{failed=true;edge=null;}
}
function checkEdge(pause){
  if(!edge||!(mode&EDGE))return;
  try{
    const logit=edge.model.predict();
    // p(complete) <= 0.05. Abstain on intermediate values or failure.
    if(Number.isFinite(logit)&&logit<=-2.944439)
      postMessage({epoch,turn,pause,continuing:true});
  }catch{failed=true;edge=null;}
}

// Transcript corroboration for a long, ambiguous Chinese phrase.
let hint,source,target,loading=false,unavailable=false;
let history=[],elapsed=0,silence=0;
const yueBudget=new Budget();
async function prepareHint() {
  if(loading||unavailable||hint||!engine?.spectrum)return;
  loading=true;
  try {
    const {model,input,fft}=await loadCue("call-yue.wasm");
    if(!(mode&3))return;
    hint=model;target=input;source=fft;
  } catch {disableHint();}
  finally {loading=false;}
}
function disableHint() {
  unavailable=true;hint=source=target=null;
}
function clearHint(next=0,id=0) {
  if(elapsed&&hint)hint.reset();
  history=[];elapsed=0;silence=0;turn=id;mode=next;
  if(!(mode&3))hint=source=target=null;
  else if(!hint)prepareHint();
  yueBudget.reset();
  clearPreview();clearEdge();
}
function updateHint(score) {
  if(!hint||!(mode&YUE)||yueBudget.retryAt)return;
  try{
    if(score<.14){
      if(!elapsed||++silence>11)return;
    } else silence=0;
    target.set(source);hint.feed();elapsed+=4;
    if(elapsed!==256&&(elapsed<384||elapsed%96))return;
    const start=performance.now();
    const value=hint.predict();
    if(!Number.isFinite(value))throw Error();
    if(yueBudget.late(start)) {
      hint.reset();history=[];elapsed=0;
      postMessage({epoch,turn,yue:false});return;
    }
    // Several windows share a speaker but may contain pauses or a
    // borrowed word. Cap outliers and require agreement at the end.
    history.push(Math.max(-4,Math.min(4,value)));
    if(history.length>7)history.shift();
    if(history.length<2)return;
    const mean=history.reduce((sum,v)=>sum+v,0)/history.length;
    const weak=history.filter(x=>x<.5).length;
    const recent=history.at(-2)+history.at(-1);
    postMessage({epoch,turn,yue:mean>=1.8&&weak<=(history.length>=3?1:0)&&recent>.6});
  } catch {disableHint();postMessage({epoch,turn,yue:false});}
}

// This preview is never used to switch a reply. Prefer abstention, and
// never expose a ranking as calibrated language probabilities.
const codes=["zh-TW","yue-HK","ja-JP","en-US","ko-KR",""];
const previewBudget=new Budget();
let lid,fetching=false,unsupported=false,steps=0,pause=0,done=false,last=-1;
async function preparePreview() {
  if(fetching||unsupported||lid||!engine?.spectrum)return;
  fetching=true;
  try{
    const result=await loadCue("call-lid.wasm");
    if(mode&12)lid=result;
  }catch{unsupported=true;}
  finally{fetching=false;}
}
function clearPreview() {
  if(steps&&lid)lid.model.reset();
  steps=pause=0;last=-1;done=false;
  previewBudget.reset();
  if(!(mode&12))lid=null;
  else if(!lid)preparePreview();
}
function previewCode(values) {
  const peak=Math.max(...values),best=values.indexOf(peak);
  if(!codes[best]||!Number.isFinite(peak)){last=-1;return "";}
  let divisor=0;
  for(const v of values)divisor+=Math.exp(v-peak);
  const weight=1/divisor;
  const repeat=last===best;
  last=weight>=.94?best:-1;
  return weight>=.995||repeat&&weight>=.94?codes[best]:"";
}
function updatePreview(score) {
  if(!lid||done||!(mode&PREVIEW)||previewBudget.retryAt)return;
  if(score<.14){
    if(!steps||++pause>8)return;
  } else pause=0;
  try {
    const {model,input,fft}=lid;
    input.set(fft);model.feed();steps+=4;
    // First 896 ms of speech, then ~416 ms. Offset these probes from
    // the dialect model and bound work even during lengthy narration.
    if(steps<112||(steps-112)%52)return;
    const start=performance.now();
    const ptr=model.predict();
    if(!ptr)throw Error();
    const value=previewCode(new Float32Array(model.memory.buffer,ptr,6));
    const late=previewBudget.late(start);
    if(value||late||steps>=424) {
      done=true;model.reset();
      if(value&&!late)postMessage({epoch,turn,preview:value});
    }
  }catch{lid=null;unsupported=true;}
}

// Repeated short replies and long, loud turns can both suppress the next
// onset. Release recurrent state once after 384 ms of non-speech.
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
      score=infer();
      if(!Number.isFinite(score)||score<0||score>1)throw Error();
      if(mode&EDGE)feedEdge();
      if(mode&YUE)updateHint(score);
      if(mode&PREVIEW)updatePreview(score);
      // Three 32 ms windows can fit inside a short acknowledgement.
      // Only arm a future reset here. This does not admit a new turn,
      // cancel playback or shorten the semantic wait.
      strongFrames=score>=.50?Math.min(3,strongFrames+1):0;
      if(strongFrames===3||release&&score>=.14)release=12;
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
      if(mode&(YUE|PREVIEW|EDGE)){
        clearHint(mode,turn);
        if(mode&EDGE)postMessage({epoch,turn,continuing:false});
        if(mode&YUE)postMessage({epoch,turn,yue:false});
        if(mode&PREVIEW)postMessage({epoch,turn,preview:""});
      }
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
  if(Number.isInteger(data.pause)){
    if(data.turn===turn)checkEdge(data.pause);
    return;
  }
  if(data.port){bind(data.port);return;}
  if(link){detach();resetModel();fill=0;}
  const score=feed(data.audio);
  postMessage({epoch,seq:data.seq,score});
};
start().catch(()=>{postMessage({failed:true});self.close();});

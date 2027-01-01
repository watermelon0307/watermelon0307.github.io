// WARMTH | Optional on-device multilingual transcription.
// Installing the public pack is a separate gesture from selecting an engine.
// There is no remote inference or model download in the listening route.
const version="sv-20240717-ort1311";
export const cacheName="warmth-speech-"+version;
const url="https://huggingface.co/csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17/resolve/2365baeacb507f821a0c8120fcee3d484dba7a07/";
export const parts=[
  {name:"runtime",size:14848852,source:"https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/ort-wasm-simd-threaded.wasm",
    sha:"4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d"},
  {name:"tokens",size:315894,source:url+"tokens.txt",
    sha:"f449eb28dc567533d7fa59be34e2abca8784f771850c78a47fb731a31429a1dc"},
  {name:"model",size:239233841,source:url+"model.int8.onnx",
    sha:"c71f0ce00bec95b07744e116345e33d8cbbe08cef896382cf907bf4b51a2cd51"}
];
export const total=parts.reduce((n,row)=>n+row.size,0);
export const key=name=>new URL("./.pack/"+version+"/"+name,import.meta.url).href;
const speechFiles={version,cacheName,total,parts,key};
// Separate readiness, cache and inference worker. Only the signed-off
// runtime bytes may be reused, after a full length and digest check.
function classifier(version,variant,size,source,sha){
  return {
    version,variant,cacheName:"warmth-speech-"+version,
    key:name=>new URL("./.pack/"+version+"/"+name,import.meta.url).href,
    parts:[parts[0],{name:"model",size,source,sha}],total:parts[0].size+size
  };
}
export const turnFiles=classifier("turn-3.2-cpu-ort1311",{turn:true},8679182,
  "https://huggingface.co/pipecat-ai/smart-turn-v3/resolve/f766f81d3cfdf7737ac64aad813d91bbfd56bf93/smart-turn-v3.2-cpu.onnx",
  "2bb026316b14a660486a75b1733cd3fbab8c2fd0314dc9af7be49f8cca967e4f");
export const wideFiles=classifier("vox107-ecapa-int8-ort1311",{wide:true},26602386,
  "https://huggingface.co/krut42/voice-lid-ecapa-voxlingua107/resolve/f050aac33e6908a2da7a74f6dde9790b79b69673/lid-ecapa-voxlingua107.int8.onnx",
  "3f1504000353f1da5015ae0df0bdae8d1fd7064680e45a8c9cb02740d78c4fa9");
export const soundFiles=classifier("yamnet-15600-ort1311",{sound:true},16061896,
  "https://huggingface.co/bragigmbh/yamnet-onnx/resolve/7491847842ee104f8639d82e3b3d9df359bd03a9/yamnet_wave15600.onnx",
  "eeb6971b50009526c918a324b8816c83b266856830c375cb3181efbce0f727a3");
function controls(files){
  return {
    installed:()=>installed(files),
    prepare:signal=>prepare(signal,files),
    remove:()=>exclusive(()=>{pool(files).discard();return caches.delete(files.cacheName);}),
    install:(signal,progress)=>install(signal,progress,files),
    limited:()=>limited(files),
    retest:signal=>install(signal,null,files,true),
    open:(signal,failed)=>open(signal,failed,files)
  };
}
export const turnPack=controls(turnFiles),widePack=controls(wideFiles),soundPack=controls(soundFiles);
export function language(id){
  const root=String(id||"auto").replaceAll("_","-").toLowerCase();
  if(/^(?:zh-hk|zh-mo|zh-yue|yue)(?:-|$)/.test(root))return 7;
  const codes={auto:0,zh:3,cmn:3,en:4,ja:11,ko:12};
  const code=root.split("-")[0];
  return Object.hasOwn(codes,code)?codes[code]:null;
}

export async function installed(files=speechFiles){
  const {cacheName,key,parts}=files;
  if(!globalThis.caches||!globalThis.Worker||!globalThis.crypto?.subtle||!globalThis.WebAssembly)
    throw Error("pack-support");
  if(!await caches.has(cacheName))return false;
  const cache=await caches.open(cacheName);
  const keys=new Set((await cache.keys()).map(r=>r.url));
  return keys.has(key("ready"))&&parts.every(p=>keys.has(key(p.name)));
}

// At most two ORT threads on isolated desktops. Ordinary static serving,
// mobile webviews and environments with no shared memory stay single.
// Nothing here changes document headers or reloads the current app.
export function threads(env=globalThis){
  const n=env.navigator;
  if(!env.crossOriginIsolated||!env.SharedArrayBuffer||!(n?.hardwareConcurrency>=4)||
    n.deviceMemory<4||n.userAgentData?.mobile||/android|iphone|ipad|mobile/i.test(n.userAgent||""))return 1;
  try {
    const mem=new env.WebAssembly.Memory({initial:1,maximum:1,shared:true});
    return mem.buffer instanceof env.SharedArrayBuffer?2:1;
  } catch{return 1;}
}
let serial=false;
function modelWorker(variant){
  const make=()=>new Worker(new URL("./call-pack-worker.mjs",import.meta.url),{type:"module"});
  // Spoken language previews are disposable and never take a second core.
  if(variant?.wide||variant?.sound||serial||threads()===1)return make();
  let current,install=false,ready=false;
  // Nested workers can still be blocked by CSP. Only retry initialization
  // from the verified local files; never replay a microphone buffer or
  // restart a download. The controller stays bound to the abort signal.
  const link={
    postMessage(message,transfer){
      if(!ready&&(message.install||message.open)){
        install=!!(message.install||message.benchmark);
        current.postMessage({...message,parallel:true});
      }else current.postMessage(message,transfer);
    },
    terminate(){
      current?.terminate();
      current=null;
    }
  };
  function attach(worker,parallel){
    current=worker;
    worker.onmessage=e=>{
      if(current!==worker)return;
      if(parallel&&!ready&&e.data.retrySerial){
        serial=true;
        link.terminate();
        try{
          attach(make(),false);
          current.postMessage({open:true,benchmark:install,...variant});
        }catch{link.onmessage?.({data:{error:"pack-support"}});}
        return;
      }
      if(e.data.ready)ready=true;
      link.onmessage?.(e);
    };
    for(const name of ["onerror","onmessageerror"])worker[name]=e=>{
      if(current===worker)link[name]?.(e);
    };
  }
  attach(make(),true);
  return link;
}

const closed=()=>new DOMException("已取消","AbortError");
function exclusive(fn){
  return navigator.locks?.request?navigator.locks.request(cacheName,{ifAvailable:true},lock=>{
    if(!lock)throw Error("pack-busy");
    return fn();
  }):fn();
}
// At most one fresh, unused worker of each kind may warm while a call
// opens. Never return a worker to the pool after it sees audio. Session
// and owner boundaries also discard models validated by the installer.
function reservation(){
  let idle=null;
  function take(){
    const prior=idle;
    if(prior) {
      idle=null;
      clearTimeout(prior.timer);
      prior.signal?.removeEventListener("abort",discard);
      prior.worker.onmessage=prior.worker.onerror=prior.worker.onmessageerror=null;
    }
    return prior;
  }
  function discard(){take()?.worker.terminate();}
  function attach(signal){
    if(idle&&signal&&!idle.signal){
      idle.signal=signal;
      signal.addEventListener("abort",discard,{once:true});
    }
  }
  function reserve(worker,ready,signal) {
    discard();
    idle={worker,ready,timer:setTimeout(discard,60000)};
    attach(signal);
    worker.onmessage=({data:m})=>{
      if(idle?.worker!==worker)return;
      if(m.error)discard();
      else if(m.ready)idle.ready=true;
    };
    worker.onmessageerror=worker.onerror=e=>{
      e.preventDefault();
      if(idle?.worker===worker)discard();
    };
  }
  if(typeof window!=="undefined"){
    window.addEventListener("pagehide",discard);
    document.addEventListener("yw:owner-leaving",discard);
  }
  return {take,discard,reserve,attach,opening:0,get occupied(){return !!idle||this.opening>0;}};
}
const speechSlot=reservation(),turnSlot=reservation(),wideSlot=reservation(),soundSlot=reservation();
const pool=files=>files===turnFiles?turnSlot:files===wideFiles?wideSlot:files===soundFiles?soundSlot:speechSlot;
export async function prepare(signal,files=speechFiles){
  if(!signal||signal.aborted)return;
  const slot=pool(files);
  if(files.variant&&await limited(files))return;
  if(signal.aborted)return;
  if(slot.occupied)return slot.attach(signal);
  if(!await installed(files)||slot.occupied||signal.aborted)return;
  const {variant}=files;
  const worker=modelWorker(variant);
  slot.reserve(worker,false,signal);
  worker.postMessage({open:true,...variant});
}
export function remove(){
  return exclusive(()=>{speechSlot.discard();return caches.delete(cacheName);});
}

// Verify and benchmark the local copy, with no new network request.
export const retest=signal=>install(signal,null,speechFiles,true);
export async function install(signal,progress,files=speechFiles,retest=false){
  const {cacheName,key,version,total}=files;
  const {variant}=files;
  return exclusive(async()=>{
    if(retest){
      if(!await installed(files))throw Error("pack-missing");
      pool(files).discard();
    }else{
      if(await installed(files))return;
      const store=await navigator.storage?.estimate?.().catch(()=>null);
      if(store?.quota&&store.quota-(store.usage||0)<total)throw Error("pack-storage");
      if(signal.aborted)throw closed();
      await caches.delete(cacheName);
    }
    let w;
    try {
      const slow=await new Promise((resolve,reject)=>{
        let timer;
        function finish(error,slow) {
          clearTimeout(timer);
          signal.removeEventListener("abort",cancel);
          if(error)w?.terminate();
          error?reject(error):resolve(slow);
        }
        const cancel=()=>finish(closed());
        if(signal.aborted)return cancel();
        const arm=()=>{
          clearTimeout(timer);
          timer=setTimeout(()=>finish(Error("pack-timeout")),90000);
        };
        w=modelWorker(variant);
        signal.addEventListener("abort",cancel,{once:true});
        w.onerror=w.onmessageerror=e=>{e.preventDefault();finish(Error("pack-support"));};
        w.onmessage=({data:m})=>{
          if(m.error)return finish(Error(m.error));
          if(m.ready)return finish(null,m.slow===true);
          if(m.progress>=0) {arm();progress?.(m.progress,total,m.resuming===true);}
        };
        arm();
        w.postMessage(retest?{open:true,benchmark:true,...variant}:{install:true,...variant});
      });
      if(signal.aborted)throw closed();
      const cache=await caches.open(cacheName);
      await cache.put(key("ready"),new Response(version,{headers:{"X-Voice-Pace":slow?"slow":"normal"}}));
      if(signal.aborted)throw closed();
      // Announce the local cache once, without a model name, asset
      // path, transcript, microphone state or any recording.
      if(!retest)try{navigator.serviceWorker?.controller?.postMessage({type:"yw-local-pack"});}catch{}
      // Reuse the exact instance that validated the download.
      const slot=pool(files);
      if(slot.occupied||variant&&slow)w.terminate();
      else slot.reserve(w,true);
    }catch(e){
      w?.terminate();
      if(!retest)await caches.delete(cacheName).catch(()=>{});
      throw e;
    }
  });
}

export async function limited(files=speechFiles){
  const {cacheName,key}=files;
  if(!await installed(files))return false;
  const entry=await (await caches.open(cacheName)).match(key("ready"));
  return entry?.headers.get("X-Voice-Pace")==="slow";
}

// A slow partial delays the final. Estimate cost per worker. Never persist it.
export function previewAfter(rate) {
  if(!Number.isFinite(rate)||rate<0)return 2600;
  if(rate<.18)return 940;
  if(rate<.3)return 1600;
  if(rate<.58)return 2600;
  if(rate<.94)return 3400;
  return Infinity;
}

// Resolve a unique match locally. Never send the dictionary.
export function preferTerm(result,terms,convert=t=>t){
  if(!result.choices?.length||!terms?.length)return result.text;
  const canon=t=>convert(t.normalize("NFKC").toLowerCase()).replace(/\s+/gu," ");
  const matches=(s,k)=>{
    for(let i=s.indexOf(k);i>=0;i=s.indexOf(k,i+1)){
      if(/^[a-z]/.test(k)&&/[a-z0-9]/.test(s[i-1]||""))continue;
      if(/[a-z]$/.test(k)&&/[a-z0-9]/.test(s[i+k.length]||""))continue;
      return true;
    }
    return false;
  };
  const before=canon(result.text),known=[],wanted=[];
  for(const term of terms.slice(0,12)){
    if(typeof term!=="string"||term.length>32)continue;
    const k=canon(term).trim();
    if(k.length>=2)(matches(before,k)?known:wanted).push(k);
  }
  if(!wanted.length)return result.text;
  let chosen;
  for(const s of result.choices){
    const text=canon(s);
    if(wanted.some(k=>matches(text,k))&&known.every(k=>matches(text,k))){
      if(chosen&&chosen!==s)return result.text;
      chosen=s;
    }
  }
  return chosen||result.text;
}

// An independent worker per open microphone. Kill it on mute, a revoked
// grant or a user switch, including during a synchronous WASM inference.
// The installation benchmark can coincide with thermal throttling or a busy
// tab. Recheck actual decoding speed in this worker only. Ignore very short
// clips and require a streak before changing the next utterance's cap.
export function speechPace(initial){
  let limited=!!initial,streak=0;
  return {
    get limited(){return limited;},
    update(ms,rate){
      if(ms<1200||!Number.isFinite(rate)||rate<0)return;
      if(limited?rate<.58:rate>1.55)streak++;
      else streak=0;
      if(streak>=(limited?3:2)){
        limited=!limited;streak=0;
      }
    }
  };
}

export async function open(signal,failed,files=speechFiles){
  const {cacheName,key}=files;
  const {variant}=files;
  if(signal.aborted)throw closed();
  const slot=pool(files);
  slot.opening++;
  let slow=false;
  try{
    if(!await installed(files)){
      slot.discard();
      throw Error("pack-missing");
    }
    slow=(await (await caches.open(cacheName)).match(key("ready")))?.headers.get("X-Voice-Pace")==="slow";
  }finally{slot.opening--;}
  if(signal.aborted)throw closed();
  if(variant&&slow){slot.discard();throw Error("pack-slow");}
  const pace=speechPace(slow);
  const warm=slot.take();
  const worker=warm?.worker||modelWorker(variant);
  const calls=new Map();
  let closedNow=false,counter=0,ready=false,workRate;
  let resolveWarm,rejectWarm;
  const warmed=new Promise((resolve,reject)=>{resolveWarm=resolve;rejectWarm=reject;});
  const timer=setTimeout(()=>stop(Error("pack-timeout")),60000);
  function stop(error){
    if(closedNow)return;
    closedNow=true;
    signal.removeEventListener("abort",cancel);
    clearTimeout(timer);
    worker.terminate();
    if(!ready)rejectWarm(error||closed());
    for(const task of calls.values()){
      clearTimeout(task.timer);
      task.reject(error||closed());
    }
    calls.clear();
    if(error&&ready&&!signal.aborted)failed?.(error.message);
  }
  const cancel=()=>stop();
  signal.addEventListener("abort",cancel,{once:true});
  worker.onerror=worker.onmessageerror=e=>{e.preventDefault();stop(Error("pack-support"));};
  worker.onmessage=({data:m})=>{
    if(closedNow)return;
    if(m.error)return stop(Error(m.error));
    if(m.ready) {clearTimeout(timer);ready=true;resolveWarm();return;}
    const task=calls.get(m.id);
    if(!task)return;
    calls.delete(m.id);
    clearTimeout(task.timer);
    const rate=Math.min(2,(performance.now()-task.at)/Math.max(500,task.ms));
    workRate=workRate==null?rate:.55*workRate+.45*rate;
    if(!variant)pace.update(task.ms,rate);
    if(m.result?.choices){
      const text=preferTerm(m.result,task.terms,globalThis.YWSTT?.toTW);
      if(task.review&&text===m.result.text){
        try{
          const hint=task.review(m.result);
          if(hint==="stop"||hint==="thinking")m.result.holdHint=hint;
        }catch{} // Optional hint. Keep the unmodified transcript.
      }
      m.result.text=text;
      delete m.result.choices;
    }
    task.resolve(m.result);
  };
  if(!warm)worker.postMessage({open:true,...variant});
  else if(warm.ready){clearTimeout(timer);ready=true;resolveWarm();}
  await warmed;
  return {
    close:cancel,
    get slow(){return pace.limited;},
    get previewAt(){return pace.limited?Infinity:previewAfter(workRate);},
    get busy(){return calls.size>0;},
    decode(samples,locale,terms,review){
      if(closedNow||signal.aborted)return Promise.reject(closed());
      const lang=language(locale);
      if(lang==null)return Promise.reject(Error("pack-language"));
      if(calls.size>=(variant?1:2))return Promise.reject(Error("pack-timeout"));
      const id=++counter;
      if(typeof review!=="function")review=null;
      return new Promise((resolve,reject)=>{
        const deadline=setTimeout(()=>stop(Error("pack-timeout")),variant?3500:30000);
        calls.set(id,{resolve,reject,terms,review,timer:deadline,at:performance.now(),ms:samples.length/16});
        try {worker.postMessage({id,samples,lang,personal:!!terms?.length||!!review},[samples.buffer]);}
        catch{stop(Error("pack-support"));}
      });
    }
  };
}

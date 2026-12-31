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
export function language(id){
  const root=String(id||"auto").replaceAll("_","-").toLowerCase();
  if(/^(?:zh-hk|zh-mo|zh-yue|yue)(?:-|$)/.test(root))return 7;
  const codes={auto:0,zh:3,cmn:3,en:4,ja:11,ko:12};
  const code=root.split("-")[0];
  return Object.hasOwn(codes,code)?codes[code]:null;
}

export async function installed(){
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
function modelWorker(){
  const make=()=>new Worker(new URL("./call-pack-worker.mjs",import.meta.url),{type:"module"});
  if(serial||threads()===1)return make();
  let current,install=false,ready=false;
  // Nested workers can still be blocked by CSP. Only retry initialization
  // from the verified local files; never replay a microphone buffer or
  // restart a download. The controller stays bound to the abort signal.
  const link={
    postMessage(message,transfer){
      if(!ready&&(message.install||message.open)){
        install=!!message.install;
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
          current.postMessage({open:true,benchmark:install});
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
// One verified model may wait briefly for a microphone. The idle worker
// has never received audio. A live or previously used worker cannot enter
// this slot. Closing the call, leaving the page or changing owner frees it.
let idle=null,opening=0;
function takeIdle(){
  const prior=idle;
  if(prior) {
    idle=null;
    clearTimeout(prior.timer);
    prior.signal?.removeEventListener("abort",discardIdle);
    prior.worker.onmessage=prior.worker.onerror=prior.worker.onmessageerror=null;
  }
  return prior;
}
function discardIdle(){takeIdle()?.worker.terminate();}
if(typeof window!=="undefined"){
  window.addEventListener("pagehide",discardIdle);
  document.addEventListener("yw:owner-leaving",discardIdle);
}
function reserve(worker,ready,signal){
  discardIdle();
  idle={worker,ready,signal,timer:setTimeout(discardIdle,60000)};
  signal?.addEventListener("abort",discardIdle,{once:true});
  worker.onmessage=({data:m})=>{
    if(idle?.worker!==worker)return;
    if(m.error)discardIdle();
    else if(m.ready)idle.ready=true;
  };
  worker.onmessageerror=worker.onerror=e=>{
    e.preventDefault();
    if(idle?.worker===worker)discardIdle();
  };
}
export async function prepare(signal){
  if(!signal||signal.aborted)return;
  if(idle){
    if(!idle.signal){
      idle.signal=signal;
      signal.addEventListener("abort",discardIdle,{once:true});
    }
    return;
  }
  if(opening||!await installed()||opening||idle||signal.aborted)return;
  const worker=modelWorker();
  reserve(worker,false,signal);
  worker.postMessage({open:true});
}
export function remove(){
  return exclusive(()=>{discardIdle();return caches.delete(cacheName);});
}

export async function install(signal,progress){
  return exclusive(async()=>{
    if(await installed())return;
    const store=await navigator.storage?.estimate?.().catch(()=>null);
    if(store?.quota&&store.quota-(store.usage||0)<total)throw Error("pack-storage");
    if(signal.aborted)throw closed();
    await caches.delete(cacheName);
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
        w=modelWorker();
        signal.addEventListener("abort",cancel,{once:true});
        w.onerror=w.onmessageerror=e=>{e.preventDefault();finish(Error("pack-support"));};
        w.onmessage=({data:m})=>{
          if(m.error)return finish(Error(m.error));
          if(m.ready)return finish(null,m.slow===true);
          if(m.progress>=0) {arm();progress?.(m.progress,total);}
        };
        arm();
        w.postMessage({install:true});
      });
      if(signal.aborted)throw closed();
      const cache=await caches.open(cacheName);
      await cache.put(key("ready"),new Response(version,{headers:{"X-Voice-Pace":slow?"slow":"normal"}}));
      if(signal.aborted)throw closed();
      // Reuse the exact instance that validated the download.
      if(opening||idle)w.terminate();
      else reserve(w,true);
    }catch(e){
      w?.terminate();
      await caches.delete(cacheName).catch(()=>{});
      throw e;
    }
  });
}

export async function limited(){
  if(!await installed())return false;
  const entry=await (await caches.open(cacheName)).match(key("ready"));
  return entry?.headers.get("X-Voice-Pace")==="slow";
}

// A speculative caption shares the same decoder as
// the final. An expensive partial begun just before a short utterance
// ends makes the caller wait for *both* jobs. Keep a coarse estimate
// per worker only, based on elapsed work / input duration. Do not
// persist device timing or use it to infer a personal speaking style.
export function previewAfter(rate) {
  if(!Number.isFinite(rate)||rate<0)return 2600;
  if(rate<.18)return 940;
  if(rate<.3)return 1600;
  if(rate<.58)return 2600;
  if(rate<.94)return 3400;
  return Infinity;
}

// An independent worker per open microphone. Kill it on mute, a revoked
// grant or a user switch, including during a synchronous WASM inference.
export async function open(signal,failed){
  if(signal.aborted)throw closed();
  opening++;
  let slow=false;
  try{
    if(!await installed()){
      discardIdle();
      throw Error("pack-missing");
    }
    slow=(await (await caches.open(cacheName)).match(key("ready")))?.headers.get("X-Voice-Pace")==="slow";
  }finally{opening--;}
  if(signal.aborted)throw closed();
  const warm=takeIdle();
  const worker=warm?.worker||modelWorker();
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
    task.resolve(m.result);
  };
  if(!warm)worker.postMessage({open:true});
  else if(warm.ready){clearTimeout(timer);ready=true;resolveWarm();}
  await warmed;
  return {
    close:cancel,slow,
    get previewAt(){return slow?Infinity:previewAfter(workRate);},
    get busy(){return calls.size>0;},
    decode(samples,locale){
      if(closedNow||signal.aborted)return Promise.reject(closed());
      const lang=language(locale);
      if(lang==null)return Promise.reject(Error("pack-language"));
      if(calls.size>=2)return Promise.reject(Error("pack-timeout"));
      const id=++counter;
      return new Promise((resolve,reject)=>{
        const deadline=setTimeout(()=>stop(Error("pack-timeout")),30000);
        calls.set(id,{resolve,reject,timer:deadline,at:performance.now(),ms:samples.length/16});
        try {worker.postMessage({id,samples,lang},[samples.buffer]);}
        catch{stop(Error("pack-support"));}
      });
    }
  };
}

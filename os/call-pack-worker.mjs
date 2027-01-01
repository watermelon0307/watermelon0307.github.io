// WARMTH | Local feature extraction for the explicitly installed
// FunAudioLLM / Alibaba SenseVoiceSmall CTC model (sherpa-onnx export).
// 16 kHz signed PCM -> 25 ms Hamming windows, 80 mel energies every
// 10 ms, 7 stacked frames at stride 6. No recording or speaker vectors.
const N=512,hop=160,win=400,channels=80,norm=560;
const hamming=Float64Array.from({length:win},(_,i)=>.54-.46*Math.cos(2*Math.PI*i/(win-1)));
const cos=Float64Array.from({length:N/2},(_,i)=>Math.cos(-2*Math.PI*i/N));
const sin=Float64Array.from({length:N/2},(_,i)=>Math.sin(-2*Math.PI*i/N));
const reverse=Int32Array.from({length:N},(_,i)=>{
  let n=0;
  for (let b=N;b>1;b>>=1,i>>=1) n=(n<<1)|(i&1);
  return n;
});
const mel=f=>Math.log1p(f/700);
const start=mel(20),step=(mel(8000)-start)/(channels+1);
const weights=[];
for(let k=1;k<N/2;k++){
  const pos=(mel(k*16000/N)-start)/step;
  const left=Math.floor(pos),mix=pos-left;
  if(left>0&&left<=channels)weights.push([k,left-1,1-mix]);
  if(left>=0&&left<channels)weights.push([k,left,mix]);
}

function energies(pcm,from,re,im,power,result) {
  let mean=0;
  for(let t=0;t<win;t++)mean+=pcm[from+t];
  mean/=win;
  re.fill(0);im.fill(0);
  let prev=pcm[from]-mean;
  for(let i=0;i<win;i++){
    const value=pcm[from+i]-mean;
    re[reverse[i]]=(value-.97*prev)*hamming[i];
    prev=value;
  }
  for(let half=1;half<N;half*=2){
    const span=2*half,stride=N/span;
    for(let j=0;j<N;j+=span){
      for(let p=j,k=0;p<j+half;p++,k+=stride){
        const q=p+half;
        const a=re[q]*cos[k]-im[q]*sin[k],b=re[q]*sin[k]+im[q]*cos[k];
        re[q]=re[p]-a;im[q]=im[p]-b;
        re[p]+=a;im[p]+=b;
      }
    }
  }
  for(let i=0;i<N/2;i++)power[i]=re[i]*re[i]+im[i]*im[i];
  for(let i=0;i<weights.length;i++){
    const row=weights[i];
    result[row[1]]+=row[2]*power[row[0]];
  }
  for(let i=0;i<channels;i++)result[i]=Math.log(Math.max(1.1920928955078125e-7,result[i]));
}

// Read the exported normalization vectors from the pinned model itself.
// The model checksum is checked before this narrow metadata reader runs.
export function vectors(model){
  const tail=model.subarray(-32768);
  function vector(key){
    const bytes=new TextEncoder().encode(key);
    let i=tail.findIndex((b,p)=>b===bytes[0]&&bytes.every((c,j)=>tail[p+j]===c));
    if(i<0||tail[i+=bytes.length]!==18)throw Error('metadata');
    i++;
    let size=0;
    for(let bit=0;bit<=14;bit+=7){
      const c=tail[i++];size|=(c&127)<<bit;
      if(c<128)break;
    }
    if(size<norm||size>14000||size+i>tail.length)throw Error('metadata');
    const row=Float32Array.from(new TextDecoder().decode(tail.subarray(i,i+size)).split(','),Number);
    if(row.length!==norm||!row.every(Number.isFinite))throw Error('metadata');
    return row;
  }
  return {offset:vector('neg_mean'),scale:vector('inv_stddev')};
}

export function features(pcm,{offset,scale}) {
  if(!(pcm instanceof Int16Array)||pcm.length<win||pcm.length>16000*22)throw Error('audio length');
  const n=1+Math.floor((pcm.length-win)/hop);
  const rows=Math.ceil(n/6);
  const x=new Float32Array(rows*norm),bank=new Float32Array(n*channels);
  const re=new Float64Array(N),im=new Float64Array(N),power=new Float64Array(N/2);
  for(let t=0;t<n;t++)energies(pcm,t*hop,re,im,power,bank.subarray(t*channels,(t+1)*channels));
  for(let t=0,i=0;t<rows;t++){
    for(let j=0,k=0;j<7;j++){
      const at=channels*Math.max(0,Math.min(n-1,6*t+j-3));
      for(let f=0;f<channels;f++,k++,i++)x[i]=(bank[at+f]+offset[k])*scale[k];
    }
  }
  return x;
}

export function dictionary(text){
  const tokens=text.trimEnd().split('\n').map((line,index)=>{
    const at=line.lastIndexOf(' ');
    if(at<0||Number(line.slice(at+1))!==index)throw Error('dictionary');
    return line.slice(0,at);
  });
  if(tokens.length!==25055||tokens[24888]!=='<|yue|>')throw Error('vocabulary');
  return tokens;
}

const codes={24884:'zh',24885:'en',24888:'yue',24892:'ja',24896:'ko'};
export function decode({dims,data},tokens,personal=false){
  const [batch,steps,col]=dims;
  if(batch!==1||steps<4||col!==tokens.length||steps*col!==data.length)throw Error('transcript');
  const peaks=personal?[]:null;
  let prev=0,text='',language='',languageConfidence=0,nonverbal=false;
  // A high language posterior is compatible with very weak word evidence.
  // Only on short clips, retain the strongest non-punctuation CTC frame.
  // This is a local noise gate cue, never a calibrated ASR confidence.
  let wordPeak;
  for(let row=0,i=0;row<steps;row++,i+=col){
    if(row===1)continue; // Never inspect or use the emotion output.
    let id=0;
    for(let j=1;j<col;j++)if(data[i+j]>data[i+id])id=j;
    if(row===0){
      language=codes[id]||'';
      let denom=0;
      for(let j=0;j<col;j++)denom+=Math.exp(data[i+j]-data[i+id]);
      languageConfidence=language&&denom>=1?1/denom:0;
      nonverbal=id===24992;
    }else if(row===2){
      if([24995,24997,24999,25011,25012,25013,25014].includes(id))nonverbal=true;
    }else if(row>=4){
      if(peaks?.length)peaks.at(-1).next??=id;
      if(id>2&&id<24884) {
        if(id!==prev){
          if(peaks)peaks.push({i,id,pos:text.length,prev});
          text+=tokens[id];
        }
        if(steps<=36&&/[\p{L}\p{N}]/u.test(tokens[id])) {
          let denom=0;
          for(let j=0;j<col;j++)denom+=Math.exp(data[i+j]-data[i+id]);
          if(denom>=1)wordPeak=Math.max(wordPeak??0,1/denom);
        }
      }
      prev=id;
    }
  }
  const clean=t=>t.replace(/▁/g,' ').trim();
  const result={text:clean(text),language,languageConfidence,wordPeak,nonverbal,localModel:true};
  if(!peaks||nonverbal)return result;
  // Only a near tie on a single emitting frame. A repeated CTC peak, a
  // blank, punctuation and numbers are never replaced. No insertions.
  const best=[];
  const scripts=[/\p{sc=Han}/u,/\p{sc=Latin}/u,/\p{sc=Hiragana}/u,/\p{sc=Katakana}/u,/\p{sc=Hangul}/u];
  for(const {i,id,pos,prev,next} of peaks){
    const token=tokens[id];
    if(!/^▁?\p{L}+$/u.test(token))continue;
    const script=scripts.find(re=>re.test(token));
    if(!script||next===id)continue;
    const limit=data[i+id]-1.5;
    for(let j=3;j<Math.min(col,24884);j++){
      if(!(data[i+j]>=limit)||j===id||j===prev||j===next)continue;
      const alt=tokens[j];
      if(!/^▁?\p{L}+$/u.test(alt)||alt.startsWith("▁")!==token.startsWith("▁")||
        !script.test(alt))continue;
      best.push({pos,token,alt});
      if(best.length>16)return result;
    }
  }
  result.choices=best.map(({pos,token,alt})=>
    clean(text.slice(0,pos)+alt+text.slice(pos+token.length)));
  return result;
}

export async function createModel(ort,model,words) {
  const normal=vectors(model);
  const tokens=dictionary(words);
  const session=await ort.InferenceSession.create(model,{
    executionProviders:['wasm'],graphOptimizationLevel:'all',logSeverityLevel:3,
    executionMode:'sequential',enableCpuMemArena:false,enableMemPattern:false
  });
  const id=value=>new ort.Tensor('int32',Int32Array.of(value),[1]);
  return async (pcm,lang=0,personal=false)=>{
    const bank=features(pcm,normal);
    const length=bank.length/norm;
    const {logits}=await session.run({
      x:new ort.Tensor('float32',bank,[1,length,norm]),x_length:id(length),
      language:id(lang),text_norm:id(14)
    });
    try{return decode(logits,tokens,personal);}
    finally{logits.dispose();}
  };
}

import {cacheName as speechCache,parts as speechParts,key as speechKey,turnFiles,wideFiles,soundFiles} from "./call-pack.mjs";
const speechFiles={cacheName:speechCache,parts:speechParts,key:speechKey};

// Resume at most twice in this install worker. Cache reads, model
// warmups and active calls have no resume callback or network fallback.
// Partial, unverified bytes never reach Cache Storage or the decoder.
export async function checked(response,part,notify,resume,destination){
  if(!response?.ok||!response.body)throw Error("pack-fetch");
  const bytes=destination??new Uint8Array(part.size);
  if(!(bytes instanceof Uint8Array)||bytes.byteLength!==part.size)throw Error("pack-hash");
  let n=0;
  for(let attempt=0;;attempt++){
    const start=n,reader=response.body.getReader();
    let dropped=false;
    try{
      for(;;){
        let chunk;
        try{chunk=await reader.read();}
        catch(e){
          if(!resume||e?.name==="AbortError")throw e;
          dropped=true;
          break;
        }
        if(chunk.done)break;
        const {value}=chunk;
        if(n+value.byteLength>bytes.length)throw Error("pack-hash");
        bytes.set(value,n);
        n+=value.byteLength;
        notify?.(n);
      }
    }finally{await reader.cancel().catch(()=>{});}
    if(!dropped&&n===bytes.length)break;
    if(!resume||attempt>=2||n<65536||n<=start||n>=bytes.length)
      throw Error(dropped?"pack-fetch":"pack-hash");
    response=await resume(n);
    if(response?.status!==206||!response.body||
      response.headers.get("Content-Range")!=="bytes "+n+"-"+(part.size-1)+"/"+part.size){
      await response?.body?.cancel().catch(()=>{});
      throw Error("pack-fetch");
    }
  }
  const hash=await crypto.subtle.digest("SHA-256",bytes);
  const hex=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,"0")).join("");
  if(hex!==part.sha)throw Error("pack-hash");
  return bytes;
}

// Original output order, krut42/voice-lid-ecapa-voxlingua107 f050aac3.
// Apache-2.0. See tools/call-vad/dialect/LANGUAGES.md for provenance.
export const labels=Object.freeze("ab af am ar as az ba be bg bn bo br bs ca ceb cs cy da de el en eo es et eu fa fi fo fr gl gn gu gv ha haw hi hr ht hu hy ia id is it iw ja jw ka kk km kn ko la lb ln lo lt lv mg mi mk ml mn mr ms mt my ne nl nn no oc pa pl ps pt ro ru sa sco sd si sk sl sn so sq sr su sv sw ta te tg th tk tl tr tt uk ur uz vi war yi yo zh".split(" "));
export async function createLanguageModel(ort,model){
  const session=await ort.InferenceSession.create(model,{
    executionProviders:["wasm"],executionMode:"sequential",graphOptimizationLevel:"all",
    logSeverityLevel:3,enableCpuMemArena:false,enableMemPattern:false
  });
  return async pcm=>{
    if(!(pcm instanceof Int16Array)||pcm.length<16000||pcm.length>2700*16)throw Error("pack-input");
    const values=Float32Array.from(pcm,v=>v/32768);
    const wav=new ort.Tensor("float32",values,[1,values.length]);
    let out;
    try{
      out=(await session.run({wav})).logp;
      const v=out?.data;
      if(!v||v.length!==labels.length)throw Error("pack-output");
      let best=0,mass=0;
      for(let j=0;j<v.length;j++){
        mass+=Math.exp(v[j]);
        if(v[j]>v[best])best=j;
      }
      if(!Number.isFinite(mass)||Math.abs(mass-1)>.001)throw Error("pack-output");
      // Do not retain a ranking. A second short view of the same utterance
      // can support an otherwise uncertain first candidate.
      return {code:labels[best],weight:Math.min(1,Math.exp(v[best]))};
    }finally{values.fill(0);out?.dispose();wav.dispose();}
  };
}

// Optional YAMNet (AudioSet 521 class order). Keep just one conservative
// noise flag. Do not fetch or expose acoustic embeddings, classes or scores.
export async function createSoundModel(ort,model){
  const session=await ort.InferenceSession.create(model,{
    executionProviders:["wasm"],executionMode:"sequential",graphOptimizationLevel:"all",
    logSeverityLevel:3,enableCpuMemArena:false,enableMemPattern:false
  });
  return async pcm=>{
    if(!(pcm instanceof Int16Array)||!pcm.length||pcm.length>15600)throw Error("pack-input");
    const values=new Float32Array(15600);
    for(let i=0;i<pcm.length;i++)values[i]=pcm[i]/32768;
    const waveform=new ort.Tensor("float32",values,[values.length]);
    let out;
    try{
      out=(await session.run({waveform},["scores"])).scores;
      const v=out?.data;
      if(v?.length!==521)throw Error("pack-output");
      let voice=0,sound=0;
      for(let i=0;i<v.length;i++){
        if(!(v[i]>=0&&v[i]<=1))throw Error("pack-output");
        // Speech, whispers, shouts and singing count against suppression.
        // Silence alone must never count as evidence of environmental audio.
        if(i<=12||i>=24&&i<=32)voice=Math.max(voice,v[i]);
        else if(i!==494)sound=Math.max(sound,v[i]);
      }
      return voice<.05&&sound>.30;
    }finally{values.fill(0);out?.dispose();waveform.dispose();}
  };
}

// Only the graph verified by tools/call-vad/sense/layout.py may use this ABI.
const encoderFile={
  size:54650,sha:"065ccdc458ec2f1f3c9d0fa1b99225331c985faddbb3c6375bfc1bca08cb3d33",
  model:"c71f0ce00bec95b07744e116345e33d8cbbe08cef896382cf907bf4b51a2cd51"
};

export async function stageEncoder(response,part) {
  if(part.sha!==encoderFile.model)throw Error("pack-layout");
  const binary=await checked(response,encoderFile);
  const baseline=await WebAssembly.compile(binary);
  const [dot]=WebAssembly.Module.customSections(baseline,"warmth.dot");
  const accelerated=!!dot&&WebAssembly.validate(dot);
  const compiled=accelerated?await WebAssembly.compile(dot).catch(()=>baseline):baseline;
  const {exports:e}=await WebAssembly.instantiate(compiled);
  if(e.bytes()!==part.size||e.check()!==1)throw Error("pack-layout");
  // Pack in place only after verification and the original cache write.
  const target=new Uint8Array(e.memory.buffer,e.model(),part.size);
  return async (source,progress,resume)=>{
    const bytes=await checked(source,part,progress,resume,target);
    return {bytes,prepare(words){
      const normal=vectors(bytes),tokens=dictionary(words);
      if(e.init()!==1)throw Error("pack-layout");
      const run=async(pcm,lang=0,personal=false)=>{
        if(![0,3,4,7,11,12].includes(lang))throw Error("pack-language");
        const bank=features(pcm,normal),length=bank.length/norm;
        try{
          new Float32Array(e.memory.buffer,e.input(),bank.length).set(bank);
          const ptr=e.run(length,lang);
          if(!ptr)throw Error("pack-input");
          const dims=[1,length+4,tokens.length];
          const data=new Float32Array(e.memory.buffer,ptr,dims[1]*dims[2]);
          return decode({dims,data},tokens,personal);
        }finally{
          bank.fill(0);
          e.clear();
        }
      };
      run.engine=compiled===baseline?"simd":"dot";
      return run;
    }};
  };
}

async function optionalEncoder(part) {
  if(part?.sha!==encoderFile.model)return null;
  const controller=new AbortController();
  const deadline=setTimeout(()=>controller.abort(),1800);
  try{
    const response=await fetch(new URL("./call-encoder.wasm",import.meta.url),{
      mode:"same-origin",credentials:"omit",redirect:"error",
      referrerPolicy:"no-referrer",signal:controller.signal
    });
    return await stageEncoder(response,part);
  }catch{
    // An older offline shell, missing SIMD or a stale optional asset
    // must leave the original verified runtime available.
    return null;
  }finally{clearTimeout(deadline);}
}

async function boot(install,parallel,turn,wide,sound){
  const {cacheName,key,parts}=sound?soundFiles:wide?wideFiles:turn?turnFiles:speechFiles;
  const cache=await caches.open(cacheName);
  const files={};
  let staging=turn||wide||sound?null:optionalEncoder(parts[2]),encoder=null;
  let seen=0,last=0;
  for(const part of parts){
    let response,download;
    if(install){
      if(part.name==="runtime"){
        for(const other of [speechFiles,turnFiles,wideFiles,soundFiles]){
          if(other.cacheName===cacheName)continue;
          response=await caches.match(other.key("runtime"),{cacheName:other.cacheName});
          if(response)break;
        }
      }
      if(!response){
        download=offset=>{
          if(offset)postMessage({progress:seen+offset,resuming:true});
          return fetch(part.source,{
            cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",mode:"cors",
            headers:offset?{Range:"bytes="+offset+"-"}:{}
          });
        };
        response=await download(0);
      }
    }else response=await cache.match(key(part.name));
    if(!response&&!install)throw Error("pack-missing");
    const progress=install?n=>{
      const done=seen+n;
      if(done-last>=1024*1024||n===part.size){postMessage({progress:done});last=done;}
    }:null;
    if(staging&&part.name==="model"){
      const fill=await staging;
      staging=null;
      if(fill)encoder=await fill(response,progress,download);
    }
    const bytes=encoder?.bytes??await checked(response,part,progress,download);
    if(install)await cache.put(key(part.name),new Response(bytes));
    seen+=part.size;
    files[part.name]=bytes;
  }
  if(encoder){
    try{return encoder.prepare(new TextDecoder().decode(files.tokens));}
    catch{
      // Packing mutates memory. Reopen the original before admitting audio.
      encoder=null;files.model=null;
      files.model=await checked(await cache.match(key("model")),parts[2]);
    }
  }
  // A single WASM thread works without cross-origin isolation. Both JS
  // modules are locally hosted. No CDN script or third-party frame runs.
  const {default:ort}=await import("../vendor/ort/ort.wasm.min.mjs");
  ort.env.wasm.numThreads=parallel?2:1;
  if(parallel)ort.env.wasm.initTimeout=12000;
  ort.env.wasm.proxy=false;
  ort.env.wasm.wasmBinary=files.runtime;
  ort.env.wasm.wasmPaths={mjs:new URL("../vendor/ort/ort-wasm-simd-threaded.mjs",import.meta.url).href};
  // Only a verified model counts as a candidate for single-thread retry.
  try{
    if(sound)return await createSoundModel(ort,files.model);
    if(wide){
      return await createLanguageModel(ort,files.model);
    }
    if(turn){
      const {createTurnModel}=await import("./call-turn-worker.mjs");
      return await createTurnModel(ort,files.model);
    }
    return await createModel(ort,files.model,new TextDecoder().decode(files.tokens));
  }
  catch(e){
    if(parallel)throw Error("pack-parallel");
    throw e;
  }
}

if(typeof DedicatedWorkerGlobalScope!=="undefined"&&globalThis instanceof DedicatedWorkerGlobalScope){
  let run,starting=false,active=false;
  const queue=[];
  const error=(e,install=false)=>{
    const code=e?.name==="QuotaExceededError"?"pack-storage":
      ["pack-missing","pack-hash","pack-fetch"].includes(e?.message)?e.message:
      install&&e?.name==="TypeError"?"pack-fetch":"pack-support";
    postMessage({error:code});
  };
  async function pump(){
    if(active)return;
    active=true;
    try{
      while(queue.length){
        const {id,samples,lang,personal}=queue.shift();
        try{postMessage({id,result:await run(samples,lang,personal)});}
        finally{samples.fill(0);}
      }
    }catch(e){error(e);}
    finally{active=false;}
  }
  onmessage=({data})=>{
    if(!starting&&(data?.install||data?.open)){
      starting=true;
      const install=!!data.install;
      const turn=data.turn===true,wide=data.wide===true,sound=data.sound===true;
      boot(install,data.parallel===true&&globalThis.crossOriginIsolated===true,turn,wide,sound).then(async fn=>{
        run=fn;
        let slow=false;
        if(install||data.benchmark){
          // Benchmark synthetic silence during installation, never a
          // recording. Repeat a slow cold pass to discount JIT startup.
          const sample=async()=>{
            const start=performance.now();
            await fn(new Int16Array(sound?15600:wide?26240:16000),0);
            return performance.now()-start;
          };
          const budget=sound?300:wide?720:turn?1300:1450;
          slow=(await sample())>budget&&(await sample())>budget;
        }
        postMessage({ready:true,slow,engine:fn.engine||"ort"});
      }).catch(e=>{
        if(e.message==="pack-parallel")postMessage({retrySerial:true});
        else error(e,install);
      });
    }else if(run&&Number.isSafeInteger(data.id)&&queue.length<2){
      queue.push(data);
      pump();
    }
  };
}

/* WARMTH Smart Listening. The session is the lifetime of an AI call. There
   is deliberately no background listener, recorder, identity model or
   provider in this file. The preview uses the same pure decision functions. */
(() => {
  "use strict";
  if (window.WarmthVoiceSense) return;
  const L=()=>window.WarmthPolyglot, R=()=>window.WarmthRhythm;
  const clamp=(n,min,max,f=min)=>Number.isFinite(n)?Math.max(min,Math.min(max,n)):f;
  const key="warmth.local.call.sense",metrics="warmth.local.call.pacing";
  const read=k=>{try{return JSON.parse(localStorage.getItem(k)||"null")}catch{return null}};
  const current=()=>window.YWIdn?.isCurrent?.()!==false&&window.ywLock?.writable?.()!==false;
  function write(k,data) {
    try {
      if (!current()) return false;
      if (data===null) localStorage.removeItem(k); else localStorage.setItem(k,JSON.stringify(data));
      return true;
    } catch {return false}
  }
  const controls=Object.freeze({
    semantic:["語意斷句","辨識未完成的句子和轉折"],
    prosody:["語調與尾音","參考語速、音量與音高走向"],
    patience:["智慧防搶話","本機判斷話尾，將補充內容接回同一輪"],
    address:["發言對象","略過明顯在叫別人或自言自語的片段"],
    expression:["聲音表現線索","僅參考輕重與快慢，不推斷心情"],
    nonverbal:["非語言聲音","支援時在本機偵測人聲，略過噪音與咳嗽標記"],
    background:["背景人聲過濾","依回音、發言線索與辨識標記過濾"],
    noise:["環境降噪","使用裝置支援的麥克風降噪"],
    learn:["記住說話節奏","本機保存各語言的平均節奏，不存錄音或原文"],
    detect:["自動語言偵測","逐輪分析語言與混語片段"],
    repair:["回覆修正","優先採用更正內容，減少重複"],
    adapt:["弱網路調整","視連線情況調整緩衝與接話速度"]
  });
  const defaults=Object.freeze({
    semantic:true,prosody:true,patience:true,address:true,expression:false,nonverbal:true,background:true,noise:true,
    compactVoice:true,resumeTopics:false,turnAudio:false,soundAudio:false,learn:false,detect:true,repair:true,adapt:true,sensitivity:"natural",silent:false,wake:"",
    follow:true,dialect:true,yueAudio:false,previewAudio:false,wideAudio:false,mixed:true,short:true,loans:true,preserve:true,natural:true,coach:false,
    threshold:80,listen:"",mode:"auto",target:"zh-TW",second:"en-US",third:"ja-JP",subtitle:"zh-TW",captions:"original",localCaptions:false
  });
  function sanitize(input) {
    const p={...defaults},m=input&&typeof input==="object"?input:{};
    for (const k of Object.keys(p)) if (typeof p[k]==="boolean"&&typeof m[k]==="boolean") p[k]=m[k];
    const lang=L();
    if (Object.hasOwn(lang.modes,m.mode)) p.mode=m.mode;
    for (const k of ["target","listen","second","third","subtitle"]) p[k]=lang.locale(m[k])||p[k];
    if (["fast","natural","patient"].includes(m.sensitivity)) p.sensitivity=m.sensitivity;
    if (["original","translated","both"].includes(m.captions)) p.captions=m.captions;
    p.threshold=Math.round(clamp(m.threshold,55,98,80));
    if (typeof m.wake==="string"&&/^[\p{L}\p{N}·・\s]{1,20}$/u.test(m.wake)) p.wake=m.wake.trim();
    return p;
  }
  function settings() {
    const saved=read(key);
    if (saved) return sanitize(saved);
    const p={...defaults};
    // An explicit language preference from the main settings remains in
    // effect until the caller chooses a separate policy for calls.
    try {
      const chosen=window.WarmthLanguages?.locale("reply");
      if (chosen) { p.mode="fixed"; p.target=chosen; }
      p.listen=window.WarmthLanguages?.locale("input")||"";
      if (localStorage.getItem("yw_call_wait")==="off") p.semantic=false;
      const display=localStorage.getItem("yw_call_sub");
      if (display==="zh") p.captions="translated";
      if (display==="both") p.captions="both";
    } catch {}
    return sanitize(p);
  }
  function save(input) {
    const p=sanitize(input);
    if (!p.learn&&!write(metrics,null)) return false;
    if (!write(key,p)) return false;
    notify("yw:voice-preferences",{});
    return true;
  }
  function notify(event,detail) {
    try { document.dispatchEvent(new CustomEvent(event,{detail:Object.freeze(detail)})); } catch {}
  }
  // Learning is opt-in, bounded and numerical. Never write a transcript,
  // wake phrase collected from speech, pitch trace, raw sample or person id.
  function history() {
    const out={};
    if (!current()||!read(key)?.learn) return out;
    for (const [lang,v] of Object.entries(read(metrics)||{}).slice(-12)) {
      if (!Object.hasOwn(L().catalogue,lang)||!v) continue;
      out[lang]={
        turns:Math.round(clamp(v.turns,0,999)),rate:clamp(v.rate,0,26),
        pause:clamp(v.pause,0,2000),split:clamp(v.split,0,1),
        correction:clamp(v.correction,0,1),hesitate:clamp(v.hesitate,0,1)
      };
    }
    return out;
  }
  function erase() { return write(metrics,null); }
  function remember(id,text,meta={},more={}) {
    if (!current()||!read(key)?.learn||!Object.hasOwn(L().catalogue,id)) return;
    const count=units(text),data=history(),prev=data[id]||{};
    const turns=Math.min(999,(prev.turns||0)+1);
    const avg=(old,n)=>Math.round((old==null?n:old+(n-old)/Math.min(9,turns))*1000)/1000;
    const pace=meta.voicedMs>200?clamp(count*1000/meta.voicedMs,.5,26):prev.rate;
    const dur=clamp(more.pause||meta.prosody?.pause,0,2000);
    delete data[id];
    data[id]={turns,rate:avg(prev.rate,pace||prev.rate||0),pause:avg(prev.pause,dur||prev.pause||0),
      split:avg(prev.split,+!!more.split),correction:avg(prev.correction,+!!more.correction),
      hesitate:avg(prev.hesitate,+!!more.filler)};
    if (Object.keys(data).length>12) delete data[Object.keys(data)[0]];
    write(metrics,data);
  }
  const units=t=>(String(t||"").match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]|[\p{Script=Latin}\p{M}]+|\p{N}+/gu)||[]).length;
  // Prepare only when an authorized call is actually delivering frames.
  // A missing or delayed worker must never block the acoustic fallback.
  const source=typeof document!=="undefined"&&document.currentScript?.src;
  const vadURL=source&&new URL("./call-vad-worker.js",source);
  class LocalActivity {
    constructor() {
      this.epoch=this.seq=this.ack=0;
      this.score=null;this.stalls=0;this.retryAt=0;this.delay=1000;
      this.sent=new Float64Array(6);
      this.mode=0;this.turn=0;this.pause=0;this.yue=false;this.preview="";
    }
    open() {
      if(!vadURL||!window.Worker||!window.WebAssembly||this.closed)return;
      try{
        const w=this.worker=new Worker(vadURL);
        w.onerror=e=>{e.preventDefault();this.close();};
        w.onmessageerror=()=>this.close();
        w.onmessage=({data:m})=>{
          if(w!==this.worker)return;
          if(m.failed)return this.close();
          if(m.ready) {
            this.ready=true;this.reset();return;
          }
          if(m.epoch!==this.epoch)return;
          if(m.reset){this.resetUntil=0;return;}
          if(typeof m.continuing==="boolean"){
            if(m.turn===this.turn&&(this.mode&32)&&(!m.continuing||m.pause===this.pause))
              this.continuing=m.continuing;
            return;
          }
          if(typeof m.preview==="string") {
            if((this.mode&8)&&m.turn===this.turn)this.preview=m.preview;
            return;
          }
          if(typeof m.yue==="boolean") {
            if((this.mode&2)&&m.turn===this.turn)this.yue=m.yue;
            return;
          }
          if(this.capture||this.resetUntil||m.seq<=this.ack)return;
          this.ack=m.seq;
          if(m.seq>=50){this.stalls=0;this.delay=1000;}
          if(Number.isFinite(m.score)&&this.seq-m.seq<5) {
            // Message dispatch can be delayed by page work. Freshness
            // depends on the input frame, not when its result arrived.
            this.score=m.score;this.at=this.sent[m.seq%6];
          }
        };
      } catch {this.close();}
    }
    dropEdge(){
      this.checking=this.continuing=false;
      this.pause++;
    }
    edge(quiet,voiced){
      if(!(this.mode&32)||!this.ready)return;
      if(!quiet){if(this.checking)this.dropEdge();return;}
      if(this.checking||quiet<80||quiet>160||voiced<420)return;
      this.checking=true;
      try{this.worker.postMessage({epoch:this.epoch,turn:this.turn,pause:this.pause});}
      catch{this.dropEdge();}
    }
    observe(samples,enabled,capture,mode=0) {
      if(!enabled){
        if(this.worker)this.close();
        this.closed=false;
        return null;
      }
      if(this.retryAt){
        if(performance.now()<this.retryAt)return null;
        this.retryAt=0;this.closed=false;
      }
      if(!this.worker&&!this.closed)this.open();
      if(!this.ready)return null;
      // Do not put new samples behind a reset which the worker has not
      // acknowledged yet. A wedged worker falls back to the energy gate.
      if(this.resetUntil) {
        if(performance.now()>this.resetUntil)this.cooldown();
        return null;
      }
      if(this.mode!==mode) {
        this.dropEdge();this.mode=mode;this.yue=false;this.preview="";
        try{this.worker.postMessage({epoch:this.epoch,turn:++this.turn,mode});}
        catch{this.close();return null;}
      }
      const direct=capture?.detector?.(this.worker,this.epoch);
      if(direct!==undefined){
        this.capture=capture;
        this.score=direct;
        return direct;
      }
      if(this.capture){this.reset();return null;}
      // Never accumulate more than 6 frames (120 ms) behind the audio
      // clock, even on a backgrounded or thermally constrained device.
      if(this.seq-this.ack>=6){
        this.reset();
        // A short main-thread stall can deliver a burst of frames while
        // the worker is healthy. Acknowledgement proves it can still run.
        // Only an unacknowledged reset above warrants a restart.
        this.stalls=Math.min(255,this.stalls+1);
        return null;
      }
      try {
        this.sent[++this.seq%6]=performance.now();
        this.worker.postMessage({audio:samples,epoch:this.epoch,seq:this.seq});
      } catch {this.close();return null;}
      return this.score!==null&&performance.now()-this.at<130?this.score:null;
    }
    reset() {
      this.capture?.releaseDetector();this.capture=null;
      this.dropEdge();this.yue=false;this.preview="";this.mode=0;
      this.epoch++;
      this.seq=this.ack=0;
      this.score=null;
      if(this.ready)try{
        this.resetUntil=performance.now()+500;
        this.worker.postMessage({reset:true,epoch:this.epoch});
      }catch{this.close();}
    }
    cooldown() {
      // A busy tab may recover. Only fresh, authorized microphone frames
      // can trigger a new attempt. No timer may reopen a muted input.
      this.close();
      this.retryAt=performance.now()+this.delay;
      this.delay=Math.min(30000,this.delay*2);
      this.stalls=0;
    }
    close() {
      this.capture?.releaseDetector();this.capture=null;
      this.dropEdge();this.yue=false;this.preview="";this.mode=0;
      this.retryAt=0;this.ready=false;this.closed=true;
      this.score=null;
      if(this.worker) {
        this.worker.onmessage=this.worker.onerror=this.worker.onmessageerror=null;
        this.worker.terminate();this.worker=null;
      }
    }
  }
  // Reversible overlap detection. Keep short scalar bit masks, never
  // a microphone frame. This may lower playback while the worker catches
  // up. It cannot commit audio, change the turn or cancel a response.
  class Overlap {
    constructor(){this.reset();}
    reset(){this.rms=this.shape=this.periodic=this.broad=this.lock=0;}
    push(samples,rate,probability=null,minimum=.004) {
      if(this.lock>0){this.lock--;return 0;}
      const n=samples.length,scale=samples.BYTES_PER_ELEMENT===2?1/32768:1;
      let peak=0,total=0,cross=0;
      for(let i=0;i<n;i++){
        const v=samples[i];
        peak=Math.max(peak,Math.abs(v));
        total+=v*v;
        if(i&&(v<0)!==(samples[i-1]<0))cross++;
      }
      const rms=this.rms=Math.sqrt(total/n)*scale;
      const crest=peak*scale/Math.max(rms,.00001);
      const hz=rate*cross/(2*n);
      const voiced=rms>=minimum&&hz>=45&&hz<=3500&&crest>1.54&&crest<7;
      this.shape=((this.shape<<1)|Number(voiced))&15;
      const pitched=voiced&&frame(samples,rate,probability==null).voice;
      this.periodic=((this.periodic<<1)|Number(pitched))&15;
      // Leading consonants can be unpitched and have much more high
      // frequency energy. Require a full 80 ms and a neural speech cue.
      const possible=rms>=minimum*.5&&hz>=50&&hz<7100&&crest>1.55&&crest<6.2;
      this.broad=((this.broad<<1)|Number(possible))&15;
      return this.offer(probability);
    }
    // Match a delayed speech score to the previous four 20 ms frames
    // without asking for another duck or extending the cooldown.
    get recent(){return this.lock>=36;}
    // Keep the cue until a reversible duck ends, even if the first
    // vowel was softer than the energy gate for several frames.
    get pendingVoice(){return this.lock>=29;}
    // A score may arrive before the next microphone frame. Reconsider
    // only the most recent shape, without advancing the speech clock.
    offer(probability) {
      // Raise the threshold for a faint hum without discarding frames.
      if(this.lock||probability!=null&&probability<(this.rms<.018?.60:.42))return 0;
      const p=this.periodic, two=p&(p-1);
      const leading=probability>=.68&&this.broad===15;
      const vowels=probability!=null&&(p&1)&&two;
      const burst=p&&[7,11,13,15].includes(this.shape)&&(probability!=null||two);
      if(!leading&&!vowels&&!burst)return 0;
      const ms=leading||this.shape&8?80:vowels&&(p&3)===3?40:60;
      this.reset();
      // At most one temporary duck in 800 ms of ambiguous sound.
      this.lock=40;
      return ms;
    }
  }
  // Secondary path for a quiet voice in a quiet room. Keep a scalar
  // estimate across pauses, never the samples themselves. Stay conservative
  // until we have heard a noise floor below the normal microphone gate.
  class QuietGate {
    constructor() {this.activity=new LocalActivity();this.overlap=new Overlap();this.reset();}
    reset() {
      this.turn?.clear();this.wide?.clear();this.sound?.clear();
      this.floor=.0024;this.low=this.previous=1;this.count=0;
      this.score=null;this.activity.reset();this.overlap.reset();this.cue=0;this.missing=7;
    }
    observeTurn(quiet,voiced){
      this.turn?.observe(quiet,voiced);
      this.sound?.observe(quiet,voiced);
      this.activity.edge(quiet,voiced);
    }
    finishTurn(valid){
      this.wide?.clear();
      const hint=this.turn?.finish(valid);
      const more=valid&&this.activity.continuing;
      this.activity.dropEdge();
      const cue=hint||(more?{continuing:true}:null);
      const sound=this.sound?.finish(valid);
      // The score from Smart Turn may still be in flight on its own ticket.
      return sound?Object.assign(cue||{},{sound}):cue;
    }
    release(name){
      this[name+"Owner"]?.abort();
      this[name+"Owner"]=this[name]=null;
    }
    start(name,open){
      const key=name+"Owner",owner=this[key]=new AbortController();
      import("./call-turn.mjs").then(m=>owner.signal.aborted?null:m[open](owner.signal))
        .then(input=>{if(this[key]===owner)this[name]=input;})
        .catch(()=>{}); // Missing or damaged download. No retry on every mic frame.
    }
    close(){
      this.release("turn");this.release("wide");this.release("sound");
      this.activity.close();this.score=null;
    }
    suspend(){this.close();this.activity=new LocalActivity();this.reset();}
    get yue(){return this.activity.yue===true;}
    // A brief gap between scores is not evidence of a new speaker.
    // Keep the acoustic pre-roll, but do not turn a negative result
    // into a positive one just because the worker skipped a frame.
    get pending(){return this.missing>=1&&this.missing<=6;}
    // The socket provider owns endpointing. It can use the language
    // path independently, without a second local turn detector.
    observe(samples,rate,active,playing,useModel,capture,prefs,session,local=true) {
      if(local&&prefs?.turnAudio&&prefs.semantic){
        if(!this.turnOwner)this.start("turn","open");
        this.turn?.push(samples,rate,active);
      }else if(this.turnOwner)this.release("turn");
      if(local&&useModel&&prefs?.nonverbal&&prefs.soundAudio){
        if(!this.soundOwner)this.start("sound","openSound");
        this.sound?.push(samples,rate,active);
      }else if(this.soundOwner)this.release("sound");
      const auto=useModel&&prefs?.detect!==false&&!prefs?.listen;
      const yue=auto&&prefs?.yueAudio===true&&prefs.dialect!==false;
      const preview=auto&&prefs?.previewAudio===true;
      const edge=local&&useModel&&prefs?.semantic&&prefs.prosody&&prefs.patience&&
        (!this.turn||this.turn.closed);
      const mode=((yue?1:0)|(preview?4:0)|(edge?16:0))<<(active&&!playing?1:0);
      this.score=this.activity.observe(samples,useModel,capture,mode);
      this.missing=this.score!=null?0:useModel?Math.min(7,this.missing+1):7;
      if(this.activity.preview) {
        if(mode&8)session?.acousticPreview?.(this.activity.preview);
        this.activity.preview="";
      }
      if(preview&&prefs.wideAudio){
        if(!this.wideOwner)this.start("wide","openLanguage");
        this.wide?.feed(samples,rate,active,playing,session,this.score);
      }else if(this.wideOwner)this.release("wide");
    }
    push(samples,rate,rms,active,playing=false,useModel=true,capture,prefs,session) {
      this.observe(samples,rate,active,playing,useModel,capture,prefs,session);
      this.cue=0;
      if(playing){
        if(!active)this.cue=this.overlap.push(samples,rate,this.pending?0:this.score,Math.max(.004,this.floor*2));
        else this.overlap.reset();
        return false;
      }
      this.overlap.reset();
      if(!active){
        this.low=Math.min(this.low,rms);
        if(++this.count===32) {
          this.previous=this.low;this.count=0;this.low=1;
        }
        const noise=clamp(Math.min(this.low,this.previous),.000055,.009);
        this.floor+=(noise-this.floor)*(noise<this.floor?.25:.045);
      }
      if(rms>0.012||rms<Math.max(active?.00017:.00027,this.floor*(active?1.85:3.4)))return false;
      // Adjacent-sample correlation after subsampling rejects low-level
      // hiss and taps. A nearly constant pure tone has too little crest.
      const stride=Math.max(1,Math.floor(rate/16000)),n=samples.length;
      let a=0,d=0,peak=0,last=0,z=0;
      for(let i=0;i<n;i+=stride) {
        const x=samples[i];
        peak=Math.max(peak,Math.abs(x));
        a+=x*x;d+=(x-last)*(x-last);
        if(i&&(x<0)!==(last<0))z++;
        last=x;
      }
      const h=z*rate/(n*2),crest=peak*peak*Math.ceil(n/stride);
      return h>=50&&h<3000&&d<a*(active?1.32:.9)&&crest>a*2.45&&crest<a*42;
    }
  }
  // Short-lived scalar cues from a caller-owned mono frame. Downsample
  // into a scratch buffer. No fingerprinting or speaker classification.
  function frame(samples,rate=16000,strict=false) {
    const stride=Math.max(1,Math.floor(rate/8000)),hz=rate/stride;
    const n=Math.min(Math.floor(samples.length/stride),Math.ceil(hz*.04));
    const a=new Float32Array(n),scale=samples.BYTES_PER_ELEMENT===2?1/32768:1;
    let e=0,clip=0,z=0,mean=0;
    for (let i=0;i<n;i++) {
      const x=samples[i*stride]*scale;
      a[i]=x; mean+=x; e+=x*x;
      if (Math.abs(x)>.98) clip++;
      if (i&&(x>0)!==(a[i-1]>0)) z++;
    }
    const rms=n?Math.sqrt(e/n):0;
    const f={rms,clip:n?clip/n:0,pitch:0,voice:false};
    if (rms<.00028||n<96||z/n>.36) return f;
    mean/=n;
    for(let i=0;i<n;i++) a[i]-=mean;
    let best=strict ? .51 : .46,period=0;
    const last=Math.min(Math.floor(hz/75),Math.floor(n*.68));
    for (let lag=Math.max(3,Math.floor(hz/420));lag<=last;lag++) {
      let xy=0,x2=0,y2=0;
      for (let i=lag;i<n;i++) {
        const x=a[i],y=a[i-lag];
        xy+=x*y;x2+=x*x;y2+=y*y;
      }
      // Prefer the shortest strong period instead of a sub-harmonic.
      const r=xy/Math.sqrt(x2*y2+1e-14)-lag*.00055;
      if(r>best) { best=r;period=lag; }
    }
    // A slow rumble can have its greatest correlation at the shortest
    // searched lag. In the absence of a VAD score require a real peak
    // above the correlation about half a period earlier.
    if(strict&&period) {
      const lag=Math.round(period*.55);
      let xy=0,x2=0,y2=0;
      for(let i=lag;i<n;i++){
        const x=a[i],y=a[i-lag];
        xy+=x*y;x2+=x*x;y2+=y*y;
      }
      if(xy/Math.sqrt(x2*y2+1e-14)>best-.18)return f;
    }
    if(period) { f.pitch=Math.round(hz/period); f.voice=true; }
    return f;
  }
  const median=list=>list.length?list.sort((a,b)=>a-b)[Math.floor(list.length*.5)]:0;
  function cues(frames,pause=0) {
    const good=frames.filter(f=>f.voice);
    const result={pause,voiced:good.length,observed:frames.length,
      clipping:frames.some(f=>f.clip>.025),quiet:frames.length>=4&&frames.every(f=>f.rms<.012)};
    if (good.length<3) return result;
    const trend=field=>{
      const n=Math.min(3,Math.ceil(good.length/3));
      const a=median(good.slice(0,n).map(f=>f[field])),b=median(good.slice(-n).map(f=>f[field]));
      return Math.round(clamp((b-a)/(a||1),-.7,.7)*100)/100;
    };
    return {...result,pitch:trend("pitch"),energy:trend("rms")};
  }
  function tail(frames,last=frames.length-1,pause=0) {
    const f=[];
    for(let i=Math.max(0,last-33);i<=last;i+=3) if (frames[i]) f.push(frame(frames[i]));
    return cues(f,pause);
  }

  const norm=t=>String(t||"").normalize("NFKC").trim().toLowerCase().replace(/[。，、，;：:,.!！?？؟।…～~\s]+$/u,"");
  const background=/^(?:[(\[【<*]?\s*(?:背景(?:人聲|人声|[雜杂]音|對話|聊天|音樂)|多人交[談谈]|[電电][視视](?:聲|声|播放|對白)?|影片(?:中的人物正在說話|播放|聲音|對白)?|media(?: playback)?|other speaker|background (?:speech|voices?|sound|music)|people talking|tv|music playing|テレビの音|話し声)\s*[)\]】>*]?)(?:\s*[:：].*)?$/u;
  const nonverbal=/^(?:[([【<*]?\s*(?:阿嚏|哈啾|打噴嚏|打喷嚏|[噴喷]嚏|咳+[嗽咳]*|清喉嚨|清嗓子|呼吸聲?|呼吸声|[嘆叹]氣(?:聲)?|[嘆叹]气(?:声)?|[笑風雨]聲|[笑风雨]声|打哈欠|哼唱|哼歌|[鍵键]盤聲|键盘声|敲擊聲|音樂|音乐|無法辨識|[雜杂]音|無聲|[靜静]音|cough(?:ing|s)?|sneez(?:e|es|ing)|laugh(?:ter|ing|s)?|sigh(?:s|ing)?|breath(?:e|ing)?|throat clearing|applause|silent|silence|noise|inaudible|hum(?:ming)?|typing|music|blank_audio|no speech|くしゃみ|咳払い|咳き込み|기침)\s*[)\]】>*]?)$/u;
  const back=/^(?:(?:嗯+|恩+|啊+|喔+|哦+|唔+|是[啊的呀喔嗎]?|好[喔的啊]?|對[啊呀喔的]?|对[啊呀哦的]?|沒錯|原來如此|原來係咁|係呀|按呢喔|嗯哼|哦哦|hm+|うん+|はい|ええ|なるほど|そう(?:だね|なんだ|ですね)|へえ|응|네|맞아|그렇구나|아|mm+|mm[- ]?hm+|uh[- ]?huh|yes|yup|yeah|right|i see|ok(?:ay)?|aha|oui|ah bon|ja|claro|ajá)[ ,，、.。…]*){1,4}$/u;
  const thinking=/^(?:嗯+|唔+|呃+|噢+|那[個个]|[啊咦]+|我(?:正|[還还])?在想|我思考一下|(?:嗯+|那[個个]|這個嘛|好[啦啊]?|欸|對了)?[,、 ]*(?:先?[讓让]|你?等)?我[得先要]?想(?:一想|一下下?|想)看?[喔哦]?|等我諗下|still thinking|give me a (?:moment|second)(?: to think)?|let me think for a (?:sec(?:ond)?|moment)|umm*|hmm*|uh+|well|let me think|あの[ぉー]*|え[えー]?っ?と(?:ね|あの)?|なんていうか|そのね|考え中|もう(?:少し|ちょっと)時間が必要(?:です)?|(?:もう少し|ちょっと|少し)?考え(?:させて|たい)|그러니까 말이야|뭐라고 해야 하지|그게|음+|글쎄|잠시 생각할게|euh+|ähm+|a ver)$/u;
  const fragment=/(?:想[問问說说講讲]的是|(?:我的)?意思(?:是[說说]?|不是)|比方[說说]|^(?:[該该]?怎[麼么][說说講讲]呢|就是[說说]呢|how (?:should i put (?:it|this)|do i say this)|(?:actually )?i meant|先是|我在想[說说]|這個喔|我問你喔|欸那個我想|等等我想到一個|我還有(?:一件事想說|一句|補充))|[應应][該该]是|我主要是想|然[後后]我就|原本以[為为]|跟你[說说]|我就想|想要的是|要不然我[們们]|我是在想要不要|我話都未|諗住|想問[吓下]|頭先想講|つまり|それは|言いたいのは|하고 싶은 말은|然[後后](?:呢|就(?:是)?)?|就是|我是[想說说]|我(?:今天)?[本原][來来]想[說说講讲]?|我今天想|我想[問问說说講讲]|有一[個个]|如果|(?:^|[去問问在是到])那[個个]|因[為为]|所以|比如[說说]?|比如|不過|不过|可是|但是|還有|还有|要是|[想打要準准計计]去|想要|想吃|想[買买]|[打預预]算|準備|准备|應該要|应该要|[關关][於于]|關鍵是|问题是|問題是|[還还]是那[個个]|他[說说]|[對对跟和]我[說说]|我[覺觉]得|提到|另一[個个]|剛剛[講說]|刚刚[讲说]|我諗住|仲有|我欲去|それで|だから|っていうか|けれど(?:も)?|それから|えっと|があるんだけど|と言うのは|というのは|그러니까|그리고|그래서|그런데|(?:^|\s)(?:and|so|or|but|because|if|when i|i was going to(?: say)?|first of all|it['’]s just that|let['’]s see|i was (?:about to|thinking about)|i wanted to ask you|what i (?:meant was|was trying to say is)|(?:i|we) could|the reason is|it depends on|i want to|i['’]?m trying to|i think that|the thing is|for example|what i mean is|et puis|parce que|mais|weil|aber|porque|pero|entonces))$/u;
  const reject=/^(?:算了[,， ]*)?(?:先不用(?:了|回答了?|回[覆复]了?)?|不用了|唔使[喇啦]|[別别]做了|取消(?:吧|[剛刚]才的(?:操作|指令)?)?|不要了|不用回答了|不用回[覆复]了|先不要|やめて|やっぱりいい|취소해|never mind|nevermind|cancel(?: that)?|forget it|don't do that)$/u;
  const repair=/(?:[啊欸哎哦]?不[對对]|不是[，,、 ]|不是.{1,16}[，, ]是|更正|我(?:[剛刚]剛?|刚刚|方才|剛才)?[講讲說说][錯错]|[錯错]了[,， ]|其實是|我[剛刚]?[說说講讲]反了|(?:等等|等一下|不[對对])[,、 ]*我是(?:[說说]|指)|いや[、,]|じゃなくて|違う|訂正|아니[ ,]|아니라|i meant|i mean[, ]|no,|actually,|sorry,? i meant)/u;
  const someone=/^(?:(?:欸|喂|誒|诶|hey|hi|喔)[,，、 ]*)?(?:[爸媽妈爹娘姐哥弟妹叔嬸婆爺奶兒]([爸媽妈爹娘姐哥弟妹叔嬸婆爺奶兒])?|老師|老师|同學|同学|老闆|老板|阿姨|同事|小朋友|大家|mom|mum|mother|dad|daddy|papa|guys|siri|alexa|google|お母さん|お父さん|先生|엄마|아빠)(?:[，、,!\s]|我[等就馬马]|先|ちょっと)/u;
  const self=/^(?:奇怪|咦|唉|糟糕|怪了|我的天)[,，\s]*(?:我[的]?.{1,14}(?:放[到在]?[哪那]|放[哪那]|在哪|跑[哪那]|怎麼又|忘[了哪那]|不見)|怎[麼么]又)|^我(?:的)?(?:手機|手机|鑰匙|钥匙|錢包|钱包).{0,6}(?:放[到在]?哪|跑哪|在哪).*(?:去[了啦]|去的|了呢)$|^where did i (?:put|leave) (?:my|the) |^(?:あれ|おかしい)[、 ]/u;
  const question=/(?:[對对]不[對对]|[為为][什甚][么麼]|怎[麼么].{1,4}才好|怎[麼么][開开]|有[沒没]有空|可唔可以.{1,12}|係唔係.{0,10}|嗎|吗|怎[樣样]|怎[麼么](?:[樣样辦办用]|做)|[覺觉]得呢|怎[樣样]呢|好[嘛嗎吗]|\bhow about you|にする|ですか|ますか|どう思う|どうしよう|どうかな|どうする|いいかな|でしょうか|食飽未|點[呀算]|有冇|[咩㗎]|어때|할까|나요|까요|니)$/u;
  // A complete command or a few consistent short clauses. A quote,
  // condition or new request in the same utterance keeps its meaning.
  const wait=/^(?:(?:你?(?:可不)?可以|麻煩你?|請你?|你)?先?(?:等(?:等我?|下|一[等下]|會[兒儿]?|我一下[下子]?|我(?:把(?:這段|話))?說完(?:再(?:回答?我?|說))?|一?陣先?)|[給给]我(?:[幾几兩两]|一[點点])[秒分][鐘钟]?|稍[等候](?:一下)?|暫?停(?:一下|下來|一停)?|讓我(?:把話)?說完|聽我說完?|我?(?:話?都?|都話)還沒有?說完[了咧吶呐]?|我還在說|我還有話要說|(?:別|不要)(?:再?說話?了?|插話|搶話|接話|打斷我|(?:急著?)?回[答覆]?我?)|安靜(?:一下)?)(?:好(?:不?好|嗎)|[嗎呢耶欸啊呀哦喔啦吧])?|(?:wait|h(?:old (?:on|up)|ang on))(?: a (?:bit|sec(?:ond)?|minute|moment))?|(?:just )?(?:one|a) (?:sec(?:ond)?|moment)|stop(?: talking)?|pause|let me finish(?: first)?|i(?:['’]?m| am) (?:not (?:done|finished)(?: yet)?|still (?:talking|speaking))|don['’]t (?:interrupt(?: me)?|cut me off)|(?:[ちじ]ょっと|ちょい|少し)?待って(?:ね|ください|ほしい|待って)?|まだ(?:話の途中だ?|話してる(?:んだけど)?|(?:話し)?終わってない)よ?|最後まで聞いて|ストップ|止めて|(?:잠깐|잠시)(?:만요?)?|(?:잠[깐시]만(?:요)? *)?기다려(?:요| ?줘| ?주세요)?|내 말 좀 들어 ?봐|멈춰|(?:잠깐만요? *)?아직 (?:말 )?안 끝났어(?:요)?|attends?|arrête|espera|warte|咪住|[等俾]我說埋先啦?|未說完呀?|等我諗一諗先|等一下仔|等我說完先|我?仲未說完呀?|唔好打斷我|ちょい待ち|잠시만요?|attends? (?:un peu|une seconde)|je n['’]ai pas fini|laisse-moi finir|espera (?:un momento|un segundo)|no he terminado|espere? (?:um pouco|um momento)|warte (?:mal|kurz)|ich bin noch nicht fertig|lass mich ausreden|aspetta(?: un attimo)?|non ho finito|wacht even|tunggu(?: sebentar| dulu)?|(?:chờ|đợi) một chút|รอก่อน|เดี๋ยวก่อน|انتظر(?: لحظة)?|لم أنته|(?:ज़रा )?रुको|подожди(?: минутку)?|(?:bir dakika )?bekle)$/u;
  const resume=/^(?:(?:沒事|現在|[那請])?(?:你?(?:可以)?(?:接著(?:剛才的)?說(?:下去)?|繼續(?:[說聊]|剛剛的話題)?|答我)了?|你?可以(?:說|回答|接話)了?|我?說完[了啦]|換你說?了?|你說完?|說吧)[吧啦啊喔]?|go (?:on|ahead)(?: now| then)?|resume|continue|carry on|keep going|your turn(?: now)?|i(?:['’]?m| am) (?:done|finished)|you can (?:go on|continue|keep going|talk now)|(?:どうぞ)?(?:続けて(?:ください)?|話して)|続き(?:は|お願い|を(?:話して|聞かせて))?|どうぞ|계속(?: ?말해 ?줘|해|해 ?줘|하세요)?|이제 말해도 돼|vas-y|contin[uú]a|weiter|說落去|繼續說落去|換你說矣|說完喇|你說埋啦|続けてもいいよ|話を続けて|계속해 주세요|tu peux continuer|reprends|puedes continuar|sigue hablando|pode continuar|du kannst weitersprechen|mach weiter|puoi continuare|ga (?:door|verder)|silakan lanjut|nói tiếp đi|พูดต่อได้เลย|تابع|أكمل|आगे बोलो|продолжай(?:те)?|devam et)$/u;
  const reflect=/^(?:我諗緊|予我想一下|先讓我想一想|생각 좀 할게요|let me think about it|laisse-moi réfléchir|déjame pensar|deixa eu pensar|lass mich nachdenken|fammi pensare|even denken|biar saya pikir dulu|để tôi nghĩ đã|ขอคิดก่อน|دعني أفكر|मुझे सोचने दो|дай подумать|bir düşüneyim)$/u;
  const nod=/^(?:(?:喔+|啊|嗯+)[ ,，、]*)?(?:對[啦耶]|原來是這樣[啊呀]?|這樣啊|知道了|なるほどね|got it|i get it|係[喇囉]|嘿啊|맞아요|je vois|ya veo|entendi|verstehe|capisco|inderdaad|betul|đúng rồi|อืม|صحيح|अच्छा|ага|anladım)$/u;
  // Normalize only short controls. Never modify the text of the turn.
  const forms="讲講说话还没换续继暂听让别断吗来请会这着抢刚静现";
  const variants=new RegExp("["+forms+"]","gu");
  const traditional=c=>"說說說話還沒換續繼暫聽讓別斷嗎來請會這著搶剛靜現"[forms.indexOf(c)];
  function control(body,ctx){
    if(reject.test(body))return "cancel";
    if(ctx.speaking&&!ctx.expectAnswer&&/^(?:欸?你(?:又|剛剛|刚刚)?(?:[搶抢][話话]|打[斷断]我)了|not yet(?:,? please)?)$/u.test(body))return "thinking";
    if(ctx.paused&&/^(?:好了|可以了|我[說说講讲]好了|いいよ|i(?:['’]?m| am) ready now|what were you saying)$/u.test(body))return "resume";
    const parts=body.replace(/^(?:就這樣|就这样|もういいよ|いいよ|じゃあ|えっと|no (?=wait\b))[、,\s]*/u,"")
      .replace(/^(我[說说講讲]完[了啦])(?=[換换你請请接繼继])/u,"$1,")
      .split(/[,、!。]+\s*/u);
    if(parts.length>4)return;
    let cue;
    for(const part of parts){
      let s=part.trim().replace(/^(?:好[啊啦了]?|那就?|ok(?:ay)? |please |can you |could you |うん|はい|응 |네 )/u,"").replace(/ please$/u,"");
      if(/^(?:|可以了|不好意思|[不唔][對对]|嗯+|欸+|啊+|yeah|hey|oh|no|please|ok(?:ay)?|응)$/u.test(s))continue;
      if(cue==="stop"&&thinking.test(s))continue;
      s=s.replace(/^(?:(?:[啊喔欸喂哎誒诶嗯]|不[對对]|yeah |okay |hey |oh )[.… ]*){1,2}/u,"");
      const key=s.replace(variants,traditional);
      let one=wait.test(key)?"stop":resume.test(key)?"resume":"";
      if(!one){
        // ASR can fuse two commands. Require a full match on each side.
        const pair=key.match(/^(?:等[等下]|等一下|停一下|別急|wait |hold on |待って)[啦喔]?(.+)$/u);
        if(pair&&(/^(?:我還沒說|我還有(?:一句|補充))$/u.test(pair[1])||wait.test(pair[1]))||key.endsWith("等下")&&wait.test(key.slice(0,-2)))one="stop";
      }
      if(!one||cue&&one!==cue)return;
      cue=one;
    }
    return cue;
  }
  function intent(raw,p,ctx={},meta={}) {
    const t=L()?.compactSpeech?.(raw)?.trim()??String(raw||"").trim(),s=norm(t);
    const small=s.length<100, lead=s.replace(/^(?:嗯+|唔+|欸+|呃+|あの|えっと|음+|uh+|um+)[,\s…、.]+/iu,"");
    if (!s||!/\p{L}|\p{N}/u.test(s)||meta.echo===true) return "noise";
    if (p.nonverbal&&(meta.nonverbal||small&&nonverbal.test(s))) return "noise";
    if (p.background&&(meta.background||meta.media||background.test(s))) return "background";
    const body=L()?.addressedBody?.(s,ctx.role?.name||ctx.role?.data?.name,p.wake)??s;
    const addressed=body!==s;
    if (p.address&&!addressed&&(meta.addressed===false||someone.test(s)||self.test(s))) return "other";
    const cue=small&&control(meta.localModel?body.replace(/^[ia] *(?=先[暫暂停等])/u,""):body,ctx);
    if(cue)return cue;
    // Only the interjection is uncertain. The hand-off itself must be intact.
    if(ctx.paused&&meta.localModel&&/^好[呀喇辣拉][,、 ]?[換换]你[說说講讲]了$/u.test(body))return "resume";
    if(meta.localModel&&p.semantic&&!meta.continues&&!ctx.paused&&!ctx.expectAnswer&&
       !(p.wake&&!addressed&&!ctx.engaged)&&
       (meta.holdHint==="stop"||meta.holdHint==="thinking"))return meta.holdHint;
    const asking=/[?？؟][。.!！…]*$/u.test(t)||question.test(body);
    const ack=!asking&&body.length<32&&(back.test(body)||nod.test(body));
    if(ctx.speaking&&ack&&!addressed)return "feedback";
    if (p.wake&&!addressed&&!ctx.engaged) return "other";
    // Honor direct answers to safety checks without overriding silence.
    if (ctx.expectAnswer&&!ctx.paused&&ack
      &&!ctx.speaking&&!meta.continues&&!p.silent&&!(meta.confidence<.32)) return "complete";
    // Sound can veto only an isolated turn. Strong words and direct answers win.
    const clearWord=meta.localModel===true&&s.length<=6&&meta.wordPeak>=.9&&meta.languageConfidence>=.9;
    if(p.soundAudio&&p.nonverbal&&meta.turnHint?.sound?.noise===true&&!addressed&&!clearWord&&
       !ctx.expectAnswer&&!ctx.afterQuestion&&!meta.continues&&!repair.test(s)&&
       !question.test(s)&&!/[?？؟]/.test(t))return "noise";
    // A weak guess over a breath is insufficient. Controls take priority.
    if(p.nonverbal&&!addressed&&meta.localModel&&meta.voicedMs>0&&!ctx.expectAnswer){
      const brief=meta.voicedMs<550&&!ctx.afterQuestion;
      // Keep short answers to audible questions.
      if(ack&&meta.voicedMs<800&&meta.wordPeak<(brief ? .6 : .38))return "noise";
      if(!question.test(s)&&!/[?？؟]/.test(t)){
        const blink=meta.voicedMs<380;
        if(brief&&!ctx.speaking&&meta.wordPeak<(blink ? .55 : .32)&&s.length<=4&&!meta.continues&&!repair.test(s))return "noise";
        if(blink&&meta.languageConfidence<(meta.voicedMs<300?.94:.82)&&
           !(ctx.afterQuestion&&ack&&meta.wordPeak>=.9))return "noise";
      }
    }
    if (p.semantic&&!asking&&small&&(thinking.test(lead)||reflect.test(body)||addressed&&thinking.test(body))) return "thinking";
    // Fused interjection before a complete request for thinking time.
    if(meta.localModel&&p.semantic&&!asking&&/^[你那啊嗯欸](?:(?![不別别讓让要說说])\p{sc=Han})?我想(?:一下下|想看)$/u.test(body))return "thinking";
    const correcting=p.repair&&repair.test(s);
    if (meta.continues) return "open";
    if (ctx.paused&&!addressed) {
      if(small&&/^(?:(?:我[們们])?[繼继][續续]|(?:let['’]s )?continue )/u.test(body)&&L()?.command?.(body))return "complete";
      return "held";
    }
    if (Number.isFinite(meta.confidence)&&meta.confidence>0&&meta.confidence<.32) return "unclear";
    const base=R()?.classify(t);
    if (base==="noise"||base==="resume") return base;
    if (p.semantic&&base==="stop") return "stop";
    const ask=base==="question"||asking;
    if (p.silent&&!ask&&!addressed) return "held";
    if (p.semantic) {
      if (base==="thinking"&&!asking) return "thinking";
      if(!ctx.fragment&&meta.semanticEnd!==false&&/^那然[後后]呢[。．.]?$/u.test(t))return "question";
      // ASR may add a question mark before a missing complement.
      if (asking&&meta.semanticEnd!==true&&/(?:我的意思是|^我(?:今天|明天|剛剛|本來)?想[去說说問问]|^i was going to)$/u.test(body))return "open";
      if (/(?:然[後后]呢?|然[後后]就是|就是|[對对跟和]我[說说])$/u.test(s)&&!/[?？]$/u.test(t)) return "open";
      if (base==="open"&&!ask || fragment.test(s)&&!/[?？]$/u.test(t) || meta.semanticEnd===false) return "open";
    }
    if (correcting&&!ask) return "repair";
    return ask?"question":"complete";
  }

  // Short conditions and corrections get a beat to continue.
  function lead(text){
    if(text.length>64)return false;
    const t=norm(L()?.compactSpeech?.(text)??text);
    return /^(?:不是[^,，。是]{1,6}|唔係.{1,5}|.{1,8}じゃなくて|.{1,8}아니라|not [a-z '-]{2,14})$/u.test(t)||
      /^(?:(?:如果|要是|假[如設设])[^,，。]{1,12}|if [a-z '-]{1,28})$/u.test(t)&&
      !/(?:就|那[麼么]|再|那我|然[後后]|\bthen\b)/u.test(t);
  }
  // Isolated dates and times need a similar grace period.
  function timeLead(text) {
    if (text.length>64) return false;
    const s=norm(text);
    return /^(?:在|自|從|从|西元|民國|公元)?(?:[0-9〇零一二三四五六七八九十百千兩两廿영공일이삼사오육칠팔구십백천]{1,9}[年月日號号時时點点分년월일시분]){1,5}(?:に|には|から|부터|에|에는|의)?$/u.test(s.replace(/\s+/gu,"")) ||
      /^(?:on |in )?(?:january|february|march|april|may|june|july|august|september|october|november|december) (?:\d{1,2}(?:st|nd|rd|th)?(?:,? \d{4})?|\d{4})$|^(?:at )?\d{1,2}(?::\d{2}\s*(?:[ap]\.?m)?|\s*[ap]\.?m)$/u.test(s);
  }

  // Credit VAD/ASR time. Silence alone never ends a turn.
  function decide(text,meta={},ctx={},prefs=defaults) {
    const p=prefs;
    const kind=intent(text,p,ctx,meta);
    const age=clamp(ctx.quiet??(meta.endAt?Date.now()-meta.endAt:0),0,30000);
    const waiting=["stop","thinking","open","held","cancel"].includes(kind);
    const skip=["background","other","noise","feedback"].includes(kind);
    const isQuestion=kind==="question";
    const cues=p.prosody?meta.prosody||{}:{}, personalized=p.learn?ctx.history||{}:{};
    const rising=clamp(cues.pitch,-.7,.7,0);
    const energy=clamp(cues.energy,-.7,.7,0);
    const speed=meta.voicedMs>300?units(text)*1000/meta.voicedMs:0;
    const slowing=!!(speed&&personalized.rate&&speed<personalized.rate*.7);
    const gap=clamp(personalized.pause,0,1500,0);
    const acoustic=ctx.active?0:meta.endpoint?1:clamp(.65+age/850,0,1);
    const prosody=clamp(.6-rising*(isQuestion?-.45:.64)-energy*.32+(slowing?.08:0),0,1);
    const localEnd=waiting?.03:isQuestion||kind==="resume"?.99:kind==="repair"?.82:/[。.!！]$/u.test(text)?.84:.66;
    // A prediction for a partial never overrides a hold.
    const acousticEnd=p.turnAudio&&p.semantic&&!waiting&&!skip&&!ctx.active&&!meta.continues&&
        Number.isFinite(meta.turnHint?.score)&&meta.turnHint.score>=0&&meta.turnHint.score<=1
        ?meta.turnHint.score:null;
    const transcriptEnd=p.semantic&&!waiting&&Number.isFinite(meta.semanticProbability)
      ? localEnd*.75+clamp(meta.semanticProbability,0,1)*.25:localEnd;
    const semantic=acousticEnd==null?transcriptEnd:transcriptEnd*.75+acousticEnd*.25;
    const context=kind==="resume"?1:ctx.paused||meta.continues?.08:ctx.fragment?.66:.8;
    const rhythm=clamp(.73-gap/5200-(personalized.correction||0)*.22-(personalized.split||0)*.12,0,1);
    const layers={acoustic,semantic,prosody,context,rhythm};
    const score=skip?0:waiting||ctx.active?.01:clamp(.2*acoustic+.39*semantic+.14*prosody+.16*context+.11*rhythm,0,.995);
    const policy={kind,score:Math.round(100*score),layers};
    if (skip) return {...policy,action:"ignore",wait:null};
    if (waiting || ctx.active) return {...policy,action:kind==="cancel"?"cancel":"hold",wait:null};
    if (kind==="unclear") return {...policy,action:"clarify",wait:null};
    if (kind==="resume") return {...policy,action:"reply",wait:0};
    const m=R()?.resolve(ctx.mode||"natural",text)||"natural",mode=R()?.modes[m];
    const base=isQuestion?mode?.question||65:mode?.normal||180;
    const a=p.sensitivity==="patient"?1.8:p.sensitivity==="fast"?.65:1;
    const voice=.64+clamp(ctx.pause,0,100,55)/155;
    const uncertainty=p.patience&&!isQuestion?Math.max(0,(.79-score)*650):0;
    const slow=p.patience&&!isQuestion?Math.max(gap*.5,clamp(cues.pause,0,1200)*.48,(personalized.correction||0)*370):0;
    const sustain=p.prosody&&!isQuestion&&rising>.14?135:0;
    // Taper the extra time for lists and asides over one second.
    const phrase=meta.voicedMs>0?clamp((2200-meta.voicedMs)/1000,0,1):0;
    const spacing=kind==="complete"&&p.patience&&ctx.clauses>=2&&ctx.spacing>=350
      ?Math.min(1450,ctx.spacing+320)*phrase*(m==="flash"?.7:1):0;
    // A chunk recognizer often adds a full stop to *each* slice of a
    // list. Already on the second short clause, reuse the observed
    // within-turn gap. On a single clause require a rising tail or a
    // break inside the phrase. The decoder usually consumes this budget.
    let carry=0;
    if (meta.localModel&&kind==="complete"&&p.patience&&p.semantic&&
        !ctx.speaking&&!ctx.expectAnswer&&!ctx.afterQuestion&&meta.voicedMs>0&&
        (acousticEnd==null||acousticEnd<.85)) {
      const prior=ctx.clauses>0?clamp(ctx.spacing,0,1500,0):0;
      const list=(660+prior*.8)*clamp((prior-150)/160,0,1)*clamp((2600-meta.voicedMs)/750,0,1);
      const tail=clamp(Math.max(rising/.43,energy/.28,(clamp(cues.pause,0,1000,0)-120)/220),0,1);
      const lingering=1050*tail*clamp((2300-meta.voicedMs)/820,0,1);
      const time=!ctx.clauses&&timeLead(text)?Math.min(1400,770+meta.voicedMs*.17):0;
      carry=Math.min(1650,Math.max(list,lingering,time)*(m==="flash"?.7:1)*a);
    }
    // In isolation the Japanese topic marker は can be punctuated as
    // a question by the recognizer. It is often followed by a predicate.
    // Give the speaker one beat, then allow a genuine short question.
    const topic=p.semantic&&p.patience&&meta.localModel&&meta.voicedMs>0&&meta.voicedMs<1100
      &&/^[\p{Script=Han}\p{Script=Katakana}\p{Script=Hiragana}ー々]{1,8}は$/u.test(norm(L()?.compactSpeech?.(text)??text));
    // Model hints can only lengthen a statement's grace period.
    const uncertain=p.patience&&kind==="complete"&&acousticEnd!=null&&acousticEnd<.2
      ?Math.min(1250,(910-1600*acousticEnd)*a):0;
    // All budgets start at the acoustic edge and include transcription.
    const beat=kind==="complete"&&!meta.continues&&p.semantic&&p.patience&&p.prosody&&p.nonverbal&&
      meta.turnHint?.continuing===true?Math.min(740,480*a):0;
    const bridge=!isQuestion&&p.semantic&&p.patience&&meta.semanticEnd!==true&&lead(text)?980*Math.max(.76,a):0;
    const goal=Math.round(Math.max(bridge,carry,beat,uncertain,topic?clamp(a*950,830,1390):0,ctx.patient&&!isQuestion?460:0,Math.min(1800,a*spacing),a*(base*voice+slow+uncertainty+sustain)));
    const wait=Math.round(clamp(goal-age,0,2200));
    return {...policy,action:"reply",wait};
  }

  // Optional on-device language detector. Only use a model which is
  // already available. It is called in parallel and cannot delay a reply.
  function localModel(session) {
    if (!window.LanguageDetector?.availability || !session.prefs.detect || session.simulate) return;
    Promise.resolve().then(()=>window.LanguageDetector.availability()).then(status=>{
      if(status!=="available"||session.closed||!session.prefs.detect) return;
      return window.LanguageDetector.create();
    }).then(model=>{
      if (!model) return;
      if (session.closed||!session.prefs.detect) model.destroy?.();
      else session.model=model;
    }).catch(()=>{});
  }
  // Wait until the user actually speaks. Fetch the same public asset for
  // all locales, never the transcript. An in-flight download is optional:
  // preview, commitment and ASR never wait for it or replay an older turn.
  let textEngine;
  function primeText(call){
    if(!source||call.simulate||call.model||call.closed||!call.prefs.detect||call.triedText||
       (call.prefs.listen&&call.prefs.mixed===false)||R()?.engine?.()==="pack"||
       !globalThis.crypto?.subtle||typeof WebAssembly==="undefined")return;
    call.triedText=true;
    if(!textEngine){
      const conn=globalThis.navigator?.connection;
      if(conn?.saveData||/2g/.test(conn?.effectiveType||""))return;
      textEngine=(async()=>{
        const url=new URL("./call-text.wasm",source);
        const abort=new AbortController(),timeout=setTimeout(()=>abort.abort(),6000);
        try{
          const r=await fetch(url,{mode:"same-origin",redirect:"error",credentials:"omit",referrerPolicy:"no-referrer",signal:abort.signal});
          if(!r.ok)return;
          const data=await r.arrayBuffer();
          if(data.byteLength!==153863)return;
          const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",data));
          if(Array.from(digest,n=>n.toString(16).padStart(2,"0")).join("")!==
             "03e689ea116aadc1b1d10a74c2cb05402a26a51738ee1f1b7b8938b15a13deff")return;
          const {instance}=await WebAssembly.instantiate(data,{});
          return L().textReader(instance.exports);
        } finally {clearTimeout(timeout)}
      })().catch(()=>null);
    }
    textEngine.then(reader=>{
      if(!reader)textEngine=null;
      else if(!call.closed&&call.prefs.detect&&!call.model)call.textReader=reader;
    });
  }
  function snapshot(result,router,status) {
    // Semantic text and voice features are intentionally private to this
    // call. Listeners can redraw badges using only these fields.
    return {
      speech_active:!!status.active,speech_completed:!!status.complete,
      primary_language:result?.primary||router.primary,previous_language:result?.previous||router.primary,
      language_confidence:result?.probability??null,language_score:result?.score??null,
      language_source:result?.evidence||"setting",dialect:result?.dialect||null,
      mixed_language:result?.mixed===true,language_switch:!!status.complete&&!!result?.changed,
      reply_language:router.reply,reply_mode:router.mode()==="auto"?"auto_follow":router.mode(),
      preserve_character_voice:router.prefs.preserve!==false,
      state:status.kind||"listening"
    };
  }

  class Session {
    constructor(role,options={}) {
      this.role=role;
      this.simulate=options.simulate===true;
      this.prefs=sanitize(options.prefs||settings());
      this.router=new (L().Router)(role,this.prefs);
      this.closed=false;
      this.active=false;
      this.paused=false;
      this.lastEnd=0;
      this.fragments=0;
      this.filler=false;
      this.samples=[];
      this.onChange=options.onChange;
      this.state=snapshot(null,this.router,{});
      this.sequence=0;
      this.resetHint();
      localModel(this);
    }
    configure(values=settings()) {
      if (this.closed) return;
      const p=sanitize(values);
      const prior=this.prefs.detect;
      this.prefs=p;
      if(!p.detect){this.textReader=null;this.triedText=false}
      else if(!prior&&!this.model)localModel(this);
      this.chunkCue=null;
      this.router.configure(p);
      this.resetHint();
      if (!p.detect&&this.model) { this.model.destroy?.();this.model=null; }
      if (!p.learn) this.rhythm=null;
      this.emit("reply_language.changed");
    }
    resetHint() {
      this.modelResult=null;this.lookedUp="";this.sequence++;
      this.partialAt=-Infinity;this.previewed=false;
    }
    acousticPreview(code,wide=false) {
      // A display-only cue. Do not touch conversation history, an
      // explicit language lock, the current turn's router or reply.
      const p=this.prefs;
      if(this.closed||!this.active||this.previewed||this.partialAt!==-Infinity||
         !p.previewAudio||!p.detect||p.listen||!p.nonverbal||(!p.dialect&&code==="yue-HK"))return;
      if(wide){
        if(!p.wideAudio||!/^[a-z]{2,3}$/.test(code))return;
        code=L().locale(code);
        if(!code)return;
      }else if(!["zh-TW","yue-HK","ja-JP","en-US","ko-KR"].includes(code))return;
      this.previewed=true;
      this.emit("language.detecting",{primary:code,evidence:"acoustic-preview"});
    }
    updateModel(text) {
      if(!this.prefs.detect||!this.model||text.length<6||this.lookedUp===text) return;
      const token=++this.sequence;
      this.lookedUp=text;
      this.modelResult=null;
      Promise.resolve().then(()=>{
        if (!this.closed&&token===this.sequence) return this.model?.detect(text);
      }).then(result=>{
        const top=result?.[0];
        if (!top||this.closed||token!==this.sequence||!this.prefs.detect||!L().locale(top.detectedLanguage)) return;
        this.modelResult={language:top.detectedLanguage,languageConfidence:top.confidence,localModel:true};
      }).catch(()=>{});
    }
    meta(text,meta) {
      if(meta?.language)return meta;
      if(this.lookedUp===text&&this.modelResult)return {...meta,...this.modelResult};
      return this.textReader&&this.prefs.detect?{...meta,classifier:this.textReader}:meta||{};
    }
    emit(type,d,kind,complete=false) {
      if(this.closed) return;
      this.state=snapshot(d,this.router,{kind,active:this.active,complete});
      if (!this.simulate) notify("yw:voice-detection",{type,...this.state});
      this.onChange?.(type,this.state);
    }
    start(at=Date.now()) {
      if (this.closed||this.active) return;
      this.active=true;this.startAt=at;
      primeText(this);
      this.gap=this.lastEnd?clamp(at-this.lastEnd,0,4000):0;
      this.samples=[];
      this.resetHint();
      this.emit(this.fragments?"speech.resumed":"speech.started");
      if(this.prefs.detect) this.emit("language.detecting");
    }
    pause(at=Date.now()) {
      if (this.closed||!this.active) return;
      this.active=false;
      this.lastEnd=at;
      this.emit("speech.paused");
    }
    sample(samples,rate,at=Date.now()) {
      if (this.closed||!this.active||!this.prefs.prosody||at-(this.lastSample||0)<60) return;
      this.lastSample=at;
      if(this.samples.length>=12) this.samples.shift();
      this.samples.push(frame(samples,rate));
    }
    tail(samples,last,gap) {return tail(samples,last,gap);}
    partial(text,ctx={}) {
      if (this.closed||!text) return "noise";
      const kind=intent(text,this.prefs,{role:this.role,paused:this.paused,...ctx});
      this.previewed=true;
      if (["noise","other","background","feedback"].includes(kind)) return kind;
      // Classify interruptions for every chunk, debounce the more expensive
      // language scoring and preview events. Never commit here.
      const now=Date.now();
      if (now-this.partialAt>=115) {
        this.partialAt=now;
        this.updateModel(text);
        const next=this.router.preview(text,this.meta(text,{}));
        this.emit("transcript.partial",next,kind);
        if (this.prefs.detect) this.emit(next.uncertain?"language.uncertain":"language.detected",next,kind);
      }
      return kind;
    }
    plan(text,meta={},ctx={}) {
      if (this.closed) return {kind:"noise",action:"ignore",wait:null};
      this.previewed=true;
      const d=this.router.preview(text,this.meta(text,meta));
      const info=meta.prosody||!this.samples.length?meta:{...meta,prosody:cues(this.samples)};
      const h=this.prefs.learn&&!this.simulate?history()[d.primary]:null;
      const rhythm=this.currentGaps;
      const gap=Number.isFinite(info.startAt)&&rhythm?info.startAt-rhythm.end:0;
      const spacing=gap>=0&&gap<1800?Math.max(rhythm?.spacing||0,gap):0;
      const v=decide(text,info,{role:this.role,paused:this.paused,fragment:this.fragments>0,history:h,
        clauses:rhythm?.count||0,spacing,...ctx},this.prefs);
      if(v.action==="ignore") {
        this.emit("speech.paused",null,v.kind);
        return v;
      }
      // Ephemeral to an uncommitted turn. Silence, noise and excluded
      // speakers do not count. No learning or persistent history here.
      if(Number.isFinite(info.startAt)&&Number.isFinite(info.endAt)&&info.startAt<info.endAt&&
         (v.action==="reply"||v.kind==="open"||v.kind==="held")) {
        this.currentGaps={count:(rhythm?.count||0)+1,spacing,end:info.endAt};
      } else if(["stop","cancel","thinking","resume"].includes(v.kind))this.currentGaps=null;
      this.emit("transcript.final",d,v.kind);
      if (v.kind==="stop") { this.paused=true;this.corrected=!!ctx.speaking; }
      if (v.kind==="cancel"||v.kind==="resume"||v.action==="reply") this.paused=false;
      if(v.kind==="thinking") this.filler=true;
      if (["open","held"].includes(v.kind)) this.fragments++;
      if (v.kind==="repair") this.corrected=true;
      if (ctx.speaking&&v.action!=="clarify") this.interrupt(v.kind);
      // Some recorders cut a turn across multiple ASR results. One short
      // tail must not replace a well-supported acoustic language for the
      // whole turn, particularly when Cantonese is transcribed as Hanzi.
      if(info.localModel&&info.language&&info.languageConfidence>=.9&&info.voicedMs>=1400&&
          (v.action==="reply"||v.kind==="open"||v.kind==="held")&&
          (!this.chunkCue||info.voicedMs>=this.chunkCue.ms)) {
        this.chunkCue={language:info.language,prob:info.languageConfidence,ms:info.voicedMs};
      }
      if (v.action==="reply") {
        this.pending=info;
        this.updateModel(text);
      }
      return v;
    }
    commit(text,meta={},typed=false) {
      if (this.closed) return;
      const info=typed?{}:{...this.pending,...meta};
      const cue=this.chunkCue;
      if(!typed&&cue&&info.localModel&&cue.ms>2*info.voicedMs&&info.voicedMs<=1600&&
          (cue.language===info.language||info.languageConfidence<.9||info.voicedMs<700)) {
        info.language=cue.language;
        info.languageConfidence=cue.prob;
      }else if(!typed&&cue&&info.localModel&&cue.language===info.language&&cue.ms>info.voicedMs&&
               info.voicedMs>0&&cue.prob>info.languageConfidence) {
        // Two agreeing sections of one utterance. A quieter final
        // clause contributes in proportion to its length, not 100%.
        info.languageConfidence=(cue.prob*cue.ms+info.languageConfidence*info.voicedMs)/(cue.ms+info.voicedMs);
      }
      const d=this.router.commit(text,this.meta(text,info));
      this.lastInfo=info;
      if (this.prefs.detect) {
        this.emit(d.uncertain?"language.uncertain":"language.detected",d);
        if (d.mixed) this.emit("mixed_language.detected",d);
        if (d.dialect&&!d.uncertain) this.emit("dialect.detected",d);
        if (d.changed) this.emit("language.changed",d);
      }
      if (!this.simulate&&!typed&&this.prefs.learn&&!d.uncertain) {
        remember(d.primary,text,info,{
          split:this.fragments>0,pause:this.fragments&&this.gap<2000?this.gap:0,
          correction:this.corrected,filler:this.filler
        });
      }
      this.clear();
      if (d.replyChanged) this.emit("reply_language.changed",d);
      this.emit("speech.completed",d,"complete",true);
      return d;
    }
    interrupt(kind) { this.emit("speech.interrupted",null,kind); }
    clear() {
      this.paused=false;this.corrected=false;this.fragments=0;this.filler=false;
      this.pending=this.chunkCue=this.currentGaps=null;this.samples=[];this.resetHint();
    }
    policy(role=this.role) {
      const policy=this.router.policy(role);
      policy.compactVoice=this.prefs.compactVoice;
      if (this.prefs.expression) {
        const p=this.lastInfo?.prosody;
        if (p?.energy>.33||p?.energy<-.42) policy.prompt+=" 尾音"+(p.energy>0?"稍強":"稍輕")+"，可配合說話節奏，勿推斷情緒。";
      }
      return policy;
    }
    listening(local) { return this.router.listening(local); }
    close() {
      this.closed=true;this.clear();
      this.router.close();
      this.model?.destroy?.();this.model=null;
      this.role=this.lastInfo=this.textReader=this.onChange=null;
    }
  }
  window.WarmthVoiceSense=Object.freeze({Session,QuietGate,Overlap,controls,defaults,settings,sanitize,save,erase,history,
    intent,decide,frame,cues,tail});
})();

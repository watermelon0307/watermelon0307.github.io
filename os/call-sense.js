/* WARMTH Smart Listening. Per-call and preview policy only. No capture or identity model. */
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
    // Main language preference applies until a call-specific override.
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
  // Opt-in learning stores only bounded numbers. No text, identity or audio.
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
  // Start on authorized frames. Never block the acoustic fallback.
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
            // Date each score by its input frame, even after delayed delivery.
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
      // Use the energy gate until the worker acknowledges reset.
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
      // Bound the queue to 6 frames (120 ms) on the audio clock.
      if(this.seq-this.ack>=6){
        this.reset();
        // Input may burst after a main-thread stall. Restart only on a missed reset ACK.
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
      // Retry only on fresh authorized frames. A timer must never unmute.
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
  // Scalar masks only. This reversible duck cannot commit, cancel or switch turns.
  class Overlap {
    constructor(){this.reset();}
    reset(){this.rms=this.shape=this.periodic=this.broad=this.lock=this.low=this.dipped=0;}
    push(samples,rate,probability=null,minimum=.004) {
      if(this.lock>0){this.lock--;return 0;}
      if(this.dipped>0)this.dipped--;
      const n=samples.length,scale=samples.BYTES_PER_ELEMENT===2?1/32768:1;
      const edge=minimum*.15/scale;
      let peak=0,total=0,cross=0,occupied=0;
      for(let i=0;i<n;i++){
        const v=samples[i],abs=Math.abs(v);
        peak=Math.max(peak,abs);
        occupied+=Number(abs>edge);
        total+=v*v;
        if(i&&(v<0)!==(samples[i-1]<0))cross++;
      }
      // A row of sparse clicks need not take the floor even if a late
      // high speech score coincides with the last click.
      const dense=occupied>=n*.2;
      const rms=this.rms=Math.sqrt(total/n)*scale;
      const crest=peak*scale/Math.max(rms,.00001);
      const hz=rate*cross/(2*n);
      const voiced=dense&&rms>=minimum&&hz>=45&&hz<=3500&&crest>1.54&&crest<7;
      this.shape=((this.shape<<1)|Number(voiced))&15;
      const pitched=voiced&&frame(samples,rate,probability==null).voice;
      this.periodic=((this.periodic<<1)|Number(pitched))&15;
      // Unpitched consonants need 80 ms and a neural speech cue.
      const possible=dense&&rms>=minimum*.5&&hz>=50&&hz<7100&&crest>1.55&&crest<6.2;
      this.broad=((this.broad<<1)|Number(possible))&15;
      const faint=dense&&rms>=minimum*.30&&rms<.018&&hz>=60&&hz<=6100&&crest>1.60&&crest<6;
      this.low=((this.low<<1)|Number(faint))&15;
      return this.offer(probability);
    }
    // Match late scores to four 20 ms frames without retriggering or extending cooldown.
    get recent(){return this.lock>=36;}
    // Latch through this duck, even for a quiet first vowel.
    get pendingVoice(){return this.lock>=29;}
    // A late score can recheck the last frame without advancing the clock.
    offer(probability) {
      // Raise the threshold for a faint hum without discarding frames.
      if(this.lock||probability!=null&&probability<(this.rms<.018?.60:.42))return 0;
      const p=this.periodic, two=p&(p-1);
      const leading=probability>=.68&&this.broad===15;
      const vowels=probability!=null&&(p&1)&&two;
      const burst=p&&[7,11,13,15].includes(this.shape)&&(probability!=null||two);
      if(!leading&&!vowels&&!burst){
        // Let a quiet onset through only for a reversible dip. Three
        // speech-shaped frames, one above half the ordinary floor,
        // plus a strong local VAD. Never credit endpoint evidence here.
        // Even a clock tick can score high. Allow less than the full
        // playback threshold only when the voice reaches ordinary level.
        const threshold=(this.shape&1) ? .80 : .90;
        if(this.dipped||!(probability>=threshold)||!(this.low&this.broad)||
            ![7,11,13,15].includes(this.low))return 0;
        this.dipped=40;
        return this.low&8?80:60;
      }
      const ms=leading||this.shape&8?80:vowels&&(p&3)===3?40:60;
      this.reset();
      // Cool down the ordinary path for 800 ms. A previous faint cue
      // cannot suppress a later confirmed cue. Players ignore duplicates
      // while a temporary dip is already in progress.
      this.lock=40;
      return ms;
    }
  }
  // Use the quiet path only below the normal noise floor. Keep scalars across pauses.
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
    // Missing scores preserve acoustic pre-roll, never override a negative result.
    get pending(){return this.missing>=1&&this.missing<=6;}
    // Socket owns endpointing and can still use local language detection.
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
      // Correlation rejects hiss and taps. Low crest rejects a pure tone.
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
  // Ephemeral mono cues only, no fingerprinting or speaker classification.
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
    // Reject rumble at half the peak lag.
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
  const fragment=/(?:想(?:[跟和對对]你)?[問问說说講讲]的是|(?:我的)?意思(?:是[說说]?|不是)|比方[說说]|^(?:[該该]?怎[麼么][說说講讲]呢|就是[說说]呢|how (?:should i put (?:it|this)|do i say this)|(?:actually )?i meant|先是|我在想[說说]|這個喔|我問你喔|欸那個我想|等等我想到一個|我還有(?:一件事想說|一句|補充))|[應应][該该]是|我主要是想|然[後后]我就|原本以[為为]|跟你[說说]|我就想|想要的是|要不然我[們们]|我是在想要不要|我話都未|諗住|想問[吓下]|頭先想講|つまり|それは|言いたいのは|하고 싶은 말은|然[後后](?:呢|就(?:是)?)?|就是|我是[想說说]|我(?:今天)?[本原][來来]想[說说講讲]?|我今天想|我想[問问說说講讲]|有一[個个]|如果|(?:^|[去問问在是到])那[個个]|因[為为]|所以|比如[說说]?|比如|不過|不过|可是|但是|還有|还有|要是|[想打要準准計计]去|想要|想吃|想[買买]|[打預预]算|準備|准备|應該要|应该要|[關关][於于]|關鍵是|问题是|問題是|[還还]是那[個个]|他[說说]|[對对跟和]我[說说]|我[覺觉]得|提到|另一[個个]|剛剛[講說]|刚刚[讲说]|我諗住|仲有|我欲去|それで|だから|っていうか|けれど(?:も)?|それから|えっと|があるんだけど|と言うのは|というのは|그러니까|그리고|그래서|그런데|(?:^|\s)(?:and|so|or|but|because|if|when i|i was going to(?: say)?|first of all|it['’]s just that|let['’]s see|i was (?:about to|thinking about)|i wanted to ask you|what i (?:meant was|was trying to say is)|(?:i|we) could|the reason is|it depends on|i want to|i['’]?m trying to|i think that|the thing is|for example|what i mean is|et puis|parce que|mais|weil|aber|porque|pero|entonces))$/u;
  const reject=/^(?:算了[,， ]*)?(?:先不用(?:了|回答了?|回[覆复]了?)?|不用了|唔使[喇啦]|[別别]做了|取消(?:吧|[剛刚]才的(?:操作|指令)?)?|不要了|不用回答了|不用回[覆复]了|先不要|やめて|やっぱりいい|취소해|never mind|nevermind|cancel(?: that)?|forget it|don't do that)$/u;
  const repair=/(?:[啊欸哎哦]?不[對对]|不是[，,、 ]|不是.{1,16}[，, ]是|更正|我(?:[剛刚]剛?|刚刚|方才|剛才)?[講讲說说][錯错]|[錯错]了[,， ]|其實是|我[剛刚]?[說说講讲]反了|(?:等等|等一下|不[對对])[,、 ]*我是(?:[說说]|指)|いや[、,]|じゃなくて|違う|訂正|아니[ ,]|아니라|i meant|i mean[, ]|no,|actually,|sorry,? i meant)/u;
  const someone=/^(?:(?:欸|喂|誒|诶|hey|hi|喔)[,，、 ]*)?(?:[爸媽妈爹娘姐哥弟妹叔嬸婆爺奶兒]([爸媽妈爹娘姐哥弟妹叔嬸婆爺奶兒])?|老師|老师|同學|同学|老闆|老板|阿姨|同事|小朋友|大家|mom|mum|mother|dad|daddy|papa|guys|siri|alexa|google|お母さん|お父さん|先生|엄마|아빠)(?:[，、,!\s]|我[等就馬马]|先|ちょっと)/u;
  const self=/^(?:奇怪|咦|唉|糟糕|怪了|我的天)[,，\s]*(?:我[的]?.{1,14}(?:放[到在]?[哪那]|放[哪那]|在哪|跑[哪那]|怎麼又|忘[了哪那]|不見)|怎[麼么]又)|^我(?:的)?(?:手機|手机|鑰匙|钥匙|錢包|钱包).{0,6}(?:放[到在]?哪|跑哪|在哪).*(?:去[了啦]|去的|了呢)$|^where did i (?:put|leave) (?:my|the) |^(?:あれ|おかしい)[、 ]/u;
  const question=/(?:[對对]不[對对]|[為为][什甚][么麼]|怎[麼么].{1,4}才好|怎[麼么][開开]|有[沒没]有空|可唔可以.{1,12}|係唔係.{0,10}|嗎|吗|怎[樣样]|怎[麼么](?:[樣样辦办用]|做)|[覺觉]得呢|怎[樣样]呢|好[嘛嗎吗]|\bhow about you|にする|ですか|ますか|どう思う|どうしよう|どうかな|どうする|いいかな|でしょうか|食飽未|點[呀算]|有冇|[咩㗎]|어때|할까|나요|까요|니)$/u;
  // Require full commands, respecting quotes and conditions.
  const wait=/^(?:(?:你?(?:可不)?可以|(?:麻煩|拜託|請)你?|你)?先?(?:等(?:等我?|下|一[等下]下?了?|會[兒儿]?|我一下[下子]?|我(?:把(?:這段|話))?說完(?:再(?:回答?我?|說))?|一?陣先?)|[給给]我(?:[幾几兩两]|一[點点])[秒分][鐘钟]?|稍[等候](?:一下)?|暫?停(?:一下|下來|一停)?|(?:(?:讓|聽)我先?(?:把(?:話|這(?:句|段|件事|段話)))?說完|聽我說)|我?(?:話?都?|都話)還沒有?說完[了咧吶呐]?|我還在說話?|我(?:這邊)?還(?:有(?:話要說|一句)|要補充)|(?:別|不要)(?:急著?)?(?:再?說話?了?|插[話嘴]|搶話|接話|打斷我|回[答覆]?我?)|安靜(?:一下)?)(?:好(?:不?好|嗎)|[嗎呢耶欸啊呀哦喔啦吧])?|(?:wait|h(?:old (?:on|up)|ang on))(?: a (?:bit|sec(?:ond)?|minute|moment))?|(?:just )?(?:one|a) (?:sec(?:ond)?|moment)|stop(?: talking)?|pause|let me finish(?: first)?|i(?:['’]?m| am) (?:not (?:done|finished)(?: yet)?|still (?:talking|speaking))|don['’]t (?:interrupt(?: me)?|cut me off)|(?:[ちじ]ょっと|ちょい|少し)?待って(?:ね|ください|ほしい|待って)?|まだ(?:話の途中だ?|話してる(?:んだけど)?|(?:話し)?終わってない)よ?|最後まで聞いて|ストップ|止めて|(?:잠깐|잠시)(?:만요?)?|(?:잠[깐시]만(?:요)? *)?기다려(?:요| ?줘| ?주세요)?|내 말 좀 들어 ?봐|멈춰|(?:잠깐만요? *)?아직 (?:말 )?안 끝났어(?:요)?|attends?|arrête|espera|warte|咪住|[等俾]我說埋先啦?|未說完呀?|等我諗一諗先|等一下仔|等我說完先|我?仲未說完呀?|唔好打斷我|ちょい待ち|잠시만요?|attends? (?:un peu|une seconde)|je n['’]ai pas fini|laisse-moi finir|espera (?:un momento|un segundo)|no he terminado|espere? (?:um pouco|um momento)|warte (?:mal|kurz)|ich bin noch nicht fertig|lass mich ausreden|aspetta(?: un attimo)?|non ho finito|wacht even|tunggu(?: sebentar| dulu)?|(?:chờ|đợi) một chút|รอก่อน|เดี๋ยวก่อน|انتظر(?: لحظة)?|لم أنته|(?:ज़रा )?रुको|подожди(?: минутку)?|(?:bir dakika )?bekle)$/u;
  const resume=/^(?:(?:現在|[那請])?(?:你?(?:現在)?(?:可以)?(?:接著(?:剛[才剛]的(?:話題)?)?說(?:下去)?|繼續(?:說(?:下去)?|聊|剛[才剛]的話題)?|答我)了?|你?(?:現在)?可以(?:說|回答|回我|接話)了?|(?:我都?)?說完[了啦]|(?:[該換]|[輪轮]到?)你(?:接著)?(?:說(?:看看)?)?了?|你說完?|說吧)[吧啦啊喔囉]?|go (?:on|ahead)(?: now| then)?|resume|continue|carry on|keep going|your turn(?: now)?|i(?:['’]?m| am) (?:done|finished)|you can (?:go on|continue|keep going|talk now)|(?:どうぞ)?(?:続けて(?:ください)?|話して)|続き(?:は|お願い|を(?:話して|聞かせて))?|どうぞ|계속(?: ?말해 ?줘|해|해 ?줘|하세요)?|이제 말해도 돼|vas-y|contin[uú]a|weiter|說落去|繼續說落去|換你說矣|說完喇|你說埋啦|続けてもいいよ|話を続けて|계속해 주세요|tu peux continuer|reprends|puedes continuar|sigue hablando|pode continuar|du kannst weitersprechen|mach weiter|puoi continuare|ga (?:door|verder)|silakan lanjut|nói tiếp đi|พูดต่อได้เลย|تابع|أكمل|आगे बोलो|продолжай(?:те)?|devam et)$/u;
  const reflect=/^(?:我諗緊|予我想一下|先讓我想一想|생각 좀 할게요|let me think about it|laisse-moi réfléchir|déjame pensar|deixa eu pensar|lass mich nachdenken|fammi pensare|even denken|biar saya pikir dulu|để tôi nghĩ đã|ขอคิดก่อน|دعني أفكر|मुझे सोचने दो|дай подумать|bir düşüneyim)$/u;
  const nod=/^(?:(?:喔+|啊|嗯+)[ ,，、]*)?(?:對[啦耶]|原來是這樣[啊呀]?|這樣啊|知道了|なるほどね|got it|i get it|係[喇囉]|嘿啊|맞아요|je vois|ya veo|entendi|verstehe|capisco|inderdaad|betul|đúng rồi|อืม|صحيح|अच्छा|ага|anladım)$/u;
  // Normalize controls only.
  const forms="讲講说话还没换续继暂听让别断吗来请会这着抢刚静现该边托烦补";
  const variants=new RegExp("["+forms+"]","gu");
  const traditional=c=>"說說說話還沒換續繼暫聽讓別斷嗎來請會這著搶剛靜現該邊託煩補"[forms.indexOf(c)];
  // Distinguish the caller keeping the floor from asking the other
  // speaker whether they have finished. No substring or speaker matching.
  function keepTalking(s) {
    if(/^你(?:話?都?|都話)還沒有?說完/u.test(s))return false;
    return wait.test(s)||/^i (?:haven['’]t|have not) finished(?: (?:talking|speaking|yet))?$/u.test(s)||
      /^(?:我(?:話?都?|都話)(?:沒有?|未)說完[耶欸啦呀喔咧啊]?|(?:你先?)?等我說完先啦?|你?先?(?:讓|等|聽)我(?:先|把話)?說完再(?:說|回答我?|回[覆复]我?)|我說完你再(?:說|回答我?|回[覆复]我?)|i (?:wasn['’]t|was not) (?:done|finished)(?: (?:talking|speaking))?)$/u.test(s);
  }
  // Only complete requests. ASR may omit the comma before 「好嗎」.
  function floorRequest(body) {
    if (/\p{sc=Han}/u.test(body)) {
      const s=body.replace(variants,traditional).replace(/\s+/gu,"")
        .replace(/^(?:不好意思|抱歉|麻煩你?|拜託你?|[嗯啊欸])[,、]?/u,"")
        .replace(/^(?:請你?|你?(?:能不能|可以|可不可以|可唔可以|能|可否))(?=先?(?:[聽等讓別]|不要|唔好|暫停|停一下|稍等))/u,"")
        .replace(/[,、]?(?:好嗎|好不好|可以嗎|行嗎|得唔得)$/u,"");
      if (/^你?先?[等聽讓]我先?(?:把(?:話|這句|這段話))?說完了?[,、]?你?再(?:說話?|接話|回(?:答|[覆复])?我?|換你說?)$/u.test(s) ||
          /^(?:等我一下[,、]?)?我說完再換你說?$/u.test(s) ||
          /^我(?:真的?|都)還沒有?說完[耶欸啦呀喔啊]?$/u.test(s) ||
          /^你?先?(?:讓|聽|等)我(?:把話)?說完先[啦呀]?$/u.test(s) ||
          /^你?先?(?:不要|別)再?打斷我了$/u.test(s)) return "stop";
      if (s!==body && /^你?先?(?:[聽等讓別]|不要|唔好|暫停|停一下|稍等)/u.test(s) && keepTalking(s))return "stop";
      if (/^請?你?先?[給给]我一[點点][時时][間间](?:想一下)?$/u.test(s)||
          s!==body && /^先?[讓等]?我想/u.test(s) && thinking.test(s))return "thinking";
    }
    if (/^(?:ちょっと|少し)?(?:最後まで聞いて|待って)(?:ください|くれる|もらえる|くれますか|もらえますか)$/u.test(body)||
        /^(?:내 말(?:을)? (?:좀 )?끝까지 들어 ?(?:줘요?|주세요)|아직 말이 안 끝났(?:어|어요))$/u.test(body))return "stop";
    const request=body.replace(/^(?:(?:would|will|could|can) you )?(?:please )?/u,"")
      .replace(/,? please$/u,"");
    if (/^let me finish(?: my sentence| talking| speaking)?$/u.test(request) ||
        /^wait (?:till|until) i(?: finish(?: talking| speaking)?|(?:['’]?m| am) done)$/u.test(request) ||
        /^wait for me to finish(?: speaking)?$/u.test(request))return "stop";
    if (/^give me a (?:moment|second|minute)(?: to think)?$/u.test(request))return "thinking";
  }
  // Only full handoffs after a pause, never embedded in a longer turn.
  function handoffAfterPause(body) {
    if (/[完繼继]/u.test(body)) {
      const s=body.replace(variants,traditional).replace(/\s+/gu,"")
        .replace(/^(?:好[了啦啊]?|先這樣)[,、]?/u,"");
      const rest=s.replace(/^我(?:已[經经]|剛剛)?說完[了啦喇][,、。]?/u,"");
      if (rest!==s && (resume.test(rest)||
          /^(?:你再接著說吧?|而家到你說?啦?|你繼續說啦)$/u.test(rest)))return true;
      if (/^你可以繼續(?:說了[吧嗎]?|了[吧啊]?)$/u.test(s))return true;
    }
    const line=body.replace(/^(?:ok(?:ay)?|all right|alright)[, ]+/u,"");
    const next=line.replace(/^i(?:['’]ve| have) finished[, ]+/u,"");
    if (next!==line && resume.test(next))return true;
    return /^(?:i(?:['’]?m| am) (?:done|finished) (?:speaking|talking|now)|you can (?:speak|answer|continue|keep talking|finish your sentence) now)$/u.test(line) ||
      /^(?:続けて(?:くれる|くれますか)|もう話してもいいよ|話し終わったよ|(?:다 말했어[.,] )?이제 (?:계속해 ?주세요|대답해 ?줘|말해))$/u.test(body);
  }
  function control(body,ctx){
    if(reject.test(body))return "cancel";
    const floor=floorRequest(body);
    if(floor)return floor;
    if(ctx.paused&&handoffAfterPause(body))return "resume";
    if(ctx.speaking&&!ctx.expectAnswer&&/^(?:欸?你(?:又|剛剛|刚刚)?(?:[搶抢][話话]|打[斷断]我)了|not yet(?:,? please)?)$/u.test(body))return "thinking";
    if(ctx.paused&&/^(?:好了|可以了|我[說说講讲]好了|我已[經经][說说講讲]完[了啦]|いいよ|i(?:['’]?m| am) ready now|what were you saying)$/u.test(body))return "resume";
    const parts=body.replace(/^(?:就[這这][樣样]|[沒没]事了?|可以了|你[剛刚]{1,2}[講讲說说]到一半|もういいよ|いいよ|じゃあ|えっと|no (?=wait\b))[、,\s]*/u,"")
      .replace(/^(我[說说講讲](?:完[了啦]|好了))(?=[換换你請请接繼继該该])/u,"$1,")
      .split(/[,、!。]+\s*/u);
    if(parts.length>4)return;
    let cue;
    for(const part of parts){
      let s=part.trim().replace(/^(?:好[啊啦了]?|那就?|ok(?:ay)? |please |can you |could you |うん|はい|응 |네 )/u,"").replace(/ please$/u,"");
      if(/^(?:|我[講讲說说]好了|可以了|不好意思|[不唔][對对]|嗯+|欸+|[喂唉哎]|啊+|yeah|hey|oh|no|please|ok(?:ay)?|응)$/u.test(s))continue;
      if(cue==="stop"&&thinking.test(s))continue;
      s=s.replace(/^(?:(?:[啊喔欸喂唉哎誒诶嗯]|不[對对]|yeah |okay |hey |oh )[.… ]*){1,2}/u,"");
      const key=s.replace(variants,traditional);
      let one=keepTalking(key)?"stop":resume.test(key)?"resume":"";
      if(!one){
        // Both commands must match.
        const pair=key.match(/^(?:等[等下]|等一下|停一下|別急|wait |hold on |待って)[啦喔]?(.+)$/u);
        if(pair&&(/^(?:我還沒說|我還有(?:一句|補充))$/u.test(pair[1])||keepTalking(pair[1]))||key.endsWith("等下")&&keepTalking(key.slice(0,-2)))one="stop";
      }
      if(!one||cue&&one!==cue)return;
      cue=one;
    }
    return cue;
  }
  function intent(raw,p,ctx={},meta={}) {
    const t=L()?.compactSpeech?.(raw)?.trim()??String(raw||"").trim(),s=norm(t);
    const small=s.length<100, lead=s.replace(/^(?:嗯+|唔+|欸+|呃+|那[個个]|あの|えっと|음+|uh+|um+)[,\s…、.]+/iu,"");
    if (!s||!/\p{L}|\p{N}/u.test(s)||meta.echo===true) return "noise";
    if (p.nonverbal&&(meta.nonverbal||small&&nonverbal.test(s))) return "noise";
    if (p.background&&(meta.background||meta.media||background.test(s))) return "background";
    const body=L()?.addressedBody?.(s,ctx.role?.name||ctx.role?.data?.name,p.wake)??s;
    const addressed=body!==s;
    // 8 for 爸 only in asides about leaving.
    if(p.address&&!addressed&&!ctx.afterQuestion&&!ctx.expectAnswer&&meta.localModel&&
       /^[8八]{1,2}[,、 ]?我(?:等一下|[馬马]上|[現现]在|待[會会])就?(?:[過过]去|[來来]|回[來来家]|下[樓楼]|去吃[飯饭])[哦喔啦]?$/.test(s)&&!/[?？]/u.test(t))return "other";
    if (p.address&&!addressed&&(meta.addressed===false||someone.test(s)||self.test(s))) return "other";
    const cue=small&&control(meta.localModel?body.replace(/^[ia] *(?=先[暫暂停等])/u,""):body,ctx);
    // A name or a low-confidence transcript cannot lift an explicit hold.
    if(ctx.paused&&meta.confidence>0&&meta.confidence<.32&&cue!=="stop")return "noise";
    if(cue)return cue;
    if(ctx.paused&&meta.localModel&&/^好[呀喇辣拉勒嘞樂乐][,、 ]?[換换]你[說说講讲]了?$/u.test(body))return "resume";
    if(meta.localModel&&p.semantic&&!meta.continues&&!ctx.paused&&!ctx.expectAnswer&&
       !(p.wake&&!addressed&&!ctx.engaged)&&
       (meta.holdHint==="stop"||meta.holdHint==="thinking"))return meta.holdHint;
    const asking=/[?？؟][。.!！…]*$/u.test(t)||question.test(body);
    const ack=!asking&&body.length<32&&(back.test(body)||nod.test(body));
    if(ctx.speaking&&ack&&!addressed)return "feedback";
    if (p.wake&&!addressed&&!ctx.engaged) return "other";
    // Preserve direct safety answers.
    if (ctx.expectAnswer&&!ctx.paused&&ack
      &&!ctx.speaking&&!meta.continues&&!p.silent&&!(meta.confidence<.32)) return "complete";
    // Veto isolated audio only.
    const clearWord=meta.localModel===true&&s.length<=6&&meta.wordPeak>=.9&&meta.languageConfidence>=.9;
    if(p.soundAudio&&p.nonverbal&&meta.turnHint?.sound?.noise===true&&!addressed&&!clearWord&&
       !ctx.expectAnswer&&!ctx.afterQuestion&&!meta.continues&&!repair.test(s)&&
       !question.test(s)&&!/[?？؟]/.test(t))return "noise";
    if(p.nonverbal&&!addressed&&meta.localModel&&meta.voicedMs>0&&!ctx.expectAnswer){
      const brief=meta.voicedMs<550&&!ctx.afterQuestion;
      // Preserve short answers.
      if(ack&&meta.voicedMs<800&&meta.wordPeak<(brief ? .6 : .38))return "noise";
      if(!question.test(s)&&!/[?？؟]/.test(t)){
        const blink=meta.voicedMs<380;
        if(brief&&!ctx.speaking&&meta.wordPeak<(blink ? .55 : .32)&&s.length<=4&&!meta.continues&&!repair.test(s))return "noise";
        if(blink&&meta.languageConfidence<(meta.voicedMs<300?.94:.82)&&
           !(ctx.afterQuestion&&ack&&meta.wordPeak>=.9))return "noise";
      }
    }
    if(p.semantic&&small&&/^(?:(?:嗯+|那[個个]|欸)[,、 ]*)?(?:(?:我(?:(?:正|[還还])?在想|想想|想一下)[,、 ]*我?[該该要]?|[該该])怎[麼么][說说講讲](?:才好)?呢?|怎[麼么][說说講讲]呢)$/u.test(body))return "thinking";
    if (p.semantic&&!asking&&small&&(thinking.test(lead)||reflect.test(body)||addressed&&thinking.test(body))) return "thinking";
    if(meta.localModel&&p.semantic&&!asking&&/^(?:[你那啊嗯欸](?:(?![不別别讓让要說说幫帮替])\p{sc=Han})?我想(?:一下下|想看)|我想一下[, ]?我)$/u.test(body))return "thinking";
    // Filler + loanword.
    if(p.semantic&&meta.localModel&&!asking&&!ctx.expectAnswer&&!ctx.afterQuestion&&!addressed&&
       /^えっと[,、 ]?[\p{sc=Katakana}ー]{1,9}$/u.test(s))return "thinking";
    const correcting=p.repair&&repair.test(s);
    if (meta.continues) return "open";
    if (ctx.paused) {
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
      // ASR can invent a question mark.
      if (asking&&meta.semanticEnd!==true&&/(?:我的意思是|^我(?:今天|明天|剛剛|本來)?想[去說说問问]|^i was going to)$/u.test(body))return "open";
      if (/(?:然[後后]呢?|然[後后]就是|就是|[對对跟和]我[說说])$/u.test(s)&&!/[?？]$/u.test(t)) return "open";
      if (base==="open"&&!ask || fragment.test(s)&&!/[?？]$/u.test(t) || meta.semanticEnd===false) return "open";
    }
    if (correcting&&!ask) return "repair";
    return ask?"question":"complete";
  }

  // Classify only the relation. Skip verbs like 刪除了.
  const spoken=text=>norm(L()?.compactSpeech?.(text)??text);
  const firstClause=/^(?:[我你他她][們们]?|[今明昨]天|[上下這这](?:[個个]?[週周]|次)|最近|平[時时常]){0,2}(除了|不但|不[僅仅]|[雖虽]然)([^,，。.;；?!！？、]{1,20})$/u;
  function pairedLead(t) {
    const m=firstClause.exec(t);
    if(!m)return;
    if(/^[雖虽]/u.test(m[1])){
      if(!/(?:但|可是|不[過过]|[還还]是|仍|[卻却]|依[然舊旧]|照[常樣样]|也|[總总]算)/u.test(m[2]))return "contrast";
    }else if(!/(?:[還还也又都只沒没]|另外|其他|其[餘余]|[別别]的|一[樣样]|而且|甚至|[並并]且|同[時时]|再不)/u.test(m[2]))return "add";
  }
  // A short local turn can be a single setup followed by its predicate.
  // Store only a relation, never a copy of the speech. Keep the full grace
  // for enumerations, examples and bare objects.
  function relation(t) {
    const pair=pairedLead(t)||window.YWTurn?.topicType?.(t);
    if(pair)return pair;
    if(preface(t)&&!/(?:[二三兩两幾几23](?:件|[個个])|例如|例子|[a-z])/iu.test(t))return "detail";
  }
  function finalDetail(t) {
    if(/^[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}ー々]{3,30}(?:でした|ます|ました|です|だった|かった|ていた|ている|[けえべねげめれしっい]た|んだ)$/u.test(t)&&
       !/^(?:まず|一つ|ひとつ|最初)/u.test(t))return true;
    if(!/^\p{sc=Han}{5,30}$/u.test(t)||
       /^(?:一[是來来]|第|首先|另外|再[來来]|其[一二]|[還还]有|[舉举]例|比如)|不但|不[僅仅]|因[為为]|[雖虽]然|如果|要是|一[邊边]|(?:等|和|或|就是|然[後后])$/u.test(t))return false;
    if(/[了啦喔哦耶]$/u.test(t))return true;
    return /(?:很|最|更|真|非常)(?:適合|适合|值得|喜[歡欢]|需要|想要)\p{sc=Han}{2,6}$/u.test(t)||
      /^(?:你|明天|下次|今天|[記记]得)?(?:[別别]忘[了記记]?|[記记]得)(?:要|先)?[去做看回帶带拿買买吃寫写]\p{sc=Han}{2,6}$/u.test(t);
  }
  function pairedEnd(type,text) {
    if(!type||text.length>64||!/[。.!！]\s*$/u.test(text))return false;
    const t=spoken(text);
    if(type==="detail")return finalDetail(t);
    if(type!=="add"&&type!=="contrast")return window.YWTurn?.predicate?.(type,t);
    if(t.length<5||/[,，。;；、]/u.test(t))return false;
    if(type==="contrast")return /^(?:但|可是|不[過过]|[卻却]|[我你他她]?[還还]是)/u.test(t);
    // 還有 may start a list.
    return /^(?:而且|甚至|[並并]且|(?:[我你他她][們们]?|偶[爾尔])?(?:也|[還还](?:想|要|能|[會会]|可以|打算)))/u.test(t);
  }
  // Grace from the acoustic edge.
  function preface(s) {
    // A preface is neither a request to stop nor necessarily a finished turn.
    // Keep a finite beat for its object, also when ASR inserts a period.
    if(/^(?:我[還还也]?)?有[一二三兩两幾几123]?(?:件事情?|[個个][問问][題题])(?:想|要)(?:[跟和]你[說说講讲]|[跟和]你商量|[問问]你|[說说講讲])$/u.test(s)||
       /^[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}ー々]{3,36}(?:[にが](?:あり|あって)|途中で)$/u.test(s)||
       /^(?:there are (?:two|three|a few) things i (?:want|wanted)|i have (?:two|three|a few) things) to (?:ask(?: you)?|tell you)$/u.test(s))return 940;
    if(/^(?:其[實实]我|我?[還还]有一件事|例如|[舉举][個个]例子|我(?:想告[訴诉]你|跟你[說说][喔哦啊]|本[來来]以[為为]|一直[覺觉]得)|我?(?:[剛刚](?:[剛刚]才?|才)|[後后][來来]才?|才)[發发][現现])$/u.test(s)||
       /^\p{sc=Han}{0,10}(?:研究|[結结]果|[數数][據据])(?:表明|[顯显]示)$/u.test(s))return 920;
    return 0;
  }
  function leadMs(text,ctx,first){
    if(text.length>64)return 0;
    const t=spoken(text);
    if(/^(?:欸|啊)?我?(?:[剛刚][剛刚才]?)?[講讲說说][錯错][了啦嘞]?$/u.test(t))return 780;
    if(pairedLead(t))return 820;
    if(first&&!ctx.afterQuestion&&!ctx.expectAnswer&&!ctx.speaking&&!ctx.clauses) {
      const beat=preface(t);
      if(beat)return beat;
    }
    if(!ctx.afterQuestion&&!ctx.expectAnswer&&/^(?:我[們们]?先[去回做吃看買买坐搭]|(?:今天|明天|晚[點点]|[這这下][個个]?[週周]末?)我[們们]?(?:想|打算|[準准][備备])去)[^,，。再了]{0,8}[^,，。了吧啦喔哦啊呀]$/u.test(t))return 760;
    return /(?:到一半|^(?:可是|不[過过]|但是|因[為为])我(?:[還还也都]|真的)?(?:不知道|不[確确]定|不清楚))$/u.test(t)||
      /^(?:(?:[這这那上下]次|其[實实]|今天|[剛刚]才|我)?不是[^,，。是]{1,6}|唔係.{1,5}|.{1,8}じゃなくて|.{1,8}아니라|not [a-z '-]{2,14})$/u.test(t)||
      /^(?:(?:如果|要是|假[如設设])[^,，。]{1,12}|if [a-z '-]{1,28})$/u.test(t)&&
      !/(?:就|那[麼么]|再|那我|然[後后]|\bthen\b)/u.test(t)?980:0;
  }
  function timeLead(text) {
    if (text.length>64) return false;
    const s=norm(text);
    return /^(?:在|自|從|从|西元|民國|公元)?(?:[0-9〇零一二三四五六七八九十百千兩两廿영공일이삼사오육칠팔구십백천]{1,9}[年月日號号時时點点分년월일시분]){1,5}(?:に|には|から|부터|에|에는|의)?$/u.test(s.replace(/\s+/gu,"")) ||
      /^(?:on |in )?(?:january|february|march|april|may|june|july|august|september|october|november|december) (?:\d{1,2}(?:st|nd|rd|th)?(?:,? \d{4})?|\d{4})$|^(?:at )?\d{1,2}(?::\d{2}\s*(?:[ap]\.?m)?|\s*[ap]\.?m)$/u.test(s);
  }

  function decide(text,meta={},ctx={},prefs=defaults) {
    const p=prefs;
    const kind=intent(text,p,ctx,meta);
    const age=clamp(ctx.quiet??(meta.endAt?Date.now()-meta.endAt:0),0,30000);
    const waiting=["stop","thinking","open","held","cancel"].includes(kind);
    const skip=["background","other","noise","feedback"].includes(kind);
    const isQuestion=kind==="question",complete=kind==="complete";
    const cues=p.prosody?meta.prosody||{}:{}, personalized=p.learn?ctx.history||{}:{};
    const rising=clamp(cues.pitch,-.7,.7,0);
    const energy=clamp(cues.energy,-.7,.7,0);
    const speed=meta.voicedMs>300?units(text)*1000/meta.voicedMs:0;
    const slowing=!!(speed&&personalized.rate&&speed<personalized.rate*.7);
    const gap=clamp(personalized.pause,0,1500,0);
    const acoustic=ctx.active?0:meta.endpoint?1:clamp(.65+age/850,0,1);
    const prosody=clamp(.6-rising*(isQuestion?-.45:.64)-energy*.32+(slowing?.08:0),0,1);
    const localEnd=waiting?.03:isQuestion||kind==="resume"?.99:kind==="repair"?.82:/[。.!！]$/u.test(text)?.84:.66;
    // Partial predictions cannot override holds.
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
    // Taper short lists over 1 s.
    const phrase=meta.voicedMs>0?clamp((2200-meta.voicedMs)/1000,0,1):0;
    const spacing=complete&&p.patience&&ctx.clauses>=2&&ctx.spacing>=350
      ?Math.min(1450,ctx.spacing+320)*phrase*(m==="flash"?.7:1):0;
    // ASR punctuation is per chunk.
    let carry=0;
    const semanticWait=p.semantic&&p.patience,local=meta.localModel&&semanticWait&&meta.voicedMs>0;
    const flexible=local&&!ctx.speaking&&!ctx.expectAnswer&&(acousticEnd==null||acousticEnd<.85);
    if (flexible&&complete&&!ctx.afterQuestion) {
      const prior=ctx.clauses>0?clamp(ctx.spacing,0,1500,0):0;
      let list=(660+prior*.8)*clamp((prior-150)/160,0,1)*clamp((2600-meta.voicedMs)/750,0,1);
      // Shorten list grace only. Keep room for another onset.
      if(list>560&&ctx.clauses===1&&pairedEnd(ctx.pair,text))
        list=Math.min(list,Math.max(560,prior+165));
      const tail=clamp(Math.max(rising/.43,energy/.28,(clamp(cues.pause,0,1000,0)-120)/220),0,1);
      const strong=!ctx.clauses&&meta.semanticEnd!==true&&energy>.4&&rising>-.1;
      const lingering=1050*tail*clamp((2300-meta.voicedMs)/820,strong?.8:0,1);
      const time=!ctx.clauses&&timeLead(text)?Math.min(1400,770+meta.voicedMs*.17):0;
      const lead=meta.semanticEnd!==true&&text.length<128
        ?window.YWTurn?.topicLead?.(spoken(text),rising,energy,!ctx.clauses)||0:0;
      carry=Math.min(1650,Math.max(list,lingering,time,lead)*(m==="flash"?.7:1)*a);
    }
    // A short は can open an answer.
    const shortTopic=flexible&&meta.semanticEnd!==true&&meta.voicedMs<(ctx.afterQuestion?1100:1650)&&
      window.YWTurn?.trailingTopic?.(spoken(text),meta.voicedMs,rising,energy,ctx.clauses);
    // Hints may only extend grace.
    const uncertain=p.patience&&complete&&acousticEnd!=null&&acousticEnd<.2
      ?Math.min(1250,(910-1600*acousticEnd)*a):0;
    // Include ASR time.
    const beat=complete&&!meta.continues&&semanticWait&&p.prosody&&p.nonverbal&&
      meta.turnHint?.continuing===true?Math.min(740,480*a):0;
    // Retain first-clause context across local and provider transcripts.
    const first=complete&&(meta.localModel||meta.endpoint||meta.endAt)&&(acousticEnd==null||acousticEnd<.85);
    const bridge=!isQuestion&&semanticWait&&meta.semanticEnd!==true?leadMs(text,ctx,first)*Math.max(.76,a):0;
    const goal=Math.round(Math.max(bridge,carry,beat,uncertain,shortTopic?clamp(a*950,830,1390):0,ctx.patient&&!isQuestion?460:0,Math.min(1800,a*spacing),a*(base*voice+slow+uncertainty+sustain)));
    const wait=Math.round(clamp(goal-age,0,2200));
    return {...policy,action:"reply",wait};
  }

  // Only use ready models.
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
  // Same asset for every language. No text sent.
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
          if(data.byteLength!==138791)return;
          const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",data));
          if(Array.from(digest,n=>n.toString(16).padStart(2,"0")).join("")!==
             "1df66bf59f92f3a4952b0808b18e917af7251b17cf94efa59bbf6f74fe4f8b35")return;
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
    // Badge only. Keep features private.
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
      // Badge only. Leave routing and history alone.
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
      // Throttle previews only, never interruptions.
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
        clauses:rhythm?.count||0,pair:rhythm?.pair,spacing,...ctx},this.prefs);
      if(v.action==="ignore") {
        this.emit("speech.paused",null,v.kind);
        return v;
      }
      // Only pending speech in this turn.
      if(Number.isFinite(info.startAt)&&Number.isFinite(info.endAt)&&info.startAt<info.endAt&&
         (v.action==="reply"||v.kind==="open"||v.kind==="held")) {
        const pair=!rhythm&&info.localModel&&this.prefs.semantic&&this.prefs.patience&&text.length<=64
          ?relation(spoken(text)):undefined;
        this.currentGaps={count:(rhythm?.count||0)+1,pair,spacing,end:info.endAt};
      } else if(["stop","cancel","thinking","resume"].includes(v.kind))this.currentGaps=null;
      this.emit("transcript.final",d,v.kind);
      if (v.kind==="stop") { this.paused=true;this.corrected=!!ctx.speaking; }
      if (v.kind==="cancel"||v.kind==="resume"||v.action==="reply") this.paused=false;
      if(v.kind==="thinking") this.filler=true;
      if (["open","held"].includes(v.kind)) this.fragments++;
      if (v.kind==="repair") this.corrected=true;
      if (ctx.speaking&&v.action!=="clarify") this.interrupt(v.kind);
      // Keep strong cues across chunks, e.g. Cantonese.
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
        // Weight matching cues by duration.
        info.languageConfidence=(cue.prob*cue.ms+info.languageConfidence*info.voicedMs)/(cue.ms+info.voicedMs);
      }
      const d=this.router.commit(text,this.meta(text,info));
      this.lastInfo=info;
      this.delivery=window.YWTurn?.voiceRequest?.(text,this.delivery,this.router.mode(),info.localModel);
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
      // Shorten casual speech only. Preserve literal and learning tasks.
      policy.conversational=!!(this.prefs.natural && !this.prefs.coach && !policy.caption &&
        policy.locales.length===1 && policy.mode!=="access" && window.YWTurn?.ownDelivery?.(policy.mode));
      if(this.delivery)policy.delivery=this.delivery;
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
      this.role=this.lastInfo=this.delivery=this.textReader=this.onChange=null;
    }
  }
  window.WarmthVoiceSense=Object.freeze({Session,QuietGate,Overlap,controls,defaults,settings,sanitize,save,erase,history,
    intent,decide,frame,cues,tail});
})();

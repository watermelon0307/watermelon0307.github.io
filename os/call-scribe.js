/* Optional Scribe v3 Live frontend for the existing character pipeline.
   No second microphone or automatic fallback to another recognizer.
   The provider receives audio only for the duration of the active lease. */
(() => {
  "use strict";
  if (window.WarmthScribe) return;
  const options=(p,mode)=>{
    const quick=p.sensitivity==="fast"||p.sensitivity==="natural"&&mode==="flash";
    const slow=p.sensitivity==="patient"||p.sensitivity==="natural"&&mode==="studio";
    const language=window.WarmthPolyglot.root(p.listen);
    const params={
      model_id:"scribe_v3_live",audio_format:"pcm_24000",
      commit_strategy:p.semantic?"turn_prediction":"vad",
      filter_background_audio:String(p.background),no_verbatim:"false",
      keepalive_interval_ms:"4000",multilang_mode:String(p.mixed&&p.detect),
      vad_silence_threshold_secs:p.semantic?"1.6":slow?"0.9":"0.5"
    };
    if(language&&/^[a-z]{2,3}$/.test(language))params.language_code=language;
    if(p.semantic) {
      params.end_of_turn_threshold=slow?"0.94":quick?"0.8":"0.88";
      params.eager_end_of_turn_threshold="0.62";
      params.end_of_turn_silence_ms=slow?"600":quick?"210":"340";
    }
    return params;
  };
  const onlyText=value=>String(value||"").trim().slice(0,4096);
  class Session {
    constructor(final,interim,opts) {
      this.final=final;this.interim=interim;this.opts=opts;
      this.sense=opts.sense;this.id=opts.id;
      this.controller=new AbortController();
      this.meter=new WarmthVoiceLink.Endpoint();
      this.level=0;this.voiced=0;this.carry="";this.active=false;
      this.parts=[];this.pending="";this.kind="";
      this.probability=null;
    }
    async start() {
      const AC=window.AudioContext||window.webkitAudioContext;
      if (!AC||!window.isSecureContext||!navigator.mediaDevices?.getUserMedia||!window.WebSocket)
        return this.fail("unsupported");
      if(!window.WarmthCallContext?.scribe(this.id,this.opts.cid))return this.fail("cloud-key");
      try {
        this.ac=new AC({latencyHint:"interactive"});
        this.ac.resume()?.catch(()=>{});
        const audio={channelCount:1,echoCancellation:true,autoGainControl:true,
          noiseSuppression:this.sense.prefs.noise};
        if(this.sense.device)audio.deviceId={exact:this.sense.device};
        const stream=await navigator.mediaDevices.getUserMedia({audio,video:false});
        if(this.closed){stream.getTracks().forEach(t=>t.stop());return;}
        this.stream=stream;
        const mic=stream.getAudioTracks()[0];
        if(!mic||mic.readyState!=="live")return this.fail("audio-capture");
        mic.enabled=false;
        mic.onended=mic.onmute=()=>this.fail("audio-capture");
        this.timer=setTimeout(()=>this.fail("cloud-network"),12000);
        this.capture=new WarmthVoiceLink.Capture(this.ac,(frame,rate)=>this.frame(frame,rate),()=>this.fail("audio-capture"));
        this.capture.onConfidence=score=>{
          if(!this.ready||this.closed||this.meter.on||!this.opts.playing?.())return;
          const ms=this.meter.quietGate?.overlap.offer(score);
          if(ms)this.opts.onOverlap?.(ms);
        };
        await this.capture.prepare();
        if(this.closed)return;
        this.capture.attach(stream);
        const response=await fetch("/api/calls/"+encodeURIComponent(this.id)+"/scribe",{
          method:"POST",cache:"no-store",signal:this.controller.signal
        });
        if(!response.ok) return this.fail(response.status===429?"cloud-quota":response.status<500?"cloud-key":"cloud-network");
        const token=await response.text();
        if(this.closed)return;
        if(!/^sutkn_[\w.-]{4,3072}$/.test(token)||!window.WarmthCallContext?.scribe(this.id,this.opts.cid))
          return this.fail("cloud-key");
        const params=options(this.sense.prefs,WarmthRhythm.resolve());
        const query=new URLSearchParams({...params,token});
        const ws=this.ws=new WebSocket("wss://api.elevenlabs.io/v1/speech-to-text/realtime?"+query);
        ws.onclose=ws.onerror=()=>this.fail("cloud-network");
        ws.onmessage=({data})=>{
          if (this.closed||typeof data!=="string"||data.length>131072)return;
          let message;
          try{message=JSON.parse(data);}catch{return;}
          this.message(message);
        };
      } catch(e) {
        this.fail(this.stream?"cloud-network":window.YWSTT?.errCode?.(e)||"audio-capture");
      }
    }
    open() {
      this.active=true;
      this.opts.onState("speaking","scribe");
    }
    frame(block,rate) {
      if(!this.ready||this.closed)return;
      const now=Date.now();
      let sum=0;for(const v of block)sum+=v*v;
      this.level=Math.sqrt(sum/block.length);
      const action=this.meter.push(block,rate,{
        prefs:this.sense.prefs,kind:this.kind,capture:this.capture,sense:this.sense,end:this.opts.callEnd(),playing:this.opts.playing?.()
      });
      if(!action&&this.meter.quietGate?.cue)this.opts.onOverlap?.(this.meter.quietGate.cue);
      if(action==="start") {
        this.yue=false;this.turnHint=null;
        if(!this.voiced)this.began=now-this.meter.burst;
        this.voiced+=this.meter.burst;this.last=now;
        if(!this.active)this.open();
      }
      if(action==="voice") {this.last=now;this.voiced+=20;}
      if(this.active)this.sense.sample(block,rate);
      if(["split","commit","drop"].includes(action)) {
        this.yue=action!=="drop"&&this.meter.quietGate?.yue;
        this.turnHint=this.meter.quietGate?.finishTurn?.(action==="commit");
        this.meter.reset();
        if(action!=="split")this.silence();
      }
      if(action==="clear")this.meter.reset();
      this.release();
      if(this.closed)return;
      try {
        const encoded=WarmthVoiceLink.encode(block);
        // Each base64 packet is 960 bytes without padding. Two frames
        // share one 40 ms message, no additional audio ring or file.
        if(!this.carry) {this.carry=encoded;return;}
        if(this.ws.bufferedAmount>65536)return this.fail("cloud-network");
        this.ws.send(JSON.stringify({message_type:"input_audio_chunk",sample_rate:24000,
          audio_base_64:this.carry+encoded}));
        this.carry="";
      } catch {this.fail("cloud-network");}
    }
    silence() {
      if(!this.active)return;
      this.active=false;
      this.opts.onState("listening","scribe");
    }
    release() {
      if(!this.parts.length||this.meter.on||this.meter.burst||this.pending)return;
      // A final can coincide with one or two high frames which never
      // become a new utterance. Release once that candidate has decayed.
      this.silence();
      // The provider can commit several segments before an actual acoustic
      // boundary. Preserve them together, never grant a partial transcript.
      const text=this.parts.join(" ").slice(-12000);
      const meta={startAt:this.voiced?this.began:undefined,endAt:this.last||Date.now(),sttAt:Date.now(),voicedMs:this.voiced,
        semanticProbability:this.probability,endpoint:true,acousticYue:this.yue,
        prosody:WarmthVoiceSense.cues(this.sense.samples)};
      if(this.turnHint)meta.turnHint=this.turnHint;
      this.turnHint=null;this.yue=false;
      this.parts=[];this.voiced=0;this.kind="";this.last=0;this.probability=null;
      this.final(text,meta);
    }
    // Charged separately. Never inherit consent across a mic lease. The
    // previewed list must still match the saved role before going on wire.
    terms(){
      if(!this.ready||this.closed)return;
      const current=this.vocab,enabled=!!current;
      const read=()=>WarmthRhythm.dictionary(WarmthRhythm.dna(this.opts.cid)).map(([word])=>word);
      const words=Object.freeze(current||read());
      return {enabled,words,busy:!!this.updating,apply:()=>{
        if(!this.ready||this.closed||this.updating||this.vocab!==current||
          window.YWIdn?.isCurrent?.()===false||window.ywLock?.writable?.()===false||
          !WarmthCallContext.scribe(this.id,this.opts.cid)||!words.length||
          !enabled&&JSON.stringify(read())!==JSON.stringify(words))return false;
        const list=enabled?[]:words;
        return new Promise(resolve=>{
          this.updating={list,resolve};
          this.termsTimer=setTimeout(()=>this.fail("cloud-terms"),6000);
          try{this.ws.send(JSON.stringify({message_type:"update_keyterms",keyterms:list}));}
          catch{this.fail("cloud-terms");}
        });
      }};
    }
    message(m) {
      const type=String(m?.message_type||"");
      if(type==="session_started") {
        if(this.ready)return;
        if(m.config?.model_id&&m.config.model_id!=="scribe_v3_live")return this.fail("cloud-key");
        if(m.config?.keyterms?.length)return this.fail("cloud-terms");
        clearTimeout(this.timer);
        this.ready=true;this.lastMessage=Date.now();
        this.stream.getAudioTracks()[0].enabled=true;
        this.capture.toggle(true);
        this.opts.onState("listening","scribe");
        this.watch=setInterval(()=>{
          if(Date.now()-this.lastMessage>17000)this.fail("cloud-network");
        },4500);
        return;
      }
      this.lastMessage=Date.now();
      if(type==="keyterms_updated"||type==="keyterms_update_rejected"){
        const job=this.updating,ok=type==="keyterms_updated";
        if(!job)return;
        if(ok?m.keyterm_count!==job.list.length:!job.list.length)return this.fail("cloud-terms");
        this.updating=null;clearTimeout(this.termsTimer);
        if(ok)this.vocab=job.list.length?job.list:null;
        job.resolve(ok);this.opts.onTerms?.();
        return;
      }
      if(type==="auth_error")return this.fail("cloud-key");
      if(/quota|rate_limit|too_many/i.test(type))return this.fail("cloud-quota");
      if(/error|limit|expired|closed/.test(type))return this.fail("cloud-network");
      if(!this.ready)return;
      const probability=m.turn_probability;
      if(Number.isFinite(probability)&&probability>=0&&probability<=1)this.probability=probability;
      if(type==="turn_resumed") {
        if(!this.active)this.open();
        return;
      }
      const text=onlyText(m.text);
      if(type==="partial_transcript"||type==="eager_end_of_turn") {
        if(!text||text===this.pending)return; // silent keepalive
        this.pending=text;
        if(!this.active&&!this.last)this.open();
        this.kind=WarmthVoiceSense.intent(text,this.sense.prefs,{role:this.sense.role});
        this.interim([...this.parts,text].join(" "));
      } else if(type==="committed_transcript") {
        this.pending="";
        if(text)this.parts.push(text);
        if(this.parts.length>32)this.parts.shift();
        if(!this.meter.on&&!this.meter.burst) {
          this.silence();
          if(!this.parts.length){this.interim("");this.voiced=0;this.probability=null;this.last=0;}
          else this.release();
        }
      }
    }
    fail(code) {
      if(this.closed)return;
      this.close();this.opts.onError(code);
    }
    close() {
      if(this.closed)return;
      this.closed=true;this.ready=false;
      clearTimeout(this.termsTimer);
      this.updating?.resolve(false);this.updating=this.vocab=null;
      clearTimeout(this.timer);clearInterval(this.watch);this.controller.abort();
      if(this.ws) {
        this.ws.onmessage=this.ws.onerror=this.ws.onclose=null;
        this.ws.close();
      }
      this.stream?.getTracks().forEach(t=>{t.onmute=t.onended=null;t.stop();});
      this.meter.quietGate?.close();this.capture?.close();this.ac?.close()?.catch(()=>{});
      this.carry=this.pending=this.kind="";this.parts=[];this.level=0;this.probability=null;
    }
  }
  function listen(final,interim,continuous,opts) {
    const session=new Session(final,interim,opts);
    const stop=()=>session.close();
    stop.abort=stop;
    Object.defineProperties(stop,{
      stream:{get:()=>session.stream},
      level:{get:()=>session.level},
      prediction:{get:()=>session.probability},
      terms:{get:()=>session.terms()},
      termsMode:{get:()=>session.ready?(session.vocab?"active":"available"):""},
      connected:{get:()=>!!session.ready}
    });
    session.start();
    return stop;
  }
  window.WarmthScribe=Object.freeze({listen,options});
})();

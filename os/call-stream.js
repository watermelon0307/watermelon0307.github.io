/* WARMTH Voice Link. Private to an authorized realtime call.
   One microphone stream, one 20 ms clock and no on-disk audio. */
(() => {
  "use strict";
  if (window.WarmthVoiceLink) return;
  const worklet=new URL("./call-capture.js",document.currentScript.src).href;
  const limit=(value,low,high)=>Math.min(high,Math.max(low,value));

  // The worklet only runs while the microphone is enabled. Generation
  // numbers prevent delivery of a queued frame after pause or device swap.
  class Capture {
    constructor(ac,receive,fail) {
      this.ac=ac;this.receive=receive;this.fail=fail;this.epoch=0;
    }
    async prepare() {
      const ac=this.ac;
      if (ac.audioWorklet && window.AudioWorkletNode) try {
        await ac.audioWorklet.addModule(worklet);
        if (this.closed) return;
        const node=this.node=new AudioWorkletNode(ac,"warmth-capture",{
          numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],channelCount:1,channelCountMode:"explicit"
        });
        node.onprocessorerror=()=>{if(!this.closed)this.fail("device");};
        node.port.onmessage=({data})=>{
          if (this.closed||!this.on||this.epoch!==data.epoch) return;
          // Don't flush seconds of old speech after a suspended tab wakes up.
          if(ac.currentTime-data.end>.38) return;
          if(data.confidence!=null) {
            const s=this.sensor;
            if(s&&s.ticket===data.ticket&&Number.isSafeInteger(data.seq)&&s.seq===data.seq&&s.end===data.end&&
              ac.currentTime-data.end<.06&&Number.isFinite(data.confidence))
              this.onConfidence?.(data.confidence);
            return;
          }
          if(this.sensor) {
            const s=this.sensor;
            if(data.ticket===s.ticket) {
              s.confirmed=true;
              s.score=data.score;s.seq=data.seq;s.end=data.end;
              if(data.stalled)this.fallback();
              else if(s.frames<50&&Number.isFinite(s.score)&&++s.frames===50)this.delay=0;
            } else if(s.confirmed||performance.now()-s.start>700) this.fallback();
          }
          this.receive(data.audio,ac.sampleRate);
        };
      } catch { /* A restrictive webview may lack an AudioWorklet. */ }
      if(this.closed) return;
      if(!this.node) {
        const length=Math.round(ac.sampleRate/50);
        const node=this.node=ac.createScriptProcessor(1024,1,1);
        const block=new Float32Array(length);
        node.onaudioprocess=e=>{
          if(this.closed||!this.on) return;
          const x=e.inputBuffer.getChannelData(0);
          for(let i=0;i<x.length;i++) {
            block[this.index++]=x[i];
            if(this.index===length) {this.index=0;this.receive(block,ac.sampleRate);}
          }
        };
      }
      this.zero=ac.createGain();this.zero.gain.value=0;
      this.node.connect(this.zero).connect(ac.destination);
    }
    // AudioWorklet sends a separate copy to the VAD worker and includes
    // the most recent valid score with the original frame. No extra mic or
    // PCM queue on the page. Older webviews keep the bounded page path.
    detector(worker,epoch) {
      const port=this.node?.port;
      if(!port||!this.on||this.unsupported||typeof MessageChannel!=="function")return;
      // A scheduling stall should not condemn the rest of a long call
      // to page-routed samples. Retry only from an active mic callback.
      if(this.retryAt){
        if(performance.now()<this.retryAt)return;
        this.retryAt=0;
      }
      if(!this.sensor||worker!==this.sensor.worker||epoch!==this.sensor.epoch) {
        this.releaseDetector();
        const {port1,port2}=new MessageChannel();
        const ticket=this.ticket=(this.ticket||0)+1;
        try {
          this.sensor={ticket,worker,epoch,start:performance.now(),score:null,frames:0};
          worker.postMessage({epoch,port:port1},[port1]);
          port.postMessage({epoch:this.epoch,ticket,port:port2,early:!!this.onConfidence},[port2]);
        } catch {
          port1.close();port2.close();this.fallback(true);return;
        }
      }
      return this.sensor.score;
    }
    releaseDetector() {
      if(!this.sensor)return;
      try {this.node?.port?.postMessage({epoch:this.epoch,port:null});} catch {}
      this.sensor=null;
    }
    fallback(permanent=false) {
      this.releaseDetector();
      if(permanent){this.unsupported=true;return;}
      this.delay=Math.min(30000,(this.delay||1000)*2);
      this.retryAt=performance.now()+this.delay;
    }
    attach(stream) {
      if(this.closed) return;
      const next=this.ac.createMediaStreamSource(stream);
      next.connect(this.node);
      this.source?.disconnect();this.source=next;
      this.toggle(this.on);
    }
    toggle(on) {
      this.releaseDetector();
      this.on=!!on&&!this.closed;
      this.epoch++;this.index=0;
      this.node?.port?.postMessage(this.on?this.epoch:0);
    }
    close() {
      if(this.closed) return;
      this.releaseDetector();
      this.closed=true;this.on=false;
      this.source?.disconnect();
      if(this.node?.port) {
        this.node.port.onmessage=null;this.node.port.postMessage(-1);
        this.node.port.close();this.node.onprocessorerror=null;
      } else if (this.node) this.node.onaudioprocess=null;
      this.node?.disconnect();this.zero?.disconnect();
      this.source=this.node=this.zero=null;
    }
  }

  // Lightweight onset/offset detection for live transcription in WebRTC.
  // An acoustic endpoint only commits a *chunk*. It never grants a reply.
  // Semantic, context and explicit hold decisions remain with Voice Sense.
  class Endpoint {
    constructor() {
      const Detector=window.WarmthVoiceSense?.QuietGate;
      this.quietGate=Detector&&new Detector();
      this.floor=.0024;this.preRoll=new Float32Array(14);this.reset();
    }
    reset() {
      this.on=false;this.burst=this.age=this.quiet=this.voiced=this.since=0;
      this.spread=0;this.peak=0;this.unverified=false;
      this.scored=this.strong=this.likely=this.sustained=0;
      this.preRoll.fill(0);this.next=0;
    }
    // Silero can assign even a sneeze a high score for one or two
    // frames. Before a transcript, require sustained evidence to *cancel*
    // an answer. An acoustic duck can still happen on the first burst.
    get confirmed(){
      return this.strong>=12||this.likely>=22||this.sustained>=32||
        !this.scored&&!this.unverified&&this.voiced>=860;
    }
    support(confidence) {
      if(confidence==null)return;
      this.scored++;
      if(confidence>=.985)this.strong++;
      if(confidence>=.90)this.likely++;
      if(confidence>=.56)this.sustained++;
    }
    // A 32 ms score arrives on a different clock from 20 ms PCM.
    // Keep 280 ms of levels, not audio. A late VAD can confirm a
    // syllable in the first 100 ms of silence. When the worker stalls,
    // only backdate a start that already passed the acoustic gate.
    shortStart(rms,playing,confidence,started) {
      const levels=this.preRoll;
      levels[this.next]=playing?rms:0;
      this.next=(this.next+1)%levels.length;
      if(!playing)return false;
      const strong=confidence>=.72,soft=confidence>=.58&&this.quietGate?.overlap?.recent;
      if(!started&&!strong&&!soft)return false;
      let peak=0,low=1,count=0,age=0,quiet=0,gap=0;
      for(let i=1;i<=levels.length;i++) {
        const v=levels[(this.next+levels.length-i)%levels.length];
        if(!v) {
          if(!count)quiet+=20;
          if(++gap>(count?2:5))break;
          continue;
        }
        gap=0;count++;peak=Math.max(peak,v);low=Math.min(low,v);age=i*20;
      }
      // A single flat vowel peak can fail the crest test and subtract
      // two frames from burst. If onset already passed the normal gate,
      // include the preceding shaped frames in the duration.
      if(count<(started?3:5)||low>.84*peak)return false;
      // A medium score needs a changing envelope, prior overlap
      // evidence and at least 140 ms of speech-like energy.
      if(!strong&&!started&&(count<7||low>.72*peak))return false;
      this.age=age;this.quiet=quiet;this.peak=peak;
      this.spread=1-low/peak;
      this.voiced=Math.min(age-quiet,count*20+40);
      return true;
    }
    push(audio,rate,opts) {
      let sum=0,peak=0,cross=0;
      for(let i=0;i<audio.length;i++) {
        const v=audio[i];
        sum+=v*v;peak=Math.max(peak,Math.abs(v));
        if (i&&(v<0)!==(audio[i-1]<0))cross++;
      }
      const rms=Math.sqrt(sum/audio.length),crest=peak/Math.max(1e-6,rms);
      const zc=cross*rate/(2*audio.length);
      const factor=opts.prefs?.sensitivity==="fast"?.83:opts.prefs?.sensitivity==="patient"?1.2:1;
      const threshold=Math.max(.0055,this.floor*(this.on?1.75:2.6))*factor;
      // Suppress very brief ticks, stationary tones and wideband noise.
      // Uncertain frames can extend a vowel but cannot start a new turn.
      const start=zc>=50&&zc<=3900&&crest>1.51&&crest<7.7;
      const soft=this.quietGate?.push(audio,rate,rms,this.on,opts.playing,opts.prefs?.nonverbal!==false,opts.capture,opts.prefs,opts.sense);
      const confidence=this.quietGate?.score;
      const provisional=confidence==null&&!this.on&&opts.playing;
      const startScore=opts.playing?.9:.52;
      const possible=confidence!=null?confidence>=(this.on?.12:startScore):
        (this.on||opts.prefs?.nonverbal===false||!this.quietGate?.pending)&&(!provisional||zc<3000);
      const quietStart=opts.playing&&confidence>=.94&&rms>=Math.max(.0018,this.floor*1.8);
      const voiced=soft||(quietStart||rms>=threshold)&&(start||this.on&&zc>=55&&zc<4200&&crest>1.48&&crest<9);
      // If the detector drops out mid-answer, energy alone must not
      // discard words. Only duck until we get a transcript or scores.
      const unverified=!!(provisional&&opts.prefs?.nonverbal!==false&&this.quietGate?.activity);
      if(!this.on&&!voiced&&rms<.06) {
        this.floor=limit(this.floor+(rms-this.floor)*(rms<this.floor?.12:.012),.001,.013);
      }
      this.since+=20;
      if (!this.on) {
        this.burst=voiced?Math.min(100,this.burst+20):Math.max(0,this.burst-40);
        const needed=opts.playing&&(confidence>=.95||unverified&&this.quietGate.overlap?.recent)?40:60;
        const started=this.burst>=needed&&possible&&(!unverified||this.quietGate.overlap?.pendingVoice);
        const short=this.shortStart(voiced?rms:0,opts.playing,confidence,started);
        if (!short&&!started) {
          if((!this.burst||!possible)&&this.since>6000) {this.reset();return "clear";}
          return "";
        }
        this.on=true;this.unverified=unverified;this.support(confidence);
        if(!short){this.peak=rms;this.age=this.voiced=this.burst;}
        return "start";
      }
      this.age+=20;
      if (voiced&&possible) {
        this.voiced+=20;this.quiet=0;this.support(confidence);
        this.spread=Math.max(this.spread,Math.abs(this.peak-rms)/Math.max(.0001,this.peak,rms));
        this.peak=Math.max(this.peak,rms);
      } else {
        this.quiet+=20;
        // A pair of brief noises within the same pending transcript
        // should not accumulate into one confident interruption.
        if(this.quiet===140)this.strong=this.likely=this.sustained=0;
      }
      this.quietGate?.observeTurn?.(this.quiet,this.voiced);
      // Long narration is split for ASR. The continuation flag reserves
      // the floor and the clauses are merged into a single user turn.
      if(this.age>=24000) return "split";
      if(this.quiet<140) return voiced&&possible?"voice":"";
      let goal=opts.end||300;
      const type=opts.kind;
      if(type==="question"||type==="resume"||type==="stop") goal=Math.max(150,goal*.55);
      else if(type==="open"||type==="thinking") goal=Math.max(620,goal*1.65);
      else if(opts.rising&&opts.prefs?.prosody) goal+=140;
      if(this.quiet<limit(goal*factor,140,1050))return "";
      if(!type&&(this.voiced<140||this.spread<.08)) return "drop";
      return "commit";
    }
  }

  // Frames are exactly 20 ms at the device sample rate. Area resampling
  // gives 480 samples/packet for 24 kHz mono PCM, also on 44.1 kHz devices.
  function encode(frame) {
    const size=480,ratio=frame.length/size;
    const bytes=new Uint8Array(2*size);
    for(let i=0;i<size;i++) {
      const lo=i*ratio,hi=(i+1)*ratio;
      let sum=0;
      for(let j=Math.floor(lo);j<hi&&j<frame.length;j++)
        sum+=frame[j]*(Math.min(j+1,hi)-Math.max(j,lo));
      const v=limit(Math.round(sum*32768/ratio),-32768,32767);
      bytes[i*2]=v&255;bytes[i*2+1]=v>>8;
    }
    return btoa(String.fromCharCode(...bytes));
  }
  function decode(ac,value) {
    if(typeof value!=="string"||!value||value.length>524288) return;
    const s=atob(value);
    if (!s.length||s.length%2) return;
    const buffer=ac.createBuffer(1,s.length/2,24000),x=buffer.getChannelData(0);
    for(let j=0;j<x.length;j++) {
      const n=s.charCodeAt(j*2)+(s.charCodeAt(j*2+1)<<8);
      x[j]=(n>=32768?n-65536:n)/32768;
    }
    return buffer;
  }
  // Socket audio is rendered locally. Only count time actually past the
  // audio clock when truncating an interrupted item, excluding jitter gaps.
  class Playout {
    constructor(ac,ended) {
      this.ac=ac;this.ended=ended;this.lead=.036;
      this.gain=ac.createGain();this.gain.gain.value=0;
      this.meter=ac.createAnalyser();this.meter.fftSize=1024;
      this.gain.connect(this.meter).connect(ac.destination);
      this.wave=new Float32Array(this.meter.fftSize);
      this.queue=[];this.reset();
    }
    spectrum(bins) {this.meter.getByteFrequencyData(bins);}
    level() {
      this.meter.getFloatTimeDomainData(this.wave);
      let sum=0;for (const x of this.wave) sum+=x*x;
      return Math.sqrt(sum/this.wave.length);
    }
    mute(muted) {this.gain.gain.value=muted?0:1;}
    reset() {
      this.item=this.row=this.heldAt=null;
      this.index=this.played=this.at=0;
    }
    schedule(piece) {
      const node=this.ac.createBufferSource();
      node.buffer=piece.buffer;node.connect(this.gain);
      piece.node=node;
      piece.start=this.at;this.at+=piece.duration;
      node.onended=()=>{
        const i=this.queue.indexOf(piece);
        // A queued event from the previous node can outlive a hold.
        if(i<0||piece.node!==node)return;
        this.queue.splice(i,1);this.played+=piece.duration;
        node.disconnect();piece.node=null;
        if(!this.queue.length&&this.row?.done)this.finish(this.row);
      };
      node.start(piece.start,piece.offset);
    }
    enqueue(row,e,adapt) {
      if(this.row&&row!==this.row) return false;
      const ac=this.ac,buffer=decode(ac,e.delta);
      const now=this.heldAt??ac.currentTime;
      if(!buffer||!e.item_id||Math.max(this.at-now,0)+buffer.duration>90)return false;
      if(this.item&&this.item!==e.item_id) return false;
      this.row=row;this.item=e.item_id;this.index=e.content_index||0;
      const piece={buffer,node:null,offset:0,duration:buffer.duration};
      this.queue.push(piece);
      if(this.heldAt!==null) {
        this.at+=piece.duration;return true;
      }
      if(this.at<now+.004) {
        if(this.at&&adapt) this.lead=Math.min(.115,this.lead+.015);
        this.at=now+(adapt?this.lead:.036);
      } else if (adapt) this.lead=Math.max(.025,this.lead-.0006);
      this.schedule(piece);return true;
    }
    // A provisional interruption cannot throw away a syllable. Freeze
    // at the audio clock, stop scheduled nodes and retain just their
    // unplayed tails. New arrivals remain bounded by the same 90 s cap.
    hold() {
      if(this.heldAt!==null||!this.row)return;
      const now=this.heldAt=this.ac.currentTime;
      this.at=now;
      for(const piece of this.queue) {
        const {node,start,buffer}=piece;
        const heard=Math.floor(limit(now-start,0,piece.duration)*buffer.sampleRate+1e-6)/buffer.sampleRate;
        this.played+=heard;
        piece.offset+=heard;
        piece.duration=Math.max(0,buffer.duration-piece.offset);
        this.at+=piece.duration;
        piece.node=null;node.onended=null;
        try{node.stop();}catch{}
        node.disconnect();
      }
      this.queue=this.queue.filter(p=>p.duration>.5/p.buffer.sampleRate);
    }
    resume() {
      if(this.heldAt===null)return;
      this.heldAt=null;
      this.at=this.ac.currentTime+.006;
      for(const piece of this.queue)this.schedule(piece);
      if(!this.queue.length&&this.row?.done)this.finish(this.row);
    }
    finish(row) {
      if(row!==this.row||this.queue.length||this.heldAt!==null) return;
      this.reset();this.ended(row);
    }
    stop() {
      const now=this.ac.currentTime;
      let played=this.played;
      for(const {node,start,duration} of this.queue) {
        if(!node)continue;
        played+=limit(now-start,0,duration);
        node.onended=null;
        try{node.stop();}catch{}
        node.disconnect();
      }
      this.queue.length=0;
      const out=this.item?{type:"conversation.item.truncate",item_id:this.item,content_index:this.index,
        audio_end_ms:Math.max(0,Math.floor(1000*played))}:null;
      this.reset();
      return out;
    }
    close() {this.stop();this.gain.disconnect();this.meter.disconnect();}
  }
  window.WarmthVoiceLink=Object.freeze({Capture,Endpoint,encode,Playout});
})();

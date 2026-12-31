// Audio rendering thread. No networking, language scoring or persistent audio.
// Discard a partially filled frame when capture stops or changes device.
class WarmthCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.length=Math.max(1,Math.round(sampleRate/50));
    this.epoch=0;
    this.port.onmessage=({data})=>{
      if(typeof data==="object") {
        if(!this.block || data.epoch!==this.epoch) {data.port?.close();return;}
        this.drop();
        if(data.port) this.bind(data.port,data.ticket,data.early);
        return;
      }
      this.drop();
      this.epoch=data;
      this.block=data>0?new Float32Array(this.length):null;
      this.i=0;
    };
  }
  drop() {
    if(this.link){this.link.onmessage=null;this.link.close();}
    this.link=null;this.score=null;
  }
  bind(port,ticket,early) {
    this.link=port;this.ticket=ticket;
    this.seq=this.at=this.outstanding=this.last=0;
    port.onmessage=({data})=>{
      if(this.link!==port)return;
      this.outstanding--;
      this.last=data.seq;
      if(Number.isFinite(data.score)){
        const score=data.score,prior=this.score??0;
        this.score=score;this.at=data.seq;
        // A rising score belongs to the last PCM block, never a new
        // one. The page can lower playback before the next 20 ms tick.
        if(early&&this.seq===data.seq&&
           ((prior<.42&&score>=.42)||(prior<.68&&score>=.68)))
          this.port.postMessage({confidence:score,epoch:this.epoch,ticket,seq:this.seq,end:this.end});
      }
    };
  }
  // Do not run inference on the rendering thread or wait for an answer.
  // Responses carry their audio-frame number, independent of the page clock.
  detect(audio,packet) {
    const seq=++this.seq;
    if(this.outstanding<6) {
      try {this.link.postMessage({seq,audio});this.outstanding++;}
      catch {this.drop();return;}
    }
    packet.ticket=this.ticket;
    packet.seq=seq;this.end=packet.end;
    packet.score=seq-this.at<=6?this.score:null;
    packet.stalled=seq-this.last>25;
  }
  process(inputs,outputs) {
    if(this.epoch<0) return false;
    const x=inputs[0]?.[0];
    if(!this.block) return true;
    // Engines can omit the input channel entirely during digital silence.
    // Count the render quantum anyway so an open utterance can endpoint.
    const count=x?.length||outputs[0]?.[0]?.length||128;
    for (let i=0;i<count;i++) {
      this.block[this.i++]=x?.[i]||0;
      if (this.i===this.length) {
        const audio=this.block;
        const packet={audio,epoch:this.epoch,end:currentTime+(i+1)/sampleRate};
        if(this.link)this.detect(audio,packet);
        this.port.postMessage(packet,[audio.buffer]);
        this.i=0;this.block=new Float32Array(this.length);
      }
    }
    return true;
  }
}
registerProcessor("warmth-capture",WarmthCapture);

// Remote AI audio only. Run in the same render graph as the capture clock,
// with no additional read-ahead on the normal path. A possible interruption
// temporarily delays playback. No samples leave the render thread.
class WarmthAnswer extends AudioWorkletProcessor {
  constructor() {
    super();
    this.fifo=new Float32Array(Math.ceil(sampleRate*2));
    this.clear();
    this.port.onmessage=({data})=>{
      if(this.closed)return;
      if(data==="close"){this.clear();this.closed=true;return;}
      if(data==="stop"){this.clear();return;}
      if(data.op==="start"){this.clear();this.id=data.id;return;}
      if(!this.id)return;
      if(data==="end")this.draining=true;
      if(data==="hold"||data==="resume") {
        this.hold=data==="hold";this.warned=false;
        if(this.hold)this.update("held");
      }
    };
  }
  clear(){
    this.fifo.fill(0);
    this.id=this.n=this.read=this.count=this.quiet=this.since=0;
    this.draining=this.hold=this.started=this.warned=false;
  }
  update(type){
    this.port.postMessage({id:this.id,type,queued:this.n,played:this.count});
  }
  process(inputs,outputs){
    if(this.closed)return false;
    const out=outputs[0][0];
    if(!this.id)return true;
    const x=inputs[0]?.[0],size=out.length,data=this.fifo,cap=data.length;
    if(!this.draining){
      if(!this.hold&&!this.n){
        if(x)out.set(x);
      } else {
        // Never grow the queue, loop a syllable or play a stale answer
        // if the page was frozen while a possibly ambiguous sound persisted.
        if(this.hold&&this.n+size>cap) {
          this.update("overflow");this.clear();return true;
        }
        for(let i=0;i<size;i++){
          if(!this.hold&&this.n) {
            out[i]=data[this.read];data[this.read]=0;
            this.read=(this.read+1)%cap;this.n--;
          }
          data[(this.read+this.n)%cap]=x?x[i]:0;this.n++;
        }
      }
    } else if(!this.hold) {
      const n=Math.min(size,this.n);
      for(let i=0;i<n;i++) {
        out[i]=data[this.read];data[this.read]=0;
        this.read=(this.read+1)%cap;
      }
      this.n-=n;
    }
    if(!this.hold) {
      let peak=0;
      for(let i=0;i<size;i++)peak=Math.max(peak,Math.abs(out[i]));
      if(peak>.001)this.started=true;
      if(this.started)this.count+=size;
      this.quiet=peak>.0005?0:this.quiet+size;
      // Pay back delay only in near-silence, never change voice pitch.
      // Keep at least 100 ms of each pause and one quantum of lead-in.
      if(!this.draining&&this.quiet>sampleRate*.1&&this.n>2*size){
        let silent=true;
        for(let i=0;i<2*size;i++)if(Math.abs(data[(this.read+i)%cap])>.0005){silent=false;break;}
        if(silent){
          for(let i=0;i<size;i++)data[(this.read+i)%cap]=0;
          this.read=(this.read+size)%cap;this.n-=size;
        }
      }
    }
    // Repeated ambiguous cues can fill the queue even when each hold
    // is short. Budget enough headroom for the controller to release it.
    if(this.hold&&!this.warned&&this.n>=sampleRate*1.52){
      this.warned=true;this.update("pressure");
    }
    if(this.draining&&!this.n){this.update("ended");this.clear();}
    else if(this.n&&!this.hold&&(this.since+=size)>=sampleRate*.06){
      this.since=0;this.update("playing");
    }
    return true;
  }
}
registerProcessor("warmth-answer",WarmthAnswer);

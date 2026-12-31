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
        if(data.port) this.bind(data.port,data.ticket);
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
  bind(port,ticket) {
    this.link=port;this.ticket=ticket;
    this.seq=this.at=this.outstanding=this.last=0;
    port.onmessage=({data})=>{
      if(this.link!==port)return;
      this.outstanding--;
      this.last=data.seq;
      if(Number.isFinite(data.score)){this.score=data.score;this.at=data.seq;}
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

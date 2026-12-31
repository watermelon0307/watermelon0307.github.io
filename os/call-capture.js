// Audio rendering thread. No networking, language scoring or persistent audio.
// Discard a partially filled frame when capture stops or changes device.
class WarmthCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.length=Math.max(1,Math.round(sampleRate/50));
    this.epoch=0;
    this.port.onmessage=({data})=>{
      this.epoch=data;
      this.block=data>0?new Float32Array(this.length):null;
      this.i=0;
    };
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
        this.port.postMessage({audio,epoch:this.epoch,end:currentTime+(i+1)/sampleRate},[audio.buffer]);
        this.i=0;this.block=new Float32Array(this.length);
      }
    }
    return true;
  }
}
registerProcessor("warmth-capture",WarmthCapture);

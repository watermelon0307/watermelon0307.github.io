// Loaded only for the duration of an explicitly started microphone take.
// No echo to the output. The editor also limits elapsed time on the main thread.
class Capture extends AudioWorkletProcessor {
  constructor(){
    super();
    this.block=new Float32Array(1024);
    this.n=0;this.left=sampleRate*7;
    this.port.onmessage=()=>{this.left=0;};
  }
  process(inputs){
    const channel=inputs[0]?.[0];
    if(!this.left)return false;
    if(channel)for(let i=0;i<channel.length&&this.left>0;i++){
      this.block[this.n++]=channel[i];this.left--;
      if(this.n===this.block.length){
        this.port.postMessage(this.block,[this.block.buffer]);
        this.block=new Float32Array(1024);this.n=0;
      }
    }
    return this.left>0;
  }
}
registerProcessor('warmth-take-mic',Capture);

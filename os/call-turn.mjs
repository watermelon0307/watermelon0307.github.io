// One window per live AI microphone. An estimate is handed to ASR as a
// small, mutable ticket. There is no promise to wait for in a turn decision.
// This module never requests a device, starts speech, or sends a recording.
import {turnPack} from "./call-pack.mjs";

const size=8*16000,pre=3200;
export class TurnWindow{
  constructor(model){
    this.model=model;this.slow=0;
    this.ring=new Int16Array(size);
    this.clear();
  }
  clear(){
    this.n=this.pos=0;
    this.hint=null;
    this.ring.fill(0);
  }
  // A raw frame remains in the rolling window for at most eight seconds
  // during speech, or 200 ms of pre-roll while waiting for an onset.
  push(x,hz,active){
    if(this.closed)return;
    const length=Math.round(x.length*16000/hz);
    if(!(length>0&&length<=1600&&x.length>=1)){this.clear();return;}
    const scale=x.BYTES_PER_ELEMENT===2?1:32768;
    const stride=x.length/length;
    for(let i=0;i<length;i++){
      // Area average for common 48, 44.1 and 24 kHz input. Preserve the
      // exact signed sample on the 16 kHz device transcription path.
      let v;
      if(stride===1)v=x[i];
      else{
        const start=i*stride,end=(i+1)*stride;
        v=0;
        for(let j=Math.floor(start);j<end&&j<x.length;j++)
          v+=x[j]*(Math.min(j+1,end)-Math.max(j,start));
        v/=stride;
      }
      this.ring[this.pos]=Math.max(-32768,Math.min(32767,Math.round(v*scale)));
      if(!active)this.ring[(this.pos+size-pre)%size]=0;
      this.pos=(this.pos+1)%size;
    }
    this.n=Math.min(active?size:pre,this.n+length);
  }
  // Use the VAD's own end of speech, not a second energy threshold.
  // Revoke this pause if the speaker continues. No backlog, and never
  // run an inference on every frame of silence.
  observe(quiet,voiced){
    if(this.closed)return;
    if(!quiet){this.hint=null;return;}
    if(this.hint||quiet<80||quiet>260||voiced<260||this.n<4800||this.model.busy)return;
    const trim=Math.max(0,Math.round((quiet-60)*16));
    if(this.n-trim<4800)return;
    const n=this.n-trim,from=(size+this.pos-this.n)%size;
    const data=new Int16Array(n);
    const count=Math.min(n,size-from);
    data.set(this.ring.subarray(from,from+count));
    if(count<n)data.set(this.ring.subarray(0,n-count),count);
    const hint=this.hint={};
    const at=performance.now();
    this.model.decode(data).then(score=>{
      if(this.closed||!Number.isFinite(score)||score<0||score>1)return;
      const ms=Math.round(performance.now()-at);
      // Late work must never influence a subsequent pause or decision.
      if(ms<=1300)Object.assign(hint,{score,ms});
      if(ms>1300&&++this.slow>=2)this.close();
    }).catch(()=>this.close());
  }
  finish(valid){
    const hit=valid?this.hint:null;
    this.clear();
    return hit;
  }
  close(){
    if(this.closed)return;
    this.closed=true;this.clear();
    this.model.close();
  }
}

export async function open(signal){
  const model=await turnPack.open(signal);
  if(signal.aborted){model.close();return;}
  const capture=new TurnWindow(model);
  signal.addEventListener("abort",()=>capture.close(),{once:true});
  return capture;
}

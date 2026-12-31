// One window per live AI microphone. An estimate is handed to ASR as a
// small, mutable ticket. There is no promise to wait for in a turn decision.
// This module never requests a device, starts speech, or sends a recording.
import {turnPack,widePack,soundPack} from "./call-pack.mjs";

// Shared sampler, never shared audio. Each detector owns its window
// and can discard it without affecting the other task or the recognizer.
class SampleWindow{
  constructor(model,size,pre){
    this.model=model;this.slow=0;this.pre=pre;
    this.ring=new Int16Array(size);
    this.n=this.pos=0;
  }
  clear(){
    this.n=this.pos=0;
    this.ring.fill(0);
  }
  push(x,hz,active){
    if(this.closed)return;
    const size=this.ring.length,pre=this.pre;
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
  copy(n){
    const size=this.ring.length,from=(size+this.pos-this.n)%size;
    const data=new Int16Array(n);
    const count=Math.min(n,size-from);
    data.set(this.ring.subarray(from,from+count));
    if(count<n)data.set(this.ring.subarray(0,n-count),count);
    return data;
  }
  close(){
    if(this.closed)return;
    this.closed=true;this.clear();
    this.model.close();
  }
}

export class TurnWindow extends SampleWindow{
  constructor(model){super(model,8*16000,3200);this.hint=null;}
  clear(){super.clear();this.hint=null;}
  // Use the VAD's own end of speech, not a second energy threshold.
  // Revoke this pause if the speaker continues. No backlog, and never
  // run an inference on every frame of silence.
  observe(quiet,voiced){
    if(this.closed)return;
    if(!quiet){this.hint=null;return;}
    if(this.hint||quiet<80||quiet>260||voiced<260||this.n<4800||this.model.busy)return;
    const trim=Math.max(0,Math.round((quiet-60)*16));
    if(this.n-trim<4800)return;
    const data=this.copy(this.n-trim);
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
}

// A soft veto for brief sounds with strong non-speech evidence. Keep only
// the most recent 975 ms of PCM. A missing or slow model has no vote.
// Ticket ownership follows a single pause, also when ASR runs later.
export class SoundWindow extends SampleWindow{
  constructor(model){super(model,15600,4000);this.clear();}
  clear(){super.clear();this.hint=this.lead=null;this.span=0;}
  push(x,hz,active){
    if(active&&!this.closed)this.span+=Math.round(x.length*16000/hz);
    super.push(x,hz,active);
  }
  observe(quiet,voiced){
    if(this.closed)return;
    const lead=this.lead,offset=this.span-(lead?.end||0);
    if(!quiet){
      this.hint=null;
      // An isolated sound can span more than one window. Keep only
      // the verdict on its leading audio, never more than 975 ms of PCM.
      // Stop at the first uncertain slice, gap or two leading slices.
      if(voiced<=1000||this.n!==this.ring.length||this.model.busy)return;
      if(!lead ? this.span>1080*16 :
        (!lead.noise||lead.count>=2||offset<820*16||offset>this.ring.length))return;
      this.measure(this.lead={end:this.span,count:(lead?.count||0)+1});
      return;
    }
    if(this.hint||quiet<80||quiet>260||voiced<140||this.n<2560||this.model.busy)return;
    // Do not reject a fragmented phrase by looking only at its last
    // syllable, even when it contains less than one second of voicing.
    if((voiced>1000||this.span>1200*16)&&(!lead?.noise||offset>this.ring.length))return;
    this.measure(this.hint={});
  }
  measure(hint){
    const at=performance.now();
    this.model.decode(this.copy(this.n)).then(noise=>{
      if(this.closed)return;
      if(performance.now()-at>400){
        if(++this.slow>=2)this.close();
      }else if(noise===true)hint.noise=true;
    }).catch(()=>this.close());
  }
  finish(valid){
    const hit=valid?this.hint:null;
    this.clear();
    return hit;
  }
}

// Optional SpeechBrain VoxLingua107 acoustic preview. A language label is
// never an identity, transcription, calibrated probability or reply command.
const first=1640*16,last=2700*16;
export class LanguageWindow extends SampleWindow{
  constructor(model){super(model,last,140*16);this.clear();}
  clear(){
    super.clear();
    this.ticket=null;this.offered=false;this.prior=null;this.voiced=0;
  }
  feed(x,hz,active,playing,session,score){
    if(this.closed)return;
    if(!session||session.closed||playing||performance.now()<this.cooldown){
      if(this.n||this.ticket)this.clear();
      return;
    }
    if(!active){
      if(this.ticket)this.clear();
      this.push(x,hz,false);
      return;
    }
    if(this.ticket&&this.ticket.sequence!==session.sequence)this.clear();
    const turn=this.ticket??={sequence:session.sequence};
    if(!session.active||session.previewed||this.offered){
      if(this.n)super.clear();
      return;
    }
    this.push(x,hz,true);
    if(score>=.52)this.voiced+=x.length/hz;
    const size=this.prior?last:first;
    if(this.n<size||this.model.busy||this.voiced<.30)return;
    const data=this.copy(size);
    const start=performance.now();
    if(size===last){this.offered=true;super.clear();}
    this.model.decode(data).then(({code,weight})=>{
      const ms=performance.now()-start;
      if(this.closed)return;
      // Drop late work instead of queuing it behind the next turn.
      if(ms>950){
        if(++this.slow>=2){
          this.clear();this.slow=0;this.cooldown=performance.now()+30000;
        }else if(this.ticket===turn)this.offered=true;
        return;
      }
      this.slow=0;
      if(this.ticket!==turn||session.sequence!==turn.sequence||session.previewed||
         !session.active||session.closed)return;
      if(weight>=.995||weight>=.98&&code===this.prior){
        this.offered=true;
        super.clear();
        session.acousticPreview(code,true);
      }else this.prior=code;
    }).catch(()=>this.close());
  }
}

async function attach(signal,pack,Window){
  const model=await pack.open(signal);
  if(signal.aborted){model.close();return;}
  const capture=new Window(model);
  signal.addEventListener("abort",()=>capture.close(),{once:true});
  return capture;
}
export const open=signal=>attach(signal,turnPack,TurnWindow);
export const openSound=signal=>attach(signal,soundPack,SoundWindow);
export const openLanguage=signal=>attach(signal,widePack,LanguageWindow);

import {ScorePlayer} from './music.mjs';
import {checked,originalBytes} from './original.mjs';
import {dialAt,dialBands} from './dial-plan.mjs';

function dispose(source,out){
  try{source?.stop();}catch{}
  source?.disconnect();
  out?.disconnect();
}

// Keep a maximum of three compressed originals and one decoded recording.
// Release the decoded audio as soon as the story ends. Device copies are
// accessed on demand only in the app, never written from this player.
export class Receiver {
  constructor({band='sun',read,root=new URL('./',import.meta.url),paint,visible}){
    this.band=band;
    this.read=read;
    this.root=root;
    this.paint=paint;
    this.visible=visible;
    this.score=new ScorePlayer(()=>this.next(),2.5);
    this.copies=new Map();
    this.minutes=24;
    this.status='idle';
  }
  volume(percent){
    this.score.volume(percent);
    if(this.out)this.out.gain.setTargetAtTime(this.score.level,this.score.context.currentTime,.02);
  }
  timer(minutes){
    if(![0,8,24,48].includes(minutes))return;
    this.minutes=minutes;
    this.cap=null;
    if(this.run){
      this.arm();
      if(this.status!=='starting')this.tick();
    }else this.display();
  }
  arm(){
    const time=this.position();
    if(!this.minutes){
      const end=dialAt(this.band,time).end;
      this.run.cut=performance.now()+end-time;
      this.run.wall=Date.now()+end-time;
      this.run.last=end;
      return;
    }
    // A sleep timer belongs to this listening session. Rewinding,
    // pausing, a late decoder or a change of window cannot extend it.
    this.cap??=this.deadline(this.minutes*60000);
    Object.assign(this.run,this.cap,{last:null});
  }
  deadline(span){
    return {cut:performance.now()+span,wall:Date.now()+span};
  }
  left(){
    const cap=this.run||this.cap;
    if(!cap)return 0;
    return Math.max(0,Math.ceil(Math.min(cap.cut-performance.now(),cap.wall-Date.now())));
  }
  point(){
    const delayed=this.held!=null||this.run?.anchor!=null;
    return {band:this.band,ms:delayed?this.position():null,minutes:this.minutes,
      volume:Math.round(this.score.level*100),until:this.cap?Date.now()+this.left():null};
  }
  accept({ms,minutes,volume,until}){
    this.volume(volume);
    this.minutes=minutes;
    this.cap=until==null?null:this.deadline(until-Date.now());
    this.held=ms;
    if(ms!=null)this.status='paused';
  }
  expired(){
    if(!this.cap||this.left())return false;
    this.trim('finished',false);
    return true;
  }
  position(){
    if(this.run?.anchor!=null){
      return this.run.anchor+(this.run.since==null?0:Math.floor(performance.now()-this.run.since));
    }
    return this.held??Date.now();
  }
  display(){
    if(!this.run)this.expired();
    const at=this.position();
    this.paint({band:this.band,active:!!this.run,status:this.status,
      delayed:this.held!=null||this.run?.anchor!=null,at,item:dialAt(this.band,at),
      waiting:this.progress,remaining:this.left()});
  }
  clearRecording(){
    if(this.pending){
      clearTimeout(this.pending.timer);
      this.pending.cancel.abort();
      this.pending=null;
    }
    this.progress=null;
    dispose(this.source,this.out);
    this.source=null;
    this.out=null;
    this.decoded=null;
  }
  trim(status,keep,restart=false){
    const at=keep?this.position():null;
    clearTimeout(this.pulse);
    clearTimeout(this.unlock);
    if(!keep&&!restart)this.cap=null;
    this.run=null;this.held=at;
    this.clearRecording();
    this.score.release();
    this.status=status;
  }
  pause(status='paused'){
    if(this.run)this.trim(status,true);
    this.display();
  }
  stop(){
    this.trim('idle',false);
    this.display();
  }
  change(band){
    if(typeof band!=='string'||!Object.hasOwn(dialBands,band)||this.band===band)return;
    this.trim('idle',false);
    this.band=band;
    this.copies.clear();
    this.display();
  }
  destroy(){
    this.trim('idle',false);
    this.copies.clear();
  }
  async play(from=null){
    if(!this.visible())return;
    if(this.expired()){this.display();return;}
    this.trim('starting',false,true);
    const run=this.run={anchor:from,since:null};
    this.arm();
    this.display();
    this.unlock=setTimeout(()=>{if(run===this.run)this.pause('sound');},6000);
    try{
      if(!await this.score.enable()||this.run!==run)return;
      clearTimeout(this.unlock);
      if(!this.visible()){this.pause();return;}
      this.tick();
    }catch{
      if(this.run===run)this.pause('sound');
    }
  }
  next(){
    if(!this.run)return;
    clearTimeout(this.pulse);
    this.pulse=setTimeout(()=>this.tick(),25);
  }
  async fetch(story,job){
    const {signal}=job.cancel;
    const id=story.id;
    if(this.copies.has(id))return this.copies.get(id);
    if(this.read){
      let local;
      try{local=await this.read(id);}catch{}
      checked(signal);
      if(local)return local;
    }
    const url=new URL(story.src,this.root);
    if(url.origin!==location.origin||!/^https?:$/.test(url.protocol))throw Error('network');
    const data=await originalBytes(story,url,{signal,progress:(n,total)=>{
      if(job===this.pending)this.progress=Math.floor(100*n/total);
    }});
    checked(signal);
    this.copies.set(id,data);
    return data;
  }
  async load(item){
    this.clearRecording();
    const job=this.pending={start:item.start,cancel:new AbortController()};
    job.timer=setTimeout(()=>{
      if(this.pending===job)this.pause('timeout');
    },35000);
    try{
      const data=await this.fetch(item.story,job);
      if(this.pending!==job)return;
      this.progress=100;
      // decodeAudioData cannot be aborted. Do not let rapid taps leave a
      // queue of full-size decodes for stations no longer being heard.
      if(this.decoding)await this.decoding.catch(()=>{});
      if(this.pending!==job)return;
      const Decoder=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext;
      const decoder=Decoder?new Decoder(1,1,24000):this.score.context;
      // The native decoder takes ownership of the input ArrayBuffer.
      let buffer;
      try{
        this.decoding=decoder.decodeAudioData(data.slice().buffer);
        buffer=await this.decoding;
      }finally{this.decoding=null;}
      if(this.pending!==job)return;
      if(Math.abs(buffer.duration*1000-item.story.total)>150)
        throw Error('damaged');
      this.progress=null;
      clearTimeout(job.timer);this.pending=null;
      this.decoded={start:item.start,buffer};
      this.tick();
    }catch(e){
      if(this.pending===job)this.pause(e.message==='damaged'?'damaged':'network');
    }
  }
  voice(ctx,at,item){
    const span=(item.end-at)/1000;
    if(!this.source||Math.abs((ctx.currentTime-this.start)-(at-item.start)/1000)>.35){
      dispose(this.source,this.out);
      const source=this.source=ctx.createBufferSource();
      this.out=ctx.createGain();
      this.out.gain.value=this.score.level;
      this.out.connect(ctx.destination);
      source.buffer=this.decoded.buffer;
      source.connect(this.out);
      this.start=ctx.currentTime-(at-item.start)/1000;
      if(span>.01)source.start(0,(at-item.start)/1000,span);
    }
  }
  tick(){
    const run=this.run;
    if(!run)return;
    clearTimeout(this.pulse);
    const ctx=this.score.context;
    if(!this.visible()){this.pause();return;}
    const at=this.position(),left=this.left();
    if(!left||run.last!=null&&at>=run.last){
      this.trim('finished',false);
      this.display();
      return;
    }
    if(ctx?.state!=='running'){this.pause('sound');return;}
    const item=dialAt(this.band,at);
    try{
      if(item.story&&this.decoded?.start!==item.start){
        this.score.stop();
        this.status='loading';
        if(run.anchor!=null){run.since=null;run.anchor=at;}
        if(this.pending?.start!==item.start)this.load(item);
      }else{
        if(run.anchor!=null&&run.since==null)run.since=performance.now();
        this.status='playing';
        if(item.story)this.voice(ctx,at,item);
        else{
          if(this.pending||this.decoded)this.clearRecording();
          this.score.sync({seq:item.start,track:item.track,cue:new Date(item.start).toISOString()},at);
        }
      }
    }catch{this.pause('sound');return;}
    this.display();
    this.pulse=setTimeout(()=>this.tick(),Math.max(10,Math.min(200,item.end-at,left)));
  }
}

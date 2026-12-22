// Nine original sixteen-bar sketches. Each audio event is synthesised
// locally. No material, microphone stream or external player is downloaded.
export const lengthMs=48000;
export const baseTracks=['orbit','paper','signal'];
export const trackNames=Object.freeze({
  rain:'雨巷散步',sunrise:'第一班晨車',pool:'潮池倒影',kite:'風箏越過山',midnight:'午夜留聲機',
  garden:'植物睡前',orbit:'近地軌道',paper:'紙飛機',signal:'海岸訊號'
});

// Take a copy of a user-picked sequence. Only score IDs can cross the
// window boundary. Do not accept names, captions, media URLs or file IDs.
export function albumTracks(ids){
  const names=Object.keys(trackNames);
  if(!Array.isArray(ids)||!ids.length||ids.length>names.length)return null;
  const copy=[];
  for(let i=0;i<ids.length;i++){
    const k=ids[i];
    if(!Object.hasOwn(ids,i)||!names.includes(k)||copy.includes(k))return null;
    copy.push(k);
  }
  return copy;
}
export function albumPoint(ids,track,offset,ended=false){
  const tracks=albumTracks(ids);
  if(!tracks)return null;
  const index=tracks.indexOf(track);
  const ms=ended||index<0?0:index*lengthMs+
    (Number.isFinite(offset)?Math.round(Math.max(0,Math.min(lengthMs-1,offset))):0);
  return {tracks,ms};
}

// Only the current slot and the next eight songs are actionable. The
// clock is anchored to a fresh server response by AirSession.
export function deckAt(s,now){
  const deck=s?.mix?.v===1?s.mix:null;
  const end=Date.parse(s?.started)+10800000;
  const idle={cue:null,index:-1,queue:[]};
  if(s?.phase!=='live'||!Number.isFinite(now)||now>=end)return idle;
  const run=deck?deck.run:s.music&&{...s.music,tracks:[s.music.track]};
  const start=Date.parse(run?.cue);
  if(run&&Number.isFinite(start)&&Array.isArray(run.tracks)){
    const index=Math.max(0,Math.floor((now-start)/lengthMs));
    const track=run.tracks[index];
    if(Object.hasOwn(scores,track)){
      const at=start+lengthMs*index;
      return {index,cue:{seq:run.seq+'-'+index,track,cue:new Date(at).toISOString(),
        lengthMs:Math.min(lengthMs,end-at)},queue:run.tracks.slice(index+1,index+9)};
    }
  }
  return {...idle,queue:Array.isArray(deck?.queue)?deck.queue.slice(0,8):[]};
}

// Preserve authored IDs on the server. For replay only, interleave the
// reached cue times with the actual text entries. Never synthesize posts.
export function timeline(entries){
  return entries.flatMap(e=>{
    if(e.kind!=='play'||!e.played)return [e];
    return e.played.tracks.flatMap((track,i)=>{
      const duration=Math.min(lengthMs,e.played.ms-i*lengthMs);
      if(duration<=0||!Object.hasOwn(scores,track))return [];
      const cue=new Date(Date.parse(e.cue)+i*lengthMs).toISOString();
      return [{...e,played:undefined,at:cue,cue,track,seq:e.seq+'-'+i,lengthMs:duration}];
    });
  }).sort((l,r)=>Date.parse(l.at)-Date.parse(r.at));
}
export const scores={
  orbit:{root:47,changes:[0,5,9,7],steps:[0,2,4,1,3,4,2,1],line:[11,14,7,9,12,7,11,9,14,16,14,12,7,9,4,7],wave:'sine'},
  paper:{root:44,changes:[0,9,5,7],steps:[0,4,1,2,4,1,3,2],line:[7,9,12,11,9,4,2,7,9,14,16,11,7,4,9,7],wave:'triangle'},
  signal:{root:49,changes:[5,7,4,9],steps:[4,1,3,1,4,2,3,0],line:[12,16,14,9,11,14,12,7,4,7,11,12,9,7,4,9],wave:'sine'},
  rain:{root:50,changes:[0,8,3,10,0,5,8,7],line:[19,15,14,12,19,22,20,15,26,24,22,27,24,20,19,12],
    steps:[4,2,3,1,3,2,4,3],swing:.024,attack:.055,minor:true,wave:'sine'},
  sunrise:{root:45,changes:[0,7,9,5,0,4,5,7],line:[12,16,21,19,23,19,16,14,24,23,21,24,19,16,14,12],
    steps:[0,2,1,3,0,2,4,3],swing:.012,attack:.012,beat:true,wave:'triangle'},
  pool:{root:46,changes:[0,5,10,3,8,5,7,0],line:[15,24,19,22,20,24,23,19,22,20,19,27,26,24,19,12],
    steps:[0,1,3,4,2,1],swing:0,attack:.15,minor:true,wave:'sine'},
  kite:{root:48,changes:[5,7,4,9,2,7,0,0],line:[21,19,16,21,17,14,16,19,21,23,24,21,26,23,19,24],
    steps:[2,0,1,4,2,3,1,3],swing:.09,attack:.014,beat:true,wave:'sine'},
  midnight:{root:43,changes:[0,5,10,3,8,2,7,0],line:[19,20,22,27,24,20,23,19,24,22,17,15,20,17,14,12],
    steps:[0,1,2,3,1,0,3,2],swing:.125,attack:.035,minor:true,beat:true,wave:'triangle'},
  garden:{root:49,changes:[0,4,5,0,9,4,2,7],line:[16,14,12,19,21,16,17,19,24,23,21,16,24,23,19,12],
    steps:[2,1,3,2,4,3],swing:0,attack:.24,wave:'sine'}
};
const hz=midi=>440*2**((midi-69)/12);
export function bar(key,n) {
  const song=scores[key],root=song.changes[n%4];
  if(song.changes.length>4)return arrangement(song,n);
  const intervals=[0,7,12,([4,9].includes(root)?15:16),21];
  const note=(beat,pitch,gain,hold,wave='sine')=>({at:n*3+beat*.75,hz:hz(song.root+pitch),gain,hold,wave});
  const notes=[note(0,root-12,.11,2.65)];
  song.steps.forEach((index,i)=>notes.push(note(i/2,root+intervals[index],i%2?.034:.058,.76,song.wave)));
  notes.push(note(.25,song.line[n]+12,.065,1.88));
  if (n%2===1) notes.push(note(2.5,song.line[(n+2)%16]+12,.045,1.1));
  return notes;
}

// Eight-bar changes, a contrasting middle eight and a quiet cadence.
// All notes stay on the 48-second grid even in compound and swung time.
function arrangement(s,n){
  const root=s.changes[n%8],m=s.line[n],end=n===15;
  const soft=n<2||n>=14,events=[];
  const third=(s.minor?[0,2,5]:[2,4,9]).includes(root)?3:4;
  const chord=[0,7,12,12+third,19];
  const put=(offset,pitch,gain,hold,wave='sine',pan=0,attack=.022)=>{
    const at=3*n+offset;
    events.push({at,hz:hz(s.root+pitch),gain:gain*(soft?.77:1),
      hold:Math.min(48-at,hold),wave,pan,attack});
  };
  put(0,root-12,.115,s.beat?1.15:2.87);
  put(1.5,root-5,.054,1.27);
  s.steps.forEach((step,i)=>{
    if(end&&i>3)return;
    const offset=i*(3/s.steps.length)+(i%2?s.swing:0);
    const p=(n>=8&&n<12&&i%3===0)?(step+2)%5:step;
    put(offset,root+chord[p],i%2?.028:.049,s.beat?.47:1.12,s.wave,i%2?-.38:.38,s.attack);
  });
  put(0,m,.076,soft?2.42:1.6,'sine',.09,s.attack);
  if(!end){
    put(s.beat?1.5:1.93,s.line[(n+1)%16],.052,.97,'sine',-.16,s.attack);
    if(n%4===2)put(2.55,s.line[n+1]+7,.025,.77,'sine',.34);
  }
  if(s.beat&&!soft){
    for(const beat of [0,1.5])put(beat,-10,.073,.19,'sine',0,.005);
    for(const beat of [.75,2.25])put(beat,28,.014,.085,'triangle',-.27,.006);
  }else put(.1,root+third,.041,2.81,'sine',-.29,.18);
  return events;
}

export function scheduleNote(ctx,out,event,from,end){
  if(end-from<.005)return null;
  const node=ctx.createOscillator(),env=ctx.createGain();
  const pan=event.pan&&ctx.createStereoPanner?ctx.createStereoPanner():null;
  node.type=event.wave;node.frequency.value=event.hz;
  env.gain.setValueAtTime(.0001,from);
  env.gain.exponentialRampToValueAtTime(event.gain,Math.min(end-.002,from+(event.attack||.026)));
  env.gain.exponentialRampToValueAtTime(.0001,end);
  node.connect(env);
  if(pan){pan.pan.value=event.pan;env.connect(pan);pan.connect(out);}
  else env.connect(out);
  node.onended=()=>{node.disconnect();env.disconnect();pan?.disconnect();};
  node.start(from);node.stop(end);
  return node;
}

export class ScorePlayer {
  constructor(changed,trim=1) {this.changed=changed;this.level=.56;this.order=0;this.trim=trim;}
  available(){return !!(globalThis.AudioContext||globalThis.webkitAudioContext);}
  async enable(){
    if (!this.available()) throw Error('audio');
    const order=++this.order;
    this.context??=new (globalThis.AudioContext||globalThis.webkitAudioContext)();
    const ctx=this.context;
    if (ctx.state!=='running') await ctx.resume();
    if (order!==this.order || ctx!==this.context) return false;
    if (ctx.state!=='running') {this.release();throw Error('audio');}
    this.on=true;
    return true;
  }
  volume(percent){
    this.level=Math.min(1,Math.max(0,percent/100))||0;
    if (this.out)this.out.gain.setTargetAtTime(this.level*this.trim,this.context.currentTime,.02);
  }
  stop(){
    clearTimeout(this.timer);
    try {this.out?.disconnect();}catch{}
    this.out=null;
    for(const node of this.nodes||[]) {node.onended=null;try{node.stop();}catch{}}
    this.nodes=null;
    this.now=null;
  }
  release(){
    this.order++;
    this.stop();
    this.on=false;
    const ctx=this.context;
    this.context=null;
    if (ctx&&ctx.state!=='closed')ctx.close().catch(()=>{});
  }
  sync(cue,at){
    const ctx=this.context;
    if (!this.on||!ctx)return;
    const delta=(at-Date.parse(cue?.cue))/1000;
    const span=Math.min(lengthMs,cue?.lengthMs??lengthMs)/1000;
    if (!cue || !Object.hasOwn(scores,cue.track) || !Number.isFinite(delta) || !Number.isFinite(span)||span<=0||delta>=span || delta< -12) {
      this.stop();
      return;
    }
    if (this.now===cue.seq && Math.abs((ctx.currentTime-this.origin)-delta)<.4) return;
    this.stop();
    this.nodes=new Set();
    this.now=cue.seq;
    this.origin=ctx.currentTime-delta;
    this.out=ctx.createGain();
    this.out.gain.value=this.level*this.trim;
    this.out.connect(ctx.destination);
    let index=Math.max(0,Math.floor(delta/3));
    const ahead=()=>{
      const cursor=ctx.currentTime-this.origin;
      if (cursor>=span) {this.stop();this.changed();return;}
      // Never enqueue a missed verse or a whole track on a slow device.
      while (index<16 && index*3<=cursor+1.5) {
        for(const event of bar(cue.track,index)) {
          if(event.at+event.hold<=cursor||event.at>=span)continue;
          const from=Math.max(ctx.currentTime,this.origin+event.at);
          const end=Math.min(this.origin+span,this.origin+event.at+event.hold);
          const node=scheduleNote(ctx,this.out,event,from,end);
          if(!node)continue;
          const done=node.onended;
          node.onended=()=>{this.nodes?.delete(node);done();};
          this.nodes.add(node);
        }
        index++;
      }
      this.timer=setTimeout(ahead,Math.min(530,Math.max(5,(span-cursor)*1000+2)));
    };
    ahead();
  }
}

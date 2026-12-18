// Three original sixteen-bar sketches. Each audio event is synthesised
// locally. No material, microphone stream or external player is downloaded.
export const lengthMs=48000;
export const scores={
  orbit:{root:47,changes:[0,5,9,7],steps:[0,2,4,1,3,4,2,1],line:[11,14,7,9,12,7,11,9,14,16,14,12,7,9,4,7],wave:'sine'},
  paper:{root:44,changes:[0,9,5,7],steps:[0,4,1,2,4,1,3,2],line:[7,9,12,11,9,4,2,7,9,14,16,11,7,4,9,7],wave:'triangle'},
  signal:{root:49,changes:[5,7,4,9],steps:[4,1,3,1,4,2,3,0],line:[12,16,14,9,11,14,12,7,4,7,11,12,9,7,4,9],wave:'sine'}
};
const hz=midi=>440*2**((midi-69)/12);
export function bar(key,n) {
  const song=scores[key],root=song.changes[n%4];
  const intervals=[0,7,12,([4,9].includes(root)?15:16),21];
  const note=(beat,pitch,gain,hold,wave='sine')=>({at:n*3+beat*.75,hz:hz(song.root+pitch),gain,hold,wave});
  const notes=[note(0,root-12,.11,2.65)];
  song.steps.forEach((index,i)=>notes.push(note(i/2,root+intervals[index],i%2?.034:.058,.76,song.wave)));
  notes.push(note(.25,song.line[n]+12,.065,1.88));
  if (n%2===1) notes.push(note(2.5,song.line[(n+2)%16]+12,.045,1.1));
  return notes;
}

export class ScorePlayer {
  constructor(changed) {this.changed=changed;this.level=.56;this.order=0;}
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
    if (this.out)this.out.gain.setTargetAtTime(this.level,this.context.currentTime,.02);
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
    if (!cue || !Object.hasOwn(scores,cue.track) || !Number.isFinite(delta) || delta>=48 || delta< -12) {
      this.stop();
      return;
    }
    if (this.now===cue.seq && Math.abs((ctx.currentTime-this.origin)-delta)<.4) return;
    this.stop();
    this.nodes=new Set();
    this.now=cue.seq;
    this.origin=ctx.currentTime-delta;
    this.out=ctx.createGain();
    this.out.gain.value=this.level;
    this.out.connect(ctx.destination);
    let index=Math.max(0,Math.floor(delta/3));
    const ahead=()=>{
      const cursor=ctx.currentTime-this.origin;
      if (cursor>=48) {this.stop();this.changed();return;}
      // Never enqueue a missed verse or a whole track on a slow device.
      while (index<16 && index*3<=cursor+1.5) {
        for(const event of bar(cue.track,index)) {
          if (event.at<cursor-.04)continue;
          const node=ctx.createOscillator(),env=ctx.createGain();
          const from=Math.max(ctx.currentTime,this.origin+event.at);
          const end=Math.min(this.origin+48,from+event.hold);
          node.type=event.wave;
          node.frequency.value=event.hz;
          env.gain.setValueAtTime(.0001,from);
          env.gain.exponentialRampToValueAtTime(event.gain,from+.026);
          env.gain.exponentialRampToValueAtTime(.0001,end);
          node.connect(env);env.connect(this.out);
          node.onended=()=>{this.nodes?.delete(node);node.disconnect();env.disconnect();};
          this.nodes.add(node);
          node.start(from);node.stop(end);
        }
        index++;
      }
      this.timer=setTimeout(ahead,Math.min(720,(48-cursor)*1000+3));
    };
    ahead();
  }
}

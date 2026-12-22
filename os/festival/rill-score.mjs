// Three original 3-bar arrangements. Render a single mono buffer lazily
// after the viewer chooses audio. Offsets are in broadcast seconds.
import {seconds} from './rill.mjs';

const songs=[
  [62,69,73,76,81,78,74,69,64,71,76,79,83,81,76,71,69,73,76,81,86],
  [67,70,72,74,79,77,74,72,65,69,72,74,77,81,79,74,67,70,74,79,82],
  [60,67,71,74,76,74,71,67,57,64,69,72,76,72,69,64,53,60,65,69,72]
];
const rate=24000;
export function notes(score){
  const out=new Float32Array(seconds*rate),song=songs[score];
  function note(start,key,hold,level,kick=false){
    const off=Math.floor(start*rate),len=Math.min(out.length-off,Math.ceil(rate*hold));
    const hz=440*2**((key-69)/12),rad=2*Math.PI*hz;
    for(let j=0;j<len;j++){
      const t=j/rate,phase=rad*t;
      const sample=kick?Math.sin(phase+17*(1-Math.exp(-t*20))):
        Math.sin(phase)+.21*Math.sin(phase*2.003)+.073*Math.sin(phase*3.02);
      const env=Math.min(1,t*105)*Math.exp(-5.6*t/hold)*Math.min(1,(len-j)/480);
      out[off+j]+=sample*env*level;
    }
  }
  for(const [i,key] of song.entries()){
    const s=i*.375;
    if(i%8===0)note(s,key-12,2.9,.107);
    if(score===1&&i%2===0)note(s,38,.24,.099,true);
    if(score===2&&i%2)continue;
    note(s,key,(i<20?[1.28,.72,2.5][score]:1.5),i%4===0?.124:.076);
    if(score===0&&i%4===0)note(s+.045,key+12,1.67,.064);
    if(score===1&&i%4===2)note(s+.06,key+7,.28,.072);
    if(score===2&&i%4===0)note(s+.18,key+7,2,.05);
  }
  return out;
}

export function instrument(){
  let ctx,source,generation=0,cache;
  function stop(){
    const old=source;source=null;
    if(old){old.onended=null;try{old.stop();old.disconnect();}catch{}}
  }
  function close(){
    generation++;stop();cache=null;
    const old=ctx;ctx=null;
    if(old&&old.state!=='closed')old.close().catch(()=>{});
  }
  async function enable(){
    const n=++generation;
    ctx??=new (globalThis.AudioContext||globalThis.webkitAudioContext)();
    if(ctx.state!=='running')await ctx.resume();
    if(generation!==n)return false;
    if(ctx.state!=='running'){close();throw Error('AUDIO');}
    return true;
  }
  function sync(score,elapsed){
    if(!ctx||ctx.state!=='running'||elapsed()>=seconds){stop();return;}
    if(source?.score===score&&Math.abs(ctx.currentTime-source.origin-elapsed())<.095)return;
    stop();
    if(cache?.score!==score){
      const buffer=ctx.createBuffer(1,rate*seconds,rate);
      buffer.copyToChannel(notes(score),0);
      cache={buffer,score};
    }
    const pos=elapsed();
    if(pos>=seconds)return;
    const node=ctx.createBufferSource();
    node.buffer=cache.buffer;node.score=score;node.origin=ctx.currentTime-pos;
    source=node;node.connect(ctx.destination);
    node.onended=()=>{node.disconnect();if(source===node)source=null;};
    node.start(Math.max(ctx.currentTime,node.origin),Math.max(0,pos));
  }
  return {enable,stop,sync,close,get on(){return !!ctx&&ctx.state==='running';}};
}

// Render mono PCM off the playback clock, one decoded source at a time.
// Explicit in/out windows prevent discarded audio leaking into transitions.
import {check,duration,length,scenes,ticks,layers} from './reel-model.mjs';
import {bounded,live} from './reel-media.mjs';
export const rate=24000,unit=rate/ticks;
export function clips(doc){
  const result=new Map();
  function put(media,start,offset,wanted,volume,fadeIn,fadeOut=fadeIn){
    if(!media||volume===0||wanted<=0)return;
    if(!result.has(media.hash))result.set(media.hash,{media,segments:[]});
    result.get(media.hash).segments.push({start,offset,wanted,volume,fadeIn,fadeOut});
  }
  for(const {clip:c,start} of scenes(doc))put(c.media,start,c.from,length(c),c.volume,c.fade);
  const m=doc.music;
  if(m)put(m.media,m.start,m.offset,Math.min(duration(doc)-m.start,m.media.ticks-m.offset),m.volume,0);
  const end=duration(doc);
  for(const a of layers(doc)){
    put(a.media,a.start,a.from,Math.min(end-a.start,length(a)),a.volume,a.fadeIn,a.fadeOut);
  }
  return [...result.values()];
}
export function add(out,channels,{start,offset,wanted,volume,fade=0,fadeIn=fade,fadeOut=fade}){
  const begin=offset*unit,amount=wanted*unit,at=start*unit;
  const count=Math.min(amount,channels[0].length-begin,out.length-at);
  check(count>0&&amount-count<=unit,'CUT_SOUND');
  // Four millisecond anti-click ramps also apply to hard cuts and the
  // audible edge if a visual edit shortened the timeline.
  const attack=Math.max(96,fadeIn*unit),release=Math.max(96,fadeOut*unit);
  const gain=volume/100/channels.length;
  for(let i=0;i<count;i++){
    let sample=0;
    for(let n=0;n<channels.length;n++)sample+=channels[n][begin+i];
    if(Number.isFinite(sample))out[at+i]+=sample*gain*Math.min(1,i/attack,(count-i-1)/release);
  }
}
async function decoded(file,signal){
  const Audio=window.OfflineAudioContext||window.webkitOfflineAudioContext;
  check(Audio,'CUT_SOUND');
  const ctx=new Audio(1,1,rate);
  try{
    const buffer=await bounded(file.arrayBuffer(),signal);
    const decoded=await bounded(ctx.decodeAudioData(buffer),signal,'CUT_SOUND',16000);
    check(decoded.numberOfChannels>=1&&decoded.numberOfChannels<=8&&decoded.duration<=301,'CUT_SOUND');
    return Array.from({length:decoded.numberOfChannels},(_,i)=>decoded.getChannelData(i));
  }catch{
    live(signal);check(false,'CUT_SOUND');
  }
}
export async function mix(doc,read,signal,progress=()=>{}){
  const list=clips(doc);
  if(!list.length)return null;
  const result=new Float32Array(duration(doc)*unit);
  for(const [i,item] of list.entries()){
    live(signal);progress(i,list.length);
    const channels=await decoded(await read(item.media),signal);
    for(const part of item.segments){
      live(signal);
      add(result,channels,part);
    }
  }
  let peak=1;
  for(const sample of result)peak=Math.max(peak,Math.abs(sample));
  if(peak>1)for(let i=0;i<result.length;i++)result[i]/=peak;
  return result;
}
export function wave(pcm){
  check(pcm&&pcm.length,'CUT_NO_SOUND');
  const n=pcm.length*2,data=new DataView(new ArrayBuffer(n+44));
  const word=(at,text)=>{for(let i=0;i<text.length;i++)data.setUint8(at+i,text.charCodeAt(i));};
  const d=(at,x)=>data.setUint32(at,x,true),s=(at,x)=>data.setUint16(at,x,true);
  word(0,'RIFF');d(4,n+36);word(8,'WAVEfmt ');d(16,16);s(20,1);s(22,1);
  d(24,rate);d(28,rate*2);s(32,2);s(34,16);word(36,'data');d(40,n);
  for(let i=0;i<pcm.length;i++)data.setInt16(44+i*2,Math.round(32767*Math.max(-1,Math.min(pcm[i],1))),true);
  return new Blob([data.buffer],{type:'audio/wav'});
}

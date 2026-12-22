// WebM for the local editor's VP8 and optional mono Opus packets. All time
// codes are milliseconds. File and track names never contain user data.
import {check,ticks} from './reel-model.mjs';
import {maxOutput} from './reel-movie.mjs';

const bytes=(...parts)=>Uint8Array.from(parts);
const text=s=>new TextEncoder().encode(s);
const number=(n,size=1)=>{
  check(Number.isSafeInteger(n)&&n>=0,'CUT_OUTPUT');
  while(n>=256**size)size++;
  const result=new Uint8Array(size);
  for(let i=size-1;i>=0;i--){result[i]=n;n=Math.floor(n/256);}
  return result;
};
function float(n){
  const data=new Uint8Array(8);
  new DataView(data.buffer).setFloat64(0,n);
  return data;
}
function concat(parts){
  const buffer=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));
  let i=0;
  for(const part of parts){buffer.set(part,i);i+=part.length;}
  return buffer;
}
function prefix(id,length){
  let size=1;
  while(length>=128**size-1)size++; // All ones means unknown length.
  return concat([number(id),number(length+128**size,size)]);
}
function el(id,...items){
  const length=items.reduce((n,p)=>n+p.length,0);
  return concat([prefix(id,length),...items]);
}
const u=(id,value)=>el(id,number(value));
const block=(track,time,packet,trim=0)=>{
  const header=bytes(128+track,time>>>8,time,trim?0:packet.key?128:0);
  return trim?el(0xa0,el(0xa1,header,packet.data),el(0x75a2,number(trim,8))):
    el(0xa3,header,packet.data);
};
const header=el(0x1a45dfa3,u(0x4286,1),u(0x42f7,1),u(0x42f2,4),u(0x42f3,8),
  el(0x4282,text('webm')),u(0x4287,4),u(0x4285,2));
const seek=offset=>el(0x114d9b74,el(0x4dbb,el(0x53ab,number(0x1c53bb6b)),el(0x53ac,number(offset,4))));
const info=ms=>el(0x1549a966,u(0x2ad7b1,1000000),el(0x4489,float(ms)),
  el(0x4d80,text('WARMTH')),el(0x5741,text('WARMTH')));
const videoTrack=(w,h)=>el(0xae,u(0xd7,1),u(0x73c5,1),u(0x83,1),u(0x9c,0),
  el(0x86,text('V_VP8')),u(0x23e383,1e9/ticks),el(0xe0,u(0xb0,w),u(0xba,h)));
const audioTrack=(opus,delay)=>el(0xae,u(0xd7,2),u(0x73c5,2),u(0x83,2),u(0x9c,0),
  el(0x86,text('A_OPUS')),el(0x63a2,opus),u(0x56aa,delay),u(0x56bb,80000000),
  el(0xe1,el(0xb5,float(48000)),u(0x9f,1)));
const cue=(time,offset)=>el(0xbb,u(0xb3,time),el(0xb7,u(0xf7,1),el(0xf1,number(offset,4))));
const ms=1000/ticks;
export const group=2*ticks; // each cluster starts on a seekable key frame
export function mux(width,height,video,audio,opus){
  const frames=video.length,duration=frames*ms;
  let delay=0;
  if(audio.length){
    check(opus?.length===19&&new TextDecoder().decode(opus.slice(0,8))==='OpusHead'&&
      opus[8]===1&&opus[9]===1&&opus[18]===0,'CUT_COMPACT');
    delay=Math.round((opus[10]+256*opus[11])*1e9/48000);
    check(delay>0&&delay<20000000&&audio.length===duration/20+1,'CUT_COMPACT');
  }
  const desc=info(duration);
  const tracks=el(0x1654ae6b,videoTrack(width,height),...(delay?[audioTrack(opus,delay)]:[]));
  // Keep the seek index before the clusters. A Blob reader may not
  // support a second range request to the end during initial demux.
  const startOfCues=seek(0).length+desc.length+tracks.length;
  const indexBytes=el(0x1c53bb6b,...Array.from({length:Math.ceil(frames/group)},(_,i)=>cue(i*group*ms,0))).length;
  let offset=startOfCues+indexBytes;
  const clusters=[],index=[];
  for(let from=0;from<frames;from+=group){
    const start=from*ms,end=Math.min(frames,from+group);
    check(video[from]?.key,'CUT_COMPACT');
    index.push(cue(start,offset));
    const parts=[u(0xe7,start)];
    for(let i=from;i<end;i++){
      const t=(i-from)*ms;
      parts.push(block(1,t,video[i]));
      video[i]=null;
      if(delay)for(let j=i*ms/20;j<(i+1)*ms/20;j++){
        parts.push(block(2,j*20-start,audio[j]));
        audio[j]=null;
      }
    }
    // Encode one final packet for the Opus lookahead. Discard its unused
    // tail so that decoded audio ends on the last video frame.
    if(delay&&end===frames)parts.push(block(2,duration-start,audio.at(-1),20000000-delay));
    const cluster=new Blob([prefix(0x1f43b675,parts.reduce((n,p)=>n+p.length,0)),...parts]);
    offset+=cluster.size;
    check(offset<=maxOutput,'CUT_OUTPUT');
    clusters.push(cluster);
  }
  const cues=el(0x1c53bb6b,...index);
  check(cues.length===indexBytes,'CUT_OUTPUT');
  const file=new Blob([header,prefix(0x18538067,offset),seek(startOfCues),desc,tracks,cues,...clusters],
    {type:'video/webm'});
  check(file.size<=maxOutput,'CUT_OUTPUT');
  return file;
}

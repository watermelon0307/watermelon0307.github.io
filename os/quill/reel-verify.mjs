// Inspect our own WebM recorder output. Recorder progress, audio duration
// and the overall container duration can all advance past a stalled video.
// Walk EBML headers only, keeping at most one 256 KiB window in JS memory.
import {check} from './reel-model.mjs';
import {live} from './reel-media.mjs';

const valid=ok=>check(ok,'CUT_RECORDER');
function integer(view,at,width){
  valid(width>0&&width<=8&&at+width<=view.length);
  let value=0;
  for(let i=at;i<at+width;i++)value=value*256+view[i];
  valid(Number.isSafeInteger(value));
  return value;
}
function vint(data,p,id=false){
  valid(p<data.length);
  const width=Math.clz32(data[p])-23;
  valid(width<=(id?4:8)&&p+width<=data.length);
  if(id)return [integer(data,p,width),width];
  const mask=255>>width;
  let value=data[p]&mask,all=value===mask;
  for(let i=p+1;i<p+width;i++){
    value=value*256+data[i];
    all=all&&data[i]===255;
  }
  valid(all||Number.isSafeInteger(value));
  return [all?-1:value,width];
}
const types=new Set([0x18538067,0x1549a966,0x1654ae6b,0xae,0x1f43b675,0xa0]);
export async function timings(file,signal){
  live(signal);
  let data=new Uint8Array(),base=0,pos=0,scale=1,cluster=null,track;
  const tracks=new Map();
  while(pos<file.size){
    if(pos+32>base+data.length&&base+data.length<file.size){
      base=pos;
      data=new Uint8Array(await file.slice(base,base+262144).arrayBuffer());
      live(signal);
    }
    const [id,a]=vint(data,pos-base,true);
    const [size,b]=vint(data,pos-base+a);
    pos+=a+b;
    valid(size===-1?(id===0x18538067||id===0x1f43b675):pos+size<=file.size);
    const start=pos-base;
    if(types.has(id)){
      if(id===0xae)track={};
      if(id===0x1f43b675)cluster=null;
      continue;
    }
    const number=()=>integer(data,start,size);
    if(id===0x2ad7b1)scale=number()/1e6;
    if(id===0xe7)cluster=number();
    if(track&&(id===0xd7||id===0x83)){
      track[id===0xd7?'id':'kind']=number();
      if(track.id&&track.kind){
        tracks.set(track.id,{kind:track.kind,count:0,first:null,last:null,gap:0});
        track=null;
      }
    }
    if(id===0xa3||id===0xa1){
      const [key,n]=vint(data,start);
      const item=tracks.get(key);
      valid(item&&cluster!==null&&size>n+3);
      const delta=integer(data,start+n,2);
      const ms=(cluster+(delta>=32768?delta-65536:delta))*scale;
      item.gap=Math.max(item.gap,ms-(item.last??0));
      item.first??=ms;
      item.last=ms;
      item.count++;
    }
    pos+=size;
  }
  return Array.from(tracks.values());
}

export async function verify(file,milliseconds,audio,signal){
  const tracks=await timings(file,signal);
  for(const kind of audio?[1,2]:[1]){
    const track=tracks.find(t=>t.kind===kind);
    const tolerance=Math.min(260,milliseconds/2);
    check(track?.count>0&&Math.abs(track.last-milliseconds)<=tolerance&&
      Math.abs(track.first)<=tolerance&&track.gap<350,'CUT_SLOW');
  }
}

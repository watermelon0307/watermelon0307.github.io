// One shared wire format for in-memory previews, upload and replay.
// Little endian PCM16 at 16 kHz followed by uncompressed RGB565 frames.
// Neither filenames nor an uploaded file/container ever go over the wire.
import {fault,id} from '../shared/link-room.mjs';

export const fps=8,rate=16000,samples=rate/fps,limit=48,pixels=160*90;
export const notes=['keep','pause','slower','faster','repeat','clearer','framing'];
const modes=['off','audio','video'];
export const dimensions=shape=>shape==='tall'?[90,160]:[160,90];
export const seconds=frame=>(frame/fps).toFixed(3).replace(/0{1,2}$/,'');
const int=(n,lo,hi)=>Number.isInteger(n)&&n>=lo&&n<=hi;
const fields=(row,list)=>row&&typeof row==='object'&&Object.keys(row).every(k=>list.includes(k));
function checked(value){
  if(!value)throw fault('LINK_STUDIO_INPUT');
}
export function sizeOf({shape,frames,sound}){
  checked(int(frames,4,limit)&&typeof sound==='boolean'&&['audio','wide','tall'].includes(shape)&&
    (shape!=='audio'||sound));
  return 2*frames*((sound?samples:0)+(shape==='audio'?0:pixels));
}
export function checkInfo(row){
  checked(fields(row,['id','mine','path','revision','shape','frames','sound','at','marks']));
  checked(id(row?.id)&&typeof row.path==='string'&&/^(text\.(0|[1-9]\d{0,2})|line\.(0|[1-9]\d?)\.(0|[1-9]\d?))$/.test(row.path));
  checked(typeof row.mine==='boolean'&&int(row.revision,1,2147483647)&&Number.isFinite(Date.parse(row.at)));
  sizeOf(row);
  checked(Array.isArray(row.marks)&&row.marks.length<=16&&row.marks.every(p=>fields(p,['mine','frame','note'])&&typeof p.mine==='boolean'
    &&int(p.frame,0,row.frames-1)&&notes.includes(p.note)&&!(p.note==='framing'&&row.shape==='audio')));
  for(const mine of [true,false])checked(row.marks.filter(p=>p.mine===mine).length<=8);
  checked(new Set(row.marks.map(p=>p.frame+'-'+p.mine)).size===row.marks.length);
  return row;
}
export function checkShelf(s) {
  checked(fields(s,['v','own','peer','mode','items','now','until']));
  checked(s?.v===1&&modes.includes(s.own)&&modes.includes(s.peer)&&Array.isArray(s.items)&&s.items.length<=2);
  const mode=modes[Math.min(modes.indexOf(s.own),modes.indexOf(s.peer))];
  checked(mode===s.mode&&(!s.items.length||mode!=='off'));
  checked(Number.isFinite(Date.parse(s.now)));
  if(s.own==='off'&&s.peer==='off')checked(s.until===null);
  else checked(typeof s.until==='string'&&int(Date.parse(s.until)-Date.parse(s.now),0,86400001));
  s.items.forEach(row=>{checkInfo(row);checked(row.shape==='audio'||mode==='video');});
  checked(new Set(s.items.map(row=>row.id)).size===s.items.length);
  checked(new Set(s.items.map(row=>row.mine)).size===s.items.length);
  return s;
}
export function encode(clip){
  const {data}=clip;
  checked(data instanceof Uint8Array&&data.length===sizeOf(clip));
  const parts=[];
  for(let i=0;i<data.length;i+=12288)parts.push(btoa(String.fromCharCode(...data.subarray(i,i+12288))));
  return parts.join('');
}
export function decode(row,reply,doc){
  checkInfo(row);
  const size=sizeOf(row);
  checked(row.id===reply?.id&&reply.tick===doc.tick&&reply.until===doc.samples.until&&
    typeof reply.bytes==='string'&&reply.bytes.length===4*Math.ceil(size/3));
  let raw;
  try{raw=atob(reply.bytes);}catch{throw fault('LINK_STUDIO_INPUT');}
  checked(raw.length===size);
  const data=new Uint8Array(size);
  for(let i=0;i<size;i++)data[i]=raw.charCodeAt(i);
  return {shape:row.shape,frames:row.frames,sound:row.sound,data};
}
export function rgb565(rgba){
  checked(rgba.length===4*pixels);
  const dst=new Uint8Array(2*pixels);
  for(let i=0,j=0;i<rgba.length;i+=4,j+=2){
    dst[j]=((rgba[i+1]&28)<<3)|(rgba[i+2]>>3);
    dst[j+1]=(rgba[i]&248)|(rgba[i+1]>>5);
  }
  return dst;
}
export function unpack(clip,frame,dst){
  checked(clip.data?.length===sizeOf(clip)&&clip.shape!=='audio'&&int(frame,0,clip.frames-1)&&dst.length===4*pixels);
  const data=clip.data,first=2*((clip.sound?samples*clip.frames:0)+pixels*frame);
  for(let i=first,j=0;j<dst.length;i+=2,j+=4){
    const rgb=data[i]|data[i+1]<<8;
    dst[j]=(rgb>>11)*255/31;dst[j+1]=(rgb>>5&63)*255/63;dst[j+2]=(rgb&31)*255/31;dst[j+3]=255;
  }
}
// Average the source interval for each output sample. Reject empty timer
// ticks, undecodable audio and short tracks instead of filling them with silence.
export function pack(pcm,hz,images,shape){
  checked(Array.isArray(images));
  const sound=!!pcm;
  if(sound)checked(int(hz,8000,384000)&&pcm instanceof Float32Array);
  const frames=Math.min(limit,sound?Math.floor(pcm.length*fps/hz):limit,shape==='audio'?limit:images.length);
  if(frames<4)throw fault('TAKE_SHORT');
  const meta={shape,frames,sound};
  const data=new Uint8Array(sizeOf(meta));
  let index=0;
  if(sound){
    const view=new DataView(data.buffer);
    for(let i=0;i<samples*frames;i++){
      const a=Math.floor(i*hz/rate),end=Math.max(a+1,Math.floor((i+1)*hz/rate));
      let total=0;
      for(let k=a;k<end;k++)total+=pcm[k];
      view.setInt16(index,Math.round(Math.max(-1,Math.min(1,total/(end-a)))*32767),true);
      index+=2;
    }
  }
  if(shape!=='audio')for(const image of images.slice(0,frames)){
    checked(image instanceof Uint8Array&&image.length===pixels*2);
    data.set(image,index);index+=image.length;
  }
  return {...meta,data};
}
export function audio(clip) {
  checked(clip.data?.length===sizeOf(clip));
  if(!clip.sound)return null;
  const src=new DataView(clip.data.buffer,clip.data.byteOffset,clip.data.byteLength);
  const values=new Float32Array(clip.frames*samples);
  for(let i=0;i<values.length;i++)values[i]=src.getInt16(i*2,true)/32768;
  return values;
}

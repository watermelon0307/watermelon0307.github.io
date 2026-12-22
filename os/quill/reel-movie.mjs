// A self-contained QuickTime movie for devices without MediaRecorder.
// Every tenth of a second is independently seekable: one Photo-JPEG sample
// followed by exactly 2,400 mono PCM samples, when audio is selected.
import {check,ticks} from './reel-model.mjs';
import {rate,unit} from './reel-mix.mjs';

const bytes=(...values)=>Uint8Array.from(values);
const pad=n=>new Uint8Array(n);
const u16=n=>bytes(n>>>8,n);
const u32=n=>bytes(n>>>24,n>>>16,n>>>8,n);
const text=value=>Uint8Array.from(value,c=>c.charCodeAt(0));
function concat(parts){
  const out=pad(parts.reduce((n,p)=>n+p.length,0));
  let offset=0;
  for(const part of parts){out.set(part,offset);offset+=part.length;}
  return out;
}
function box(name,...parts){
  const length=8+parts.reduce((n,p)=>n+p.length,0);
  return concat([u32(length),text(name),...parts]);
}
const full=(name,flags,...parts)=>box(name,u32(flags),...parts);
const matrix=concat([u32(65536),pad(12),u32(65536),pad(12),u32(1<<30)]);
const brand=box('ftyp',text('qt  '),u32(0),text('qt  '));
const address=box('dinf',full('dref',0,u32(1),full('url ',1)));
function format(width,height){
  const common=[pad(6),u16(1)];
  if(!width)return box('sowt',...common,pad(8),u16(1),u16(16),pad(4),u32(rate*65536));
  const label='Photo - JPEG';
  return box('jpeg',...common,pad(16),u16(width),u16(height),u32(72*65536),u32(72*65536),pad(4),u16(1),
    bytes(label.length),text(label),pad(31-label.length),u16(24),u16(65535));
}
function track(width,height,offsets,sizes){
  const video=width>0,n=offsets.length,time=n*1000/ticks,samples=video?1:unit;
  const tkhd=full('tkhd',7,pad(8),u32(video?1:2),pad(4),u32(time),pad(12),
    u16(video?0:256),pad(2),matrix,u32(width*65536),u32(height*65536));
  const mdhd=full('mdhd',0,pad(8),u32(video?1000:rate),u32(video?time:n*unit),pad(4));
  const handler=full('hdlr',0,text('mhlr'),text(video?'vide':'soun'),pad(13));
  const media=video?full('vmhd',1,pad(8)):full('smhd',0,pad(4));
  const table=box('stbl',full('stsd',0,u32(1),format(width,height)),
    full('stts',0,u32(1),u32(n*samples),u32(video?1000/ticks:1)),
    full('stsc',0,u32(1),u32(1),u32(samples),u32(1)),
    full('stsz',0,u32(video?0:2),u32(n*samples),concat(sizes.map(u32))),
    full('stco',0,u32(n),concat(offsets.map(u32))));
  return box('trak',tkhd,box('mdia',mdhd,handler,box('minf',media,address,table)));
}
export const maxOutput=144*1024*1024;
export function movie(width,height,frames,pcm) {
  const n=frames.length;
  check(n>0&&n<=3000&&(!pcm||pcm.length===unit*n),'CUT_OUTPUT');
  const offsets=[],sizes=[],audio=[],data=[];
  let position=brand.length+8;
  for(let i=0;i<n;i++){
    const blob=frames[i];
    check(blob?.type==='image/jpeg'&&blob.size>100,'CUT_OUTPUT');
    offsets.push(position);sizes.push(blob.size);
    position+=blob.size;data.push(blob);
    if(pcm){
      const samples=new DataView(new ArrayBuffer(unit*2));
      for(let s=0;s<unit;s++)samples.setInt16(s*2,Math.round(Math.max(-1,Math.min(1,pcm[i*unit+s]))*32767),true);
      audio.push(position);data.push(samples.buffer);
      position+=samples.byteLength;
    }
    check(position<=maxOutput,'CUT_OUTPUT');
  }
  const mvhd=full('mvhd',0,pad(8),u32(1000),u32(n*1000/ticks),u32(65536),u16(256),pad(10),
    matrix,pad(24),u32(pcm?3:2));
  const moov=box('moov',mvhd,track(width,height,offsets,sizes),...(pcm?[track(0,0,audio,[])]:[]));
  return new Blob([brand,u32(position-brand.length),text('mdat'),...data,moov],{type:'video/quicktime'});
}

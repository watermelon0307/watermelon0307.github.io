// Private audio import. Only pass complete, bounded audio frames to the
// browser decoder. No URL, file name, metadata tag or remote data reference.
const clipError=code=>Object.assign(Error(code),{code});
function needClip(test,code='format'){
  if(!test)throw clipError(code);
}
function clipView(bytes){
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const u16=p=>v.getUint16(p),u32=p=>v.getUint32(p);
  const u64=p=>{needClip(!u32(p));return u32(p+4);};
  const text=(p,n=4)=>String.fromCharCode(...bytes.subarray(p,p+n));
  return {u16,u32,u64,text};
}

// MPEG-1, 2 or 2.5 Layer III. Count actual frames including VBR files.
// Some decoders honour gapless delay/padding, others return whole frames.
function readLayer3(bytes,ms){
  const {u32,text}=clipView(bytes);
  let start=0,end=bytes.length;
  if(text(0,3)==='ID3'){
    needClip(bytes[3]>=2&&bytes[3]<=4);
    let size=0;
    for(let p=6;p<10;p++){
      needClip(bytes[p]<128);
      size=size*128+bytes[p];
    }
    start=10+size+(bytes[3]===4&&(bytes[5]&16)?10:0);
  }
  if(end>=128&&text(end-128,3)==='TAG')end-=128;
  const high=[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320];
  const low=[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160];
  let rate=0,channels=0,count=0,block=0,info=0,limit=0;
  for(let p=start;p<end;){
    needClip(end-p>=4);
    const h=u32(p),ver=(h>>>19)&3;
    needClip((h>>>21)===2047&&ver!==1&&((h>>>17)&3)===1);
    const sr=[44100,48000,32000][(h>>>10)&3]/(ver===3?1:ver===2?2:4);
    const kb=(ver===3?high:low)[(h>>>12)&15],ch=(h>>>6&3)===3?1:2;
    needClip(kb&&sr&&(!count||sr===rate&&ch===channels));
    block=ver===3?1152:576;
    const n=Math.floor(block*125*kb/sr)+((h>>>9)&1);
    needClip(n>=12&&p+n<=end);
    if(!count){
      rate=sr;channels=ch;limit=p+n;
      const side=ver===3?(ch===1?17:32):(ch===1?9:17);
      const x=p+4+side+((h>>>16)&1?0:2);
      if(x+8<=limit&&['Info','Xing'].includes(text(x)))info=x;
    }
    count++;
    needClip(count*block<=Math.ceil(ms*rate/1000)+block+8192,'long');
    p+=n;
  }
  needClip(count>=2&&rate);
  const raw=(count-(info?1:0))*block;
  let trim=0,frames=raw;
  if(info){
    const flags=u32(info+4);
    let p=info+8;
    if(flags&1){
      needClip(p+4<=limit&&u32(p)===count-1);
      p+=4;
    }
    if(flags&2)p+=4;
    if(flags&4)p+=100;
    if(flags&8)p+=4;
    needClip(p<=limit);
    if(p+24<=limit&&['LAME','Lavc','Lavf'].includes(text(p))){
      const delay=bytes[p+21]*16+(bytes[p+22]>>>4);
      const tail=(bytes[p+22]&15)*256+bytes[p+23];
      if(tail>=529&&delay+tail<raw){
        trim=delay+529;
        frames=raw-delay-tail;
      }
    }
  }
  return {kind:'MP3',body:bytes.slice(start,end),rate,channels,frames,raw,trim,block,tag:!!info};
}

// A single local, unencrypted AAC-LC track in an M4A container. Repackage
// only its audio samples as ADTS so the decoder cannot apply the MP4 edit
// list twice or request cover art, other tracks or external references.
function readM4A(bytes,ms){
  const {u16,u32,u64,text}=clipView(bytes);
  let boxes=0;
  const children=({p,end},skip=0)=>{
    const out=[];
    for(p+=skip;p<end;){
      needClip(++boxes<=512&&p+8<=end);
      const size=u32(p),type=text(p+4);
      const n=size===1?u64(p+8):size||end-p,head=size===1?16:8;
      needClip(n>=head&&p+n<=end);
      out.push({type,p:p+head,end:p+n});
      p+=n;
    }
    return out;
  };
  const one=(list,type,n=0)=>{
    const found=list.filter(x=>x.type===type);
    needClip(found.length===1&&found[0].p+n<=found[0].end);
    return found[0];
  };
  const top=children({p:0,end:bytes.length});
  needClip(top[0].type==='ftyp'&&!top.some(a=>a.type==='moof'));
  const data=one(top,'mdat',1);
  const movie=children(one(top,'moov'));
  needClip(!movie.some(a=>a.type==='mvex'));
  const track=children(one(movie,'trak'));
  const media=children(one(track,'mdia'));
  needClip(text(one(media,'hdlr',12).p+8)==='soun');
  const info=children(one(media,'minf'));
  const refs=one(children(one(info,'dinf')),'dref',8);
  const ref=one(children(refs,8),'url ',4);
  needClip(u32(refs.p+4)===1&&(u32(ref.p)&1)===1);
  const tables=children(one(info,'stbl'));
  const stsd=one(tables,'stsd',8);
  needClip(u32(stsd.p+4)===1);
  const entry=one(children(stsd,8),'mp4a',28);
  const version=u16(entry.p+8);
  needClip(u16(entry.p+6)===1&&version<=1);
  const fields=children(entry,version?44:28);
  needClip(!fields.some(a=>a.type==='sinf'));
  const esds=one(fields.some(a=>a.type==='wave')?children(one(fields,'wave')):fields,'esds',8);
  const descriptor=(start,tag,end)=>{
    let p=start,n=0;
    needClip(bytes[p++]===tag);
    for(let i=0;i<4;i++){
      const b=bytes[p++];
      n=n*128+(b&127);
      if(!(b&128)){
        needClip(n&&p+n<=end);
        return {p,end:p+n};
      }
    }
    throw clipError('format');
  };
  const es=descriptor(esds.p+4,3,esds.end);
  needClip(es.p+3<=es.end&&!(bytes[es.p+2]&224));
  const config=descriptor(es.p+3,4,es.end);
  needClip(config.p+13<=config.end&&bytes[config.p]===64&&(bytes[config.p+1]>>>2)===5);
  const asc=descriptor(config.p+13,5,config.end);
  needClip(asc.p+2<=asc.end);
  const spec=u16(asc.p),freq=(spec>>>7)&15,channels=(spec>>>3)&15;
  const rate=[0,0,0,48000,44100,32000,24000,22050,16000,12000,11025,8000][freq];
  needClip(spec>>>11===2&&(spec&7)===0&&rate&&(channels===1||channels===2),'codec');
  const sampleSize=one(tables,'stsz',12);
  const count=u32(sampleSize.p+8),fixed=u32(sampleSize.p+4);
  needClip(count>0);
  needClip(count*1024<=Math.ceil(ms*rate/1000)+8192,'long');
  needClip(fixed||sampleSize.p+12+count*4<=sampleSize.end);
  const raw=count*1024;
  const timing=box=>{
    const v=bytes[box.p],at=box.p+(v?20:12);
    needClip(v<=1&&at+(v?12:8)<=box.end);
    const scale=u32(at);
    needClip(scale);
    return {scale,duration:v?u64(at+4):u32(at+4)};
  };
  const {scale}=timing(one(media,'mdhd'));
  const table=one(tables,'stts',8),rows=u32(table.p+4);
  needClip(rows&&rows<=count&&table.p+8+rows*8<=table.end);
  let size=0,ticks=0;
  for(let p=table.p+8;p<table.p+8+rows*8;p+=8){
    const n=u32(p),d=u32(p+4);
    needClip(n&&n<=count&&d&&d<=scale);
    size+=n;ticks+=n*d;
  }
  const timed=Math.round(ticks*rate/scale);
  needClip(size===count&&timed<=raw+1&&timed>raw-4096);
  let trim=0,frames=Math.min(raw,timed);
  if(track.some(a=>a.type==='edts')){
    const {p,end}=one(children(one(track,'edts')),'elst',20);
    const v=bytes[p];
    needClip(v<=1&&u32(p+4)===1&&p+(v?28:20)<=end&&u32(p+(v?24:16))===65536);
    const span=v?u64(p+8):u32(p+8),begin=v?u64(p+16):u32(p+12);
    const movieTime=timing(one(movie,'mvhd'));
    trim=Math.round(begin*rate/scale);
    const length=Math.round(span*rate/movieTime.scale);
    needClip(trim<=8192&&length>0&&length<=raw-trim+Math.ceil(rate/movieTime.scale));
    frames=Math.min(frames-trim,length);
    needClip(raw-trim-frames<=4096);
  }
  needClip(frames>0);
  // Resolve sample offsets by chunk. Refuse gaps in the chunk table,
  // overlapping media and samples that point outside this file's mdat.
  const wide=tables.some(a=>a.type==='co64');
  const offsets=one(tables,wide?'co64':'stco',8);
  const chunks=u32(offsets.p+4);
  const map=one(tables,'stsc',8),runs=u32(map.p+4);
  needClip(chunks&&chunks<=count&&offsets.p+8+chunks*(wide?8:4)<=offsets.end&&
    runs&&runs<=chunks&&map.p+8+runs*12<=map.end&&u32(map.p+8)===1);
  const body=new Uint8Array(data.end-data.p+count*7);
  let cursor=0,sample=0,last=data.p;
  for(let run=0;run<runs;run++){
    const row=map.p+8+run*12,first=u32(row),n=u32(row+4);
    const next=run+1<runs?u32(row+12):chunks+1;
    needClip(first<next&&next<=chunks+1&&n>0&&n<=count&&u32(row+8)===1);
    for(let c=first-1;c<next-1;c++){
      let from=wide?u64(offsets.p+8+8*c):u32(offsets.p+8+4*c);
      needClip(from>=last&&sample+n<=count);
      for(let i=0;i<n;i++,sample++){
        const size=fixed||u32(sampleSize.p+12+sample*4),len=size+7;
        needClip(size>0&&len<=8191&&from+size<=data.end);
        body.set([255,241,64|(freq<<2),channels<<6|len>>>11,(len>>>3)&255,
          ((len&7)<<5)|31,252],cursor);
        body.set(bytes.subarray(from,from+size),cursor+7);
        cursor+=len;from+=size;
      }
      last=from;
    }
  }
  needClip(sample===count);
  return {kind:'M4A',body:body.subarray(0,cursor),rate,channels,frames,raw,trim,block:1024};
}

export function compressedClip(bytes,ms){
  try{
    const parsed=clipView(bytes).text(4)==='ftyp'?readM4A(bytes,ms):readLayer3(bytes,ms);
    needClip(parsed.frames<=Math.floor(ms*parsed.rate/1000),'long');
    return parsed;
  }catch(e){
    if(e instanceof RangeError)throw clipError('format');
    throw e;
  }
}

export function clipWindow(info,length){
  const {raw,frames,block,trim}=info;
  if(length===frames)return {start:0,frames};
  if(length===raw)return {start:trim,frames};
  // Some native AAC decoders already omit the first priming block. Some
  // MP3 decoders return an extra decoded silent Xing/Info frame instead.
  if(info.kind==='M4A'&&length===raw-block&&trim>=block)
    return {start:trim-block,frames};
  if(info.kind==='MP3'&&info.tag&&length===raw+block)
    return {start:trim+block,frames};
  // Different decoder delay. Only accept a complete, bounded signal. Do
  // not guess where to cut or let an overrun spill into another chapter.
  needClip(length>0&&length<=raw+block&&length>=frames-block,'decode');
  return {start:0,frames:length};
}

async function decodeNative(info){
  const Audio=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext;
  needClip(Audio,'decode');
  try{
    const ctx=new Audio(2,1,info.rate);
    const {body}=info;
    const buffer=body.byteLength===body.buffer.byteLength?body.buffer:body.slice().buffer;
    return await new Promise((resolve,reject)=>{
      ctx.decodeAudioData(buffer,resolve,reject)?.catch(reject);
    });
  }catch{
    throw clipError('decode');
  }
}

export async function decodeClip(bytes,ms){
  const info=compressedClip(bytes,ms);
  const decoded=await decodeNative(info);
  const {kind,rate,channels}=info;
  needClip(decoded.sampleRate===rate&&decoded.numberOfChannels>=channels&&decoded.numberOfChannels<=2,'decode');
  const {start,frames}=clipWindow(info,decoded.length);
  needClip(start>=0&&start+frames<=decoded.length,'decode');
  const duration=Math.ceil(1000*frames/rate);
  needClip(duration<=ms,'long');
  needClip(duration>=80,'short');
  const data=new DataView(new ArrayBuffer(frames*channels*2));
  let audible=false;
  for(let c=0;c<channels;c++){
    const src=decoded.getChannelData(c);
    for(let p=0;p<frames;p+=524288){
      const end=Math.min(frames,p+524288);
      for(let i=p;i<end;i++){
        const val=Math.round(32767*Math.max(-1,Math.min(1,src[start+i])));
        if(val)audible=true;
        data.setInt16(2*(i*channels+c),val,true);
      }
      if(end<frames)await new Promise(ok=>setTimeout(ok,0));
    }
  }
  needClip(audible,'silent');
  return Object.freeze({rate,channels,frames,ms:duration,pcm:new Blob([data.buffer]),kind});
}

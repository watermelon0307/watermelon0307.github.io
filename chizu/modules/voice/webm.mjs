// 部分瀏覽器的 MediaRecorder 產出串流 WebM，Info 缺少 Duration，播放器會顯示 Infinity。
// 只處理本站剛錄的無索引串流。不猜其他結構，不處理使用者匯入的檔案，也不重新編碼。
function lengthAt(data,at){
  if(!data[at])return null;
  const bytes=Math.clz32(data[at])-23;
  if(at+bytes>data.length)return null;
  let value=data[at]&(0xff>>bytes);
  let open=value===(0xff>>bytes);
  for(let i=1;i<bytes;i++){
    value=value*256+data[at+i];
    open=open&&data[at+i]===255;
  }
  return {bytes,open,value};
}
export function durationHeader(data,seconds){
  if(!Number.isFinite(seconds)||seconds<=0||data.length<24)return;
  const id=at=>((data[at]<<24)|(data[at+1]<<16)|(data[at+2]<<8)|data[at+3])>>>0;
  if(id(0)!==0x1a45dfa3)return;
  const ebml=lengthAt(data,4);
  if(!ebml||ebml.open||ebml.value>4096)return;
  let at=4+ebml.bytes+ebml.value;
  if(id(at)!==0x18538067)return;
  const segment=lengthAt(data,at+4);
  if(!segment?.open)return;
  at+=4+segment.bytes;
  if(id(at)!==0x1549a966)return;
  // 使用原本的一位元組長度欄。超出可用範圍就保留原檔。
  const size=lengthAt(data,at+4),insert=11;
  if(size?.bytes!==1||size.value+insert>=127)return;
  const to=at+5+size.value;
  if(to+4>data.length||id(to)!==0x1654ae6b)return;
  let scale=1000000;
  for(let i=at+5;i<to;){
    const n=data[i]?Math.clz32(data[i])-23:0;
    if(!n||n>4)return;
    const field=lengthAt(data,i+n);
    if(!field||field.open||i+n+field.bytes+field.value>to)return;
    const key=id(i)>>>((4-n)*8);
    if(key===0x4489||key===0xbf)return;
    i+=n+field.bytes;
    if(key===0x2ad7b1){
      if(field.value>6)return;
      scale=0;
      for(let j=0;j<field.value;j++)scale=scale*256+data[i+j];
      if(!scale)return;
    }
    i+=field.value;
  }
  const bytes=new Uint8Array(to+insert);
  bytes.set(data.subarray(0,to));
  bytes[at+4]+=insert;
  bytes.set([0x44,0x89,0x88],to);
  new DataView(bytes.buffer).setFloat64(to+3,seconds*1e9/scale);
  return {bytes,to};
}

export async function withDuration(file,seconds){
  if(!file.type.startsWith('audio/webm'))return file;
  try{
    const header=new Uint8Array(await file.slice(0,8192).arrayBuffer());
    const result=durationHeader(header,seconds);
    if(result)return new File([result.bytes,file.slice(result.to)],file.name,{type:file.type,lastModified:file.lastModified});
  }catch{ /* 不能補入長度時，原音仍可下載。 */ }
  return file;
}

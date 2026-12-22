// Shared by the ANGEL.NET device library and public single-file builder.
// Reject partial responses, redirects and non-original audio before use.
export const checked=signal=>{if(signal?.aborted)throw new DOMException('Cancelled','AbortError');};
export async function intact(buf,story,signal){
  if(!(buf instanceof Uint8Array)||buf.byteLength!==story.bytes)throw Error('damaged');
  const digest=await crypto.subtle.digest('SHA-256',buf);
  checked(signal);
  if(Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')!==story.sha)throw Error('damaged');
  return buf;
}
async function verify(response,story,{signal,progress}={}){
  checked(signal);
  const size=response.headers.get('Content-Length');
  if(response.status!==200||response.headers.has('Content-Range')||
      (size!==null&&Number(size)!==story.bytes)||!response.body)throw Error('damaged');
  const reader=response.body.getReader(),buf=new Uint8Array(story.bytes);
  let count=0,finished=false;
  try{
    for(;;){
      const {value,done}=await reader.read();
      checked(signal);
      if(done){finished=true;break;}
      if(count+value.byteLength>story.bytes)throw Error('damaged');
      buf.set(value,count);
      count+=value.byteLength;
      progress?.(count,story.bytes);
    }
  }finally{
    if(!finished)reader.cancel().catch(()=>{});
    reader.releaseLock();
  }
  if(count!==story.bytes)throw Error('damaged');
  return intact(buf,story,signal);
}
// WebKit can reject FileReader on a Blob while offline even when all
// the bytes were read successfully from IndexedDB. Encode the byte array
// directly. The fallback uses multiples of three to avoid interior padding.
export async function playable(bytes){
  const prefix='data:audio/mpeg;base64,';
  if(typeof bytes.toBase64==='function')return prefix+bytes.toBase64();
  const parts=[prefix],chunk=3*8192;
  let last=performance.now();
  for(let offset=0;offset<bytes.length;offset+=chunk){
    const slice=bytes.subarray(offset,offset+chunk);
    parts.push(btoa(String.fromCharCode(...slice)));
    if(performance.now()-last>=7){
      await new Promise(done=>setTimeout(done,0));
      last=performance.now();
    }
  }
  return parts.join('');
}

export async function originalBytes(story,url,options={}){
  const {signal}=options;
  checked(signal);
  const response=await fetch(url,{signal,cache:'no-store',mode:'same-origin',
    credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
  if(!response.ok)throw Error('network');
  return verify(response,story,options);
}

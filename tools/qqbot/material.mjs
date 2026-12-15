import {artRoot} from './panels.mjs';

// Only the 14 public illustrations pinned at build time can be uploaded.
// Neither group settings nor signed user attachments ever enter this cache.
export const posterManifest=/*PUBLIC_QQ_ART*/{};
const embeddedWelcome=/*PINNED_WELCOME*/'';
const localPosters=new Map();
export async function posterBytes(url,manifest=posterManifest){
  const file=manifest[url];
  if(!file||!url.startsWith(artRoot)||file.size>1500000)return;
  if(localPosters.has(file.sha256))return localPosters.get(file.sha256);
  let bytes;
  if(embeddedWelcome&&url===artRoot+'angel-welcome.png'){
    const data=atob(embeddedWelcome);
    bytes=new Uint8Array(data.length);
    for(let i=0;i<data.length;i++)bytes[i]=data.charCodeAt(i);
  }else{
    const r=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(5500)}).catch(()=>{throw Error('picture-network')});
    if(!r.ok)throw Error('picture');
    bytes=new Uint8Array(await r.arrayBuffer());
  }
  if(bytes.length!==file.size)throw Error('picture');
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
  if(digest!==file.sha256)throw Error('picture');
  if(localPosters.size>=3)localPosters.delete(localPosters.keys().next().value);
  localPosters.set(file.sha256,bytes);
  return bytes;
}
export function posterData(bytes){
  let raw='';
  for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(raw);
}

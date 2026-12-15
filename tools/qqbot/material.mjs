import {access,hash,randomId} from './gateway.mjs';
import {artRoot} from './panels.mjs';

// Only the 14 public illustrations pinned at build time can be uploaded.
// Neither group settings nor signed user attachments ever enter this cache.
export const posterManifest=/*PUBLIC_QQ_ART*/{};
const embeddedWelcome=/*PINNED_WELCOME*/'';
const localPosters=new Map();
const validRef=url=>typeof url==='string'&&/^qqbot-media:\/\/image\/v1\/[a-zA-Z0-9_.=~-]{1,1024}$/.test(url);
const artApi='https://api.bot.qq.com/v2/media-images/';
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
async function materialPost(cfg,stage,body){
  const token=await access(cfg).catch(()=>{throw Error('credentials')});
  const response=await fetch(artApi+stage,{method:'POST',redirect:'manual',signal:AbortSignal.timeout(5500),
    headers:{Authorization:'QQBot '+token,'Content-Type':'application/json'},body:JSON.stringify(body)}).catch(()=>{throw Error(stage+'-network')});
  const result=await response.json().catch(()=>null);
  const code=Number(result?.code??result?.err_code??0);
  if(!response.ok||!result||code){
    throw Error(stage+'-'+response.status+'-'+(Number.isSafeInteger(code)&&code>0&&code<=999999999?code:0));
  }
  return result;
}
async function uploadPoster(cfg,url,file,manifest){
  const bytes=await posterBytes(url,manifest);
  if(!bytes)throw Error('picture');
  const name='warmth-'+file.sha256.slice(0,16)+'.png';
  const task=await materialPost(cfg,'prepare',{file_name:name,file_size:file.size,content_type:'image/png',md5:file.md5,sha1:file.sha1});
  const signed=task.presigned_url;
  if(!task.upload_id||typeof signed!=='string'||!/^https:\/\/[a-z0-9-]+\.cos\.[a-z0-9-]+\.myqcloud\.com\//i.test(signed))throw Error('upload-url');
  // This URL was signed by QQ. Never forward the bot authorization to COS.
  const response=await fetch(signed,{method:'PUT',body:bytes,redirect:'manual',signal:AbortSignal.timeout(9000),
    headers:{'Content-Type':'image/png'}}).catch(()=>{throw Error('upload-network')});
  const md5=response.headers.get('etag')?.replaceAll('"','').toLowerCase();
  if(!response.ok||md5!==file.md5)throw Error('upload-'+response.status);
  const done=await materialPost(cfg,'complete',{upload_id:task.upload_id,md5});
  if(!validRef(done.url))throw Error('reference');
  return {ref:done.url,until:Date.now()+Math.min(7776000,Number(done.ttl)||7776000)*1000};
}

// A single uploader wins across webhook, foreground and cloud workers.
// Cache errors for a short time. A failed upload never sends a group message.
export async function nativePoster(store,cfg,url,create=false,manifest=posterManifest){
  const file=manifest[url];
  if(!store||cfg.cards===false||!file||!url.startsWith(artRoot))return;
  const key='art/'+await hash(cfg.app+':'+file.sha256);
  const now=Date.now();
  const record=(await store.get(key)).value;
  if(record?.until>now&&(record.ref||record.lease||record.version===2))return validRef(record.ref)?record.ref:undefined;
  if(!create)return;
  const lease=randomId();
  const won=await store.change(key,v=>v?.until>now&&(v.ref||v.lease||v.version===2)?undefined:{lease,until:now+60000});
  if(!won)return;
  let result;
  try{
    result=await uploadPoster(cfg,url,file,manifest);
    console.info('qq-link art-ready');
  }catch(error){
    const type=/^(?:picture|reference|credentials|(?:picture|prepare|upload|complete)-network|upload-url|(?:prepare|complete)-\d+-\d+|upload-\d+)$/.test(error.message)?error.message:'network';
    console.warn('qq-link art-'+type);
    result={version:2,until:now+1800000};
  }
  await store.change(key,v=>v?.lease===lease?result:undefined);
  return result.ref;
}
export async function warmWelcome(store,cfg){
  if(await nativePoster(store,cfg,artRoot+'angel-welcome.png',true))
    await nativePoster(store,cfg,artRoot+'angel-hub.png',true);
}

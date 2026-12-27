// 記住上一次成功的連線。試連線失敗時不動舊金鑰、資料夾、裝置編號或錢包授權。
import {db} from '../../core/db.mjs';
import {commitSecrets} from '../../core/secrets.mjs';
import {settings} from '../../core/settings.mjs';
import {SyncError} from './remotes.mjs';
import {walletKey} from './wallet-access.mjs';

export const S_DAV='同步 WebDAV',S_S3='同步 S3',S_PASS='同步密碼';
const binding='sync:connection';
const stale=()=>new SyncError('同步位置或權限已變更，請重試。');

// 分頁之間由 settings 的 storage 事件通知。每次讀取前再核對與機密一起提交的授權，
// 讓尚未收到通知的分頁也不能沿用舊的連線。
export async function checkBinding(to){
  const link=await db.kvGet(binding);
  if(link?.id!==to?.connection)throw stale();
  return link;
}
export function setWallet(allow,to=settings.peek('sync.to'),last=settings.peek('sync.last')){
  if(allow&&(!last?.room||!to?.at||to!==settings.peek('sync.to')||last!==settings.peek('sync.last')||last.mark!==to.at))
    throw new SyncError('請先連接加密的同步空間。');
  if(!allow)settings.set('sync.wallet',undefined);
  return (async()=>{
    const link=await checkBinding(to);
    const grant=allow?walletKey(to,last.room):undefined;
    if(to!==settings.peek('sync.to')||allow&&last!==settings.peek('sync.last')||
      !await db.kvSwap(binding,link,{id:to?.connection,grant}))throw stale();
    if(to===settings.peek('sync.to'))settings.load({'sync.wallet':grant});
  })();
}
export async function saveConnection({to,secret,pass,dir},me,state,guard){
  const old=settings.peek('sync.to'),credentials=[];
  const name=t=>t?.type==='dav'?S_DAV:t?.type==='s3'?S_S3:null;
  const was=name(old);
  if(was&&was!==name(to))credentials.push({name:was,value:null});
  if(secret&&name(to))credentials.push({name:name(to),value:secret,hosts:[new URL(to.url||to.endpoint).hostname],note:'同步與備份'});
  if(pass!==undefined)credentials.push({name:S_PASS,value:pass||null,note:'同步內容的加密密碼'});
  await commitSecrets(credentials,[
    [binding,{id:to.connection}],['sync:dir',dir],['sync:dev',me.id],['sync:state',state],['sync:wallet',undefined]
  ],guard);
  settings.load({'sync.wallet':undefined,'sync.last':undefined,'sync.clash':undefined,'sync.to':to});
}
export async function forgetConnection(){
  const to=settings.peek('sync.to');
  if(!to)return;
  await checkBinding(to);
  const names=[S_PASS,to.type==='dav'&&S_DAV,to.type==='s3'&&S_S3].filter(Boolean);
  await commitSecrets(names.map(name=>({name,value:null})),[
    [binding,{id:null}],['sync:wallet',undefined],['sync:state',undefined],['sync:dir',undefined]
  ],()=>{if(to!==settings.peek('sync.to'))throw stale();});
  settings.load({'sync.to':undefined,'sync.wallet':undefined,'sync.last':undefined,'sync.clash':undefined});
}

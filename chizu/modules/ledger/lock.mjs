// 密碼只限制這台裝置的錢包畫面和工具。資料本身沒有加密，驗證資料不進帳本、匯出或同步。
import {dismissPrivate,hasPrivateLayer} from '../../core/ui/overlay.mjs';
import { signal } from '../../core/lib.mjs';
import { db } from '../../core/db.mjs';
import { b64, unb64 } from '../sync/pack.mjs';

const K='ledger.lock', B='ledger.bookLocks', PING='cz.ledger.relock';
const enc=new TextEncoder(), rnd=n=>crypto.getRandomValues(new Uint8Array(n));
const pending={on:true,open:false,bio:false,after:1,busy:true};
export const lock=signal(pending);
export const shut=()=>lock.value.on&&!lock.value.open;
const opened=signal(new Set()), pins=signal({});
let box, left=0, revision=0;
export const separate=id=>!!id&&Object.hasOwn(pins.value,id);
export const anySeparate=()=>Object.keys(pins.value).length>0;
export const bookShut=b=>!!b&&(shut()||((separate(b.id)||(!!b.guard&&lock.value.on))&&!opened.value.has(b.id)));
export const closeBook=id=>{
  if(opened.peek().has(id))dismiss();
  const set=new Set(opened.peek());
  set.delete(id);opened.value=set;
};
const reveal=id=>{if(!shut())opened.value=new Set([...opened.peek(),id]);};
const sync=open=>{
  lock.value={on:!!box,open:!box||open,bio:!!box?.bio,after:box?.after??1};
};
function dismiss(){
  if(hasPrivateLayer('money')||/#\/(?:ledger|things|wardrobe|subs|receipts|travel)(?:$|[/?])/.test(location.hash))
    dismissPrivate();
}
function relock(){
  if(!lock.peek().busy)revision++;
  if(opened.peek().size||box)dismiss();
  opened.value=new Set();
  if(!lock.peek().busy&&!lock.peek().failed)sync(false);
}
function announce(action='changed'){
  // 分頁間只有重新讀取的訊號，不能以分頁訊息解鎖或傳遞帳本編號。
  try{localStorage.setItem(PING,action+'.'+b64(rnd(8)));}catch{}
}
export function close(){relock();announce('close');}
export async function refresh(){
  const seq=++revision;
  lock.value=pending;
  opened.value=new Set();
  try{
    const [current,map]=await db.getMany('kv',[K,B]);
    if(seq!==revision)return;
    if((current&&!current.hash)||(map&&(Array.isArray(map)||typeof map!=='object'||Object.values(map).some(v=>!v?.hash))))throw Error();
    box=current;
    pins.value=map||{};
    sync(false);
  }catch{
    if(seq===revision)lock.value={...pending,busy:false,failed:true};
  }
}
export const ready=refresh();
if(typeof document!=='undefined'){
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){
      left=Date.now();
      if(opened.peek().size){dismiss();opened.value=new Set();}
      if(box?.after===0)relock();
    }else{
      if(left&&Date.now()-left>=(box?.after??1)*60000)relock();
      left=0;
    }
  });
  window.addEventListener('pagehide',relock);
  window.addEventListener('pageshow',e=>{if(e.persisted)refresh();});
  window.addEventListener('storage',e=>{
    if(e.key!==PING)return;
    relock();
    if(!e.newValue?.startsWith('close.'))refresh();
  });
}

const hash=async(pin,salt,iter)=>b64(new Uint8Array(await crypto.subtle.deriveBits(
  {name:'PBKDF2',salt,iterations:iter,hash:'SHA-256'},
  await crypto.subtle.importKey('raw',enc.encode(pin),'PBKDF2',false,['deriveBits']),256)));
export const weak=v=>!/^\d{4,8}$/.test(v)?'要 4 到 8 個數字':/^(\d)\1+$/.test(v)||'01234567890'.includes(v)||'09876543210'.includes(v)?'太好猜了，換一個':'';
async function makePin(pin){
  const w=weak(pin);if(w)throw Error(w);
  const salt=rnd(16),iter=300000;
  return {salt:b64(salt),iter,hash:await hash(pin,salt,iter),bad:0,wait:0};
}
async function conflict(){
  relock();await refresh();
  throw Error('鎖定設定已變更，請再試一次。');
}
async function check(current,pin){
  const seq=revision;
  const now=Date.now();
  if(current.wait>now)throw Error(`等 ${Math.ceil((current.wait-now)/1000)} 秒再試`);
  const attempt=await hash(pin,unb64(current.salt),current.iter);
  if(seq!==revision)throw Error("請重新輸入密碼。");
  if(attempt===current.hash)return {...current,bad:0,wait:0};
  const bad=(current.bad||0)+1;
  return {...current,bad,wait:bad>=5?now+Math.min(300,30*2**(bad-5))*1000:0};
}
function ensure(){
  if(shut())throw Error('請先解鎖起司錢包。');
}
async function write(v,old=box,auth=false){
  if(!auth)ensure();
  const seq=revision;
  if(!await db.kvSwap(K,old,v)||seq!==revision)return conflict();
  box=v;
  if(!auth){opened.value=new Set();announce();}
  sync(true);
}
export async function setPin(pin){
  await ready;ensure();
  const old=box;
  await write({...old,...await makePin(pin)},old);
}
export async function tryPin(pin){
  await ready;
  if(!box)return !shut();
  const old=box,next=await check(old,pin);
  if(next.bad){
    if(!await db.kvSwap(K,old,next))return conflict();
    if(box===old)box=next;
    return false;
  }
  await write(next,old,true);
  return true;
}
export const drop=()=>write(undefined);
export const setAfter=after=>write({...box,after});

async function updatePin(id,old,next,auth=false){
  const seq=revision,map=await db.kvGet(B);
  if(!id||!id.startsWith('lbook_')||JSON.stringify(map?.[id])!==JSON.stringify(old))return conflict();
  ensure();
  const updated={...map};
  if(next)updated[id]=next;else delete updated[id];
  if(!await db.kvSwap(B,map,updated)||seq!==revision)return conflict();
  if(!auth)closeBook(id);
  pins.value=updated;
  if(!auth)announce();
}
export async function setBookPin(id,pin){
  await ready;ensure();
  const old=pins.peek()[id];
  if(old&&!opened.peek().has(id))throw Error('請先解鎖這本帳。');
  const next=await makePin(pin);
  if(old&&!opened.peek().has(id))throw Error('請重新解鎖這本帳。');
  await updatePin(id,old,next);
}
export async function dropBookPin(id){
  ensure();
  if(!separate(id)||!opened.peek().has(id))throw Error('請先解鎖這本帳。');
  await updatePin(id,pins.peek()[id],undefined);
}
export async function tryBookPin(id,pin){
  ensure();
  if(!separate(id)){
    if(!box||!await tryPin(pin)||separate(id))return false;
    reveal(id);return true;
  }
  const old=pins.peek()[id],next=await check(old,pin);
  await updatePin(id,old,next,true);
  if(next.bad)return false;
  reveal(id);return true;
}
export async function openBookBio(id){
  if(separate(id)||!await tryBio()||separate(id)||shut())return false;
  reveal(id);return true;
}
// ── Face ID／指紋 ── 交給系統驗證，芝芝只知道過了沒有
export async function canBio() { try { const P = window.PublicKeyCredential; return !!P && window.isSecureContext && !!(await P.isUserVerifyingPlatformAuthenticatorAvailable?.()); } catch { return false; } }
export async function addBio() { ensure();const old=box;if(!old)throw Error("請先設好錢包密碼");const c = await navigator.credentials.create({ publicKey: { rp: { name: '芝芝' }, user: { id: rnd(16), name: 'chizu-ledger', displayName: '芝芝收支' }, challenge: rnd(32), pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000, attestation: 'none' } }); if (!c) throw new Error('沒有設定成功'); await write({ ...old, bio: b64(new Uint8Array(c.rawId)) },old); }
export const dropBio = () => { const { bio, ...x } = box; return write(x); };
export async function tryBio() { if (!box?.bio) return false; const old=box, a = await navigator.credentials.get({ publicKey: { challenge: rnd(32), allowCredentials: [{ type: 'public-key', id: unb64(box.bio) }], userVerification: 'required', timeout: 60000 } }), d = new Uint8Array(a?.response?.authenticatorData || 0), ok = d.length > 32 && (d[32] & 0x05) === 0x05; if (ok) await write({ ...old, bad: 0, wait: 0 },old,true); return ok; }

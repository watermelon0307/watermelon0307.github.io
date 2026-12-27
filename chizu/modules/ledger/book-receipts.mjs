// 帳本交換檔永遠不放收據。使用者逐張確認，另存有密碼的檔案，只補上同一帳本相符交易缺少的照片。
import {store} from '../../core/store.mjs';
import {blobs} from '../../core/blobs.mjs';
import {keyFrom,lock,unlock,isLocked,b64} from '../sync/pack.mjs';
import {photoFile} from './card-photo.mjs';
import {bookShut,shut} from './lock.mjs';
import {veiled,readable} from './data.mjs';

const MAX=12*1024*1024;
const error=reason=>{throw Error(reason);};
const imageId=s=>typeof s==='string'&&/^blob_[0-9A-Z]{26}$/.test(s);
const fits=(e,b)=>e?.kind==='expense'&&e.bookId===b.id&&!e.secret&&!e.locked&&readable(e);
const check=(b,alive)=>{
  if(!b||shut()||veiled()||bookShut(b)||b.archived||b.kind!=='lbook'||b.secret||b.locked||b.solo||b.deletedAt||store.peek(b.id)!==b||!alive())
    error('帳本已變動或上鎖，請重新開啟。');
};
export const choices=b=>b.role==='view'?[]:store.where('expense',e=>fits(e,b)&&imageId(e.receipt)&&!e.receivedProof)
  .sort((a,b)=>b.date.localeCompare(a.date));
function pack(bytes){
  const pieces=[];
  for(let i=0;i<bytes.length;i+=24576)pieces.push(b64(bytes.subarray(i,i+24576)));
  return pieces.join('');
}
export async function sealReceipts(b,rows,pass,alive=()=>true){
  check(b,alive);
  if(b.role==='view'||!rows.length||rows.length>30)error('請勾選 1 到 30 張自己加入的收據。');
  if(typeof pass!=='string'||pass.length<8)error('密碼至少要有 8 個字。');
  const valid=new Set(choices(b)),items=[];
  let total=0;
  for(const e of rows){
    check(b,alive);
    if(!valid.delete(e)||store.peek(e.id)!==e)error('憑證已變更，請重新勾選。');
    const blob=await blobs.blob(e.receipt);
    if(!blob)error('有照片無法讀取。');
    // 先重繪到畫布，清除照片的定位資料與原始檔名。
    const {draft}=await photoFile(blob);
    total+=draft.size;
    if(total>MAX)error('合計不能超過 12 MB，請分成幾次儲存。');
    items.push({id:e.id,date:e.date,amount:e.amount,currency:e.currency,image:pack(new Uint8Array(await draft.arrayBuffer()))});
  }
  const salt=crypto.getRandomValues(new Uint8Array(16)),key=await keyFrom(pass,salt);
  const encrypted=await lock(new TextEncoder().encode(JSON.stringify({app:'cheese-receipts',v:1,book:b.id,items})),key);
  check(b,alive);
  if(rows.some(e=>store.peek(e.id)!==e))error('憑證已變更，請重新勾選。');
  return new Blob([salt,encrypted],{type:'application/octet-stream'});
}
export async function readReceipts(b,file,pass,alive=()=>true){
  if(shut()||veiled()||!alive())error('請先解鎖並顯示金額。');
  if(b)check(b,alive);
  if(!pass||file.size>17*1024*1024||file.size<48)error('請選擇收據檔並輸入密碼。');
  const bytes=new Uint8Array(await file.arrayBuffer()),body=bytes.subarray(16);
  if(!isLocked(body))error('請選擇芝芝的加密收據檔。');
  const data=await unlock(body,await keyFrom(pass,bytes.slice(0,16)));
  if(shut()||veiled()||!alive())error('請先解鎖並顯示金額。');
  const j=JSON.parse(new TextDecoder().decode(data));
  // 從系統分享進來的檔案沒有指定帳本。只採用解鎖後的識別碼，不依名稱猜測。
  if(!b){
    if(j?.app!=='cheese-receipts'||j.v!==1||!/^lbook_[\w-]{1,50}$/.test(j.book))error('請選擇芝芝的加密收據檔。');
    b=store.peek(j.book);
    if(!b||b.kind!=='lbook'||b.solo||b.archived||b.deletedAt||b.locked||b.secret||bookShut(b))
      error('請先匯入或解鎖對應的共同帳本。');
  }
  check(b,alive);
  if(j?.app!=='cheese-receipts'||j.v!==1||j.book!==b.id||!Array.isArray(j.items)||j.items.length>30)
    error('這份檔案不屬於這本帳。');
  const seen=new Set(),rows=[];
  let total=0;
  for(const obj of j.items){
    const e=store.peek(obj?.id);
    if(!fits(e,b)||e.receipt||e.date!==obj.date||e.amount!==obj.amount||e.currency!==obj.currency||seen.has(e.id))continue;
    seen.add(e.id);
    if(typeof obj.image!=='string'||!obj.image.startsWith('/9j/'))error('收據影像格式有誤。');
    total+=obj.image.length;
    if(total>MAX*4/3+128)error('收據檔過大。');
    const raw=atob(obj.image),buf=new Uint8Array(raw.length);
    for(let i=0;i<raw.length;i++)buf[i]=raw.charCodeAt(i);
    const {draft}=await photoFile(new Blob([buf],{type:'image/jpeg'}));
    check(b,alive);
    rows.push({e,blob:draft});
  }
  return {book:b,rows,skipped:j.items.length-rows.length};
}
export async function putReceipts(b,rows,alive=()=>true){
  const ids=[];
  const guard=()=>{
    check(b,alive);
    if(!rows.length||rows.length>30||new Set(rows.map(r=>r.e.id)).size!==rows.length||
      rows.some(({e,blob})=>!fits(e,b)||e.receipt||store.peek(e.id)!==e||blob?.type!=='image/jpeg'))
        error('原始交易或收據已變更，請重新核對。');
  };
  guard();
  try{
    for(const {blob} of rows){
      check(b,alive);
      ids.push(await blobs.put(blob,{name:'共同收據',private:true}));
    }
    guard();
    store.tx('附上共同收據',()=>rows.forEach(({e},i)=>store.update(e.id,{receipt:ids[i],receivedProof:true,
      ...(e.sharedHere===e.version&&{sharedHere:e.version+1})},{keepTime:true})),
      {source:'ledger:exchange'});
    return ids.length;
  }catch(err){
    if(ids.length)await blobs.remove(ids);
    throw err;
  }
}

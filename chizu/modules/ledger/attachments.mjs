// 備份只看本機錢包的影像欄位。備註或外來檔案裡的字串不能用來取其他附件。
import { blobs, blobIdsIn } from '../../core/blobs.mjs';
import { b64 } from '../sync/pack.mjs';
import { bookShut,shut } from './lock.mjs';
import { store } from '../../core/store.mjs';

const LIMIT=32*1024*1024;
export function references(rows){
  const ids=new Set();
  for(const o of rows){
    if(o.kind==='lbook'&&typeof o.jacket?.look?.img==='string')blobIdsIn(o.jacket.look.img,ids);
    if(o.kind==='account'&&typeof o.look?.img==='string')blobIdsIn(o.look.img,ids);
    if(['expense','moneydraft'].includes(o.kind)&&typeof o.receipt==='string')blobIdsIn(o.receipt,ids);
    if((o.kind==='moneyday'||o.kind==='possession'||o.kind==='moneyorder')&&Array.isArray(o.photos)){
      for(const id of o.photos)if(typeof id==='string')blobIdsIn(id,ids);
    }
  }
  return ids;
}
function image(mime){return /^image\/(jpeg|jpg|png|gif|webp|avif|heic|heif|bmp)$/i.test(mime);}
function limit(total){if(total>LIMIT)throw Error('照片合計超過 32 MB，請關閉照片選項，或使用完整的資料備份。');}
export function checkWallet(){
  if(shut())throw Error('請先解鎖錢包。');
  if(store.all('lbook').some(bookShut))throw Error('請先在錢包裡解鎖個別上鎖的帳本。');
}
export async function backupFiles(rows) {
  const ids=references(rows),files=[];
  let total=0,missing=0;
  for(const id of ids){
    const rec=await blobs.get(id);
    if(!rec?.blob||!image(rec.blob.type)){missing++;continue;}
    total+=rec.blob.size;limit(total);
    const src=new Uint8Array(await rec.blob.arrayBuffer()),pieces=[];
    // 區塊大小是三的倍數，合併後只有末尾有填充字元。
    for(let begin=0;begin<src.length;begin+=24576)pieces.push(b64(src.subarray(begin,begin+24576)));
    files.push({id,mime:rec.blob.type,body:pieces.join('')});
  }
  if(missing)throw Error(`有 ${missing} 張照片無法讀取。請先檢查附件，或關閉照片選項。`);
  return files;
}
// 備份檔的 MIME 只作提示，仍核對圖檔開頭；收據與卡面只接受點陣影像。
function matchesType(bytes,type){
  const begins=(text,offset=0)=>[...text].every((v,i)=>bytes[i+offset]===v.charCodeAt(0));
  if(bytes.length<12)return false;
  switch(type.toLowerCase().slice(6)){
    case 'jpeg':case 'jpg':return begins('\xff\xd8\xff');
    case 'png':return begins('\x89PNG\r\n\x1a\n');
    case 'webp':return begins('RIFF')&&begins('WEBP',8);
    case 'gif':return begins('GIF87a')||begins('GIF89a');
    case 'bmp':return begins('BM');
    case 'heic':case 'heif':case 'avif':return begins('ftyp',4);
    default:return false;
  }
}
function decode(file){
  const bad=()=>{throw Error('備份含有無法辨識的照片，尚未寫入。');};
  if(!file.body||file.body.length%4)bad();
  let str;
  try{str=atob(file.body);}catch{bad();}
  const bytes=new Uint8Array(str.length);
  for(let i=0;i<str.length;i++)bytes[i]=str.charCodeAt(i);
  if(!matchesType(bytes,file.mime))bad();
  return bytes;
}
export async function restoreFiles(j,guard=checkWallet){
  guard();
  const refs=references(j.items),records=[];
  let total=0;
  for(const file of j.files||[]){
    if(!file||!refs.delete(file.id)||typeof file.mime!=='string'||!image(file.mime)||typeof file.body!=='string')
      throw Error('照片資料不完整。');
    total+=file.body.length/4*3-(file.body.endsWith('==')?2:file.body.endsWith('=')?1:0);
    limit(total);
    const bytes=decode(file),local=await blobs.get(file.id);
    if(local){
      const old=local.blob?.size===bytes.length?new Uint8Array(await local.blob.arrayBuffer()):null;
      if(!old||!bytes.every((b,i)=>b===old[i]))throw Error('照片與本機內容不符，請核對備份。');
      continue;
    }
    records.push({id:file.id,blob:new Blob([bytes],{type:file.mime})});
  }
  guard();
  await blobs.addPrivate(records,'錢包照片');
  return records.map(x=>x.id);
}

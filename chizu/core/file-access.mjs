// 一份檔案可能同時被幾筆資料引用。只要其中一份受限，一般檔案工具就不應該傳出它。
import {store} from './store.mjs';
import {blobIdsIn} from './blobs.mjs';
import {kindInfo} from './registry.mjs';
import {appAllows} from './app-access.mjs';

export function shareableOwner(o){
  if(!o||!appAllows(o)||o.deletedAt||o.secret||o.locked)return false;
  const k=kindInfo(o.kind);
  if(k.private||k.ai===false||['conversation','chat','memory','credential','voucher','lifefile'].includes(o.kind))return false;
  if(o.kind==='record'||o.kind==='collection'){
    const c=o.kind==='record'?store.peek(o.collectionId):o;
    if(!c||kindInfo(c.system).private||c.system==='subs')return false;
  }
  return true;
}
export function restrictedFiles(){
  const ids=new Set();
  for(const o of store.everything())if(!shareableOwner(o))blobIdsIn(o,ids);
  for(const o of store.everything({trash:true}))blobIdsIn(o,ids);
  return ids;
}
export function mayUseFile(b,blocked){
  return !!b&&!b.private&&!(blocked||restrictedFiles()).has(b.id);
}

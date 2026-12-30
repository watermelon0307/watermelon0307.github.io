// 草稿必須明確另存，才保留可重新編輯的原件。相簿只接受完成的圖片，兩者永不互相轉存。
// 每一版有獨立鍵，避免兩個分頁同時存檔蓋掉對方。列表只載入小型索引。
import {db,isTemporary} from '../../../core/db.mjs';
import {me} from '../../../core/account.mjs';
import {isOn} from '../../../core/registry.mjs';
import {shortId} from '../../../core/id.mjs';
import {ensure,sameLayout,move} from './layout.mjs';
import {guard} from './analyse.mjs';

// 分界只屬於這個編輯版本，換圖或換帳號不沿用。明確另存可編輯草稿才會一起寫入本機。
const choices=new WeakMap();
export const cutsFor=doc=>choices.get(doc);
export function rememberCuts(doc,config){
  if(!config?.grid){choices.delete(doc);return;}
  const {format,quality,width,grid}=config;
  choices.set(doc,{format,quality,width,grid,split:'',flow:false});
}

// 開啟面板、取消預覽和輸入尚未成立的寬度都不改歷史。套用與重設可獨立復原。
// 同一次開啟面板內連續改寬度、格式等，合併為一步。已另存的版本永遠不再修改。
export function reviseCuts(room,initial,doc,config){
  const state=room.data.peek(),prev=cutsFor(doc);
  if(state.doc!==doc||!prev&&!config.grid)return doc;
  const match=prev&&config.grid&&['x','y'].every(k=>{
    const a=prev.grid[k],b=config.grid[k];
    return a===b||Array.isArray(a)&&a.length===b.length&&a.every((n,i)=>b[i]===n);
  });
  if(match&&prev.format===config.format&&prev.width===config.width&&prev.quality===config.quality)return doc;
  if(!match||initial===doc||state.saved===doc){
    const next={...doc};
    rememberCuts(next,config);
    room.update(move(state,next));
    return next;
  }
  rememberCuts(doc,config);
  return doc;
}

export function carryCuts(before,after){
  const prev=cutsFor(before);
  if(prev&&sameLayout(before,after))rememberCuts(after,prev);
}

function base(room){
  guard(()=>room.live()&&room.owner===me.peek().id&&isOn('scan'));
  return 'stitch:v1:'+encodeURIComponent(String(room.owner))+':';
}
const index=(room,id)=>base(room)+'list:'+id;
const value=(room,id)=>base(room)+'entry:'+id;
const bytes=(room,id,n)=>base(room)+'image:'+id+':'+n;
function verify(room,record){
  if(!record||!Number.isSafeInteger(record.count)||record.count<1||record.count>80||!['draft','photo'].includes(record.kind)||!/^[a-z0-9]{24}$/.test(record.id))
    throw Error('這份紀錄無法開啟。');
  base(room);
}

export async function versions(room,kind){
  const prefix=index(room,'');
  const keys=(await db.keys('kv')).filter(k=>typeof k==='string'&&k.startsWith(prefix));
  const all=await Promise.all(keys.map(k=>db.kvGet(k)));
  base(room);
  return all.filter(it=>it?.kind===kind).sort((a,b)=>b.at-a.at);
}
export async function save(room,{name,doc,file,width,height},live=()=>true){
  const kind=doc?'draft':'photo';
  if(doc)ensure(doc.items);
  else if(!file?.size||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('相簿只接受單張圖片。');
  const meta={kind,id:shortId(24),name:name.trim().slice(0,96)||'長圖拼接',at:Date.now(),width,height,
    count:doc?doc.items.length:1,bytes:doc?doc.items.reduce((n,f)=>n+f.blob.size,0):file.size};
  verify(room,meta);
  if(isTemporary())throw Error('目前無法保留本機草稿或相簿，請改用下載。');
  // 某些 WebKit 的暫存資料庫會卡在內嵌 Blob 的寫入。
  // 每張存一個獨立二進位值，不收來源檔名。索引、設定與圖片同一筆交易，失敗不留半份草稿。
  const entries=[];
  const settings=doc?{...doc,items:doc.items.map(({blob,...item})=>item)}:null;
  try{
    const images=doc?doc.items.map(f=>f.blob):[file];
    for(const [i,blob] of images.entries()){
      guard(live);
      const data=await blob.arrayBuffer();
      entries.push([bytes(room,meta.id,i),{data,type:blob.type}]);
    }
    guard(live);
    entries.push([index(room,meta.id),meta],[value(room,meta.id),{settings,filename:file?.name,cuts:doc?cutsFor(doc):undefined}]);
    await db.kvBatch(entries);
  }catch(e){
    if(e.name!=='QuotaExceededError')throw e;
    throw Error('本機空間不足，請先下載成品或清理舊草稿。');
  }
  base(room);
  return meta;
}
export async function read(room,record){
  verify(room,record);
  const result=await db.kvGet(value(room,record.id));
  base(room);
  if(!result)throw Error('這份紀錄已經移除。');
  const {settings,filename}=result;
  if(record.kind==='draft'?!settings?.items||settings.items.length!==record.count:settings)
    throw Error('這份紀錄無法開啟。');
  const items=[];
  for(let i=0;i<record.count;i++){
    const packet=await db.kvGet(bytes(room,record.id,i));
    base(room);
    if(!packet?.data?.byteLength)throw Error('這份紀錄無法開啟。');
    const {data,type}=packet;
    if(!settings)return new File([data],filename,{type});
    items.push({...settings.items[i],blob:new Blob([data],{type})});
  }
  const doc={...settings,items:ensure(items)};
  if(result.cuts)rememberCuts(doc,result.cuts);
  return doc;
}
export async function remove(room,record){
  verify(room,record);
  const keys=[index(room,record.id),value(room,record.id)];
  for(let i=0;i<record.count;i++)keys.push(bytes(room,record.id,i));
  await db.kvBatch(keys.map(k=>[k,undefined]));
}

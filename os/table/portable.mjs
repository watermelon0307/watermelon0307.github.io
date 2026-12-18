// Manual and local snapshots carry just the per-profile module library.
// Backups cannot name arbitrary storage keys, provide JS or publish content.
import '../trpg-modules.js';

export const libraryKey='warmth.trpg.mods';
const version='warmth.table.library/1';
const maximum=8*1024*1024;
const safeId=id=>typeof id==='string'&&/^[\w.-]{1,40}$/.test(id)&&
  !['__proto__','prototype','constructor'].includes(id);
function rows(raw) {
  if (typeof raw!=='string'||raw.length>maximum) throw Error('書庫容量或格式有誤');
  const docs=JSON.parse(raw);
  if (!Array.isArray(docs)||docs.length>4096) throw Error('無法讀取模組清單');
  return docs;
}
function sanitize(doc,engine) {
  if (!safeId(doc?.id)||typeof doc.title!=='string') throw Error('無效的模組識別碼或標題');
  const source=['custom','ai','import'].includes(doc.source)?doc.source:'import';
  const cleaned=engine.clean(doc,source);
  if (!cleaned.ok || !cleaned.mod || !cleaned.mod.scenes.length || !cleaned.mod.endings.length)
    throw Error('模組缺少場景或結局');
  return cleaned.mod;
}
export function mergeLibrary(snapshot,previous,engine=globalThis.TRPGModules) {
  if (!snapshot || snapshot.format!==version) throw Error('不支援這個書庫版本');
  const local=rows(previous??'[]'),incoming=rows(snapshot.text);
  const used=new Map();
  for(const original of engine.LIST)used.set(original.id,null);
  for(const doc of local) {
    if(!safeId(doc?.id)||used.has(doc.id)) throw Error('現有書庫有重複或無效的識別碼');
    used.set(doc.id,JSON.stringify(sanitize(doc,engine)));
  }
  const add=[];
  // Preserve a local story with the same ID. The stable suffix makes
  // repeating the same restore idempotent, even after a collision.
  for(const input of incoming) {
    const doc=sanitize(input,engine),base=doc.id;
    let n=0;
    while(used.has(doc.id)&&used.get(doc.id)!==JSON.stringify(doc)){
      doc.id=base.slice(0,26)+'-restored-'+(++n);
    }
    if (used.has(doc.id))continue;
    used.set(doc.id,JSON.stringify(doc));
    add.push(doc);
  }
  if (!add.length) return previous;
  const next=JSON.stringify([...local,...add]);
  if (next.length>maximum||local.length+add.length>4096) throw Error('合併後書庫過大');
  return next;
}
export function prepareLibrary(snapshot,storage) {
  const before=storage.getItem(libraryKey);
  const after=mergeLibrary(snapshot,before);
  return ()=>{
    if (after===before)return;
    if (storage.getItem(libraryKey)!==before) throw Error('其他視窗剛修改書庫');
    storage.setItem(libraryKey,after);
    if(storage.getItem(libraryKey)!==after) throw Error('書庫未能寫入');
  };
}

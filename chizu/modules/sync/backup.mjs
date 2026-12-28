// 備份檔（.chizu）：一個 zip，裡面是全部內容、設定和檔案；可以上密碼。金鑰不會放進去。
import { batch } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { db } from '../../core/db.mjs';
import { blobs, blobIdsIn } from '../../core/blobs.mjs';
import { nowISO, today } from '../../core/time.mjs';
import { KINDS,moneyId,moneyRecord,CONF,localPermission } from '../ledger/scope.mjs';
import { me } from '../../core/account.mjs';
import { checkpoint } from '../../core/checkpoint.mjs';
import { zip, unzip, listZip } from '../../fmt/zip.mjs';
import { keyFrom, lock, unlock, isLocked } from './pack.mjs';

const enc = new TextEncoder(), J = (v) => enc.encode(JSON.stringify(v)), P = (b) => JSON.parse(new TextDecoder().decode(b)), NOT = /^(plugin\.ok$|log\.|sync\.|push\.|backup\.|remind\.(last|hush)$|space(\.|$)|focus\.now$|tab(s?)$|split|persist$|samples\.at$|ai\.(draft|usage)$)/;
// 快速建立可能含未核對的收支。不要帶進備份，也不要讓舊檔覆蓋本機草稿。
const permitSetting=(k,wallet)=>k!=='cap.draft'&&!NOT.test(k)&&(!k.startsWith('ledger.')||wallet&&CONF.includes(k));
export const prefs = (wallet=false) => Object.fromEntries(Object.entries(settings.dump()).filter(([k])=>permitSetting(k,wallet)).map(([k,v])=>[k,localPermission(k,v)]));
export const hasWallet=()=>KINDS.some(k=>store.count(k)||store.all(k,{trash:true}).length);
const walletVersion=v=>moneyId(v.obj)||moneyRecord(v.data);
function verify(owner,w){
  if(me.peek()!==owner)throw Error('帳號已變更，請重新開啟。');
  if(w&&!w.canSync())throw Error('請先解鎖錢包和個別帳本。');
}
export async function makeBackup({ files = true, pass = '', versions = true, wallet = false } = {}) {
  const owner=me.peek(),w=wallet?await import('../ledger/sync-data.mjs'):null;
  verify(owner,w);
  await store.flush();
  const rows=await db.all('objects'),separate=rows.filter(moneyRecord),objects=rows.filter(o=>!moneyRecord(o));
  const conf=prefs(!!w);
  if(w)objects.push(...w.syncRows(separate,conf));
  const used=blobIdsIn(objects),out=[],T=nowISO();
  if(!w)for(const id of blobIdsIn(separate))used.delete(id);
  const list=files?(await blobs.all()).filter(b=>used.has(b.id)):[];
  verify(owner,w);
  out.push({name:'about.json',data:J({app:'chizu',format:1,wallet:!!w,at:T,count:objects.filter(o=>!o.deletedAt).length,files:list.length})},
    {name:'objects.json',data:J(objects)},{name:'settings.json',data:J(conf)});
  if(versions){
    const saved=(await db.all('versions')).filter(v=>v.label&&(w||!walletVersion(v)));
    out.push({name:'versions.json',data:J(saved)});
  }
  out.push({ name: 'files.json', data: J(list.map(({ blob: _b, ...m }) => m)) }); for (const b of list) out.push({ name: `files/${b.id}`, data: new Uint8Array(await b.blob.arrayBuffer()) });
  let bytes = zip(Object.fromEntries(out.map((f) => [f.name, f.name.startsWith('files/') ? { data: f.data, level: 0 } : f.data])), { now: new Date() }); if (pass) { const salt = crypto.getRandomValues(new Uint8Array(16)), body = await lock(bytes, await keyFrom(pass, salt)); bytes = new Uint8Array(16 + body.length); bytes.set(salt); bytes.set(body, 16); }
  verify(owner,w);
  return { blob: new Blob([bytes], { type: 'application/octet-stream' }), name: `芝芝備份-${today()}.chizu`, count: objects.length, files: list.length };
}
/** 讀備份檔，先不寫入 → { about, objects, settings, versions, files, wants? }；有密碼沒給時回 { locked: true } */
export async function readBackup(file, pass) {
  let b = new Uint8Array(await file.arrayBuffer()); if (b[0] !== 0x50 || b[1] !== 0x4b) { if (!isLocked(b.slice(16, 19))) throw new Error('這不是芝芝的備份檔。'); if (!pass) return { locked: true }; b = await unlock(b.slice(16), await keyFrom(pass, b.slice(0, 16))); }
  if (!listZip(b).some((e) => e.name === 'objects.json')) throw new Error('這不是芝芝的備份檔。如果是筆記，請到筆記的「匯入」。'); const z = unzip(b, { maxBytes: 4e9 }), g = (n, d) => (z[n] ? P(z[n]) : d), objects = g('objects.json', []).filter((o) => o && typeof o.id === 'string' && typeof o.kind === 'string');
  return { about: g('about.json', {}), objects, settings: g('settings.json', {}), versions: g('versions.json', []), files: g('files.json', []).map((m) => ({ ...m, data: z[`files/${m.id}`] })).filter((m) => m.data) };
}
export const includesMoney=r=>r.about?.wallet===true||r.objects.some(moneyRecord);
export function weigh(r) { const wallet=includesMoney(r); let fresh = 0, newer = 0, same = 0; for (const o of r.objects) { const n = store.peek(o.id); if (!n) fresh++; else if ((Date.parse(o.updatedAt) || 0) > (Date.parse(n.updatedAt) || 0)) newer++; else same++; } return { fresh, newer, same, here: store.everything().filter(o=>wallet||!moneyRecord(o)).length }; }
/** way：'add' 只補缺的和比較新的；'swap' 整個換成備份裡的樣子。先留一份現在的 */
export async function restoreBackup(r, way, { withSettings = way === 'swap' } = {}) {
  const owner=me.peek(),w=includesMoney(r)?await import('../ledger/sync-data.mjs'):null;
  verify(owner,w);
  if(w){
    const cleaned=w.syncRows(r.objects.filter(moneyRecord),r.settings);
    r={...r,objects:[...r.objects.filter(o=>!moneyRecord(o)),...cleaned]};
  }
  const conf=withSettings?Object.fromEntries(Object.entries(r.settings).filter(([k])=>permitSetting(k,false))
    .map(([k,v])=>[k,localPermission(k,v,settings.peek(k))])):{};
  if(w)Object.assign(conf,w.incomingWalletPrefs(r.settings,{swap:withSettings&&way==='swap'}));
  await checkpoint('還原備份之前');
  verify(owner,w);
  const have=new Set(await blobs.keys()),privateIds=w?.walletFiles(r.objects.filter(moneyRecord))||new Set();
  const fs=r.files.filter(f=>!have.has(f.id));
  if(fs.length)await db.write('blobs',fs.map(({data,...m})=>({
    ...m,blob:new Blob([data],{type:m.mime}),...(privateIds.has(m.id)&&{private:true})
  })));
  verify(owner,w);
  const put=r.objects.filter(o=>{
    const n=store.peek(o.id);
    return !n||way==='swap'||(Date.parse(o.updatedAt)||0)>(Date.parse(n.updatedAt)||0);
  }).map(o=>({...o,version:Math.max((store.peek(o.id)?.version||0)+1,o.version||1)}));
  batch(()=>{
    if(way==='swap'){
      const keep=new Set(r.objects.map(o=>o.id));
      const out=store.everything().filter(o=>(w||!moneyRecord(o))&&!keep.has(o.id)).map(o=>o.id);
      if(out.length)store.remove(out,{label:'還原備份',undo:false});
    }
    store.importRaw(put,{overwrite:true});
    if(Object.keys(conf).length)settings.load(conf);
  });
  await store.flush();
  const had=new Set((await db.all('versions')).map(v=>v.obj+v.at));
  for(const {key:_k,...v} of r.versions){
    verify(owner,w);
    if((w||!walletVersion(v))&&!had.has(v.obj+v.at))await db.addVersion(v);
  }
  return put.length;
}

// Same physical shelf as the offline TRPG hall and the TABLE workshop.
// The source receipt is not an identity or an authority to read a campaign.
import {inspect,maxFile} from '../table/story.mjs';
import {fault,uuid} from '../table/session.mjs';
export const shelfKey='warmth.trpg.mods';
const retryPrefix='warmth.local.table-submission.';
const utf8=new TextEncoder();
export const sha=async text=>{
  if (!globalThis.crypto?.subtle) throw fault('VERIFY_UNAVAILABLE');
  const bytes=await crypto.subtle.digest('SHA-256',utf8.encode(text));
  return [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,'0')).join('');
};
const stringify=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)
  ?Object.fromEntries(Object.keys(v).sort().map(key=>[key,v[key]])):v);
const ok=(valid,code='EDITION_CHANGED')=>{if(!valid) throw fault(code);};
const identityFields=['id','author','series','revision','sha','rights'];
export function validSource(item) {
  return item && typeof item.id==='string' && /^[1-9]\d{0,18}$/.test(item.id)
    && /^[a-f0-9]{12}$/.test(item.author) && /^[0-9a-f]{64}$/.test(item.sha)
    && /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/.test(item.series)
    && ['original','licensed'].includes(item.rights)
    && Number.isSafeInteger(item.revision)&&item.revision>=1&&item.revision<1000000;
}
export function edition(row){
  if(row?.source!=='market'||!validSource(row.edition)||row.id!=='edition-'+row.edition.id) return null;
  return row.edition;
}
export function readShelf(storage=globalThis.localStorage) {
  try{
    const raw=storage.getItem(shelfKey);
    const rows=raw===null?[]:JSON.parse(raw);
    if(!Array.isArray(rows)) throw fault('LOST');
    return {raw,rows};
  }catch{throw fault('LOST');}
}
export function manuscripts(storage) {
  return readShelf(storage).rows.filter(m=>m&&typeof m.id==='string'&&typeof m.title==='string'
    && m.source!=='market' && m.source!=='original' && !m.edition && !m.id.startsWith('edition-'));
}
export function prepare(row,MO=globalThis.TRPGModules) {
  ok(row?.id&&row.source!=='market'&&row.source!=='original'&&!row.edition&&!MO.get(row.id),'NOT_DRAFT');
  const {source,...doc}=inspect(row,MO);
  ok(doc.author.trim()&&doc.license.trim(),'CREDIT');
  return doc;
}
export async function unpack(item,reply,MO=globalThis.TRPGModules) {
  ok(validSource(item)&&validSource(reply?.source)&&typeof reply.raw==='string');
  ok(identityFields.every(k=>item[k]===reply.source[k]));
  const size=utf8.encode(reply.raw).length;
  ok(size<=maxFile&&size===item.bytes&&await sha(reply.raw)===item.sha);
  let original;
  try{ original=JSON.parse(reply.raw); }catch{throw fault('EDITION_CHANGED');}
  const doc=prepare(original,MO);
  // A normalizer or older client must never silently truncate a published
  // adventure. Require the reviewed license, credit and structure verbatim.
  ok(stringify(doc)===stringify(original)&&doc.license===item.license&&doc.author===item.credit);
  const receipt=Object.fromEntries(identityFields.map(k=>[k,item[k]]));
  return {...doc,id:'edition-'+item.id,source:'market',edition:{...receipt,original:doc.id,
    normalized:await sha(stringify(doc)),installed:Date.now()}};
}
export async function unchanged(row) {
  const origin=edition(row);
  if (!origin) return false;
  const {source,edition:_,...doc}=row;
  doc.id=origin.original;
  return origin.normalized===await sha(stringify(doc));
}
async function modify(guard,apply,storage,locks) {
  const job=()=>{
    guard();
    const {raw,rows}=readShelf(storage);
    const value=apply(rows);
    if(!value.changed) return value;
    guard();
    try{
      const encoded=JSON.stringify(rows);
      if(storage.getItem(shelfKey)!==raw)throw fault('LOCAL_CHANGED');
      storage.setItem(shelfKey,encoded);
      if(storage.getItem(shelfKey)!==encoded)throw fault('LOCAL_CHANGED');
      return value;
    }catch(err){throw err?.code==='LOCAL_CHANGED'?err:fault('LOST');}
  };
  if(locks?.request) return locks.request(shelfKey,job);
  return job();
}
export async function installCopy(item,reply,guard,{
  storage=globalThis.localStorage,locks=globalThis.navigator?.locks,MO=globalThis.TRPGModules
}={}) {
  guard();
  const record=await unpack(item,reply,MO);
  return modify(guard,rows=>{
    const same=rows.find(m=>m?.id===record.id);
    if(same){
      const receipt=edition(same);
      ok(receipt&&identityFields.every(k=>receipt[k]===item[k])&&
        stringify({...record,edition:receipt})===stringify(same)&&receipt.normalized===record.edition.normalized,
        'LOCAL_CHANGED');
      return {changed:false,id:record.id};
    }
    ok(!MO.get(record.id),'LOCAL_CHANGED');
    rows.unshift(record);
    return {changed:true,id:record.id};
  },storage,locks);
}
export function removeCopy(snapshot,guard,{storage=globalThis.localStorage,locks=globalThis.navigator?.locks}={}) {
  ok(edition(snapshot),'LOCAL_CHANGED');
  return modify(guard,rows=>{
    const index=rows.findIndex(m=>m?.id===snapshot.id);
    ok(index>=0&&stringify(rows[index])===stringify(snapshot),'LOCAL_CHANGED');
    rows.splice(index,1);
    return {changed:true};
  },storage,locks);
}

// Persist only a bounded map of request hashes → idempotency keys. Neither the
// synopsis nor the secret manuscript is copied outside the local book.
export async function reserve(user,submission,guard,storage=globalThis.localStorage,locks=globalThis.navigator?.locks) {
  ok(typeof user==='string'&&user,'AUTH');
  const stamp=await sha(stringify([user,submission]));
  const key=retryPrefix+await sha(user);
  const job=()=>{
    guard();
    try{
      const before=storage.getItem(key);
      const list=before===null?[]:JSON.parse(before);
      if(!Array.isArray(list))throw fault('LOST');
      const match=list.find(x=>x?.hash===stamp);
      if(match&&/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/.test(match.nonce))return match.nonce;
      const nonce=uuid();
      const data=JSON.stringify([{hash:stamp,nonce},...list.slice(0,31)]);
      storage.setItem(key,data);
      if(storage.getItem(key)!==data)throw fault('LOST');
      return nonce;
    }catch{throw fault('LOST');}
  };
  if(locks?.request) return locks.request(key,job);
  return job();
}

// Each block is an existing row from the accepted cut. No media descriptor
// can leave a device in a live edit. The server owns all block stamps.
import {id,fault} from '../shared/link-room.mjs';
import {layers,normalize,formEdit,formSound,whole} from './reel-model.mjs';

const valid=ok=>{if(!ok)throw fault('NET');};
const part=/^(settings|music|clip\/(0|[1-9]\d?)|layer\/(0|[1-9]\d?))$/;
export const slotKind=slot=>slot.split('/')[0];
export const indexOf=slot=>Number(slot.split('/')[1]||0);
export function block(doc,key){
  if(typeof key!=='string'||!part.test(key))return;
  if(key==='settings'){
    const {title,canvas,palette}=doc;
    return {title,canvas,palette};
  }
  const i=indexOf(key);
  return key==='music'?doc.music:key.startsWith('clip/')?doc.clips[i]:layers(doc)[i];
}
export const stamp=(live,slot)=>live.stamps[slot]??live.start;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const sources=doc=>[doc.format,doc.music?.media,doc.clips.map(c=>c.media),layers(doc).map(l=>l.media)];
export function working(raw,d,old,parse){
  if(raw==null)return null;
  const {mine,by_me:byMe,work,id:key,start,stamps,last}=raw;
  valid(d.coediting&&d.own&&d.peer&&d.plan&&!d.proposal&&typeof mine==='boolean');
  if(key===undefined){
    valid(work===undefined&&byMe===null&&Object.keys(raw).length===2);
    return {mine};
  }
  valid(id(key)&&whole(start,1,d.tick)&&stamps&&!Array.isArray(stamps)&&typeof stamps==='object');
  const doc=parse(work);
  valid(doc&&same(sources(doc),sources(d.plan)));
  const revisions=Object.values(stamps);
  for(const [slot,n] of Object.entries(stamps))valid(block(doc,slot)&&whole(n,start+1,d.tick));
  valid(new Set(revisions).size===revisions.length);
  if(!revisions.length)valid(last===undefined&&byMe===null&&same(doc,d.plan));
  else valid(block(doc,last)&&stamps[last]===Math.max(...revisions)&&typeof byMe==='boolean');
  const prior=old?.live?.id===key?old.live:null;
  if(prior){
    valid(start===prior.start&&mine===prior.mine&&d.version===old.version&&d.until===old.until);
    for(const [s,n] of Object.entries(prior.stamps))valid(stamps[s]>=n);
  }
  const slots=['settings',...(doc.music?['music']:[]),...doc.clips.map((_,i)=>'clip/'+i),
    ...layers(doc).map((_,i)=>'layer/'+i)];
  for(const s of slots){
    const n=stamps[s]??start;
    if(n===start)valid(same(block(d.plan,s),block(doc,s)));
    if(prior&&stamp(prior,s)===n)valid(same(block(prior.work,s),block(doc,s)));
  }
  return {mine,id:key,byMe,start,stamps,last,work:doc};
}

export function selection(live,slot='clip/0'){
  if(!live?.id||!block(live.work,slot))throw fault('LINK_STUDIO_CHANGED');
  return {id:live.id,slot,base:stamp(live,slot),original:live.work};
}
export const current=(live,s)=>!!live?.id&&live.id===s?.id&&stamp(live,s.slot)===s.base;
export function revise(live,s,fields){
  if(!live?.id||live.id!==s?.id)throw fault('LINK_STUDIO_CHANGED');
  const {slot}=s,kind=slotKind(slot),i=indexOf(slot);
  const edited=kind==='layer'?formSound(s.original,'layer',i,fields):formEdit(s.original,i,kind,fields);
  // On manual reconciliation carry over only fields the user actually
  // changed. An updated trim is not reverted by an edit to the caption.
  const prev=block(s.original,slot),want=block(edited,slot);
  const result=normalize(live.work),target=kind==='settings'?result:block(result,slot);
  for(const [key,value] of Object.entries(want)){
    if(key!=='media'&&!same(value,prev[key]))target[key]=value;
  }
  const doc=normalize(result);
  if(!same(sources(live.work),sources(doc)))throw fault('LINK_STUDIO_CHANGED');
  const {media,...value}=block(doc,slot);
  return {doc,fields,identical:same(block(doc,slot),block(live.work,slot)),
    stale:!current(live,s),payload:{slot,stamp:stamp(live,slot),value}};
}

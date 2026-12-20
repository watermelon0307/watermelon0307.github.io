// The timeline is not part of the manuscript or trial recordings. A token
// represents exactly one confirmed version and optional review candidate.
import {working} from './joint-live.mjs';
import {fault,id} from '../shared/link-room.mjs';
import {normalize,serialize,scenes,layers,layerFormat} from './reel-model.mjs';

const check=ok=>{if(!ok)throw fault('NET');};
const text=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
function cut(doc){
  if(doc===null)return null;
  try{
    const v=normalize(doc);
    check(v.clips.length&&v.title===doc.title&&v.clips.every((c,i)=>c.caption===doc.clips[i].caption));
    return v;
  }catch{throw fault('NET');}
}
export const multitrack=d=>!!(d?.tracks&&d.own&&d.peer&&d.mineTracks&&d.peerTracks);
export const eligible=(d,doc)=>doc?.format!==layerFormat||multitrack(d);
export function projection(raw,desk,old,at){
  check(desk.phase==='open'&&raw?.v===1&&raw.id===desk.id&&raw.tick===desk.tick&&text(raw.now));
  // A Cut/1 service has no capability fields. Existing grants never imply
  // that both participants have consented to sharing additional tracks.
  const tracks=raw.layers===true;
  check(tracks||raw.layers===undefined);
  const clean=raw.mine_tracks===undefined&&raw.peer_tracks===undefined;
  const coediting=raw.coediting===true;
  check(coediting?tracks:raw.coediting===undefined&&raw.live===undefined);
  const empty={coediting,live:null,tracks,mineTracks:false,peerTracks:false,id:desk.id,tick:desk.tick,token:null,until:null,due:null,own:false,peer:false,plan:null,version:0,proposal:null,mine:null};
  if(raw.token===null){
    check(raw.live===undefined&&clean&&!raw.same&&!raw.plan&&!raw.proposal&&!raw.own&&!raw.peer&&!raw.version&&!raw.until);
    return empty;
  }
  const span=Date.parse(raw.until)-Date.parse(raw.now);
  check(id(raw.token)&&text(raw.until)&&span>0&&span<=86400000);
  // Use a monotonic deadline and the local wall clock in tandem. Going to
  // sleep or correcting the clock must never extend access on a quiet tab.
  const due={elapsed:at.elapsed+span,wall:at.wall+span};
  if(raw.same){
    check(raw.live===undefined&&(!old?.coediting||coediting)&&clean&&old?.id===raw.id&&(!old.tracks||tracks)&&old.token===raw.token&&old.until===raw.until&&old.tick<=raw.tick&&
      raw.same===true&&raw.plan===undefined&&raw.proposal===undefined);
    return {...old,coediting,tracks,tick:raw.tick,due:{elapsed:Math.min(old.due.elapsed,due.elapsed),wall:Math.min(old.due.wall,due.wall)}};
  }
  const {version,mine,own,peer,token,until}=raw;
  check(Number.isSafeInteger(version)&&version>=0&&typeof own==='boolean'&&typeof peer==='boolean'&&(own||peer));
  check(tracks?typeof raw.mine_tracks==='boolean'&&typeof raw.peer_tracks==='boolean':clean);
  const state={...empty,token,until,version,mine,own,peer,due,mineTracks:!!raw.mine_tracks,peerTracks:!!raw.peer_tracks};
  check(own&&peer||!state.mineTracks&&!state.peerTracks);
  check(eligible(state,raw.plan)&&eligible(state,raw.proposal));
  const plan=cut(raw.plan),proposal=cut(raw.proposal);
  check(!!plan===(version>0)&&(proposal?typeof mine==='boolean':mine===null));
  check(own&&peer||!plan&&!proposal);
  check(!old||old.id===raw.id&&old.tick<=raw.tick&&(old.until!==until||version>=old.version));
  const next={...state,plan,proposal};
  check(!coediting||Object.hasOwn(raw,'live'));
  next.live=working(raw.live,next,old,cut);
  return next;
}
export const now=()=>({elapsed:performance.now(),wall:Date.now()});
export const remaining=(d,at=now())=>d?.due?Math.min(d.due.elapsed-at.elapsed,d.due.wall-at.wall):Infinity;
export const allowed=(d,op)=>{
  if(!d||remaining(d)<=0)return false;
  if(op==='grant')return !d.own;
  if(op==='revoke')return !!d.token;
  if(!d.own||!d.peer)return false;
  if(op==='save')return !!d.plan;
  if(op==='pair')return !!(d.coediting&&d.plan&&!d.proposal&&!d.live?.id&&!d.live?.mine);
  if(op==='dissolve')return !!d.live;
  if(op==='finish')return !!d.live?.id&&!identical(d.live.work,d.plan);
  if(op==='patch')return !!d.live?.id;
  if(d.live)return false;
  if(op==='tracks')return !!d.tracks&&!d.mineTracks&&!d.proposal;
  if(op==='submit')return !d.proposal;
  if(!d.proposal)return false;
  return d.mine?op==='withdraw':['reject','approve'].includes(op);
};
export const identical=(a,b)=>a&&b?serialize(a)===serialize(b):a===b;
export function compare(plan,next){
  const before=plan?scenes(plan):[],after=scenes(next),changes=[];
  const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const spec=o=>o&&[o.title,o.palette,o.canvas];
  if(!equal(spec(plan),spec(next)))changes.push({type:'spec',left:plan,right:next});
  if(!equal(plan?.music??null,next.music))changes.push({type:'music',left:plan?.music,right:next.music});
  for(let i=0;i<Math.max(before.length,after.length);i++){
    if(!equal(before[i],after[i]))changes.push({type:'shot',n:i+1,left:before[i],right:after[i]});
  }
  const prev=plan?layers(plan):[],extra=layers(next);
  for(let i=0;i<Math.max(prev.length,extra.length);i++){
    if(!equal(prev[i],extra[i]))changes.push({type:'layer',n:i+1,left:prev[i],right:extra[i]});
  }
  return changes;
}

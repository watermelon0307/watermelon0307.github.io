// Signs are short-lived and scoped to a single server projection.
// No participant history, exact routes or identities enter the stamp card.
import {id} from '../shared/link-room.mjs';
import {areas,near,valid} from './grid.mjs';

export const meetingAction=op=>op==='offer'||op==='withdraw'||op==='meet';
export function platform(p){
  const pin=near(p.cell);
  return pin?.kind===0?pin.area:null;
}
export function validMeet(d){
  // Previous servers have no station extension. Never invent a card.
  if(d.meet===undefined)return d.players.every(p=>p.meet===undefined);
  if(d.harbor?.inside||d.meet?.version!==1||!valid(d.meet.stamps,63))return false;
  const turns=new Set(),now=Date.parse(d.now),end=Date.parse(d.until);
  if(d.meet.readyAt!==undefined){
    const t=Date.parse(d.meet.readyAt);
    // ISO timestamps in PostgreSQL have finer precision than Date.parse.
    if(typeof d.meet.readyAt!=='string'||!(t>=now&&t-now<=4001))return false;
  }
  for(const p of d.players){
    const q=p.meet;
    if(q===undefined)continue;
    const t=Date.parse(q?.until);
    if(!id(q?.turn)||p.relay||turns.has(q.turn)||!valid(q.area,5)||q.area!==platform(p)||
      typeof q.until!=='string'||!(t>=now&&t<=end&&t-now<=90001))return false;
    turns.add(q.turn);
  }
  return true;
}
export const waiting=(d,now)=>Date.parse(d.meet?.readyAt)>now;
export const activeSign=(p,now)=>p?.meet&&Date.parse(p.meet.until)>now?p.meet:null;
export const invitations=(d,now)=>d.meet?d.players.filter(p=>activeSign(p,now)):[];
export const hasStamp=(d,area)=>!!(d.meet?.stamps&(1<<area));
// A receipt in this party lets its owner take one district stamp into
// the journal. Carry no other field from the multiplayer view.
export function districtCard(d,key,mask){
  if(d?.harbor?.inside||d?.meet?.version!==1||!valid(mask,63)||d.meet.stamps!==mask||
    typeof key!=='string'||!/^[0-5]$/.test(key)||!hasStamp(d,+key))return;
  return areas[+key].key;
}
export const peer=(d,now,turn)=>invitations(d,now).find(p=>p.id!==d.me&&p.meet.turn===turn);

// Each command is bound to a specific rendered station or turn. A refresh
// between two taps cannot turn an expired invitation into another one.
export function action(d,now,op,key){
  if(!d.meet||d.harbor?.inside)return;
  const me=d.players.find(p=>p.id===d.me);
  if(!me)return;
  const sign=activeSign(me,now);
  if(op==='withdraw')return sign&&sign.turn===key?{turn:key}:undefined;
  const area=platform(me);
  if(area===null||sign||Date.parse(me.relay?.until)>now)return;
  if(op==='offer'&&key===String(area)&&!waiting(d,now))return {area,confirm:true};
  const other=op==='meet'&&peer(d,now,key);
  if(other&&other.meet.area===area)return {area,turn:key,confirm:true};
}

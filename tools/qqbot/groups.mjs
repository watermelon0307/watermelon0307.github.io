import {norm} from '../../qqbot/commands.mjs';

export const groupModes=['natural','mentions','all','off'];
export const groupEvents=['GROUP_AT_MESSAGE_CREATE','GROUP_MESSAGE_CREATE'];
export const lifecycle=['GROUP_ADD_ROBOT','GROUP_DEL_ROBOT','GROUP_MSG_RECEIVE','GROUP_MSG_REJECT'];
export const isQQEvent=t=>t==='C2C_MESSAGE_CREATE'||groupEvents.includes(t)||lifecycle.includes(t);
export const groupMode=cfg=>groupModes.includes(cfg.groupMode)?cfg.groupMode:'natural';
const asId=m=>m?.member_openid||m?.id||m?.user_openid;
const standardName=t=>norm(t).replaceAll('爱','愛').replaceAll('酱','醬').replace(/\s/g,'');

// Some clients send an explicit AT event, others deliver the same mention
// inside a regular group event. Never interpret a group packet as a DM.
export function groupText(event,cfg){
  const d=event.d,mentions=Array.isArray(d.mentions)?d.mentions:[];
  const me=new Set([cfg.app,...mentions.filter(m=>m?.is_you===true).map(asId)].filter(Boolean));
  let direct=event.t==='GROUP_AT_MESSAGE_CREATE'||mentions.some(m=>m?.is_you===true);
  let other=mentions.some(m=>m&&m.is_you!==true&&!me.has(asId(m)));
  let marker;
  const text=String(d.content||'').replace(/<@!?([\w-]+)>/g,(full,id,offset)=>{
    if(me.has(id)||(event.t==='GROUP_AT_MESSAGE_CREATE'&&!offset&&!mentions.length)){
      direct=true;
      return '';
    }
    other=true;marker??=id;return full;
  }).trim();
  const target=marker||asId(mentions.find(m=>m&&!m.bot&&!m.is_you&&!me.has(asId(m))));
  const refs=[d.message_reference?.message_id,d.msg_elements?.[0]?.msg_idx,...indices(d,'ref_msg_idx')].filter(Boolean);
  return {direct,other,text,target,refs};
}

function indices(d,field){
  const ext=d?.message_scene?.ext;
  if(!Array.isArray(ext))return [];
  return ext.filter(x=>typeof x==='string'&&x.startsWith(field+'=')).map(x=>x.slice(field.length+1));
}

export function addressed(event,cfg,state,user,lib,now){
  const mode=groupMode(cfg);
  if(mode==='off')return false;
  if(event.direct)return true;
  if(mode==='mentions'||event.other)return false;
  if(mode==='all')return true;
  if(event.refs.length)return event.refs.some(id=>state?.qqReplies?.some(r=>r.id===id&&now-r.at<86400000));
  if(/^[／/]/.test(event.text))return true;
  const player=state?.people?.[user];
  if(player?.qqLastAnswer&&now-player.qqLastAnswer<90000)return true;
  const role=lib.roles.find(r=>r.id===(player?.role??cfg.role));
  const names=['餘溫','warmth',role?.name,...(role?.aliases||[])];
  if(/^[\u3400-\u9fff]{4}$/.test(role?.name))names.push(role.name.slice(-2));
  const value=standardName(event.text).replace(/^[@＠]/,'');
  return names.some(name=>name&&name.length>=2&&value.startsWith(standardName(name)));
}

export function rememberAnswer(s,user,response,at){
  if(!s)return;
  if(user&&s.people?.[user])s.people[user].qqLastAnswer=at;
  const ids=[response?.id,response?.msg_idx,...indices(response,'msg_idx')].filter(x=>typeof x==='string'&&x.length<=256);
  s.qqReplies=[...(s.qqReplies||[]).filter(r=>at-r.at<86400000),...ids.map(id=>({id,at}))].slice(-24);
  return s;
}

// Keep a separate encrypted registry for permission signals and topic timers.
// Never add a group just because an unrelated conversation was delivered.
export async function groupRecord(store,key,group,type,at=Date.now()){
  const tag=await groupTag(group);
  return store.change(key,(rows=[])=>{
    const active=rows.filter(row=>row.group!==group);
    if(type==='GROUP_DEL_ROBOT')return active;
    const row=rows.find(x=>x.group===group)||{group,tag,topics:false};
    if(type==='GROUP_MSG_REJECT'){row.blocked=true;row.topics=false}
    if(type==='GROUP_MSG_RECEIVE')row.blocked=false;
    row.seen=at;
    if(groupEvents.includes(type))row.received=at;
    if(type==='GROUP_MESSAGE_CREATE')row.regular=at;
    return [row,...active].slice(0,60);
  });
}

export async function groupTag(group){
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('group:'+group));
  return Array.from(new Uint8Array(digest).slice(0,5),b=>b.toString(16).padStart(2,'0')).join('');
}
export function nextTopic(now,days=1){
  const day=Math.floor((now+28800000)/86400000);
  return (day+days)*86400000-28800000+(11*60+Math.floor(Math.random()*540))*60000;
}
export function takeTopic(rows,now){
  const local=new Date(now+28800000),month=local.toISOString().slice(0,7);
  if(!rows||local.getUTCHours()<11||local.getUTCHours()>=20)return;
  const row=rows.find(r=>r.topics&&!r.blocked&&r.next<=now&&now-r.seen<30*86400000&&
    now-r.seen>=1800000&&(!r.sent||now-r.sent>=86400000)&&(r.month!==month||r.count<4));
  if(!row)return;
  if(row.month!==month){row.month=month;row.count=0}
  row.count++;row.sent=now;row.next=nextTopic(now,7);
  return row;
}

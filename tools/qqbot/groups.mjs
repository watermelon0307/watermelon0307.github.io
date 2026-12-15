import {menuIntent} from './menu.mjs';
import {norm} from '../../qqbot/commands.mjs';

export const groupModes=['natural','mentions','all','off'];
export const groupEvents=['GROUP_AT_MESSAGE_CREATE','GROUP_MESSAGE_CREATE'];
export const lifecycle=['GROUP_ADD_ROBOT','GROUP_DEL_ROBOT','GROUP_MSG_RECEIVE','GROUP_MSG_REJECT','GROUP_BOT_PROACTIVE_MSG_CHANGE','GROUP_BOT_RECV_SCOPE_CHANGE'];
export const qqBase=1<<25;
export const angelIntents=qqBase|(1<<24)|(1<<26);
export const memberEvents=['GROUP_MEMBER_ADD','GROUP_MEMBER_REMOVE'];
export const isQQEvent=t=>memberEvents.includes(t)||t==='INTERACTION_CREATE'||t==='C2C_MESSAGE_CREATE'||groupEvents.includes(t)||lifecycle.includes(t);
export const groupMode=cfg=>groupModes.includes(cfg.groupMode)?cfg.groupMode:'natural';
const asId=m=>m?.member_openid||m?.id||m?.user_openid;
const standardName=t=>norm(t).replaceAll('爱','愛').replaceAll('酱','醬').replace(/[\s\u200B-\u200D\uFEFF]/g,'');
const replyIndex=v=>typeof v==='string'?v.trim():Number.isSafeInteger(v)?String(v):'';
export const plainCheck=t=>/^\/?免@測試[!。?]?$/.test(norm(t).replace(/\s/g,'').replace('测','測').replace('试','試'));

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
  // Only type 103 identifies a quote. Other elements can carry their own index.
  const quote=Number(d.message_type)===103&&Array.isArray(d.msg_elements)
    ?d.msg_elements.find(el=>replyIndex(el?.msg_idx))?.msg_idx:undefined;
  const refs=[d.message_reference?.message_id,quote,...indices(d,'ref_msg_idx')].map(replyIndex).filter(Boolean);
  return {direct,other,text,target,refs};
}

function indices(d,field){
  const ext=d?.message_scene?.ext;
  if(!Array.isArray(ext))return [];
  return ext.filter(x=>typeof x==='string'&&x.includes('=')&&x.slice(0,x.indexOf('=')).trim()===field)
    .map(x=>x.slice(x.indexOf('=')+1).trim()).filter(Boolean);
}

export function addressed(event,cfg,state,user,lib,now){
  const mode=groupMode(cfg);
  if(mode==='off')return false;
  if(event.direct)return true;
  if(mode==='mentions'||event.other)return false;
  if(mode==='all')return true;
  if(event.refs.length)return event.refs.some(id=>state?.qqReplies?.some(r=>r.id===id&&now-r.at<86400000));
  if(/^[／/]/.test(event.text)||plainCheck(event.text))return true;
  const player=state?.people?.[user];
  const page=player?.menu;
  if(menuIntent(event.text,page&&now-page.at<300000?page.page:0).startsWith('/菜單 '))return true;
  const value=standardName(event.text).replace(/^[@＠]/,'').replace(/[?!。~～,，、☆★]+$/u,'');
  // Do not take over messages explicitly directed to the room.
  if(/^(?:大家|各位|群友|群主|你們|你们|有沒有人|有没有人|誰能|有人知道|全體成員)/.test(value))return false;
  // Accept a second line while the first reply is being generated as well.
  const last=Math.max(player?.qqLastAnswer||0,player?.qqChatStarted||0);
  if(player?.role!==null&&last&&now>=last&&now-last<300000)return true;
  const role=lib.roles.find(r=>r.id===(player?.role??cfg.role));
  const names=['餘溫','warmth',role?.name,...(role?.aliases||[])];
  if(/^[\u3400-\u9fff]{4}$/.test(role?.name))names.push(role.name.slice(-2));
  const greeting=value.replace(/^(?:嗨|哈囉|哈啰|你好|早安|晚安|喂|欸|嘿|請問|请问|hi|hello)[,、!~。]*/,'');
  return names.some(name=>{
    const key=standardName(name);
    if(key.length<2)return false;
    if([value,greeting].some(v=>v.startsWith(key)&&!(/[a-z]$/.test(key)&&/^[a-z]/.test(v.slice(key.length)))))return true;
    if(!value.endsWith(key))return false;
    return /(?:[,、?!。~]|[嗎吗呢呀啊]|在不在|怎麼樣|怎么样)$/.test(value.slice(0,-key.length));
  });
}

export function rememberAnswer(s,user,response,at,chatId){
  if(!s)return;
  if(user&&s.people?.[user]){
    s.people[user].qqLastAnswer=at;
    s.people[user].qqLastChat=chatId;
  }
  const ids=[response?.id,response?.msg_idx,response?.ext_info?.ref_idx,...indices(response,'msg_idx')].map(replyIndex).filter(x=>x&&x.length<=256);
  s.qqReplies=[...(s.qqReplies||[]).filter(r=>at-r.at<86400000),...ids.map(id=>({id,at}))].slice(-24);
  return s;
}

// Keep a separate encrypted registry for permission signals and topic timers.
// Never add a group just because an unrelated conversation was delivered.
export async function groupRecord(store,key,group,type,at=Date.now(),direct=true,flags={}){
  const tag=await groupTag(group);
  return store.change(key,(rows=[])=>{
    const active=rows.filter(row=>row.group!==group);
    if(type==='GROUP_DEL_ROBOT')return active;
    const row=rows.find(x=>x.group===group)||{group,tag,topics:false};
    if(type==='GROUP_MSG_REJECT'){row.blocked=true;row.topics=false;delete row.pushAt}
    if(type==='GROUP_MSG_RECEIVE'){row.blocked=false;delete row.pushAt}
    if(type==='GROUP_BOT_PROACTIVE_MSG_CHANGE'||type==='GROUP_BOT_RECV_SCOPE_CHANGE'){
      const timestamp=Number(flags.timestamp)*1000;
      if(!Number.isSafeInteger(timestamp)||timestamp<at-300000||timestamp>at+60000)return;
      if(type==='GROUP_BOT_PROACTIVE_MSG_CHANGE'){
        if(typeof flags.allow_proactive_msg!=='boolean'||timestamp<row.pushAt||
          timestamp===row.pushAt&&row.blocked)return;
        row.pushAt=timestamp;
        row.blocked=!flags.allow_proactive_msg;
        if(row.blocked)row.topics=false;
      }else{
        if(!['only_mention','all','mention_and_context'].includes(flags.recv_msg_setting)||timestamp<row.scopeAt)return;
        row.scopeAt=timestamp;row.scope=flags.recv_msg_setting;
      }
    }
    if(flags.birthdays){row.birthdays=true;delete row.birthdayChecked}
    if(flags.incoming!==undefined)row.incoming=flags.incoming;
    row.seen=at;
    if(groupEvents.includes(type))row.received=at;
    if(type==='GROUP_MESSAGE_CREATE')row.regular=at;
    if(type==='GROUP_MESSAGE_CREATE'&&!direct)row.plain=at;
    return [row,...active].slice(0,60);
  });
}

// Record delivery independently of our decision to reply. Do not register
// unrelated groups, store their content, or change the proactive topic timer.
export async function notePlain(store,key,group,at){
  return store.change(key,rows=>{
    const row=rows?.find(x=>x.group===group);
    if(!row?.received||at-row.plain<60000)return;
    row.plain=at;
    return rows;
  });
}

export function groupStatus(cfg,row,direct,quiet){
  const mode=groupMode(cfg);
  const label={natural:'自然接話',mentions:'只回應 @',all:'回覆每則群訊息',off:'群聊已關閉'}[mode];
  const delivery=!direct?'已收到這則未 @ 的訊息。':row?.plain?
    '上次收到未 @ 訊息 · '+new Date(row.plain+28800000).toISOString().slice(5,16).replace('T',' ')+ '（台北）':
    '尚未確認收到未 @ 訊息。若群主能在 QQ 的機器人設定找到「机器人可获取的群聊消息范围」，可查看「获取群内全部消息」。沒有此選項時請用 @ 或按鈕。';
  const hint=quiet?'本群開啟了安靜模式。':mode==='mentions'?'請管理員在餘溫切換到「自然接話」。':
    direct?'不用 @，直接傳「免@測試」即可檢查。':'';
  const scope={only_mention:'QQ 只推送 @ 訊息',all:'QQ 已允許全部訊息',mention_and_context:'QQ 允許 @ 及上下文'}[row?.scope];
  return [label+' · '+delivery,scope,hint].filter(Boolean).join('\n');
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

import {access,hash,linkKey} from './gateway.mjs';
import {groupMode} from './groups.mjs';
import {angelPanel,angelDay,angelClean,angelBtn,homeBtn,safeArt} from './panels.mjs';
import {deskFor,welcomeSpec,journey} from './concierge.mjs';
import {qqSend} from './transport.mjs';

export const groupSpace=(cfg,group)=>hash(JSON.stringify([cfg.app,'group',group])).then(v=>'space/'+v);
export const scopedMember=async(key,who)=>'u'+(await hash(key+':'+who)).slice(0,32);
const memberValid=s=>typeof s==='string'&&/^[\w-]{1,128}$/.test(s)&&s!=='all';
const waitForBatch=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const groupLookup=new Map();
async function groupGet(cfg,group,path,cacheMs=0){
  const key=cfg.hook+'/'+group+path;
  const cached=groupLookup.get(key);
  if(cacheMs&&cached?.until>Date.now())return cached.value;
  const url='https://api.sgroup.qq.com/v2/groups/'+encodeURIComponent(group)+path;
  for(let i=0;i<2;i++){
    try{
      const r=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(2600),headers:{Authorization:'QQBot '+await access(cfg,i===1)}});
      if((r.status===401||r.status>=500)&&!i)continue;
      if(!r.ok){
        if(path==='/bot_state'&&Number((await r.json().catch(()=>({})))?.code)===11253)return {restricted:true};
        return;
      }
      const data=await r.json();
      if(cacheMs){
        if(groupLookup.size>100)groupLookup.clear();
        groupLookup.set(key,{until:Date.now()+cacheMs,value:data});
      }
      return data;
    }catch{if(i)return}
  }
}
// Some apps can receive signed grant changes but cannot use the bot_state API.
function pushGrant(status,row){
  if(row?.blocked)return false;
  if(typeof status?.allow_proactive_msg==='boolean')return status.allow_proactive_msg;
  if(status?.restricted&&row?.blocked===false&&row.pushAt>Date.now()-86400000)return true;
}
export async function receptionAccess(cfg,group,store){
  const state=await groupGet(cfg,group,'/bot_state');
  const row=(await store.get('groups/'+await hash(cfg.hook))).value?.find(r=>r.group===group);
  const grant=pushGrant(state,row),source=state?.recv_msg_setting||row?.scope;
  const scope={all:'所有訊息',only_mention:'僅 @',mention_and_context:'@ 及上下文'};
  return ['主動發言 '+(grant===true?'已允許':grant===false?'未允許':state?.restricted?'狀態查詢受限，等待 QQ 授權事件':'無法確認'),
    scope[source]?'接收範圍 '+scope[source]:''].filter(Boolean).join('　');
}
export async function groupDetails(cfg,group){
  const data=await groupGet(cfg,group,'/info',120000);
  if(!data||data.group_openid&&data.group_openid!==group)return {};
  return {groupName:angelClean(data.group_name,40),memberCount:Number.isSafeInteger(data.group_member_num)?data.group_member_num:undefined};
}
async function announce(store,cfg,group,key,spec,kind,check){
  // A member join is not a passive reply anchor. Require Tencent's live
  // per-group grant, the account switch and the latest group policy.
  const status=await groupGet(cfg,group,'/bot_state');
  const [account,space,registry]=await Promise.all([store.get('account'),store.get(key),store.get('groups/'+await hash(cfg.hook))]);
  const live=account.value,s=space.value,row=registry.value?.find(r=>r.group===group);
  if(!s||live?.hook!==cfg.hook||groupMode(live)==='off'||s.policy?.quiet||s.policy?.off?.includes('群組')||
    !row?.received||row.blocked||!check(s))return false;
  let msg='QQ 未確認主動發言權限';
  let sent=false;
  if(pushGrant(status,row)===true){
    try{
      const link=(await store.get(await linkKey(cfg))).value;
      const panel=angelPanel({...spec,group:true,callback:!!(link?.ready&&link.intents&(1<<26))});
      await qqSend(live,{group,proactive:true,panel},panel.text,1,undefined,store);
      sent=true;msg='QQ 已接受';
    }catch{msg='QQ 未確認送達'}
  }
  await store.change(key,current=>{
    if(!current)return;
    current.angelDelivery=angelDay(Date.now())+' · '+kind+' · '+msg;
    return current;
  });
  console.info(sent?'qq-link reception-sent':'qq-link reception-unavailable');
  return sent;
}
export async function receiveMember({store,cfg,event},now=Date.now()){
  const group=event.d?.group_openid,who=event.d?.member_openid;
  if(!memberValid(group)||!memberValid(who)||!['GROUP_MEMBER_ADD','GROUP_MEMBER_REMOVE'].includes(event.t))return;
  const time=Number(event.d.timestamp)*1000;
  if(!Number.isFinite(time)||time<now-300000||time>now+60000)return;
  const key=await groupSpace(cfg,group),user=await scopedMember(key,who),leave=event.t==='GROUP_MEMBER_REMOVE';
  const stamp=await hash(user+':'+event.t+':'+time);
  const saved=await store.change(key,s=>{
    if(!s)return;
    const desk=deskFor(s);
    if(leave){
      if(s.people?.[user]){delete s.people[user].bday;delete s.people[user].intro}
      if(s.angelQueue)s.angelQueue.items=s.angelQueue.items.filter(v=>v.user!==user);
    }
    if(!desk.enabled||leave&&!desk.leave||s.policy?.quiet||s.policy?.off?.includes('群組')||groupMode(cfg)==='off'||s.policy?.deny?.includes(user)||
       s.policy?.allow?.length&&!s.policy.allow.includes(user))return leave?s:undefined;
    s.angelSeen=(s.angelSeen||[]).filter(r=>now-r.at<360000);
    if(s.angelSeen.some(r=>r.stamp===stamp))return;
    s.angelSeen.push({stamp,at:now});
    if(s.angelSeen.length>500)s.angelSeen.shift();
    const q=s.angelQueue?.due>=now-240000?s.angelQueue:{due:now+desk.delay*1000,items:[]};
    q.items=q.items.filter(v=>v.user!==user);
    if(!leave||desk.leave)q.items.push({who,user,leave});
    q.items=q.items.slice(-100);
    s.angelQueue=q;
    return s;
  });
  if(!saved?.angelQueue?.items.length||leave&&!saved.reception?.leave)return;
  const due=saved.angelQueue.due;
  await waitForBatch(Math.max(0,due-Date.now()));
  return flushMembers(store,cfg,group,key,Date.now());
}
export async function flushMembers(store,cfg,group,key,now){
  let batch;
  const saved=await store.change(key,s=>{
    if(!s?.angelQueue||s.angelQueue.due>now)return;
    batch=s.angelQueue;delete s.angelQueue;
    return s;
  });
  if(!saved||!batch?.items.length||now-batch.due>240000)return;
  const desk=deskFor(saved);
  if(!desk.enabled)return;
  const arrivals=batch.items.filter(row=>!row.leave);
  const gone=desk.leave?batch.items.length-arrivals.length:0;
  if(!arrivals.length&&!gone)return;
  let spec;
  if(arrivals.length){
    const first=arrivals[0];
    const [info,person]=await Promise.all([groupDetails(cfg,group),arrivals.length===1?groupGet(cfg,group,'/members/'+first.who):null]);
    if(person?.bot||person?.member_openid&&person.member_openid!==first.who)return;
    const p=saved.people?.[first.user];
    spec=welcomeSpec(desk,{...info,total:arrivals.length,mentions:arrivals.map(r=>r.who),count:journey(p,saved).count,
      nickname:arrivals.length===1?angelClean(person?.username||p?.nick,24):'新朋友們',
      avatar:safeArt(person?.avatar),returning:arrivals.length===1&&!!p?.welcomeGift},angelDay(now),Math.floor(Math.random()*2));
    if(gone)spec.body+='\n另有 '+gone+' 位成員離開群組。';
  }else spec={title:'群組動態',body:gone+' 位成員已離開群組。',theme:desk.theme,buttons:[homeBtn()]};
  return announce(store,cfg,group,key,spec,arrivals.length?'入群歡迎':'退群通知',s=>s.reception?.enabled&&(!gone||s.reception.leave)&&
    (!desk.mention||s.reception.mention)&&arrivals.every(a=>!s.policy?.deny?.includes(a.user)&&
      (!s.policy?.allow?.length||s.policy.allow.includes(a.user))));
}

// Run on the existing cloud wake, without polling every group for birthdays.
export async function receptionTick(store,cfg,now=Date.now()){
  if(groupMode(cfg)==='off')return;
  const day=angelDay(now),hour=new Date(now+28800000).getUTCHours();
  const rows=(await store.get('groups/'+await hash(cfg.hook))).value||[];
  const pending=rows.filter(r=>r.incoming&&!r.blocked);
  const offset=(Math.floor(now/120000)*3)%Math.max(1,pending.length);
  const recovery=pending.slice(offset).concat(pending.slice(0,offset)).slice(0,3);
  const due=[...new Set([...rows.filter(r=>!r.blocked&&r.birthdays&&hour>=10&&hour<20&&r.birthdayChecked!==day),...recovery])];
  for(const row of due.slice(0,8)){
    const key=await groupSpace(cfg,row.group);
    if(row.incoming)await flushMembers(store,cfg,row.group,key,now);
    if(!row.birthdays||hour<10||hour>=20||row.birthdayChecked===day)continue;
    let matches=[];
    const state=await store.change(key,s=>{
      if(!s||s.policy?.quiet)return;
      matches=Object.entries(s.people||{}).filter(([user,p])=>p.bday?.day===day.slice(5)&&memberValid(p.bday.user)&&p.bdaySent!==day&&p.notify!==false&&
        !s.policy?.deny?.includes(user)&&(!s.policy?.allow?.length||s.policy.allow.includes(user))&&
        !(p.dnd&&(p.dnd[0]<p.dnd[1]?hour>=p.dnd[0]&&hour<p.dnd[1]:hour>=p.dnd[0]||hour<p.dnd[1]))).slice(0,8);
      if(!matches.length)return;
      for(const [,p] of matches)p.bdaySent=day;
      return s;
    });
    if(state&&matches.length)await announce(store,cfg,row.group,key,{title:'生日快樂！',body:'願今天有你喜歡的音樂、好吃的蛋糕，還有想分享的好消息。',mentions:matches.map(([,p])=>p.bday.user),theme:deskFor(state).theme,buttons:[homeBtn()]},'生日祝福',s=>matches.every(([u,p])=>s.people?.[u]?.bday?.day===day.slice(5)&&s.people[u].bdaySent===day&&s.people[u].notify!==false&&!s.policy?.deny?.includes(u)));
    await store.change('groups/'+await hash(cfg.hook),list=>{
      const v=list?.find(r=>r.group===row.group);
      if(!v)return;
      v.birthdayChecked=day;
      return list;
    });
  }
}
const recentTaps=new Map();
export async function ackAngel(cfg,id,code){
  if(!/^[\w-]{1,150}$/.test(id))return;
  const key=cfg.hook+':'+id,now=Date.now();
  if(recentTaps.get(key)>now)return;
  if(recentTaps.size>=512)recentTaps.delete(recentTaps.keys().next().value);
  recentTaps.set(key,now+300000);
  try{
    const response=await fetch('https://api.sgroup.qq.com/interactions/'+id,{method:'PUT',redirect:'manual',signal:AbortSignal.timeout(1900),
      headers:{Authorization:'QQBot '+await access(cfg),'Content-Type':'application/json'},body:JSON.stringify({code})});
    if(!response.ok)console.warn('qq-link button-ack-failed');
  }catch{console.warn('qq-link button-ack-failed')}
}
const weatherCache=new Map();
export async function weatherCard(city){
  const b=angelBtn;
  const get=async url=>{
    const r=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(3200)});
    if(!r.ok)throw Error('weather');
    return r.json();
  };
  try{
    const cached=weatherCache.get(city);
    if(cached?.expires>Date.now())return cached.card;
    const loc=(await get('https://geocoding-api.open-meteo.com/v1/search?count=1&language=zh&name='+encodeURIComponent(city))).results?.[0];
    if(!loc)return {title:'找不到城市',body:'請試試不同的城市名稱。',buttons:[b('重新查詢','天氣'),homeBtn()]};
    const {daily}=await get('https://api.open-meteo.com/v1/forecast?daily=temperature_2m_min,temperature_2m_max,precipitation_probability_max&forecast_days=3&timezone=auto&latitude='+Number(loc.latitude)+'&longitude='+Number(loc.longitude));
    const values=daily.time.map((date,i)=>date.slice(5)+'　'+daily.temperature_2m_min[i]+' – '+daily.temperature_2m_max[i]+' °C　降雨 '+(daily.precipitation_probability_max[i]??'—')+'%');
    const card={title:angelClean(loc.name,24)+' · 三日預報',body:values.join('\n'),foot:'Open-Meteo · 當地時間',buttons:[b('其他城市','天氣'),homeBtn()]};
    if(weatherCache.size>80)weatherCache.clear();
    weatherCache.set(city,{expires:Date.now()+600000,card});
    return card;
  }catch{return {title:'天氣服務暫時未回應',body:'未取得最新預報，稍後再試。',buttons:[b('重試','天氣 '+city),homeBtn()]}}
}

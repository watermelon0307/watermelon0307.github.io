import {angelPanel,angelDay,safeArt,panelCommand,allowedTap,angelClean,angelBtn,homeBtn} from './panels.mjs';
import {studioParse,studioDispatch,studioDecorate} from './studio.mjs';
import {deskFor} from './concierge.mjs';
import {receiveMember,receptionAccess,groupDetails,ackAngel,weatherCard,receptionTick} from './arrival.mjs';
import {memberEvents} from './groups.mjs';
import {menuIntent,rolePanel} from './menu.mjs';
import {currentProfile} from './profiles.mjs';
import {checkedDialogue,localChat,qqIntent,roleMessages,signedChat,followTopic} from './chat.mjs';
import {groupEvents,groupTag,lifecycle,groupMode,groupText,groupRecord,rememberAnswer,addressed,takeTopic,plainCheck,notePlain,groupStatus} from './groups.mjs';
import {background} from './background.mjs';
import {foreground} from './foreground.mjs';
import {vault,hash,randomId,json,handler} from './gateway.mjs';
import {warmWelcome} from './material.mjs';
import {qqSend,deliveryReason,record,mcpHttp} from './transport.mjs';
import {play,complete,discard} from '../../qqbot/world.mjs';
import {parse} from '../../qqbot/commands.mjs';

const appOrigin='https://watermelon0307.github.io';
const unguessable=id=>typeof id==='string'&&/^[\w-]{1,128}$/.test(id);
const spaceName=async (cfg,group,user)=>'space/'+await hash(JSON.stringify([cfg.app,group?'group':'dm',group||user]));
const cancellations=new Map();
function servicesFor(cfg,env,account){
  const models=env.QQ_CHAT_SIGNING_KEY?['餘溫']:(env.WARMTH_MODELS||'').split(',').map(t=>t.trim()).filter(Boolean);
  const selected=account&&JSON.parse(env.MCP_CONFIG||'{}')[account];
  return {defaultRole:cfg.role||null,sync:cfg.sync,models,ai:!!env.QQ_CHAT_SIGNING_KEY||!!(models.length&&env.WARMTH_AI_URL&&env.WARMTH_AI_KEY),
    media:!!(cfg.images&&env.WARMTH_MEDIA_URL&&env.WARMTH_MEDIA_KEY),
    mcp:!!selected,connector:selected,tools:Object.keys(selected?.tools||{}),workflows:Object.keys(selected?.flows||{})};
}
async function runJob(job,services,env,signal,lib){
  async function post(url,token,body,headers={}){
    if(new URL(url).protocol!=='https:'||!token)throw Error('service');
    const res=await fetch(url,{method:'POST',redirect:'manual',signal,body:JSON.stringify(body),headers:{...headers,'Content-Type':'application/json',Authorization:'Bearer '+token}});
    if(!res.ok)throw Error('service');
    const data=await res.json();
    if(data.error)throw Error('service');
    return {data,session:res.headers.get('mcp-session-id')};
  }
  if(job.type==='media'){
    const {data}=await post(env.WARMTH_MEDIA_URL,env.WARMTH_MEDIA_KEY,{task:job.name,prompt:job.input});
    if(!data.url)throw Error('media');
    return {text:'已完成 '+job.name,media:{url:data.url,voice:/語音|音效/.test(job.name)}};
  }
  if(job.type==='ai'){
    const card=await currentProfile(lib,job.role);
    job.topic=followTopic(job,card);
    const local=localChat(job,services.media,card);
    if(local)return {text:local};
    const guest=job.name==='角色茶話會'&&lib.roles.find(r=>r.id===job.guest);
    const messages=roleMessages(job,card,guest&&{name:guest.name,card:await currentProfile(lib,guest.id)});
    if(env.QQ_CHAT_SIGNING_KEY){
      const text=await signedChat(env,job.requestId,messages,signal);
      console.info('qq-chat generated');
      return {text:checkedDialogue(job,text,card).slice(0,job.limit)};
    }
    const {data}=await post(env.WARMTH_AI_URL,env.WARMTH_AI_KEY,{model:services.models.includes(job.model)?job.model:services.models[0],messages,max_tokens:Math.min(1800,job.limit*3)});
    const text=data.choices?.[0]?.message?.content?.trim();
    if(!text)throw Error('response');
    return {text:checkedDialogue(job,text,card).slice(0,job.limit)};
  }
  // Only operator-mapped, explicitly read-only MCP tools are eligible.
  const m=services.connector, headers={Accept:'application/json, text/event-stream'};
  let seq=0;
  async function rpc(method,params={}){
    const {data,session}=await post(m.url,m.token,{jsonrpc:'2.0',id:++seq,method,params},headers);
    if(session)headers['Mcp-Session-Id']=session;
    return data.result;
  }
  const init=await rpc('initialize',{protocolVersion:'2025-06-18',clientInfo:{name:'WarmthQQ',version:'1'},capabilities:{}});
  headers['MCP-Protocol-Version']=init.protocolVersion;
  const ready=await fetch(m.url,{method:'POST',headers:{...headers,'Content-Type':'application/json',Authorization:'Bearer '+m.token},body:JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'}),redirect:'manual',signal});
  if(!ready.ok)throw Error('service');
  const {tools}=await rpc('tools/list');
  const workflow=job.name==='執行工作流';
  const [key,...input]=job.input.split(' ');
  const steps=workflow?m.flows?.[key]:[m.tools?.[job.name]];
  if(!Array.isArray(steps)||!steps.length||steps.length>4)throw Error('steps');
  let text=workflow?input.join(' '):job.input;
  for(const entry of steps){
    if(!tools.some(t=>t.name===entry.name&&t.annotations?.readOnlyHint===true&&t.annotations?.destructiveHint!==true))throw Error('permission');
    const result=await rpc('tools/call',{name:entry.name,arguments:entry.field?{[entry.field]:text}:{}});
    if(result.isError)throw Error('tool');
    text=result.content.filter(x=>x.type==='text').map(x=>x.text).join('\n').slice(0,1400);
  }
  return {text:text||'查無結果。'};
}

async function sendReply(store,key,user,cfg,route,text,seq,media){
  const now=Date.now();
  let response,reason;
  try{response=await qqSend(cfg,route,text,seq,media,store)}catch(error){
    reason=deliveryReason(error);
    console.warn('qq-link send-'+reason);
  }
  const accepted=!!response;
  const kind=route.group?'groupDelivery/':'delivery/';
  await store.change(kind+await hash(cfg.hook),()=>({time:now,accepted,reason,proactive:!!route.proactive})).catch(()=>{});
  if(accepted&&route.group)await store.change(key,state=>rememberAnswer(state,user,response,now,route.chatId)).catch(()=>{});
  return accepted;
}

async function drain(store,key,user,cfg,env,lib){
  let accepted;
  for(let pass=0;pass<4;pass++){
    const lease=randomId(),now=Date.now();
    const saved=await store.change(key,state=>{
      const tasks=state?.people[user]?.tasks||[];
      if(tasks.some(t=>t.status==='執行中'&&now-t.start<35000))return;
      for(const t of tasks)if(t.status==='執行中')discard(t,'已逾時');
      const t=tasks.filter(t=>t.status==='排隊中').sort((a,b)=>b.priority-a.priority)[0];
      if(!t)return;
      Object.assign(t,{lease,status:'執行中',start:now});
      return state;
    });
    if(!saved)return accepted;
    const t=saved.people[user].tasks.find(v=>v.lease===lease);
    const person=saved.people[user];
    const currentContext=person.roles['r:'+t.role];
    if(t.history&&currentContext?.revision===t.revision)t.history=currentContext.log.slice(-6);
    if(t.group&&t.route?.directAnswer&&!t.history&&now-person.qqLastAnswer<300000){
      const previous=person.tasks.find(x=>x.id===person.qqLastChat&&x.role===t.role&&x.revision===t.revision&&x.status==='已完成');
      // Temporary local input for matching catalogue terms only. Never sent to the model.
      if(previous)t.lastPublicAnswer=previous.result;
    }
    const ctrl=new AbortController(),handle=key+':'+user+':'+t.id;
    cancellations.set(handle,ctrl);
    let result,notice,attempt=0;
    const signed=t.type==='ai'&&env.QQ_CHAT_SIGNING_KEY;
    try{
      const services=servicesFor(cfg,env,saved.account);
      if(!services[t.type]||(t.type==='mcp'&&!saved.people[user].permission))throw Error('permission');
      for(attempt=1;attempt<=2;attempt++){
        try{result=await runJob(t,services,env,AbortSignal.any([ctrl.signal,AbortSignal.timeout(signed?28000:8500)]),lib);break}
        catch(err){notice=err.notice;if(signed||ctrl.signal.aborted||t.type==='media'||attempt===2)break}
      }
    }catch{}finally{cancellations.delete(handle)}
    const final=await store.change(key,state=>{
      const live=state?.people[user]?.tasks.find(v=>v.lease===lease&&v.status==='執行中');
      if(!live)return;
      live.attempt=attempt;
      if(result)complete(state,user,live,result.text,Date.now());
      else discard(live,'失敗',notice);
      return state;
    });
    if(final&&t.route){
      const current=(await store.get('account')).value;
      if(current?.hook!==cfg.hook||(t.route.group&&groupMode(current)==='off'))continue;
      if(result&&t.route.directAnswer)t.route.chatId=t.id;
      // Error notices must remain available even if the app has no rich-message grants.
      accepted=await sendReply(store,key,user,cfg,t.route,result?.text||notice||'服務暫時未回應，請稍後再試。',t.route.directAnswer?1:2,result?.media);
    }
  }
  return accepted;
}

function decodeEvent(event,cfg){
  const d=event.d,click=event.t==='INTERACTION_CREATE';
  if(!d||d.author?.bot||(!click&&!groupEvents.includes(event.t)&&event.t!=='C2C_MESSAGE_CREATE'))return;
  const inGroup=groupEvents.includes(event.t)||(click&&d.chat_type===1);
  if(inGroup&&(!unguessable(d.group_openid)||groupMode(cfg)==='off'))return;
  if(!inGroup&&(d.group_openid||(click&&d.chat_type!==2)))return;
  const group=inGroup?d.group_openid:null;
  const user=click?(group?d.group_member_openid:d.user_openid):(group?d.author?.member_openid:d.author?.user_openid);
  if(!unguessable(user)||!d.id||typeof d.id!=='string')return;
  const meta=inGroup&&!click?groupText(event,cfg):{direct:true,text:click?d.data?.resolved?.button_data:d.content};
  if(click){
    const command=panelCommand(meta.text);
    if(!event.id||![11,12].includes(d.type)||d.application_id&&String(d.application_id)!==cfg.app||!command||!allowedTap(command))return;
    meta.text=command;
  }
  const value=String(meta.text||'').trim();
  if(inGroup&&!meta.direct&&!value)return;
  return {...meta,user,group,id:d.id,eventId:click?(event.id||d.id):null,text:value.slice(0,1800)||(d.attachments?.length?'[圖片]':'/菜單')};
}

async function applyCommand(store,key,cfg,env,lib,e,route,webAccount){
  const code=randomId().slice(0,16), digest=await hash(code);
  const requestId=await hash('qq-ai:'+key+':'+e.id);
  let reply;
  const saved=await store.change(key,(s={})=>{
    if(webAccount&&s.account!==webAccount){reply=null;return}
    if(e.group&&!addressed(e,cfg,s,e.user,lib,e.now)){reply=null;return}
    const service=servicesFor(cfg,env,s.account);
    if(route&&!e.group)service.code=code;
    if(route)Object.assign(service,{dispatch:studioDispatch,lookup:studioParse,callback:e.callback});
    const last=s.people?.[e.user]?.menu;
    const page=last&&e.now-last.at<300000?last.page:0;
    const readable=e.text.replace(/[\u200b-\u200f\u2060\ufeff]/gu,'').trim();
    const simple=/^[／/]?(?:純文字菜單|纯文字菜单|文字菜單|文字菜单|純文字選單|文字選單|textmenu|菜單\s*文字|菜单\s*文字)$/i.test(readable);
    const probe=/^[／/]?(?:連線測試|连线测试|連接測試|连接测试|ping)$/i.test(readable);
    const intent=menuIntent(readable,page);
    const text=probe||e.group&&plainCheck(readable)?'/狀態':simple?'/菜單 1':
      intent.startsWith('/菜單 ')?intent:qqIntent(e.text);
    reply=play(s,{...e,text},lib,service);
    const trusted=e.role==='admin'||e.role==='dev';
    if(route&&reply?.action?.name==='菜單'){
      const p=s.people[e.user],index=Number(reply.action.arg);
      const page=Number.isInteger(index)&&index>=1&&index<=4?index:1;
      p.menu={page,at:e.now};
      reply.panel=rolePanel(lib.roles.find(r=>r.id===p.role),page,false,{group:!!e.group,trusted,pol:s.policy,
        services:service,now:e.now,theme:p.theme||deskFor(s).theme,callback:e.callback});
      reply.text=reply.panel.text;
      if(simple)delete reply.panel;
    }
    if(e.group&&reply&&parse(text)?.name==='狀態'&&reply.text.startsWith('餘溫在線')){
      reply.groupState={summary:reply.text,quiet:!!s.policy.quiet};
    }
    if(reply?.action&&!reply.panel&&!simple){
      const n=reply.action.name,arg=reply.action.arg;
      if(e.group&&n==='生日祝福'&&s.people[e.user]?.bday)reply.birthdays=true;
      if(e.group&&['歡迎開啟','歡迎關閉'].includes(n))reply.incoming=!!s.reception?.enabled;
      reply.panel=studioDecorate({s,p:s.people[e.user],e,n,arg,today:angelDay(e.now),reply,trusted,services:service,lib});
      if(reply.panel)reply.text=reply.panel.text;
    }
    if(reply?.action?.name==='狀態'&&(probe||plainCheck(readable))){
      delete reply.panel;
      reply.text='餘溫已收到這則'+(e.group?'群聊':'私聊')+'測試。';
      if(reply.groupState)reply.groupState.summary=reply.text;
    }
    if(reply?.bind)s.challenge={digest,expires:e.now+300000};
    if(reply?.job){
      const task=s.people[e.user].tasks.find(v=>v.id===reply.job);
      const local=localChat(task,service.media);
      if(local){
        complete(s,e.user,task,local,e.now);
        reply.text=local;delete reply.panel;delete reply.job;
        return s;
      }
      task.requestId=requestId;
      task.group=!!e.group;
      if(route){
        reply.directAnswer=task.type==='ai'&&['聊天','角色問答'].includes(task.name);
        if(e.group&&reply.directAnswer)s.people[e.user].qqChatStarted=e.now;
        task.route={...route,directAnswer:reply.directAnswer};
      }
    }
    return s;
  });
  if(reply?.stop)cancellations.get(key+':'+e.user+':'+reply.stop)?.abort();
  if(reply?.bind&&saved)await store.change('bind/'+digest,()=>({key,user:e.user,app:cfg.app,expires:e.now+300000}));
  return reply;
}

async function onQQ({event,cfg,store,env,ctx,callbacks=false},lib){
  if(memberEvents.includes(event.t))return receiveMember({event,cfg,store});

  if(lifecycle.includes(event.t)){
    const group=event.d?.group_openid;
    if(!unguessable(group))return;
    const list='groups/'+await hash(cfg.hook);
    const {timestamp,allow_proactive_msg,recv_msg_setting}=event.d;
    await groupRecord(store,list,group,event.t,Date.now(),true,{timestamp,allow_proactive_msg,recv_msg_setting});
    if(event.t==='GROUP_DEL_ROBOT'){
      const key=await spaceName(cfg,group);
      await store.change(key,s=>{
        if(!s)return;
        delete s.angelQueue;delete s.reception;
        for(const p of Object.values(s.people||{}))delete p.bday;
        return s;
      });
    }
    if(event.t==='GROUP_ADD_ROBOT'&&cfg.welcome===true&&groupMode(cfg)!=='off'&&
      typeof event.id==='string'&&event.id.length>0&&event.id.length<=512){
      const key=await spaceName(cfg,group);
      const token=await hash(event.id);
      const reserved=await store.change(key,(s={})=>{
        if(s.policy?.quiet||s.welcomed?.includes(token))return;
        s.welcomed=[...(s.welcomed||[]).slice(-15),token];
        return s;
      });
      if(!reserved)return;
      const current=(await store.get('account')).value;
      if(current?.hook!==cfg.hook||!current.welcome||groupMode(current)==='off')return;
      const panel=rolePanel(lib.roles.find(r=>r.id===current.role),1,true,{callback:callbacks});
      return sendReply(store,key,null,current,{group,eventId:event.id,panel},panel.text,1);
    }
    return;
  }
  const d=decodeEvent(event,cfg);
  if(event.t==='INTERACTION_CREATE'&&[11,12].includes(event.d?.type)){
    const ack=ackAngel(cfg,event.d.id,d?0:1);
    if(ctx?.waitUntil)ctx.waitUntil(ack);else await ack;
  }
  if(!d)return;
  const key=await spaceName(cfg,d.group,d.user);
  const scoped=async id=>'u'+(await hash(key+':'+id)).slice(0,32);
  const user=await scoped(d.user),target=unguessable(d.target)?await scoped(d.target):null;
  const grants=JSON.parse(env.QQ_GRANTS||'{}');
  const role=grants.developers?.includes(d.user)?'dev':d.group&&(grants.groups?.[d.group]?.includes(d.user)||
    event.t!=='INTERACTION_CREATE'&&['owner','admin'].includes(event.d.author?.member_role))?'admin':'user';
  const route={id:d.id,user:d.user,group:d.group,eventId:d.eventId};
  const a=event.d.author;
  const e={...d,user,target,id:await hash(d.id),role,now:Date.now(),callback:callbacks,
    nick:angelClean(a?.member_nickname||a?.username,24),avatar:safeArt(a?.avatar),
    attachedArt:safeArt(event.d.attachments?.[0]?.url),birthdayUser:d.user};
  const reception=d.group&&studioParse(d.text)?.name;
  if(reception==='歡迎預覽')Object.assign(e,await groupDetails(cfg,d.group));
  if(reception==='歡迎設定'&&role!=='user')e.access=await receptionAccess(cfg,d.group,store);
  const reply=await applyCommand(store,key,cfg,env,lib,e,route);
  const list=d.group?'groups/'+await hash(cfg.hook):null;
  if(!reply){
    if(event.t==='GROUP_MESSAGE_CREATE'&&!d.direct){
      const observed=await notePlain(store,list,d.group,e.now).catch(()=>null);
      if(observed)console.info('qq-link group-plain-filtered');
    }
    return;
  }
  if(d.group){
    const rows=await groupRecord(store,list,d.group,event.t,e.now,d.direct,reply);
    if(reply.groupState)reply.text=(reply.groupState.summary||reply.text)+'\n群組代碼 '+await groupTag(d.group)+'\n'+
      groupStatus(cfg,rows?.find(r=>r.group===d.group),d.direct,reply.groupState.quiet);
    if(reply.groupState&&reply.panel){
      reply.panel=angelPanel({title:'系統狀態',body:reply.text,theme:reply.panel.theme,buttons:[angelBtn('刷新','狀態'),homeBtn()],group:true,callback:callbacks});
      reply.text=reply.panel.text;
    }
    console.info('qq-link group-in');
    if(reply.action?.name==='菜單')console.info(reply.panel?'qq-link menu-request':'qq-link textmenu-request');
    if(reply.action?.name==='狀態'&&!reply.panel)console.info('qq-link text-probe');
    if(event.t==='GROUP_MESSAGE_CREATE'&&!d.direct)console.info('qq-link group-plain-matched');
  }
  if(reply.city){
    reply.panel=angelPanel({...await weatherCard(reply.city),theme:reply.panel?.theme,callback:callbacks,group:!!d.group});
    reply.text=reply.panel.text;
  }
  if(reply.panel?.kind==='welcome')console.info('qq-link welcome-preview');
  if(reply.panel)route.panel=reply.panel;
  await record(cfg,store,route,reply,event.d.attachments);
  if(reply.directAnswer)return drain(store,key,user,cfg,env,lib);
  const accepted=await sendReply(store,key,user,cfg,route,reply.text,1);
  if(reply.job)await drain(store,key,user,cfg,env,lib);
  return accepted;
}

async function appRequest(req,env,ctx,lib,auth){
  const {pathname}=new URL(req.url);
  if(pathname==='/api/qq/mcp')return mcpHttp(req,env);
  if(req.headers.get('Origin')!==appOrigin)return json({},403);
  const headers={'Access-Control-Allow-Origin':appOrigin,'Access-Control-Allow-Headers':'authorization, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
  const out=(message,status=200)=>Response.json({text:message},{status,headers});
  if(req.method==='OPTIONS')return new Response(null,{headers});
  if(req.method!=='POST'||!['/app/bind','/app/command'].includes(pathname))return out('不支援的操作',405);
  const authorization=req.headers.get('authorization')||'';
  if(!/^Bearer [\w.-]+$/.test(authorization))return out('請先登入餘溫。',401);
  const identity=await fetch(auth.supabaseUrl+'/auth/v1/user',{headers:{apikey:auth.supabasePublishableKey,authorization},redirect:'manual',signal:AbortSignal.timeout(6000)});
  if(!identity.ok)return out('登入已過期，請重新登入餘溫。',401);
  const {id}=await identity.json();
  if(!id)return out('未登入',401);
  const store=await vault(env),{value:cfg}=await store.get('account');
  if(!cfg)return out('QQ Bot 尚未綁定。',409);
  const account=await hash(id),lookup='link/'+cfg.app+'/'+account;
  const {code,text}=await req.json();
  if(pathname==='/app/bind'){
    if(!/^[a-f0-9]{16}$/.test(code))return out('請核對綁定碼。',400);
    const digest=await hash(code);
    const {value:ticket}=await store.get('bind/'+digest);
    if(!ticket||ticket.app!==cfg.app||ticket.expires<Date.now())return out('綁定碼已失效。',403);
    const linked=await store.change(ticket.key,s=>{
      if(!s||s.challenge?.digest!==digest||s.account||s.challenge.expires<Date.now())return;
      delete s.challenge;s.account=account;return s;
    });
    if(!linked)return out('已綁定或綁定碼失效。',409);
    await store.change(lookup,()=>({key:ticket.key,user:ticket.user}));
    await store.change('bind/'+digest,()=>null);
    return out('已綁定 QQ 私聊。');
  }
  const {value:link}=await store.get(lookup);
  if(!link)return out('請先在 QQ 私聊 /綁定餘溫。',403);
  const cmd=parse(text,true);
  if(!cmd||cmd.name==='綁定餘溫'||cmd.name==='轉交'||cmd.category==='群組'||cmd.category==='社交')return out('請在 QQ 執行這個指令。',400);
  if(!cfg.memory&&['記憶','角色','任務進度'].includes(cmd.category==='工具'?cmd.name:cmd.category))return out('管理員尚未開啟角色記憶同步。',403);
  const e={id:randomId(),text:String(text).slice(0,1300),user:link.user,now:Date.now(),role:'user'};
  const reply=await applyCommand(store,link.key,cfg,env,lib,e,null,account);
  if(!reply)return out('請先確認 QQ 綁定狀態。',403);
  if(reply.job)ctx.waitUntil(drain(store,link.key,link.user,cfg,env,lib));
  return out(reply.text);
}
export function start(html,lib,auth){
  const cloud=(store,dispatch,env,ctx)=>background(store,dispatch,env,ctx,cfg=>Promise.all([openTopic(store,cfg,env,lib),receptionTick(store,cfg),warmWelcome(store,cfg)]));
  return handler(html,event=>onQQ(event,lib),(req,env,ctx)=>appRequest(req,env,ctx,lib,auth),lib.roles,foreground,cloud);
}

// A topic is a genuine proactive send, never a fabricated reply to an old message.
// Reserve before generating. Skip retries even if QQ's acknowledgement is lost.
export async function openTopic(store,cfg,env,lib){
  console.info('qq-link group-mode-'+groupMode(cfg));
  if(!env.QQ_CHAT_SIGNING_KEY||groupMode(cfg)==='off')return;
  const list='groups/'+await hash(cfg.hook),now=Date.now();
  let selected,signal;
  const reserved=await store.change(list,rows=>{
    // Only report the type of group delivery, never any IDs or message contents.
    signal=rows?.some(r=>r.plain)?'plain':rows?.some(r=>r.regular)?'regular':rows?.some(r=>r.received)?'at-only':'none';
    selected=takeTopic(rows,now);
    if(selected)return rows;
  });
  console.info('qq-link group-stream-'+signal);
  if(!reserved||!selected)return;
  const group=selected.group,key=await spaceName(cfg,group);
  async function allowed(){
    const current=(await store.get('account')).value;
    if(current?.hook!==cfg.hook||groupMode(current)==='off'||current.background===false)return false;
    const member=(await store.get(list)).value?.find(r=>r.group===group);
    const state=(await store.get(key)).value;
    return member?.topics&&!member.blocked&&member.sent===now&&member.seen<=now&&
      state?.policy&&!state.policy.quiet&&!state.policy.off?.includes('角色')&&!state.policy.allow?.length;
  }
  if(!await allowed())return;
  const role=lib.roles.find(r=>r.id===cfg.role);
  const job={name:'聊天',type:'ai',group:true,limit:80,role:role?.id,persona:role?{name:role.name,tags:role.tags}:null,
    requestId:await hash('topic:'+key+':'+now),
    input:'向群友自然地開一個輕鬆的日常話題，最多兩句。不要提任何人、引用先前對話、索取個資或催促回覆。'};
  const result=await runJob(job,servicesFor(cfg,env),env,AbortSignal.timeout(26000),lib);
  if(!await allowed())return;
  const ok=await sendReply(store,key,null,cfg,{group,proactive:true},result.text,1);
  console.info(ok?'qq-link topic-sent':'qq-link topic-rejected');
  if(!ok)await store.change(list,rows=>{
    const r=rows?.find(r=>r.group===group);
    if(r&&r.sent===now){r.topics=false;return rows}
  });
}

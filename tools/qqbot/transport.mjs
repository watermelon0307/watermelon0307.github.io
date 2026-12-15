import {nativePoster,posterBytes,posterData} from './material.mjs';
import {access,hash,randomId,json,vault} from './gateway.mjs';

// Tencent rejects a format at either the HTTP or business-code layer.
// Never replay a possibly delivered request or bypass a policy/limit rejection.
const formatReject=new Set([
  11253,22006,304004,304036,304061,304080,305007,340069,40034004,40034008,
  40034009,40034010,40034011,40034029,40034106,40034108,40034109,
  40034124,40034127,40034141,40054007,40054010
]);
const noReplay=new Set([304064,304103,40034005,40034006,40034024,40034025,40034026,
  40034027,40034100,40034101,40034105,40034128,40054002,40054003,40054005,40054016,50055001,50055006]);
function rejectedCard(error){
  const {code,status}=error;
  if(noReplay.has(code)||[401,408,429].includes(status))return false;
  return formatReject.has(code)||[400,422].includes(status)||status===403&&!code;
}
export function deliveryReason(error){
  if(error?.diagnosis)return 'token';
  if(error?.name==='TimeoutError'||error?.name==='AbortError')return 'timeout';
  if(Number.isInteger(error?.status)){
    const code=Number.isSafeInteger(error.code)&&error.code>0&&error.code<=999999999?'-'+error.code:'';
    return 'http-'+error.status+code;
  }
  return 'network';
}
export async function qqSend(cfg,route,text,seq=1,media,store){
  const host='https://api.sgroup.qq.com/v2/'+(route.group?'groups/':'users/')+encodeURIComponent(route.group||route.user);
  async function post(path,body,retry=true){
    const r=await fetch(host+path,{method:'POST',redirect:'manual',signal:AbortSignal.timeout(7000),
      headers:{'Content-Type':'application/json',Authorization:'QQBot '+await access(cfg,!retry)},body:JSON.stringify(body)});
    if(r.status===401&&retry)return post(path,body,false);
    let data;
    try{data=await r.json()}catch{
      if(r.ok&&r.status!==204)throw Error('unconfirmed QQ response');
    }
    const code=Number(data?.code??data?.err_code??data?.retcode??0);
    if(!r.ok||code)throw Object.assign(Error('QQ delivery unavailable'),{status:r.status,code});
    return data??{};
  }
  const payload={msg_type:0,msg_seq:seq,content:text};
  if(route.eventId)payload.event_id=route.eventId;
  else if(route.id)payload.msg_id=route.id;
  else if(!route.group||route.proactive!==true)throw Error('missing reply target');
  if(media){
    const url=new URL(media.url);
    if(url.protocol!=='https:'||url.username||url.password||url.href.length>2048)throw Error('media');
    const file=await post('/files',{file_type:media.voice?3:1,url:url.href,srv_send_msg:false});
    if(!file.file_info)throw Error('QQ media');
    payload.msg_type=7;payload.media={file_info:file.file_info};delete payload.content;
  }
  if(route.panel&&!media){
    const {keyboard,ordinary,shortMarkdown,banner,kind}=route.panel;
    let markdown=route.panel.markdown;
    const welcome=kind==='welcome';
    const ref=await nativePoster(store,cfg,banner,welcome).catch(()=>undefined);
    if(ref)markdown='![ANGEL #1200px #480px]('+ref+')\n\n'+shortMarkdown.replaceAll('\r','\n');
    // If Markdown is unavailable, let QQ ingest the public PNG itself. File
    // upload does not publish a message. Only a confirmed upload may be sent.
    async function sendWelcomePng(){
      let file;
      try{
        const bytes=await posterBytes(banner);
        if(!bytes)return;
        file=await post('/files',{file_type:1,file_name:'angel-welcome.png',file_data:posterData(bytes),srv_send_msg:false});
        if(!file.file_info)return;
      }catch(error){console.warn('qq-link welcome-file-'+deliveryReason(error));return}
      const image={...payload,content:undefined,msg_type:7,media:{file_info:file.file_info}};
      const result=await post('/messages',image);
      console.info('qq-link welcome-image');
      // A preview is requested explicitly and has its own passive reply ID.
      // Keep proactive notifications to one message per batch.
      if(route.id&&!route.eventId&&!route.proactive){
        const guide={...payload,msg_seq:seq+1,keyboard:ordinary};
        try{await post('/messages',guide)}catch(error){
          if(rejectedCard(error))await post('/messages',{...payload,msg_seq:seq+1}).catch(()=>{});
        }
      }
      return result;
    }
    const attempts=[];
    if(cfg.cards!==false&&markdown)attempts.push({...payload,content:undefined,msg_type:2,markdown:{content:markdown,force_verify_image_resource:true},keyboard});
    if(cfg.cards!==false&&shortMarkdown?.includes('<qqbot-at-user'))attempts.push({...payload,content:undefined,msg_type:2,markdown:{content:shortMarkdown},keyboard:ordinary});
    if(keyboard)attempts.push({...payload,keyboard:ordinary||keyboard});
    let triedImage=false;
    for(const card of attempts){
      try{
        const sent=await post('/messages',card);
        console.info(card.markdown?'qq-link menu-markdown':'qq-link menu-buttons');
        return sent;
      }catch(e){
        console.warn('qq-link '+(card.markdown?'markdown-':'buttons-')+deliveryReason(e));
        if(!rejectedCard(e))throw e;
        if(welcome&&card.markdown&&!triedImage&&[40034141,40034004,40034011,40034124,40034127,40054010,304036,11253].includes(e.code)){
          triedImage=true;
          try{
            const image=await sendWelcomePng();
            if(image)return image;
          }catch(imageError){
            console.warn('qq-link welcome-image-'+deliveryReason(imageError));
            if(!rejectedCard(imageError))throw imageError;
          }
        }
        // This channel rejects the illustrated menu with 40034141. Text with
        // an attached keyboard can still disappear on mobile. Send text only.
        if(e.code===40034141&&(!welcome||card.markdown?.content===shortMarkdown||!shortMarkdown?.includes('<qqbot-at-user')))break;
        if(card.markdown?.content===markdown&&shortMarkdown&&!shortMarkdown.includes('<qqbot-at-user')&&
           [40034004,40034011,40054010].includes(e.code)){
          // Keep the interactive keyboard when only the external banner was rejected.
          attempts.splice(1,0,{...payload,content:undefined,msg_type:2,markdown:{content:shortMarkdown},keyboard});
        }
      }
    }
    console.info('qq-link menu-text');
  }
  return post('/messages',payload);
}

const recent=now=>v=>v.time>now-1800000;
export async function record(cfg,store,route,reply,attachments){
  if(!cfg.sync||!cfg.inbox||route.group||(!reply.share&&!reply.purge))return;
  const now=Date.now(), event=randomId();
  const images=cfg.images?(attachments||[]).filter(a=>/^image\//i.test(a.content_type)&&/^https:\/\/([\w-]+\.)*(qq\.com|qpic\.cn|gtimg\.cn)\//i.test(a.url)).slice(0,3).map(a=>a.url.slice(0,2048)):[];
  await store.change('inbox/'+cfg.inbox,(items=[])=>{
    if(reply.purge)return items.filter(v=>v.route.user!==route.user);
    return [...items.filter(recent(now)),{event,route,text:reply.share.slice(0,900),images,time:now}].slice(-50);
  });
}
const toolset=[
  ['qqbot_status','查看 QQ 憑證、回呼及同步狀態'],
  ['qqbot_list_pending','列出用戶同意轉交且仍能回覆的私聊，不含群組或記憶'],
  ['qqbot_list_history','列出半小時內使用者同意同步的私聊和人工回覆'],
  ['qqbot_reply_event','回覆一則已授權的 QQ 私聊。文字、圖片二選一。']
].map(([name,description],i)=>({name,description,annotations:{readOnlyHint:i!==3},inputSchema:{type:'object',additionalProperties:false,
  properties:i===3?{event_id:{type:'string',description:'待回覆事件編號'},text:{type:'string',description:'要送出的文字'},image_url:{type:'string',description:'公開 HTTPS 圖片網址'}}:{},
  required:i===3?['event_id']:[]}}));
export async function mcpHttp(req,env){
  if(req.method!=='POST')return new Response(null,{status:405,headers:{Allow:'POST'}});
  const auth=req.headers.get('authorization')||'';
  const denied=()=>new Response(null,{status:401,headers:{'WWW-Authenticate':'Bearer realm="Warmth QQ"'}});
  if(!/^Bearer wqq_[0-9a-f]{72}$/i.test(auth))return denied();
  const store=await vault(env),{value:cfg}=await store.get('account');
  if(!cfg?.bearer||await hash(auth.slice(7))!==cfg.bearer)return denied();
  let msg;
  const fail=(code,message)=>json({jsonrpc:'2.0',id:msg?.id??null,error:{code,message}});
  try{const body=await req.text();if(body.length>12000)return json({},413);msg=JSON.parse(body)}catch{return fail(-32700,'Invalid JSON')}
  if(msg?.jsonrpc!=='2.0'||typeof msg.method!=='string')return fail(-32600,'Invalid request');
  if(msg.id===undefined)return new Response(null,{status:202});
  const ok=result=>json({jsonrpc:'2.0',id:msg.id,result});
  if(msg.method==='initialize')return ok({protocolVersion:['2025-11-25','2025-06-18','2025-03-26','2024-11-05'].includes(msg.params?.protocolVersion)?msg.params.protocolVersion:'2025-06-18',serverInfo:{name:'Warmth QQ Bot',version:'1.0'},capabilities:{tools:{}}});
  if(msg.method==='ping')return ok({});
  if(msg.method==='tools/list')return ok({tools:toolset});
  if(msg.method!=='tools/call')return fail(-32601,'Method not found');
  const name=msg.params?.name,args=msg.params?.arguments||{};
  if(!toolset.some(t=>t.name===name))return fail(-32602,'Unknown tool');
  const answer=(value,isError=false)=>ok({content:[{type:'text',text:JSON.stringify(value)}],isError});
  if(name==='qqbot_status')return answer({verifiedCredentials:true,callbackChallenge:!!cfg.verified,lastQQEvent:cfg.received||null,sync:!!cfg.sync,images:!!cfg.images});
  if(!cfg.sync||!cfg.inbox)return answer('雙向同步未開啟。',true);
  const key='inbox/'+cfg.inbox, now=Date.now();
  const pending=v=>!v.claim&&v.time>now-240000;
  if(name!=='qqbot_reply_event'){
    const {value=[]}=await store.get(key);
    return answer(value.filter(name==='qqbot_list_pending'?pending:recent(now)).map(v=>({event_id:v.event,time:v.time,text:v.text,images:cfg.images?v.images:[],reply:v.sent,canReply:pending(v)})));
  }
  const {event_id,text,image_url}=args;
  if(!event_id||!!text===!!image_url||(text&&(typeof text!=='string'||!text.trim()||text.length>1600))||
    (image_url&&(!cfg.images||typeof image_url!=='string'||!/^https:\/\//i.test(image_url))))return fail(-32602,'檢查事件編號，文字與圖片請擇一填寫。');
  const claim=randomId();
  const items=await store.change(key,(arr=[])=>{
    const v=arr.find(t=>t.event===event_id&&pending(t));
    if(!v)return;
    v.claim=claim;return arr;
  });
  const item=items?.find(v=>v.claim===claim);
  if(!item)return answer('事件已處理、已逾時或不存在。',true);
  try{await qqSend(cfg,item.route,text,3,image_url?{url:image_url}:null)}
  catch{return answer('QQ 未確認送達，為避免重複發送，不會自動重試。',true)}
  await store.change(key,arr=>{const v=arr?.find(t=>t.claim===claim);if(v)v.sent=text||'圖片';return arr});
  return answer('QQ 已接受回覆。');
}

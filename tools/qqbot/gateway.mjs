import {deskConfig,deskFor,buttonIndex} from './concierge.mjs';
import {angelThemes} from './panels.mjs';
import {isQQEvent,groupMode,groupModes,nextTopic} from './groups.mjs';
// The public webhook has no access to any management operation.
const enc = new TextEncoder(), dec = new TextDecoder();
const hex = bytes => Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
const fromHex = str => Uint8Array.from(str.match(/../g), b=>parseInt(b,16));
export const randomId = () => hex(crypto.getRandomValues(new Uint8Array(18)));
export const hash = async str => hex(await crypto.subtle.digest('SHA-256',enc.encode(str)));
export async function vault(env) {
  const key=await crypto.subtle.importKey('raw',fromHex(env.WRAP_KEY),'AES-GCM',false,['encrypt','decrypt']);
  const params=(name,iv)=>({name:'AES-GCM',iv,additionalData:enc.encode(name)});
  return {
    async get(name){
      const file=await env.BUCKET.get(name);
      if(!file)return {};
      const bytes=new Uint8Array(await file.arrayBuffer());
      const data=await crypto.subtle.decrypt(params(name,bytes.slice(0,12)),key,bytes.slice(12));
      return {value:JSON.parse(dec.decode(data)),etag:file.etag};
    },
    async put(name,value,etag){
      const iv=crypto.getRandomValues(new Uint8Array(12));
      const data=await crypto.subtle.encrypt(params(name,iv),key,enc.encode(JSON.stringify(value)));
      return env.BUCKET.put(name,new Uint8Array([...iv,...new Uint8Array(data)]),
        {onlyIf:etag?{etagMatches:etag}:{etagDoesNotMatch:'*'}});
    },
    async change(name,fn) {
      for(let i=0;i<5;i++){
        const {value,etag}=await this.get(name);
        const next=fn(value);
        if(next===undefined)return;
        if(await this.put(name,next,etag))return next;
      }
      throw Error('busy');
    }
  };
}

const common={'cache-control':'no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff','x-frame-options':'DENY'};
export const json=(data,status=200)=>Response.json(data,{status,headers:common});
const tokenURL='https://bots.qq.com/app/getAppAccessToken';
const clientHeaders={'Content-Type':'application/json','User-Agent':'WarmthQQBot/1.0'};
async function qqToken(payload) {
  let response;
  try{
    response=await fetch(tokenURL,{method:'POST',headers:clientHeaders,redirect:'manual',body:JSON.stringify(payload),signal:AbortSignal.timeout(10000)});
  }catch(e){
    const detail=['redirect','timeout','fetch','ssl','dns','denied','forbidden','blocked','internal','tls','disconnected','connection','network','certificate'].find(k=>String(e.message).toLowerCase().includes(k));
    return {reason:e.name==='TimeoutError'||e.name==='AbortError'?'timeout':'network',detail:detail||'other'};
  }
  const status=response.status;
  if(status>=300&&status<400)return {reason:'redirect',status};
  let data;
  try{data=await response.json()}catch{return {status,reason:'nonjson'}}
  if(response.ok&&typeof data?.access_token==='string'&&data.access_token)return {token:data.access_token,ttl:Math.max(0,Number(data.expires_in)-90)*1000};
  const code=/^-?\d{1,10}$/.test(data?.code)?String(data.code):'';
  const message=String(data?.message||data?.msg||data?.error_description||'');
  const reason=status===429||/频繁|rate limit/i.test(message)?'limit':
    /白名单|白名單|\bip\b/i.test(message)?'ip':
    /secret|app.?id|密钥|凭证|憑證|credential/i.test(message)?'credentials':
    status>=500?'upstream':'rejected';
  return {reason,status,code};
}
function diagnostic(info) {
  const errors={
    redirect:'QQ 驗證服務回傳重新導向，已停止傳送憑證。',
    network:'伺服器連不到 QQ 驗證服務，無法判斷金鑰是否正確。',
    timeout:'QQ 驗證連線逾時，尚未核實金鑰。請稍後再試。',
    nonjson:'驗證服務未回傳 QQ 格式的資料，請勿反覆重置金鑰。',
    limit:'QQ 暫時限制請求次數，請稍後再試。',
    ip:'QQ 回報來源 IP 或白名單限制。請核對平台的伺服器設定。',
    credentials:'QQ 未接受這組憑證。請從同一張機器人卡片複製完整 AppID 和最新 AppSecret。不要使用畫面上有省略號的文字。',
    upstream:'QQ 驗證服務暫時不可用。',
    rejected:'QQ 未核發存取權杖，請保留錯誤碼以便查詢。'
  };
  return [errors[info?.reason]||errors.network,info?.status?'HTTP '+info.status:'',info?.code?'QQ '+info.code:''].filter(Boolean).join(' · ');
}
let probe;
async function probeQQ(){
  if(!probe||probe.until<Date.now()){
    const {reason,status,code,detail}=await qqToken({});
    probe={until:Date.now()+300000,info:{reason,status,code,detail}};
  }
  return json(probe.info);
}
let session;
export async function access(cfg,force=false) {
  if(!force&&session&&session.hook===cfg.hook&&Date.now()<session.until)return session.token;
  const result=await qqToken({appId:cfg.app,clientSecret:cfg.secret});
  if(!result.token)throw Object.assign(Error('qq'),{diagnosis:result});
  session={hook:cfg.hook,token:result.token,until:Date.now()+result.ttl};
  return result.token;
}
export async function signature(secret, text) {
  const seed=enc.encode(secret.repeat(Math.ceil(32/secret.length)).slice(0,32));
  const der=Uint8Array.from([...fromHex('302e020100300506032b657004220420'),...seed]);
  const key=await crypto.subtle.importKey('pkcs8',der,'Ed25519',false,['sign']);
  return hex(await crypto.subtle.sign('Ed25519',key,enc.encode(text)));
}
// Upgrade the already bound private bot. Fresh bindings must explicitly opt in.
export const linkEnabled=(env,cfg)=>!!(env.QQ_WAKE_DIGEST&&cfg&&(cfg.background??!cfg.verified));
export const linkKey=async cfg=>'link/'+await hash(cfg.hook);
async function linkStatus(cfg,store,env){
  if(!cfg||!env.QQ_WAKE_DIGEST)return;
  if(!linkEnabled(env,cfg))return {enabled:false};
  const {value:s}=await store.get(await linkKey(cfg));
  const now=Date.now();
  return {enabled:true,online:!!(s?.ready&&s.until>now&&now-s.seen<45000),
    intents:s?.intents,lastWake:s?.wake,lastReady:s?.lastReady,lastAck:s?.ack,error:s?.error};
}
async function manageAccount(req,store,origin,roles,env) {
  const {value:old,etag}=await store.get('account');
  let cfg=old, issued;
  if(req.method==='POST'){
    if(req.headers.get('origin')!==origin||req.headers.get('content-type')!=='application/json')return json({},403);
    const data=await req.json();
    if(data.remove){cfg=null;session=null}
    else if(data.groupMode!==undefined){
      if(!cfg||!groupModes.includes(data.groupMode))return json({error:'請選擇群聊方式。'},400);
      cfg={...cfg,groupMode:data.groupMode};
      if(typeof data.cards==='boolean')cfg.cards=data.cards;
      if(typeof data.welcome==='boolean')cfg.welcome=data.welcome;
    }
    else if(data.deskTag!==undefined){
      if(!cfg||typeof data.deskTag!=='string'||!/^[0-9a-f]{10}$/.test(data.deskTag))return json({},400);
      const registry='groups/'+await hash(cfg.hook);
      const rows=(await store.get(registry)).value;
      const group=rows?.find(r=>r.tag===data.deskTag&&r.received)?.group;
      if(!group)return json({error:'請先在目標群內輸入 /狀態。'},404);
      const key='space/'+await hash(JSON.stringify([cfg.app,'group',group]));
      let space=(await store.get(key)).value;
      if(data.desk!==undefined){
        const desk=deskConfig(data.desk);
        if(!desk)return json({error:'請確認圖片網址、接待名字、主題和 1 至 6 個按鈕。'},400);
        const updated=await store.change(key,s=>{
          if(!s||JSON.stringify(deskFor(s))!==JSON.stringify(data.original))return;
          s.reception=desk;
          if(!desk.enabled)delete s.angelQueue;
          return s;
        });
        if(!updated)return json({error:'本群設定已變動，請重新讀取。'},409);
        space=updated;
        await store.change(registry,list=>{
          const row=list?.find(r=>r.group===group);
          if(row){row.incoming=desk.enabled;return list}
        });
      }
      return json({desk:deskFor(space),delivery:space?.angelDelivery,labels:buttonIndex,themes:angelThemes.map(([id,name])=>[id,name])});
    }
    else if(data.topicTag!==undefined){
      if(!cfg||typeof data.topics!=='boolean'||!/^[0-9a-f]{10}$/.test(data.topicTag))return json({},400);
      const changed=await store.change('groups/'+await hash(cfg.hook),rows=>{
        const row=rows?.find(r=>r.tag===data.topicTag);
        if(!row||data.topics&&(row.blocked||!row.received||!linkEnabled(env,cfg)||groupMode(cfg)==='off'))return;
        row.topics=data.topics;
        if(row.topics)row.next=nextTopic(Date.now());
        return rows;
      });
      if(!changed)return json({error:'無法啟用，請確認雲端連線、群聊與 QQ 主動訊息權限。'},409);
      return manageAccount(new Request(req.url),store,origin,roles,env);
    }
    else if(typeof data.background==='boolean'){
      if(!env.QQ_WAKE_DIGEST||!cfg)return json({error:'雲端連線尚未就緒。'},409);
      cfg={...cfg,background:data.background};
    }
    else if(data.token){
      if(!cfg?.app)return json({error:'請先綁定 QQ。'},400);
      cfg={...cfg};
      if(data.token==='create'){
        issued='wqq_'+randomId()+randomId();
        cfg.bearer=await hash(issued);
      }else delete cfg.bearer;
    }
    else {
      if(data.settings&&old){data.secret=old.secret;data.app=old.app}
      if(typeof data.app!=='string'||!/^\d{5,24}$/.test(data.app)||typeof data.secret!=='string'||!/^[A-Za-z0-9_+./=-]{8,256}$/.test(data.secret))return json({error:'請檢查 AppID 與 AppSecret 的格式。'},400);
      const same=old?.app===data.app;
      cfg=same&&old.secret===data.secret?{...old}:{app:data.app,secret:data.secret,hook:randomId(),background:same&&linkEnabled(env,old),groupMode:same?groupMode(old):'natural'};
      if(data.role&&!roles.some(r=>r.id===data.role))return json({error:'請重新選擇角色。'},400);
      cfg.role=data.role||'';cfg.sync=data.sync===true;cfg.memory=data.memory===true;cfg.images=data.images===true;
      if(!cfg.sync)delete cfg.inbox;
      else cfg.inbox??=randomId();
      try{await access(cfg,true)}catch(err){return json({error:diagnostic(err.diagnosis)},422)}
    }
    if(!await store.put('account',cfg,etag))return json({error:'設定已更新，請重新整理。'},409);
    if(old&&linkEnabled(env,old)&&(old.hook!==cfg?.hook||!linkEnabled(env,cfg))){
      await store.change(await linkKey(old),()=>null);
    }
    if(old&&old.hook!==cfg?.hook)await store.change('groups/'+await hash(old.hook),()=>[]);
    if(old?.inbox&&old.inbox!==cfg?.inbox)await store.change('inbox/'+old.inbox,()=>[]);
  }
  const delivery=cfg?(await store.get('delivery/'+await hash(cfg.hook))).value:null;
  const channel=cfg?await hash(cfg.hook):null;
  const groupDelivery=cfg?(await store.get('groupDelivery/'+channel)).value:null;
  const rows=cfg?(await store.get('groups/'+channel)).value||[]:[];
  const groupsSeen=rows.map(({tag,received,topics,blocked,regular,plain,incoming})=>({tag,received,topics,blocked,regular,plain,incoming}));
  return json(cfg?{groupDelivery,groupsSeen,cards:cfg.cards!==false,welcome:cfg.welcome===true,groupMode:groupMode(cfg),chat:!!env.QQ_CHAT_SIGNING_KEY,link:await linkStatus(cfg,store,env),delivery,app:cfg.app,role:cfg.role,sync:cfg.sync,memory:cfg.memory,images:cfg.images,token:issued,hasToken:!!cfg.bearer,callback:origin+'/qq/'+cfg.hook,verified:cfg.verified,received:cfg.received}:{});
}

export function handler(html,onEvent,web=()=>json({},404),roles=[],online=null,background=null) {
  return {async fetch(req,env,ctx){
    const {pathname:path,origin}=new URL(req.url);
    try{
      if(path==='/'||path==='/admin')return new Response(html,{headers:{...common,'content-type':'text/html;charset=utf-8',
        'content-security-policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'"}});
      if(path==='/health/qq'&&req.method==='GET')return await probeQQ();
      if(path==='/health')return json({service:'warmth-qq',ready:Boolean(env.BUCKET&&env.WRAP_KEY&&env.SITE_OWNER_EMAIL)});
      if(path==='/internal/qq-link'&&background){
        if(req.method!=='POST')return json({},405);
        const key=req.headers.get('x-qq-wake')||'';
        if(!/^[0-9a-f]{64}$/.test(key)||!env.QQ_WAKE_DIGEST||await hash(key)!==env.QQ_WAKE_DIGEST)return json({},401);
        return await background(await vault(env),onEvent,env,ctx);
      }
      if(path==='/admin/api'||path==='/admin/online'){
        if(!req.headers.get('oai-authenticated-user-id'))return json({},401);
        const email=req.headers.get('oai-authenticated-user-email');
        if(!email||email.toLowerCase()!==env.SITE_OWNER_EMAIL?.toLowerCase())return json({},403);
        if(path==='/admin/online'){
          if(!online||req.method!=='POST'||req.headers.get('origin')!==origin||req.headers.get('content-type')!=='application/json')return json({},403);
          return await online(await vault(env),onEvent,env,ctx);
        }
        if(!['GET','POST'].includes(req.method))return json({},405);
        return await manageAccount(req,await vault(env),origin,roles,env);
      }
      if(path.startsWith('/app/')||path==='/api/qq/mcp')return await web(req,env,ctx);
      if(req.method!=='POST'||!/^\/qq\/[a-f0-9]{36}$/.test(path))return json({},404);
      const store=await vault(env), {value:cfg,etag}=await store.get('account');
      if(!cfg||path!=='/qq/'+cfg.hook)return json({},404);
      const raw=await req.text();
      if(raw.length>131072)return json({},413);
      const event=JSON.parse(raw);
      if(event.op===13){
        const {event_ts,plain_token}=event.d||{};
        if(!/^\d{9,13}$/.test(event_ts)||typeof plain_token!=='string'||!/^[A-Za-z0-9_+./=-]{1,256}$/.test(plain_token))return json({},400);
        const proof=await signature(cfg.secret,event_ts+plain_token);
        ctx.waitUntil(store.put('account',{...cfg,verified:true},etag));
        return json({plain_token,signature:proof});
      }
      const time=req.headers.get('x-signature-timestamp'), sig=req.headers.get('x-signature-ed25519');
      if(!/^\d{10}$/.test(time)||Math.abs(Date.now()/1000-Number(time))>300||!sig||!/^[\da-f]{128}$/i.test(sig))return json({},401);
      // Ed25519 signatures are deterministic for QQ's seed and exact timestamp + body.
      const expected=await signature(cfg.secret,time+raw);
      let diff=0;
      for(let i=0;i<128;i++)diff|=expected.charCodeAt(i)^sig.toLowerCase().charCodeAt(i);
      if(diff)return json({},401);
      if(event.op===0&&isQQEvent(event.t)){
        if(!cfg.received||Date.now()-cfg.received>60000)ctx.waitUntil(store.put('account',{...cfg,received:Date.now()},etag));
        ctx.waitUntil(onEvent({event,cfg,store,env,ctx}));
      }
      return json({op:12,d:0});
    }catch{return json({error:'服務暫時不可用，請稍後重試。'},503)}
  }};
}

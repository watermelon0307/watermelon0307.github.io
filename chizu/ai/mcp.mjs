// 芝芝和餘溫的萬物互聯共用服務、憑證庫與權限。此處的單項停用只會再收窄可用範圍。
import { signal, effect, untracked } from '../core/lib.mjs';
import { tools as registry, defineTool, regSig, protectLogs } from '../core/registry.mjs';
import { settings } from '../core/settings.mjs';
import { config } from '../core/account.mjs';
import { loadScript } from '../core/ui/hooks.mjs';
import { localOnly } from './providers.mjs';
import { canTest,endpoint,toolKey,namesFor,schemaFor } from './mcp-policy.mjs';

const OS=new URL('../../os/',import.meta.url),DISABLED='mcp.disabled',RESTORE='mcp.restore';
let W=null,boot;
const pending=new Map();
export const mcpSig=signal({state:'idle',servers:[],tools:0,error:''});
export const restoreOn=()=>settings.get(RESTORE,false)===true;
export const setRestore=on=>settings.set(RESTORE,!!on);
const off=()=>new Set([].concat(settings.peek(DISABLED,[])));
export const enabled=(id,name)=>!off().has(toolKey(id,name));
const host=url=>{try{return new URL(url).origin;}catch{return '';}};
const byId=(id,list=mcpSig.peek().servers)=>list.find(s=>s.id===id);
const abort=(id,name)=>{
  for(const [ctl,k] of pending)if((!id||id===k.id)&&(!name||name===k.name))ctl.abort();
};

const offline = () => globalThis.navigator?.onLine === false;
function unavailable(){
  if(offline())return '目前離線，MCP 工具已暫停。';
  if(localOnly())return '純本機模式已暫停 MCP 連線。';
  if(W?.stopped?.())return '餘溫已停止 MCP，或帳號已切換。';
  return '';
}
const allowNetwork=()=>{const reason=unavailable();if(reason)throw Error(reason);};
export function switchTool(id,name,on){
  if(!byId(id)?.tools.some(t=>t.name===name))throw Error('請先重新整理這台服務。');
  const set=off(),key=toolKey(id,name);
  if(on)set.delete(key);else{set.add(key);abort(id,name);}
  settings.set(DISABLED,[...set]);
}

async function initialize(){
  mcpSig.value={...mcpSig.peek(),state:'loading',error:''};
  try{
    await config();
    if(!window.WMCPVault)await loadScript(new URL('mcp-vault.js',OS).href);
    await window.WMCPVault?.ready;
    if(!window.WMCP)await loadScript(new URL('mcp.js',OS).href);
    if(!window.WMCP)throw Error();
    W=window.WMCP;
    effect(()=>{localOnly();settings.get(DISABLED);untracked(syncTools);});
    window.addEventListener('focus',syncTools);
    window.addEventListener('offline',syncTools);
    window.addEventListener('online',syncTools);
    window.addEventListener('storage',e=>{if(!e.key||/warmth\.connect\.(servers|perms)|mcp-stopped|yowen_(supabase_auth|session)/.test(e.key))syncTools();});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncTools();});
    return W;
  }catch{
    W=null;
    const error='無法載入 MCP 用戶端，請檢查裝置與連線。';
    mcpSig.value={state:'error',servers:[],tools:0,error};
    throw Error(error);
  }
}
export async function mcp(){
  if(W)return W;
  if(offline())throw Error(unavailable());
  boot??=initialize().finally(()=>{boot=null;});
  return boot;
}

function info(s,disabled){
  const origin=host(s.url),err=s.locked?'請回到原帳號解鎖':s.err?'服務需要重新連接':'';
  const tools=(s.tools||[]).map(t=>{
    const perm=W.PERMS.find(x=>x.k===t.need),reason=unavailable()||err||(!s.on?'服務已關閉':W.userOnly(t)?'僅限本人在萬物互聯操作':!W.gate(t.need).ok?'餘溫未開放這項權限':'');
    return {name:t.name,title:t.title||t.name,desc:t.desc||'',need:t.need,schema:schemaFor(t),label:perm?.n||'未知權限',
      disabled:disabled.has(toolKey(s.id,t.name)),reason,confirm:!!(W.ALWAYS[t.need]||W.role.sensitive(t)),
      testable:canTest(t)&&!W.role.sensitive(t)};
  });
  return {id:s.id,name:s.name||origin||'MCP',url:origin,on:s.on,locked:s.locked,err,tools,connectionId:s.connectionId,via:s.via};
}

export function syncTools(){
  if(!W)return;
  const disabled=off(),servers=W.servers().map(s=>info(s,disabled));
  const permits=new Map();
  for(const s of servers)for(const t of s.tools)if(!t.reason&&!t.disabled)permits.set(toolKey(s.id,t.name),{s,t});
  for(const [c,k] of pending)if(!permits.has(toolKey(k.id,k.name)))c.abort();
  for(const [k,t] of registry)if(t.mcp)registry.delete(k);
  const list=W.tools(),names=namesFor(list);
  list.forEach((row,i)=>{
    const match=permits.get(toolKey(row.sid,row.name));
    if(!match)return;
    const {s,t}=match;
    defineTool({
      name:names[i],title:`${s.name}：${t.title}`,desc:`[${s.name}] ${t.desc||t.title}`.slice(0,900),
      perm:'external',mcp:{sid:s.id,name:t.name,need:t.need},always:t.confirm,params:t.schema,
      preview:args=>[`將連到 ${s.url||s.name}。`,W.actionWarning(t),JSON.stringify(args,null,2)].join('\n\n'),
      async run(args,ctx){
        const r=await runConnected(s.id,t.name,args,{signal:ctx.signal,server:s});
        return {message:'已完成',data:r.structured??r.text,external:true};
      }
    });
  });
  regSig.value=regSig.peek()+1;
  mcpSig.value={state:'ready',servers,tools:permits.size,error:'',reason:unavailable()};
  protectLogs();
}

export async function runConnected(id,name,args,{signal,server,test=false}={}){
  const w=await mcp();
  allowNetwork();
  const prev=server||byId(id),srv=w.server(id);
  const current=srv&&info(srv,off()),t=current?.tools.find(t=>t.name===name);
  const old=prev?.tools.find(t=>t.name===name);
  if(!prev||!current||!old||!t||current.url!==prev.url||current.connectionId!==prev.connectionId||
    old.need!==t.need||JSON.stringify(old.schema)!==JSON.stringify(t.schema))throw Error('工具已變更，請重新檢查並確認。');
  if(t.disabled||t.reason||(test&&!t.testable))throw Error(t.reason||'目前不允許這項工具操作。');
  const ctl=new AbortController(),cancel=()=>ctl.abort();
  if(signal?.aborted)throw new DOMException('已停止','AbortError');
  signal?.addEventListener('abort',cancel,{once:true});
  pending.set(ctl,{id,name});
  try{
    const r=await w.run(id,name,args,{confirmed:true,signal:ctl.signal});
    if(ctl.signal.aborted||!enabled(id,name)||unavailable())throw new DOMException('已停止','AbortError');
    if(!r?.ok)throw Error();
    return r;
  }catch(e){
    if(ctl.signal.aborted||e.name==='AbortError')throw new DOMException('已停止','AbortError');
    throw Error('服務沒有完成請求，請檢查連線、權限和參數。');
  }finally{pending.delete(ctl);signal?.removeEventListener('abort',cancel);}
}

export function outcomes(id){
  if(!W)return [];
  const list=W.logs();
  return (Array.isArray(list)?list:[]).filter(r=>r?.sid===id&&r.tool).slice(0,30)
    .map(r=>({at:r.at,tool:r.tool,ok:r.ok,kind:r.kind}));
}

export async function refreshServer(server,{signal}={}){
  const w=await mcp();
  allowNetwork();
  const existing=server.id?w.server(server.id):server;
  if(!existing||existing.locked)throw Error('請先解鎖服務。');
  const srv={...existing};
  try{
    await w.connect(srv,{signal});
    allowNetwork();
    await w.list(srv,{signal});
    allowNetwork();
    if(signal?.aborted)throw Error();
    srv.err='';await w.saveSecure(srv);
  }catch{throw Error('服務連線失敗。請確認網址、權杖與瀏覽器跨來源權限。');}
  syncTools();return byId(srv.id);
}
export async function addServer({name,url,auth='',authType=auth?'bearer':'none',via='direct'},opts){
  const u=endpoint(url);
  return refreshServer({name:name||u.hostname,url:u.href,auth,authType,via,transport:'http',protocol:'auto',on:true},opts);
}
export async function toggleServer(id,on){
  const w=await mcp(),s=w.server(id);
  if(!s)return;
  if(!on)abort(id);
  if(!w.putServer({...s,on}))throw Error('無法儲存服務狀態。');
  syncTools();
}
export async function dropServer(id){
  const w=await mcp();
  abort(id);
  if(!await w.delServer(id))throw Error('無法移除服務。');
  syncTools();
}

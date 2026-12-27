// 個人資料只在使用者開啟的選取器內可用。權限只給當次操作，不註冊成模型或流程可用的工具。
import { signIn } from './oauth.mjs';
import { oneTimeBearer } from '../core/secrets.mjs';
import { localOnly } from '../ai/providers.mjs';
import { me } from '../core/account.mjs';

const expired=()=>Error('已結束連線，請重新授權。');
function ensure(scope,provider,token){
  // OAuth 2.0 回應可以略過相同的 scope。部分 Microsoft 登入只回傳最後一節。
  if(!token?.access||Date.parse(token.expiresAt)<=Date.now())throw expired();
  if(!token.scope)return;
  const got=token.scope.split(/\s+/);
  if(!scope.every(s=>got.includes(s)||provider==='microsoft'&&got.includes(s.split('/').pop())))
    throw Error('尚未允許所需的唯讀權限。');
}
export async function readOnce(spec,clientId,controller,allowed=()=>true){
  const {provider,scope,host,path}=spec;
  const {signal}=controller,owner=me.peek(),check=()=>{
    if(signal.aborted||localOnly()||!allowed()||me.peek()!==owner)throw expired();
  };
  check();
  if(!/^[a-z0-9._-]{3,240}$/i.test(clientId))throw Error('請核對公開的 Client ID，請勿填入密鑰。');
  if(!window.isSecureContext||!('BroadcastChannel' in window))throw Error('請使用支援登入視窗的 HTTPS 瀏覽器，或直接匯入檔案。');
  const token=await signIn(provider,{clientId,scopes:scope,once:true,signal});
  check();
  ensure(scope,provider,token);
  const expires=Math.min(Date.now()+5*60000,Date.parse(token.expiresAt));
  const bearer=oneTimeBearer(host,token.access,signal,expires);
  token.access='';token.refresh='';
  const read=async(suffix='',params={},options={})=>{
    check();
    const url=new URL(path+suffix,'https://'+host);
    if(url.hostname!==host||url.port||url.protocol!=='https:'||!url.pathname.startsWith(path))throw Error('來源不符。');
    for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
    const ac=new AbortController(),stop=()=>ac.abort(),timer=setTimeout(stop,25000);
    signal.addEventListener('abort',stop,{once:true});
    const limit=options.limit??5000000;
    try{
      const headers={Authorization:bearer(url)};
      if(options.prefer)headers.Prefer=options.prefer;
      const request={signal:ac.signal,headers,credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer'};
      if(options.post&&provider==='dropbox'){
        request.method='POST';headers['Content-Type']='application/json';
        request.body=JSON.stringify(options.post);
      }
      const r=await fetch(url.href,request);
      check();
      if(r.status===401||r.status===403)throw Error('服務未授權讀取，請確認 API 已啟用並重新登入。');
      if(r.status===429)throw Error('服務暫時限制請求，請稍後再試。');
      if(!r.ok)throw Error('無法讀取，請確認帳戶與權限。');
      const raw=await limitedBody(r,limit);
      check();
      if(options.raw)return raw;
      try{return JSON.parse(await raw.text());}catch{throw Error('服務回應格式無法辨識。');}
    }catch(e){
      if(e instanceof TypeError||e.name==='AbortError')throw Error('連線中斷，請重新嘗試或直接匯入檔案。');
      throw e;
    }finally{clearTimeout(timer);signal.removeEventListener('abort',stop);}
  };
  return read;
}
export async function limitedBody(response,max){
  const tooLarge=()=>Error('內容過大，請改為匯入檔案或貼上摘錄。');
  if(Number(response.headers.get('content-length'))>max){
    response.body?.cancel().catch(()=>{});throw tooLarge();
  }
  const reader=response.body?.getReader();
  if(!reader){
    const blob=await response.blob();
    if(blob.size>max)throw tooLarge();
    return blob;
  }
  let size=0;
  const chunks=[];
  for(;;){
    const packet=await reader.read();
    if(packet.done)break;
    size+=packet.value.byteLength;
    if(size>max){reader.cancel().catch(()=>{});throw tooLarge();}
    chunks.push(packet.value);
  }
  return new Blob(chunks,{type:(response.headers.get('content-type')||'').split(';')[0]});
}

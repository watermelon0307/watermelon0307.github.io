// Signed, text-only channel for the hosted QQ gateway. This function never accepts
// an upstream URL, model override, API key or billing identity from a caller.
const verificationKey = 'e928f3432a83065d1d77133f3f0a1c346fb36845b54623e219a270e5401fabe2';
const encode = new TextEncoder();
const unhex = (s: string) => Uint8Array.from(s.match(/../g)!, x => parseInt(x,16));
type Env = {get(k:string):string|undefined};
const reply = (data:object,status=200) => Response.json(data,{status,headers:{'cache-control':'no-store'}});

export function makeChat(env: Env, http: typeof fetch=fetch) {
  const get=(name:string)=>(env.get(name)||'').trim();
  const key=get('QQ_GATEWAY_PUBLIC_KEY')||verificationKey;
  const admin=get('SUPABASE_SERVICE_ROLE_KEY'),dbUrl=get('SUPABASE_URL');
  const modelKey=get('WARMTH_LLM_KEY');
  const ready=!!(admin&&dbUrl&&modelKey&&/^[a-f0-9]{64}$/.test(key));
  async function db(path:string, body?:object){
    const r=await http(dbUrl+'/rest/v1/'+path,{method:body?'POST':'GET',
      headers:{apikey:admin,authorization:'Bearer '+admin,'content-type':'application/json'},
      body:body&&JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(3800)});
    if(!r.ok)throw Error('database');
    return await r.json();
  }
  return async (req:Request):Promise<Response>=>{
    const failure=(error:string,status=503)=>reply({error},status);
    if(req.method==='GET')return reply({service:'qq-chat',ready});
    if(req.method!=='POST')return failure('method',405);
    if(!ready)return failure('unavailable');
    const signature=req.headers.get('x-qq-signature')||'';
    const stamp=req.headers.get('x-qq-time')||'';
    if(!/^[a-f0-9]{128}$/.test(signature)||!/^\d{13}$/.test(stamp)||Math.abs(Date.now()-Number(stamp))>600000)
      return failure('signature',401);
    if(Number(req.headers.get('content-length'))>48000)return failure('size',413);
    const raw=await req.text();
    if(encode.encode(raw).length>48000)return failure('size',413);
    const pub=await crypto.subtle.importKey('raw',unhex(key),'Ed25519',false,['verify']);
    const valid=await crypto.subtle.verify('Ed25519',pub,unhex(signature),encode.encode('qq-chat/v1\n'+stamp+'\n'+raw));
    if(!valid)return failure('signature',401);
    let task;
    try{task=JSON.parse(raw)}catch{return failure('payload',400)}
    if(!/^[0-9a-f]{64}$/.test(task?.id)||!Array.isArray(task.messages)||task.messages.length<2||
      task.messages.length>8||task.messages[0]?.role!=='system'||task.messages.at(-1)?.role!=='user'||
      task.messages.some((m:{role:string;content:string},i:number)=>!m||typeof m.content!=='string'||m.content.length>8000||
        (i>0&&!['user','assistant'].includes(m.role))))return failure('payload',400);
    // Follow the same primary configuration order as the official Warmth LLM service.
    // Only the operator's server configuration can set the destination.
    let url;
    try{
      const base=(get('WARMTH_LLM_BASE')||'https://api.sublyx.org/v1').replace(/\/+$/,'').replace(/\/chat\/completions$/,'');
      url=new URL(base+'/chat/completions');
      if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)throw Error();
    }catch{return failure('config')}
    let model;
    try{
      const settings=await db('warmth_config?key=eq.llm&select=value');
      const primary=settings?.[0]?.value?.basic;
      model=typeof primary==='string'&&/^[A-Za-z0-9._:/@+-]{1,100}$/.test(primary.trim())?
        primary.trim():get('WARMTH_MODEL_BASIC')||'gemini-3.8-flash';
      const slot=await db('rpc/warmth_qq_ai_slot',{p_id:task.id});
      if(slot==='limit')return failure('daily_limit',429);
      if(slot==='duplicate')return failure('duplicate',409);
      if(slot!=='reserved')return failure('quota_service');
    }catch{return failure('quota_service')}
    // Exactly one upstream attempt per reservation. No retry after an ambiguous timeout.
    try{
      const effort=get('WARMTH_REASONING')||'low';
      const messages=task.messages.map(({role,content}:{role:string;content:string})=>({role,content}));
      const res=await http(url.href,{method:'POST',redirect:'error',signal:AbortSignal.timeout(19000),
        headers:{'Content-Type':'application/json',Authorization:'Bearer '+modelKey},
        body:JSON.stringify({model,messages,stream:false,max_tokens:2048,
          ...(['off','none'].includes(effort)?{}:{reasoning_effort:effort})})});
      if(!res.ok){
        await res.body?.cancel();
        return failure(res.status===429?'busy':res.status===404?'model_missing':
          [401,403].includes(res.status)?'model_auth':'upstream',502);
      }
      const content=(await res.json())?.choices?.[0]?.message?.content;
      if(typeof content!=='string'||!content.trim())return failure('empty',502);
      return reply({text:content.trim().slice(0,1600)});
    }catch{return failure('network',502)}
  };
}

if(typeof Deno!=='undefined')Deno.serve(makeChat({get:(k:string)=>Deno.env.get(k)}));

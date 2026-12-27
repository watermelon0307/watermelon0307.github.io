import {check} from '../core/schema.mjs';

const shape=o=>o&&typeof o==='object'&&!Array.isArray(o);
export function endpoint(value){
  let url;
  try{url=new URL(String(value).trim());}catch{throw Error('請輸入完整的 MCP 服務網址。');}
  const loop=/^(localhost|127(\.\d+){3}|\[::1\])$/.test(url.hostname);
  if(url.protocol!=='https:'&&!(url.protocol==='http:'&&loop))throw Error('請使用 HTTPS。本機服務也可使用 HTTP。');
  if(url.username||url.password||url.hash||url.search)throw Error('請使用不含參數或帳密的網址，權杖請填在專用欄。');
  return url;
}

export const toolKey=(sid,name)=>JSON.stringify([String(sid),String(name)]);
export const schemaFor=t=>shape(t?.schema)&&t.schema.type==='object'?t.schema:{type:'object',properties:{}};

// 避免兩個工具因清除非英數字元或截短名稱，共用同一筆許可。
export function namesFor(list){
  const seen=new Set(),chars=s=>String(s).replace(/[^A-Za-z0-9_-]/g,'_');
  return list.map(t=>{
    const key=toolKey(t.sid,t.name),prefix='mcp_'+chars(t.sid).slice(0,12)+'_'+chars(t.name);
    let tag=0;
    for(const c of key)tag=(Math.imul(tag,31)+c.codePointAt(0))>>>0;
    const suffix='_'+tag.toString(36);
    let name=prefix.slice(0,64-suffix.length)+suffix,i=1;
    while(seen.has(name)){
      const tail=suffix+'_'+i++;
      name=prefix.slice(0,64-tail.length)+tail;
    }
    seen.add(name);
    return name;
  });
}

const secret=/^(?:api[_-]?key|password|access[_-]?token|refresh[_-]?token|authorization|bearer|private[_-]?key|cookie|secret)$/i;
function inspect(v,s,depth=0){
  if(depth>14)throw Error('參數層次太多。');
  if(Array.isArray(v)){v.forEach(item=>inspect(item,s?.items,depth+1));return;}
  if(!shape(v))return;
  for(const key of Object.keys(v)){
    if(['__proto__','prototype','constructor'].includes(key))throw Error('請移除不支援的參數。');
    if(secret.test(key))throw Error('請透過連線設定保存憑證，請勿填在測試參數中。');
    if(s?.additionalProperties===false&&!Object.hasOwn(s.properties||{},key))throw Error('不支援「'+key+'」參數。');
    inspect(v[key],s?.properties?.[key],depth+1);
  }
}
export function parseTest(t,raw){
  if(typeof raw!=='string'||raw.length>16000)throw Error('參數最多 16,000 字。');
  let obj;
  try{obj=JSON.parse(raw);}catch{throw Error('JSON 格式錯誤，請檢查引號和逗號。');}
  if(!shape(obj))throw Error('請輸入 JSON 物件。');
  const schema=schemaFor(t);
  inspect(obj,schema);
  let result;
  try{result=check(schema,obj);}catch{throw Error('請檢查服務提供的欄位格式。');}
  if(result.errors.length)throw Error(result.errors.slice(0,3).join('。'));
  inspect(result.value,schema);
  return result.value;
}
export const canTest=t=>['read','search'].includes(t?.need);
export function testOutput(r){
  const data=r?.structured??r?.text??'';
  const result=(typeof data==='string'?data:JSON.stringify(data,(k,v)=>secret.test(k)?'••••':v,2))
    .replace(/\bBearer +[^ \r\n]+/gi,'Bearer ••••');
  return result.length>12000?result.slice(0,12000)+'\n…僅顯示前 12,000 字':result;
}

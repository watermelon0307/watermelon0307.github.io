import {me} from '../../core/account.mjs';
import {effect} from '../../core/lib.mjs';
import {connection} from '../connections.mjs';
import {defineService} from '../registry.mjs';
import {checkUrl} from '../http.mjs';
import {fail} from '../errors.mjs';
import {localOnly} from '../../ai/providers.mjs';
import {sources,locationOf,sourceRequest,sourceResult} from '../project-source.mjs';

function setup(def,raw){
  const target=locationOf(def.id,raw.target);
  if(def.id!=='notion'||!raw.gateway)return {target};
  const u=checkUrl(raw.gateway);
  if(u.protocol!=='https:'||u.search||u.hash)throw fail('setup','轉接只能使用自己的 HTTPS 網址，請移除參數。');
  return {target,gateway:u.href};
}

function register(def){
  const {id,name,host,icon,desc}=def,notion=id==='notion';
  const fields=[
    {id:'target',label:def.label,type:'text',required:id!=='todoist',placeholder:def.example},
    {id:'token',label:'存取權杖',type:'secret',secret:true,required:true,hint:'用於 '+host+'，加密儲存在此裝置。'}
  ];
  if(notion)fields.push(
    {id:'gateway',label:'自己的轉接網址',type:'url',placeholder:'選填，預設直連',hint:'如使用轉接，Notion 權杖和內容會經過這台主機。只填入你信任並管理的轉接。'},
    {id:'pass',label:'轉接通關密語',type:'secret',secret:true,required:true,when:values=>!!values.gateway});
  async function read(c,p,{signal}={}){
    const owner=me.peek();
    const allowed=()=>{
      const live=c.id==='draft'?c:connection(c.id);
      return live?.allow?.includes('read')&&live.revision===c.revision&&owner===me.value&&!localOnly();
    };
    const ctl=new AbortController(),cancel=()=>ctl.abort();
    const guard=()=>{
      if(!allowed())throw fail('denied','請先確認連線和讀取權限，並關閉純本機模式。');
      if(signal?.aborted||ctl.signal.aborted)throw fail('cancelled','已取消讀取。');
    };
    guard();
    const {target,gateway}=setup(def,c.config),request=sourceRequest(id,target,p);
    const {url,headers}=request,token=await c.secret('token',url);
    if(!token)throw fail('auth','需要有效的存取權杖。');
    if(id==='figma')headers['X-Figma-Token']=token;
    else if(id==='gitlab')headers['PRIVATE-TOKEN']=token;
    else headers.Authorization='Bearer '+token;
    let destination=url,query=request.query;
    if(gateway){
      const targetURL=new URL(url);
      for(const [k,v] of Object.entries(query))if(v!=null)targetURL.searchParams.set(k,String(v));
      destination=gateway;query={to:targetURL.href};
      headers['X-Relay-Key']=await c.secret('pass',destination);
    }
    guard();
    const stop=effect(()=>{if(!allowed())cancel();});
    signal?.addEventListener('abort',cancel,{once:true});
    try{
      const {data}=await c.fetch(destination,{method:'GET',headers,query,signal:ctl.signal,as:'json',redirect:'error',relay:false,timeout:20});
      guard();
      return sourceResult(request,data);
    }catch(e){
      guard();
      if(['auth','denied','forbidden','expired'].includes(e.code))throw fail('auth','請核對 '+name+' 的讀取權限。');
      if(e.code==='cors')throw fail('cors',name+' 未允許目前網站直連。'+(notion?'可設定自己的轉接，或改用匯出檔。':'請改用匯出檔。'));
      if(e.code==='rate')throw fail('rate',name+' 已達用量上限，請稍後再試。');
      throw fail('server','無法讀取 '+name+'。請確認來源、權限和連線狀態。');
    }finally{
      stop();signal?.removeEventListener('abort',cancel);
    }
  }
  return defineService({
    id,name,host,hosts:[host],icon,group:'dev',desc,can:['project-source'],prep:def.scope,
    auth:{type:'token',fields},tidy:values=>setup(def,values),
    async test(c){await read(c,{limit:1});return {who:host,note:'已確認可以讀取 '+name};},
    actions:[{id:'list',name:'讀取 '+name+(notion?' 頁面區塊':id==='figma'?' 設計留言':id==='todoist'?' 待辦':' 議題'),
      level:'read',once:true,fields:[{id:'limit',label:'最多幾筆',type:'number',default:30},{id:'cursor',label:'下頁代號',type:'text'}],
      outputs:[{id:'items',name:'項目',type:'list',sample:[]},{id:'cursor',name:'下頁代號',type:'text',sample:''}],
      run:read}]
  });
}
export const projectSources=sources.map(register);

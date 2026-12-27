// 使用者自行管理的 Memos v1。除了指定的文字，不附上附件、原始資料或位置。
import {defineService} from '../registry.mjs';
import {checkUrl} from '../http.mjs';
import {fail} from '../errors.mjs';

export function instance(raw){
  const u=checkUrl(raw);
  if(u.search||u.hash)throw fail('setup','只需填伺服器的主網址，請把權杖填在獨立欄位。');
  return u.origin+u.pathname.replace(/\/+$/,'').replace(/\/api\/v1(?:\/memos)?$/,'');
}
export function memoName(id){
  const v=String(id||'').replace(/^memos\//,'');
  if(!/^[a-z0-9_-]{1,160}$/i.test(v))throw fail('bad','缺少有效的 Memos 編號。');
  return 'memos/'+v;
}
const shape=m=>({id:memoName(m?.name||m?.uid||m?.id),content:String(m.content||''),
  at:m.updateTime||m.createTime||null,visibility:String(m.visibility||'').toUpperCase()});
const bodyText=x=>{
  if(typeof x!=='string'||!x.trim()||x.length>100000)throw fail('bad','請提供十萬字內的筆記內容。');
  return x;
};
async function call(c,suffix,{signal,query,content}={}){
  const url=instance(c.config.url)+'/api/v1/'+suffix;
  const headers={Authorization:'Bearer '+await c.secret('token',url)};
  const options={headers,query,signal,as:'json',redirect:'error',credentials:'omit',relay:false,timeout:20};
  if(content!=null){
    headers['Content-Type']='application/json';
    options.method='POST';
    options.body=JSON.stringify({content:bodyText(content),visibility:'PRIVATE'});
  }
  return (await c.fetch(url,options)).data;
}
async function list(c,p,{signal}={}){
  const n=Math.min(100,Math.max(1,Math.floor(Number(p.limit)||25)));
  const data=await call(c,'memos',{signal,query:{pageSize:n,pageToken:p.cursor||undefined}});
  const rows=Array.isArray(data)?data:data?.memos;
  if(!Array.isArray(rows)&&!(data&&!Object.keys(data).length))throw fail('format','這個網址未回傳 Memos v1 的清單。');
  return {items:(rows||[]).slice(0,n).filter(m=>String(m?.visibility).toUpperCase()==='PRIVATE'&&m.content).map(shape),
    cursor:typeof data?.nextPageToken==='string'?data.nextPageToken:''};
}
async function create(c,p,{signal}={}){
  const out=shape(await call(c,'memos',{signal,content:bodyText(p.content)}));
  if(out.visibility!=='PRIVATE')throw fail('format','服務沒有回傳私人可見狀態。請直接回 Memos 核對，先不要重送。');
  return {id:out.id,at:out.at};
}
export default defineService({
  id:'memos',name:'Memos',icon:'notepad',group:'notes',can:['notes'],desc:'讀取私人備忘，或送出新的私人筆記',cors:'needs-setup',
  prep:'請準備 Memos v1 網址和存取權杖。伺服器需允許此網站連線。',
  auth:{type:'token',fields:[
    {id:'url',label:'伺服器網址',type:'url',required:true,placeholder:'https://memos.example.com'},
    {id:'token',label:'存取權杖',type:'secret',secret:true,required:true,hint:'在 Memos 的帳號設定建立，請勿放在網址裡。'}
  ]},
  tidy:conf=>({url:instance(conf.url)}),
  async test(c){await list(c,{limit:1});return {who:new URL(c.config.url).hostname,note:'可取得 v1 清單'};},
  actions:[
    {id:'list',name:'列出私人備忘',level:'read',fields:[{id:'limit',type:'number',label:'最多幾筆',default:25},{id:'cursor',type:'text',label:'下頁代號'}],outputs:[{id:'items',name:'私人備忘',type:'list',sample:[]},{id:'cursor',name:'下頁代號',type:'text',sample:''}],run:list},
    {id:'get',name:'讀一則私人備忘',level:'read',fields:[{id:'id',type:'text',label:'備忘編號',required:true}],outputs:[{id:'id',name:'編號',type:'text',sample:'memos/example'},{id:'content',name:'內容',type:'text',sample:'週末筆記'},{id:'at',name:'時間',type:'text',sample:'2026-12-24T10:00:00+08:00'}],
      async run(c,p,{signal}){
        const name=memoName(p.id),item=shape(await call(c,name,{signal}));
        if(item.id!==name||item.visibility!=='PRIVATE')throw fail('denied','只能讀取指定的私人備忘。');
        return item;
      }},
    {id:'create',name:'送到 Memos',level:'create',once:true,fields:[{id:'content',label:'筆記內容',type:'longtext',vars:true,required:true}],
      outputs:[{id:'id',name:'編號',type:'text',sample:'memos/example'},{id:'at',name:'時間',type:'text',sample:'2026-12-24T10:00:00+08:00'}],preview:p=>'在 Memos 建立一則私人筆記，共 '+String(p.content||'').length+' 字。',run:create}
  ]
});

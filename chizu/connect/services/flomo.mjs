// Flomo 的專用連結本身就是機密，網址不得進入設定、錯誤內容或傳送日誌。
import {defineService} from '../registry.mjs';
import {fail} from '../errors.mjs';
const hosts=['flomoapp.com','v.flomoapp.com'];
export function flomoURL(value){
  try{
    const u=new URL(value);
    if(u.protocol==='https:'&&hosts.includes(u.hostname)&&!u.port&&!u.username&&!u.password&&!u.search&&!u.hash&&
      /^\/iwh\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\/?$/.test(u.pathname))return u.href;
  }catch{}
  throw fail('setup','請貼上 Flomo 提供的完整專屬 API 連結。');
}
async function send(conn,p,{signal}={}){
  if(typeof p.content!=='string'||!p.content.trim()||p.content.length>5000)throw fail('bad','每次請送一篇 5,000 字以內的筆記。');
  const url=flomoURL(await conn.secret('link','https://flomoapp.com/'));
  let r;
  try{
    r=await conn.fetch(url,{method:'POST',as:'json',relay:false,signal,redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({content:p.content}),timeout:20});
  }catch{
    throw fail(signal?.aborted?'stopped':'server','無法確認 Flomo 是否收到。請先回 Flomo 核對，避免重複送出。');
  }
  if(Number(r?.data?.code)!==0||r?.data?.code==null)throw fail('format','Flomo 未確認成功，請核對專屬網址與權限。');
  return {sent:true};
}
export default defineService({
  id:'flomo',name:'Flomo',icon:'send',group:'notes',can:['notes'],hosts,desc:'透過個人 API 連結送出一篇筆記',cors:'needs-setup',allow:[],
  prep:'只接受 Flomo 的專屬連結。此服務只能新增，瀏覽器可能受跨網域限制。也可以手動複製。',
  auth:{type:'url',fields:[{id:'link',label:'專屬 API 連結',type:'secret',secret:true,required:true,hint:'整段連結會存入機密管理。'}]},
  tidy:()=>({}),
  async test(c){flomoURL(await c.secret('link','https://flomoapp.com/'));return {warn:'僅核對連結格式，尚未送出資料。'};},
  actions:[
    {id:'send',name:'送到 Flomo',level:'external',once:true,fields:[{id:'content',label:'筆記內容',type:'longtext',vars:true,required:true}],
      outputs:[{id:'sent',name:'已送出',type:'boolean',sample:true}],run:send,preview:p=>'在 Flomo 新增一篇筆記，共 '+String(p.content||'').length+' 字。'}
  ]
});

// 固定唯讀端點，不從回應的網址取得下一頁，也不將憑證交給文件內容。
export const sources=[
  {id:'github',name:'GitHub',host:'api.github.com',icon:'git-branch',label:'儲存庫',example:'owner/repo',
    desc:'選取尚未關閉的議題，排除合併請求',scope:'只需選定儲存庫的 Issues 讀取權限。'},
  {id:'gitlab',name:'GitLab',host:'gitlab.com',icon:'code',label:'專案路徑或數字編號',example:'group/project',
    desc:'匯入 GitLab.com 的未結議題與期限',scope:'使用限於選定專案的 read_api 權杖。'},
  {id:'todoist',name:'Todoist',host:'api.todoist.com',icon:'list-checks',label:'專案編號',example:'可留空，列出未完成待辦',
    desc:'選取未完成的待辦、描述和截止日期',scope:'只會透過 API v1 取得待辦。匯入不會完成或修改遠端任務。'},
  {id:'figma',name:'Figma',host:'api.figma.com',icon:'pencil-simple',label:'檔案金鑰',example:'設計檔網址中 design/ 後的代碼',
    desc:'選取設計檔中未解決的留言',scope:'需有該設計檔的留言讀取權限，並允許 file_comments:read。'},
  {id:'notion',name:'Notion',host:'api.notion.com',icon:'notepad',label:'頁面或區塊編號',example:'32 位數字與英文字母，可含連字號',
    desc:'匯入第一層文字、標題和待辦區塊',scope:'請只與整合共享要讀的頁面。網頁端可能需要你自己的轉接。巢狀內容請另選子區塊。'}
];
export const specFor=id=>sources.find(s=>s.id===id);

export function locationOf(id,value){
  const v=String(value||'').trim(),parts=v.split('/');
  const segment=s=>/^[a-z0-9_][a-z0-9_.-]{0,119}$/i.test(s);
  if(v.length<=320){
    if(id==='github'&&parts.length===2&&parts.every(segment))return v;
    if(id==='gitlab'&&(/^\d+$/.test(v)||(parts.length>1&&parts.every(segment))))return v;
    if(id==='notion'&&/^[a-f\d]{32}$/i.test(v.replace(/-/g,'')))return v.replace(/-/g,'').toLowerCase();
    if(id==='figma'&&/^[a-z0-9_-]{1,128}$/i.test(v))return v;
    if(id==='todoist'&&(!v||/^[a-z0-9_-]{1,128}$/i.test(v)))return v;
  }
  throw Error('請檢查'+(specFor(id)?.label||'連線資料')+'，不用填入整個網址。');
}
export function sourceRequest(id,value,{limit=30,cursor=''}={}){
  const {host}=specFor(id),key=locationOf(id,value),n=Math.max(1,Math.min(50,Math.floor(Number(limit)||30)));
  if(typeof cursor!=='string'||cursor.length>512||/[\r\n]/.test(cursor))throw Error('請檢查下頁代號。');
  const page=/^[1-9]\d{0,3}$/.test(cursor)?+cursor:1,after=cursor||undefined;
  let path,query={},headers={Accept:'application/json'};
  switch(id){
    case 'github':
      path='/repos/'+key+'/issues';query={state:'open',per_page:n,page};
      headers['X-GitHub-Api-Version']='2022-11-28';break;
    case 'gitlab':
      path='/api/v4/projects/'+encodeURIComponent(key)+'/issues';
      query={state:'opened',per_page:n,page};break;
    case 'todoist':
      path='/api/v1/tasks';query={project_id:key||undefined,limit:n,cursor:after};break;
    case 'figma':path='/v1/files/'+key+'/comments';break;
    case 'notion':
      path='/v1/blocks/'+key+'/children';query={page_size:n,start_cursor:after};
      headers['Notion-Version']='2025-09-03';break;
  }
  return {id,key,n,page,url:'https://'+host+path,query,headers};
}
const text=(s,len=10000)=>typeof s==='string'?s.replace(/\u0000/g,'').trim().slice(0,len):'';
const day=value=>{
  const d=text(value,10);
  return /^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d?d:null;
};
const clear=s=>text(s,100000).replace(/!\[([^\]]*)\]\([^)]*\)/g,'$1').replace(/<[^>]{1,1024}>/g,'').trim();
const textPart=s=>typeof s==='string'?s.slice(0,10000):'';
const notion=r=>{
  const b=r?.[r.type],line=Array.isArray(b?.rich_text)?b.rich_text.map(p=>textPart(p?.plain_text)).join(''):'';
  if(!line)return null;
  const todo=r.type==='to_do',title=text(line.split('\n')[0],120);
  return {id:r.id,kind:todo&&!b.checked?'task':'note',title,detail:(todo&&b.checked?'已完成 · ':'')+line};
};
function convert(id,row){
  switch(id){
    case 'github':return row.pull_request||row.state==='closed'?null:{id:row.number,title:row.title,detail:row.body,due:row.milestone?.due_on};
    case 'gitlab':return row.state==='closed'?null:{id:row.iid,title:row.title,detail:row.description,due:row.due_date};
    case 'todoist':return row.is_completed||row.checked?null:{id:row.id,title:row.content,detail:row.description,due:row.deadline?.date||row.due?.date};
    case 'figma':return row.resolved_at?null:{id:row.id,title:text(row.message,90),detail:row.message,kind:'note'};
    case 'notion':return notion(row);
  }
}

export function sourceResult(request,data){
  const {id,key,n,page}=request,isPage=['github','gitlab'].includes(id);
  const list=isPage?data:id==='figma'?data?.comments:data?.results;
  if(!Array.isArray(list))throw Error('回應不符合 '+specFor(id).name+' 的清單格式。');
  const items=[],seen=new Set();
  const rows=id==='figma'?list.filter(r=>r&&!r.resolved_at):list;
  const offset=id==='figma'?(page-1)*n:0;
  for(const raw of rows.slice(offset,offset+n)){
    if(!raw||typeof raw!=='object')continue;
    const r=convert(id,raw);
    if(!r||!r.id||!/^[a-z0-9_-]{1,170}$/i.test(String(r.id))||seen.has(String(r.id)))continue;
    const title=clear(r.title).replace(/[\r\n]+/g,' ').slice(0,160);
    if(!title)continue;
    seen.add(String(r.id));
    items.push({id:String(r.id),title,detail:clear(r.detail).slice(0,10000),due:day(r.due),kind:r.kind||'task',
      key:[id,key,r.id].join(':')});
  }
  const more=isPage?rows.length>=n:id==='figma'?rows.length>offset+n:false;
  const cursor=more&&page<9999?String(page+1):['todoist','notion'].includes(id)?text(data?.next_cursor,512):'';
  return {items,cursor};
}

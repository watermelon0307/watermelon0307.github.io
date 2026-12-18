import {t,lang} from './strings.mjs';
import {catalog} from './catalog.mjs';
import {fault} from '../table/session.mjs';
import {h,set,btn,tool} from '../table/ui.mjs';
import {shelfKey,readShelf,manuscripts,prepare,removeCopy,edition,unchanged} from './library.mjs';
import * as ui from './views.mjs';

const W=window.WOS,$=id=>document.getElementById(id);
const api=catalog(window.WarmthLink,()=>W.isCurrentProfile());
const stage=$('stage'),root=$('table'),head=$('head'),sheet=$('sheet'),view=$('view'),status=$('status');
let tab='browse',items=[],cursor=null,local=[],query='',loaded=false,error='',busy='',retired=false,modal,noticeTimer;
const message=e=>({
  LOGIN:t('請先在餘溫登入雲端帳號，再連接模組商城。'),
  MISSING:t('這個版本尚未提供雲端模組。已安裝的書庫仍可使用。'),
  AUTH:t('帳號已切換或登入失效，請重新開啟。'),
  NET:t('未收到完整回覆，請檢查網路。投稿可先查看我的投稿，再用相同內容重試。'),
  LOST:t('本機書庫無法更新，請先匯出作品並檢查儲存空間。'),
  LOCAL_CHANGED:t('本機內容已改變，請重新開啟核對。'),
  EDITION_CHANGED:t('版本、署名或檔案核對失敗，未安裝。'),
  VERIFY_UNAVAILABLE:t('這裡無法驗證檔案，請使用安全連線。'),
  CREDIT:t('請回到工坊填寫署名與授權條款後再投稿。'),
  NOT_DRAFT:t('請選擇自己在書庫建立的版本。'),
  REQUIRED:t('請檢查必填欄位。'),
  LINK_EDITION_DUP:t('已有相同的投稿，請查看我的投稿。'),
  LINK_EDITION_STALE:t('版本已更動或不再提供，請重新整理。'),
  LINK_EDITION_RATE:t('投稿每分鐘一件，每日最多五件。'),
  LINK_EDITION_REPORTED:t('已送出這個版本的檢舉。'),
  LINK_SAFETY:t('請檢查全年齡規範，移除聯絡資料、標記與外部連結。'),
  LINK_TABLE_INPUT:t('請檢查授權、作品格式及長度。'),
  LINK_TABLE_STORY:t('模組格式有誤，請在工坊檢查內容與分支。')
})[e?.code]||(e?.code==='STORY_INVALID'?e.message:t('操作沒有完成，請重試。'));
function alertText(text,failed=false){
  const el=sheet.open?$('sheetMsg'):$('notice');
  if(!el)return;
  el.classList.toggle('error',failed);
  el.textContent=text;
  el.hidden=false;
  if(sheet.open)sheet.scrollTop=0;
  else{
    clearTimeout(noticeTimer);
    noticeTimer=setTimeout(()=>{el.hidden=true;el.textContent='';},failed?7500:3600);
  }
}
function retire(){
  if(retired)return;
  retired=true;api.close();dismiss();
  clearTimeout(noticeTimer);
  items=[];local=[];
  set(root,h`<main class="panel" role="alert">${message(fault('AUTH'))}${btn('back',t('返回'))}</main>`);
}
function drawBusy(){
  if(retired)return;
  status.hidden=!busy;
  status.textContent=busy;
  root.setAttribute('aria-busy',String(!!busy));
  sheet.setAttribute('aria-busy',String(!!busy));
  const msg=$('sheetProgress');
  if(msg){msg.hidden=!busy;msg.textContent=busy;}
  for(const form of root.querySelectorAll('form'))form.inert=!!busy;
}
async function run(fn,caption=t('處理中…')){
  if(retired||busy)return;
  busy=caption;drawBusy();
  try{
    api.guard();
    await fn();
  }catch(e){
    if(e.code==='AUTH')retire();
    else if(!retired&&e.code!=='RETIRED')alertText(message(e),true);
  }finally{busy='';drawBusy();}
}
function dismiss(){
  if(sheet.open)sheet.close();
  sheet.replaceChildren();modal=null;
}
function dialog(name,heading,content,args={}){
  if(retired)return;
  modal={name,...args};
  set(sheet,h`<div class="sheetTop line"><h2 id="sheetTitle">${heading}</h2>${tool('close',t('關閉'))}</div>
    <div id="sheetProgress" role="status" hidden></div><div id="sheetMsg" role="alert" hidden></div>
    <div id="sheetBody">${content}</div>`);
  if(!sheet.open)sheet.showModal();
  sheet.scrollTop=0;
}
function paint(reset=true){
  if(retired)return;
  document.title=t('模組商城')+' · WARMTH TABLE';document.documentElement.lang=lang();
  set(head,ui.header(tab,api.connected));
  if(tab==='local'){
    try{
      local=readShelf().rows.filter(edition);
      set(view,ui.localList(local));
    }catch{
      local=[];
      set(view,h`<div class="panel error" role="alert">${message(fault('LOST'))}${btn('refresh',t('重試'))}</div>`);
    }
  }else{
    const body=error?h`<div class="panel error" role="alert">${error}${btn('refresh',t('重試'))}</div>`
      :loaded?ui.listing(items,cursor,query,tab==='mine'):h`<span role="status">${t('正在載入…')}</span>`;
    set(view,h`${ui.intro(api.connected,tab)}${api.connected&&h`${ui.lookup(query)}${body}`}`);
  }
  if(reset){stage.scrollTop=0;view.focus({preventScroll:true});}
}
async function load(next=tab,q=query,more=false){
  tab=next;query=q;error='';
  if(!more){items=[];cursor=null;loaded=false;}
  if(tab==='local'||!api.connected){paint();return;}
  if(!more)paint();
  try{
    const data=await api.list({q,mine:tab==='mine',cursor:more?cursor:null});
    const prev=new Set(items.map(i=>i.id));
    items=[...items,...data.items.filter(i=>!prev.has(i.id))];
    cursor=data.next;loaded=true;
    paint(!more);
  }catch(e){
    if(more||e.code==='AUTH')throw e;
    error=message(e);paint();
  }
}
function promptConnection(resume){
  if(api.connected)return resume();
  dialog('connection',t('連接模組商城'),h`<p>${t('第一次連接會使用目前的暱稱和頭像建立好友名片，不會自動送出原稿。')}</p>
    <div class="row">${btn('close',t('取消'))}${btn('link',t('連接'),'primary')}</div>`,{resume});
}
function detail(row){
  const installed=readShelf().rows.some(m=>api.match(edition(m),row));
  dialog('detail',row.title,ui.detail(row,installed),{row});
}
function pitch(previous=null,data){
  const drafts=manuscripts();
  const index=data?drafts.findIndex(m=>m.id===data.source.id):-1;
  dialog('pitch',previous?t('投稿新版'):t('投稿'),ui.pitch(drafts,previous,data&&{...data,index:String(index)}),{drafts,previous});
}
function confirmPitch(f){
  const rights=f.get('rights'),source=modal.drafts[f.get('draft')],summary=f.get('summary')?.trim();
  if(!source||!summary||!['original','licensed'].includes(rights))throw fault('REQUIRED');
  const doc=prepare(source);
  const data={doc,previous:modal.previous,source,summary,rights};
  dialog('approve',t('核對投稿內容'),ui.finalPitch(data),{data});
}
async function submitted(f,action){
  const opened=modal;
  const valid=()=>modal===opened&&!retired;
  if(action==='search')return load(tab,f.get('query').trim());
  if(!opened)return;
  const {row,name}=opened;
  if(action==='pitch'&&name==='pitch')return confirmPitch(f);
  if(action==='report'&&name==='report'){
    await api.perform(row,'report',f.get('reason'),f.get('detail').trim());
    if(valid()){dismiss();alertText(t('已送出檢舉。'));}
    return;
  }
  if(f.get('agree')!=='on')throw fault('REQUIRED');
  if(action==='install'&&name==='detail'){
    const result=await api.install(row,valid);
    if(!valid())return;
    dismiss();await load('local','');
    alertText(result.changed?t('已加入模組書庫。'):t('已安裝這一版。'));
  }
  if(action==='submit'&&name==='approve'){
    const reply=await api.submit(opened.data,valid);
    if(!valid())return;
    dismiss();
    alertText(t('投稿紀錄')+' #'+reply.id+' · '+ui.state(reply));
    await load('mine','');
  }
}
async function action(key,id,el){
  const opened=modal;
  const item=items.find(i=>i.id===id);
  const row=local.find(r=>edition(r).id===id);
  const here=()=>{if(opened!==modal||retired)throw fault('RETIRED');};
  if(['writer','table','club'].includes(key)){
    dismiss();
    W.go({writer:'Table.html#workshop',table:'Table.html',club:'TrpgClub.html'}[key],el);
    return;
  }
  if(key==='connect'){await api.connect();return load();}
  if(key==='link'&&opened?.resume){
    await api.connect();
    here();dismiss();
    if(tab!=='local')await load();
    return opened.resume();
  }
  if(key==='tab')return load(id,'');
  if(key==='refresh')return load();
  if(key==='clear')return load(tab,'');
  if(key==='more'&&cursor)return load(tab,query,true);
  if(key==='publish')return promptConnection(()=>pitch());
  if(key==='revise'&&item?.mine&&item.latest)return pitch(item);
  if(key==='edit'&&opened?.data)return pitch(opened.data.previous,opened.data);
  if(key==='read'&&item)return detail(item);
  if(key==='installed'){dismiss();return load('local','');}
  if(key==='like'&&item){
    const res=await api.perform(item,item.liked?'unlike':'like');
    item.likes=res.likes;item.liked=res.liked;paint(false);
    [...view.querySelectorAll('[data-act=like]')].find(b=>b.dataset.id===id)?.focus({preventScroll:true});
    return;
  }
  if(key==='report'&&opened?.name==='detail')return dialog('report',t('檢舉作品'),ui.report(),{row:opened.row});
  if(key==='withdraw'&&opened?.row?.mine)return dialog('withdraw',opened.row.title,
    ui.question(t('撤回後不能重新上架這一版，已安裝的副本不受影響。其他已核准的版本仍可取得。'),'confirmWithdraw',t('確認撤回')),
    {row:opened.row});
  if(key==='confirmWithdraw'&&opened?.name==='withdraw'){
    await api.perform(opened.row,'withdraw');
    here();dismiss();alertText(t('已撤回'));return load();
  }
  if(key==='origin'&&row){
    if(!await unchanged(row))throw fault('LOCAL_CHANGED');
    here();api.guard();
    return dialog('origin',row.title,ui.origin(row));
  }
  if(key==='remove'&&row)return dialog('remove',row.title+' · v'+edition(row).revision,
    ui.question(t('只移除這台裝置書庫中的指定版本。其他版本和已儲存的戰役會保留。下架後可能無法再下載。'),'confirmRemove',t('確認移除')),{row});
  if(key==='confirmRemove'&&opened?.name==='remove'){
    await removeCopy(opened.row,()=>{here();api.guard();});
    dismiss();await load();alertText(t('已從本機書庫移除。'));
    return;
  }
  if(key==='check'&&row)return promptConnection(async()=>{
    const src=edition(row),page=await api.list({series:src.series});
    const latest=page.items[0];
    if(latest?.revision>src.revision)return detail(latest);
    dialog('availability',row.title,ui.notice(api.match(src,latest)
      ?t('已是目前上架的最新版。'):t('目前已無法取得這一版，本機副本仍保留。')));
  });
}
function back(){
  if(sheet.open){if(!busy)dismiss();return true;}
  return !!busy;
}
root.addEventListener('click',e=>{
  const b=e.target.closest('button[data-act]');
  if(!b||b.disabled||busy)return;
  e.preventDefault();
  const {act,id}=b.dataset;
  if(act==='back'){if(!back())W.back();return;}
  if(act==='close'){dismiss();return;}
  run(()=>action(act,id,b));
});
root.addEventListener('submit',e=>{
  e.preventDefault();
  const form=e.target;
  const data=new FormData(form),key=form.dataset.form;
  run(()=>submitted(data,key),key==='install'?t('下載與驗證中…'):key==='submit'?t('送審中…'):t('處理中…'));
});
sheet.addEventListener('cancel',e=>{e.preventDefault();if(!busy)dismiss();});
W.handleBack=back;
W.hasBack=()=>true; // The header provides a back action in all five locales.
W.onOwnerChange(retire);
document.addEventListener('yw:owner-leaving',retire);
document.addEventListener('warmth:lang',()=>{if(!busy)paint(false);});
window.addEventListener('storage',e=>{
  try{api.guard();}catch{return retire();}
  if(!busy&&tab==='local'&&e.key?.includes(shelfKey))paint(false);
});
W.onVisibility(visible=>{
  if(!visible||retired)return;
  try{api.guard();if(!busy&&tab==='local')paint(false);}catch{retire();}
});
paint(false);

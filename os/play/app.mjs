import {quickRoute} from './art.mjs';
import {tickKitchen} from './kitchen-view.mjs';
import {h,set} from '../shared/markup.mjs';
import {t,lang} from './strings.mjs';
import {PlaySession,takeLink,fault} from './session.mjs';
import {title,name,logbook,needed} from './game.mjs';
import * as ui from './views.mjs';

const W=window.WOS,$=id=>document.getElementById(id);
const root=$('play'),topbar=$('top'),main=$('main'),scroll=$('scroll'),sheet=$('sheet');
let storage;
try{storage=sessionStorage;}catch{}
const s=new PlaySession(window.WarmthLink,()=>W.isCurrentProfile(),notify,storage);
let page='home',modal=null,busy='',toastTimer,clockTimer,seed=1,dir=1,friend=null,invitation=null,withdrawn=false;
const local=()=>s.enabled&&s.alive&&W.isCurrentProfile();
const error=e=>({
  LOGIN:t('請先在餘溫登入雲端帳號，再連接好友大廳。'),
  AUTH:t('帳號已切換或登入失效，請重新開啟。'),
  NET:t('連線中斷，請重新整理以核對進度。'),
  MISSING:t('目前的伺服器尚未開放雙人遊戲。'),
  PENDING:t('請先核對上一筆操作。'),
  LINK_FORBIDDEN:t('需要雙方允許私聊和好友邀請。'),
  KITCHEN_MISSING:t('這個伺服器還沒開放潮汐食堂，沒有傳送邀請。'),
  LINK_PLAY_HEAT:t('配菜還在煮，請稍候。'),
  LINK_PLAY_USE:t('先把鍋裡的配菜裝入便當。'),
  LINK_PLAY_DISH:t('配菜或空位已經改變，請核對便當。'),
  LINK_PLAY_ACCESS:t('目前無法存取這個房間，請核對好友和邀請設定。'),
  LINK_PLAY_INPUT:t('請重新核對遊戲與操作位置。'),
  LINK_PLAY_OPEN:t('這位好友已有同款遊戲，請從我的房間繼續。'),
  LINK_PLAY_REUSE:t('這筆操作編號已經使用，請核對最新進度。'),
  LINK_PLAY_STALE:t('進度有變動，請核對後再行動。'),
  LINK_PLAY_TURN:t('這一步由隊友操作。'),
  LINK_PLAY_FULL:t('這種作物已經種夠了。'),
  LINK_PLAY_RECIPE:t('材料順序不對，請依食譜由左至右加入。'),
  LINK_PLAY_WAIT:t('還沒到出爐時間。'),
  LINK_PLAY_DONE:t('這場遊戲已關閉。'),
  LINK_PLAY_LIMIT:t('已達操作上限，請結束後再開一場。'),
  LINK_PLAY_CONFIRM:t('收件好友已變更，請重新選擇。'),
  LINK_RATE:t('已達操作或邀請上限，請稍後再試。'),
  DUPLICATE:t('同名好友，請先設定備註。')
})[e?.code]||t('操作沒有完成，請重試。');
function toast(text,failed=false){
  if(!local())return;
  const el=sheet.open?$('notice'):$('toast');
  if(!el)return;
  el.textContent=text;el.hidden=false;el.classList.toggle('error',failed);
  if(sheet.open)sheet.scrollTop=0;
  else{clearTimeout(toastTimer);toastTimer=setTimeout(()=>{el.hidden=true;},failed?7100:3000);}
}
function dismiss(){
  if(sheet.open)sheet.close();
  modal=null;sheet.replaceChildren();
}
function dialog(kind,heading,body,extra={}){
  if(!local())return;
  modal={kind,...extra};
  set(sheet,h`<div class="row sheethead"><h2 id="heading">${heading}</h2>${ui.tool('dismiss',t('關閉'),'close')}</div>
    <aside id="notice" role="alert" hidden></aside><div id="progress" role="status" hidden></div>
    <div id="body">${body}</div>`);
  if(!sheet.open)sheet.showModal();
  sheet.scrollTop=0;
}
function status(){
  if(!s.alive)return;
  root.setAttribute('aria-busy',String(!!busy));
  const problem=s.stale&&page!=='home'&&s.loaded&&!withdrawn;
  $('bar').hidden=!busy&&!problem;
  set($('bar'),busy||problem&&h`${error(fault('NET'))} ${ui.button('refresh',t('重試'))}`);
  $('pending').hidden=!!busy||!s.pending;
  set($('pending'),!busy&&s.pending&&ui.pending(!!s.pending.args));
  if(modal){
    $('progress').hidden=!busy;
    $('progress').textContent=busy;
  }
}
function timers(){
  clearTimeout(clockTimer);
  if(!local()||page!=='room'||s.game?.phase!=='active')return;
  const now=s.time();
  if(s.game.mode==='kitchen'){
    const next=tickKitchen(main,now,s.stale||!!s.pending);
    if(Number.isFinite(next))clockTimer=setTimeout(timers,next);
    return;
  }
  if(s.game.mode!=='bake')return;
  let delay=Infinity;
  for(const oven of main.querySelectorAll('[data-due]')){
    const ms=Number(oven.dataset.due)-now;
    const caption=ms>0?Math.ceil(ms/1000)+' s':t('出爐');
    if(caption!==oven.textContent)oven.textContent=caption;
    oven.disabled=ms>0||oven.dataset.serve!=='yes'||s.stale||!!s.pending;
    if(ms>0)delay=Math.min(delay,ms%1000+18);
  }
  if(Number.isFinite(delay))clockTimer=setTimeout(timers,delay);
}
function paint(reset=false){
  if(!s.alive)return;
  document.documentElement.lang=lang();document.title=t('遊戲中心')+' · WARMTH PLAY';
  const before=document.activeElement;
  const ref=!reset&&before?.dataset?.act?[before.dataset.act,before.dataset.id,before.dataset.op,before.dataset.choice]:null;
  set(topbar,ui.header(page,!!s.me));
  if(page==='home')set(main,ui.home(friend&&ui.label(friend),!!s.me));
  else if(!s.loaded||withdrawn)set(main,s.stale&&!withdrawn?ui.errorPane(error(fault('NET'))):
    h`<p class="loading" role="status">${t('正在載入…')}</p>`);
  else if(page==='rooms')set(main,ui.rooms(s));
  else if(s.game){
    if(s.game.mode==='farm'&&s.game.board){
      const wants=needed(s.game.board);
      if(!wants[seed-1])seed=wants.findIndex(n=>n>0)+1;
    }
    set(main,ui.room(s.game,{seed,dir,now:s.time(),log:main.querySelector('.log')?.open,
      stale:s.stale,pending:!!s.pending}));
  }
  if(reset){scroll.scrollTop=0;if(!modal)main.focus({preventScroll:true});}
  else if(ref&&!modal){
    const match=Array.from(root.querySelectorAll('button[data-act]')).find(b=>!b.disabled&&
      b.dataset.act===ref[0]&&b.dataset.id===ref[1]&&b.dataset.op===ref[2]&&b.dataset.choice===ref[3]);
    match?.focus({preventScroll:true});
  }
  status();timers();
}
function notify(tag,extra){
  if(tag==='closed'){
    dismiss();friend=null;invitation=null;clearTimeout(clockTimer);clearTimeout(toastTimer);
    set(root,h`<main class="box empty"><p role="alert">${error(fault('AUTH'))}</p>${ui.button('back',t('返回'))}</main>`);
    return;
  }
  if(!s.alive)return;
  if(tag==='suspend'){
    clearTimeout(clockTimer);clearTimeout(toastTimer);dismiss();$('toast').hidden=true;
    friend=null;withdrawn=true;
    if(page!=='home')main.replaceChildren();
    else paint();
    return;
  }
  if(tag==='reset'){
    page=s.parked?'home':s.target?'room':'rooms';
    seed=1;dir=1;dismiss();paint(true);
  }
  if(tag==='state'||tag==='stale'){
    withdrawn=false;
    if(modal?.game&&(s.stale||modal.game.game!==s.game?.game||modal.game.rev!==s.game?.rev))dismiss();
    paint();
  }
  if(tag==='pending')status();
  if(tag==='revoked'){dismiss();friend=null;invitation=null;toast(error(fault('LINK_PLAY_ACCESS')),true);}
  if(tag==='confirmed'){
    if(modal?.kind==='resend'||modal?.kind==='forget')dismiss();
    invitation=null;paint();toast(t('伺服器已確認，沒有重複操作。'));
  }
  if(tag==='unknown')toast(t('未找到可讀取的收據。請先查看房間，不會自動重送。'),true);
}
async function run(fn,caption=t('處理中…')){
  if(busy||!s.alive)return;
  busy=caption;status();
  try{
    s.guard();
    await fn();
  }catch(e){
    if(e.code==='AUTH')s.close();
    else if(e.code!=='RETIRED'&&local()){
      if(e.code==='LINK_PLAY_ACCESS'&&s.target)s.revoke();
      else toast(error(e),true);
    }
  }finally{busy='';status();}
}

function goHome(){
  if(s.pending){dismiss();toast(error(fault('PENDING')),true);return;}
  s.park();
}
function back(){
  if(!s.alive)return false;
  if(busy)return true;
  if(modal){dismiss();return true;}
  if(!local()||s.pending)return false;
  if(page==='room'){run(()=>s.open());return true;}
  if(page==='rooms'){goHome();return true;}
  return false;
}
const duplicate=(list,p)=>list.filter(peer=>ui.label(peer)===ui.label(p)).length>1;
async function start(next){
  if(!s.me){
    dialog('authorize',t('好友聯機'),ui.authorize(),{next});return;
  }
  if(next.layout!=null)return pick(next.mode,next.layout);
  if(next.friend){
    const list=await s.peers();
    const found=list.find(p=>p.id===next.friend);
    if(!found)throw fault('LINK_PLAY_ACCESS');
    if(duplicate(list,found))throw fault('DUPLICATE');
    friend=found;
    goHome();return;
  }
  return s.open(next.game);
}
async function pick(mode,layout){
  if(s.pending)throw fault('PENDING');
  const list=await s.peers(mode);
  const current=list.find(p=>p.id===friend?.id);
  if(current&&!duplicate(list,current))return confirmPeer(current,mode,layout);
  dialog('people',t('選擇好友'),ui.people(list,friend?.id),{mode,layout,list});
}
function confirmPeer(friend,mode,layout){
  const selection={friend,mode,layout};
  dialog('invite',title(mode),ui.confirmation(selection),selection);
}
async function invite(d){
  const list=await s.peers(d.mode);
  const found=list.find(p=>p.id===d.friend.id);
  if(!found||ui.label(found)!==ui.label(d.friend)||duplicate(list,found)){
    dialog('people',t('選擇好友'),ui.people(list,null),{mode:d.mode,layout:d.layout,list});
    throw fault('LINK_PLAY_CONFIRM');
  }
  if(d!==modal)return;
  dismiss();invitation={friend:d.friend,mode:d.mode,layout:d.layout};
  try{
    await s.invite(d.friend.id,d.mode,d.layout);
    toast(t('已傳送邀請。'));
  }finally{if(!s.pending)invitation=null;}
}
async function loadReplay(g,save){
  const steps=await s.history();
  if(!local()||s.game?.game!==g.game||s.stale)return;
  if(save){
    const doc=logbook(g,steps);
    dialog('export',t('收藏紀錄'),ui.archive(doc),{game:g,doc});
  }else dialog('replay',title(g.mode),ui.replay(g,steps,0),{game:g,steps,index:0});
}
function seek(delta,pos){
  const d=modal;
  if(d?.kind!=='replay'||!local())return;
  const index=pos??d.index+delta;
  if(!Number.isInteger(index)||index<0||index>=d.steps.length)return;
  const key=document.activeElement?.dataset.act;
  d.index=index;
  set($('body'),ui.replay(d.game,d.steps,index));
  const next=key&&[...sheet.querySelectorAll('button:not(:disabled)')].find(b=>b.dataset.act===key);
  (next||$('seek')).focus({preventScroll:true});
}
async function perform(a,id,b){
  const g=s.game,d=modal;
  switch(a){
    case 'home':return goHome();
    case 'refresh':return s.refresh(true);
    case 'clear':friend=null;return paint();
    case 'rooms':return start({});
    case 'scope':return s.open(null,id);
    case 'next':case 'previous':return s.page(a==='next');
    case 'open':return s.open(id);
    case 'choose':
      if(s.pending)throw fault('PENDING');
      return dialog('choose',title(id),ui.variations(id),{mode:id});
    case 'layout':return start({mode:d.mode,layout:Number(id)});
    case 'connect':{
      await s.connect();
      if(!local()||d!==modal)return;
      dismiss();paint();
      if(s.pending){await s.open();if(s.pending)return;}
      return start(d.next);
    }
    case 'app':{
      const route=quickRoute(id);
      if(route)W.go(route,b);
      else if(id==='Dice')W.go('Tycoon.html#dice',b);
      else if(['Casebook','Table','Farm','Link','DrawParty','Files'].includes(id))W.go(id+'.html',b);
      return;
    }
    case 'friend':{
      const p=d.list.find(p=>p.id===id);
      if(!p||duplicate(d.list,p))throw fault('DUPLICATE');
      return confirmPeer(p,d.mode,d.layout);
    }
    case 'send':return invite(d);
    case 'rules':return dialog('help',t('玩法'),ui.howTo(g),{game:g});
    case 'seed':seed=Number(id);return paint();
    case 'dir':dir=Number(id);return paint();
    case 'accept':case 'pause':case 'resume':return s.act(a);
    case 'step':{
      const {op,choice}=b.dataset;
      return s.act(op,Number(id),choice?Number(choice):null);
    }
    case 'end':return dialog('end',ui.finishLabel(g),ui.abandon(g),{game:g});
    case 'confirm-end':dismiss();return s.act('close',null,null,d.game);
    case 'retry':{
      if(s.pending?.name==='offer'&&invitation){
        const {friend,mode,layout}=invitation;
        return dialog('resend',title(mode),h`<p>${t('收件好友')} · <bdi>${ui.label(friend)}</bdi></p>
          <p>${name(mode,layout)}</p><p>${t('以原本的操作編號重送同一則邀請。')}</p>
          ${ui.button('approve-retry',t('重送同一步'),'main')}`);
      }
      if(s.pending?.name==='act')return s.retry();
      return s.refresh(true);
    }
    case 'approve-retry':{
      const q=invitation;
      if(!q||s.pending?.name!=='offer'){dismiss();return;}
      const list=await s.peers(q.mode);
      const p=list.find(p=>p.id===q.friend.id);
      if(!p||ui.label(p)!==ui.label(q.friend)||duplicate(list,p))throw fault('LINK_PLAY_CONFIRM');
      if(modal!==d||!s.pending)return;
      dismiss();await s.retry();invitation=null;
      return;
    }
    case 'forget':return dialog('forget',t('停止重試'),h`<p>${t('這只會清除本頁的待確認操作，已送達的內容仍會保留。')}</p>
      ${ui.button('stop',t('停止重試'),'danger')}`);
    case 'stop':s.forget();invitation=null;dismiss();paint();return;
    case 'replay':case 'export':return loadReplay(g,a==='export');
    case 'rewind':case 'advance':return seek(a==='rewind'?-1:1);
    case 'save':{
      await s.verify(d.game);
      if(!local()||modal!==d)return;
      await W.api('/api/core/files',{body:d.doc});
      if(local()&&modal===d)dialog('saved',t('已收藏'),h`<p>${d.doc.title}</p>${ui.button('app',t('開啟虛擬檔案'),'main','Files','paper')}`,{game:d.game});
      return;
    }
  }
}
root.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');
  if(!b||b.disabled||busy)return;
  e.preventDefault();
  const {act,id}=b.dataset;
  if(act==='back'){if(!back())W.back();return;}
  if(act==='dismiss'){dismiss();return;}
  run(()=>perform(act,id,b),['export','replay'].includes(act)?t('正在載入…'):t('處理中…'));
});
sheet.addEventListener('change',e=>{if(e.target.id==='seek')seek(0,Number(e.target.value));});
sheet.addEventListener('cancel',e=>{e.preventDefault();if(!busy)dismiss();});
W.handleBack=back;
W.hasBack=()=>true; // The header provides a back action in all five locales.
W.onOwnerChange(()=>s.close());
document.addEventListener('yw:owner-leaving',()=>s.close());
document.addEventListener('warmth:lang',()=>{if(!busy){dismiss();paint();}});
window.addEventListener('offline',()=>{
  if(local()&&s.me&&page!=='home'){s.stale=true;notify('stale');s.queue.plan(0);}
});
window.addEventListener('online',()=>s.queue.plan(0));
W.onVisibility(visible=>{
  if(!visible){s.pause();return;}
  if(!s.alive)return;
  try{s.resume();}catch{return;}
  const via=takeLink(s.user,storage);
  if(via&&!s.pending&&!busy)run(()=>start(via));
  else paint();
});
paint();

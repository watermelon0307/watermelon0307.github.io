import {h,set} from '../shared/markup.mjs';
import {t} from './strings.mjs';
import {title,card,icon,attr,btn,route} from './cards.mjs';

const W=window.WOS,core=window.YWDeskWidgets,$=sel=>document.querySelector(sel);
const menu=$('#menu'),grid=$('#grid'),end=$('#end'),feedback=$('aside'),modal=$('dialog'),info=$('#info'),alert=$('#alert');
const api='/api/core/widgets';
let model=null,draft=null,alive=true,visible=false,pending=false,writing=false,turn=0,columns=2;
// Only an explicit visit to a different layout pins the request to a desk.
// A coalesced storage event must never restore the last active desk.
let requested,review=null,conflict=false;
let drag=null,token=null,timer=0,clean=false,fetchTimer=0;
const live=()=>alive&&visible&&W.isCurrentProfile();
const selected=()=>draft||model?.board;
const $button=(cmd,k)=>Array.from(document.querySelectorAll('[data-do]')).find(el=>el.dataset.do===cmd&&el.dataset.kind===k);
function status(msg='',bad=false){
  const dest=modal.open?alert:feedback;
  dest.classList.toggle('error',bad);dest.textContent=msg;
}
function busy(){
  const on=pending||writing;
  $('#reload').disabled=on||!!draft;
  $('#lock').disabled=on||!model||!!draft;
  $('#panel').setAttribute('aria-busy',String(on));
  menu.inert=grid.inert=end.inert=info.inert=on;
}
function translate(){
  const name=t('桌面小組件');
  $('h1').textContent=name;document.title=name+' · WARMTH OS';
  for(const [id,label] of [['back','返回'],['lock','顯示權限'],['reload','重新讀取']]){
    $('#'+id).setAttribute('aria-label',t(label));$('#'+id).title=t(label);
  }
}
const errors={
  board_changed:'桌面布局已更新，請重新讀取再修改。',
  unsupported_board:'無法辨識這個版本的布局，原檔已保留。',
  desk_changed:'找不到這個桌面，請重新整理。',
  storage_failed:'此裝置無法儲存設定。',
  board_capacity:'已達布局上限，原資料已保留。'
};
function error(e){
  const reason=e?.data?.error||e.message;
  if(reason==='profile_changed'||!W.isCurrentProfile())return retire();
  status(t(errors[reason]||'無法更新，請重新整理後再試。'),true);
  if(reason==='board_changed'&&draft){
    conflict=true;
    menuView();
    status(t('另一個視窗已儲存變更。草稿仍在，可以先比對。'),true);
  }
}
function hideDialog(){
  review=null;
  if(modal.open)modal.close();info.replaceChildren();alert.textContent='';token=null;
}
function conceal(){
  // Invalidate in-flight reads before unmounting the source text. A cold
  // app snapshot and a suspended WebView must not retain the previews.
  turn++;pending=false;
  clearTimeout(timer);clearTimeout(fetchTimer);
  cancelDrag();
  if(model)model.data={};
  grid.replaceChildren();end.replaceChildren();
}
function retire(){
  alive=visible=false;
  conceal();hideDialog();draft=model=null;menu.replaceChildren();
  $('#lock').disabled=$('#reload').disabled=true;
  status(t('帳號已切換，請重新開啟。'),true);
}
function menuView(){
  const {board,desks,active}=model;
  const pick=board.id;
  set(menu,h`<div class="toolbar">
    <label><small>WARMTH &nbsp;/&nbsp; ${t('虛擬桌面')}</small>
    <select id="desk" aria-label="${t('虛擬桌面')}" ${attr(draft)}>
    ${desks.map(d=>h`<option value="${d.id}" ${pick===d.id?h`selected`:''}>${d.name}${d.id===active?' •':''}</option>`)}</select></label>
    ${draft?h`<div>${btn('cancel',t('取消'))} ${btn('save',t('儲存'),'',false,'main')}</div>`:
      h`<div>${btn('edit',t('編排'),'',false,'main')}</div>`}</div>
    ${draft?h`<p>${t('拖動六點把手或使用方向鍵排序。變更會在儲存後生效。')}</p>`:''}
    ${draft&&conflict?h`<div class="revision">${btn('compare',t('比對排列'))}</div>`:''}
    ${pick!==active?h`<p>${t('正在編排其他桌面，私人內容已隱藏。')}</p>`:''}`);
}
function layout(){
  const next=grid.clientWidth>=880?4:grid.clientWidth>=598?3:2;
  if(columns!==next)cancelDrag();
  columns=next;
  grid.style.setProperty('--columns',next);
  if(!model)return;
  const pos=core.pack(selected().items,next);
  for(const el of grid.querySelectorAll('article')){
    const slot=pos.find(p=>p.kind===el.dataset.id);
    if(!slot)continue;
    el.style.gridArea=[slot.y+1,slot.x+1,'span '+slot.h,'span '+slot.w].join(' / ');
  }
}
function draw(){
  if(!model||!live())return;
  cancelDrag();
  clearTimeout(timer);
  const board=selected(),view={...model,board},same=board.id===model.active;
  menuView();
  set(grid,board.items.map((item,i)=>card(item,i,view,!!draft,same)));
  layout();
  const options=core.kinds.filter(k=>!board.items.some(item=>item.kind===k));
  set(end,h`${!board.items.length?h`<p>${t('還沒有小組件。選擇編排即可新增。')}</p>`:''}
    ${draft?h`<section class="options"><h2>${t('加入小組件')} · ${board.items.length}/${core.kinds.length}</h2>
      <div>${options.map(k=>btn('add',h`${icon(k)} ${title(k)} ＋`,k))}</div>
      <p>${t('布局只包含順序和尺寸。移除小組件不會刪除來源資料，先前的顯示權限可在盾牌選單關閉。')}</p></section>`:
      h`<section class="summary">${same?btn('pin',h`${icon('pin')} ${t(model.shortcut?'取消主畫面捷徑':'釘選主畫面捷徑')}`):btn('current',t('回到目前桌面'))}
        <small>${t('已儲存版本')} ${board.revision}</small></section>`}`);
  busy();
  if(!draft){
    // No per-second activity or hidden-page polling. Refresh the clock and
    // scheduled items on minute boundaries only while visible.
    timer=setTimeout(()=>refresh(),60080-model.now%60000);
  }
}
function requestRefresh(reset=false){
  if(!live())return;
  if(draft)return;
  conceal();
  if(writing)return;
  if(modal.open){
    // Do not tear a confirmation out from under the pointer when another
    // app updates its data. The hidden preview has already been cleared,
    // and mutations still have to pass the view and revision checks.
    if(!reset){clean=true;return;}
    hideDialog();
  }
  pending=true;busy();
  fetchTimer=setTimeout(()=>refresh(),40);
}
async function refresh(notice=''){
  const id=requested;
  if(!live()||writing||draft)return;
  if(modal.open){clean=true;return;}
  const mine=++turn;
  clean=false;pending=true;busy();
  if(!model)status(t('載入中…'));
  try{
    const result=await W.api(api+'?preview=1'+(id?'&desk='+encodeURIComponent(id):''));
    if(mine!==turn||!live())return;
    model=result;
    status(notice);draw();
  }catch(e){
    if(mine!==turn||!live())return;
    model=null;grid.replaceChildren();menu.replaceChildren();end.replaceChildren();
    error(e);
  }finally{if(turn===mine){pending=false;busy();}}
}
async function write(cmd){
  if(writing||!live()||pending||!model)return;
  const {id,revision}=selected();
  writing=true;busy();status(t('儲存中…'));
  let result=null;
  try{
    result=await W.api(api,{body:{desk:id,revision,...cmd}});
    if(!alive)return;
    hideDialog();draft=null;conflict=false;
    if(live())model=result;
  }catch(e){if(alive)error(e);}
  finally{
    writing=false;
    if(live()){
      busy();
      if(result)await refresh(t('變更已儲存。'));
      else if(!draft&&!modal.open&&!grid.children.length)await refresh();
    }
  }
}
function sheet(body) {
  set(info,body);alert.textContent='';
  if(!modal.open)modal.showModal();
  const close=$('#info [data-do=close]');
  if(close)close.focus();
}
// Only the arranged card kinds and sizes enter this review. Unsaved
// edits, the proposed order and decisions stay in this view.
function describe(items) {
  return items.length?items.map(({kind,size},i)=>h`<span class="piece">${title(kind)} · ${title(size)}${i+1<items.length?' → ':''}</span>`):t('空白桌面');
}
function redrawReview(){
  if(!review||!draft||!live())return;
  const {board,choices}=review;
  const plan=core.combine(model.board.items,draft.items,board.items,choices);
  const pick=(kind,label,a,b)=>h`<fieldset><legend>${label}</legend>
    ${[['draft',a],['saved',b]].map(([id,value])=>h`<label>
      <input type="radio" name="select-${kind}" data-choice="${kind}" value="${id}" ${choices[kind]===id?h`checked`:''}>
      <span>${kind==='order'?value:t(id==='draft'?'我的草稿':'已儲存')+' · '+value}</span>
    </label>`)}</fieldset>`;
  const state=size=>size?title(size):t('移除');
  const result=$('#changes');
  set(result,h`${plan.conflicts.map(x=>pick(x.kind,title(x.kind),state(x.draft),state(x.saved)))}
    ${plan.order?h`<p>${t('兩種順序無法同時保留。選一種順序，其餘卡片會接在最後。')}</p>
      ${pick('order',t('卡片順序'),t('草稿優先'),t('已儲存的順序優先'))}`:''}
    <div class="outcome" aria-live="polite">
      <b>${t('合併預覽')}</b>
      <p>${plan.items?describe(plan.items):t('請逐項選擇要保留的版本。')}</p>
    </div>`);
  $('#info [data-do="use-merge"]').disabled=!plan.items;
}
info.addEventListener('change',e=>{
  const key=e.target.dataset.choice;
  if(!key||!review||pending||!live()||!draft||(!core.kinds.includes(key)&&key!=='order'))return;
  if(!['draft','saved'].includes(e.target.value))return;
  review.choices[key]=e.target.value;
  if(key!=='order')delete review.choices.order;
  redrawReview();
  info.querySelector('[data-choice="'+key+'"]:checked')?.focus({preventScroll:true});
});
async function compareBoard(apply=false){
  if(!draft||!conflict||!live()||pending||writing||(apply&&!review))return;
  const local=draft,desk=local.id,mine=++turn;
  const seen=review;
  const current=()=>mine===turn&&live()&&draft===local&&(!apply||review===seen);
  const stale=()=>Object.assign(Error('board_changed'),{data:{error:'board_changed'}});
  pending=true;busy();status(t('載入中…'));
  try{
    // No preview=1. The latest version is read again before adopting a
    // suggestion. A subsequent save also compares the exact starting list.
    const latest=await W.api(api+'?desk='+encodeURIComponent(desk));
    if(!current())return;
    const board=latest.board;
    if(board?.id!==desk||!Number.isSafeInteger(board.revision)||board.revision<0)throw stale();
    const safeBoard={id:desk,revision:board.revision,items:core.layout(board.items)};
    if(apply){
      if(seen.board.revision!==board.revision||
          JSON.stringify(seen.board.items)!==JSON.stringify(safeBoard.items))throw stale();
      const plan=core.combine(model.board.items,local.items,safeBoard.items,seen.choices);
      if(!plan.items)throw stale();
      hideDialog();
      model={...latest,board:safeBoard,data:{}};
      draft={id:desk,revision:board.revision,items:plan.items};
      conflict=false;
      draw();
      status(t('合併結果已放進草稿。確認後再按儲存。'));
      return;
    }
    review={board:safeBoard,choices:{}};
    const name=latest.desks.find(d=>d.id===desk)?.name;
    status();
    sheet(h`<div class="compare"><h2 id="prompt">${t('比對排列')} · ${name}</h2>
      <p>${t('只合併大小和順序，顯示權限維持不變。')}</p>
      <div class="pair"><b>${t('我的草稿')} · v${local.revision}</b>
      <p>${describe(local.items)}</p><b>${t('已儲存')} · v${board.revision}</b>
      <p>${describe(safeBoard.items)}</p></div>
      <div id="changes"></div>
      <div class="actions">${btn('close',t('繼續編排'))}${btn('use-merge',t('放進草稿'),'',true,'main')}</div></div>`);
    redrawReview();
    modal.scrollTop=0;
  }catch(e){
    if(current()){hideDialog();error(e);}
  }finally{
    if(mine===turn){
      pending=false;busy();
      if(apply&&!conflict)$button('save','')?.focus({preventScroll:true});
      else if(review)$('#info [data-do=close]')?.focus({preventScroll:true});
      else if(conflict)$button('compare','')?.focus({preventScroll:true});
    }
  }
}
function permissions(){
  if(!model||draft)return;
  const active=model.active===model.board.id;
  const list=core.scopes.filter(k=>model.allowed[k]||model.board.items.some(x=>x.kind===k));
  sheet(h`<h2 id="prompt">${t('顯示權限')}</h2>
    <p>${t('只控制這台裝置的目前布局。角色和外部工具不會取得資料，跨裝置還原後須重新授權。')}</p>
    ${list.map(k=>h`<div class="perm"><span>${title(k)}</span>${model.allowed[k]?btn('deny',t('停止顯示'),k):btn('allow',t('允許顯示'),k,!active)}</div>`)}
    ${!list.length?h`<p>${t('這個布局只使用公開資訊。')}</p>`:''}
    ${btn('close',t('完成'),' ',false,'wide')}`);
}
const descriptions={
  tasks:'顯示未完成的待辦標題、數量和到期時間。',
  agenda:'顯示未來七天的計畫、提醒、紀念日及已參加活動的標題和時間。待辦有獨立權限。',
  files:'只顯示近期文字文件的檔名和修改時間。',
  table:'只顯示已另存至虛擬檔案的戰役標題和時間。',
  stage:'只顯示最近儲存的劇本名稱和時間。',
  receipts:'依照事件中心權限顯示最後一則已送達的活動類別和時間。',
  shortcut:'只把入口釘到這台裝置的第一頁，不會顯示私人內容。'
};
function grant(k){
  if(!model||!Object.hasOwn(descriptions,k)||model.active!==model.board.id)return;
  token=k;
  sheet(h`<h2 id="prompt">${title(k)}</h2>
    <p>${t(descriptions[k])}</p>
    <p>${t('只有這台裝置的目前桌面可以顯示。可隨時關閉。')}</p>
    <div class="actions">${btn('close',t('取消'))}${btn('grant',t('確認'),k,false,'main')}</div>`);
}
function access(source,enable){
  if(enable&&token!==source)return;
  const before=source==='shortcut'?model.shortcut:model.allowed[source];
  if(!enable){model.data={};grid.replaceChildren();}
  return write({op:'display',source,before,enable,confirm:enable});
}

function move(k,i) {
  if(!draft||!live())return;
  const a=draft.items,from=a.findIndex(x=>x.kind===k);
  if(from<0||i<0||i>=a.length||i===from)return;
  a.splice(i,0,a.splice(from,1)[0]);
  draw();
  const handle=grid.querySelector('[data-drag="'+k+'"]');
  handle?.focus({preventScroll:true});
  handle?.scrollIntoView({block:'nearest'});
  status(title(k)+' · '+(i+1)+' / '+a.length);
}
function cancelDrag(){
  if(!drag)return;
  const {element}=drag;
  drag=null;
  element.style.transform='';element.classList.remove('moving');
  grid.querySelector('.target')?.classList.remove('target');
}
grid.addEventListener('pointerdown',e=>{
  const handle=e.target.closest('[data-drag]');
  if(!handle||!draft||drag||!e.isPrimary||e.button||!live())return;
  const element=handle.closest('article');
  handle.setPointerCapture(e.pointerId);
  drag={x:e.clientX,y:e.clientY,pid:e.pointerId,k:handle.dataset.drag,element,
    list:Array.from(grid.querySelectorAll('article')).map(el=>({el,box:el.getBoundingClientRect()}))};
});
grid.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.pid)return;
  const {x,y,element,list}=drag;
  element.classList.add('moving');
  element.style.transform='translate('+(e.clientX-x)+'px,'+(e.clientY-y)+'px)';
  drag.where=list.findIndex(({box:b})=>e.clientX>=b.left&&e.clientX<=b.right&&e.clientY>=b.top&&e.clientY<=b.bottom);
  for(const [i,{el}] of list.entries())el.classList.toggle('target',el!==element&&i===drag.where);
});
for(const event of ['pointerup','pointercancel','lostpointercapture'])grid.addEventListener(event,e=>{
  if(!drag||drag.pid!==e.pointerId)return;
  const {k,where}=drag;cancelDrag();
  if(event==='pointerup'&&where>=0)move(k,where);
});
grid.addEventListener('keydown',e=>{
  const k=e.target.dataset.drag;
  if(!draft||!k||!live()||!['ArrowLeft','ArrowUp','ArrowDown','ArrowRight'].includes(e.key))return;
  e.preventDefault();
  move(k,draft.items.findIndex(x=>x.kind===k)+(['ArrowUp','ArrowLeft'].includes(e.key)?-1:1));
});
grid.addEventListener('change',e=>{
  const k=e.target.dataset.sizeOf,size=e.target.value;
  if(!draft||!k||!live()||!core.sizes.includes(size))return;
  const item=draft.items.find(x=>x.kind===k);
  if(!item)return;
  item.size=size;layout();
  grid.querySelector('article[data-id="'+k+'"]').dataset.size=size;
});
menu.addEventListener('change',e=>{
  if(e.target.id==='desk'&&!draft){
    requested=e.target.value===model.active?undefined:e.target.value;
    conceal();refresh();
  }
});
function cancel(){
  if(writing||pending&&draft)return true;
  if(modal.open){
    hideDialog();
    if(clean||!grid.children.length)refresh();
    return true;
  }
  if(draft){
    if(JSON.stringify(draft.items)===JSON.stringify(model.board.items)){
      draft=null;refresh();return true;
    }
    sheet(h`<h2 id="prompt">${t('放棄未儲存的排列？')}</h2>
      <div class="actions">${btn('close',t('繼續編排'))}${btn('discard',t('放棄變更'))}</div>`);
    return true;
  }
  return false;
}
async function run(cmd,k){
  if(writing||pending||!live()||!model)return;
  if(cmd==='close'||cmd==='cancel')return cancel();
  if(cmd==='discard'){hideDialog();draft=null;conflict=false;refresh();return;}
  if(cmd==='current'){requested=undefined;conceal();return refresh();}
  if(cmd==='pin')return model.shortcut?access('shortcut',false):grant('shortcut');
  if(cmd==='allow')return grant(k);
  if(cmd==='grant')return access(k,true);
  if(cmd==='deny')return access(k,false);
  if(cmd==='edit'){
    conflict=false;draft=structuredClone(model.board);model.data={};status();draw();return;
  }
  if(cmd==='open'&&Object.hasOwn(route,k))return W.go(route[k],$button('open',k));
  if(!draft)return;
  const i=draft.items.findIndex(x=>x.kind===k);
  if(cmd==='compare')return compareBoard();
  if(cmd==='use-merge')return compareBoard(true);
  if(cmd==='save')return write({op:'layout',items:core.layout(draft.items),before:core.layout(model.board.items)});
  if(cmd==='add'&&core.kinds.includes(k)&&i<0){
    draft.items.push({kind:k,size:['clock','month'].includes(k)?'s':'m'});
    draw();grid.querySelector('[data-drag="'+k+'"]')?.focus();return;
  }
  if(i<0)return;
  if(cmd==='remove'){draft.items.splice(i,1);draw();$button('add',k)?.focus({preventScroll:true});}
  if(cmd==='before'||cmd==='after')move(k,i+(cmd==='before'?-1:1));
}
$('#panel').addEventListener('click',e=>{
  const el=e.target.closest('[data-do]');
  if(!el||el.disabled)return;
  run(el.dataset.do,el.dataset.kind).catch(error);
});
$('#back').onclick=()=>{if(!writing&&!cancel())W.back();};
$('#lock').onclick=permissions;
$('#reload').onclick=()=>{if(!draft){requested=undefined;conceal();refresh();}};
W.hasBack=()=>true;
W.handleBack=()=>writing||cancel();
modal.addEventListener('cancel',e=>{e.preventDefault();cancel();});
function external(reset=false) {
  if(reset)requested=undefined;
  if(!live())return;
  if(draft){
    if(reset)status(t('桌面已切換，仍在編排原桌面。'),true);
    return;
  }
  requestRefresh(reset);
}
new ResizeObserver(layout).observe(grid);
document.addEventListener('warmth:lang',()=>{translate();if(live()&&model&&!modal.open)draw();});
translate();busy();
if(!W.live||!core){
  status(t('請從餘溫主畫面重新開啟小組件。'),true);
  $('#reload').disabled=true;
}else{
  W.onOwnerChange(retire);
  W.listenHost('warmth:desk-change',()=>external(true));
  window.addEventListener('storage',e=>{
    if(!e.key||e.key.includes('warmth.local.widget-view.'))return external();
    if(!live()||!e.key.includes('warmth.vdesk.'))return;
    // The shell checkpoints window geometry while a desk stays active.
    // Only a change of the desk list or active id affects widget privacy.
    const ctx=W.host.widgetContext();
    if(!model||!ctx||ctx.active!==model.active)return external(true);
    if(JSON.stringify(model.desks)!==JSON.stringify(ctx.desks))external();
  });
  W.on(e=>{
    if(!live()||!e)return;
    if(e.type==='core'||e.type==='refresh'&&['widgets:change','core:privacy','core:changes','files:change','todos','life:share','all','characters'].includes(e.scope))
      external();
  });
  W.onVisibility(on=>{
    if(!alive||visible===on)return;
    visible=on;
    if(!on){requested=undefined;hideDialog();conceal();menu.replaceChildren();status();return;}
    if(draft&&model)draw();else refresh();
  });
}

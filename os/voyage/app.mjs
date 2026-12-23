import {h,set} from '../shared/markup.mjs';
import {uuid} from '../shared/uuid.mjs';
import {t,lang} from './strings.mjs';
import {House} from './home.mjs';
import {journalFile} from './stops.mjs';
import * as ui from './views.mjs';

const W=window.WOS,$=id=>document.getElementById(id),root=$('voyage'),main=$('main'),sheet=$('dialog');
const button=ui.button,owner=W.draftOwner(),from='/api/core/voyage';
const V=W.live?window.top.YWVoyage:null;
const s={visible:false,gone:false,busy:false,epoch:0,book:null,trip:null,who:'',tab:'map',land:'',filter:'',dialog:null,
  city:null,cityFlat:false,house:null,timer:null,save:null,pending:null};
const current=()=>!s.gone&&W.isCurrentProfile()&&W.draftOwner()===owner;
const scope=x=>({line:x.line,cid:x.cid,created:x.created,born:x.born});
const same=(o,b)=>o&&b&&o.line===b.line&&o.cid===b.cid&&o.created===b.created&&o.born===b.born;
const response=e=>({
  line_unavailable:t('角色或世界線暫時無法開啟。請核對封存和聯絡設定。'),
  version_changed:t('有更新的存檔。請重新載入，再決定是否繼續。'),
  dream_store:t('夢境存檔目前無法使用。請先在夢境檢查資料庫遷移。'),
  dream_write:t('這個夢無法建立，請重新載入後再試。'),
  dream_limit:t('使用中的夢已有 40 條，請先到夢境封存。'),
  profile_changed:t('這個視窗或身分已變更，請重新開啟。'),
  invalid_layout:t('位置重疊或超出地板，請換一格。'),
  expired_card:t('印章已逾時，請回到原本的世界重新帶回。'),
  already_collected:t('這條線已有此印章。'),
  watered:t('今天已經澆過水。'),
  blooming:t('星芽開花了'),
  newer_coast:t('城市存檔無法辨識，請先備份並更新餘溫。'),
  coast_assets:t('無法載入海岸線。請檢查連線或重新下載離線資源。'),
  newer_journal:t('手帳格式無法辨識。已停止寫入，請先備份並更新餘溫。'),
  invalid_journey:t('操作內容有誤，請重新核對。'),
  invalid_title:t('請輸入 1 到 24 字的世界線名稱。'),
  wrong_note:t('短記不能超過 280 字。'),
  graphics:t('無法載入立體預覽。請檢查 WebGL 和網路，平面編輯仍可使用。'),
  expired_transfer:t('無法開啟這條世界線，請回到清單再選一次。'),
  locked:t('走完前三條路線後開放'),
  unavailable:t('讀寫沒有完成。請檢查可用空間或更新餘溫，再試一次。')
})[e.message]||t('操作沒有完成，請重新載入確認。');

function toast(msg,bad=false){
  const el=$(sheet.open?'error':'toast');
  if(!el)return;
  el.textContent=msg;el.hidden=false;
  el.classList.toggle('bad',!!bad);
  clearTimeout(s.timer);
  if(!sheet.open)s.timer=setTimeout(()=>{el.hidden=true},bad?6000:2500);
}
function controls(){
  root.setAttribute('aria-busy',String(s.busy));
  $('loading').textContent=s.busy?t('處理中…'):'';
  $('loading').hidden=!s.busy||sheet.open;
  s.city?.controls(s.busy);
  if(sheet.open&&$('progress'))$('progress').hidden=!s.busy;
  if($('note'))$('note').readOnly=s.busy;
}
function dismiss(force=false){
  if(!force&&s.dialog?.mode==='edit'&&$('note')?.value!==s.dialog.original&&!confirm(t('捨棄未儲存的短記？')))return false;
  s.dialog=null;
  if(sheet.open)sheet.close();
  sheet.replaceChildren();
  return true;
}
function show(title,body,actions,model={}){
  dismiss(true);
  s.dialog=model;
  $('toast').hidden=true;
  set(sheet,h`<div class="stack"><div class="hd"><h2 id="heading">${title}</h2>
    <button class="quit" type="button" data-act="cancel" aria-label="${t('關閉')}">${ui.icon('close')}</button></div>
    ${body}<p id="error" role="alert" hidden></p><p id="progress" role="status" hidden>${t('處理中…')}</p>
    <div class="actions">${actions}</div></div>`);
  sheet.showModal();
  sheet.scrollTop=0;
  controls();
}
function closeCity(){
  const view=s.city;
  if(!view)return;
  s.city=null;view.dispose();
  $('coast').hidden=true;
  delete root.dataset.city;
}
function returnToMap(code){
  if(s.busy||!s.city||!current())return;
  closeCity();
  change();paint(false);
  main.querySelector('[data-act="coast"]')?.focus({preventScroll:true});
  if(code)openCard(code);
}
async function coastSave(op,payload){
  let saved=null;
  const city=s.city;
  if(!city)return null;
  await execute(async()=>{
    const cmd={...scope(s.trip),revision:s.trip.revision,op,payload};
    const hash=JSON.stringify(['coast',cmd]);
    if(s.pending?.hash!==hash)s.pending={hash,key:uuid()};
    if(op==='tide-embark')await islands();
    if(!s.visible||city!==s.city)return;
    const next=await api(from+'/coast',{...cmd,key:s.pending.key});
    if(city!==s.city)return;
    s.pending=null;s.trip=saved=next;
    if(op==='tide-embark'||op==='tide-return'){
      closeCity();
      await enterCity(next);
    }
  });
  return saved;
}
async function withCoast(fn){
  let completed=false;
  const epoch=s.epoch,scene=s.city,ref=s.trip;
  const valid=()=>s.visible&&epoch===s.epoch&&scene&&s.city===scene&&s.trip===ref&&current();
  if(!valid())return false;
  await execute(async()=>{
    await readLatest();
    if(!valid())return;
    await fn(valid);
    completed=valid();
  });
  return completed;
}
function groupHint(){
  try{
    const key='warmth.coast.open',data=sessionStorage.getItem(key);
    if(!data)return;
    sessionStorage.removeItem(key);
    const h=JSON.parse(data),age=Date.now()-h.at,auth=window.top.YowenID?.session()?.id;
    if(auth&&auth===h.user&&age>=0&&age<90000&&typeof h.room==='string'&&/^[a-f0-9-]{36}$/i.test(h.room))return h.room;
  }catch{}
}
async function enterCompany(hint){
  if(s.city||s.tab!=='map'||s.land)return;
  const epoch=s.epoch;
  const {Company}=await import('../city/company.mjs').catch(()=>{throw Error('coast_assets');});
  if(!s.visible||epoch!==s.epoch||!current())return;
  const el=$('coast');
  $('toast').hidden=true;root.dataset.city='open';el.hidden=false;
  try{
    let returning=false;
    const company=s.city=new Company(el,{current,toast,hint,flat:s.cityFlat,prefer:value=>{s.cityFlat=value;},
      fromStation:V?.fromStation&&((district)=>{
        if(!s.visible||s.busy||s.city!==company||!current()||!s.book||returning)return false;
        if(!V.fromStation(window,district))return false;
        returning=true;
        return true;
      }),
      close(){
        if(s.city!==company||!current())return;
        closeCity();
        if(returning){
          // Always let the user choose a line afresh. Contact permissions,
          // archives and the selected profile may have changed in the city.
          main.replaceChildren();
          s.trip=s.book=null;s.who='';
          return execute(async()=>{
            await refresh();
            main.querySelector('.arrival button')?.focus({preventScroll:true});
          });
        }
        paint(false);
        main.querySelector('[data-act="meet"]')?.focus({preventScroll:true});
      }});
    company.start();
  }catch{
    closeCity();el.hidden=true;delete root.dataset.city;
    throw Error('coast_assets');
  }
}
const islands=()=>import('../city/islands.mjs').catch(()=>{throw Error('coast_assets');});
async function enterCity(resume=null){
  if(!s.trip||s.city||s.tab!=='map'||s.land)return;
  const epoch=s.epoch;
  const {Coast}=await import('../city/app.mjs').catch(()=>{throw Error('coast_assets');});
  if(!s.visible||epoch!==s.epoch||!current())return;
  const next=resume||await api(from+'/coast',scope(s.trip));
  const Scene=next.tide?.away?(await islands()).Islands:Coast;
  if(!s.visible||epoch!==s.epoch||!current())return;
  s.trip=next;
  dismiss(true);$('toast').hidden=true;
  const el=$('coast');
  root.dataset.city='open';el.hidden=false;
  try{
    s.city=new Scene(el,next,{save:coastSave,close:returnToMap,check:withCoast,toast,
      remember:code=>{
        if(!V.transfer(window,s.trip,code))throw Error('expired_transfer');
      },
      flat:s.cityFlat,prefer:value=>{s.cityFlat=value;}});
    await s.city.start();
  }catch{
    if(s.epoch!==epoch)return;
    closeCity();el.hidden=true;delete root.dataset.city;
    throw Error('coast_assets');
  }
}
function clearHouse(){
  s.house?.retire();
  s.house=null;
}
function canLeave(){
  return !s.house?.dirty||confirm(t('捨棄小屋尚未儲存的調整？'));
}
function change(tab='map',land='',reset=false){
  if(tab!=='house'||reset)clearHouse();
  if(!s.trip)tab='map';
  if(tab==='house'&&!s.house)s.house=new House(V.catalog,s.trip,toast);
  s.tab=tab;s.land=land;
  if(tab!=='album')s.filter='';
}
function paint(scroll=true){
  if(!s.visible||!current())return;
  closeCity();
  root.hidden=false;
  const trip=s.trip,tab=s.tab;
  document.documentElement.lang=lang();
  $('toast').hidden=true;
  set($('sky'),ui.top(trip,tab));
  $('tabs').hidden=!trip;
  set($('tabs'),trip?ui.nav(tab):'');
  main.dataset.view=!trip?'shelf':s.land?'route':tab;
  main.dataset.rev=String(trip?.revision??'');
  if(!trip)set(main,ui.shelf(s.book,s.who));
  else if(tab==='house')set(main,s.house.render());
  else if(tab==='album')set(main,ui.album(trip,V.catalog,s.filter));
  else if(s.land)set(main,ui.path(trip,s.land));
  else set(main,ui.map(trip,V.catalog));
  if(scroll)$('paper').scrollTop=0;
}
function unavailable(msg,allow=false){
  closeCity();
  dismiss(true);
  clearHouse();
  s.book=s.trip=s.pending=s.save=null;s.tab='map';s.land=s.filter=s.who='';
  set($('sky'),ui.top(null));
  $('tabs').hidden=true;
  $('tabs').replaceChildren();
  $('toast').hidden=true;
  main.dataset.view='error';delete main.dataset.rev;
  set(main,ui.error(msg,allow,allow));
  root.hidden=false;
}
function retire(){
  s.gone=true;s.epoch++;s.busy=false;
  unavailable(t('這個視窗或身分已變更，請重新開啟。'));
  controls();
}
async function api(path,body){
  const gen=s.epoch;
  if(!current())throw Error('profile_changed');
  const data=await W.api(path,body?{body}:undefined);
  if(gen!==s.epoch||!s.visible||!current())throw Error('stale');
  return data;
}
async function execute(fn){
  if(!s.visible||s.busy||s.gone)return;
  const epoch=s.epoch;
  s.busy=true;
  controls();
  if(sheet.open)$('error').hidden=true;
  try{
    await fn();
  }catch(e){
    if(epoch!==s.epoch||!s.visible)return;
    if(!current())return retire();
    if(['line_unavailable','newer_journal','profile_changed','dream_store'].includes(e.message)||!s.book){
      unavailable(response(e),true);
    }else if(e.message==='version_changed'){
      if(s.city){closeCity();paint(false);}
      if(s.trip&&(s.dialog?.mode==='edit'||s.house?.dirty)){
        try{
          const next=await api(from+'/read',scope(s.trip));
          if(resumeDraft(next))return;
        }catch(err){
          if(epoch!==s.epoch||!s.visible)return;
          if(!current())return retire();
          if(['line_unavailable','newer_journal','profile_changed','dream_store'].includes(err.message))unavailable(response(err),true);
          else toast(response(err),true);
          return;
        }
      }
      show(t('版本已變更'),h`<p>${response(e)}</p>
        ${s.dialog?.mode==='edit'?h`<label>${t('可先複製尚未儲存的短記')}<textarea readonly>${$('note')?.value||''}</textarea></label>`:''}`,
        button('refresh',t('重新載入'),'','solid'));
    }else if(s.city)s.city.error(e,response(e));
    else toast(response(e),true);
  }finally{
    if(epoch===s.epoch){
      s.busy=false;controls();
      if(s.recheck&&s.book&&s.visible&&!sheet.open){
        s.recheck=false;
        queueMicrotask(()=>execute(()=>refresh(s.trip,true)));
      }
    }
  }
}
async function refresh(prefer=null,keep=false){
  const rows=await api(from),prior=s.trip;
  const item=prefer&&rows.lines.find(o=>o.line===prefer.line&&o.cid===prefer.cid&&o.created===prefer.created&&
    (prefer.born==null||prefer.born===o.born));
  const next=item?await api(from+'/read',scope(item)):null;
  if(keep&&resumeDraft(next)){s.book=rows;return;}
  if(!keep||(!same(next,prior)&&!!(next||prior))||next?.revision!==prior?.revision) {
    dismiss(true);
    s.trip=next;
    change(keep&&same(next,prior)?s.tab:'map',keep&&same(next,prior)?s.land:'',true);
  }else {
    s.trip=next;
    if(s.house)s.house.trip=next;
    else if(s.tab==='house'&&next)s.house=new House(V.catalog,next,toast);
  }
  s.book=rows;s.pending=null;
  if(!rows.actors.some(x=>x.cid===s.who))s.who='';
  paint(!keep);
  if(prefer&&!next)toast(response(Error('line_unavailable')),true);
}
async function readLatest(){
  const o=await api(from+'/read',scope(s.trip));
  if(o.revision!==s.trip.revision)throw Error('version_changed');
  return o;
}
async function write(op,payload){
  const cmd={...scope(s.trip),op,payload,revision:s.trip.revision};
  // Keep the same key when an explicit retry follows an interrupted request.
  const hash=JSON.stringify(cmd);
  if(s.pending?.hash!==hash)s.pending={hash,key:uuid()};
  const next=await api(from+'/change',{...cmd,key:s.pending.key});
  s.pending=null;s.trip=next;
  dismiss(true);
  change(s.tab,s.land,true);
  paint(op==='step'||op==='collect');
  return next;
}
function openCard(code,mode='card',already=false){
  const card=s.trip.state.album.find(r=>r.code===code);
  if(!card)throw Error('version_changed');
  const title=mode==='won'?t(already?'再次到訪':'收到旅行印章'):mode==='edit'?t('寫短記'):t('旅行留念');
  const end=code.at(-2)==='4'||code.includes('-');
  const body=ui.postcard(card,mode,already);
  const actions=mode==='edit'?button('note',t('儲存短記'),code,'solid'):
    mode==='won'?[button('next-stop',t(end?'回到路線':'下一站'),end?'end':'next','solid','arrow'),button('card',t('查看印章'),code)]:
    [button('edit',t('寫短記'),code,'solid','edit'),button('remember',t('在夢境預覽'),code),button('file',t('另存到檔案'),code)];
  show(title,body,actions,{mode,code,original:card.note});
}
// A revision can change while this window is behind a different app.
// Never carry a draft to another world, across a permission change, or from
// a missing journal. Rebase only into the editor, never commit automatically.
function resumeDraft(next){
  if(!next||!same(next,s.trip)||next.revision<=s.trip.revision)return false;
  if(s.dialog?.mode==='edit'&&$('note')){
    const draft=$('note').value,{original,code,conflict}=s.dialog;
    const saved=next.state.album.find(a=>a.code===code);
    if(!saved)return false;
    s.trip=next;s.pending=null;paint(false);
    if(original===draft){
      openCard(code,'edit');toast(t('已載入較新的存檔。'));return true;
    }
    const changed=(conflict||saved.note!==original)&&saved.note!==draft;
    openCard(code,'edit');
    $('note').value=draft;
    if(changed){
      s.dialog.conflict=true;
      const box=document.createElement('div');
      box.className='stack';
      set(box,h`<b>${t('其他視窗已修改這則短記。以下是已儲存的版本。')}</b>
        <blockquote>${saved.note||t('尚無短記')}</blockquote>`);
      $('note').closest('label').after(box);
    }
    toast(t('草稿仍在。請檢查後再儲存。'));
    return true;
  }
  if(s.tab==='house'&&s.house?.dirty&&V.catalog.layoutOk(s.house.edit.layout,next.state)){
    const {edit,original,conflict}=s.house;
    dismiss(true);s.trip=next;s.pending=null;change('house','',true);
    s.house.conflict=conflict||original!==s.house.original;
    s.house.edit=edit;paint(false);
    toast(t('草稿仍在。請檢查後再儲存。'));
    return true;
  }
  return false;
}
function back(){
  if(s.busy)return true;
  if(s.city){s.city.back();return true;}
  if(sheet.open){dismiss();return true}
  if(!s.trip)return false;
  if(!canLeave())return true;
  if(s.land||s.tab!=='map'){change();paint();}
  else execute(()=>refresh());
  return true;
}
function renderHomeError(e){
  if(e?.message==='stale')throw e;
  throw Error('graphics');
}
const move=['cell','piece','rotate','putaway','light','undo-home','pet','sky-choice'];
async function perform(act,id,el){
  if(s.gone)return;
  if(act==='cancel')return dismiss();
  if(act==='refresh')return refresh(s.trip);
  if(act==='switch'){if(canLeave())await refresh();return;}
  if(act==='open')return refresh(s.book.lines.find(l=>l.line===id));
  if(act==='retired'&&!s.trip){
    const {items}=await api(from+'/retired');
    if(!items.length)return refresh();
    show(t('已刪除的世界線'),h`<p>${t('只列出已刪除的夢。永久移除後，手帳、印章、小屋和海岸線進度都無法復原。備份和另存的檔案不受影響。')}</p>
      ${items.map((item,i)=>h`<div class="hd"><div class="grow"><b>${item.line.slice(-5)}</b>
        <small>${new Date(item.updated).toLocaleString(lang())}</small></div>
        ${button('remove',t('永久移除'),String(i),'small')}</div>`)}`,
      button('cancel',t('關閉')),{mode:'retired',items});
    return;
  }
  if(act==='remove'&&s.dialog?.mode==='retired'){
    const item=s.dialog.items[Number(id)];
    if(!item||!confirm(t('確定永久移除這本手帳、印章、小屋與海岸線進度？')+' · '+item.line.slice(-5)))return;
    await api(from+'/remove',{...item,confirm:true});
    dismiss(true);await refresh();
    toast(t('已移除手帳。'));
    return;
  }
  if(act==='meet')return enterCompany();
  if(act==='coast')return enterCity();
  if(act==='new'){
    show(t('新旅程'),ui.fresh(s.book,s.who),button('begin',t('建立世界線'),'','solid'),{key:uuid()});return;
  }
  if(act==='begin'){
    const a=s.book.actors.find(x=>x.cid===$('companion').value),title=$('title').value.trim();
    if(!a)throw Error('line_unavailable');
    if(!title||title.length>24)throw Error('invalid_title');
    const line=await api(from+'/create',{cid:a.cid,born:a.born,title,key:s.dialog.key,confirm:true});
    dismiss(true);s.trip=line;s.who=a.cid;change();paint();return;
  }
  if(act==='tab'){
    if(!s.trip||s.tab===id&&!s.land)return;
    if(canLeave()){change(id);paint();}
    return;
  }
  if(act==='about'){
    show(t('關於旅行'),h`<p>${t('旅行是事先編寫的互動故事。只在你做選擇時前進，不會呼叫模型或扣除虹幣。')}</p>
      <p>${t('手帳跟著目前身分的完整存檔。每條線的印章和小屋都獨立，封存後可從夢境恢復。')}</p>
      <p>${t('從其他世界帶回的印章保留兩分鐘。選定世界線並確認後才收藏。')}</p>
      <p>${t('多人同行需要連線。大型常駐城市與 VR 實機支援仍在開發中。')}</p>`,button('cancel',t('關閉')));return;
  }
  if(act==='path'){change('map',id);paint();return;}
  if(act==='choose'){
    const result=await write('step',{path:s.land,stop:s.trip.state.paths[s.land]||0,choice:Number(id)});
    openCard(result.code,'won',!result.fresh);return;
  }
  if(act==='next-stop'){
    dismiss(true);
    if(id==='end'){change();paint();}
    else main.focus({preventScroll:true});
    return;
  }
  if(act==='take'){
    if(!canLeave())return;
    const x=s.trip.offer;
    if(!x||id!==x.token)throw Error('expired_card');
    const result=await write('collect',{token:id,code:x.code});
    openCard(result.code,'won');return;
  }
  if(act==='discard'){
    V.consume(id);s.book.offer=V.offer();
    if(s.trip)s.trip.offer=V.offer();
    s.house?.flat();
    paint(false);return;
  }
  if(act==='card'||act==='edit'){openCard(id,act);return;}
  if(act==='note'){
    const note=$('note').value.trim(),prev=s.dialog.original;
    if(note.length>280)throw Error('wrong_note');
    if(note!==prev&&s.dialog.conflict&&!confirm(t('用目前的草稿取代其他視窗儲存的短記？')))return;
    if(prev&&!note&&!s.dialog.conflict&&!confirm(t('移除這枚印章的短記？')))return;
    if(note!==prev)await write('write',{code:id,note});
    openCard(id);
    return;
  }
  if(act==='file'){
    const o=await readLatest(),card=o.state.album.find(c=>c.code===id),doc=journalFile(card,uuid());
    show(t('另存到檔案'),h`<p>${t('只會另存下方文字。分享前請檢查短記，檔案副本不會隨著手帳修改。')}</p><pre>${doc.text}</pre>`,
      button('save-file',t('另存新檔'),'','solid'),{mode:'file',doc});
    return;
  }
  if(act==='save-file'){
    const {doc}=s.dialog;
    await readLatest();
    await api('/api/core/files',doc);
    show(t('已另存到檔案'),h`<p>${doc.title}</p>`,[button('app',t('查看檔案'),'Files','solid'),button('cancel',t('關閉'))]);
    return;
  }
  if(act==='dream'||act==='remember'){
    if(!canLeave())return;
    const o=await readLatest();
    if(!V.transfer(window,o,act==='remember'?id:''))throw Error('expired_transfer');
    dismiss(true);clearHouse();
    return;
  }
  if(act==='app'&&['NeonEntry','Space','Files','Dream','Isles'].includes(id)){
    if(!canLeave())return;
    dismiss(true);clearHouse();
    W.go(id+'.html',el);return;
  }
  if(act==='render')return s.house.preview().catch(renderHomeError);
  if(act==='flat')return s.house.flat();
  if(act==='turn3d')return s.house.renderer?.turn(id==='left'?-.4:.4);
  if(move.includes(act))return s.house.update(act,id);
  if(act==='save-home'&&s.house.dirty){
    if(s.house.conflict&&!confirm(t('用目前的配置取代其他視窗儲存的小屋？')))return;
    await write('decorate',s.house.edit);toast(t('小屋已儲存'));return;
  }
  if(act==='water'&&!s.house.dirty){await write('water',{});toast(t('澆好水了'));return;}
}
function activate(on){
  if(s.gone)return;
  s.visible=on;
  if(!on){
    s.epoch++;s.busy=false;controls();
    root.hidden=true;closeCity();
    if(sheet.open)sheet.close();
    s.house?.flat();
    return;
  }
  if(!current())return retire();
  const handoff=V.pending('Voyage'),hint=groupHint();
  execute(async()=>{
    const draft=s.dialog?.mode==='edit'&&$('note')?.value!==s.dialog.original||s.house?.dirty;
    if(handoff&&!draft){
      await refresh(handoff);
      return;
    }
    await refresh(s.trip,true);
    if(hint&&!draft&&!s.dialog&&!s.city){
      change();
      return enterCompany(hint);
    }
    if(s.dialog&&sheet.firstChild&&!sheet.open)sheet.showModal();
  });
}
root.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');
  if(!b||b.disabled||s.busy||s.city)return;
  e.preventDefault();
  const {act,id}=b.dataset;
  if(act==='back'){if(!back())W.back();return;}
  execute(()=>perform(act,id,b));
});
root.addEventListener('change',e=>{
  if(s.busy||s.gone||s.city)return;
  const {id,value}=e.target;
  if(id==='filter'){s.who=value;paint(false);}
  else if(id==='region'){s.filter=value;paint(false);}
  else if(move.includes(id)&&s.house)s.house.update(id,value);
});
sheet.addEventListener('cancel',e=>{e.preventDefault();if(!s.busy)dismiss();});
document.addEventListener('warmth:lang',()=>{
  if(!s.gone&&s.visible&&s.book&&!s.busy&&!sheet.open){
    if(s.city){document.documentElement.lang=lang();s.city.translate();return;}
    s.house?.flat();paint(false);
  }
});
W.handleBack=back;
// This describes the persistent header button, not the depth of the trail.
W.hasBack=()=>true;
W.onOwnerChange(retire);
document.addEventListener('yw:owner-leaving',retire);
if(!W.live||!V){
  unavailable(t('請從新版餘溫的應用市場開啟旅途手帳。'));
  s.visible=true;
}else{
  W.on(ev=>{
    if(s.gone||!s.visible||ev.type!=='refresh'||!['characters','all','core:privacy','journey:change','dream:lines'].includes(ev.scope))return;
    if(s.city?.shared&&current()&&!s.trip){
      // This outing has no private worldline or journal grant to refresh.
      if(ev.scope==='core:privacy'||ev.scope==='all')s.city.refresh();
      return;
    }
    // Never drop a permission change while a save or file copy is awaiting
    // its response. Retire that in-flight view if the new grant is invalid.
    if(s.busy){
      if(ev.scope==='journey:change')return;
      const epoch=s.epoch,ref=s.trip;
      if(!ref){s.recheck=true;return;}
      api(from+'/read',scope(ref)).catch(e=>{
        if(epoch!==s.epoch||!s.visible||!same(s.trip,ref))return;
        s.epoch++;s.busy=false;unavailable(response(e),true);controls();
      });
      return;
    }
    if(!s.trip){if(!sheet.open)execute(()=>refresh());return;}
    execute(async()=>{
      const latest=await api(from+'/read',scope(s.trip));
      if(latest.revision!==s.trip.revision)throw Error('version_changed');
    });
  });
  W.onVisibility(activate);
}

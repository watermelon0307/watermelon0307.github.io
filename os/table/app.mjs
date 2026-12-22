import {TableSession,fault,uuid} from './session.mjs';
import {h,set,t,lang,tool,btn,area,input,select,label,submit,download,current,attrs} from './ui.mjs';
import * as views from './views.mjs';
import {gridKeys} from './atlas.mjs';

const W=window.WOS, L=window.WarmthLink, $=q=>document.querySelector(q);
const root=$('#table'), head=$('#head'), stage=$('#stage'), view=$('#view'), tabs=$('#tabs');
const status=$('#status'), notice=$('#notice'), sheet=$('#sheet');
const s=new TableSession(L,notify,()=>W.isCurrentProfile());
let tab='party',mode='',chosen=0,count=24,working=false,noticeTimer,voice=null,reader=null;
let work=null,workshop=null,modal=null,cardSources=null,ai=null,aiStop=null,snapshot=null;
let loading='',remember=null,atlasEditor=null,privacyEpoch=0;
let draftNote=null,actorBindings=new Map();
const live=()=>s.alive&&(s.enabled||!!work);
const textError=e=>(lang().startsWith('zh') && /^LINK_TABLE_/.test(e?.code) && e.message!==e.code && e.message?.slice(0,160))||({
  name_conflict:t('已有同名檔案，請換個名稱。'),
  out_of_space:t('虛擬檔案空間不足。'),
  LOGIN:t('請先在餘溫登入雲端帳號，再開啟好友戰役。'),
  MISSING:t('這裡還無法使用線上戰役，仍可離線編寫模組。'),
  NET:t('連線中斷，請檢查網路並重試。'),
  AUTH:t('帳號已切換或登入失效，請重新開啟。'),
  PENDING:t('上一次操作尚未確認，請先重試。'),
  MIC:t('無法取得麥克風，請檢查裝置與權限。'),
  LINK_CALL_PROTECTED:t('帳號保護已限制即時通話。'),
  LINK_ROUTE:t('中繼目前無法使用，請稍後再試。'),
  LINK_ROUTE_DENIED:t('通話授權已失效，請重新加入。'),
  LINK_RATE:t('操作太頻繁，請稍後再試。'),
  VOICE_UNAVAILABLE:t('此環境無法使用語音，請使用支援 WebRTC 的安全連線。'),
  AI_OFF:t('請先在餘溫設定可使用的 AI 模型。'),
  AI_GONE:t('角色資料已變動，請重新選角。'),
  AI_EMPTY:t('沒有取得完整的演出，未發送。'),
  MODEL:t('模型沒有完成演出，未發送。請檢查模型設定與額度。'),
  LINK_TABLE_STALE:t('戰役已更新，請核對最新進度後再操作。'),
  LINK_TABLE_ACCESS:t('成員或好友權限已變動，請重新確認。'),
  LINK_TABLE_CONSENT:t('需要全員重新同意使用 AI。'),
  LINK_TABLE_COUNT:t('人數、角色卡已達上限，或已發出邀請。'),
  LINK_TABLE_HOST:t('僅限主持人'),
  LINK_TABLE_INPUT:t('請核對操作內容、格式與長度。'),
  LINK_TABLE_INVITE:t('等待好友回覆，或先收回邀請。'),
  LINK_TABLE_MOVE:t('這格有人或超出本回合可移動的範圍。'),
  LINK_TABLE_NAME:t('已有同名角色，請加上可辨識的稱呼。'),
  LINK_TABLE_PEER:t('對方已離開語音。'),
  LINK_TABLE_PHASE:t('這個階段無法進行該操作，請查看戰役狀態。'),
  LINK_TABLE_REUSE:t('操作編號已使用，請檢查紀錄。'),
  LINK_TABLE_RULE:t('未符合規則或缺少必要線索。'),
  LINK_TABLE_SAVE:t('找不到這個紀錄點。'),
  LINK_TABLE_SEAT:t('請確認角色卡、操控者與當前回合。'),
  LINK_TABLE_STORY:t('模組格式有誤，請在工坊檢查內容與分支。'),
  LINK_TABLE_TURN:t('還沒輪到這名角色。'),
  LINK_TABLE_NOTE:t('其他裝置已修改筆記。這裡保留你的草稿，請核對最新版本。'),
  LINK_TABLE_VOICE:t('語音已中斷，請重新加入。'),
  REQUIRED:t('請檢查必填欄位。'),
  FILE:t('讀取失敗，請檢查檔案與大小。'),
  LOST:t('本機儲存空間不足或不可用，請先匯出檔案。')
})[e?.data?.error||e?.code]||(/^(LINK_|STORY_)/.test(e?.code)&&e.message!==e.code?String(e.message).slice(0,160):t('操作沒有完成，請重試。'));
function show(message,error=false) {
  const el=sheet.open?$('#sheetMsg'):notice;
  if (!el) return;
  el.hidden=false;
  el.textContent=message;
  el.classList.toggle('error',error);
  if (el===notice) {
    clearTimeout(noticeTimer);
    noticeTimer=setTimeout(()=>{notice.hidden=true;notice.textContent='';},error?6500:3200);
  }
}
function report(e) {
  if (s.alive && e?.code!=='RETIRED' && e?.name!=='AbortError') show(textError(e),true);
}
function invalidate() {
  aiStop?.abort();
  aiStop=null;
  ai=null;
}
function closeModal() {
  if (modal?.kind==='postcard') URL.revokeObjectURL(modal.url);
  if (modal?.kind==='voice'&&voice?.call?.pending) voice.leave();
  invalidate();
  if (sheet.open) sheet.close();
  sheet.replaceChildren();
  modal=null;
  snapshot=null;
  cardSources=null;
}
function dialog(kind,text,body,data={}) {
  if (!live()) return;
  modal={kind,game:s.game?.game,rev:s.game?.rev,...data};
  set(sheet,h`<div class="sheetTop line"><h2 id="sheetTitle">${text}</h2>${tool('close',t('關閉'))}</div>
    <div id="sheetMsg" role="alert" hidden></div><div id="sheetBody">${body}</div>`);
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop=0;
  $('#sheetBody :is(input:not([type=hidden]),textarea,select)')?.focus({preventScroll:true});
  drawStatus();
}
function drawChart(reset=false) {
  if(modal?.kind!=='atlas'||!s.game)return;
  const body=$('#sheetBody'),active=document.activeElement;
  const top=sheet.scrollTop,scroll=body.querySelector('.map-scroll'),left=scroll?.scrollLeft;
  set(body,atlasEditor.editorBody(modal.editor,s.game));
  const board=body.querySelector('.map-scroll');
  if(!reset&&board&&left)board.scrollLeft=left;
  const next=reset?null:active?.name==='brush'?body.querySelector('[name=brush]'):
    [...body.querySelectorAll('button[data-act]')].find(b=>b.dataset.act===active?.dataset?.act&&b.dataset.id===active.dataset.id);
  (next&&!next.disabled?next:reset?body.querySelector('button:enabled'):null)?.focus({preventScroll:true});
  sheet.scrollTop=reset?0:top;
}
function dismiss() {
  if(modal?.kind==='atlas'&&!s.pending&&!modal.editor.leave()){drawChart(true);return;}
  closeModal();
}
async function openChart(g,prior=null) {
  if(!g?.host||g.atlasVersion!==1||g.phase==='finished'||s.stale)throw fault('LINK_TABLE_STALE');
  const epoch=privacyEpoch;
  const [editor,d]=await Promise.all([atlasEditor||import('./atlas-editor.mjs'),s.call('director',{p_game:g.game})]);
  if(epoch!==privacyEpoch||!s.enabled||!s.alive||prior&&prior!==modal?.editor)return;
  if(s.stale||!s.game?.host||s.game.game!==g.game||d.game!==g.game||d.atlasVersion!==1||
    s.game.rev!==d.rev||g.rev!==d.rev)throw fault('LINK_TABLE_STALE');
  atlasEditor=editor;
  if(prior){prior.update(d);modal.rev=d.rev;drawChart(true);return;}
  const draft=new editor.ChartDraft(d);
  dialog('atlas',t('編輯地圖'),editor.editorBody(draft,g),{editor:draft});
}
function actChart(key,id,event) {
  const editor=modal?.editor,g=s.game;
  if(!editor||!live()||working||s.pending||s.stale||!event.isTrusted)return;
  if(key==='mapDiscard'){closeModal();return;}
  if(key==='mapRefresh')return run(()=>openChart(g,editor));
  if(!editor.valid(g))return;
  if(key==='mapApply'){
    const payload=editor.payload(g);
    if(payload)return run(()=>write('chart',payload,g));
    return;
  }
  const pane=editor.pane;
  editor.step(key,id,g);
  drawChart(pane!==editor.pane);
}
function confirmAction(title,text,proceed,ok=t('確認')) {
  dialog('confirm',title,h`<p class="reading">${text}</p>
    <div class="row">${btn('close',t('取消'))}${btn('yes',ok,'primary')}</div>`,{proceed});
}
function textAction(kind,title,max=800,info='',initial='',data={}) {
  dialog(kind,title,h`<form data-form="text">
    ${info&&h`<p>${info}</p>`}
    ${label(title,max>100?area('text',max,initial):input('text',max,initial))}
    ${submit(kind==='checkpoint'?t('儲存'):kind==='finish'?t('確認結團'):t('送出'))}
  </form>`,data);
}
function nav() {
  set(head,views.header(s,voice,!!work));
  tabs.hidden=!s.game||!!work;
  set(tabs,tabs.hidden?'':views.tabs(s.game,tab));
}
function drawStatus() {
  const active=working;
  root.setAttribute('aria-busy',String(active));
  sheet.setAttribute('aria-busy',String(active));
  const progress=active?h`<span class="busy">${loading||t('處理中…')}</span>`:
    s.pending?h`<span>${t('尚未收到操作結果，重試會沿用同一編號。')}</span>${btn('retry',t('重試'),'soft')}${modal?.kind!=='uncertain'&&btn('stopRetry',t('停止重試'))}`:
    s.stale&&s.me?h`<span>${t('同步中斷，正在重新連線。')}</span>${btn('refresh',t('重新整理'))}`:
    null;
  const mic=voice?.call?h`<span>${voice.call.pending?t('正在加入…'):voice.muted?t('已靜音'):t('麥克風開啟中')}</span>
      ${!voice.call.pending&&btn('mute',voice.muted?t('取消靜音'):t('靜音'))}${btn('leaveVoice',t('離開語音'),'warn')}`:null;
  const msg=progress&&mic?h`${progress}${mic}`:progress||mic;
  status.hidden=!msg;
  set(status,msg);
  if (sheet.open) {
    sheet.querySelector('.wait')?.remove();
    if (active || s.pending || (mic && modal?.kind!=='voice')) {
      const block=document.createElement('div');
      block.className='wait row';
      set(block,msg);
      $('.sheetTop').after(block);
    }
  }
  // Never re-enable inactive rule actions. Closing a dialog, leaving
  // voice, and canceling remain available even during a slow request.
  if (active) {
    for (const el of root.querySelectorAll('button:enabled:not([data-act="close"],[data-act="leaveVoice"],[data-act="mute"])')) {
      el.dataset.waiting='1';
      el.disabled=true;
    }
  } else for (const el of root.querySelectorAll('button[data-waiting]')) {
    delete el.dataset.waiting;
    el.disabled=false;
  }
}
function paint(reset=false) {
  if (!s.alive) return;
  document.documentElement.lang=lang();
  document.title=(work?t('模組工坊'):t('好友戰役'))+' · WARMTH TABLE';
  const scroll=stage.scrollTop,left=reset?0:view.querySelector('.map-scroll')?.scrollLeft;
  const folds=reset?[]:[...view.querySelectorAll('details[open][data-fold]')].map(el=>el.dataset.fold);
  const focused=view.contains(document.activeElement)?document.activeElement.dataset:null;
  nav();
  if (work) { workshop.render(work); drawStatus(); return; }
  const g=s.game;
  const body=!g?s.target?h`<section class="panel">${s.stale?t('尚未讀取戰役，請重試。'):t('讀取戰役中…')}</section>`:views.lobby(s):
    tab==='table'?views.tabletop(g,mode):tab==='clues'?views.clues(g,chosen):
      tab==='log'?views.journal(s,count):tab==='director'?views.director(g):views.party(g);
  set(view,body);
  for (const el of view.querySelectorAll('details[data-fold]')) if (folds.includes(el.dataset.fold)) el.open=true;
  if (reset) { stage.scrollTop=0; view.focus({preventScroll:true}); }
  else {
    if (focused?.act) [...view.querySelectorAll('button[data-act]')].find(el=>
      el.dataset.act===focused.act&&el.dataset.id===focused.id)?.focus({preventScroll:true});
    if(left&&view.querySelector('.map-scroll'))view.querySelector('.map-scroll').scrollLeft=left;
    stage.scrollTop=scroll;
  }
  drawStatus();
}
function changeTab(key) {
  if (!s.game || key==='director'&&!s.game.host) return;
  tab=key;
  mode='';
  count=24;
  paint(true);
}
function updateVoice(error) {
  if (!s.alive) return;
  if (modal?.kind==='voice') set($('#sheetBody'),views.voiceBody(voice));
  if (error) report(error);
  nav();
  drawStatus();
}
function wipe() {
  voice?.leave();
  closeModal();
  notice.hidden=true;
  notice.replaceChildren();
  chosen=0; tab='party'; mode=''; count=24;
  actorBindings.clear();
  draftNote=null;
  remember=null;
  reader?.cancel();
  head.replaceChildren();
  tabs.replaceChildren();
  view.replaceChildren();
}
function privacyPause() {
  privacyEpoch++;
  voice?.leave();
  reader?.cancel();
  if (aiStop || ['atlas','save','postcard','secrets','models','draft','perform','roster','voice','invite','archive'].includes(modal?.kind)) {
    closeModal();
    return true;
  }
  return false;
}
function notify(type,value) {
  if (type==='closed') {
    work=null;
    status.hidden=true;status.replaceChildren();
    set(view,h`<section class="panel">${textError({code:'AUTH'})}${btn('back',t('返回'))}</section>`);
    return;
  }
  if (type==='reset') { wipe(); return; }
  if (type==='suspend') {
    privacyPause();
    return;
  }
  if (!s.alive) return;
  if (type==='voice') { voice?.wake(); return; }
  if (type==='stale') {
    if (privacyPause()) show(t('網路已中斷，私人資料已關閉。'),true);
    drawStatus();
    return;
  }
  if (type==='receipt') {
    if (value) {
      if (value.args.p_action==='card'&&remember) actorBindings.set(remember.name,remember.actor);
      if (value.args.p_action==='drop') actorBindings.delete(s.game?.cards.find(c=>c.seat===value.args.p_body.seat)?.name);
      closeModal();
    }
    if (!s.pending) remember=null;
    drawStatus();
    return;
  }
  if (type==='revoked') report(value);
  let reset=false;
  if (type==='state') {
    const g=s.game;
    reset=!value||g.phase!==value.phase||g.chapter!==value.chapter;
    if (!value) tab=g.phase==='active'?'table':g.phase==='finished'?'log':'party';
    if (g.phase!=='active') mode='';
    if (g.phase==='finished'||value&&g.history.some(e=>e.rev>value.rev&&['kick','join','leave'].includes(e.op)))
      voice?.leave();
    if (modal?.kind==='atlas' && modal.rev!==g.rev) {
      if (!g.host||g.phase==='finished'||g.game!==modal.game) closeModal();
      else drawChart(true);
    }
    if (modal && (modal.rev!==g.rev || !g.readyAI && (aiStop||modal.kind==='perform'))) {
      if (aiStop || ['secrets','perform','models','draft','roster','confirm','cell','check','invite','npc','act','finish'].includes(modal.kind)) {
        closeModal();
        report(fault('LINK_TABLE_STALE'));
      }
    }
    if (value && value.phase!==g.phase && g.phase==='active' && tab==='party') tab='table';
    if (value && value.phase!==g.phase && g.phase==='finished') tab='log';
    if (voice?.call) voice.wake();
  }
  if (!work) paint(reset||type==='opening');
}
async function run(job,text='') {
  if (working||!s.alive) return;
  working=true; loading=text; drawStatus();
  try { await job(); }
  catch (e) { report(e); }
  finally { working=false;loading='';if (s.alive) drawStatus(); }
}
async function write(action,body={},game=s.game) {
  const ack=await s.change(action,body,game);
  if (!live()) return;
  if (action==='marker') mode='';
  if (action==='start'||action==='resume') changeTab('table');
  if (action==='pause') changeTab('party');
  const row=s.events.find(e=>e.rev===ack.rev);
  const roll=row?.entry?.roll||row?.entry;
  if (roll?.dice) show(roll.dice.join(' + ')+(roll.bonus?' '+(roll.bonus>0?'+':'')+roll.bonus:'')+' = '+roll.total);
  else if (!s.stale) show(views.eventText(action)+' · #'+ack.rev);
  if (action==='marker') paint();
}

async function library() {
  return workshop ||= await import('./workshop.mjs');
}
async function newGame() {
  const modules=(await library()).library();
  s.check();
  dialog('new',t('建立戰役'),views.newGame(modules),{modules});
}
async function card() {
  const {cards}=await library();
  const {actors}=await import('./performer.mjs');
  const game=s.game?.game;
  const people=await actors(W).catch(()=>{show(t('無法讀取餘溫角色，仍可填寫角色卡。'),true);return [];});
  s.check();
  if (game!==s.game?.game || !live()) return;
  cardSources={cards:cards(),actors:people};
  dialog('card',t('加入角色卡'),views.cardForm(cardSources.cards,people));
}
function source(form) {
  const [type,n]=form.elements.source.value.split('-');
  const c=type==='actor'?cardSources.actors[n]:cardSources.cards[n];
  form.elements.namedItem('name').value=c?.name||'';
  form.elements.title.value=c?.title||'';
  form.elements.kind.value=type==='actor'||c?.kind==='ai'?'ai':'human';
  attrs.forEach((k,i)=>{form.elements[k].value=c?.attrs?.[k]??(i<3?1:0);});
}
async function invite() {
  const g=s.game;
  const candidates=await L.friends();
  s.check();
  if (s.game?.rev!==g.rev || s.game?.game!==g.game) throw fault('LINK_TABLE_STALE');
  const list=candidates.filter(p=>!g.people.some(m=>m.pid===p.id));
  dialog('invite',t('邀請好友'),list.length?h`<p>${t('接受邀請的好友可以看到這場戰役過去的公開紀錄。')}</p>
    ${list.map(p=>h`<div class="line"><b>${p.nickname} ${p.remark&&' · '+p.remark}</b>${btn('inviteFriend',t('發出邀請'),'soft',p.id)}</div>`)}`:
    h`<p>${t('沒有可邀請的好友。請先到真人聊天加入好友。')}</p>`);
}
async function readNotes(review=false) {
  const game=s.game.game;
  const epoch=s.generation;
  await s.refresh(true);
  s.check(epoch);
  if (s.game?.game!==game) return;
  const n=s.game.notebook;
  const conflict=draftNote&&draftNote.rev!==n.rev;
  const choice=review&&conflict;
  const body=draftNote?.body??n.body;
  const base=choice?n.rev:draftNote?.rev??n.rev;
  if (choice) draftNote.rev=n.rev;
  dialog('note',t('私人筆記'),h`<form data-form="note">
    <p>${t('僅你可見，儲存在這場雲端戰役。草稿在離開戰役前暫存於此視窗。')}</p>
    ${conflict&&h`<section class="panel comparison"><b>${t('其他裝置的新版本')} · v${n.rev}</b>
      <p class="reading">${n.body}</p>${btn('useNew',t('採用這一版'))}</section>`}
    ${label(t('我的草稿')+' · v'+base,area('body',12000,body,9,false))}
    ${conflict&&!review?btn('compare',t('保留草稿並核對'),'primary'):submit(choice?t('以編輯後的內容更新'):t('儲存'))}
  </form>`,{known:base,remote:n});
}
async function saveNotes(body) {
  const p_game=s.game.game,p_known=modal.known;
  draftNote={rev:p_known,body};
  try {
    const r=await s.call('notebook',{p_game,p_known,p_text:body});
    if (s.game?.game!==p_game) return;
    s.game.notebook={rev:r.rev,body};
    if (draftNote?.body===body) {
      draftNote=null;
      closeModal();
      show(t('筆記已儲存')+' · v'+r.rev);
    } else if (draftNote) {
      draftNote.rev=r.rev;
      if (modal?.kind==='note') modal.known=r.rev;
      show(t('仍有新的編輯尚未儲存。'));
    }
  } catch (e) {
    if (e.code==='LINK_TABLE_NOTE'&&modal?.kind==='note') await readNotes();
    throw e;
  }
}
async function aiOptions(seat) {
  const g=s.game;
  if (!g.readyAI || g.phase!=='active') throw fault('LINK_TABLE_STALE');
  const performer=await import('./performer.mjs');
  const c=seat?current(g):null;
  if (seat && (!c?.ai||!c.mine||c.seat!==seat)) throw fault('LINK_TABLE_STALE');
  const all=seat?await performer.actors(W):[];
  s.check();
  if (s.game?.game!==g.game||s.game?.rev!==g.rev || !live()) throw fault('LINK_TABLE_STALE');
  const choices=all.filter(p=>p.name===c?.name || actorBindings.get(c?.name)===p.id);
  const binding=actorBindings.get(c?.name);
  const selected=choices.find(p=>p.id===binding);
  dialog('perform',seat?t('AI 玩家演出'):t('AI 主持人'),h`<form data-form="perform">
    ${seat?h`<h3>${c.name} · ${c.title}</h3>
      ${label(t('模型與人設來源'),select('actor',[['',t('只使用這張卡與預設模型')],...choices.map((p,i)=>[p.id,p.name+' · '+(i+1)])],selected?.id||'',false))}
      ${label(t('只供本次演出的性格、語氣與關係'),area('style',360,selected?.excerpt||'',4,false))}
      <small>${t('請檢查這段文字，不要放入個資。模型只會收到這段人設與授權的戰役內容。')}</small>`:
      h`<p>${t('主持人模型會收到場景真相、主持筆記、在場人物的秘密與公開進度。若有任何內容不能交給模型，請改用手寫旁白。')}</p>`}
    ${submit(t('確認模型與費用'))}</form>`,{seat,choices});
}
async function previewRoute(data) {
  const {seat,rev,choices}=modal;
  const actor=choices.find(a=>a.id===data.actor);
  aiStop=new AbortController();
  const signal=aiStop.signal;
  const performer=await import('./performer.mjs');
  const r=await performer.route(W,actor?.id,signal);
  if (signal.aborted || rev!==s.game?.rev || !live()) return;
  ai={seat,rev,cid:actor?.id||'',actor,style:data.style,expectedRoute:r};
  dialog('models',t('確認模型與費用'),h`<h3>${r.provider} · ${r.model}</h3>
    ${r.fallback&&h`<p class="error">${t('角色綁定的模型無法使用。這次會改用上方服務。')}</p>`}
    <p>${r.mode==='official'?t('使用餘溫官方額度，依聊天規則計費。'):t('由你設定的供應商計費，不扣虹幣。')}</p>
    <p>${t('只會產生一份草稿，需預覽確認才會發到團內。取消不會退回已用的額度。')}</p>
    <div class="row">${btn('close',t('取消'))}${btn('generate',t('產生一次草稿'),'primary')}</div>`);
}
async function perform() {
  const req=ai,signal=aiStop.signal;
  const performer=await import('./performer.mjs');
  if (signal.aborted) return;
  try {
    const line=await performer.draft({...req,signal,W,session:s,locale:lang()});
    if (signal.aborted) return;
    dialog('draft',t('演出草稿'),h`<form data-form="draft">
      <p>${t('請先核對人設、個資與劇透。發送後會標註 AI，所有團員都能看到。')}</p>
      ${label(req.seat?current(s.game).name:t('旁白'),area('text',req.seat?800:1500,line,7))}
      ${submit(t('發送給全團'))}</form>`);
  } catch (err) {
    if (signal.aborted) return;
    if (err.status===409) throw fault('AI_GONE');
    throw err.code?err:fault('MODEL');
  }
}
async function showVoice() {
  if (s.L.protectedMode()) throw fault('LINK_CALL_PROTECTED');
  if (!voice) {
    const {VoiceRoom}=await import('./voice.mjs');
    s.check();
    if (!s.game||s.game.phase==='finished') return;
    voice=new VoiceRoom(s,$('#audio'),updateVoice);
  }
  dialog('voice',t('語音房'),views.voiceBody(voice));
}
function confirmStop() {
  const pending=s.pending;
  if (!pending || s.busy) return;
  dialog('uncertain',t('尚未確認這次操作'),h`<p>${t('伺服器可能已經完成這次操作。停止重試只會清除本機的重試資料，不會撤銷已送出的內容。再次操作前請先檢查戰役紀錄。')}</p>
    <div class="row">${btn('close',t('取消'))}${btn('yes',t('停止重試'),'warn')}</div>`,
    {proceed:()=>{
      if (pending!==s.pending) throw fault('RETIRED');
      s.stopRetry();
      closeModal();
      drawStatus();
      show(t('已停止重試，請先核對戰役紀錄。'));
    }});
}
async function back() {
  if (!s.alive) { W.back(); return; }
  if (modal) { dismiss(); return; }
  if (work) {
    if (workshop.back(work)) return;
    work=null;
    paint(true);
    s.resume();
    return;
  }
  if (s.pending) return confirmStop();
  if (s.target && draftNote) {
    confirmAction(t('仍有未儲存的筆記'),t('返回清單會捨棄這份本機草稿。'),()=>s.open(),t('捨棄草稿'));
  } else if (s.target) await s.open();
  else W.back();
}

async function action(key,id,el) {
  const g=s.game,n=Number(id),c=g&&current(g);
  const row=s.list.find(x=>x.game===id);
  if (key==='back') return back();
  if (key==='yes') return modal.proceed();
  if (key==='stopRetry') return confirmStop();
  if (key==='retry') {
    const r=await s.retryCommand();
    if (s.alive) show(t('已確認')+' · #'+r.rev);
    return;
  }
  if (key==='refresh') return s.refresh(true);
  if (s.pending) throw fault('PENDING');
  if (key==='connect') return s.connect();
  if (key==='open'&&row) return s.open(row.game);
  if (key==='older') return s.older();
  if (key==='new') return newGame();
  if (key==='club') return W.go('TrpgClub.html',el);
  if (key==='workshop') {
    const m=await library();
    s.check();
    if (!live()) return;
    work=m.create({view,show,dialog,confirmAction,closeModal,report,guard:()=>s.check(),scroll:()=>{stage.scrollTop=0;}});
    s.pause();
    paint(true);
    return;
  }
  if (key==='roster'&&row?.host) {
    const roster=await s.call('roster',{p_game:id});
    dialog('roster',t('管理成員'),views.roster(roster.people,row),{record:{...row,rev:roster.rev},people:roster.people});
    return;
  }
  if (key==='kick') {
    const record=modal?.record||g;
    const person=(modal?.people||g?.people)?.find(p=>p.pid===id);
    if (!person || !record) return;
    return confirmAction(person.name,person.status==='invited'?t('確定收回邀請？'):t('移出後將一併移除對方的角色卡，所有成員需重新授權。'),
      ()=>write('kick',{pid:id},record));
  }
  if (key==='join'&&row) return confirmAction(row.title,t('加入後，團員會看見你的暱稱、角色卡與發言。歷史紀錄在退出後仍會保留。'),()=>write('join',{},row),t('加入'));
  if (key==='leave') {
    const record=row||g;
    if (!record) return;
    return confirmAction(record.status==='invited'?t('婉拒邀請'):t('退出戰役'),record.status==='invited'?record.title:t('將移除你的角色卡，且無法查看戰役或私人筆記。已公開的紀錄仍保留。'),()=>write('leave',{},record));
  }
  if (!g) return;
  if (key==='tab') return changeTab(id);
  if (key==='invite') return invite();
  if (key==='inviteFriend') return write('invite',{pid:id});
  if (key==='card') return card();
  if (key==='consent') return g.consent?write('consent',{on:false}):
    confirmAction(t('模型授權'),t('授權範圍包括本團公開資料與授權期間的演出，服務由各團員自行選擇。可隨時撤回，已送出的內容無法收回。'),()=>write('consent',{on:true}),t('同意本團使用 AI'));
  if (key==='drop') return confirmAction(t('收回角色卡'),g.cards.find(p=>p.seat===n)?.name,()=>write('drop',{seat:n}));
  if (['start','pause','resume'].includes(key)) return write(key);
  if (key==='voice') return showVoice();
  if (key==='enterVoice') return voice.enter(true,$('#sheetBody [data-voice-relay]').checked);
  if (key==='audio') return voice.resumeAudio();
  if (key==='dice') return dialog('dice',t('自由擲骰'),views.diceForm());
  if (key==='check') return dialog('check',t('檢定'),views.checks(g));
  if (key==='roll') return write('check',{seat:c.seat,attr:id});
  if (key==='rest'||key==='pass') return write(key,{seat:n});
  if (key==='spot') return write('spot',{seat:c.seat,i:n});
  if (key==='act') return textAction('act',t('描述行動'),800,t('全團可見，發言不會結束回合。'),'',{seat:n});
  if (key==='say') return textAction('say',t('場外聊天'),1000,t('團員可見，不會交給 AI。'));
  if (key==='note') return readNotes();
  if (key==='compare') return readNotes(true);
  if (key==='useNew') return confirmAction(t('採用其他裝置的版本'),t('會捨棄目前的本機草稿。'),async()=>{
    draftNote=null;
    await readNotes();
  });
  if (key==='report') return textAction('report',t('檢舉原因'),240,'#'+n,'',{at:n});
  if (key==='narrate') return textAction('narrate',t('寫旁白'),1500,t('請先檢查劇透，發言會寫入公開紀錄。'));
  if (key==='npc') return textAction('npc',g.scene.npcs[n].name,1500,t('以這名人物的身分發言。'),'',{idx:n});
  if (key==='perform') return aiOptions(n);
  if (key==='generate') return perform();
  if (key==='mark') { mode=mode?'':'marker'; paint(); return; }
  if (key==='cell') return dialog('cell',views.cellName(n),views.cellInfo(g,n,mode));
  if (key==='marker'||key==='move') return write(key,{x:n%12,y:Math.floor(n/12),...key==='move'?{seat:c.seat}:{}});
  if (key==='choose') { chosen=n; paint(); return; }
  if (key==='link') return write('link',{i:chosen,j:n});
  if (key==='history') {
    if (count>=s.events.length) await s.older();
    count+=24; paint(); return;
  }
  if (key==='save') {
    const epoch=privacyEpoch;
    const data=await s.call('save',{p_game:g.game,p_at:n});
    if(!live()||epoch!==privacyEpoch||s.stale||s.game?.game!==g.game)return;
    snapshot=data;
    dialog('save',snapshot.label,views.snapshot(snapshot)); return;
  }
  if (key==='postcard'&&snapshot?.data?.board?.atlas&&modal?.kind==='save') {
    const prior=modal,save=snapshot;
    const {postcard}=await import('./postcard.mjs');
    const blob=await postcard(save);
    if(!live()||s.stale||prior!==modal||save!==snapshot)return;
    const url=URL.createObjectURL(blob);
    try {
      const preview=new Image();
      preview.src=url;
      await preview.decode();
      if(preview.naturalWidth!==1600||preview.naturalHeight!==1280)throw fault('FILE');
    } catch { URL.revokeObjectURL(url);throw fault('FILE'); }
    if(!live()||s.stale||prior!==modal||save!==snapshot){URL.revokeObjectURL(url);return;}
    dialog('postcard',t('戰役紀念圖'),h`<img class="postcard" src="${url}" alt="${t('戰術地圖')}">
      <small>${t('圓形編號為隊員，菱形為人物，金點為調查點，星形為全團標記。')}</small>
      <p>${t('只存這張圖到一般相簿，不含姓名或發言。離團後仍會保留，啟用雲端相簿後可隨相簿備份。')}</p>
      <div class="row">${btn('close',t('取消'))}${btn('collectCard',t('確認存入相簿'),'primary')}</div>`,
      {save,blob,url,id:uuid()});
    return;
  }
  if (key==='collectCard'&&modal?.kind==='postcard') {
    const record=modal;
    await import('../album-store.js');
    if(!live()||s.stale||modal!==record)return;
    const check=await s.call('save',{p_game:record.game,p_at:record.save.rev});
    if(!live()||s.stale||modal!==record||JSON.stringify(check.data)!==JSON.stringify(record.save.data))throw fault('LINK_TABLE_STALE');
    s.check();
    try {
      await window.WarmthAlbum.add(record.blob,{id:record.id,name:'WARMTH TABLE · '+t('戰役紀念圖'),src:'table'});
    } catch { throw fault('LOST'); }
    if(live()&&modal===record){closeModal();show(t('已存入一般相簿。'));}
    return;
  }
  if (key==='archive'&&snapshot) {
    const save=snapshot;
    const data=save.data;
    const text=['WARMTH TABLE · '+data.title,save.label,data.module,data.scene?.name,data.scene?.read,
      ...data.clues.map(c=>c.name+' · '+c.text),data.ending?.name,data.ending?.text].filter(Boolean).join('\n\n');
    dialog('archive',t('收藏到虛擬檔案'),h`<form data-form="archive">
      <p>${t('只儲存下方的文字。退出戰役後仍保留副本，開啟雲端備份時會隨存檔備份。')}</p>
      ${label(t('名稱'),input('title',100,(data.title+' · '+save.label+' #'+save.rev).slice(0,100)))}
      <p class="reading">${text}</p>${submit(t('確認收藏'))}
    </form>`,{id:uuid(),save,text});
    return;
  }
  if (key==='files') return W.go('Files.html',el);
  if (key==='brief'&&modal?.kind==='archived'&&live()) return W.go('Flow.html#table='+encodeURIComponent(modal.file),el);
  if (key==='exportSave'&&snapshot) return download(snapshot.label,{format:'warmth.table.public/1',...snapshot});
  if (key==='checkpoint') return textAction(key,t('新增紀錄點'),48);
  if (key==='finish') return textAction(key,t('自訂結局並結團'),800,t('確認後將封存本團，無法再進行任何回合。'));
  if (key==='travel'||key==='finale') {
    const route=(key==='travel'?g.scene.exits:g.scene.finales).find(x=>x.i===n);
    return confirmAction(route.label,key==='travel'?t('確定帶領全團前往下一幕？'):t('選定結局後將封存本團。'),()=>write(key,{i:n},g));
  }
  if (key==='atlas') return openChart(g);
  if (key==='secrets') {
    const d=await s.call('director',{p_game:g.game});
    if (s.game?.rev!==d.rev || g.rev!==d.rev) throw fault('LINK_TABLE_STALE');
    dialog('secrets',t('主持資料'),views.secrets(g,d));
    return;
  }
  if (key==='reveal') return confirmAction(t('公開線索'),t('將公開這條線索給所有團員，無法收回。'),()=>write('reveal',{i:n},g));
}
function required(value) {
  if (!value?.trim()) throw fault('REQUIRED');
  return value.trim();
}
async function sendForm(form) {
  const values=Object.fromEntries(new FormData(form)),kind=form.dataset.form;
  if (s.pending) throw fault('PENDING');
  if (kind==='create') return s.create(required(values.title),values.rules,modal.modules[Number(values.story)]);
  if (kind==='card') {
    const name=required(values.name);
    const actor=values.source.startsWith('actor-')&&cardSources.actors[Number(values.source.split('-')[1])];
    const ai=values.kind==='ai';
    remember=actor&&ai?{actor:actor.id,name}:null;
    const points=Object.fromEntries(attrs.map(k=>[k,Number(values[k])]));
    return write('card',{name,title:values.title.trim(),ai,attrs:points});
  }
  if (kind==='dice') return write('dice',{count:+values.count,sides:+values.sides});
  if (kind==='pin') return write('pin',{i:+values.i,x:+values.x,y:+values.y});
  if (kind==='archive') {
    const record=modal;
    // Verify membership and re-read this immutable revision before copying it.
    const current=await s.call('save',{p_game:record.game,p_at:record.save.rev});
    if (!live()||modal!==record||JSON.stringify(current.data)!==JSON.stringify(record.save.data)) throw fault('LINK_TABLE_STALE');
    await W.api('/api/core/files',{body:{op:'create',kind:'table',id:record.id,title:required(values.title),text:record.text}});
    if (modal===record&&live())dialog('archived',t('已收藏'),h`<p>${t('可在工作空間的虛擬檔案查看、另存副本或選取片段。')}</p>${btn('files',t('開啟虛擬檔案'),'primary')}${btn('brief',t('戰役助理'))}`,{file:record.id});
    return;
  }
  if (kind==='note') return saveNotes(values.body);
  if (kind==='perform') return previewRoute(values);
  if (kind==='draft') {
    if (!ai || ai.rev!==s.game?.rev || !s.game.readyAI) throw fault('LINK_TABLE_STALE');
    const text=required(values.text);
    const req=ai;
    const performer=await import('./performer.mjs');
    await performer.checkActor(W,req.actor);
    if (!live() || req!==ai || !s.game?.readyAI || ai.rev!==s.game.rev) throw fault('LINK_TABLE_STALE');
    return ai.seat?write('act',{seat:ai.seat,ai:true,text}):write('narrate',{ai:true,text});
  }
  if (kind==='text') {
    const text=required(values.text),op=modal.kind;
    if (op==='report') {
      await s.call('report',{p_game:modal.game,p_at:modal.at,p_reason:text});
      closeModal();show(t('已收到檢舉。'));return;
    }
    if (op==='npc') return write(op,{i:modal.idx,text});
    if (op==='act') return write(op,{seat:modal.seat,ai:false,text});
    if (op==='narrate') return write(op,{text,ai:false});
    if (['say','checkpoint','finish'].includes(op)) return write(op,{text});
  }
}

root.addEventListener('click',e=>{
  const el=e.target.closest('button[data-act]');
  if (!el) {
    const pins=e.target.closest('.pins');
    if (pins && s.game?.phase==='active') {
      const box=pins.getBoundingClientRect();
      const coord=pct=>Math.max(0,Math.min(100,Math.round((pct*100-6)/.88)));
      run(()=>write('pin',{i:chosen,x:coord((e.clientX-box.left)/box.width),y:coord((e.clientY-box.top)/box.height)}));
    }
    return;
  }
  e.preventDefault();
  const {act,id=''}=el.dataset;
  if (act==='modules'&&!working&&live()&&!work?.doc&&!modal&&!s.target) { W.go('Modules.html',el); return; }
  if (act==='close') { dismiss(); return; }
  if (act==='zoomGrid'&&!working) {
    root.classList.toggle('map-large');
    return;
  }
  if (modal?.kind==='atlas'&&act.startsWith('map'))return actChart(act,id,e);
  if (act==='collectCard'&&!e.isTrusted) return;
  if (act==='mute') return voice?.mute();
  if (act==='leaveVoice') { voice?.leave(); return; }
  if (!s.alive) { if (act==='back') W.back(); return; }
  if (!live()) return;
  if (act==='yes' && work) return run(()=>modal.proceed());
  if (work && act!=='back') return run(()=>workshop.action(work,act,id,el));
  run(()=>action(act,id,el),act==='generate'?t('正在寫演出草稿…'):'');
});
root.addEventListener('submit',e=>{
  e.preventDefault();
  if (!live()) return;
  if (!work) run(()=>sendForm(e.target));
});
root.addEventListener('input',e=>{
  const el=e.target;
  if (!live()) return;
  if (work) { workshop.input(work,el);return; }
  if (modal?.kind==='note'&&el.name==='body') draftNote={rev:modal.known,body:el.value};
});
root.addEventListener('change',e=>{
  const el=e.target;
  if (!live()) return;
  if (work) { run(()=>workshop.change(work,el));return; }
  if (el.name==='brush'&&modal?.kind==='atlas') {
    const draft=modal.editor;
    if(!working&&!s.pending&&draft.valid(s.game)&&draft.pane==='draw'){
      draft.brush=el.value;drawChart();
    }
    return;
  }
  if (el.name==='story'&&modal?.modules) set($('#blurb'),views.blurb(modal.modules[el.value]));
  if (el.name==='source'&&cardSources) source(el.form);
  if (el.name==='actor'&&modal?.choices)
    el.form.elements.namedItem('style').value=modal.choices.find(c=>c.id===el.value)?.excerpt||'';
});
sheet.addEventListener('cancel',e=>{e.preventDefault();dismiss();});
document.addEventListener('warmth:lang',()=>paint());
document.addEventListener('keydown',gridKeys);
document.addEventListener('keydown',e=>{
  if (e.key==='Escape'&&!sheet.open&&!e.defaultPrevented) {e.preventDefault();run(back);}
});
window.addEventListener('pagehide',()=>s.pause());
window.addEventListener('offline',()=>{
  if (privacyPause()) show(t('網路已中斷，私人資料已關閉。'),true);
  if (s.me && s.enabled) {s.stale=true;drawStatus();}
});
window.addEventListener('online',()=>s.plan(0));
// OS gestures and hardware back first close a dialog, editor or campaign.
const previousBack=W.handleBack;
W.handleBack=()=>{
  if (s.alive && (modal||work||s.target||s.pending||working)) {
    if (modal) dismiss();
    else if (!working) run(back);
    return true;
  }
  return !!previousBack?.();
};
W.hasBack=()=>true;
W.onOwnerChange(()=>s.close());
function workshopEntry(){
  if(location.hash!=='#workshop'||!live()||working)return;
  history.replaceState(history.state,'',location.pathname+location.search);
  if(!work&&!modal&&!s.target&&!s.pending)run(()=>action('workshop'));
}
window.addEventListener('hashchange',workshopEntry);
W.onVisibility(visible=>{
  if (visible && !work) s.resume();
  if (visible && work && !work.doc && !modal) { work.source=workshop.library();paint(); }
  if (visible) workshopEntry();
  else s.pause();
});
paint();

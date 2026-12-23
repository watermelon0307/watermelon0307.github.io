import {h,set} from '../shared/markup.mjs';
import {AirSession,fault,mayWrite,seatFor,canInvite,crewIntent,crewCurrent,regulars,shiftPairs,shiftIntent,shiftCurrent} from './session.mjs';
import {openBookmarks} from './bookmarks.mjs';
import {ReplayDeck,pageSize,stampMs} from './replay.mjs';
import {ScorePlayer,deckAt} from './music.mjs';
import {lang,t} from './strings.mjs';
import * as v from './views.mjs';
import * as poll from './poll.mjs';
import * as box from './questions.mjs';
import {Audition} from './audition.mjs';
const {button,submit,tool}=v;

const W=window.WOS,L=window.WarmthLink,$=q=>document.querySelector(q);
const root=$('#air'),paper=$('#paper'),sheet=$('#sheet'),bottom=$('#controls');
const progress=$('#progress'),notice=$('#notice'),uncertain=$('#uncertain');
const s=new AirSession(L,()=>W.isCurrentProfile(),notify);
const music=new ScorePlayer(()=>renderMusic(true));
let voice,interval,noticeTimer,modal=null,task=null,renderKey='',lastFeed='',lastMix='';
let castRetry=null,unsent=null,scriptRetry=null;
// No text or file names persist across shows. A mark is local to this
// rendering and only appears after a server receipt (including a retry).
const aired=new Map();
const marks=row=>aired.get(row.id+'-'+row.rev)||new Set();
const local=()=>s.enabled&&s.alive&&W.isCurrentProfile();
const active=d=>local()&&modal===d&&(!d.show||d.show.id===s.show?.id&&d.show.scope===s.show?.scope)&&
  (!d.writer||mayWrite(s.show,d.show,s.time()))&&
  (!d.poll||poll.matches(s.show,d.show))&&
  (!d.crewPlan||crewCurrent(s,d.crewPlan))&&
  (!d.shiftPlan||shiftCurrent(s,d.shiftPlan))&&
  (!d.ticket||d.ticket===seatFor(s.show,d.peer)?.ticket&&
    d.accepted===seatFor(s.show,d.peer)?.active);
const all=()=>[...s.earlier||[],...s.show?.feed||[]];
const deck=()=>deckAt(s.show,s.time());
const preview=new Audition(music,{
  paint:paintSamples,
  restore:()=>{
    if(local()&&s.show?.phase==='live')music.sync(deck().cue,s.time());
  },
  failed:()=>error(fault('AUDIO'))
});
const trackFor=button=>button.dataset.id||button.form?.elements.track?.value;
function paintSamples(){
  const cut=preview.current;
  const controls=sheet.querySelectorAll('button[data-act=sample]');
  let found=false;
  for(const button of controls){
    const track=trackFor(button);
    const here=!!cut&&cut.track===track;
    const label=here?(cut.playing?t('停止試聽'):t('準備中…')):t('試聽 8 秒');
    if(here){
      found=true;
      button.dataset.state=cut.playing?'playing':'loading';
    }else delete button.dataset.state;
    const word=button.querySelector('span');
    if(word.textContent!==label)word.textContent=label;
    button.setAttribute('aria-label',(here?t('停止試聽'):label)+' · '+v.song(track));
  }
  if(cut&&!found)preview.end();
}
function sample(button,d){
  const track=trackFor(button);
  const valid=()=>d&&active(d)&&s.show?.phase==='live'&&sheet.open&&
    (['pollNew','pollView','tracks','queue','pickPlaylist','checkPlaylist','keepPlaylist'].includes(d.type)||d.cue?.track===track)&&!document.hidden;
  if(!valid()||!v.song(track))return;
  if(!music.level)return status(t('配樂音量為零。請先回到現場調高配樂音量。'),true);
  status();
  return preview.toggle(track,valid);
}
let renderedIndex=-1;
const require=(ok,code='REQUIRED')=>{if (!ok)throw fault(code);};
const text=v=>{require(v?.trim());return v.trim();};
const cached=new WeakMap();
function patch(el,content){
  const key=content?.html;
  if (key!=null && cached.get(el)===key) return;
  set(el,content);
  cached.set(el,key);
}
function status(msg='',error=false){
  clearTimeout(noticeTimer);
  const el=sheet.open?$('#feedback'):notice;
  el.textContent=msg;
  el.classList.toggle('bad',error);
  el.hidden=!msg;
  if (msg) noticeTimer=setTimeout(()=>{el.hidden=true;el.textContent='';},7200);
}
function error(e) {
  if (local()&&e.code!=='RETIRED' && e.name!=='AbortError') status(v.message(e),true);
}
function close() {
  preview.end();
  const d=modal;
  modal=null;
  if (d) {
    clearTimeout(d.timer);
    d.controller.abort();
    if(d.type==='replay')music.release();
  }
  if (sheet.open) sheet.close();
  sheet.replaceChildren();
}
function dialog(type,title,content,data={}){
  if (!local()) return;
  preview.end();
  const prev=modal;
  const d={type,show:s.show,controller:new AbortController(),mixIndex:s.show?deck().index:-1,...data};
  if(['actor','station','parts','brief','prompt','publish'].includes(type))d.writer=true;
  prev?.controller.abort();
  clearTimeout(prev?.timer);
  modal=d;
  status();
  set(sheet,h`<div class="line cap"><h2 id="caption">${title}</h2>${tool('close',t('關閉'),'close')}</div>
    <div role="alert" id="feedback" hidden></div><div id="body"></div>`);
  set($('#body'),content);
  paintSamples();
  if (!sheet.open)sheet.showModal();
  sheet.scrollTop=0;
  return d;
}
function yes(title,content,done,label=t('確認')){
  return dialog('confirm',title,h`${content}<div class="row">
    ${button('close',t('取消'))}${button('yes',label,'primary')}</div>`,{done});
}
function lock(){
  const busy=!!task||!!s.busy;
  root.setAttribute('aria-busy',String(busy));
  root.querySelectorAll('button,select,input,textarea').forEach(el=>{
    if (['leave','silence','close','cancelLoad'].includes(el.dataset.act)) return;
    const pending=!!s.pending&&!['retry','forget','yes','back','refresh'].includes(el.dataset.act);
    el.disabled=busy||pending;
  });
  uncertain.hidden=!s.pending;
  if (s.pending)patch(uncertain,v.receipt());
  else {uncertain.replaceChildren();cached.delete(uncertain);}
  progress.hidden=!busy;
  progress.textContent=busy?task?.hint||t('處理中…'):'';
}
async function run(fn,hint=''){
  if (task||!local())return;
  const token=task={hint};
  lock();
  try{ await fn(); }
  catch(e){if (token===task)error(e);}
  finally {if (token===task) {task=null;lock();}}
}
function release(){
  clearInterval(interval);
  preview.end(false);
  music.release();
  voice?.leave();
  close();
  status();
  paper.replaceChildren();
  bottom.replaceChildren();
  cached.delete(bottom);
  aired.clear();
  lastFeed=renderKey=lastMix='';
}
function renderVoice(err){
  if (!local()||!s.show||!$('#onmic'))return;
  if (err)error(err);
  patch($('#onmic'),v.speech(s.show,voice,L.protectedMode()));
  lock();
}
function renderMusic(force=false) {
  if (!local()||!s.show||!$('#mixer'))return;
  const now=deck(),cue=now.cue,playing=!!cue;
  const key=[s.show.phase,playing,cue?.seq,now.queue.join('/'),music.on,s.show.edition].join('|');
  if (key!==lastMix || force) {
    if (s.show.phase==='live') {
      renderedIndex=now.index;
      patch($('#mixer'),v.mixer(s.show,music,playing,now));
      if(modal?.type==='pollView'&&s.show.poll?.stage==='closed'&&active(modal)){
        // A text seat may start or end while the tally is open. Only
        // the selected track is eligible, and permissions stay current.
        modal.show=s.show;
        modal.mixIndex=now.index;
        patch($('#body'),poll.view(s.show,now));
      }
      if(s.show.mix?.v===1&&(modal?.type==='queue'||modal?.type==='tracks'&&s.show.host)){
        // Keep the visible ordering and its revision together. A listener's
        // unsent request and an inspected post must stay exactly as reviewed.
        modal.show=s.show;
        modal.mixIndex=now.index;
        patch($('#body'),modal.type==='queue'?v.setlist(s.show,now):v.library(true,s.show,now));
      }
      if(preview.current)paintSamples();
      if(music.on&&!preview.current?.held) music.sync(cue,s.time());
    } else $('#mixer').replaceChildren();
    lastMix=key;
    lock();
  }
  if(!playing||!$('#elapsed'))return;
  const seconds=Math.floor((s.time()-Date.parse(cue.cue))/1000);
  const total=Math.ceil(cue.lengthMs/1000);
  const clock=value=>(value<0?'−':'')+'0:'+String(Math.abs(value)).padStart(2,'0');
  $('#elapsed').max=total;
  $('#elapsed').value=Math.max(0,seconds);
  $('#position').textContent=clock(seconds)+' / '+clock(total);
}
function fillLog(first,earlier){
  const entries=all(),key=s.show.cursor+'|'+entries.length;
  if (lastFeed===key)return;
  const list=$('#feed');
  const anchor=[...list.children].find(el=>el.getBoundingClientRect().bottom>=paper.getBoundingClientRect().top);
  const prevY=anchor?.getBoundingClientRect().top;
  const nearEnd=paper.scrollTop+paper.clientHeight>=paper.scrollHeight-82;
  // Reuse the unchanged rows. Do not reset the currently edited message.
  const map=new Map([...list.children].map(node=>[Number(node.dataset.seq),node]));
  const keep=new Set(entries.map(item=>item.seq));
  for(const [seq,node] of map) if(!keep.has(seq)) node.remove();
  let before=list.firstElementChild;
  for (const e of entries) {
    const current=map.get(e.seq);
    const signature=JSON.stringify(e);
    if (current&&current.signature===signature) {before=current.nextElementSibling;continue;}
    const tpl=document.createElement('template');
    set(tpl,v.line(e));
    const next=tpl.content.firstElementChild;
    next.signature=signature;
    if (current)current.replaceWith(next);
    else list.insertBefore(next,before);
    before=next.nextElementSibling;
  }
  lastFeed=key;
  if (earlier&&anchor?.isConnected)paper.scrollTop+=anchor.getBoundingClientRect().top-prevY;
  else if (!first&&nearEnd&&!earlier)paper.scrollTop=paper.scrollHeight;
}
function render(why='fresh') {
  patch($('#mast'),v.bar(s));
  if (!s.alive){set(paper,v.gate(fault('AUTH')));return;}
  if (!s.enabled)return;
  if (s.error) {
    set(paper,v.gate(s.error));
  } else if (s.show) {
    const show=s.show;
    const initial=show.id!==renderKey;
    if (initial) {
      set(paper,v.layout());
      renderKey=show.id;
      interval=setInterval(()=>renderMusic(),500);
    }
    if (voice?.call && (!show.voice||show.phase!=='live'||L.protectedMode()||!voice.valid(voice.call))) voice.leave();
    if (show.phase!=='live'&&modal?.type!=='replay')music.release();
    if (modal&&!active(modal) || (modal?.show&&show.phase!==modal.show.phase) ||
        (modal?.reviewed&&modal.show.cursor!==show.cursor)) close();
    if(modal?.inbox&&!modal.stale&&modal.show.cursor!==show.cursor){
      if(!box.stillValid(show,modal))resetQuestions(modal);
      else modal.show=show;
    }
    if(modal?.type==='shifts'&&!task){
      const pairs=shiftPairs(show,s.time());
      if(!pairs.length)close();
      else {modal.show=show;patch($('#body'),v.shifts(show,pairs));}
    }
    if(modal?.type==='desk'&&!task){
      if(!canInvite(show,modal.multi))close();
      else {modal.show=show;patch($('#body'),v.deskChoice(show,modal.multi));}
    }
    if (modal?.type==='roster'&&!task) {
      modal.show=show;
      patch($('#body'),v.members(show));
    }
    if (modal?.item&&!all().some(e=>e.seq===modal.item.seq))close();
    patch($('#story'),v.story(show,s.time()));
    patch($('#heading'),v.heading(show,s.more));
    patch($('#pin'),v.pinned(show));
    patch($('#poll'),poll.summary(show));
    // The draft stays only in this frame and is never sent on reconnect.
    // A fresh projection must still authorize this member and this form.
    captureDraft();
    patch(bottom,v.composer(show));
    const f=$('#comment');
    if (f && unsent?.show===show.id && unsent.user===s.user &&
        [...f.elements.kind.options].some(o=>o.value===unsent.kind)) {
      if (f.elements.text.value!==unsent.value)f.elements.text.value=unsent.value;
      if (f.elements.kind.value!==unsent.kind)f.elements.kind.value=unsent.kind;
    }
    unsent=null;
    renderMusic(true);
    renderVoice();
    fillLog(initial,why==='earlier');
    if (initial)paper.scrollTop=0;
  } else if (s.appointments) {
    const keep=paper.scrollTop;
    patch(paper,v.agenda(s));
    paper.scrollTop=keep;
  } else if (s.lobby) {
    if(modal?.crewPlan&&!active(modal))close();
    if(modal?.type==='crewList'){
      if(regulars(s).length)patch($('#body'),v.crewList(s));
      else close();
    }
    const keep=paper.scrollTop;
    patch(paper,v.lobby(s));
    paper.scrollTop=keep;
  } else {
    set(paper,h`<p class="empty" role="status">${t('正在讀取節目單…')}</p>`);
  }
  lock();
}
function captureDraft(){
  const form=$('#comment');
  if (!form||!renderKey)return;
  unsent=form.elements.text.value ? {show:renderKey,user:s.user,kind:form.elements.kind.value,value:form.elements.text.value} : null;
}
function notify(why,obj) {
  if(obj?.name==='script'&&why==='receipt'&&scriptRetry&&obj.args.p_show===renderKey){
    const {row,index}=scriptRetry;
    aired.set(row.id+'-'+row.rev,marks(row).add(index));
  }
  if (!s.pending)castRetry=null;
  if (!s.pending&&(why==='closed'||why==='receipt'))scriptRetry=null;
  if (why==='voice'){voice?.wake();return;}
  if (why==='heartbeat'){renderMusic();return;}
  if (why==='receipt') {
    if (obj) {
      status();
      unsent=null;
      if (['chat','question','note'].includes(obj.args.p_act??obj.args.p_op)) {
        const field=$('#comment textarea');
        if(field?.value.trim()===obj.args.p_body.text)field.value='';
      }
      if(!(obj.name==='mix'&&['queue','tracks'].includes(modal?.type)&&
        ['append','up','down','drop'].includes(obj.args.p_op)))close();
    } else if (s.pending&&sheet.open) close();
    lock();
    return;
  }
  if (['paused','closed','loading','fault'].includes(why)){
    if (why==='closed'||why==='paused') task=null;
    if (why==='paused'||why==='fault'&&obj?.code==='NET')captureDraft();
    if (why==='closed'||why==='fault'&&obj?.code!=='NET'||s.target!==unsent?.show)unsent=null;
    release();
    cached.delete(paper);
    if (why==='closed'||why==='paused') {uncertain.hidden=true;progress.hidden=true;}
  }
  if (why==='fresh')voice?.wake();
  render(why);
}

function roomLink() {
  try {
    const key='warmth.air.open',raw=sessionStorage.getItem(key);
    if (!raw) return;
    sessionStorage.removeItem(key);
    const a=JSON.parse(raw);
    if (a.user===s.user&&a.at<=Date.now()&&Date.now()-a.at<15000&&/^[0-9a-f-]{36}$/.test(a.room)) return a.room;
  } catch {}
}
function back(){
  if (modal){close();return;}
  if (s.pending)return askForget();
  if (s.target&&s.enabled)return s.open(null,s.room,s.agenda?s.before:null,s.agenda);
  if (s.agenda&&s.enabled)return s.open(null,s.room,s.before);
  W.back();
}
function askForget() {
  yes(t('停止重試'),h`<p>${t('伺服器可能已完成操作。清除重試資料不會撤回已送出的內容。')}</p>`,
    ()=>{close();s.forget();});
}
async function enter(speaks,source,only){
  if (!voice) {
    const {VoiceChannel}=await import('../shared/voice.mjs');
    voice=new VoiceChannel(s,$('#streams'),renderVoice,{
      room:talk=>s.show?.voice&&s.show.phase==='live'&&(!talk||s.show.host||s.show.guest)&&s.show.id,
      fields:c=>({p_show:c.room,p_speaks:c.speaks}),rpc:'air_voice',directional:true
    });
  }
  require(s.show?.id===source.id&&source.scope===s.show.scope&&s.show.phase==='live'&&local(),'LINK_AIR_STALE');
  if (speaks)require(s.show.edition===source.edition,'LINK_AIR_STALE');
  close();
  await voice.enter(speaks,only);
}
function askVoice(talk,show){
  const title=talk?t('加入發言'):t('只聽語音');
  yes(title,h`<p>${show.title} · ${show.name}</p>
    <p>${talk?t('確認後會請求麥克風，聲音會傳給已連線的群友。'):t('你只會接收聲音，不要求麥克風。最多八位聽眾。')}</p>
    <p>${t('預設允許直連，對方可能得知你的網路位址。使用中繼時，服務商會看見你的網路位址。')}</p>
    <label class="tick"><input type="checkbox" data-voice-relay autocomplete="off">${t('這次僅使用中繼，無法使用時不直連')}</label>
    <small>${t('目前未保證跨網路連線。切到背景或權限變動時會停止。')}</small>`,
    ()=>enter(talk,show,$('#body [data-voice-relay]').checked),talk?t('確認開麥'):t('確認收聽'));
}
async function readySource(type,show,origin=null,source=null) {
  const m=await import('./program.mjs');
  if (!local()||s.show?.id!==show.id||source&&!active(source))return;
  if(source)require(show===s.show&&!source.stale,'POSITION');
  if (type==='calendar') {
    dialog(type,t('加入行事曆'),h`<form data-form="calendar">
      <b>${v.stamp(show.due)}</b>
      <label>${t('我的待辦名稱')}<input name="title" value="${'ANGEL FM · '+show.title}" maxlength="120" required></label>
      <small>${t('會在你的工作空間建立一份待辦，沿用待辦分享及備份設定。節目後續的變動不會改寫這份副本。')}</small>
      ${submit(t('加入行事曆'))}</form>`,{m});
    return;
  }
  const d=dialog('progress',t('準備中…'),h`<p id="amount">${t('讀取節目紀錄…')}</p>`,{reviewed:true});
  try {
    const a=await m.roundup(s,show,()=>active(d),count=>{
      if (active(d))$('#amount').textContent=t('已讀取')+' '+count;
    });
    if(!active(d))return;
    if (type==='replay') {
      if (!a.entries.length)throw fault('CHANGED');
      const deck=new ReplayDeck(a.entries);
      if(origin){
        const index=a.entries.findIndex(e=>e.kind===origin.kind&&e.seq===origin.id);
        require(deck.jump(index),'POSITION');
      }
      const r=dialog('replay',t('節目回看'),v.replay({deck,show,origin},music.level),{reviewed:true,deck,sound:false,origin});
      replay(r);
    } else {
      const doc=m.archive(a,{track:v.song,date:v.stamp(show.started)});
      dialog(type,t('存入虛擬檔案'),h`<form data-form="save">
        <label>${t('檔名')}<input name="title" maxlength="100" required value="${doc.title}"></label>
        <p>${t('只會複製節目標題、時間、主持稿和曲目。這是獨立副本，若已開啟雲端備份會一併保存。')}</p>
        <pre>${doc.text}</pre>${submit(t('確認保存'))}</form>`,{reviewed:true,m,doc});
    }
  }catch(e){if(active(d))close();throw e;}
}
function replay(r){
  if(!active(r))return;
  clearTimeout(r.timer);
  const d=r.deck;
  d.tick(performance.now());
  const key=[d.index,d.mode,d.speed,d.rolling,d.done,r.sound].join('|');
  if(key!==r.last){
    r.last=key;
    const focus=$('#replayButtons').contains(document.activeElement)?document.activeElement.dataset.act:null;
    for(const b of $('#remix').children)b.setAttribute('aria-pressed',String(b.dataset.id===d.mode));
    const sound=$('[data-act="replaySound"]');
    sound.setAttribute('aria-pressed',String(r.sound));
    sound.textContent=r.sound?t('關閉配樂'):t('開啟配樂');
    $('#replayOptions .level').hidden=!r.sound;
    $('#readRate').hidden=d.mode==='music';
    $('#replayHint').textContent=d.mode==='music'?t('只播當時聽得到的部分。切換或拖動後按播放。'):
      t('略過空白時間。調整讀稿速度不會改變配樂速度。');
    patch($('#currentLine'),v.replayLine(d));
    if(r.line!==d.index)$('#currentLine').scrollTop=0;
    r.line=d.index;
    patch($('#replayButtons'),v.replayButtons(d,r.sound));
    if(focus)($('#replayButtons [data-act="'+focus+'"]')||$('[data-act="rolling"]')).focus({preventScroll:true});
  }
  const range=$('#replaySeek'),elapsed=stampMs(d.at)+' / '+stampMs(d.duration);
  if(Number(range.max)!==d.duration)range.max=String(d.duration);
  if(Number(range.value)!==Math.floor(d.at))range.value=String(Math.floor(d.at));
  if($('#replayTime').textContent!==elapsed){
    $('#replayTime').textContent=elapsed;
    range.setAttribute('aria-valuetext',elapsed);
  }
  const cue=r.sound&&d.cue();
  if(cue)music.sync(cue,d.at);
  else if(music.now!=null)music.stop();
  if(d.rolling)r.timer=setTimeout(()=>replay(r),Math.min(240,Math.max(10,d.list[d.current].end-d.at)));
}
function lookup(r,page=0){
  if(!active(r))return;
  if(!page||!r.hits)r.hits=r.deck.find($('#replayFilter').value,$('#replayQuery').value);
  $('#replayFound').textContent=r.hits.length+' / '+r.deck.entries.length;
  set($('#replayResults'),v.replayResults(r.deck,r.hits,page));
}
function browse(r,open){
  r.deck.pause(performance.now());
  replay(r);
  $('#replayIndex').hidden=!open;
  const button=$('[data-act="replayLookup"]');
  button.setAttribute('aria-expanded',String(open));
  button.textContent=open?t('收起搜尋'):t('找段落');
  if(open){
    lookup(r);
    $('#replayQuery').focus();
    button.scrollIntoView({block:'start'});
  }else{
    $('#currentLine').focus({preventScroll:true});
    sheet.scrollTop=0;
  }
}
async function replayControl(key,id,r){
  if(!active(r)||r.type!=='replay'||r.enabling)return;
  const d=r.deck;
  status();
  if(r.marks)return r.marks.act(key,id);
  if(key==='replayMarks'&&r.show.bookmarks===1){
    browse(r,false);
    const region=$('#replayMarks');
    $('.review').hidden=true;region.hidden=false;
    const box=openBookmarks({
      session:s,show:r.show,deck:d,region,
      active:()=>active(r)&&r.marks===box,
      finish(){
        r.marks=null;
        region.hidden=true;region.replaceChildren();
        $('.review').hidden=false;
        browse(r,false);
      },
      expired(e){
        close();
        error(e.code==='LINK_AIR_ACCESS'?e:fault('POSITION'));
        s.plan(0);
      }
    });
    r.marks=box;
    return box.start();
  }
  if(key==='replayQuestions'&&r.origin){
    const {policy,row}=r.origin;
    close();
    return run(()=>loadQuestions(policy,null,row));
  }
  if(key==='replayLookup')return browse(r,$('#replayIndex').hidden);
  if(key==='replayPage'){
    const page=Number(id);
    if(Number.isInteger(page)&&page>=0&&page*pageSize<r.hits?.length){
      lookup(r,page);
      $('#replayResults button').focus({preventScroll:true});
      $('#replayIndex').scrollIntoView({block:'start'});
    }
    return;
  }
  if(key==='replayJump'){
    if(r.hits?.includes(Number(id))&&d.jump(Number(id)))browse(r,false);
    return;
  }
  if(key==='replayMode'){
    if(!d.modes.includes(id)||id===d.mode)return;
    d.select(id);
  }else if(key==='replaySound'){
    if(r.sound){
      if(d.mode==='music')d.pause(performance.now());
      music.release();r.sound=false;
    }
    else{
      r.enabling=true;
      status(t('準備中…'));
      try{
        if(!await music.enable()||!active(r))return;
        r.sound=true;
        status();
      }catch{
        if(!active(r))return;
        music.release();throw fault('AUDIO');
      }finally{r.enabling=false;}
    }
  }else if(key==='rolling'){
    if(d.rolling)d.pause(performance.now());
    else{
      if(d.mode==='music'&&!r.sound){
        await replayControl('replaySound','',r);
        if(!active(r)||!r.sound)return;
      }
      if(!$('#replayIndex').hidden)browse(r,false);
      d.play(performance.now());
    }
  }else if(key==='previous'||key==='advance')d.skip(key==='advance'?1:-1,performance.now());
  else return;
  replay(r);
}

async function openScripts(show,cursor){
  require(show.host&&show.phase==='live'&&show.mix?.script===1,'LINK_AIR_HOST');
  const d=dialog('progress',t('自編節目'),t('準備中…'),{writer:true});
  try{
    const m=await import('./script.mjs');
    if(!active(d))return;
    require(m.presenting(s.show,show),'LINK_AIR_HOST');
    const page=await m.choices(W,cursor);
    if(active(d)&&m.presenting(s.show,show))dialog('scripts',t('自編節目'),v.scripts(page,s.show.mix.playlist===1),{m,page,writer:true});
  }catch(e){if(active(d))close();throw e;}
}
async function handleScript(key,id,d){
  require(d&&active(d)&&d.m?.presenting(s.show,d.show),'LINK_AIR_HOST');
  const {m,row,file}=d;
  const list=(r,f)=>dialog('scriptList',t('自編節目'),v.scriptParts(f,marks(r),s.show.mix.playlist===1),{m,row:r,file:f,writer:true});
  if(key==='scriptRead'&&d.type==='scripts'){
    const selected=d.page.items[Number(id)];
    require(selected);
    const doc=await m.selectFile(W,selected);
    if(active(d))list(selected,doc);
    return;
  }
  if(key==='scriptBack'&&['scriptPreview','pickPlaylist'].includes(d.type))return list(row,file);
  if(key==='pickPlaylist'&&['scriptList','checkPlaylist'].includes(d.type)){
    require(s.show.mix.playlist===1,'CHANGED');
    const space=8-deck().queue.length;
    require(space>0,'LINK_AIR_FULL');
    return dialog('pickPlaylist',t('批次排歌'),v.pickPlaylist(file,space,d.indices),{m,row,file,space,writer:true});
  }
  if(key==='queuePlaylist'&&d.type==='checkPlaylist'){
    try{
      const ack=await m.submitPlaylist(W,s,d,()=>active(d),proof=>{scriptRetry=proof;});
      if(ack&&local()&&s.show?.id===d.show.id)status(t('已加入待播清單。'));
    }finally{if(!s.pending)scriptRetry=null;}
    return;
  }
  if(key==='scriptPart'&&d.type==='scriptList'){
    const index=Number(id);
    const part=m.partForAir(file.chapters[index]);
    return dialog('scriptPreview',t('發布前確認'),v.scriptPreview(s.show,part,marks(row).has(index)),
      {m,row,file,index,...part,writer:true});
  }
  if(key==='scriptSend'&&d.type==='scriptPreview'){
    try{
      const ack=await m.submitPart(W,s,d,()=>active(d),()=>{scriptRetry={row,index:d.index};});
      if(ack&&local()&&s.show?.id===d.show.id)status(t('已播出'));
    }finally{if(!s.pending)scriptRetry=null;}
    return;
  }
  throw fault('CHANGED');
}

// Retain only the authorized pair within the modal chain. The model
// projection takes primitive fields supplied by the host, never this object.
const replyState=d=>d?.letter?{inbox:true,letter:true,policy:d.policy,pair:d.pair,writer:true}:{};
function writeBack(d,draft,line){
  checkQuestion(d);
  dialog('qLetter',t('角色回信'),box.letter(d.pair,draft,line),{...replyState(d),m:d.m,draft});
}
async function cast(show,track,reply={}) {
  require(mayWrite(s.show,show,s.time()),'LINK_AIR_DESK');
  const d=dialog('progress',t('角色主持'),t('準備中…'),{writer:true,...reply});
  try {
    const m=await import('./program.mjs');
    if (!active(d)) return;
    const actors=await m.castList(W,d.controller.signal);
    const cue=track?Object.freeze({track,...m.songCard(track)}):null;
    if(active(d)){
      if(d.letter)checkQuestion(d);
      const form=v.actorSelect(actors,cue);
      dialog('actor',d.letter?t('角色回信'):cue?t('角色串場'):t('角色主持'),
        d.letter?h`<div class="passage">${v.messageCard(d.pair.question)}</div>${form}`:form,{actors,m,cue,...replyState(d)});
    }
  }catch(e){if(active(d))close();throw e;}
}
async function selectActor(form,d) {
  const actor=d.actors[Number(form.actor)],m=d.m;
  require(actor);
  if(d.letter){checkQuestion(d);box.signature(actor);}
  if (!d.cue&&form.method==='station'){
    const stations=await m.stations(W,actor,d.controller.signal);
    if(active(d))dialog('station',actor.name,v.stations(stations),{stations,actor,m,...replyState(d)});
  }else{
    const preview=await m.proposal(W,actor,d.controller.signal);
    if(active(d))dialog('brief',d.letter?t('角色回信'):t('主持稿'),v.preview(actor,preview,d.cue,d.letter),
      {preview,actor,m,cue:d.cue,...replyState(d)});
  }
}
function examine(d,draft){
  if(d.letter&&active(d))return writeBack(d,draft);
  if (active(d)) dialog('publish',t('發布前確認'),v.finalDraft(draft,d.cue),{draft,m:d.m,cue:d.cue});
}
async function perform(d) {
  const {show,actor,m,preview,content}=d;
  if(d.letter)checkQuestion(d);
  $('#feedback').hidden=false;
  $('#feedback').textContent=t('正在寫主持稿，可關閉取消。');
  try{
    const draft=await m.write({W,s,show,actor,preview,content,signal:d.controller.signal,current:()=>active(d),
      verifySource:d.letter?fresh=>box.verifySource(s,fresh,d.pair):null});
    examine(d,draft);
  } catch(e){
    if(d.letter&&active(d)&&e.code?.startsWith('LINK_')){resetQuestions(d,e);s.plan(0);return;}
    throw e;
  } finally {if(active(d))$('#feedback').hidden=true;}
}

// Never infer a question from nearby chat lines. The server returns the
// visible pair and a viewer-scoped cursor for this page.
function resetQuestions(d,reason){
  if(!active(d))return;
  // A role edit cannot return as an unsigned host draft. Abort in-flight
  // generation and drop the actor, source and text together.
  if(d.letter){close();status(v.message(reason||fault('LINK_AIR_STALE')),true);return;}
  if(d.pair){
    const text=$('#body [name=reply]')?.value??d.text??'';
    d.retry={seq:d.pair.question.seq,text};
  }
  d.show=s.show;d.stale=true;d.page=d.pair=d.text=null;
  status();
  $('#caption').textContent=t('提問箱');
  set($('#body'),box.refresh(reason));
  sheet.scrollTop=0;
}
async function loadQuestions(policy={},retry=null,row=null){
  const query=retry?{focus:retry.seq}:policy;
  const args=box.request(s.show,query);
  const d=dialog('questions',t('提問箱'),h`<p role="status">${t('處理中…')}</p>`,
    {inbox:true,policy,query,retry});
  if(!d)return;
  try{
    const data=await s.call('questions',args);
    if(!active(d)||d.stale)return;
    if(!box.stillValid(s.show,d))return resetQuestions(d);
    const page=box.read(d.show,query,data);
    const pair=page.items[0];
    if(retry&&pair&&!pair.answer&&s.show.host&&!s.show.muted&&s.show.phase==='live'){
      return answerForm(pair,policy,retry.text);
    }
    d.page=page;d.retry=null;
    set($('#body'),box.list(s.show,page));
    if(row){
      const node=$('#body [data-qid="'+row+'"]');
      node?.focus({preventScroll:true});
      node?.scrollIntoView({block:'nearest'});
    }
  }catch(e){
    if(!active(d)||d.stale)return;
    if(['LINK_AIR_ACCESS','LINK_AUTH','AUTH'].includes(e.code)){
      close();s.plan(0);
      throw e;
    }
    resetQuestions(d,e);
    if(e.code==='LINK_AIR_STALE')s.plan(0);
  }
}
function answerForm(pair,policy,draft=''){
  require(s.show?.inbox===1&&s.show.host&&!s.show.muted&&s.show.phase==='live'&&
    pair?.question&&!pair.answer,'LINK_AIR_ENTRY');
  return dialog('qReply',t('回答這一題'),box.form(pair,draft),{inbox:true,policy,pair});
}
function checkQuestion(d){
  require(d?.inbox&&!d.stale&&active(d)&&box.stillValid(s.show,d),'LINK_AIR_STALE');
}
async function questionAction(key,id,d){
  if(key==='questions'){
    if(id)require(d?.item?.kind==='question'&&d.item.seq===Number(id)&&active(d),'LINK_AIR_ENTRY');
    return loadQuestions(id?{focus:Number(id)}:{});
  }
  if(key==='qReload'){
    require(d?.inbox&&active(d),'LINK_AIR_STALE');
    if(d.stale)await s.refresh();
    if(active(d))return loadQuestions(d.policy,d.retry);
    return;
  }
  checkQuestion(d);
  if(key==='qPage'&&d.page)return loadQuestions(box.move(d.page,id));
  if(key==='qJump'&&d.page)return readySource('replay',s.show,box.replayPoint(s.show,d,Number(id)),d);
  if(key==='qRole'&&d.page){
    const pair=d.page.items.find(item=>item.question.seq===Number(id));
    require(s.show.host&&s.show.me===s.show.owner&&!s.show.muted&&s.show.phase==='live'&&
      pair&&!pair.answer,'LINK_AIR_ENTRY');
    return cast(s.show,null,{inbox:true,letter:true,pair,policy:d.policy});
  }
  if(key==='qAnswer'&&d.page)return answerForm(d.page.items.find(item=>item.question.seq===Number(id)),d.policy);
  if(key==='qReturn'&&d.pair)return loadQuestions(d.policy);
  if(key==='qEdit'&&d.type==='qReview'){
    if(d.letter)return writeBack(d,d.draft,d.line);
    return answerForm(d.pair,d.policy,d.text);
  }
  if(key==='qSend'&&d.type==='qReview'){
    const args=box.prepare(s.show,d.pair,d.text);
    try{
      if(d.letter){
        require(box.signed(s.show,d.pair,d.draft.actor,d.line).p_text===args.p_text,'CHANGED');
        await d.m.review(W,d.draft,d.controller.signal);
        checkQuestion(d);
        await box.verifySource(s,s.show,d.pair);
        checkQuestion(d);
        castRetry={m:d.m,draft:d.draft,show:{id:d.show.id,scope:d.show.scope}};
      }
      await s.send('answer',args);
      if(local()&&s.show?.id===args.p_show)status(t('已回答'));
    }catch(e){
      if(active(d)&&['LINK_AIR_ENTRY','LINK_AIR_STALE','LINK_AIR_PHASE'].includes(e.code)){
        resetQuestions(d,e);s.plan(0);return;
      }
      throw e;
    }finally{if(d.letter&&!s.pending)castRetry=null;}
  }
}

async function action(key,id,d){
  if(key==='back')return back();
  if(key==='account')return W.go('Account');
  if(key==='link')return W.go('Social.html');
  if(key==='festival')return W.go('Festival.html');
  if(key==='angel')return W.go('Angel.html');
  if(key==='refresh')return s.refresh();
  if(key==='retry'){
    if(['script','playlist'].includes(s.pending?.name)){
      const prior=s.pending,m=await import('./script.mjs');
      const {p_show,p_me,p_text,p_track,p_scope}=prior.args;
      require(scriptRetry&&m.presenting(s.show)&&p_show===s.show.id&&p_me===s.show.me&&
        p_scope===s.show.scope,'CHANGED');
      if(prior.name==='playlist'){
        require(s.show.mix.playlist===1,'CHANGED');
        await m.validatePlaylist(W,scriptRetry,prior.args.p_body.tracks);
      }else await m.validatePart(W,scriptRetry,p_text,p_track);
      s.check();
      require(prior===s.pending&&m.presenting(s.show)&&p_scope===s.show.scope,'CHANGED');
    }
    if ((s.pending?.args.p_act??s.pending?.args.p_op)==='cast'||(s.pending?.name==='answer'&&castRetry)){
      const prior=s.pending,source=castRetry;
      const valid=()=>source&&source===castRetry&&prior===s.pending&&source.show.id===s.target&&
        s.show?.phase==='live'&&source.show.scope===s.show.scope;
      require(valid(),'CHANGED');
      await source.m.review(W,source.draft,new AbortController().signal);
      s.check();
      require(valid(),'CHANGED');
    }
    return s.retrySend();
  }
  if(key==='forget')return askForget();
  if(key==='yes'&&d?.type==='confirm'&&active(d))return d.done();
  if(key==='first')return s.open(null,s.room);
  if(key==='next')return s.open(null,s.room,s.lobby.shows.at(-1).number);
  if(key==='create')return dialog('create',t('預告新節目'),v.createForm(s));
  if(key==='agenda')return s.schedule('all');
  if(key==='agendaMove')return s.schedule(s.agenda?.filter,id);
  if(key==='agendaShow'){
    require(s.agenda&&s.appointments?.items.some(p=>p.id===id),'LINK_AIR_STALE');
    return s.open(id,s.room,s.before,s.agenda);
  }
  if(key==='show')return s.open(id,s.room);
  if(key==='crewList'){
    require(regulars(s).length,'LINK_AIR_CREW');
    return dialog('crewList',t('我的固定班底'),v.crewList(s));
  }
  if(['crewAsk','crewKeep','crewDrop'].includes(key)){
    const op={crewAsk:'ask',crewKeep:'keep',crewDrop:'drop'}[key];
    const plan=crewIntent(s,op,id);
    require(plan,'LINK_AIR_CREW');
    const label=v.crewLabel(plan);
    const prompt=yes(label,v.crewDecision(plan),()=>s.crew(plan),label);
    if(prompt)prompt.crewPlan=plan;
    return;
  }
  const a=s.show;
  require(a,'LINK_AIR_STALE');
  if(['questions','qPage','qReload','qJump','qAnswer','qRole','qReturn','qEdit','qSend'].includes(key))return questionAction(key,id,d);
  if(key==='shifts'){
    const pairs=shiftPairs(a,s.time());
    require(a.phase==='planned'&&pairs.length,'LINK_AIR_SHIFT');
    return dialog('shifts',a.host?t('班底排班'):t('查看排班'),v.shifts(a,pairs));
  }
  if(key.startsWith('shift-')){
    const plan=shiftIntent(s,key.slice(6),id);
    require(plan&&d?.type==='shifts'&&active(d),'LINK_AIR_SHIFT');
    const label=v.shiftLabel(plan);
    const prompt=yes(label,v.shiftDecision(plan),()=>s.shift(plan),label);
    if(prompt)prompt.shiftPlan=plan;
    return;
  }
  if(key==='older')return s.older();
  if(key==='desk'||key==='panel'){
    const multi=key==='panel';
    require(canInvite(a,multi),'LINK_AIR_DESK');
    return dialog('desk',multi?t('邀請多人主持'):t('邀請共同主持'),v.deskChoice(a,multi),{multi});
  }
  if(key==='desk-offer'){
    const person=d?.show?.roster?.find(p=>p.id===id&&!p.host&&!p.muted);
    require(active(d)&&d.type==='desk'&&person&&canInvite(a,d.multi),'LINK_AIR_STALE');
    const op=d.multi?'panel':'offer';
    return yes(d.multi?t('邀請多人主持'):t('邀請共同主持'),v.deskDecision(a,op,person.name+' · '+id.slice(-6)),
      ()=>s.desk(op,id,a),t('確認邀請'));
  }
  if(key==='desk-accept'||key==='desk-close'){
    const seat=seatFor(a,id);
    require(seat?.ticket&&(seat.mine||a.host),'LINK_AIR_DESK');
    const op=key==='desk-accept'?'accept':'close';
    const label=op==='accept'?'接受邀請':seat.active?'結束共同主持':a.host?'收回邀請':'婉拒邀請';
    const prompt=yes(t(label),v.deskDecision(a,op,seat.name+' · '+seat.id.slice(-6)),()=>s.desk(op,seat.id,a),t(label));
    prompt.ticket=seat.ticket;prompt.peer=seat.id;prompt.accepted=seat.active;
    return;
  }
  if(key==='open'||key==='end'||key==='cancel'){
    const hint=key==='open'?t('開始直播'):key==='end'?t('結束直播'):t('取消節目');
    return yes(hint,h`<p>${a.title} · ${a.name}</p>
      <p>${key==='open'?t('即使提早開播，所有仍有權限的群友都能參加。'):
        key==='end'?t('語音會中斷，節目文字及曲目會留下供回看。結束後不能重新開播。'):
        t('群友會看到取消狀態。這項操作無法復原。')}</p>`,()=>s.change(key,{},a),hint);
  }
  if(key==='calendar'||key==='replay'||key==='save')return readySource(key,a);
  if(key==='pollNew'||key==='pollView'){
    if(d?.poll)require(active(d),'LINK_AIR_STALE');
    const body=key==='pollNew'?poll.start(a):poll.view(a,deck());
    require(body,'LINK_AIR_STALE');
    return dialog(key,poll.title(),body,{poll:true});
  }
  if(['pollClose','pollCancel','pollAppend','pollWithdraw'].includes(key)){
    require(d?.type==='pollView'&&active(d),'LINK_AIR_STALE');
    const show=d.show,p=show.poll;
    if(key==='pollAppend'){
      require(poll.winners(p).includes(id),'LINK_AIR_STALE');
      return s.submitPoll('append',{choice:id,index:d.mixIndex},show);
    }
    if(key==='pollWithdraw'){
      require(p.choice,'LINK_AIR_STALE');
      return s.submitPoll('vote',{choice:''},show);
    }
    const finish=key==='pollClose';
    const label=finish?t('收票並公布'):t('取消本輪');
    const confirm=yes(label,finish?poll.confirmClose():poll.confirmCancel(),
      ()=>s.submitPoll(finish?'close':'cancel',{},show),label);
    confirm.poll=true;
    return;
  }
  if(key==='tracks')return dialog('tracks',a.host?t('播放曲目'):t('點歌'),v.library(a.host,a,deck()));
  if(key==='queue')return dialog('queue',t('待播清單'),v.setlist(a,deck()));
  if(key==='keepPlaylist'){
    require(d?.type==='queue'&&active(d),'LINK_AIR_STALE');
    const m=await import('./script.mjs');
    if(!active(d))return;
    const tracks=m.lineup(deck());
    require(tracks.length,'LINK_AIR_STALE');
    return dialog('keepPlaylist',t('另存私人歌單'),v.keepPlaylist(tracks),{m,tracks});
  }
  if(a.mix?.v===1){
    const apply=(op,body)=>s.mix(op,body,d?.show||a,d?.mixIndex??renderedIndex);
    if(['play','append','front'].includes(key))return apply(key,d?.item?{seq:d.item.seq}:{track:id});
    if(['songUp','songDown','songDrop'].includes(key))return apply(key.slice(4).toLowerCase(),{slot:Number(id)});
    if(key==='stop'||key==='advanceSong')return apply(key==='stop'?'stop':'advance',{});
  }
  if(key==='play')return s.change('play',{track:id},d.show);
  if(key==='tune') {
    if(music.on)music.release();
    else try {if(!await music.enable())return;}catch{throw fault('AUDIO');}
    if(!local()||s.show?.id!==a.id||s.show.phase!=='live'){music.release();return;}
    return renderMusic(true);
  }
  if(key==='speak'||key==='listen')return askVoice(key==='speak',a);
  if(key==='audio')return voice?.resumeAudio();
  if(key==='hand')return yes(t('舉手'),h`<p>${t('主持人會看到你的申請。通過後仍需自行開麥。')}</p>`,()=>s.change('hand',{},a));
  if(['stop','unpin','lower'].includes(key))return s.change(key);
  if(key==='roster')return dialog('roster',t('主持台'),v.members(a));
  if(['grant','remove','mute','allow'].includes(key)) {
    const person=d.show.roster?.find(r=>r.id===id);
    require(person,'LINK_AIR_STALE');
    return s.change(key,key==='grant'?{pid:id,hand:person.hand}:{pid:id},d.show);
  }
  if(key==='inspect'){
    const item=all().find(e=>e.seq===Number(id));
    require(item,'LINK_AIR_ENTRY');
    return dialog(key,t('查看紀錄'),v.inspect(a,item),{item});
  }
  if(key==='pin')return s.change(key,{seq:d.item.seq},d.show);
  if(key==='erase'){
    const {item,show}=d;
    const confirm=yes(t('移除內容'),h`${v.messageCard(item)}<p>${t('節目內的文字會被移除，已另存的副本不受影響。')}</p>`,
      ()=>s.change('erase',{seq:item.seq},show),t('確認移除'));
    confirm.item=item;
    return;
  }
  if(key==='report')return dialog('report',t('檢舉'),v.reporting(d.item),{item:d.item});
  if(key==='scripts'||key==='scriptMore'){
    const cursor=key==='scriptMore'&&d?.type==='scripts'?d.page.next:0;
    require(Number.isSafeInteger(cursor)&&cursor>=0);
    return openScripts(a,cursor);
  }
  if(['scriptRead','scriptPart','scriptBack','scriptSend','pickPlaylist','queuePlaylist'].includes(key))return handleScript(key,id,d);
  if(key==='cast')return cast(a);
  if(key==='intro'){
    require(d&&active(d)&&mayWrite(a,d.show,s.time())&&v.song(id),'LINK_AIR_DESK');
    const current=deck();
    const listed=d.type==='queue'&&(current.cue?.track===id||current.queue.includes(id));
    const picked=d.type==='pollView'&&a.poll?.stage==='closed'&&a.poll.queued===id;
    require(listed||picked,'LINK_AIR_STALE');
    return cast(a,id);
  }
  if(key==='station'){
    const station=d.stations[Number(id)];
    require(station);
    const items=await d.m.parts(W,d.actor,station.id,d.controller.signal);
    if (active(d))dialog('parts',station.title,v.snippets(items),{items,m:d.m,...replyState(d)});
    return;
  }
  if(key==='excerptChoice')return examine(d,d.items[Number(id)]);
  if(key==='excerpt'){$('textarea[name=style]').value=d.preview.excerpt;return;}
  if(key==='generate')return perform(d);
}
async function send(type,f,d) {
  if (d)require(active(d),'LINK_AIR_STALE');
  switch(type) {
    case 'qLetter':{
      checkQuestion(d);
      require(d.type==='qLetter'&&d.letter,'LINK_AIR_STALE');
      const args=box.signed(s.show,d.pair,d.draft.actor,f.line);
      return dialog('qReview',t('核對答覆'),box.review(s.show,d.pair,args.p_text),
        {...replyState(d),m:d.m,draft:d.draft,line:f.line,text:args.p_text});
    }
    case 'qReply':{
      checkQuestion(d);
      require(d.type==='qReply','LINK_AIR_STALE');
      const {pair,policy}=d;
      const args=box.prepare(s.show,pair,f.reply);
      return dialog('qReview',t('核對答覆'),box.review(s.show,pair,args.p_text),
        {inbox:true,policy,pair,text:args.p_text});
    }
    case 'keepPlaylist':{
      require(d?.type==='keepPlaylist','CHANGED');
      await d.m.keepMusic(W,s,d,f.title,()=>active(d));
      if(active(d)){close();status(t('已保存在虛擬檔案。'));}
      return;
    }
    case 'playlist':{
      require(d?.type==='pickPlaylist'&&d.m.presenting(s.show,d.show)&&s.show.mix.playlist===1,'LINK_AIR_HOST');
      const {file,row,m}=d;
      const indices=file.chapters.filter(c=>f['part.'+c.i]==='on').map(c=>c.i);
      const tracks=m.playlist(file,indices);
      const offset=deck().queue.length;
      require(offset+tracks.length<=8,'PLAYLIST_SIZE');
      return dialog('checkPlaylist',t('核對曲單'),v.checkPlaylist(s.show,tracks,offset),
        {m,file,row,indices,tracks,writer:true});
    }
    case 'pollStart':{
      require(d?.type==='pollNew','LINK_AIR_STALE');
      const tracks=poll.picked(f);
      require(tracks.length>=2&&tracks.length<=4,'POLL_SIZE');
      return s.submitPoll('open',{tracks},d.show);
    }
    case 'pollBallot':{
      require(d?.type==='pollView'&&d.show.poll.tracks?.includes(f.track),'LINK_AIR_STALE');
      require(f.track!==d.show.poll.choice,'POLL_SAME');
      return s.submitPoll('vote',{choice:f.track},d.show);
    }
    case 'create':{
      const due=f.due?new Date(f.due):null;
      require(!due||Number.isFinite(due.getTime()));
      return s.send('create',{p_room:f.room,p_title:text(f.title),p_mode:f.mode,p_due:due?.toISOString()||null});
    }
    case 'comment':{
      require(['chat','question','note'].includes(f.kind)&&!s.pending);
      const id=s.show?.id;
      await s.change(f.kind,{text:text(f.text)});
      if (id===s.show?.id)paper.scrollTop=paper.scrollHeight;
      return;
    }
    case 'request':{
      const request={track:f.track,text:f.text.trim()};
      return d.show.mix?.v===1?s.mix('ask',request,d.show,null):s.change('song',request,d.show);
    }
    case 'report':{
      const reason=v.reasonOptions()[Number(f.reason)][0];
      await s.call('report',{p_show:d.show.id,p_seq:d.item.seq,p_reason:reason});
      if (active(d)){close();status(t('檢舉已送出。'));}
      return;
    }
    case 'calendar':{
      await d.m.verify(s,d.show,()=>active(d));
      let r;
      try {r=await d.m.calendar(W,d.show,f.title,()=>active(d));}
      catch(e){if(e.status===409)throw fault('EVENT_EDITED');throw e;}
      if(active(d)){close();status(r.duplicate?t('這個待辦已經在行事曆裡。'):t('已加入工作空間的行事曆。'));}
      return;
    }
    case 'save':{
      await d.m.verify(s,d.show,()=>active(d));
      await W.api('/api/core/files',{body:{...d.doc,title:text(f.title)}});
      if (active(d)){close();status(t('已保存在虛擬檔案。'));}
      return;
    }
    case 'actor':return selectActor(f,d);
    case 'brief':{
      if(d.letter)checkQuestion(d);
      const content=d.letter?d.m.replyCopy(d.actor,f.theme,f.style,lang()):
        d.cue?d.m.introCopy(d.actor,d.cue.track,f.theme,f.style,lang()):
        d.m.hostCopy(d.actor,text(f.theme),f.style,lang());
      const data={m:d.m,actor:d.actor,preview:d.preview,content,cue:d.cue,letter:d.letter};
      return dialog('prompt',t('生成前確認'),v.draftPrompt(data),{...data,...replyState(d)});
    }
    case 'publish':{
      require(mayWrite(s.show,d.show,s.time()),'LINK_AIR_DESK');
      await d.m.review(W,d.draft,d.controller.signal);
      require(active(d),'CHANGED');
      castRetry={m:d.m,draft:d.draft,show:{id:d.show.id,scope:d.show.scope}};
      try {return await s.change('cast',{artist:d.draft.actor.name,text:text(f.line)},d.show);}
      finally {if(!s.pending)castRetry=null;}
    }
  }
}

root.addEventListener('submit',e=>{
  e.preventDefault();
  const f=e.target;
  if (!f.dataset.form)return;
  preview.end();
  const values=Object.fromEntries(new FormData(f));
  run(()=>send(f.dataset.form,values,modal));
});
root.addEventListener('click',e=>{
  const el=e.target.closest('button[data-act]');
  if (!el||el.disabled)return;
  const {act,id}=el.dataset;
  if(act==='sample')return sample(el,modal);
  if(modal?.type==='replay'&&act!=='close'){
    if(!task&&sheet.contains(el))replayControl(act,id,modal).catch(error);
    return;
  }
  preview.end();
  if(act==='close')return close();
  if(act==='leave')return voice?.leave();
  if(act==='silence')return voice?.mute();
  if(!s.alive){if (act==='back')W.back();return;}
  run(()=>action(act,id,modal));
});
root.addEventListener('input',e=>{
  if(e.target.id==='level'||e.target.id==='replayLevel')music.volume(Number(e.target.value));
  const r=modal;
  if(r?.type==='replay'&&active(r)){
    if(e.target.id==='replayQuery')lookup(r);
    if(e.target.id==='replaySeek'){
      r.deck.seek(Number(e.target.value));
      replay(r);
    }
  }
  if(e.target.name==='title'&&modal?.type==='keepPlaylist')status();
  if(e.target.name==='line'&&modal?.type==='publish'&&modal.cue){
    $('#introCheck').textContent=v.proofread(modal.cue,modal.draft.actor,e.target.value);
  }
});
root.addEventListener('keydown',e=>{
  if(e.target.id!=='replaySeek'||e.altKey||e.metaKey||e.ctrlKey)return;
  const r=modal;
  if(r?.type!=='replay'||!active(r))return;
  const step={ArrowRight:1,ArrowLeft:-1,ArrowUp:1,ArrowDown:-1,PageUp:10,PageDown:-10}[e.key];
  if(typeof step==='number'){
    e.preventDefault();
    r.deck.seek(r.deck.at+1000*step);
    replay(r);
  }
});
root.addEventListener('change',e=>{
  const r=modal;
  if(r?.type==='replay'&&active(r)){
    if(e.target.id==='replayFilter')lookup(r);
    if(e.target.id==='replayRate'){
      const d=r.deck,playing=d.rolling,now=performance.now();
      d.pause(now);
      const factor=d.entry.kind==='play'?1:d.speed/Number(e.target.value);
      d.select(d.mode,Number(e.target.value),d.index,d.offset*factor);
      if(playing)d.play(now);
      replay(r);
    }
  }
  const purpose=e.target.form?.dataset.form;
  if(purpose==='request'&&e.target.name==='track'){preview.end();paintSamples();}
  if(purpose==='playlist'&&modal?.type==='pickPlaylist'){
    status();
    const n=e.target.form.querySelectorAll('input:checked').length;
    $('#body .pickCount').textContent=v.playlistCount(n,modal.space);
  }
  if(purpose==='pollBallot'||purpose==='pollStart')status();
  if(purpose==='pollStart'){
    const n=e.target.form.querySelectorAll('input:checked').length;
    $('#body .pickCount').textContent=poll.count(n);
  }
  if(e.target.id==='agendaFilter')run(()=>s.schedule(e.target.value));
  if(e.target.id==='room')run(()=>s.open(null,e.target.value||null));
});
sheet.addEventListener('cancel',e=>{e.preventDefault();close();});
document.addEventListener('warmth:lang',()=>{close();render();});
W.hasBack=()=>true;
W.handleBack=()=>{
  if (modal?.marks){modal.marks.act('markBack');return true;}
  if (modal){close();return true;}
  if (!s.alive) return false;
  if (!s.target&&!s.agenda&&!s.pending&&!task)return false;
  run(back);
  return true;
};
window.addEventListener('pagehide',()=>s.pause());
window.addEventListener('offline',()=>{
  if (!local())return;
  s.pause();
  s.resume();
});
window.addEventListener('online',()=>s.plan(0));
W.onOwnerChange(()=>{castRetry=null;s.close();});
W.onVisibility(visible=>{
  if(!visible){s.pause();return;}
  const room=roomLink();
  if (room&&!s.pending&&!s.busy) {
    s.target=null;
    s.room=room;
    s.before=null;
  }
  s.resume();
});

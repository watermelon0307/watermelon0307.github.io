import {h,set} from '../shared/markup.mjs';
import {ScorePlayer,lengthMs} from '../air/music.mjs';
import {media,voices} from '../stage/media.mjs';
import {mailbox} from './rill-control.mjs';
import {board} from './rill-views.mjs';
import {Festival,fault} from './session.mjs';
import {sound as ambient} from '../stage/ambience.mjs';
import {listen,muted} from '../stage/cues.mjs';
import {rehearsal} from '../stage/showcase.mjs';
import {base,localSource,reviewed,pages} from './copy.mjs';
import {t,lang} from './strings.mjs';
import * as v from './views.mjs';
const {button}=v;
const W=window.WOS,L=window.WarmthLink,owner=W.draftOwner();
const $=sel=>document.querySelector(sel);
const root=$('#festival'),sheet=$('#sheet'),main=$('#main'),scroll=$('#scroll');
const current=()=>W.isCurrentProfile()&&owner===W.draftOwner();
const s=new Festival(L,current,change);
const connectedAccount=()=>{
  if(!s.user)return false;
  try{
    const mode=window.top.YowenID?.mode;
    return !mode||mode==='supabase';
  }catch{return false;}
};
const music=new ScorePlayer(()=>{if(s.active())sound();});
const speech=media(W,()=>s.active(),code=>warn(v.message({code})));
const target=(filter='live',catalog=false,work=null)=>({filter,catalog,work,stack:[],query:''});
let local=null,task=false,modal=null,voice='',renderKey='',mixKey='',at=0,noticeTimer,expiryTimer;
let topHTML='',ballotKey='',returnTo=null,voiceKey='',sceneKey='';
const rill=mailbox({W,s,$,get:()=>modal,dialog,verify,commit,warn,message:v.message});
const sample=rehearsal(()=>s.active(),warn);
const effects=ambient(()=>s.active()&&!s.error&&!!sceneKey);

function notice(words){
  clearTimeout(noticeTimer);
  const n=$('#notice');
  n.hidden=!words;n.textContent=words;
  if(words)noticeTimer=setTimeout(()=>{n.hidden=true;n.textContent='';},6500);
}
function warn(words){
  if(modal){
    const n=$('#warning');n.textContent=words;n.hidden=false;
    n.scrollIntoView({block:'nearest'});
  }else notice(words);
}
function close(){
  if(!modal)return;
  rill.covered(modal);
  sample.stop();
  if(modal.type==='voice')speech.stop();
  modal=null;sheet.close();sheet.replaceChildren();
  rill.reveal();
}
function dialog(type,title,body,extra={}){
  close();notice('');
  rill.covered();
  modal={type,...extra};
  set(sheet,v.dialog(title,body));sheet.showModal();sheet.scrollTop=0;
}
function status(){
  $('#progress').hidden=!task;
  $('#progress').textContent=task?t('處理中…'):'';
  root.setAttribute('aria-busy',String(!!task));
  const pending=!s.writing&&s.pending;
  const div=$('#uncertain');
  if(pending&&modal)close();
  div.hidden=!pending;
  if(!pending){div.replaceChildren();return;}
  const labels={publish:'提交審核',act:'現場',schedule:'公開預告',air:'潮汐信箱',review:'作品庫'};
  set(div,h`<p>${t(labels[pending.method])} · ${t('尚未取得確認。重試會沿用原請求，放棄重試不會撤銷已生效的操作。')}</p>
    <div class="row">${button('retry','重試','','fill')}${button('abandon','放棄重試')}</div>`);
}
function stop(){
  rill.stop();sample.stop();effects.stop();sceneKey='';
  speech.stop();music.release();
  clearTimeout(expiryTimer);
  mixKey=voiceKey=ballotKey='';
}
function sound(){
  const node=$('#sound'),x=s.info;
  clearTimeout(expiryTimer);
  if(!node||!x?.frames?.length)return;
  const live=x.phase==='live',deadline=Date.parse(x.musicAt)+lengthMs-s.time();
  const key=live?deadline>0?x.track:'':x.frames[at]?.track;
  if(live){
    music.sync({track:key,cue:x.musicAt,seq:x.musicAt},s.time());
    if(key)expiryTimer=setTimeout(sound,deadline+100);
  }
  const k=JSON.stringify([key,music.on,music.now,lang()]);
  if(k===mixKey&&node.firstChild)return;
  mixKey=k;
  set(node,v.sound(live,key,music.on,music.available(),music.now));
}
function replace(node,content){
  const focused=document.activeElement;
  const cmd=node.contains(focused)&&focused?.dataset?.act;
  const id=focused?.dataset?.id;
  set(node,content);
  if(!cmd)return;
  [...node.querySelectorAll('[data-act]')].find(a=>a.dataset.act===cmd&&a.dataset.id===id)?.focus({preventScroll:true});
}
function draw(){
  if(!s.active())return;
  document.documentElement.lang=lang();document.title=t('公開展演')+' · ANGEL Festival';
  const x=s.info,tgt=s.target;
  const header=v.header(!!s.me||!!local,!!tgt?.id||!!local||!!tgt?.catalog);
  if(topHTML!==header.html){
    set($('#top'),header);topHTML=header.html;
  }
  if(local){
    set(main,v.local(local.data,local.q,local.cursor));
    return;
  }
  if(!tgt){set(main,v.home(connectedAccount()));return;}
  if(s.error){
    close();stop();renderKey='';
    const denied=s.error.code==='LINK_FESTIVAL_ACCESS';
    set(main,h`<section class="empty"><p>${v.message(s.error)}</p>
      <div class="row center">${button('back','返回')}${!denied&&button('refresh','重新整理','','fill')}</div>
    </section>`);return;
  }
  if(!x){set(main,h`<p class="empty" role="status">${t('載入中…')}</p>`);return;}
  if(!tgt.id){
    const key=JSON.stringify([tgt,x.items,x.next,lang()]);
    if(key===renderKey)return;
    renderKey=key;
    const q=main.querySelector('[name="q"]'),draft=q?.value,editing=q===document.activeElement;
    const a=q?.selectionStart,b=q?.selectionEnd;
    replace(main,v.list(tgt,x));
    const next=main.querySelector('[name="q"]');
    if(next&&draft!=null){
      next.value=draft;
      if(editing){next.focus({preventScroll:true});next.setSelectionRange(a,b);}
    }
    return;
  }
  if(modal?.type==='history'&&modal.show.rev!==x.rev){
    // Preserve the reader's place while new lines arrive behind the sheet.
    const prior=$('#sheet .history'),next=document.createElement('div');
    const y=prior?.scrollTop||0;
    if(prior){
      set(next,v.history(x));prior.replaceWith(next.firstElementChild);
      $('#sheet .history').scrollTop=y;modal.show=x;
    }
  }
  if(modal?.show&&modal.show.rev!==x.rev&&modal.type!=='history'){
    close();
    if(!task)notice(t('演出已更新，請核對目前進度。'));
  }
  const live=x.phase==='live';
  if(live)at=x.pos-1;
  else if(at<0||at>=x.pos||voiceKey&&voiceKey.startsWith('live'))at=0;
  const key=JSON.stringify([x.id,x.phase,x.rev,x.enrolled,at,x.work,lang(),x.phase==='planned'&&Date.parse(x.due)>s.time()]);
  const f=x.frames?.[at],next=f?.direction?JSON.stringify([x.id,x.phase,x.enrolled,f.scene,f.direction.sound]):'';
  if(sceneKey!==next){effects.stop();sceneKey=next;}
  if(renderKey!==key){
    const vk=x.phase+':'+x.pos+':'+at;
    if(voiceKey!==vk){speech.stop();if(!live)music.release();voiceKey=vk;}
    renderKey=key;mixKey=ballotKey='';
    replace(main,x.phase==='planned'?v.waiting(x,s.time()):v.show(x,at,effects.playing));
  }
  rill.follow(x,f);
  if($('#audience'))$('#audience').textContent=String(x.audience);
  if($('#votes')){
    const newKey=JSON.stringify([x.phase,x.pos,at,x.totals,x.mine,f?.requested,lang()]);
    if(ballotKey&&ballotKey!==newKey){
      replace($('#votes'),v.votes(x,x.frames[at],live));
      replace($('#requests'),board(x,f));
    }
    ballotKey=newKey;
  }
  sound();
}
function change(kind){
  if(kind==='error'&&!s.pending)status();
  if(kind==='closed'){
    stop();close();local=returnTo=null;notice('');
    set($('#top'),v.header(false,false));status();
    set(main,h`<p class="empty">${v.message(fault('AUTH'))}</p>`);
    return;
  }
  if(kind==='loading'){renderKey='';scroll.scrollTop=0;}
  draw();
}
function run(fn){
  if(task||!s.active())return;
  notice('');
  if($('#warning'))$('#warning').hidden=true;
  task=true;status();
  Promise.resolve().then(fn).catch(e=>{
    if(s.active()&&e.code!=='RETIRED'){
      if(s.pending)close();
      warn(v.message(e));
    }
  }).finally(()=>{task=false;status();});
}
async function open(tgt){
  if(s.pending)throw fault('PENDING');
  if(tgt)await s.connect();
  close();stop();local=null;at=0;
  await s.open(tgt);
}
async function drafts(q='',cursor=0){
  if(s.pending)throw fault('PENDING');
  const n=s.epoch;
  const data=await W.api(base+'?cursor='+cursor+'&q='+encodeURIComponent(q));
  s.guard(n);
  const previous=local?.previous||s.target;
  if(!local)await open(null);
  s.guard();local={previous,data,q,cursor};scroll.scrollTop=0;draw();
}
async function preview(id,include=false,prior=null){
  if(!local?.data.items.some(d=>d.id===id))throw fault('STALE');
  const n=s.epoch;
  let data;
  try{data=await localSource(W,id,include);}
  catch{throw fault('LOCAL');}
  s.guard(n);
  if(prior&&(modal!==prior||prior.data.rev!==data.rev))throw fault('STALE');
  // Preserve typed credits and rights. Changing the contents always
  // invalidates the prior confirmation.
  const before=prior&&sheet.querySelector('form');
  const draft=before&&new FormData(before);
  dialog('publish','送審預覽',v.preview(data,connectedAccount(),!!s.me),{data});
  const form=sheet.querySelector('form');
  if(draft&&form)for(const name of ['title','credit','summary','rights'])
    form.elements.namedItem(name).value=draft.get(name)||'';
}
function requireTime(){
  if(!s.info?.id||s.error||s.target?.id!==s.info.id)throw fault('STALE');
  return s.info;
}
function selected(id){
  const work=s.info?.work||s.info?.items?.find(v=>v.id===id);
  if(!work||work.id!==id)throw fault('STALE');
  return work;
}
async function verify(d){
  const before=d.show;
  await s.refresh();s.guard();
  const now=requireTime();
  if(modal!==d||now.id!==before.id||now.rev!==before.rev||now.phase!==before.phase||now.work.sha!==before.work.sha)throw fault('STALE');
}
async function after(action,args,reply){
  close();
  if(action==='publish'){await open(target('mine',true));notice(t('已送交人工審核。'));}
  else if(action==='schedule'){returnTo=target('mine');await open({id:reply.id});}
  else if(action==='review'){
    if(args.p_op==='withdraw'){await open(target('mine',true));notice(t('已撤回作品。'));}
    else notice(t('已送出檢舉。'));
  }else if(args.p_op==='cancel'){await open(target('mine'));notice(t('已取消場次。'));}
  else await s.refresh();
}
async function commit(action,args,check){
  await s.connect();
  const result=await s.write(action,args,check);s.guard();
  await after(action,args,result);
}
async function act(show,op,pick=null,value='',confirm=false){
  return commit('act',{p_show:show.id,p_tab:s.tab,p_rev:show.rev,p_op:op,p_pick:pick,p_value:value,p_confirm:confirm});
}
function confirmOp(kind,show,pick=null){
  const text={
    start:['開演','開始後，台詞會逐句公開，也可在結束後回看。'],
    end:['結束演出','結束後無法繼續此場，已演出的部分可供觀眾回看。'],
    cancel:['取消場次','取消後，這場預告將停止提供。'],
    fork:['推進分支','票數會在送出時重新確認，選定後無法返回。']
  };
  const [label,desc]=text[kind];
  const choice=kind==='fork'?show.frames.at(-1).choices[pick]:'';
  dialog(kind,label,v.confirm(h`<h3>${choice||show.work.title}</h3><p>${t(desc)}</p>`,label),{show,pick});
}
async function back(){
  if(modal){close();return;}
  if(s.pending){warn(v.message(fault('PENDING')));return;}
  if(local)return open(local.previous);
  if(s.target?.id)return open(returnTo||target());
  if(s.target?.work)return open(target('browse',true));
  if(s.target?.catalog)return open(target());
  if(s.target)return open(null);
  W.back();
}

async function choose(key,id,b){
  const tgt=s.target,x=s.info;
  if(key==='close'){close();return;}
  if(key==='back')return back();
  if(key==='retry'){
    const pending=s.pending;
    if(!pending)return;
    const result=await s.retry();s.guard();
    return after(pending.method,pending.args,result);
  }
  if(key==='abandon'){
    s.abandon();
    await s.refresh();return;
  }
  if(s.pending)throw fault('PENDING');
  if(key.startsWith('rill-'))return rill.action(key,id,x?.frames?.[at]);
  if(key==='account')return W.go('Account',b);
  if(key==='stage')return W.go('Stage.html',b);
  if(key==='air')return W.go('Air.html',b);
  if(key==='link')return W.go('Social.html',b);
  if(key==='home')return open(null);
  if(key==='program')return open(target());
  if(key==='catalog')return open(target('browse',true));
  if(key==='tab')return open({...tgt,filter:id,stack:[],query:main.querySelector('[name="q"]')?.value.trim()||''});
  if(key==='refresh'){
    if(local)return drafts(local.q,local.cursor);
    return tgt?s.refresh():open(target());
  }
  if(key==='local')return drafts();
  if(key==='preview')return preview(id);
  if(key==='directions'&&modal?.type==='publish')return preview(modal.data.id,!modal.data.script.cues,modal);
  if(key==='proof'||key==='proofLine'||key==='ambience'&&id==='sample')
    return sample.click(b,modal?.data?.script);
  if(key==='next'||key==='prev'){
    const forward=key==='next';
    if(local)return drafts(local.q,forward?local.data.next:Math.max(0,local.cursor-50));
    const stack=forward?[...tgt.stack,x.next]:tgt.stack.slice(0,-1);
    return open({...tgt,stack});
  }
  if(key==='shows')return open(target('live',false,selected(id)));
  if(key==='show'){
    if(!x.items.some(i=>i.id===id))throw fault('STALE');
    returnTo=tgt;return open({id});
  }
  if(['date','report','withdraw'].includes(key)){
    const work=selected(id);
    if(key==='date')return dialog('schedule','安排演出',v.schedule(work),{work});
    if(key==='report')return dialog('report','檢舉',v.report(work),{work});
    return dialog(key,'撤回作品',v.confirm(h`<h3>${work.title}</h3>
      <p>${t('撤回後所有場次與回放會停止提供，無法復原。已另存的副本會保留。')}</p>`,'確認撤回'),{work});
  }
  const show=requireTime();
  if(['start','cancel','end','fork'].includes(key))return confirmOp(key,show,key==='fork'?Number(id):null);
  if(key==='cue')return act(show,'next');
  if(key==='music')return act(show,'music',null,id);
  if(key==='vote')return act(show,'vote',show.mine?.vote===Number(id)?-1:Number(id));
  if(key==='mark')return act(show,'mark',null,show.mine?.mark===id?'':id);
  if(key==='frame'){
    if(show.phase!=='ended'||!show.frames[Number(id)])throw fault('STALE');
    close();at=Number(id);draw();return;
  }
  if(key==='history')return dialog('history','台詞紀錄',v.history(show),{show});
  if(key==='voice')return dialog('voice','本機朗讀',v.read(show.frames[at],voices(),voice),{show});
  if(key==='stop'){speech.stop();return;}
  if(key==='ambience'){
    const before=sceneKey,kind=show.frames[at]?.direction?.sound;
    if(!before||!kind)throw fault('STALE');
    try{await effects.toggle(kind);}
    catch{if(s.active())warn(muted());}
    if(!s.active()||before!==sceneKey)return;
    const holder=$('#ambience');
    if(holder){
      set(holder,listen(kind,effects.playing));
      holder.querySelector('button')?.focus({preventScroll:true});
    }
    return;
  }
  if(key==='sound'){
    const live=show.phase==='live',n=s.epoch;
    if(music.on&&(live||music.now)){music.release();sound();return;}
    try{if(!await music.enable())return;}
    catch{throw fault('AUDIO');}
    s.guard(n);
    if(!live){
      const now=Date.now();
      music.sync({track:show.frames[at]?.track,cue:new Date(now).toISOString(),seq:now},now);
    }
    sound();return;
  }
  if(key==='calendar'){
    return dialog('calendar','加入行事曆',h`<form data-form="calendar">
      <label>${t('標題')}<input name="title" required maxlength="120" value="${'Festival · '+show.work.title}"></label>
      <p>${v.date(show.due)}</p>
      <p>${t('會建立一筆個人待辦。場次取消後請自行調整。')}</p>${v.submitRow()}</form>`,{show});
  }
  if(key==='save'||key==='section'){
    const docs=key==='save'?pages(show,{narration:t('旁白'),date:v.date(show.started),rights:v.rights(show.work)}):modal.docs;
    const i=key==='save'?0:Number(id);
    return dialog('save','另存回放',v.files(docs,i),{show,docs,i});
  }
}
const field=(f,k)=>(f[k]||'').trim();
const required=(f,k)=>{const a=field(f,k);if(!a)throw fault('FORM');return a;};

async function submit(key,f){
  const d=modal;
  if(!d&&key==='search'){
    const q=field(f,'q');
    return local?drafts(q):open({...s.target,query:q,stack:[]});
  }
  if(!d)throw fault('STALE');
  switch(key){
    case 'publish':{
      if(!f.confirm)throw fault('FORM');
      const source=d.data;
      return commit('publish',{p_title:required(f,'title'),p_summary:required(f,'summary'),p_credit:required(f,'credit'),
        p_rights:required(f,'rights'),p_confirm:true,p_script:source.script},()=>reviewed(W,source));
    }
    case 'schedule':{
      if(!f.confirm)throw fault('FORM');
      const date=f.due?new Date(f.due):null;
      if(date&&!Number.isFinite(date.valueOf()))throw fault('LINK_FESTIVAL_DATE');
      return commit('schedule',{p_work:d.work.id,p_sha:d.work.sha,p_due:date?.toISOString()||null,p_confirm:true});
    }
    case 'report':
    case 'confirm':{
      if(d.work){
        const report=key==='report';
        return commit('review',{p_work:d.work.id,p_sha:d.work.sha,p_confirm:true,p_op:report?'report':'withdraw',
          p_reason:report?required(f,'reason'):'',p_words:report?field(f,'words'):''});
      }
      return act(d.show,d.type==='fork'?'next':d.type,d.pick,'',true);
    }
    case 'calendar':{
      const m=await import('../air/program.mjs');
      await verify(d);
      let reply;
      try{reply=await m.calendar(W,d.show,required(f,'title'),()=>s.active()&&modal===d,'angel-festival');}
      catch(e){if(e.status===409)throw fault('EVENT_EDITED');throw e;}
      if(!s.active()||modal!==d)return;
      close();notice(reply.duplicate?t('這個待辦已經在行事曆裡。'):t('已加入工作空間的行事曆。'));return;
    }
    case 'save':{
      const title=required(f,'title');
      await verify(d);
      try{await W.api('/api/core/files',{body:{...d.docs[d.i],title}});}
      catch{throw fault('FILE');}
      if(!s.active()||modal!==d)return;
      close();notice(t('已保存在虛擬檔案。'));return;
    }
    case 'voice':{
      voice=required(f,'voice');
      await speech.speak(d.show.frames[at].text,voice);return;
    }
  }
}

root.addEventListener('click',e=>{
  const b=e.target.closest('button[data-act]');
  if(!b||b.disabled)return;
  const {act,id}=b.dataset;
  if(!s.alive){if(act==='back')W.back();return;}
  run(()=>choose(act,id,b));
});
root.addEventListener('change',e=>{
  if(e.target.name==='rill-line')run(()=>choose('rill-change','line.'+e.target.value));
});
root.addEventListener('submit',e=>{
  e.preventDefault();
  const data=Object.fromEntries(new FormData(e.target));
  run(()=>submit(e.target.dataset.form,data));
});
sheet.addEventListener('cancel',e=>{e.preventDefault();if(!task)close();});
W.hasBack=()=>true;
W.handleBack=()=>{
  if(!s.alive||!modal&&!task&&!local&&!s.target&&!s.pending)return false;
  run(back);return true;
};
function pause(){
  if(!s.enabled)return;
  s.pause();stop();notice('');renderKey='';
  // Never keep a revoked public projection visible underneath a resume.
  if(s.target||modal?.type?.startsWith('rill-'))close();
  if(s.target)main.replaceChildren();
}
function resume(){
  if(!s.alive||s.enabled)return;
  try{s.resume();draw();status();}catch{s.close();}
}
W.onOwnerChange(()=>s.close());
W.onVisibility(visible=>visible?resume():pause());
window.addEventListener('pagehide',pause);
window.addEventListener('pageshow',e=>{if(e.persisted&&!document.hidden)resume();});
window.addEventListener('online',()=>s.wake(0));
window.addEventListener('offline',()=>{
  if(s.enabled&&s.target){pause();resume();}
});
document.addEventListener('warmth:lang',()=>{
  if(!s.active())return;
  if(!modal||!['publish','report','schedule','save','calendar'].includes(modal.type))close();
  draw();
});

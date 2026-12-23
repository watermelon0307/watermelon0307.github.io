import {h,set} from '../shared/markup.mjs';
import {uuid} from '../shared/uuid.mjs';
import {Cases,takeLink,fault} from './session.mjs';
import {t,lang} from './strings.mjs';
import * as v from './views.mjs';
import * as ui from './sheets.mjs';

const W=window.WOS,L=window.WarmthLink,owner=W.draftOwner();
const $=x=>document.getElementById(x),root=$('cases'),page=$('pages'),sheet=$('sheet'),scroll=$('scroll');
const path='/api/core/casebook';
const current=()=>W.isCurrentProfile()&&W.draftOwner()===owner;
let store;
try{store=sessionStorage;}catch{}
const s=new Cases(L,current,changed,store);
const signed=()=>{
  if(!s.user)return false;
  try{return window.top.YowenID?.mode==='supabase';}catch{return false;}
};
const listing=(solved=false,stack=[null])=>({solved,stack,before:stack.at(-1)});
const room=(id,history=false,stack=[null])=>({id,history,stack,before:stack.at(-1)});
let linked,started=false,modal=null,task=null,timer,request=null,epoch=0,header;
let tab='evidence',byTime=false,choice={},phase='',round=-1,backTo=null,loginError=null;
function notice(text=''){
  const el=$('notice');
  clearTimeout(timer);
  el.hidden=!text;el.textContent=text;
  if(text)timer=setTimeout(()=>notice(),6000);
}
function warn(text){
  const w=$('warning');
  if(!sheet.open||!w)return notice(text);
  w.hidden=false;w.textContent=text;
  w.scrollIntoView({block:'nearest'});
}
function discard(ticket){
  if(ticket)W.api(path,{body:{op:'discard',ticket}}).catch(()=>{});
}
function dismiss(){
  request?.abort();request=null;
  discard(modal?.data?.ticket);modal=null;
  if(sheet.open)sheet.close();
  sheet.replaceChildren();
}
function show(kind,body,props={}){
  s.guard();
  if(kind!=='waiting'&&kind!=='answer')dismiss();
  modal={kind,...props};
  set(sheet,body);
  if(!sheet.open)sheet.showModal();
  sheet.scrollTop=0;
  $('heading').focus({preventScroll:true});
}
function status(){
  const working=!!task;
  root.setAttribute('aria-busy',String(working));
  $('progress').hidden=!working;$('progress').textContent=working?t('請稍候…'):'';
  const p=$('uncertain');
  p.hidden=!s.pending||!s.active()||working;
  set(p,!p.hidden&&v.pending());
}
function draw(reset=false,focus){
  if(!s.active())return;
  const d=s.data,g=d?.game;
  document.documentElement.lang=lang();
  const token=lang()+'/'+!!s.target;
  if(token!==header){header=token;set($('top'),v.header(!!s.target));}
  const field=page.querySelector('[name=pin]');
  const hold=!reset&&field&&g?.phase==='search'?{value:field.value,focused:field===document.activeElement}:null;
  if(g){
    if(g.phase!==phase){
      tab=g.phase==='radio'?'radio':'evidence';phase=g.phase;choice={};reset=true;
    }
    if(d.view?.rounds!==round){choice={};round=d.view?.rounds;}
  }
  const body=loginError?v.unavailable(loginError):!s.target?v.home():s.error?v.unavailable(s.error,!!s.target.id):
    !d?v.loading():!s.target.id?v.list(d,s.target):v.room(d,tab,byTime,choice,s.log,s.target);
  set(page,body);
  const fresh=page.querySelector('[name=pin]');
  if(hold&&fresh){fresh.value=hold.value;if(hold.focused)fresh.focus({preventScroll:true});}
  if(reset){scroll.scrollTop=0;page.focus({preventScroll:true});}
  if(focus)page.querySelector(focus)?.focus({preventScroll:true});
}
function clean(){
  epoch++;task=null;dismiss();notice();loginError=null;choice={};phase='';round=-1;
  page.replaceChildren();status();
}
function changed(type){
  if(type==='closed'){
    clean();
    set(page,h`<div class="box stack"><p role="alert">${v.error(fault('AUTH'))}</p>${v.btn('back','返回')}</div>`);
    return;
  }
  if(!s.active())return;
  if(type==='revoked'||type==='error'){
    dismiss();choice={};
  }else if(modal?.doc&&type==='state'){
    try{s.valid(modal.doc);}
    catch{dismiss();notice(v.error(fault('LINK_CASE_CHANGED')));}
  }
  draw(type==='loading');status();
}
const running=e=>s.active()&&e===epoch;
const guard=e=>{if(!running(e))throw fault('RETIRED');};
async function run(fn){
  if(task||!s.active())return;
  const token=task={epoch};
  status();
  try{await fn(epoch);}
  catch(e){
    if(!running(token.epoch)||['stopped','RETIRED'].includes(v.issue(e)))return;
    if(v.issue(e)==='model_off')show('model-off',ui.setup());
    else{
      if(['waiting','model'].includes(modal?.kind))dismiss();
      if(['LINK_CASE_CHANGED','LINK_CASE_ACCESS','LINK_CASE_PHASE','case_consent'].includes(v.issue(e)))s.wake(0);
      if(s.pending)dismiss();
      if(!s.error)warn(v.error(e));
    }
  }finally{if(task===token){task=null;status();}}
}
async function connect(e){
  if(!signed())throw fault('LOGIN');
  await s.connect();guard(e);
}
async function open(t,e){
  dismiss();notice();loginError=null;
  phase='';choice={};byTime=false;round=-1;
  if(t){
    if(!s.me&&signed())return show('connect',ui.authorize(),{target:t});
    try{await connect(e);}
    catch(err){
      guard(e);loginError=err;s.target=t;draw(true);return;
    }
  }
  await s.open(t);
  if(!t)draw(true);
}
async function reload(e){
  if(!s.me||!s.target||s.error)return open(s.target,e);
  await s.refresh();
}
function active(){
  s.guard();
  if(!s.target?.id||!s.data?.game||s.error)throw fault('LINK_CASE_ACCESS');
  return s.data;
}
async function select(e,index,quick=false){
  if(!s.me&&signed())return show('connect',ui.authorize(),{index,quick});
  await connect(e);
  const people=await s.peers();
  guard(e);
  const prompt=quick&&people.find(p=>p.kind==='group'?p.id===linked?.room:p.id===linked?.friend);
  if(prompt&&unique(people,prompt))return invitation(index,prompt,people);
  const missing=quick&&(linked?.friend||linked?.room);
  linked=null;
  show('peers',ui.peers(people,v.info(index).title),{index,people});
  if(missing)warn(v.error(fault(prompt?'DUPLICATE':'LINK_CASE_TARGET')));
}
const displayKey=p=>ui.peerName(p).normalize('NFKC').replace(/[\s\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/gu,'').toLowerCase();
const unique=(people,p)=>!!displayKey(p)&&people.filter(x=>x.kind===p.kind&&displayKey(x)===displayKey(p)).length===1;
function invitation(index,p,people){
  if(!p)throw fault('LINK_CASE_TARGET');
  if(!unique(people,p))throw fault('DUPLICATE');
  linked=null;
  show('offer',ui.offer(p,v.info(index).title),{index,peer:p});
}

async function send(e){
  if(modal?.kind!=='offer')return;
  const {index,peer}=modal;
  const r=await s.send('offer',{p_story:index,p_kind:peer.kind,p_target:peer.id},async()=>{
    const people=await s.peers();
    const next=people.find(p=>p.kind===peer.kind&&p.id===peer.id);
    if(!next||!unique(people,next)||vKey(next)!==vKey(peer))throw fault('LINK_CASE_TARGET');
  });
  guard(e);backTo=listing();
  await applied(r,e);
}
const vKey=p=>JSON.stringify([p.id,p.kind,p.name,p.original]);
async function applied(r,e){
  guard(e);
  dismiss();
  if(!r)throw fault('PENDING');
  if(r.retired){
    await open(listing(),e);guard(e);notice(t('已離開調查'));return;
  }
  if(r.id!==s.target?.id)await open(room(r.id),e);
  else{
    if(s.reading)await s.reading;
    guard(e);await s.refresh();
  }
  guard(e);
  if(r.op==='code'&&r.result==='locked')page.querySelector('[name=pin]')?.select();
  if(r.op==='vote')choice={};
  const feedback=v.result(r.result)||t(({create:'邀請已送出',publish:'已分享給隊伍',withdraw:'已撤回同意'})[r.op]||'');
  if(feedback)notice(feedback);
}
async function act(doc,op,e,value=null){
  const r=await s.act(doc,op,value);
  await applied(r,e);
}
function review(doc,op,value=null){
  if(s.pending)throw fault('PENDING');
  show('review',ui.review(doc,op,value),{doc,op,value});
}
async function copy(e,title){
  if(modal?.kind!=='copy'||!title.trim())throw fault('bad_filename');
  const {doc}=modal;
  await s.verify(doc);guard(e);
  const data=await W.api('/api/core/files',{body:{op:'create',id:uuid(),title:title.trim(),kind:'text',text:v.report(doc)}});
  guard(e);s.valid(doc);
  if(!data?.id)throw fault('NET');
  dismiss();notice(t('已另存到虛擬檔案。'));
}
async function reviewGuide(doc,style,e){
  if(!doc.view?.ai)throw fault('case_consent');
  const locale=lang(),job=request=new AbortController();
  let data;
  try{
    data=await W.api(path,{body:{op:'review',style,lang:locale,game:doc.game.id,
      user:s.user,rev:doc.game.rev},signal:job.signal});
    guard(e);s.valid(doc);
    if(request!==job||locale!==lang()||!data?.ticket)throw fault('approval_ended');
    request=null;show('model',ui.model(data),{doc,data});
  }catch(err){discard(data?.ticket);throw err;}
  finally{if(request===job)request=null;}
}
async function generate(e){
  if(modal?.kind!=='model')return;
  const {doc,data:{ticket,proof}}=modal;
  s.valid(doc);
  const job=request=new AbortController();
  show('waiting',ui.waiting(),{doc});
  try{
    const result=await W.api(path,{body:{op:'ask',ticket,proof,confirm:true},signal:job.signal});
    if(request!==job||job.signal.aborted)return;
    guard(e);s.valid(doc);
    if(!result?.text)throw fault('model_empty');
    show('answer',ui.answer(result.text),{doc});
  }catch(err){
    if(request===job&&!job.signal.aborted)throw err;
  }finally{if(request===job)request=null;}
}
async function back(e){
  if(modal)return dismiss();
  if(s.target?.history)return open(room(s.target.id),e);
  if(s.target?.id)return open(s.data?.game?.phase==='solved'?listing(true):backTo||listing(),e);
  if(s.target||loginError)return open(null,e);
  W.back();
}
function pageTurn(op,e){
  const t=s.target;
  if(!t)return;
  const d=t.history?s.log:s.data;
  if(op==='next'&&!d?.more||op==='prev'&&t.stack.length<2)return;
  const stack=op==='next'?[...t.stack,d.items.at(-1)[t.history?'rev':'seq']]:t.stack.slice(0,-1);
  return open(t.history?room(t.id,true,stack):listing(t.solved,stack),e);
}
async function command(b,e){
  const a=b.dataset.act,key=b.dataset.value,i=Number(key);
  switch(a){
    case 'home':return open(null,e);
    case 'back':return back(e);
    case 'dismiss':return dismiss();
    case 'rules':return show('rules',ui.how());
    case 'story':return show('story',ui.story(i,signed()),{index:i});
    case 'solo':case 'files':case 'settings':case 'friends':case 'account':{
      const to={solo:'Mystery.html',files:'Files.html',settings:'AI.html',friends:'Social.html',account:'Account'}[a];
      dismiss();return W.go(to,b);
    }
    case 'list':case 'solved':return open(listing(a==='solved'),e);
    case 'next':case 'prev':return pageTurn(a,e);
    case 'reload':return reload(e);
    case 'peers':return select(e,modal.index,modal.kind==='story');
    case 'choose':return invitation(modal.index,modal.people[i],modal.people);
    case 'connect':{
      if(modal?.kind!=='connect')return;
      const m=modal;
      await connect(e);
      if(modal!==m)return;
      dismiss();
      return m.target?open(m.target,e):select(e,m.index,m.quick);
    }
    case 'send':return send(e);
    case 'open':backTo=s.target;return open(room(key),e);
    case 'lookup':{
      const r=await s.lookup();guard(e);
      if(!r)return notice(t('仍未收到收據，請稍候再核對。'));
      await applied(r,e);guard(e);notice(t('已核對收據'));return;
    }
    case 'forget':return show('forget',ui.stop());
    case 'drop':
      if(modal?.kind==='forget'){s.forget();dismiss();s.wake(0);}return;
  }
  const doc=active();
  switch(a){
    case 'sort':byTime=!byTime;return draw(false,'[data-act=sort]');
    case 'tab':tab=key;return draw(true);
    case 'review':return review(doc,key);
    case 'publish':return review(doc,'publish',i);
    case 'confirm':
      if(modal?.kind==='review')return act(modal.doc,modal.op,e,modal.value);
      return;
    case 'inspect':case 'ask':return act(doc,a,e,i);
    case 'withdraw':case 'unvote':return act(doc,a,e);
    case 'choose-place':case 'choose-reason':{
      if(doc.view.ownVote!=null)return;
      choice[a==='choose-place'?'place':'reason']=i;
      return draw(false,'[data-act="'+a+'"][data-value="'+i+'"]');
    }
    case 'vote':
      if(choice.place==null||choice.reason==null)return notice(t('請選擇地點和推論。'));
      return review(doc,'vote',choice.place*3+choice.reason);
    case 'history':return open(room(doc.game.id,true),e);
    case 'read':return open(room(doc.game.id),e);
    case 'save':return show('copy',ui.copy(doc),{doc});
    case 'guide':return reviewGuide(doc,key,e);
    case 'generate':return generate(e);
  }
}
function cancel(){
  if(modal?.kind==='waiting'||!task)dismiss();
}
root.addEventListener('click',event=>{
  const b=event.target.closest('[data-act]');
  if(!b||b.getAttribute('aria-disabled')==='true')return;
  if(!s.alive){if(b.dataset.act==='back')W.back();return;}
  if(b.dataset.act==='dismiss')return cancel();
  if(sheet.open&&!sheet.contains(b))return;
  run(e=>command(b,e));
});
root.addEventListener('submit',event=>{
  event.preventDefault();
  const kind=event.target.dataset.form,form=new FormData(event.target);
  if(kind==='code'){
    const pin=String(form.get('pin')||'');
    if(!/^[0-9]{6}$/.test(pin))return warn(t('請輸入六位數字。'));
    run(e=>act(active(),'code',e,pin));
  }
  if(kind==='copy')run(e=>copy(e,form.get('title')||''));
});
sheet.addEventListener('cancel',e=>{e.preventDefault();cancel();});
W.hasBack=()=>true;
W.handleBack=()=>{
  if(!s.alive||!modal&&!task&&!s.target)return false;
  if(modal)cancel();else run(back);
  return true;
};
function pause(){
  if(!s.enabled)return;
  s.pause();clean();
}
function resume(){
  if(!s.alive||s.enabled)return;
  try{
    s.resume();draw();status();
    if(!started){
      started=true;linked=takeLink(store,s.user);
      if(linked?.game&&signed())run(e=>open(room(linked.game),e));
    }else if(s.target&&!s.me)run(e=>open(s.target,e));
  }catch{s.close();}
}
W.onOwnerChange(()=>s.close());
W.onVisibility(visible=>visible?resume():pause());
window.addEventListener('pagehide',pause);
window.addEventListener('pageshow',e=>{if(e.persisted&&!document.hidden)resume();});
window.addEventListener('online',()=>s.wake(0));
window.addEventListener('offline',()=>{if(s.enabled&&s.target){pause();resume();}});
document.addEventListener('warmth:lang',()=>{
  if(!s.active())return;
  dismiss();notice();draw();status();
});

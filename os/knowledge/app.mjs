import {h,set} from '../shared/markup.mjs';
import {uuid} from '../shared/uuid.mjs';
import {t,lang,describe} from './strings.mjs';
import {empty,change,without,move,spare,validate,limits,invalid,docID} from './document.mjs';
import {mount} from './graph.mjs';
import * as ui from './views.mjs';

const $=k=>document.getElementById(k),W=window.WOS;
const root=$('kb'),page=$('page'),sheet=$('sheet'),topBar=$('top');
const path='/api/core/knowledge',owner=W.draftOwner();
const blank=()=>({book:null,heads:new Map(),list:null,q:'',cursor:0,tab:'graph',tag:'',phase:-1,
  chosen:new Set(),text:'',hits:null,position:{},hint:null});
let s=blank(),visible=false,closed=false,epoch=0,busy=null,modal=null,msgTimer,staged=null,parked=null;
let saving=false,pending=false,issue=null;
const active=(e=epoch)=>visible&&!closed&&e===epoch&&W.isCurrentProfile()&&W.draftOwner()===owner;
const current=()=>({id:s.book.id,rev:s.book.rev});
const card=id=>s.book?.doc.cards.find(c=>c.id===id);
const errorCode=e=>e?.data?.error||e?.code||e?.message;
const guard=e=>{if(!active(e))throw invalid('retired');};
const newCard=()=>({id:uuid(),color:s.book.doc.cards.length%6,phase:0,tags:[],
  slot:spare(s.book.doc),kind:'card',text:'',title:''});

function hint(){
  try{
    const key='warmth.knowledge.open',raw=sessionStorage.getItem(key);
    if(!raw)return null;
    sessionStorage.removeItem(key);
    const x=JSON.parse(raw);
    if(!Number.isFinite(x?.at)||Date.now()-x.at<0||Date.now()-x.at>90000||x.owner!==owner||
        !docID(x.id)||!['text','knowledge'].includes(x.kind))return null;
    return x;
  }catch{return null;}
}
async function api(op,args={}){
  const e=epoch,signal=busy?.ctrl.signal;
  guard(e);
  const r=await W.api(path,{body:{...args,op},signal});
  guard(e);
  if(signal?.aborted)throw invalid('stopped',409);
  return r;
}
function show(message,bad=false){
  const toast=sheet.open?$('warning'):$('message');
  if(!toast||!visible)return;
  toast.textContent=message;
  toast.hidden=!message;
  toast.classList.toggle('error',bad);
  if(!sheet.open){
    clearTimeout(msgTimer);
    if(message)msgTimer=setTimeout(()=>{toast.hidden=true;},bad?7600:2600);
  }
}
function status(){
  const loading=!!busy;
  root.setAttribute('aria-busy',String(loading));
  for(const target of [$('notice'),$('pending')]){
    if(!target)continue;
    const display=loading&&(target===$('pending'))===sheet.open;
    target.hidden=!display;
    if(display)set(target,h`<span>${t(busy.ask?'thinking':'wait')}</span>${busy.cancel&&ui.button('stop','stop','stop')}`);
    else target.replaceChildren();
  }
}
function clearQuery(){
  s.hits=null;s.chosen.clear();s.text='';
}
function close(){
  if(modal?.kind==='review'&&active()&&!modal.sent){
    W.api(path,{body:{op:'discard',ticket:modal.review.ticket}}).catch(()=>{});
  }
  modal=null;
  if(sheet.open)sheet.close();
  sheet.replaceChildren();
}
function dialog(kind,caption,body,extra={}){
  if(!active())return;
  close();
  $('message').hidden=true;
  set(sheet,ui.modal(caption,body));
  modal={kind,...extra};
  sheet.showModal();sheet.scrollTop=0;
  const target=sheet.querySelector('[autofocus]')||$('caption');
  if(!target.hasAttribute('tabindex')&&target===$('caption'))target.tabIndex=-1;
  target.focus({preventScroll:true});
  status();
}
function paint(keep=false){
  if(!active())return;
  const oldY=keep&&(page.querySelector('.scroller')||page).scrollTop;
  const focused=document.activeElement;
  const focus=keep&&focused?.dataset?.act?[focused.dataset.act,focused.dataset.id]:null;
  document.documentElement.lang=lang();
  document.title=(s.book?.title||t('title'))+' · WARMTH OS';
  set(topBar,ui.header(s.book));
  if(issue)set(page,ui.error(describe(issue)));
  else if(s.book){
    set(page,ui.workspace(s));
    if(page.querySelector('#pan'))mount(page,s.book,(id,slot)=>run(()=>relocate(id,slot)),s.position);
  }else if(s.list)set(page,ui.library(s));
  else set(page,h`<p class="waiting">${t('wait')}</p>`);
  if(keep)(page.querySelector('.scroller')||page).scrollTop=oldY||0;
  else page.scrollTop=0;
  if(focus)Array.from(page.querySelectorAll('[data-act]')).find(el=>el.dataset.act===focus[0]&&el.dataset.id===focus[1])?.focus({preventScroll:true});
  status();
}
function install(book,keep=false){
  if(book.id!==s.book?.id){
    s.tab='graph';s.phase=-1;s.tag='';s.position={};
  }
  close();clearQuery();
  issue=null;staged=null;
  s.book=book;s.heads=new Map(book.heads.map(x=>[x.id,x]));
  if(!book.doc.cards.some(c=>c.tags.includes(s.tag)))s.tag='';
  paint(keep);
}
async function library(q=s.q,cursor=0){
  const list=await api('list',{q,cursor});
  close();issue=null;staged=null;
  s={...blank(),q,cursor,list,hint:s.hint};
  paint();
}
async function enter(id,keep=false){
  const book=await api('view',{id});
  install(book,keep);
  if(s.hint?.kind==='text'){
    const file=s.hint;s.hint=null;
    await inspect('file',file.id,null,file.rev);
  }
}
async function save(doc,title=s.book.title,id=s.book.id,rev=s.book.rev,locate=''){
  const body={id,rev,title,doc:validate(doc)};
  const version=saving={id,rev:rev+1};
  try{
    const updated=await api('save',body);
    install(updated,true);
    if(locate&&s.tab==='graph'){
      s.position.target=locate;paint(true);
      page.querySelector('[data-node="'+locate+'"] .face')?.focus({preventScroll:true});
    }
    show(t('saved'));
    if(s.hint?.kind==='text'){
      const file=s.hint;s.hint=null;
      await inspect('file',file.id,null,file.rev);
    }
    return true;
  }catch(e){
    if(errorCode(e)==='file_changed'&&active()){
      staged=body;
      dialog('conflict',t('reload'),ui.conflict(true));
      return false;
    }
    throw e;
  }finally{if(saving===version)saving=false;}
}
async function run(fn,cancel=false,ask=false){
  if(!active()||busy)return;
  const task=busy={ctrl:new AbortController(),epoch,cancel,ask};
  show('');status();
  try{await fn();}
  catch(e){
    if(!active(task.epoch))return;
    const code=errorCode(e);
    if(code==='profile_changed'){retire();return;}
    if(ask)close();
    if(code==='source_changed'&&modal?.kind==='copy'&&staged){
      show(t('refreshNote')+' '+t('onlyNotes'),true);return;
    }
    if(['source_changed','missing_source','file_changed','missing_file','missing_project'].includes(code)){
      if(!saving&&s.book){
        close();clearQuery();s.heads.clear();page.replaceChildren();
        try{await enter(s.book.id,true);}catch{
          if(!active(task.epoch))return;
          s=blank();issue=e;paint();
        }
      }
    }else if(!s.book&&!s.list){issue=e;paint();}
    show(task.ctrl.signal.aborted?t('stopped'):describe(e),true);
  }finally{
    if(busy===task){
      busy=null;status();
      if(pending){pending=false;invalidate();}
    }
  }
}
function write(c){
  dialog('card',t(c.kind==='card'&&!card(c.id)?'add':'edit'),ui.edit(c),{c});
}
async function read(id){
  const c=card(id);
  if(!c)return;
  const entry=await api('read',{...current(),card:id});
  if(entry.state!==s.heads.get(id)?.state){await enter(s.book.id);return;}
  dialog('read',t(c.kind),ui.read(s,c,entry),{c});
}
async function sources(kind='file',q='',cursor=0){
  const list=await api('sources',{kind,q,cursor});
  const args={list,kind,q,cursor};
  dialog('sources',t('attach'),ui.sources(args),{picker:args});
}
async function inspect(kind,ref,old=null,rev){
  const view=await api('inspect',{kind,ref});
  if(rev!=null&&view.rev!==rev)throw invalid('source_changed',409);
  const {id,slot,color,phase,tags}=old||newCard();
  const c={id,slot,color,phase,tags,kind,ref,digest:view.digest};
  dialog('inspect',t('check'),ui.inspect(view,c,!!old),{c});
}
function locate(id){
  close();clearQuery();
  s.tab='graph';s.position.target=id;paint();
  page.querySelector('[data-node="'+id+'"] .face')?.focus({preventScroll:true});
}
async function relocate(id,slot){
  await save(move(s.book.doc,id,slot),undefined,undefined,undefined,id);
}
function toggleChoice(){
  const picks=[...page.querySelectorAll('[name=select]')];
  for(const box of picks)box.disabled=!box.checked&&s.chosen.size>=4;
  if($('nselect'))$('nselect').textContent=String(s.chosen.size);
  const review=page.querySelector('[data-act=review]');
  if(review)review.disabled=!s.chosen.size;
}
async function review(){
  if(!s.hits||!s.chosen.size)return;
  const items=s.hits.items.filter(i=>s.chosen.has(i.id)).map(({id,key})=>({id,key}));
  const data=await api('review',{...current(),text:s.hits.text,lang:lang(),items});
  dialog('review',t('review'),ui.review(data),{review:data,sent:false});
}
async function ask(){
  const d=modal;
  if(d?.kind!=='review'||d.sent)return;
  d.sent=true;
  const {ticket,proof}=d.review;
  const result=await api('ask',{ticket,proof,confirm:true});
  dialog('answer',t('answer'),ui.answer(d.review,result));
}
async function action(key,id){
  const d=modal;
  switch(key){
    case 'help':return dialog('help',t('help'),ui.help());
    case 'files':close();return W.go('Files.html');
    case 'new':return dialog('new',t('new'),ui.create(),{id:uuid()});
    case 'open':return enter(id);
    case 'drop':s.hint=null;return paint();
    case 'retry':case 'refresh':case 'restore':{
      const current=s.book?.id;
      if(staged&&!window.confirm(t('discard')))return;
      close();staged=null;s.hint=null;
      return current?enter(current,true):library();
    }
    case 'copy':
      if(staged)return dialog('copy',t('copy'),ui.create(true,staged.title.slice(0,89)+' · '+uuid().slice(0,6),staged.doc.cards.some(c=>c.kind!=='card')),{id:uuid()});
      return;
    case 'more':{
      const p=d?.picker;
      return p?sources(p.kind,p.q,Number(id)):library(s.q,Number(id));
    }
    case 'tab':
      close();s.tab=id;
      if(id!=='search')clearQuery();
      return paint();
    case 'reset':clearQuery();return paint();
    case 'read':return read(id);
    case 'write':return write(newCard());
    case 'edit':return write(card(id));
    case 'attach':return sources();
    case 'sources':return sources(id);
    case 'inspect':return inspect(d.picker.kind,id);
    case 'update':return inspect(d.c.kind,d.c.ref,d.c);
    case 'phase':{
      const c=card(id);
      return save(change(s.book.doc,{...c,phase:(c.phase+1)%3}));
    }
    case 'remove':return dialog('remove',t('remove'),ui.remove(card(id)));
    case 'delete':return save(without(s.book.doc,id));
    case 'unlink':{
      const doc=s.book.doc;
      if(await save({...doc,links:doc.links.filter((_,i)=>i!==Number(id))}))return read(d.c.id);
      return;
    }
    case 'locate':return locate(id);
    case 'move':return dialog('move',t('move'),ui.positionPicker(card(id)),{c:card(id)});
    case 'review':return review();
    case 'ask':return ask();
  }
}
async function submit(name,data){
  const d=modal;
  switch(name){
    case 'find':return library(data.q);
    case 'sources':return sources(d.picker.kind,data.q);
    case 'create':{
      let doc=d.kind==='copy'?staged.doc:empty();
      if(data.plain){
        const cards=doc.cards.filter(c=>c.kind==='card'),ids=new Set(cards.map(c=>c.id));
        doc={...doc,cards,links:doc.links.filter(e=>ids.has(e.from)&&ids.has(e.to))};
      }
      return save(doc,data.name.trim(),d.id,0);
    }
    case 'card':case 'attach':{
      const c={...d.c,phase:Number(data.phase),color:Number(data.color),
        tags:data.tags.split(/[,，]/).map(v=>v.trim()).filter(Boolean)};
      if(c.kind==='card'){c.text=data.text;c.title=data.name.trim();}
      if(d.base){
        const base=d.base;
        const next=validate(change(base.doc,c));
        if(base.rescue){
          staged={title:c.title,doc:next};
          return action('copy');
        }
        staged={title:base.title,doc:next};
        return dialog('conflict',t('reload'),ui.conflict(true));
      }
      const before=s.tab;
      if(s.tab==='search')s.tab='cards';
      try{
        const ok=await save(change(s.book.doc,c),undefined,undefined,undefined,c.id);
        if(ok&&s.tab==='cards'){
          s.phase=-1;s.tag='';paint(true);
          const item=page.querySelector('button[data-act=read][data-id="'+c.id+'"]');
          item?.scrollIntoView({block:'nearest'});
        }
      }catch(e){s.tab=before;throw e;}
      return;
    }
    case 'move':return relocate(d.c.id,Number(data.y)*limits.cols+Number(data.x));
    case 'connect':{
      const doc=s.book.doc;
      const link={from:d.c.id,to:data.to,label:data.label.trim()};
      if(await save({...doc,links:[...doc.links,link]}))return read(link.from);
      return;
    }
    case 'query':{
      const found=await api('search',{...current(),text:data.text});
      if(page.querySelector('input[name=text]')?.value!==data.text)return;
      clearQuery();s.hits=found;s.text=found.text;
      paint();return;
    }
  }
}
function cancel(){
  if(busy){if(busy.cancel)busy.ctrl.abort();return;}
  if(modal?.dirty&&!staged&&!window.confirm(t('discard')))return;
  if(modal?.kind==='conflict'||modal?.kind==='copy'){
    if(staged&&!window.confirm(t('discard')))return;
    staged=null;close();run(()=>s.book?enter(s.book.id):library());return;
  }
  close();
  if(pending){pending=false;invalidate();}
}
function back(){
  if(!active())return false;
  if(busy||modal){cancel();return true;}
  if(s.book){run(()=>library(s.q,s.cursor));return true;}
  return false;
}
root.addEventListener('click',e=>{
  const b=e.target.closest('button[data-act]');
  if(!b||b.disabled||!active())return;
  e.preventDefault();
  const {act,id}=b.dataset;
  if(act==='stop'){if(busy?.cancel)busy.ctrl.abort();return;}
  if(act==='cancel')return cancel();
  if(act==='back'){if(!back())W.back();return;}
  if(busy||!act)return;
  run(()=>action(act,id),act==='ask',act==='ask');
});
root.addEventListener('submit',e=>{
  e.preventDefault();
  const f=e.target;
  if(!active()||busy||!f.dataset.form)return;
  const payload=Object.fromEntries(new FormData(f).entries());
  run(()=>submit(f.dataset.form,payload),f.dataset.form==='query');
});
sheet.addEventListener('cancel',e=>{e.preventDefault();cancel();});
sheet.addEventListener('input',e=>{
  if(modal&&e.target.form&&['create','card','attach','move','connect'].includes(e.target.form.dataset.form))modal.dirty=true;
});
page.addEventListener('input',e=>{
  if(e.target.name!=='text'||e.target.value===s.text)return;
  s.text=e.target.value;
  if(s.hits){
    // Replacing the input here would cancel an active IME composition.
    const form=e.target.form;
    s.hits=null;s.chosen.clear();
    form.querySelector('[data-act=reset]')?.remove();
    while(form.nextElementSibling)form.nextElementSibling.remove();
  }
});
page.addEventListener('change',e=>{
  if(busy||!active())return;
  const el=e.target;
  if(el.name==='select'){
    const id=el.dataset.id;
    if(!el.checked)s.chosen.delete(id);
    else if(s.chosen.size<4)s.chosen.add(id);
    else el.checked=false;
    toggleChoice();
  }else if(el.id==='phase'||el.id==='tag'){
    if(el.id==='phase')s.phase=Number(el.value);else s.tag=el.value;
    paint();$(el.id).focus({preventScroll:true});
  }
});
// Keep only a user's unfinished writing across a window switch. Never
// retain a source projection, approval or model response in a hidden view.
function keepForm(){
  if(!['card','new','copy','conflict'].includes(modal?.kind))return null;
  const form=sheet.querySelector('form');
  return {kind:modal.kind,c:modal.c,id:modal.id,dirty:modal.dirty,staged,base:modal.base,
    values:form?Object.fromEntries(new FormData(form).entries()):null};
}
function recall(form){
  if(!form)return;
  staged=form.staged;
  if(form.kind==='card')write(form.c);
  else if(form.kind==='conflict')dialog('conflict',t('reload'),ui.conflict(true));
  else dialog(form.kind,t(form.kind),ui.create(form.kind==='copy','',staged?.doc.cards.some(c=>c.kind!=='card')||false),{id:form.id});
  modal.base=form.base;
  modal.dirty=form.dirty;
  const el=sheet.querySelector('form');
  for(const [key,value] of Object.entries(form.values||{})){
    const field=el?.elements.namedItem(key);
    if(field?.type==='checkbox')field.checked=!!value;
    else if(field)field.value=value;
  }
}
function forget(){
  clearTimeout(msgTimer);
  close();clearQuery();
  s.heads.clear();
  if(s.book)delete s.book.heads;
  s.list=null;
  page.replaceChildren();topBar.replaceChildren();
  $('message').hidden=true;$('message').textContent='';
  document.title=t('title')+' · WARMTH OS';
}
function suspend(){
  if(!visible)return;
  const form=keepForm();
  parked={id:s.book?.id,rev:s.book?.rev,form,
    ...(form?.dirty&&form.kind==='card'&&s.book?{doc:s.book.doc,title:s.book.title}:{})};
  forget();staged=null;
  s.book=null;
  visible=false;epoch++;
  busy?.ctrl.abort();busy=null;
  saving=false;pending=false;
  status();
}
function retire(){
  if(closed)return;
  suspend();closed=true;parked=staged=null;s=blank();
  root.replaceChildren();
}
async function resume(next){
  const last=parked,form=last?.form;
  const protect=form?.dirty||form?.staged;
  const deferred=next&&protect;
  if(deferred)next=null;
  s.hint=next||s.hint;
  const to=next?.kind==='knowledge'?next.id:last?.id;
  if(next?.kind==='knowledge')s.hint=null;
  try{
    if(!to||next?.kind==='text')await library(s.q,s.cursor);
    else await enter(to);
  }catch(e){
    if(!protect||!active()||!['missing_file','missing_project'].includes(errorCode(e)))throw e;
    await library();
  }
  parked=null;
  if(next||!form)return;
  if(form.kind==='card'&&(form.base||s.book?.rev!==last.rev)){
    if(!form.dirty)return;
    // A newer version must not receive even a partially typed, invalid
    // form. Keep it editable and make the eventual save a separate copy.
    if(!s.book){
      if(form.c.kind!=='card')return show(t('missing_project'),true);
      form.base={rescue:true,doc:empty()};
    }else form.base??={doc:last.doc,title:last.title};
  }
  recall(form);
  if(form.base)show(t(form.base.rescue?'rescue':'file_changed'),true);
  else if(deferred)show(t('draft'),true);
}
function invalidate(){
  if(!active())return;
  if(saving){pending=true;return;}
  const wasReview=!!s.hits||['sources','inspect','review','answer','read'].includes(modal?.kind);
  suspend();visible=true;paint();
  run(async()=>{await resume();if(wasReview)show(t('refreshNote'),true);});
}
// The OS switcher asks using a cancellable beforeunload on the parked
// document too. Never block an owner change or a clean window close.
window.addEventListener('beforeunload',e=>{
  if(!closed&&W.isCurrentProfile()&&W.draftOwner()===owner&&
     (modal?.dirty||staged||parked?.form?.dirty||parked?.form?.staged)){
    e.preventDefault();
    e.returnValue='';
  }
});
W.handleBack=back;
W.hasBack=()=>true;
if(!W.live){
  set(page,h`<p class="waiting">${t('offline')}</p>`);
}else{
  W.onOwnerChange(retire);
  document.addEventListener('yw:owner-leaving',retire);
  document.addEventListener('warmth:lang',()=>{
    if(!active()||busy||sheet.open)return;
    paint(true);
  });
  window.addEventListener('storage',e=>{
    if(!e.key||/(^|:)warmth\.notes$/.test(e.key))invalidate();
  });
  W.on(e=>{
    if(e.type!=='refresh'||!['files:change','core:privacy','all'].includes(e.scope))return;
    // Local file notifications can arrive before or after the save response.
    // Never retire an editor just opened on that same committed revision.
    if(e.scope==='files:change'&&e.project&&[saving,s.book].some(v=>v?.id===e.project&&v.rev===e.revision))return;
    invalidate();
  });
  W.onVisibility(on=>{
    if(closed)return;
    if(!on){suspend();return;}
    if(!W.isCurrentProfile()||W.draftOwner()!==owner){retire();return;}
    const next=hint();
    if(visible&&!next)return;
    if(visible)suspend();
    visible=true;paint();run(()=>resume(next));
  });
}

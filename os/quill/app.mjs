import {h,set} from '../shared/markup.mjs';
import {uuid} from '../shared/uuid.mjs';
import {rehearsal} from '../stage/showcase.mjs';
import {Quill,takeLink,fault} from './session.mjs';
import {t,lang} from './strings.mjs';
import * as v from './views.mjs';
import * as m from './document.mjs';

const W=window.WOS,L=window.WarmthLink,owner=W.draftOwner();
const $=q=>document.querySelector(q);
const root=$('#quill'),main=$('#main'),sheet=$('#sheet'),scroll=$('#scroll');
const current=()=>W.isCurrentProfile()&&owner===W.draftOwner();
let store;
try{store=sessionStorage;}catch{}
const s=new Quill(L,current,changed,store);
s.onProjection=d=>modal?.joint?.refresh(d);
const signed=()=>{
  if(!s.user)return false;
  try{
    const mode=window.top.YowenID?.mode;
    return !mode||mode==='supabase';
  }catch{return false;}
};
const listing=(filter='desk',stack=[null])=>({filter,stack,before:stack.at(-1)});
const room=(id,history=false,stack=[null])=>({id,history,stack,before:stack.at(-1)});
let task=false,started=false,modal=null,draft=null,local=null,part=0,tab='draft',from=null;
let linked=null,timer,headerKey,reel;
function endReel(){
  if(!reel)return;
  reel.close();reel=null;headerKey='';
}
async function openReel(){
  if(reel||s.target||local||modal)return;
  if(s.pending)throw fault('PENDING');
  const epoch=s.epoch;
  const {desk}=await import('./reel-desk.mjs');
  s.guard(epoch);
  reel=desk({owner,active:()=>s.active(),leave:()=>{
    endReel();draw();status();scroll.scrollTop=0;
    main.querySelector('[data-act="reel"]')?.focus({preventScroll:true});
  },top:$('#top'),main,scroll,W});
  scroll.scrollTop=0;
}
const sample=rehearsal(()=>s.active(),warn);
function notice(msg=''){
  const n=$('#notice');
  clearTimeout(timer);
  n.textContent=msg;n.hidden=!msg;
  if(msg)timer=setTimeout(()=>notice(),6500);
}
function warn(msg){
  const n=$('#warning');
  if(!n){notice(msg);return;}
  n.hidden=false;n.textContent=msg;n.scrollIntoView({block:'nearest'});
}
function status(){
  root.setAttribute('aria-busy',String(task));
  const bar=$('#progress');
  bar.textContent=task?t('處理中…'):'';bar.hidden=!task;
  const p=$('#uncertain');
  p.hidden=!s.pending||task||!s.active();
  set(p,p.hidden?null:v.pending(s.pending));
}
function close(){
  modal?.booth?.stop();
  modal?.joint?.stop();
  sample.stop();
  if(sheet.open)sheet.close();
  sheet.replaceChildren();modal=null;
}
function dialog(type,key,body,data={}){
  close();notice();
  modal={type,...data};
  set(sheet,h`<div class="spread"><h2 id="heading">${t(key)}</h2>${v.btn('close','關閉')}</div>
    <p id="warning" class="accent" role="alert" hidden></p>${body}`);
  sheet.showModal();sheet.scrollTop=0;
}
function activeDoc(){
  if(!s.data?.id||s.target?.id!==s.data.id||s.error)throw fault('LINK_STUDIO_CHANGED');
  return s.data;
}
function valid(doc){
  const d=activeDoc();
  if(doc.id!==d.id||doc.tick!==d.tick||doc.phase!==d.phase||doc.digest!==d.digest)throw fault('LINK_STUDIO_CHANGED');
  return d;
}
function edit(){
  const d=activeDoc();
  if(d.id!==draft?.id||d.phase!=='open'){draft=null;throw fault('LINK_STUDIO_CHANGED');}
  const f=m.fields(d).get(draft.field.path);
  if(!f){draft=null;throw fault('LINK_STUDIO_FIELD');}
  dialog('edit','提出修改',v.editor(draft.field,draft,d.revision!==draft.rev,f));
}
function start(field,value){
  const d=activeDoc(),f=m.fields(d).get(field);
  if(!f)throw fault('LINK_STUDIO_FIELD');
  if(d.changes.some(e=>e.mine&&e.path===field))throw fault('LINK_STUDIO_PENDING');
  draft={id:d.id,rev:d.revision,field:f,value:value??f.value};
  edit();
}
function canDrop(){
  if(draft&&draft.value!==draft.field.value&&!window.confirm(t('放棄尚未送出的修改？')))return false;
  draft=null;return true;
}
function draw(){
  if(!s.active()||reel)return;
  if(!modal)sample.stop();
  document.documentElement.lang=lang();
  document.title=t('雙人創作室')+' · ANGEL Studio';
  const head=v.header(!!s.target||!!local,!!s.target);
  if(head.html!==headerKey){headerKey=head.html;set($('#top'),head);}
  const f=$('#main :focus'),key=f?[f.dataset.act,f.dataset.id]:null;
  if(local)set(main,v.local(local));
  else if(!s.target)set(main,v.home(signed()));
  else if(s.error)set(main,h`<section class="card"><p>${v.message(s.error)}</p>
    <div class="row">${v.btn('refresh','重試')}${v.btn('friends','真人好友')}${v.btn('home','返回')}</div></section>`);
  else if(!s.data)set(main,h`<p class="hint" role="status">${t('處理中…')}</p>`);
  else if(s.target.id)set(main,v.room(s.data,tab,part,s.log,s.target));
  else set(main,v.list(s.target,s.data));
  if(key?.[0])Array.from(main.querySelectorAll('button')).find(el=>el.dataset.act===key[0]&&el.dataset.id===key[1])?.focus({preventScroll:true});
}
function changed(event){
  if(event==='closed'){
    endReel();close();notice();draft=local=from=linked=null;
    headerKey='';set($('#top'),v.btn('back','返回'));
    set(main,h`<p class="hint">${v.message({code:'AUTH'})}</p>`);status();
    return;
  }
  if(!s.active())return;
  if(event==='revoked'||event==='error'){
    close();if(event==='revoked')draft=null;
  }else if(event==='state'&&s.target?.id){
    const d=activeDoc();
    if(d.phase!=='open')draft=null;
    if(modal?.joint){
      if(d.phase!=='open')close();
    }else if(modal?.booth){
      if(modal.booth.refresh(d))modal.doc=d;
      else {close();notice(v.message({code:'LINK_STUDIO_CHANGED'}));}
    }else if(modal?.doc?.id===d.id&&modal.doc.tick!==d.tick){
      close();notice(v.message({code:'LINK_STUDIO_CHANGED'}));
    }
    if(!s.pending&&draft&&draft.id===d.id&&(!modal||draft.rev!==d.revision))edit();
  }
  draw();status();
}
async function run(action){
  if(task||!s.active())return;
  task=true;notice();status();
  try{
    s.guard();
    await action();
  }catch(e){
    if(s.active()&&e.code!=='RETIRED'){
      if(s.pending&&modal)close();
      if(e.code==='LINK_STUDIO_CONFLICT'||e.code==='LINK_STUDIO_CHANGED')s.wake(0);
      warn(modal?.joint?.fail(e)||v.message(e));
    }
  }finally{
    task=false;status();
    if(!s.enabled)close();
  }
}
async function open(target,view='draft',keep=false){
  if(target){
    if(!signed()){dialog('account','登入雲端帳號',v.btn('account','登入雲端帳號'));return;}
    await s.connect();
  }
  s.guard();
  close();draft=null;local=null;tab=view;
  if(!keep){part=0;scroll.scrollTop=0;}
  await s.open(target);
}
async function sources(query='',stack=[0]){
  const n=s.epoch;
  const data=await W.api(m.sourceBase+'?q='+encodeURIComponent(query)+'&cursor='+stack.at(-1));
  s.guard(n);
  if(!Array.isArray(data.items))throw fault('missing_file');
  if(s.target)await s.open(null);
  close();draft=null;local={...data,query,stack};draw();scroll.scrollTop=0;
}
async function preview(id,include=false){
  const n=s.epoch,doc=await m.read(W,id,include);
  s.guard(n);
  dialog('preview','本機預覽',v.preview(doc,signed()),{doc});
}
async function peers(doc){
  await s.connect();
  if(s.pending){close();throw fault('PENDING');}
  const people=await s.peers();
  s.guard();
  const picked=people.find(x=>x.id===linked?.friend);
  if(picked)return invite(doc,picked);
  dialog('peers','選擇好友',v.selectFriend(people),{doc,people});
}
function invite(doc,friend){
  linked=null;
  if(!friend)throw fault('FRIEND');
  dialog('offer','確認分享內容',v.invitation(doc,friend),{doc,friend});
}
async function page(next){
  const stack=local?.stack||s.target.stack;
  const after=local?local.next:(s.log||s.data)?.next;
  if(next?after==null:stack.length<=1)return;
  const cursors=next?[...stack,after]:stack.slice(0,-1);
  if(local)return sources(local.query,cursors);
  if(s.target.id)return open(room(s.target.id,true,cursors),'history');
  return open(listing(s.target.filter,cursors));
}
async function changeTab(value,keep=false){
  const d=activeDoc();
  if(d.phase!=='open')throw fault('LINK_STUDIO_CHANGED');
  if(s.target.history||value==='history')return open(room(d.id,value==='history'),value,keep);
  tab=value;scroll.scrollTop=0;draw();
}
function decide(op,id){
  const doc=activeDoc();
  const c=id?doc.changes?.find(x=>x.id===id):null;
  if(id&&!c)throw fault('LINK_STUDIO_CHANGED');
  dialog('act',v.operation(op,doc),v.confirm(op,doc,c),{doc,c,op});
}
async function applied(r){
  close();draft=null;
  if(!s.active())return;
  if(r.id!==s.target?.id)await open(room(r.id));
  else{
    const n=s.epoch;
    if(s.reading)await s.reading;
    s.guard(n);
    await s.refresh();
  }
  notice(t('操作已確認。'));
}
async function submit(type,values){
  if(type==='search')return sources(values.q);
  if(!modal||s.pending)throw fault('PENDING');
  const {doc,friend}=modal;
  if(type==='offer'&&modal.type==='offer'&&values.ok){
    const args=m.invitation(doc,friend,values.title);
    return applied(await s.send('offer',args,()=>m.recheck(W,s,doc,friend)));
  }
  if(type==='proposal'&&modal.type==='edit'){
    const d=activeDoc();
    if(d.revision!==draft.rev){edit();throw fault('LINK_STUDIO_CONFLICT');}
    draft.value=values.after;
    const args=m.proposal(d,draft.field,draft.value);
    return dialog('proposal','核對提案',v.check(d,draft.field,draft.value),{doc:d,args});
  }
  if(type==='save'&&modal.type==='save'){
    valid(doc);
    const r=await m.save(W,s,doc,modal.file,values.title);
    s.guard();
    return dialog('saved','已保存在虛擬檔案。',h`<strong>${r.title}</strong><div class="row">
      ${v.btn('files','虛擬檔案')}${doc.kind==='stage'&&v.primary('open-stage','分鏡劇場')}</div>`,{file:r.id});
  }
}
async function openJoint(){
  if(s.pending)throw fault('PENDING');
  const original=activeDoc(),n=s.epoch;
  if(original.phase!=='open')throw fault('LINK_STUDIO_CHANGED');
  const {createJoint}=await import('./joint-desk.mjs');
  s.guard(n);
  const doc=valid(original);
  dialog('joint','共同剪接',h`<section id="joint" class="reel-stack">
    <div data-head class="reel-stack"></div><p role="status" data-feedback hidden></p>
    <div data-body class="reel-stack"><p>${t('處理中…')}</p></div></section>`,{doc});
  const ticket=modal;
  const active=()=>s.active()&&modal===ticket;
  const expire=()=>{
    if(active()){close();notice(t('共同剪接已結束或授權已變動。'));}
  };
  ticket.joint=createJoint($('#joint'),{
    owner,active,expire,check:valid,message:v.message,
    fail:e=>{
      if(!active())return;
      if(s.denied(e)){s.revoke();return;}
      const msg=ticket.joint.fail(e);close();notice(msg);s.wake(0);
    },
    run:action=>run(async()=>{
      if(!active())return;
      const bar=$('#warning');
      if(bar)bar.hidden=true;
      const el=$('#joint');
      el.setAttribute('aria-busy','true');
      try{await action();}finally{if(active())el.removeAttribute('aria-busy');}
    }),
    reread:()=>s.wake(100),
    read:(d,known)=>s.rpc('cut_view',{p_id:d.id,p_me:s.me,p_tick:d.tick,p_known:known}),
    publish:async(d,state,op,body,check)=>{
      const result=await s.send('cut',{p_id:d.id,p_tick:d.tick,p_token:op==='patch'?state.live.id:state.token,p_op:op,p_body:body},check);
      if(!active())return;
      if(op==='revoke')close();
      else ticket.joint.acknowledge(op);
      if(s.reading)await s.reading;
      s.guard(n);
      await s.refresh();
      if(!s.active()||s.data?.tick<result.tick)throw fault('LINK_STUDIO_CHANGED');
      if(!modal)notice(t('操作已確認。'));
    }
  });
  await ticket.joint.refresh(doc);
}
async function openBooth(){
  if(s.pending)throw fault('PENDING');
  const doc=activeDoc(),n=s.epoch;
  if(doc.phase!=='open'||!doc.samples)throw fault('MISSING');
  const {createDesk}=await import('./take-desk.mjs');
  s.guard(n);
  const d=valid(doc);
  const expire=()=>{close();notice(v.message({code:'LINK_STUDIO_OPTIN'}));s.wake(0);};
  if(d.due!=null&&d.due<=performance.now())return expire();
  dialog('takes','雙人試錄',h`<section id="booth"></section>`,{doc:d});
  const ticket=modal;
  const permit=target=>{
    const now=valid(target);
    if(!now.samples||now.samples.until!==target.samples.until||now.samples.mode!==target.samples.mode||
        now.due!=null&&now.due<=performance.now())throw fault('LINK_STUDIO_OPTIN');
  };
  const fail=e=>{
    if(modal!==ticket||!s.active()||e?.code==='RETIRED')return;
    if(s.denied(e)){s.revoke();return;}
    if(['LINK_STUDIO_CHANGED','LINK_STUDIO_OPTIN'].includes(e?.code))s.wake(0);
    warn(v.message(e));
  };
  ticket.booth=createDesk($('#booth'),d,{
    active:()=>s.active()&&modal===ticket,check:permit,expire,fail,
    clear:()=>{const message=$('#warning');if(message)message.hidden=true;},
    listen:(record,clip)=>s.rpc('listen',{p_id:record.id,p_me:s.me,p_tick:record.tick,p_clip:clip}),
    publish:(record,op,body,media)=>run(async()=>{
      permit(record);
      const result=await s.send('sample',{p_id:record.id,p_tick:record.tick,p_until:record.samples.until,
        p_op:op,p_body:body,p_bytes:media},()=>permit(record));
      const inside=modal===ticket;
      await applied(result);
      if(inside&&s.active()&&!s.error&&s.data?.id===record.id&&s.data.phase==='open'&&s.data.tick>=result.tick){
        await openBooth();
      }
    })
  });
}
async function back(){
  if(modal){
    if(modal.joint?.back())return;
    if(modal.joint?.hasDraft()&&!window.confirm(t('放棄尚未送出的修改？')))return;
    if(modal.booth?.hasDraft()&&!window.confirm(t('放棄未送出的試錄？')))return;
    if(modal.type==='proposal')return edit();
    if(canDrop())close();
    return;
  }
  if(local)return open(null);
  if(s.target?.id){
    if(tab!=='draft'&&s.data?.phase==='open')return changeTab('draft',true);
    return open(from||listing());
  }
  if(s.target)return open(null);
  W.back();
}
async function act(a,k,b){
  if(a==='back'||a==='close')return back();
  if(a==='home'){if(canDrop())return open(null);return;}
  if(a==='refresh'){
    if(local)return sources(local.query,local.stack);
    if(s.target)return s.refresh();
    return;
  }
  if(a==='stage')return W.go('Stage.html',b);
  if(a==='friends')return W.go('Social.html',b);
  if(a==='takes')return openBooth();
  if(a==='joint')return openJoint();
  if(a==='reel')return openReel();
  if(a==='files')return W.go('Files.html',b);
  if(a==='account')return W.go('Account',b);
  if(a==='open-stage'&&modal?.type==='saved'){
    store.setItem('warmth.stage.open',JSON.stringify({id:modal.file,at:0,owner,scope:window.YWIdn?.scope||'',time:Date.now()}));
    close();return W.go('Stage.html',b);
  }
  if(a==='lookup'||a==='retry'){
    const r=a==='lookup'?await s.lookup():await s.retry();
    if(!r)throw fault('NO_RECEIPT');
    return applied(r);
  }
  if(a==='forget'){
    if(window.confirm(t('停止追蹤不會撤銷已送達的操作。請先確認合作清單。'))){s.forget();s.wake(0);}
    return;
  }
  if(a==='desk')return open(listing(k||'desk'));
  if(a==='room'){
    from=s.target?.filter?s.target:null;
    return open(room(k));
  }
  if(a==='local')return sources();
  if(a==='preview')return preview(k);
  if(a==='directions'&&modal?.type==='preview')return preview(modal.doc.id,!modal.doc.body.cues);
  if(['proof','proofLine','ambience'].includes(a))
    return sample.click(b,modal?.doc?.body??s.data?.body);
  if(a==='peers')return peers(modal.doc);
  if(a==='friend')return invite(modal.doc,modal.people.find(x=>x.id===k));
  if(a==='prev'||a==='next')return page(a==='next');
  if(a==='tab')return changeTab(k,true);
  if(a==='part'){part=Number(k);draw();scroll.scrollTop=0;return;}
  if(a==='locate'){
    const i=m.parts(activeDoc()).findIndex(x=>x.items.some(f=>f.path===k));
    if(i<0)throw fault('LINK_STUDIO_FIELD');
    part=i;await changeTab('draft',true);
    const item=Array.from(main.querySelectorAll('.field')).find(n=>n.dataset.id===k);
    item?.focus({preventScroll:true});item?.scrollIntoView({block:'center'});return;
  }
  if(s.pending)throw fault('PENDING');
  if(a==='save'){
    const doc=activeDoc();
    return dialog('save','另存副本',v.save(doc),{doc,file:uuid()});
  }
  if(a==='edit')return start(k);
  if(a==='again'){
    const c=s.log?.items.find(x=>x.id===k&&x.mine);
    if(!c)throw fault('LINK_STUDIO_CHANGED');
    return start(c.path,c.after);
  }
  if(a==='discard'||a==='revise'||a==='rebase'){
    if(a==='discard'){draft=null;close();return;}
    if(a==='revise')return edit();
    return start(draft.field.path,draft.value);
  }
  if(a==='propose'&&modal?.type==='proposal'){
    const {doc,args}=modal;valid(doc);
    return applied(await s.send('propose',args,()=>valid(doc)));
  }
  if(['join','decline','end','accept','reject','withdraw'].includes(a))return decide(a==='end'?'close':a,k);
  if(a==='confirm'&&modal?.type==='act'){
    const {doc,c,op}=modal;valid(doc);
    return applied(await s.send('act',{p_id:doc.id,p_op:op,p_tick:doc.tick,p_edit:c?.id||null},()=>valid(doc)));
  }
}
root.addEventListener('toggle',e=>{
  if(e.target.tagName==='DETAILS'&&!e.target.open&&e.target.querySelector('.cue-sample:not([hidden])'))sample.stop();
},true);
root.addEventListener('click',e=>{
  const b=e.target.closest('button[data-act]');
  if(!b)return;
  e.preventDefault();
  if(!s.alive){if(b.dataset.act==='back')W.back();return;}
  if(['takes','joint'].includes(b.dataset.act)&&!e.isTrusted)return;
  run(()=>act(b.dataset.act,b.dataset.id,b));
});
root.addEventListener('input',e=>{
  if(modal?.type==='edit'&&draft&&e.target.name==='after')draft.value=e.target.value;
});
root.addEventListener('change',e=>{
  if(e.target.id==='section')run(()=>act('part',e.target.value));
});
root.addEventListener('submit',e=>{
  e.preventDefault();
  const data=Object.fromEntries(new FormData(e.target));
  run(()=>submit(e.target.dataset.form,data));
});
sheet.addEventListener('cancel',e=>{e.preventDefault();run(back);});
W.hasBack=()=>true;
W.handleBack=()=>{
  if(reel){reel.back();return true;}
  if(!s.alive||!modal&&!task&&!local&&!s.target)return false;
  run(back);return true;
};
async function launch(){
  linked=takeLink(store,s.user,owner);
  if(linked?.desk&&signed())return open(room(linked.desk));
  if(linked?.file){await sources();return preview(linked.file);}
  if(linked?.friend)return sources();
}
function pause(){
  if(!s.enabled)return;
  reel?.pause();s.pause();close();notice();
  if(!reel)main.replaceChildren();
  // Unsaved edits stay in memory only until a new authorised projection
  // arrives. Never restore private markup from the back/forward cache.
  status();
}
function resume(){
  if(!s.alive||s.enabled)return;
  try{
    s.resume();
    if(reel){reel.resume();status();return;}
    draw();status();
    if(!started){started=true;run(launch);}
    else if(local)run(()=>sources(local.query,local.stack));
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
  if(reel){document.documentElement.lang=lang();reel.translate();return;}
  draw();status();
  if(modal?.type==='edit'&&draft)edit();
});

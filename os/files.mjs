import {h,set} from './shared/markup.mjs';
import {uuid} from './shared/uuid.mjs';

const W=window.WOS,I=window.WarmthI18n;
const t=key=>I.t('files.'+key);
const $=sel=>document.querySelector(sel);
const root=$('#files'),list=$('#docs'),dialog=$('dialog'),modal=$('#modal'),feedback=$('#feedback'),failure=$('#failure');
const api='/api/core/files';
const state={parent:'',trash:false,q:'',cursor:0,data:null,live:false,closed:false,busy:false,edit:null,epoch:0,queued:false};
const active=()=>!state.closed&&state.live&&W.isCurrentProfile();
const time=at=>new Intl.DateTimeFormat(I.lang(),{dateStyle:'medium',timeStyle:'short'}).format(at);
const kb=n=>(n/1024).toLocaleString(I.lang(),{maximumFractionDigits:1})+' KiB';
const kind=k=>t(k==='knowledge'?'knowledge':k==='folder'?'folder':k==='table'?'table':k==='stage'?'stage':'text');
const svg=k=>h`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${k==='folder'?'M2 6a2 2 0 012-2h5l3 3h8a2 2 0 012 2v9a2 2 0 01-2 2H4a2 2 0 01-2-2zM2 11h20':
  k==='table'?'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15':
  'M5 2h9l5 5v15H5zM14 2v6h5M9 12h6m-6 4h5'}"/></svg>`;
const button=(op,caption,cls='',id='')=>h`<button type="button" data-op="${op}" data-id="${id}" class="${cls}">${caption}</button>`;
const txt=(key,caption,value,max=100)=>h`<label>${caption}<input name="${key}" required maxlength="${max}" value="${value}" autocomplete="off"></label>`;
function say(msg='',error=false) {
  const target=dialog.open?failure:feedback;
  target.classList.toggle('error',error);
  target.textContent=msg;
}
function clear() {
  if (dialog.open) dialog.close();
  modal.replaceChildren();
  failure.textContent='';
  state.edit=null;
}
function close() {
  state.closed=true;state.epoch++;
  state.data=null;state.parent='';state.q='';
  clear();list.replaceChildren();say(t('expired'),true);
}
function check(epoch) {
  if (state.closed||!W.isCurrentProfile()) {close();throw new Error('expired');}
  return epoch===state.epoch&&active();
}
function error(e) {
  if (!active()) return;
  const codes=['bad_filename','name_conflict','out_of_space','too_large','invalid_folder','folder_depth','confirm_required','file_changed','missing_file','not_empty','read_only','invalid_excerpt','role_permission','compose_pending'];
  const reason=e?.data?.error||e.message;
  if (reason==='profile_changed') return close();
  if (reason==='file_changed'&&state.edit?.op==='edit') {
    const copy=$('[data-op="copy"]');
    if (copy) copy.hidden=false;
  }
  say(t(codes.includes(reason)?reason:'failed'),true);
}
function setBusy(on) {
  state.busy=on;
  root.setAttribute('aria-busy',String(on));
  $('#reload').disabled=on;
  const submit=dialog.querySelector('[type=submit]');
  if (submit) submit.disabled=on;
  if (on) say(t('loading'));
}
async function run(fn) {
  if (state.busy||!active())return;
  setBusy(true);
  try {
    await fn();
    if (active() && (dialog.open?failure:feedback).textContent===t('loading'))say();
  } catch(e){error(e);}
  finally {
    setBusy(false);
    if (active()&&state.queued&&!dialog.open) {
      state.queued=false;
      queueMicrotask(()=>run(()=>load()));
    }
  }
}
function translate() {
  document.documentElement.lang=I.lang();
  document.title=t('title')+' · WARMTH OS';
  $('h1').textContent=t('title');
  $('#back').ariaLabel=t('back');
  $('#reload').ariaLabel=t('reload');
}
function render() {
  const d=state.data;
  if (!d||!active())return;
  const path=state.trash?t('trash'):state.q?t('results'):d.dir.at(-1)?.title||t('root');
  set(list,h`<section class="summary">
    <div class="line">
      <strong>${t('sub')}</strong>${button('trash',state.trash?t('root'):t('trash'),'light')}
    </div>
    <p>${t('scope')}</p>
    <div class="row"><meter min="0" max="${d.capacity}" value="${d.bytes}" aria-label="${t('storage')}"></meter>
      <small>${kb(d.bytes)} / ${kb(d.capacity)}</small></div>
  </section>
  <form id="find" class="row"><input type="search" name="q" placeholder="${t('search')}" aria-label="${t('search')}" value="${state.q}" maxlength="120">
    <button type="submit">${t('searchBtn')}</button>
    ${state.q&&button('reset',t('reset'))}
  </form>
  ${!state.trash&&h`<div class="row">
    ${button('folder',t('newFolder'))}${button('text',t('newFile'),'primary')}${button('knowledge',t('knowledge'))}
    <label class="file">${t('import')}<input id="source" type="file" accept="text/plain,.txt,.md"></label>
  </div>`}
  ${!state.trash&&!state.q&&d.dir.length>0&&h`<nav>${button('parent',t('root'),'plain')}
    ${d.dir.slice(0,-1).map(p=>h` / ${button('parent',p.title,'plain',p.id)}`)}</nav>`}
  <div class="line"><h2>${path}</h2><small>${d.total}</small></div>
  <div class="rows">
  ${!d.items.length&&h`<p class="empty">${t('empty')}</p>`}
  ${d.items.map(item=>h`<article>
    <button type="button" class="document" data-op="${state.trash?'restore':'open'}" data-id="${item.id}">
      ${svg(item.kind)}
      <span><b>${item.title}</b><small>${kind(item.kind)} · ${time(item.updated)} ${item.kind!=='folder'&&' · '+kb(item.size)}</small></span>
    </button>
    ${state.trash?h`<div class="row">${button('restore',t('restore'),'plain',item.id)}${button('purge',t('purge'),'warn',item.id)}</div>`:
      h`<button type="button" class="more" aria-label="${t('actions')} · ${item.title}" data-op="actions" data-id="${item.id}">•••</button>`}
    </article>`)}
  </div>
  <div class="line">${state.cursor>0&&button('prev',t('prev'))}${d.next!=null&&button('next',t('next'))}</div>`);
}
// Preserve an existing draft. Recheck the actual row before opening it,
// including when a cached file window is reactivated.
async function visitResult(request) {
  try {
    const hit=await W.findIntent.resolve(request);
    if (!active())return;
    if(hit.kind==='folder')return await navigate(hit.id);
    await navigate(hit.parent);
    if(!active())return;
    const epoch=state.epoch,data=await W.api(api+'/'+hit.id);
    if(!check(epoch))return;
    if(data.rev!==hit.rev||data.parent!==hit.parent||data.kind!==hit.kind)throw Error('changed');
    doc(data);
  } catch {
    if(!active())return;
    if(!state.data)await navigate();
    say(I.t('find.expired'),true);
  }
}
async function load(reset=false) {
  if (!active())return;
  const epoch=++state.epoch;
  const query=new URLSearchParams({parent:state.parent,q:state.q,trash:state.trash?'1':'0',cursor:state.cursor});
  let data;
  try { data=await W.api(api+'?'+query); }
  catch(e){
    if (!check(epoch))return;
    if (state.parent&&e.status===404) return navigate();
    state.data=null;list.replaceChildren();throw e;
  }
  if (!check(epoch)) return;
  if (state.cursor>0&&!data.items.length) {state.cursor=0;return load(true);}
  state.data=data;
  render();
  if (reset) { list.scrollTop=0;list.focus({preventScroll:true}); }
}
function navigate(parent='',q='',trash=false,cursor=0) {
  Object.assign(state,{parent,q,trash,cursor});
  return load(true);
}
function form(op,item,title,content,confirm,extra={}) {
  if (!active())return;
  state.edit={op,item,...extra};
  set(modal,h`<div class="line"><h2 id="task">${title}</h2>${button('cancel',t('close'),'plain')}</div>
    <form id="action">${content}${confirm&&h`<button type="submit" class="${op==='purge'?'warn':'primary'}">${confirm}</button>`}</form>`);
  if (!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
  failure.textContent='';
  feedback.textContent='';
  modal.querySelector('input[name],textarea:not([readonly])')?.focus({preventScroll:true});
}
function draft(kind='text',name='',text='',parent=state.parent) {
  const folder=kind==='folder';
  form('create',{kind,id:uuid(),parent},t(folder?'newFolder':'newFile'),
    h`${txt('title',t('name'),name)}
      ${!folder&&h`<label>${t('body')}<textarea name="text" rows="10" maxlength="131072">${text}</textarea></label>`}`,t('create'));
}
function doc(d) {
  const old=d.reading!==d.rev,editable=!old&&d.kind==='text';
  const links=[{rev:d.rev,updated:d.updated},...d.history];
  form(old?'revert':'edit',d,d.title,h`<small>${kind(d.kind)} · v${d.reading} · ${time(d.at)}</small>
    ${d.kind==='table'&&h`<p>${t('read_only')}</p>`}
    <label>${t('body')}<textarea rows="10" maxlength="131072" name="text" ${editable?'':'readonly'}>${d.body}</textarea></label>
    <div class="row">${button('download',t('export'))}${d.kind==='stage'?button('stage',t('openStage'),'primary'):button('copy',t('copy'))}</div>
    ${d.kind==='knowledge'&&h`<p>${t('knowledgeBody')}</p>${!old&&button('knowledge',t('knowledgeOpen'),'primary')}`}
    ${editable&&h`<div class="row">${button('knowledge',t('knowledgeLink'))}</div>`}
    ${!old&&(d.kind==='stage'||editable)&&h`<div class="row">${button('quill','ANGEL Studio')}</div>`}
    ${old&&d.kind==='stage'&&h`<p>${t('stageOld')}</p>`}
    ${d.kind==='table'&&h`<p>${t('selection')}</p><div class="row">
      ${button('remember',t('remember'))}${button('compose',t('compose'))}${button('agent',t('agent'))}
    </div>`}
    ${links.length>1&&h`<details><summary>${t('versions')}</summary>
      ${links.map(p=>button('version','v'+p.rev+' · '+time(p.updated),p.rev===d.reading?'chosen':'',p.rev))}</details>`}`,
    old&&d.kind==='text'?t('revert'):editable?t('save'):null);
}
function prompt(item) {
  form('actions',item,item.title,h`${['rename','move','remove'].map(op=>button(op,t(op),op==='remove'?'warn':''))}`);
}
async function destination(op,item) {
  const epoch=state.epoch;
  const {items}=await W.api(api+'?folders=1');
  if (!check(epoch)||state.edit?.item?.id!==item.id&&op==='move')return;
  const index=new Map(items.map(d=>[d.id,d]));
  const folders=[['',t('root')]];
  for(const dir of items) {
    let p=dir; const titles=[];
    while(p && p.id!==item.id && titles.length<=12){titles.unshift(p.title);p=index.get(p.parent);}
    if (!p)folders.push([dir.id,titles.join(' / ')]);
  }
  form(op,item,t(op),h`<b>${item.title}</b>
    ${op==='restore'&&txt('title',t('name'),item.title)}
    <label>${t('target')}<select name="parent">${folders.map(([id,name])=>h`<option value="${id}" ${id===item.parent?'selected':''}>${name}</option>`)}</select></label>`,t(op));
}

function isDirty(){
  if (!state.edit) return false;
  const {item,op}=state.edit;
  const form=$('#action');
  if (!form) return false;
  if (op==='edit') return form.elements.namedItem('text').value!==item.body;
  return op==='create'&&!!(form.elements.title.value||form.elements.namedItem('text')?.value);
}
function discard(){
  return !isDirty()||window.confirm(t('discard'));
}
function back() {
  if (state.busy)return;
  if (dialog.open) {
    if (!discard())return;
    clear();
    if (state.queued) {state.queued=false;run(()=>load());}
    return;
  }
  if (state.q||state.trash||state.parent)
    return run(()=>navigate(state.q?state.parent:state.data?.dir?.at(-2)?.id||'', '',state.q?state.trash:false));
  W.back();
}
function exportText(title,text,stage=false) {
  const url=URL.createObjectURL(new Blob([text],{type:stage?'application/json':'text/plain;charset=utf-8'}));
  const a=document.createElement('a');a.download=title.replace(/[\\/:*?"<>|]/g,'-')+(stage?'.stage.json':'.txt');a.href=url;
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
async function action(key,id) {
  const current=state.edit?.item;
  const item=state.data?.items.find(r=>r.id===id)||current;
  const epoch=state.epoch;
  if (key==='folder'||key==='text') return draft(key);
  if (key==='parent') return navigate(id);
  if (key==='trash') return navigate('','',!state.trash);
  if (key==='reset') return navigate(state.parent,'',state.trash);
  if (key==='next'||key==='prev') return navigate(state.parent,state.q,state.trash,key==='next'?state.data.next:Math.max(0,state.cursor-50));
  if (!item&&key!=='knowledge')return;
  if (key==='agent'&&current?.kind==='table'&&active()) {
    clear();
    return W.go('Flow.html#table='+encodeURIComponent(current.id));
  }
  if (key==='remember'||key==='compose') {
    const text=$('#action textarea');
    const excerpt=text.selectionEnd>text.selectionStart?text.value.slice(text.selectionStart,text.selectionEnd):current.body.slice(0,440);
    let roles=[];
    if (key==='remember') {
      const data=await W.api('/api/characters');
      if(!check(epoch)||state.edit?.item!==current)return;
      roles=(data.characters||data).filter(c=>c?.id && c.kind!=='npc' && !c.data?.sandbox && !c.data?.blocked && c.data?.memoryPrefs?.longTerm!==false).map(c=>({id:c.id,name:c.name}));
      if(!roles.length)throw Error('role_permission');
    }
    form(key,current,t(key),h`<p>${t(key+'Hint')}</p>
      ${key==='remember'&&h`<label>${t('recipient')}
        <select name="actor" required><option value="">—</option>
          ${roles.map((role,i)=>h`<option value="${i}">${role.name} · ${i+1}</option>`)}</select>
        </label>`}
      <label>${t('excerpt')}<textarea name="excerpt" required maxlength="440" rows="6">${excerpt.slice(0,440)}</textarea></label>`,t(key==='remember'?'authorize':'openEditor'),{roles});
    return;
  }
  if (key==='open') {
    if(item.kind==='folder')return navigate(item.id);
    const data=await W.api(api+'/'+item.id);
    if (check(epoch))doc(data);
  } else if (key==='actions')prompt(item);
  else if (key==='download')exportText(current.title,$('textarea').value,current.kind==='stage');
  else if (key==='knowledge') {
    if (current && current.reading===current.rev && ['knowledge','text'].includes(current.kind)) {
      if(isDirty())return say(t('knowledgeDirty'),true);
      sessionStorage.setItem('warmth.knowledge.open',JSON.stringify({id:current.id,rev:current.rev,kind:current.kind,
        owner:W.draftOwner(),at:Date.now()}));
      clear();
    } else sessionStorage.removeItem('warmth.knowledge.open');
    W.go('Knowledge.html');
  }
  else if (key==='quill'&&current?.reading===current?.rev&&['stage','text'].includes(current?.kind)) {
    if(!discard())return;
    sessionStorage.setItem('warmth.quill.open',JSON.stringify({file:current.id,owner:W.draftOwner(),at:Date.now()}));
    clear(); W.go('Quill.html');
  }
  else if (key==='stage'&&current?.kind==='stage') {
    const payload={id:current.id,at:current.reading===current.rev?0:current.reading,
      owner:W.draftOwner(),scope:window.YWIdn?.scope||'',time:Date.now()};
    sessionStorage.setItem('warmth.stage.open',JSON.stringify(payload));
    clear(); W.go('Stage.html');
  }
  else if (key==='copy')draft('text',current.title.slice(0,86)+' · '+t('copyLabel'),$('textarea').value,current.parent);
  else if (key==='version') {
    if(!discard())return;
    const data=await W.api(api+'/'+current.id+'?at='+Number(id));
    if (check(epoch)&&dialog.open&&current.id===state.edit?.item.id)doc(data);
  } else if (key==='restore'||key==='move')return destination(key,item);
  else if (key==='rename')form(key,item,t(key),txt('title',t('name'),item.title),t(key));
  else if (key==='remove')form('trash',item,t(key),h`<p>${item.title}</p><p>${t('trashHint')}</p>`,t(key));
  else if (key==='purge')form(key,item,t(key),h`<p>${item.title}</p>${txt('confirm',t('purgeHint'),'')}`,t(key));
}
async function save(form) {
  const data=Object.fromEntries(new FormData(form)),{item,op}=state.edit;
  const epoch=state.epoch;
  if (op==='remember'||op==='compose') {
    const excerpt=data.excerpt.trim();
    if (!excerpt || excerpt.length>440) throw Error('invalid_excerpt');
    if (op==='remember') {
      const actor=state.edit.roles[Number(data.actor)];
      if(!actor || data.actor==='')throw Error('role_permission');
      await W.api(api+'/'+item.id+'/remember',{body:{excerpt,rev:item.rev,confirmed:true,characterId:actor.id,characterName:actor.name}});
      if (!check(epoch))return;
      clear();say(t('remembered'));return;
    }
    const fresh=await W.api(api+'/'+item.id);
    if (!check(epoch)||fresh.rev!==item.rev||fresh.kind!=='table') throw Error('file_changed');
    if (sessionStorage.getItem('an:compose') || sessionStorage.getItem('an:open')) throw Error('compose_pending');
    const handoff=JSON.stringify({text:'WARMTH TABLE · '+excerpt,owner:W.draftOwner(),t:Date.now()});
    sessionStorage.setItem('an:compose',handoff);
    if (sessionStorage.getItem('an:compose')!==handoff) throw Error('failed');
    clear();
    W.go('Angel.html');
    return;
  }
  const payload={id:item.id,rev:item.rev,op};
  if(op==='edit')payload.text=data.text;
  if(op==='revert')payload.at=item.reading;
  if(op==='create')Object.assign(payload,{kind:item.kind,title:data.title,parent:item.parent,text:data.text||''});
  if(op==='rename'||op==='restore')payload.title=data.title;
  if(op==='move'||op==='restore')payload.parent=data.parent;
  if(op==='purge')payload.confirm=data.confirm;
  const fields=[...form.querySelectorAll('input,textarea,select')];
  try {
    fields.forEach(el=>el.disabled=true);
    await W.api(api,{body:payload});
  } finally {fields.forEach(el=>el.disabled=false);}
  if (epoch!==state.epoch||state.closed)return;
  clear();state.queued=false;
  if (!active())return;
  await load();
  if(active())say(t('done'));
}
list.addEventListener('submit',e=>{
  e.preventDefault();
  const q=new FormData(e.target).get('q').trim();
  run(()=>navigate(q?'':state.parent,q,state.trash));
});
modal.addEventListener('submit',e=>{e.preventDefault();run(()=>save(e.target));});
list.addEventListener('change',e=>{
  if(e.target.id!=='source')return;
  const file=e.target.files[0];e.target.value='';
  if (!file)return;
  run(async()=>{
    const epoch=state.epoch;
    if (file.size>state.data.limit)throw Error('too_large');
    const body=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
    if (body.includes('\u0000'))throw Error('failed');
    if(check(epoch))draft('text',file.name.slice(0,100),body);
  });
});
root.addEventListener('click',ev=>{
  const el=ev.target.closest('[data-op]');
  if (!el)return;
  if(el.dataset.op==='cancel')back();
  else run(()=>action(el.dataset.op,el.dataset.id));
});
$('#back').onclick=back;
$('#reload').onclick=()=>run(()=>load());
dialog.addEventListener('cancel',e=>{e.preventDefault();back();});
W.hasBack=()=>true;
W.handleBack=()=>{
  if (!state.closed&&(state.parent||state.q||state.trash||dialog.open)) {back();return true;}
  return false;
};
document.addEventListener('warmth:lang',()=>{translate();if(!dialog.open)render();});
translate();
if (!W.live) say(t('unavailable'),true);
else {
  W.onOwnerChange(close);
  W.on(ev=>{
    if(!active()||ev.type!=='refresh'||!['files:change','core:privacy','all'].includes(ev.scope))return;
    if (dialog.open||state.busy)state.queued=true;
    else run(()=>load());
  });
  W.onVisibility(on=>{
    state.live=on;
    if (state.closed||!on)return;
    const request=W.findIntent?.take();
    if(request){
      if (state.busy||dialog.open)return W.toast(I.t('find.editing'));
      return run(()=>visitResult(request));
    }
    if (!dialog.open) run(()=>load());
  });
}

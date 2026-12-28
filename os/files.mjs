import {h,set} from './shared/markup.mjs';
import {uuid} from './shared/uuid.mjs';

const W=window.WOS,I=window.WarmthI18n;
const t=key=>I.t('files.'+key);
const $=sel=>document.querySelector(sel);
const root=$('#files'),list=$('#docs'),dialog=$('dialog'),modal=$('#modal'),feedback=$('#feedback'),failure=$('#failure');
const api='/api/core/files';
const state={parent:'',trash:false,q:'',cursor:0,data:null,live:false,closed:false,busy:false,edit:null,epoch:0,queued:false};
const OPEN='warmth.files.open';   // {id,owner,at}: a document card in a chat asks for its file here
const blobs=[];
const historyPage=(id,rev=0)=>W.api(api+'/'+encodeURIComponent(id)+'?view=history&at='+rev);
const active=()=>!state.closed&&state.live&&W.isCurrentProfile();
const time=at=>new Intl.DateTimeFormat(I.lang(),{dateStyle:'medium',timeStyle:'short'}).format(at);
const mb=n=>(n/1048576).toLocaleString(I.lang(),{maximumFractionDigits:1})+' MiB';
const kb=n=>n>=1048576?mb(n):n<1024?n+' B':(n/1024).toLocaleString(I.lang(),{maximumFractionDigits:1})+' KiB';
const extOf=name=>/\.([a-z0-9]{1,8})$/i.exec(name||'')?.[1].toLowerCase()||'';
const TEXT=/^(txt|md|markdown|csv|tsv|json|html?|css|js|mjs|xml|ya?ml|log|srt)$/,BINARY=/^(docx|xlsx|pdf|png|jpe?g|webp|gif)$/;
const kind=(k,title)=>k==='file'||k==='text'&&TEXT.test(extOf(title))?(extOf(title)||'file').toUpperCase():t(k==='knowledge'?'knowledge':k==='folder'?'folder':k==='table'?'table':k==='stage'?'stage':'text');
const svg=k=>h`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${k==='folder'?'M2 6a2 2 0 012-2h5l3 3h8a2 2 0 012 2v9a2 2 0 01-2 2H4a2 2 0 01-2-2zM2 11h20':
  k==='table'?'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15':
  'M5 2h9l5 5v15H5zM14 2v6h5M9 12h6m-6 4h5'}"/></svg>`;
const tones={pdf:'pdf',docx:'word',xlsx:'sheet',csv:'sheet',tsv:'sheet',png:'image',jpg:'image',jpeg:'image',webp:'image',gif:'image',txt:'text',md:'text',markdown:'text',log:'text',srt:'text'};
const icon=item=>{
  const e=extOf(item.title);
  return item.kind==='file'||item.kind==='text'&&TEXT.test(e)?h`<i class="tag ${tones[e]||'code'}" aria-hidden="true">${e.slice(0,4)||'file'}</i>`:svg(item.kind);
};
const button=(op,caption,cls='',id='')=>h`<button type="button" data-op="${op}" data-id="${id}" class="${cls}">${caption}</button>`;
const txt=(key,caption,value,max=100)=>h`<label>${caption}<input name="${key}" required maxlength="${max}" value="${value}" autocomplete="off"></label>`;
function say(msg='',error=false) {
  const target=dialog.open?failure:feedback;
  target.classList.toggle('error',error);
  target.textContent=msg;
}
function clear() {
  if (dialog.open) dialog.close();
  for (const url of blobs.splice(0))URL.revokeObjectURL(url);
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
  const codes=['bad_filename','name_conflict','out_of_space','too_large','invalid_folder','folder_depth','confirm_required','file_changed','missing_file','not_empty','read_only','invalid_excerpt','role_permission','compose_pending','asset_space','asset_lost','no_table'];
  const reason=e?.data?.error||e.message;
  if (reason==='profile_changed') return close();
  if (reason==='file_changed'&&state.edit?.op==='share')return say(t('shareChanged'),true);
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
  const choices=$('#share-choices');
  if (choices)choices.disabled=on;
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
    if (active()&&sessionStorage.getItem(OPEN))queueMicrotask(openAsked);
    else if (active()&&state.queued&&!dialog.open) {
      state.queued=false;
      queueMicrotask(refresh);
    }
  }
}
// Reload after another page or a character changed a file. The last message
// stays, for example which of the chosen files could not be added.
async function refresh() {
  const text=feedback.textContent,bad=feedback.classList.contains('error');
  await run(()=>load());
  if (active()&&text!==t('loading')&&!dialog.open&&!feedback.textContent)say(text,bad);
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
    ${d.assets>0&&h`<small>${t('assets')} ${kb(d.assets)} / ${mb(d.assetCapacity)}</small>`}
  </section>
  <form id="find" class="row"><input type="search" name="q" placeholder="${t('search')}" aria-label="${t('search')}" value="${state.q}" maxlength="120">
    <button type="submit">${t('searchBtn')}</button>
    ${state.q&&button('reset',t('reset'))}
  </form>
  ${!state.trash&&h`<div class="row">
    ${button('folder',t('newFolder'))}${button('text',t('newFile'),'primary')}${button('github','GitHub')}
    <label class="file">${t('import')}<input id="source" type="file" multiple accept=".txt,.md,.csv,.json,.html,.htm,.docx,.xlsx,.pdf,.png,.jpg,.jpeg,.webp,.gif,text/plain,image/png,image/jpeg,image/webp,image/gif"></label>
  </div>`}
  ${!state.trash&&!state.q&&d.dir.length>0&&h`<nav>${button('parent',t('root'),'plain')}
    ${d.dir.slice(0,-1).map(p=>h` / ${button('parent',p.title,'plain',p.id)}`)}</nav>`}
  <div class="line"><h2>${path}</h2><small>${d.total}</small></div>
  ${!state.trash&&!state.q&&d.dir.length>0&&h`<div class="line share"><span>${sharedText(d)}</span>${button('share',t('share'),'',d.dir.at(-1).id)}</div>`}
  <div class="rows">
  ${!d.items.length&&h`<p class="empty">${t('empty')}</p>`}
  ${d.items.map(item=>h`<article>
    <button type="button" class="document" data-op="${state.trash?'restore':'open'}" data-id="${item.id}">
      ${icon(item)}
      <span><b>${item.title}</b><small>${!['folder','text','file'].includes(item.kind)&&h`${kind(item.kind,item.title)} · `}${time(item.updated)}${item.kind!=='folder'&&h` · <span class="n">${kb(item.size)}</span>`}${d.shares?.[item.id]&&h` · <em>${sharedCount(d.shares[item.id])}</em>`}</small></span>
    </button>
    ${state.trash?h`<div class="row">${button('restore',t('restore'),'plain',item.id)}${button('purge',t('purge'),'warn',item.id)}</div>`:
      h`<button type="button" class="more" aria-label="${t('actions')} · ${item.title}" data-op="actions" data-id="${item.id}">•••</button>`}
    </article>`)}
  </div>
  <div class="line">${state.cursor>0&&button('prev',t('prev'))}${d.next!=null&&button('next',t('next'))}</div>`);
}
const sharedCount=n=>t('shareCount').replace('{n}',n);
function sharedText(d) {
  const n=d.shares?.[d.dir.at(-1).id];
  return n?(d.inherited?t('shareUp')+' · ':'')+sharedCount(n):t('shareNone');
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
    const epoch=state.epoch,data=await historyPage(hit.id);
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
const kit=()=>import('./work-files.js').then(()=>window.YWWork);
const fetchFile=url=>W.host.fetch(url);
// Who wrote each version. Only the user or a character with edit access can.
function by(d,rev) {
  const id=d.edits?.[rev];
  return id?(Object.hasOwn(d.authors||{},id)&&d.authors[id]||'TA'):'';
}
function versions(d) {
  const links=[{rev:d.rev,updated:d.updated},...d.history];
  return links.length>1&&h`<details><summary>${t('versions')}</summary>
      ${links.map(p=>button('version','v'+p.rev+' · '+time(p.updated)+(by(d,p.rev)?' · '+by(d,p.rev):''),p.rev===d.reading?'chosen':'',p.rev))}</details>`;
}
async function asset(d) {
  const old=d.reading!==d.rev,epoch=state.epoch;
  form(old?'revert':'view',d,d.title,h`<small>${kind('file',d.title)} · v${d.reading} · ${time(d.at)}${by(d,d.reading)&&' · '+by(d,d.reading)}</small>
    <div id="look" role="status"><p>${t('loading')}</p></div>
    <div class="row">${button('fetch',t('download'),'primary')}${extOf(d.title).startsWith('htm')&&button('play',t('run'))}</div>
    ${versions(d)}`,old?t('revert'):null);
  const box=$('#look');
  try {
    const K=await kit(),p=await K.preview(d,fetchFile);
    if (p.image)blobs.push(p.image);
    if (!check(epoch)||!box.isConnected)return;
    const made=K.describe(d).made;
    // Every value in p.html was escaped by os/doc-write.js or work-files.js.
    box.innerHTML=p.image?'<img src="'+K.esc(p.image)+'" alt="">':p.html;
    if (made||p.note)box.insertAdjacentHTML('beforeend','<p>'+K.esc(t(made?'aiMade':'plainOnly'))+'</p>');
  } catch(e) {
    if (box.isConnected)box.textContent=t(/原檔不在/.test(e.message)?'asset_lost':'failed');
  }
}
function doc(d) {
  if (d.kind==='file')return asset(d);
  const old=d.reading!==d.rev,editable=!old&&d.kind==='text';
  form(old?'revert':'edit',d,d.title,h`<small>${kind(d.kind,d.title)} · v${d.reading} · ${time(d.at)}${by(d,d.reading)&&' · '+by(d,d.reading)}</small>
    ${d.kind==='table'&&h`<p>${t('read_only')}</p>`}
    <label>${t('body')}<textarea rows="10" maxlength="131072" name="text" ${editable?'':'readonly'}>${d.body}</textarea></label>
    <div class="row">${button('download',t('export'))}${d.kind==='text'&&/^html?$/.test(extOf(d.title))&&button('play',t('run'))}${old&&d.kind==='text'&&button('diff',t('diff'))}${d.kind==='stage'?button('stage',t('openStage'),'primary'):button('copy',t('copy'))}</div>
    ${d.kind==='knowledge'&&h`<p>${t('knowledgeBody')}</p>`}
    ${old&&d.kind==='stage'&&h`<p>${t('stageOld')}</p>`}
    ${d.kind==='table'&&h`<p>${t('selection')}</p><div class="row">
      ${button('remember',t('remember'))}${button('compose',t('compose'))}${button('agent',t('agent'))}
    </div>`}
    ${editable&&h`<div class="as"><small>${t('exportAs')}</small><div class="row">${['docx','xlsx','pdf'].map((x,i)=>button('as',['Word','Excel','PDF'][i],'',x))}</div><p>${t('exportHint')}</p></div>`}
    ${versions(d)}<div id="changes"></div>`,
    old&&d.kind==='text'?t('revert'):editable?t('save'):null);
}
function prompt(item) {
  form('actions',item,item.title,h`${item.kind==='folder'&&button('share',t('share'))}${['rename','move','remove'].map(op=>button(op,t(op),op==='remove'?'warn':''))}`);
}
// Sharing is off until the user picks a character and a level here. Each
// choice is saved at once; access is always resolved from the live tree.
const GRANT_PAGE=32;
function grantRows(page=0) {
  const edit=state.edit;
  if (!edit || edit.op!=='share')return;
  const query=($('#share-query')?.value||'').trim();
  const q=W.host?.WarmthSearch?.fold || (s=>s.normalize('NFKC').toLowerCase());
  const key=q(query);
  const rows=key?edit.people.filter(c=>q(c.name).includes(key)):edit.people;
  const pages=Math.ceil(rows.length/GRANT_PAGE);
  edit.page=Math.max(0,Math.min(pages-1,page));
  const slice=rows.slice(edit.page*GRANT_PAGE,(edit.page+1)*GRANT_PAGE);
  set($('#share-list'),h`${!slice.length&&h`<p class="empty">${t(query?'empty':'shareEmpty')}</p>`}
    ${slice.length>0&&h`<div class="grants">${slice.map(c=>h`<label><span><b>${c.name}</b>
      <small>${c.revokeOnly?t('revokeOnly'):c.from&&t('shareFrom')+' '+c.from}</small></span>
      <select data-actor="${c.id}" aria-label="${c.name}">${[['','shareOff'],['r','shareRead'],['w','shareWrite']].map(([v,k])=>
        h`<option value="${v}" ${v===(c.mode||'')?'selected':''} ${c.revokeOnly&&!!v?'disabled':''}>${t(k)}</option>`)}</select></label>`)}</div>`}
    ${pages>1&&h`<div class="row">${edit.page>0&&button('share-prev',t('prev'))}
      <span role="status">${edit.page+1} / ${pages}</span>
      ${edit.page+1<pages&&button('share-next',t('next'))}</div>`}`);
}
async function shareForm(id,q='',page=0) {
  const epoch=state.epoch;
  const grant=await W.api(api+'/'+encodeURIComponent(id)+'/sharing?view=picker');
  if (!check(epoch))return;
  if (!grant.tree||!grant.scope||!Array.isArray(grant.people))throw Error('file_changed');
  const own=new Map(grant.grants.map(g=>[g.actor,g]));
  const people=grant.people.map(c=>({...c,...own.get(c.id)})).sort((a,b)=>!!b.mode-!!a.mode);
  form('share',{id},t('share'),h`<p><b>${grant.title}</b></p><p>${t('shareHint')}</p>
    <fieldset id="share-choices">
      ${people.length>GRANT_PAGE&&h`<input type="search" id="share-query" placeholder="${t('search')}"
        aria-label="${t('search')}" maxlength="100" autocomplete="off" value="${q}">`}
      <div id="share-list"></div>
    </fieldset>`,null,{people,tree:grant.tree,scope:grant.scope});
  grantRows(page);
}
async function grantTo(select) {
  const edit=state.edit, epoch=state.epoch, id=edit.item.id;
  const actor=edit.people.find(c=>c.id===select.dataset.actor);
  if (!actor)throw Error('role_permission');
  const expected={tree:edit.tree,stamp:actor.stamp||'',scope:edit.scope,name:actor.name,created:actor.created};
  try {
    const next=await W.api(api+'/'+encodeURIComponent(id)+'/sharing',{body:{actor:actor.id,mode:select.value,expected}});
    if (edit!==state.edit || !select.isConnected)return;
    // Keep the control consistent even if another window came to the front
    // while the local write was finishing. Do not accept another user's data.
    const visible=check(epoch);
    const mine=next.grants.find(g=>g.actor===actor.id);
    actor.mode=mine?.mode||'';
    actor.from=mine?.from||'';
    actor.stamp=mine?.stamp||'';
    select.value=actor.mode;
    select.disabled=!!actor.revokeOnly&&!actor.mode;
    select.closest('label').querySelector('small').textContent=actor.revokeOnly?t('revokeOnly'):
      actor.from?t('shareFrom')+' '+actor.from:'';
    state.queued=true;
    if (visible)say(t('shareSaved'));
  } catch(e) {
    select.value=actor.mode||'';
    if (check(epoch)&&select.isConnected&&edit===state.edit)
      await shareForm(id,$('#share-query')?.value,edit.page);
    throw e;
  }
}
// Text the editor can hold stays editable. Everything else is kept as the
// original file. A name already in use gets a number.
async function put(file,parent) {
  const name=file.name.replace(/[\\/]/g,'-').normalize('NFC'),dot=name.lastIndexOf('.'),e=extOf(name);
  const stem=(dot>0?name.slice(0,dot):name).slice(0,86),tail=dot>0?name.slice(dot):'';
  if (!TEXT.test(e)&&!BINARY.test(e))throw Error('unsupported');
  let text=null;
  if (TEXT.test(e)&&file.size<=state.data.limit)try {
    text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
    if (text.includes('\u0000'))text=null;
  } catch { text=null; }
  if (text===null&&file.size>state.data.assetLimit)throw Error('too_big');
  for (let n=1;;n++) {
    const title=n===1?stem+tail:stem+' ('+n+')'+tail;
    try {
      if (text!==null)return await W.api(api,{body:{op:'create',kind:'text',id:uuid(),parent,title,text}});
      const body=new FormData();
      body.append('file',file);body.append('meta',JSON.stringify({id:uuid(),title,parent}));
      const res=await W.host.fetch(api+'/asset',{method:'POST',body}),data=await res.json().catch(()=>null);
      if (!res.ok)throw Error(data?.error||'failed');
      return data;
    } catch(e2) {
      if ((e2?.data?.error||e2.message)!=='name_conflict'||n>20)throw e2;
    }
  }
}
async function putAll(files) {
  const epoch=state.epoch,parent=state.parent,missed=[];
  let done=0;
  for (const file of files.slice(0,20)) {
    try { await put(file,parent);done++; }
    catch(e) {
      const why=e?.data?.error||e.message;
      if (why==='profile_changed')throw e;
      missed.push(file.name+' ('+t(['unsupported','too_big','asset_space','out_of_space','bad_filename'].includes(why)?why:'failed')+')');
    }
    if (!check(epoch))return;
  }
  await load();
  if (!active())return;
  say([done&&t('imported').replace('{n}',done),missed.length&&t('importMissed')+' '+missed.join('、'),files.length>20&&t('importMax')].filter(Boolean).join(' '),!!missed.length);
}
async function destination(op,item) {
  const epoch=state.epoch;
  const {items,shares}=await W.api(api+'?folders=1');
  if (!check(epoch)||state.edit?.item?.id!==item.id&&op==='move')return;
  const index=new Map(items.map(d=>[d.id,d]));
  const folders=[['',t('root')]];
  for(const dir of items) {
    let p=dir; const titles=[];
    while(p && p.id!==item.id && titles.length<=12){titles.unshift(p.title);p=index.get(p.parent);}
    // Moving something here also shows it to those characters. Say so first.
    if (!p)folders.push([dir.id,titles.join(' / ')+(shares?.[dir.id]?' ('+sharedCount(shares[dir.id])+')':'')]);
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
  if (!stage&&TEXT.test(extOf(title)))return kit().then(async K=>K.save(title,await K.blob({kind:'text',title,body:text},fetchFile)));
  const url=URL.createObjectURL(new Blob([text],{type:stage?'application/json':'text/plain;charset=utf-8'}));
  const a=document.createElement('a');a.download=title.replace(/[\\/:*?"<>|]/g,'-')+(stage?'.stage.json':'.txt');a.href=url;
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
async function action(key,id) {
  const current=state.edit?.item;
  const item=state.data?.items.find(r=>r.id===id)||current;
  const epoch=state.epoch;
  if (key==='share-prev'||key==='share-next') {
    if (state.edit?.op!=='share')return;
    grantRows(state.edit.page+(key==='share-next'?1:-1));
    dialog.scrollTop=0;
    $('#share-list select')?.focus({preventScroll:true});
    return;
  }
  if (key==='folder'||key==='text') return draft(key);
  if (key==='github') return W.go('GitHub.html');
  if (key==='parent') return navigate(id);
  if (key==='trash') return navigate('','',!state.trash);
  if (key==='reset') return navigate(state.parent,'',state.trash);
  if (key==='next'||key==='prev') return navigate(state.parent,state.q,state.trash,key==='next'?state.data.next:Math.max(0,state.cursor-50));
  if (!item&&key!=='share')return;
  if (key==='agent'&&current?.kind==='table'&&active()) {
    clear();
    return W.go('Flow.html#table='+encodeURIComponent(current.id));
  }
  if (key==='remember'||key==='compose') {
    const text=$('#action textarea');
    const excerpt=text.selectionEnd>text.selectionStart?text.value.slice(text.selectionStart,text.selectionEnd):current.body.slice(0,440);
    let roles=[],scope;
    if (key==='remember') {
      const data=await W.api(api+'/'+encodeURIComponent(current.id)+'/recipients');
      if(!check(epoch)||state.edit?.item!==current)return;
      if (!data.scope || data.rev!==current.rev || !Array.isArray(data.people))throw Error('file_changed');
      roles=data.people;
      scope=data.scope;
      if(!roles.length)throw Error('role_permission');
    }
    form(key,current,t(key),h`<p>${t(key+'Hint')}</p>
      ${key==='remember'&&h`<label>${t('recipient')}
        <select name="actor" required><option value="">—</option>
          ${roles.map((role,i)=>h`<option value="${i}">${role.name} · ${i+1}</option>`)}</select>
        </label>`}
      <label>${t('excerpt')}<textarea name="excerpt" required maxlength="440" rows="6">${excerpt.slice(0,440)}</textarea></label>`,t(key==='remember'?'authorize':'openEditor'),{roles,scope});
    return;
  }
  if (key==='open') {
    if(item.kind==='folder')return navigate(item.id);
    const data=await historyPage(item.id);
    if (check(epoch))await doc(data);
  } else if (key==='share')return shareForm(id||item.id);
  else if (key==='actions')prompt(item);
  else if (key==='fetch') {
    const K=await kit();
    try { K.save(current.title,await K.blob(current,fetchFile)); } catch { throw Error('asset_lost'); }
  }
  else if (key==='play') {
    const K=await kit(),code=current.kind==='file'?await K.text(current,fetchFile):$('textarea').value;
    if (!check(epoch))return;
    sessionStorage.setItem('warmth.applab.open',JSON.stringify({name:current.title,code,at:Date.now()}));
    if (!discard())return;
    clear(); W.go('Market.html#make');
  }
  else if (key==='as') {
    const text=$('textarea').value,K=await kit(),D=await K.writer();
    if (id==='xlsx'&&extOf(current.title)!=='csv'&&!D.blocks(text).some(b=>b.k==='table'))throw Error('no_table');
    const title=current.title.replace(/\.[a-z0-9]{1,8}$/i,'')||current.title;
    const file=await D.make(id,text,{title,ai:!!current.edits?.[current.rev]});
    if (check(epoch))K.save(title+'.'+id,file);
  }
  else if (key==='diff') {
    const [K,now]=await Promise.all([kit(),W.api(api+'/'+current.id)]);
    if (!check(epoch)||state.edit?.item!==current)return;
    const d=K.diff(now.body,current.body);
    $('#changes').innerHTML='<small>'+K.esc(t('diffHint'))+'</small>'+d.html;
    $('#changes').scrollIntoView({block:'nearest'});
  }
  else if (key==='download')return exportText(current.title,$('textarea').value,current.kind==='stage');
  else if (key==='stage'&&current?.kind==='stage') {
    const payload={id:current.id,at:current.reading===current.rev?0:current.reading,
      owner:W.draftOwner(),scope:window.YWIdn?.scope||'',time:Date.now()};
    sessionStorage.setItem('warmth.stage.open',JSON.stringify(payload));
    clear(); W.go('Stage.html');
  }
  else if (key==='copy')draft('text',current.title.slice(0,86)+' · '+t('copyLabel'),$('textarea').value,current.parent);
  else if (key==='version') {
    if(!discard())return;
    const data=await historyPage(current.id,Number(id));
    if (check(epoch)&&dialog.open&&current.id===state.edit?.item.id)await doc(data);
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
      await W.api(api+'/'+item.id+'/remember',{body:{excerpt,rev:item.rev,confirmed:true,characterId:actor.id,characterName:actor.name,scope:state.edit.scope,created:actor.created}});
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
modal.addEventListener('submit',e=>{
  e.preventDefault();
  if (state.edit?.op!=='share') run(()=>save(e.target));
});
modal.addEventListener('input',e=>{
  if(e.target.id==='share-query'&&!e.isComposing)grantRows();
});
modal.addEventListener('compositionend',e=>{if(e.target.id==='share-query')grantRows();});
list.addEventListener('change',e=>{
  if(e.target.id!=='source')return;
  const files=[...e.target.files];e.target.value='';
  if (!files.length)return;
  run(async()=>{
    const [file]=files,epoch=state.epoch;
    // One plain text file opens as a draft first, so it can be checked.
    if (files.length>1||!/^(txt|md|markdown)?$/.test(extOf(file.name))||file.size>state.data.limit)return putAll(files);
    const body=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
    if (body.includes('\u0000'))throw Error('failed');
    if(check(epoch))draft('text',file.name.slice(0,100),body);
  });
});
modal.addEventListener('change',e=>{
  if (e.target.dataset.actor)run(()=>grantTo(e.target));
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
function asked() {
  let ask=null;
  try { ask=JSON.parse(sessionStorage.getItem(OPEN)); } catch { /* damaged */ }
  sessionStorage.removeItem(OPEN);
  return ask&&typeof ask.id==='string'&&ask.owner===W.draftOwner()&&Date.now()-ask.at<60000?ask.id:'';
}
async function visit(id) {
  let data;
  try { data=await historyPage(id); }
  catch(e) { await navigate();throw e; }
  if (!active())return;
  if (data.kind==='folder')return navigate(data.id);
  await navigate(data.parent);
  if (active())await doc(data);
}
// While hidden or busy the request stays, and is picked up afterwards.
function openAsked() {
  if (!active()||state.busy)return false;
  const id=asked();
  if (!id||dialog.open&&!discard())return false;
  clear();run(()=>visit(id));
  return true;
}
document.addEventListener('warmth:lang',()=>{translate();if(!dialog.open)render();});
translate();
if (!W.live) say(t('unavailable'),true);
else {
  W.onOwnerChange(close);
  W.on(ev=>{
    if(!active()||ev.type!=='refresh'||!['files:change','core:privacy','all'].includes(ev.scope))return;
    if (dialog.open||state.busy)state.queued=true;
    else refresh();
  });
  W.onVisibility(on=>{
    state.live=on;
    if (state.closed||!on)return;
    const request=W.findIntent?.take();
    if(request){
      if (state.busy||dialog.open)return W.toast(I.t('find.editing'));
      return run(()=>visitResult(request));
    }
    if (!openAsked()&&!dialog.open) run(()=>load());
  });
}

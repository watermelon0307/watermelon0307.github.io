// Same-profile WARMTH CORE activity. No device permission prompts or network
// automation are exposed here. Every operation checks the live SQLite version.
(function () {
  'use strict';
  const W=window.WOS, L=window.WarmthI18n;
  const $=id=>document.getElementById(id), T=k=>L.t('core.'+k);
  const ui=$('universe'), feed=$('events'), note=$('notice'), perms=$('permissions'), select=$('sources');
  const api='/api/core/events';
  let view=null, visible=false, retired=false, busy=false, sequence=0, queued=false;
  let filter='', cursors=[null], picked=null;
  const focusedPage=()=>picked && cursors.length===2 && cursors[1]===picked+1;
  const active=()=>visible && !retired && W?.live && W.isCurrentProfile?.()!==false;
  const text=(tag,value)=>{const el=document.createElement(tag); el.textContent=value; return el;};
  const time=t=>new Intl.DateTimeFormat(L.lang(),{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'}).format(t);
  const button=(key,handler)=>{
    const b=text('button',T(key));
    b.type='button'; b.dataset.cmd=key; b.addEventListener('click',handler);
    return b;
  };
  function translate(){
    document.documentElement.lang=L.lang();
    document.title=T('title')+' · WARMTH CORE';
    for(const el of ui.querySelectorAll('[data-t]'))el.textContent=T(el.dataset.t);
    for(const id of ['back','refresh']) $(id).setAttribute('aria-label',T(id));
    select.setAttribute('aria-label',T('all'));
  }
  function reset(){
    ++sequence; view=null; cursors=[null]; picked=null;
    feed.replaceChildren(); perms.replaceChildren(); select.replaceChildren();
    $('prev').hidden=$('next').hidden=true;
    note.textContent='';
  }
  function controls(value){
    busy=value;
    feed.setAttribute('aria-busy',String(value));
    for(const el of ui.querySelectorAll('button:not(#back),select')) el.disabled=value;
  }
  function report(e){
    note.textContent=T([404,409].includes(e?.status)?'conflict':'error');
  }
  async function mutate(url,body,method='POST') {
    if(!active()||busy)return;
    controls(true);
    let error;
    try { await W.api(url,{method,body}); }
    catch(e){error=e;}
    finally { controls(false); }
    if (!active()) return;
    if(method==='PUT')cursors=[null];
    await load();
    if(error && active())report(error);
  }
  async function inspect(row,b,ol) {
    if (!active() || busy)return;
    if (!ol.hidden) {ol.hidden=true; b.setAttribute('aria-expanded','false');return;}
    const seq=sequence;
    b.disabled=true;
    try {
      const r=await W.api(api+'/'+row.id);
      if(!active() || seq!==sequence || !b.isConnected)return;
      ol.replaceChildren(...r.log.map(item=>text('li',time(item.at)+' · '+T(item.op))));
      ol.hidden=false;b.setAttribute('aria-expanded','true');
    } catch(e){if(active() && seq===sequence) {ol.replaceChildren();report(e);}}
    finally { b.disabled=busy; }
  }
  async function visit(row,b){
    if(b.disabled || !b.isConnected)return;
    const seq=++sequence, owner=W.draftOwner?.();
    let raw='';
    controls(true);
    note.textContent=T('loading');
    try{
      if(typeof owner!=='string' || !owner)throw Error();
      const r=await W.api(api+'/'+row.id+'/source',{body:{revision:row.revision}});
      if(!active() || seq!==sequence || !b.isConnected || owner!==W.draftOwner?.())return;
      if(!/^visit_[a-z0-9]{36,64}$/.test(r?.token||''))throw Error();
      // Never displace a draft or a pending link from another app.
      if(sessionStorage.getItem('an:open') || sessionStorage.getItem('an:compose')){
        note.textContent=T('awaitAngel');
        return;
      }
      raw=JSON.stringify({visit:r.token,owner,t:Date.now()});
      sessionStorage.setItem('an:open',raw);
      note.textContent='';
      W.go('Angel.html',b);
    }catch(e){
      try{if(raw && sessionStorage.getItem('an:open')===raw)sessionStorage.removeItem('an:open');}catch{}
      if(active() && seq===sequence)report(e);
    }finally{
      controls(false);
      if(active() && seq!==sequence)load();
    }
  }
  function openSource(row,b){
    if(!active() || busy || !view?.items.includes(row))return;
    let path='Workspace.html';
    if(row.topic==='life.day'||row.topic==='memory.change'){
      const memory=row.topic==='memory.change';
      try{sessionStorage.setItem(memory?'warmth.memory.char':'warmth.life.char',row.actor);}
      catch {report();return;}
      path=memory?'Memory.html':'LifeFile.html';
    }
    if(['club.visit','world.visit'].includes(row.topic))return visit(row,b);
    if(['table.saved','file.change'].includes(row.topic))path='Files.html';
    if(row.topic==='journey.stamp')path='Voyage.html';
    if(['stage.saved','stage.finished'].includes(row.topic))path='Stage.html';
    W.go(path,b);
  }
  function card(row){
    const el=document.createElement('article');
    el.dataset.id=row.id;
    if(row.id===picked && focusedPage()){
      const latest=button('latest',()=>{if(!busy){picked=null;cursors=[null];load();}});
      el.dataset.picked='true';
      el.tabIndex=-1;
      const from=text('div','');
      from.className='picked';
      from.append(text('strong',T('fromWorkspace')),latest);
      el.append(from);
    }
    const date=text('time',(row.visitedAt?T('loggedAt')+' ':'')+time(row.createdAt)+' · '+T(row.status));
    date.dateTime=new Date(row.createdAt).toISOString();
    el.append(date,text('h3',(row.label?row.label+' · ':'')+T(row.topic)));
    if(row.visitedAt){
      const arrival=text('time',T('visitedAt')+' '+time(row.visitedAt));
      arrival.dateTime=new Date(row.visitedAt).toISOString();
      el.append(arrival);
    }
    const actions=document.createElement('div'), log=document.createElement('ol');
    log.hidden=true;
    actions.className='actions';
    if (row.status==='pending') el.append(text('p',T('due')+' '+time(row.dueAt)));
    const commands=({pending:['deliver','defer','cancel'],failed:['retry','cancel'],done:['replay']})[row.status]||[];
    for (const command of commands) {
      if (row.revision>=48 && command!=='cancel')continue;
      actions.append(button(command,()=>mutate(api+'/'+row.id,{command,revision:row.revision})));
    }
    const b=button('history',()=>inspect(row,b,log));
    b.setAttribute('aria-expanded','false');
    const open=button('open',ev=>openSource(row,ev.currentTarget));
    if(row.topic==='club.visit'||row.topic==='world.visit')open.textContent=T('visitSource');
    actions.append(b,open);
    el.append(actions,log);
    return el;
  }
  function paint(){
    const focused=document.activeElement;
    const last=focused?.dataset?.cmd, id=focused?.closest('article')?.dataset.id;
    const {allowed,revision}=view.policy;
    const keys=Object.keys(allowed);
    select.replaceChildren(...['all',...keys].map(k=>new Option(T(k),k==='all'?'':k)));
    select.value=filter;
    perms.replaceChildren(...keys.map(key=>{
      const b=button(key,()=>{
        if(!active()||busy)return;
        if(allowed[key] && !window.confirm(T('off')))return;
        return mutate('/api/core/permissions',{source:key,on:!allowed[key],revision},'PUT');
      });
      b.setAttribute('role','switch');b.setAttribute('aria-checked',String(allowed[key]));
      return b;
    }));
    feed.replaceChildren(...view.items.map(card));
    note.textContent=view.items.length?'':T('empty');
    $('prev').hidden=cursors.length<=1 || !!(focusedPage() && view.items.length===1 && view.items[0].id===picked);
    $('prev').textContent=T(focusedPage()?'latest':'newer');
    $('next').hidden=!view.before;
    if(last){
      const focus=[...ui.querySelectorAll('[data-cmd]')].find(el=>el.dataset.cmd===last && el.closest('article')?.dataset.id===id);
      focus?.focus({preventScroll:true});
    }
  }
  async function load(){
    if (!active() || busy)return;
    const seq=++sequence,token=W.receiptIntent?.take();
    if(token)controls(true);
    if (!view)note.textContent=T('loading');
    const q=new URLSearchParams();
    if(filter)q.set('source',filter);
    if(cursors.at(-1))q.set('before',cursors.at(-1));
    feed.setAttribute('aria-busy','true');
    try {
      let r,issue;
      if(token){
        try{
          r=await W.api('/api/core/activity/open',{body:{token}});
          if(!active() || seq!==sequence)return;
          if(!r?.items?.[0]?.id)throw Error();
          picked=r.items[0].id;
          cursors=[null,picked+1];
          filter='';
        }catch(e){
          if(!active() || seq!==sequence)return;
          issue=e;
          r=null;
        }
      }
      if(!r)r=await W.api(api+'?'+q);
      if(!active() || seq!==sequence)return;
      view=r;paint();
      if(issue)report(issue);
      else if(token){
        const card=feed.querySelector('[data-picked]');
        card?.focus({preventScroll:true});
        card?.scrollIntoView({block:'nearest'});
      }
    } catch(e){if(active() && seq===sequence) {reset();report(e);}}
    finally {
      if(token){
        controls(false);
        if(active() && seq!==sequence)load();
      }
      if(!busy && (seq===sequence||!view)) feed.setAttribute('aria-busy','false');
    }
  }
  function invalidate(privateChange){
    if(!active())return;
    if(privateChange)reset();
    if(queued||busy)return;
    queued=true;
    queueMicrotask(()=>{queued=false;load();});
  }
  $('back').onclick=()=>W?.back();
  $('refresh').onclick=()=>load();
  $('prev').onclick=()=>{if(!busy && cursors.length>1){cursors.pop();load();}};
  $('next').onclick=()=>{if(!busy && view?.before){cursors.push(view.before);load();}};
  select.onchange=()=>{picked=null;filter=select.value;cursors=[null];load();};
  document.addEventListener('warmth:lang',()=>{translate();invalidate(false);});
  translate();
  if(!W?.live){note.textContent=T('error');feed.setAttribute('aria-busy','false');return;}
  window.addEventListener('storage',ev=>{if(!ev.key || ev.key.includes('warmth.mem.meta.'))invalidate(true);});
  W.onOwnerChange?.(()=>{retired=true;reset();});
  W.on(ev=>{
    if(ev.type==='refresh' && ev.scope==='core:changes')invalidate(false);
    if(ev.type==='memory_change'||ev.type==='refresh' &&
      /^(?:core:privacy|an:|character|proactive|relationship|life:outings|privacy|pause|all$)/.test(ev.scope||''))invalidate(true);
  });
  // Discard any old filter. Only a fresh, validated workspace handoff can
  // start deeper in history. Returning via Settings always shows recent items.
  W.onVisibility(on=>{visible=on;if(on)load();else {filter='';reset();}});
})();

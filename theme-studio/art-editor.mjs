import {h,set} from '../os/shared/markup.mjs';
import {t} from './art-strings.mjs';
import {FORMATS,FIELDS,MAX_KEYS,PALETTE,boardsOf,replaceBoards,createBoard,duplicate,
  pose,recordKey,dropKey,layer,swatches,parsePalette,targetFormat} from './boards.mjs';
import {scene,topcoat} from './scene.mjs';
import {homeSelection,publish,snapshot} from './home-scenes.mjs';
import {boardCaption,stamp,nameOf,toolbar,library,starters,desk,meta,timeline,controls} from './art-panels.mjs';

const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const names={
  KEYS:'這個圖層已有 16 個影格，請先移除一個。',
  CSS:'請使用六位色碼，每個變數只填一次。',
  TITLE:'名稱須有 1 到 36 個字元。',
  DURATION:'請輸入 6 到 120 之間的整數秒數。',
  STORAGE:'無法儲存，請檢查裝置空間和網站權限。',
  CONFLICT:'其他分頁已變更桌布，請檢查後重新設定。',
  RETIRED:'已切換帳號，請重新開啟工坊。',
  SECURE:'請使用安全連線再設定桌布。',
  UNSUPPORTED:'這份主題使用舊版畫板，請先複製到新專案。'
};
const message=error=>t(names[error?.code]||'變更未完成。請檢查本機儲存狀態，必要時先匯出主題。');

let css;
function loadStyles(){
  return css ||= new Promise((resolve,reject)=>{
    const link=document.createElement('link');
    link.rel='stylesheet';
    link.href=new URL('./art.css',import.meta.url).href;
    link.onload=resolve;
    link.onerror=()=>{link.remove();css=null;reject(new Error(t('無法載入工坊，請連線重試。')));};
    document.head.append(link);
  });
}

export async function openEditor(studio){
  await loadStyles();
  if(studio.disposed||studio.switching||studio.artEditor)return;
  const draftId=studio.draft.id;
  // Stay within the commands from this editor session, including after
  // history eviction. A global undo in Studio can still traverse all edits.
  const edits=new WeakSet();
  const step=direction=>studio.history.entries[studio.history.cursor-(direction==='undo'?1:0)];
  let boards=boardsOf(studio.draft);
  let start=targetFormat(innerWidth,innerHeight);
  let selected='',active='',tab='layers',at=0,adding=false;
  let paper,picture,drag,playingFrame=0,sub=null,closed=false;
  let working=false,notification=0;
  const w=document.createElement('dialog');
  w.className='ts-art';
  w.setAttribute('aria-labelledby','art-name');
  const $=s=>w.querySelector(s), all=s=>Array.from(w.querySelectorAll(s));
  const act=key=>$('[data-act="'+key+'"]');
  const life=new AbortController(),listen=(el,name,cb)=>el.addEventListener(name,cb,{signal:life.signal});
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const current=()=>boards.find(b=>b.id===selected);
  const getLayer=(b=current())=>b.layers.find(l=>l.id===active);
  const valid=()=>!closed&&!studio.disposed&&studio.draft.id===draftId&&!studio.switching&&
    globalThis.YWIdn?.isCurrent?.()!==false;
  const tools=()=>$('.art-tools');

  function hint(text,bad=false) {
    clearTimeout(notification);
    const el=$('.art-feedback');
    el.classList.toggle('bad',bad);
    el.textContent=text;
    if(text)notification=setTimeout(()=>{el.textContent='';},bad?8000:3600);
  }
  function status(){
    if(closed)return;
    const s=studio.root.querySelector('[data-save-state]');
    $('[data-saved]').textContent=s?.textContent||'';
    $('[data-saved]').classList.toggle('bad',!!s?.classList.contains('error'));
    act('undo').disabled=!edits.has(step('undo'));
    act('redo').disabled=!edits.has(step('redo'));
  }
  function close(){
    if(closed)return;
    closed=true;
    life.abort();clearTimeout(notification);cancelAnimationFrame(playingFrame);
    sub?.close();picture?.dispose();w.close();w.remove();
    if(studio.artEditor?.close===close)studio.artEditor=null;
  }
  function subdialog(label,content,action,yes){
    if(sub||working)return;
    stop();
    const el=document.createElement('dialog');
    el.className='ts-art art-prompt';
    set(el,h`<h2 id="art-dialog">${label}</h2>${content}
      <p role="alert"></p><div class="art-pair">
      <button data-no>${t('取消')}</button><button class="art-primary" data-yes>${yes}</button></div>`);
    el.setAttribute('aria-labelledby','art-dialog');
    sub=el;
    el.onclose=()=>{el.remove();if(sub===el)sub=null;};
    el.oncancel=e=>{if(working)e.preventDefault();};
    el.querySelector('[data-no]').onclick=()=>{if(!working)el.close();};
    const submit=el.querySelector('[data-yes]');
    submit.onclick=async()=>{
      if(working||!valid())return;
      working=true;submit.disabled=true;
      submit.textContent=t('處理中…');
      try{await action(el);el.close();}
      catch(error){el.querySelector('[role="alert"]').textContent=message(error);}
      finally {working=false;submit.disabled=false;submit.textContent=yes;}
    };
    document.body.append(el);el.showModal();el.querySelector('[data-no]').focus();
    return el;
  }
  function activate(){
    const expected=snapshot();
    const b=adding?null:current();
    if(!b&&!expected.scene)return hint(t('請先建立一張畫板。'));
    const restore=()=>subdialog(t('恢復原桌布'),h`<p>${t('只移除正在使用的畫板，專案與原桌布都會保留。')}</p>`,
      async()=>{await publish(expected,null);hint(t('已恢復原桌布。'));},t('恢復'));
    if(!b)return restore();
    const revision=studio.draft.revision;
    const content=h`<div class="art-check" data-preview></div>
      <p>${t('桌面只使用這次選定的圖案與動畫。原桌布會保留，專案後續修改須重新套用。')}</p>
      <label class="art-choice"><input type="checkbox" data-auto>${t('依螢幕切換，其他尺寸取第一張')}</label>
      <ul></ul><p>${t('開啟減少動態效果或省電時會顯示靜態桌布。')}</p>
      ${expected.scene?h`<button data-restore>${t('恢復原桌布')}</button>`:''}`;
    const el=subdialog(t('桌布設定'),content,async d=>{
      const chosen=homeSelection(boards,b.id,d.querySelector('[data-auto]').checked);
      await studio.autosaver.flush();
      if(!valid()||revision!==studio.draft.revision||studio.autosaver.savedRevision!==revision)
        throw new Error('revision');
      await publish(expected,chosen);
      hint(t('已套用到餘溫桌面。'));
    },t('套用到桌面'));
    if(!el)return;
    const auto=el.querySelector('[data-auto]'),box=el.querySelector('[data-preview]');
    const [width,height]=FORMATS[b.format];
    box.style.aspectRatio=width+'/'+height;
    scene(box).show(b);
    const tint=document.createElement('i');
    tint.style.background=topcoat(b.ink);box.append(tint);
    const list=()=>set(el.querySelector('ul'),homeSelection(boards,b.id,auto.checked)
      .map(item=>h`<li>${nameOf(item.format)} · ${item.title}</li>`));
    auto.onchange=list;list();
    const reset=el.querySelector('[data-restore]');
    if(reset)reset.onclick=()=>{
      if(working)return;
      el.addEventListener('close',restore,{once:true});el.close();
    };
  }
  function syncControls(b,l,v){
    const match=l.keys.some(k=>k.at===at);
    act('add-key').disabled=match||l.keys.length>=MAX_KEYS;
    act('drop-key').disabled=at===0||!match;
    act('play').disabled=!b.layers.some(item=>item.keys.length>1);
    $('[data-field="at"]').value=at;
    $('[data-field="jump"]').value=match?String(at):'';
    $('[data-position]').textContent=at+'%';
    for(const el of all('[data-attr]')){
      const key=el.dataset.attr,n=Math.round(v[key]);
      if(+el.value!==n)el.value=n;
      $('[data-out="'+key+'"]').textContent=n+(key==='turn'?'°':'%');
    }
    const anchor=$('.art-anchor');
    anchor.style.left=v.x+'%';anchor.style.top=v.y+'%';
    anchor.hidden=tab!=='layers'||picture.playing;
  }
  function seek(next=at){
    if(!picture)return;
    at=clamp(Math.round(next),0,99);
    cancelAnimationFrame(playingFrame);
    picture.freeze(at);
    act('play').textContent=t('播放');
    act('play').setAttribute('aria-pressed','false');
    const b=current(),l=getLayer(b);
    syncControls(b,l,pose(l,at,b.smooth));
  }
  function stop(){
    if(picture?.playing)seek(Math.floor(picture.position()));
  }
  function play(){
    if(picture.playing)return stop();
    if(!picture.play(at))return hint(t('此瀏覽器無法預覽動畫。'),true);
    act('play').textContent=t('暫停');
    act('play').setAttribute('aria-pressed','true');
    $('.art-anchor').hidden=true;
    let last=-1;
    function tick(){
      if(!picture?.playing||closed)return;
      const pos=Math.floor(picture.position());
      if(pos!==last){
        last=pos;
        $('[data-field="at"]').value=pos;
        $('[data-position]').textContent=pos+'%';
      }
      playingFrame=requestAnimationFrame(tick);
    }
    tick();
  }
  function thumbnails(){
    for(const el of all('[data-board]')) {
      const b=boards.find(item=>item.id===el.dataset.board);
      if(b)scene(el).show(b);
    }
  }
  function refreshTools(b=current(),l=getLayer(b)){
    const scroll=tools().scrollTop;
    for(const el of all('[data-act="tab"]'))el.setAttribute('aria-pressed',String(el.dataset.id===tab));
    set(tools(),controls(boards,b,l,at,tab));tools().scrollTop=scroll;
  }
  function refresh(full=false){
    stop();
    boards=boardsOf(studio.draft);
    status();
    const b=current()||boards[0];
    if(!b||adding){
      picture?.dispose();picture=paper=null;
      set($('.art-body'),starters(start,!!boards.length));
      for(const card of all('[data-template]')){
        const id=card.dataset.template;
        scene(card).show(createBoard(start,nameOf(id),id));
      }
      return;
    }
    selected=b.id;
    const l=getLayer(b)||b.layers.find(l=>['boat','pearl','leaf'].includes(l.shape))||b.layers.at(-1);
    active=l.id;
    if(!picture||full){
      picture?.dispose();
      set($('.art-body'),desk());
      paper=$('.art-paper');picture=scene(paper);
      paper.append($('.art-anchor'));
      wireCanvas();
    }
    const [x,y]=FORMATS[b.format];
    paper.style.aspectRatio=x+'/'+y;
    paper.style.setProperty('--art-ratio',x/y);
    const sidebar=$('.art-sidebar'),scroll=sidebar.scrollTop;
    set(sidebar,library(boards,b.id));sidebar.scrollTop=scroll;
    set($('.art-meta'),meta(b,l));
    set($('.art-track'),timeline(b,l,at));
    refreshTools(b,l);thumbnails();
    picture.show(b,at);seek();
  }

  // Blurring a name or a duration is usually the first part of clicking
  // another button. Replacing the inspector on blur swallows that click.
  function updateLabels() {
    boards=boardsOf(studio.draft);
    const b=current(),l=getLayer(b),i=boards.indexOf(b);
    $('.art-meta b').textContent=b.title;
    for(const button of all('[data-act=board][aria-pressed=true]')){
      button.querySelector('[data-title]').textContent=b.title;
      button.querySelector('small').textContent=boardCaption(b,i);
    }
    for(const [n,option] of all('[data-field=jump] option').slice(1).entries())
      option.textContent=stamp(l.keys[n],b.duration);
    $('.art-keys small').textContent=b.duration+'s \u00a0 ⟲';
    $('[data-field=title]').value=b.title;
    $('[data-field=duration]').value=b.duration;
    status();
  }
  function save(next,label,keep=false,labels=false) {
    if(!valid())return;
    const info=keep&&document.activeElement?.dataset;
    const focus=info&&(info.attr?'[data-attr="'+info.attr+'"]':info.field?'[data-field="'+info.field+'"]':null);
    const doc=replaceBoards(studio.draft,next);
    const prior=step('undo');
    if(!studio.commit(doc,t(label)))throw new Error('save');
    const entry=step('undo');
    if(entry&&entry!==prior)edits.add(entry);
    if(labels)return updateLabels();
    refresh();
    if(focus)$(focus)?.focus({preventScroll:true});
  }
  function change(b,label,keep=false,labels=false){
    save(boards.map(item=>item.id===b.id?b:item),label,keep,labels);
  }
  function withLayer(b,l){
    return {...b,layers:b.layers.map(item=>item.id===l.id?l:item)};
  }
  function record(b,attrs,commit) {
    const changed=recordKey(getLayer(b),at,attrs,b.smooth),next=withLayer(b,changed);
    if(commit)return change(next,'編輯影格',true);
    picture.show(next,at);
    syncControls(next,changed,pose(changed,at,b.smooth));
  }
  function attempt(fn){
    try {fn();}
    catch(error){refresh();hint(message(error),true);}
  }
  function wireCanvas(){
    const canvas=paper;
    function startDrag(e){
      if(e.button!==0||!e.isPrimary||working||!valid())return;
      stop();
      if(tab!=='layers'){
        tab='layers';refreshTools();seek();
      }
      const b=current(),v=pose(getLayer(b),at,b.smooth);
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,b,v,box:canvas.getBoundingClientRect()};
      canvas.setPointerCapture(e.pointerId);
    }
    function move(e) {
      if(!drag||drag.id!==e.pointerId||!valid()||drag.b!==current())return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(!drag.attrs&&Math.abs(dx)+Math.abs(dy)<3)return;
      const {b,v,box}=drag;
      const attrs=drag.attrs={x:v.x+dx*100/box.width,y:v.y+dy*100/box.height};
      try{record(b,attrs,false);}catch(error){drag=null;hint(message(error),true);}
    }
    function end(e) {
      if(!drag||drag.id!==e.pointerId)return;
      const {b,attrs}=drag;
      drag=null;
      if(e.type==='pointerup'&&attrs&&b===current())attempt(()=>record(b,attrs,true));
      else if(picture){picture.show(current(),at);seek();}
    }
    canvas.onpointerdown=startDrag;
    canvas.onpointermove=move;
    canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=end;
    canvas.onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
      e.preventDefault();stop();
      const field=['ArrowLeft','ArrowRight'].includes(e.key)?'x':'y';
      const step=(e.shiftKey?5:1)*(['ArrowLeft','ArrowUp'].includes(e.key)?-1:1);
      const b=current(),v=pose(getLayer(b),at,b.smooth);
      attempt(()=>record(b,{[field]:v[field]+step},true));
    };
  }
  function input(el,commit){
    const {field,ink,attr}=el.dataset;
    const val=el.value;
    if(!field&&!ink&&!attr||field==='css'||!valid())return;
    if(field==='start'){
      if(commit){start=val;refresh();$('[data-field="start"]').focus();}
      return;
    }
    if(field==='at'||field==='jump'){
      if(val!=='')seek(Number(val));return;
    }
    const b=current();
    if(!b)return;
    if(attr){
      if(!Object.hasOwn(FIELDS,attr))return;
      stop();record(b,{[attr]:el.valueAsNumber},commit);return;
    }
    if(ink&&PALETTE.includes(ink)){
      stop();
      const palette={...b.palette,[ink]:val.toUpperCase()};
      if(commit)change({...b,palette},'編輯色票');
      else {
        $('[data-hex="'+ink+'"]').textContent=palette[ink];
        picture.show({...b,palette},at);
      }
      return;
    }
    if(!commit)return;
    stop();
    if(field==='select-layer'){active=val;refresh();$('[data-field="select-layer"]')?.focus({preventScroll:true});}
    if(field==='title'||field==='format'||field==='ink')change({...b,[field]:val.trim()},'畫板設定',true,field==='title');
    if(field==='duration')change({...b,duration:el.valueAsNumber},'畫板設定',true,true);
    if(field==='motion')change({...b,smooth:val==='smooth'},'畫板設定',true);
    if(field==='shape'||field==='fill')change(withLayer(b,{...getLayer(b),[field]:val}),'變更圖層',true);
  }
  function add(item){
    const prev=selected;
    selected=item.id;active='';adding=false;at=0;
    try{save([...boards,item],'新增畫板');}
    catch(error){selected=prev;throw error;}
  }
  async function action(key,id){
    if(working||sub||!valid())return;
    if(key==='close')return close();
    if(key==='play')return play();
    stop();hint('');
    if(key==='activate')return activate();
    if(key==='export'){
      working=true;hint(t('正在匯出…'));
      try{await studio.export();hint(t('主題已打包，請查看瀏覽器下載項目。'));}
      finally{working=false;}
      return;
    }
    if(key==='undo'||key==='redo'){
      if(!edits.has(step(key)))return;
      studio.moveHistory(key);
      adding=false;refresh();return;
    }
    if(key==='new'||key==='back'){
      adding=key==='new';start=current()?.format||start;refresh();return;
    }
    if(key==='create'){
      tab='layers';
      return add(createBoard(start,nameOf(id),id));
    }
    if(key==='board'){
      selected=id;active='';at=0;refresh();return;
    }
    if(key==='tab'){
      tab=id;refreshTools();tools().scrollTop=0;
      for(const el of all('.art-mobile-list [data-board]')){
        const b=boards.find(b=>b.id===el.dataset.board);
        if(b)scene(el).show(b);
      }
      return seek();
    }
    const b=current();
    if(!b)return;
    const l=getLayer(b),index=b.layers.indexOf(l);
    if(key==='copy'){
      const title=Array.from(b.title).slice(0,14).join('')+' · '+String(boards.length+1);
      return add(duplicate(b,b.format,title));
    }
    if(key==='remove')return subdialog(t('刪除畫板'),
      h`<b>${b.title}</b><p>${t('已套用的桌布會保留。離開工坊前可復原這次刪除。')}</p>`,
      ()=>save(boards.filter(item=>item.id!==b.id),'刪除畫板'),t('刪除'));
    if(key==='css'){
      const css=$('[data-field="css"]');
      try{change({...b,palette:parsePalette(css.value,b.palette)},'編輯色票');}
      catch(error){hint(message(error),true);css.focus();}
    }
    if(key==='swatch')change({...b,palette:swatches(id)},'編輯色票');
    if(key==='add-key')record(b,{},true);
    if(key==='drop-key')change(withLayer(b,dropKey(l,at)),'移除影格');
    if(key==='new-layer'){
      const next=layer('star','light',50,50,14);
      active=next.id;at=0;
      change({...b,layers:[...b.layers,next]},'新增圖層');
    }
    if(key==='remove-layer'){
      const layers=b.layers.filter(item=>item!==l);
      active=layers[Math.max(index-1,0)].id;
      change({...b,layers},'移除圖層');
    }
    if(key==='raise'||key==='lower'){
      const layers=b.layers.slice(),j=index+(key==='raise'?1:-1);
      if(j<0||j>=layers.length)return;
      [layers[index],layers[j]]=[layers[j],layers[index]];
      change({...b,layers},'調整圖層順序');
    }
  }
  function dispatch(key,id){
    action(key,id).catch(error=>{
      if(!closed){refresh();hint(message(error),true);}
    });
  }
  function abandonDrag(){
    if(!drag||!picture)return;
    drag=null;picture.show(current(),at);seek();
  }
  set(w,toolbar());
  listen(w,'click',e=>{
    const button=e.target.closest('[data-act]');
    if(button&&!button.disabled)dispatch(button.dataset.act,button.dataset.id);
  });
  listen(w,'input',e=>attempt(()=>input(e.target,false)));
  listen(w,'change',e=>attempt(()=>input(e.target,true)));
  listen(w,'keydown',e=>{
    if(!valid()||sub)return;
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&!e.target.matches('input,textarea,select')){
      e.preventDefault();dispatch(e.shiftKey?'redo':'undo');
    }
  });
  // Freeze before native controls move so a slider edits the frame visible
  // when it was pressed. A cancelled gesture leaves no history entry.
  listen(w,'pointerdown',e=>{if(e.target.matches('input:not([data-field="at"]),select,textarea'))stop();});
  listen(w,'cancel',e=>{e.preventDefault();if(!working)close();});
  listen(w,'close',close);
  listen(document,'yw:owner-leaving',close);
  listen(document,'visibilitychange',()=>{if(document.hidden){abandonDrag();stop();}});
  listen(window,'pagehide',()=>{abandonDrag();stop();});
  listen(reduced,'change',()=>{if(reduced.matches)stop();});
  studio.artEditor={close,status};
  document.body.append(w);
  try {w.showModal();refresh();act('close').focus();}
  catch(error){close();throw error;}
}

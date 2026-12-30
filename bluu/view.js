'use strict';
// Display helpers for the five main destinations. Icons are decorative.
// No saved routes, labels, private text or images copied into local preferences.
const BluuView=window.BluuView=(()=>{
 Object.assign(IC,{
  vOpen:'<path d="M2.2 12c1.6-4 5.6-7.1 9.8-7.1s8.2 3.1 9.8 7.1c-1.6 4-5.6 7.1-9.8 7.1S3.8 16 2.2 12Z"/><circle cx="12" cy="12" r="3.3"/>',
  vHide:'<path d="M3 3 21 21M9.6 5.2A10.4 10.4 0 0 1 12 5c4.5 0 8 3 9.8 7-.5 1.1-1.2 2.2-2 3.1M16.6 18A10.6 10.6 0 0 1 12 19c-4.5 0-8-3-9.8-7a13.2 13.2 0 0 1 3.6-4.9M8.7 10.5a3.6 3.6 0 0 0 4.8 4.8"/>',
  vHelp:'<circle cx="12" cy="12" r="9.15"/><path d="M9.1 9.3a2.94 2.94 0 1 1 4.44 2.5Q12 12.6 12 13.7m0 3v.18"/>',
  vDevice:'<rect x="5" y="2" width="14" height="20" rx="3.5"/><path d="M10 18.5h4M10 5h4"/>',
  vPower:'<rect x="2" y="6" width="17.5" height="12" rx="3.3"/><path d="M22 10v4M12.6 3.7 8 12h5.4L9 20.3"/>',
  vSound:'<path d="M4.5 9H7l4.3-4q1.8-1.5 1.8 1v12q0 2.5-1.8 1L7 15H4.5a2 2 0 0 1-2-2v-2a2 2 0 0 1 2-2Zm12.2-.8a6.5 6.5 0 0 1 0 7.6M20 5a11 11 0 0 1 0 14"/>',
  vLoop:'<path d="M20.4 9.2A8.8 8.8 0 0 0 5.3 6.35L3.4 8.6M3.4 3.4v5.2h5.25m-5.1 6.2a8.8 8.8 0 0 0 15.1 2.85l1.95-2.25m0 5.2v-5.2h-5.25"/>',
  vCaret:'<path d="m6 9 6 6 6-6"/>',
  vArrow:'<path d="M6 18 18 6M7 6h11v11"/>',
  vToday:'<path d="M3.1 11a4 4 0 0 1 1.45-3.1L10 3.45a3.2 3.2 0 0 1 4 0l5.45 4.45A4 4 0 0 1 20.9 11v6.35a3.55 3.55 0 0 1-3.55 3.55H6.65a3.55 3.55 0 0 1-3.55-3.55z"/><path d="M9.45 16.82c1.51.86 3.59.86 5.1 0" class="vLine"/>',
  vApps:'<rect x="2.85" y="2.85" width="7.45" height="7.45" rx="2.45"/><rect x="13.7" y="2.85" width="7.45" height="7.45" rx="3.65"/><rect x="2.85" y="13.7" width="7.45" height="7.45" rx="2.45"/><rect x="13.7" y="13.7" width="7.45" height="7.45" rx="2.45"/>',
  vBook:'<rect x="4.5" y="2.45" width="15.9" height="19.1" rx="3.12"/><path d="M2.5 8.2h4m-4 7.6h4"/><path d="M11 7h5m-5 4h2.75" class="vLine"/>',
  vMe:'<circle cx="12" cy="7" r="4.55"/><path d="M12 14.2c-4.9 0-8.1 2.73-8.1 5.15 0 2.81 16.2 2.81 16.2 0 0-2.42-3.2-5.15-8.1-5.15Z"/>',
  vSpark:'<path d="M10 3.4c1.4 6.2 2.7 7.5 8.6 8.75-5.9 1.28-7.2 2.56-8.6 8.7C8.66 14.71 7.39 13.43 1.55 12.15 7.39 10.9 8.66 9.6 10 3.4Z"/><path d="M19 2.4v5m-2.5-2.5h5m-2 12.7v3.2m-1.6-1.6h3.2"/>'
 });
 const icon={home:'vToday',apps:'vApps',library:'vBook',me:'vMe'};
 const tabIcon=(key,fallback)=>key==='house'?h`<i class="vwMascot">${img('s_sit')}</i>`:ic(icon[key]||fallback);
 const wordmark=()=>h`<h1 aria-label="bluu. LIFE"><svg class="vwMark" aria-hidden="true" viewBox="0 0 111 36" fill="none">
    <g stroke="currentColor" stroke-width="6.4" stroke-linecap="round" stroke-linejoin="round">
      <path d="M4.5 4.5v16.2M4.5 21a8 8.9 0 1 0 16 0 8 8.9 0 1 0-16 0ZM29.2 4.5v20q0 5.5 4.6 5.5M42 12.5v10.3a7 7 0 1 0 14 0V12.5m0 0V30m9-17.5v10.3a7 7 0 1 0 14 0V12.5m0 0V30"/>
    </g>
    <circle cx="89.4" cy="29.15" r="3.85" fill="currentColor"/>
    <g fill="var(--paw-ink,#6ea8df)" transform="translate(99.5 10) rotate(26)">
     <ellipse rx="2" ry="2.86" cx="-6.2" cy="-.6" transform="rotate(-17 -6.2 -.6)"/><ellipse rx="2.1" ry="2.91" cx="-1.5" cy="-4"/>
     <ellipse rx="2.1" ry="2.91" cx="3.8" cy="-3.7" transform="rotate(13 3.8 -3.7)"/><ellipse rx="1.99" ry="2.72" cx="7.6" cy=".6" transform="rotate(28 7.6 .6)"/>
     <path d="M-4.5 4.5Q1-4.3 6 4.5C9 9 4 9.1 2.2 8.46Q1 8.1-.5 8.5C-3.2 9.25-7 8.76-4.5 4.5Z"/>
    </g>
  </svg><span class="sr">bluu.</span></h1>`;
 // Editing is also available from the top-right customise button for
 // touch assistive technologies, the keyboard and small screens.
 let hold,skip;
 // Tab sometimes stops on a sliver of the next horizontally scrolled tool.
 // Only follow Tab, so a tap, redraw or focus restore never scrolls a sheet.
 let byTab=false;
 addEventListener('keydown',e=>{byTab=e.key==='Tab'&&!e.altKey&&!e.ctrlKey&&!e.metaKey},true);
 for(const type of ['pointerdown','keyup','blur'])addEventListener(type,()=>byTab=false);
 addEventListener('focusin',e=>{
   const b=e.target;
   if(!byTab||!b.closest?.('#page,#modal,#edit'))return;
   byTab=false;
   b.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
 });
 const stopHold=()=>{clearTimeout(hold?.timer);hold=null};
 const editShortcut=button=>{
   if(!button.isConnected||Sheet.top()||Life.editing||UI.tab!=='home')return;
   const prev=Sheet.control;Sheet.control=button;
   try{ACTS.brCorner(button.dataset.key)}finally{Sheet.control=prev}
 };
 document.addEventListener('keydown',e=>{
   if(e.defaultPrevented||!(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10'))return;
   const button=e.target.closest('.dsHome [data-key]');if(!button)return;
   e.preventDefault();stopHold();editShortcut(button)
 });
 document.addEventListener('pointerdown',e=>{
   stopHold();skip=null;
   if(!e.isPrimary||e.button!==0||UI.tab!=='home'||Sheet.top()||Life.editing)return;
   const button=e.target.closest('.dsHome [data-key]');if(!button)return;
   const {clientX:x,clientY:y}=e;
   hold={x,y,timer:setTimeout(()=>{
     if(!document.hidden){skip=button;editShortcut(button)}
     stopHold()
   },510)}
 },true);
 document.addEventListener('pointermove',e=>{
   if(hold&&Math.hypot(e.clientX-hold.x,e.clientY-hold.y)>9)stopHold()
 },{passive:true});
 for(const ev of ['pointerup','pointercancel','scroll','blur'])window.addEventListener(ev,stopHold,true);
 document.addEventListener('contextmenu',e=>{
   const a=e.target.closest('.dsHome [data-key]');if(!a||UI.tab!=='home')return;
   e.preventDefault();stopHold();editShortcut(a)
 });
 document.addEventListener('click',e=>{
   if(!skip||!skip.contains(e.target)||!e.detail)return;
   e.stopImmediatePropagation();e.preventDefault();skip=null
 },true);
 // Leave the canvas available for touch picking, even with the tray open.
 const onStage=()=>UI.tab==='house'&&!UI.sub&&Stage.ok;
 const restore=()=>h`<button class="vwRestore" aria-label="退出沉浸" data-a="vwExit">${ic('vApps')}顯示介面</button>`;
 function room(room){
   const i=ROOMS.findIndex(([id])=>id===room);
   const arrow=dir=>{
      if(i<0||!Stage.ok)return '';
      const [id,n]=ROOMS[(i+dir+ROOMS.length)%ROOMS.length];
      return icoBtn('lrEnter:'+id,dir<0?'left':'right',(dir<0?'上一間 ':'下一間 ')+n)
   };
   const button=(action,icon,label)=>h`<button type="button" data-a="${action}">${ic(icon)}<span>${label}</span></button>`;
   return h`<div class="vwRoom">
     <div class="vwRail" aria-label="小屋工具" role="group">
       ${button('lrMap','vApps','房間')}
       <button type="button" data-a="tray" aria-expanded="${Life.tray}">${ic(Life.tray?'down':'layers')}<span>${Life.tray?'收合':'家具'}</span></button>
       ${button('go:collection:closet','shirt','換裝')}
     </div>
     <div class="vwRail vwSide" role="group" aria-label="布嚕互動">
       ${button(Life.noGL?'books:emo':'housePanel:0','heart','表情')}
       ${button('go:house:touch','petHand','摸摸')}
       ${button(Life.noGL?(BluuApps.allowed('game')?'playbox':'books:move'):'housePanel:1','paw','玩耍')}
     </div>
     <div class="vwBase">
       ${Life.tray?h`<div class="chips x vwTray" aria-label="屋內家具" role="group">
          ${chip('roomTools','工具清單',false)}
          ${(SPOTS[room]||[]).map(([id,n])=>chip('hs:'+id,n,false))}</div>`:''}
       <div class="vwDeck">
         ${button('go:ask','vSpark','對話')}
         <div class="vwRooms" role="group" aria-label="切換房間">
           ${arrow(-1)}${BluuRooms.tray(room)}${arrow(1)}
         </div>
         ${Stage.ok?button('vwZen','expand','沉浸'):button('roomTools','layers','工具')}
       </div>
     </div>
   </div>`
 }
 ACTS.vwReframe=()=>{
   if(!onStage())return;
   if(Life.tray)ACTS.tray();
   W.zmT=1;Object.assign(W.orbit,{ty:0,tp:0,idle:0});
   Sheet.close();Stage.schedule()
 };
 function setZen(v){
   if(!onStage()||Sheet.top())return;
   if(Life.tray)ACTS.tray();
   document.body.classList.toggle('vwZen',v);
   Life.scene();Stage.size();
   $(v?'#sceneUI [data-a="vwExit"]':'#sceneUI [data-a="vwZen"]')?.focus({preventScroll:true})
 }
 ACTS.vwZen=()=>setZen(true);
 ACTS.vwExit=()=>setZen(false);
 document.addEventListener('keydown',e=>{
   if(e.key!=='Escape'||e.defaultPrevented||e.isComposing||e.keyCode===229||Sheet.top()||!document.body.classList.contains('vwZen'))return;
   e.preventDefault();setZen(false)
 });
 // Dragging the title can dismiss route pickers. Never attach this to
 // editors, protected sheets or dialogs with confirmation controls.
 function sheet(m,o){
   const panel=$('.panel',m),bar=$('.panel>header',m);
   if(!panel||!bar)return;
   if(o.protected||o.foot||$('input,textarea,form,select,[contenteditable=true],video,audio,canvas',panel))return;
   panel.classList.add('vwSlide');
   let drag;
   const reset=()=>{
     drag=null;panel.classList.remove('vwPull');panel.style.removeProperty('transform')
   };
   bar.onpointerdown=e=>{
     if(!e.isPrimary||e.button!==0||e.target.closest('a,button,input')||!matchMedia('(max-width:699px)').matches)return;
     bar.setPointerCapture(e.pointerId);
     drag={id:e.pointerId,x:e.clientX,y:e.clientY};
   };
   bar.onpointermove=e=>{
     if(!drag||e.pointerId!==drag.id)return;
     const y=e.clientY-drag.y;
     if(Math.abs(e.clientX-drag.x)>Math.abs(y)+8)return reset();
     if(y<4&&!drag.move)return;
     drag.move=true;
     if(!Life.reduced()){
       panel.classList.add('vwPull');
       panel.style.transform='translateY('+clamp(y*.7,0,180)+'px)'
     }
   };
   bar.onpointerup=e=>{
     const close=drag?.move&&e.pointerId===drag.id&&e.clientY-drag.y>88;
     reset();if(close&&o===Sheet.top()&&!$('form,input,textarea',panel))Sheet.close()
   };
   bar.onlostpointercapture=bar.onpointercancel=reset
 }
 function fitAsk(field){
   if(!field||field.tagName!=='TEXTAREA')return;
   field.style.height='auto';
   field.style.height=Math.min(field.scrollHeight+2,132)+'px'
 }
 document.addEventListener('input',e=>{
   if(e.target.id==='askin'&&!e.isComposing)fitAsk(e.target)
 });
 document.addEventListener('compositionend',e=>{if(e.target.id==='askin')fitAsk(e.target)});
 document.addEventListener('keydown',e=>{
   if(e.key==='Enter'&&!e.defaultPrevented&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229&&e.target.matches?.('textarea#askin,textarea#trQuick')){
     e.preventDefault();if(!e.repeat)e.target.form.requestSubmit()
   }
 });
 // Horizontal gestures only on a bounded date or card region. Never
 // capture a page scroll, a pinch, a click, or the OS back-swipe edge.
 function turn(host,change){
   if(!host||host.dataset.vwTurn)return;
   host.dataset.vwTurn='1';
   let start;
   host.addEventListener('pointerdown',e=>{
      start=e.isPrimary&&e.pointerType!=='mouse'&&e.clientX>=24&&e.clientX<innerWidth-24
        ?{x:e.clientX,y:e.clientY,id:e.pointerId,at:e.timeStamp}:null
   },{passive:true});
   host.addEventListener('pointercancel',()=>{start=null});
   host.addEventListener('pointerup',e=>{
      const s=start;start=null;
      if(!s||e.pointerId!==s.id||!host.isConnected||e.timeStamp-s.at>950)return;
      const dx=e.clientX-s.x,dy=e.clientY-s.y;
      if(Math.abs(dx)<Math.max(42,Math.min(76,.16*host.clientWidth))||Math.abs(dx)<Math.abs(dy)*1.65)return;
      // Replace the source DOM before the compatibility click.
      change(dx<0?1:-1)
   })
 }
 // Summary reveals are bound to one visible route, never to a device setting.
 let peekVisit=-1;
 const withheld=()=>BluuSpace.privateView()&&peekVisit!==UI.visit;
 const curtain=()=>BluuSpace.privateView()?icoBtn('vwPeek',withheld()?'vOpen':'vHide',withheld()?'暫時顯示摘要':'隱藏摘要'):'';
 function closePeek(){
   if(peekVisit===-1)return;
   const cover=peekVisit===UI.visit;peekVisit=-1;
   if(cover&&BluuSpace.privateView()){
     if(keepsakes()&&Sheet.st.some(x=>x.brAlbum))Sheet.closeAll();
     UI.render()
   }
 }
 const mealBook=()=>UI.tab==='kitchen'&&UI.sub==='diary';
 const keepsakes=()=>UI.tab==='collection'&&UI.sub==='memory';
 const review=()=>UI.tab==='report';
 const dateShelf=()=>UI.tab==='storage'&&UI.sub==='dates';
 ACTS.vwPeek=()=>{
    if(!BluuSpace.privateView()||!review()&&!mealBook()&&!keepsakes()&&!dateShelf()&&!['skin','routine','health'].includes(UI.tab))return;
    peekVisit=withheld()?UI.visit:-1;UI.render();
    $('[data-a=vwPeek]')?.focus({preventScroll:true})
 };
 addEventListener('bluu:covered',closePeek);
 addEventListener('pagehide',closePeek);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)closePeek()});
 // Apply the display preference before reading records or making 3D previews.
 // A module password remains an independent gate.
 function present(page,arg){
   const k=UI.sub;
   if(!review()&&!dateShelf()&&!mealBook()&&!keepsakes()&&(UI.tab!=='health'||!k||k==='med'||k==='pharmacy')||!BluuSpace.privateView()){
      if(peekVisit!==-1&&(peekVisit!==UI.visit||!BluuSpace.privateView()))peekVisit=-1;
      return page(arg)
   }
   if(Object.hasOwn(JOURNALS,k)&&Vault.locked(k)){peekVisit=-1;return Vault.gate(k)}
   if(withheld()){
     const name=keepsakes()?'小屋相簿':review()?'生活回顧':mealBook()?'美食手帳':dateShelf()?'文件效期':JOURNALS[k]?.[0]||({timeline:'健康日誌',stats:'健康報告',visitSummary:'就醫摘要'})[k]||'健康資料';
     return h`<section class="vwHealthCover">
        <header class="vwToolHeading">${keepsakes()?icoBtn('bk:collection','left','返回圖鑑','vwBack'):review()?icoBtn('bk:me','left','回到我的','vwBack'):mealBook()?icoBtn('bk:kitchen','left','返回廚房','vwBack'):dateShelf()?icoBtn('bk:apps','left','返回','vwBack'):icoBtn('go:health','left','回到健康中心','vwBack')}${title2('PRIVATE',name)}</header>
        <div class="pmHide">${img('hf_shield')}<h2>${keepsakes()?'已隱藏相簿':review()?'已隱藏生活回顧':mealBook()?'已隱藏手帳內容':dateShelf()?'已隱藏文件內容':'已隱藏健康內容'}</h2>
        ${btn('vwPeek','暫時顯示','sm','vOpen')}<p class="note">切換頁面時會再次隱藏</p></div>
     </section>`
   }
   return h`<div class="vwPeekBar noPrint"><span>${ic('vOpen')}目前僅顯示這一頁</span>${btn('vwPeek','隱藏','s sm','vHide')}</div>${page(arg)}`
 }
 // Keep unchanged dashboards and calendars mounted. Compare only the current,
 // visible render. A direct DOM update, edit, lock or departure discards
 // the reference. No second page, user fields or HTML stored on disk.
 let stamp=null;
 const clear=()=>{stamp=null;observer.disconnect()};
 const observer=new MutationObserver(clear);
 const hide=()=>{if(document.hidden)clear()};
 document.addEventListener('visibilitychange',hide);
 addEventListener('bluu:covered',clear);
 addEventListener('pagehide',clear);
 // Form control properties can change without an observable DOM mutation.
 // Retain only a matching control tree, never a stale, unsaved selection.
 function pristine(box){
   for(const n of box.querySelectorAll('input,textarea,select')){
     if(n.tagName==='SELECT'){
       const i=Array.prototype.findIndex.call(n.options,x=>x.defaultSelected);
       if(n.multiple||n.selectedIndex!==(i<0&&n.options.length?0:i))return false
     }else if(n.type==='checkbox'||n.type==='radio'){
       if(n.indeterminate||n.checked!==n.defaultChecked)return false
     }else if(n.value!==n.defaultValue)return false
   }
   return true
 }
 // A strip can be positioned after the browser has measured its children
 // and before it paints. Reading offsets while building a page used to
 // force an extra style and layout pass for the entire document.
 let stripOf=new WeakMap();
 function place(strips){
   const moves=[];
   for(const x of strips){
     if(!x)continue;
     const {host,item,mode}=x;
     if(!host.isConnected||!host.contains(item)||stripOf.get(host)!==x)continue;
     if(host.scrollWidth<=host.clientWidth)continue;
     // Respect keyboard focus on an adjacent option when the window resizes.
     const focus=document.activeElement;
     if(host.contains(focus)&&focus!==host&&!item.contains(focus))continue;
     const a=host.getBoundingClientRect(),b=item.getBoundingClientRect();
     const right=b.right-a.right,left=b.left-a.left;
     if(mode==='edge'){
       if(right> -2||left<2)moves.push([host,host.scrollLeft+(right> -2?right+18:left-18)])
     }else if(mode==='center'||left<0||right>0){
        moves.push([host,host.scrollLeft+(left+right)*.5])
     }
   }
   for(const [host,left] of moves)host.scrollLeft=left
 }
 const strips=new ResizeObserver(entries=>place(new Set(entries.map(e=>stripOf.get(e.target)))));
 function clearStrips(){strips.disconnect();stripOf=new WeakMap()}
 function reveal(host,item,mode='fit'){
   if(!host||!item||!host.contains(item))return;
   const prev=stripOf.get(host);
   if(prev?.item===item&&prev.mode===mode)return;
   if(prev){strips.unobserve(prev.item);stripOf.delete(prev.item)}
   const x={host,item,mode};
   stripOf.set(host,x);stripOf.set(item,x);
   strips.observe(host);strips.observe(item)
 }
 function paint(box,html){
   const record=UI.tab==='days'&&['agenda','wallet','outfits'].includes(UI.sub)||
      UI.tab==='health'&&['water','timeline'].includes(UI.sub)||
      UI.tab==='kitchen'&&['','fridge','recipes','market'].includes(UI.sub)||
      !UI.sub&&(['dossier','move','skin','rules','report','storage','house','collection','travel'].includes(UI.tab)||
        UI.tab==='sleep'&&!Night.session&&!Night.until&&!Object.keys(Night.audio).length);
   // A vessel's material and amount need not be visible in the text.
   // Rebind after a write even when the generated markup is identical.
   const revision=record?DB.revision:0;
   const keep=!UI.arg&&!Life.editing&&(!UI.after||UI.after.alignOnly)&&!document.hidden&&!window.BluuShell?.covered&&
     (record||!UI.sub&&(['health','home','me','library'].includes(UI.tab)||UI.tab==='apps'&&BluuDesk.resting()));
   const same=keep&&stamp?.tab===UI.tab&&stamp.sub===UI.sub&&stamp.markup===html&&stamp.epoch===Vault.epoch&&
     stamp.demo===DB.useDemo&&stamp.revision===revision&&!observer.takeRecords().length&&(!record||pristine(box));
   clear();
   if(!same){clearStrips();box.innerHTML=html}
   if(keep){
     // UI.go will focus this heading after the observer starts.
     if(!same){const h1=box.querySelector('h1');if(h1)h1.tabIndex=-1}
     stamp={tab:UI.tab,sub:UI.sub,markup:html,epoch:Vault.epoch,demo:DB.useDemo,revision}
   }
   return same
 }
 // These small control strips are outside the page. A refresh with identical
 // controls must not steal keyboard focus, interrupt a pointer or reset scroll.
 // Watch for direct edits by other tools, including a replaced entire bar.
 const bars=new WeakMap();
 function controls(box,markup){
   let state=bars.get(box);
   if(!state){
     state={old:null,dirty:new MutationObserver(()=>{state.old=null})};
     bars.set(box,state)
   }
   if(state.old===markup&&!state.dirty.takeRecords().length)return;
   const focus=document.activeElement;
   const action=box.contains(focus)?focus.closest('[data-a]')?.dataset.a:null;
   state.dirty.disconnect();box.innerHTML=markup;state.old=markup;
   state.dirty.observe(box,{childList:true,subtree:true,attributes:true,characterData:true});
   if(action&&!Sheet.st.length){
     const next=Array.from(box.querySelectorAll('[data-a]')).find(el=>el.dataset.a===action);
     if(next&&!next.disabled)next.focus({preventScroll:true})
   }
 }
 function watchPage(box){
   if(!stamp)return;
   observer.observe(box,{childList:true,subtree:true,attributes:true,characterData:true})
 }
 // Carry only a known illustration between two live layouts. Do not
 // rasterize a page, retain a screenshot or clone forms or personal photos.
 let stopLift,carrying=false;
 function openTile(button,run){
    const source=button.querySelector('.leArt>img');
    if(!source||!smooth())return run();
    const target=()=>$(Sheet.top()?'#modal .panel>header .leBadge':'#page .heading .leBadge');
    lift(source,target,()=>{
       carrying=true;
       try{run()}finally{carrying=false}
    })
 }
 const cancelLift=()=>stopLift?.();
 const smooth=()=>!Life.reduced()&&!document.body.classList.contains('low')&&
     !document.hidden&&!window.BluuShell?.covered&&typeof Element.prototype.animate==='function';
 function landmark(node){
   if(!node?.isConnected||!node.matches('.btPot img,.leAreas [data-center]>img,.leEmblem img,.leTile .leArt>img,.leBadge')||node.hasAttribute('data-im'))return;
   const r=node.getBoundingClientRect(),size=Math.min(r.width,r.height);
   if(size<8||r.bottom<12||r.top>innerHeight-12||r.right<12||r.left>innerWidth-12)return;
   return {x:r.left+r.width/2,y:r.top+r.height/2,size,url:node.src}
 }
 function lift(from,to,run){
    cancelLift();
    const a=smooth()&&from?.complete&&from.naturalWidth?landmark(from):null;
    run?.();
    if(!a||!smooth())return;
    const node=to(),b=landmark(node);
    if(!b||!b.url||b.url!==a.url||node===from)return;
    const dx=a.x-b.x,dy=a.y-b.y,s=a.size/b.size;
    if(Math.hypot(dx,dy)<6&&Math.abs(s-1)<.1)return;
    // The sheet clips to its scrollport. Put the travelling artwork above
    // it for one transition only. Neither focus nor hit tests leave the app.
    const art=document.createElement('img');
    art.alt='';art.className='leLift';art.draggable=false;art.setAttribute('aria-hidden','true');
    art.src=a.url;
    Object.assign(art.style,{width:b.size+'px',height:b.size+'px',top:(b.y-b.size/2)+'px',left:(b.x-b.size/2)+'px'});
    const frames=[],handlers=['pointerdown','keydown','wheel','resize','pagehide','bluu:covered'];
    const clear=()=>{
       for(const ev of handlers)removeEventListener(ev,clear,true);
       if(stopLift===clear)stopLift=null;
       art.remove();
       for(const motion of frames){motion.onfinish=motion.oncancel=null;motion.cancel()}
    };
    try{
       document.body.append(art);
       stopLift=clear;
       const span=260;
       const slide=art.animate([
         {transform:'translate('+dx+'px,'+dy+'px) scale('+s+')'},
         {transform:'translate(0,0) scale(1)'}
       ],{duration:span,easing:'cubic-bezier(.22,.76,.3,1.04)'});
       frames.push(slide);
       for(const el of [node,from])if(el.isConnected)frames.push(el.animate(
           [{opacity:0},{opacity:0,offset:.84},{opacity:1}],{duration:span}));
       slide.onfinish=slide.oncancel=clear;
       for(const ev of handlers)addEventListener(ev,clear,{capture:true,passive:true})
    }catch{clear()}
 }
 return {smooth,lift,openTile,carrying:()=>carrying,cancelLift,present,reveal,clearStrips,wordmark,tabIcon,room,restore,sheet,fitAsk,turn,withheld,curtain,closePeek,paint,watchPage,controls}
})();

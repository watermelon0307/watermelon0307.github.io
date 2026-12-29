'use strict';
/* A short way back on tall pages. Keep the five primary destinations intact.
   Only creation dialogs, finders or global tools may be offered. Re-resolve
   the current button before opening it, never replay a previous action. */
const BluuBreeze=window.BluuBreeze=(()=>{
 IC.brUp='<path d="M4 4h16M12 8v12m-6-6 6-6 6 6"/>';
 IC.brFilter='<path d="M4 7h3m4 0h9M4 17h9m4 0h3"/><circle cx="9" cy="7" r="2"/><circle cx="15" cy="17" r="2"/>';
 const page=$('#page'),sheet=$('#sheet'),dock=document.createElement('div');
 Object.assign(dock,{className:'brDock noPrint'});
 dock.setAttribute('role','group');dock.setAttribute('aria-label','本頁工具');
 const denied=new Set(['home','ask','safe','house','collection','studio','play']);
 const map=new Map([
   ['health-med',['remindNew:med','用藥安排','bell']],
   ['health-timeline',['quick','記一筆']],['health-stats',['bookScope','選取範圍','cal']],
   ['dossier-',['hfAdd','新增檔案']],['routine-',['dcNew','新增照護']],
   ['skin-',['skAdd','護膚日記']],['travel-',['trNew','規劃旅行']],
   ['move-',['mvFind','搜尋課程','search']],['sleep-',['log2:sleep','睡眠日誌']],
   ['kitchen-',['kArea','廚房工具','vApps']],['kitchen-fridge',['fnew','新增食材']],
   ['kitchen-diary',['dynew','記一餐']],['kitchen-recipes',['recipeFilters','篩選食譜','brFilter']],
   ['storage-',['hmNew:item','新增物品']],['library-',['quick','記一筆']],
   ['rules-',['reminders','通知中心','bell']],['apps-tools',['apGlobal','搜尋應用','search']]
 ]);
 function option(){
   const path=UI.tab+'-'+UI.sub;
   let pick=map.get(path);
   if(UI.tab==='days'&&/^[a-zA-Z]+$/.test(UI.sub)){
     const b=$('button[data-a^="dyNew:'+UI.sub+'"]',page);
     if(b&&b.dataset.a.split(':')[1]===UI.sub)pick=[b.dataset.a,'新增']
   }
   if(!pick&&UI.tab==='health'&&Object.hasOwn(JOURNALS,UI.sub))pick=['log2:'+UI.sub,'記一筆'];
   if(pick){
     const [act,name,icon]=pick;
     const el=$('button[data-a="'+CSS.escape(act)+'"]',page);
     if(el&&!el.disabled&&!el.closest('[hidden],#page [inert],[aria-hidden=true]')&&el.getClientRects().length)
       return {el,name,icon:IC[icon]?icon:'plus'}
   }
   if(BluuApps.allowed('quick')&&UI.tab!=='apps')return {name:'記一筆',icon:'plus',act:'quick'};
   return {name:'搜尋',icon:'search',act:'apGlobal'}
 }
 const sections=()=>{
   const items=[],seen=new Set();
   for(const el of page.querySelectorAll('h2,.rowHead>h3,.lbEntries>h3')){
     if(el.closest('button,[hidden],#page [inert],[aria-hidden=true]')||!el.getClientRects().length)continue;
     const text=el.textContent.trim().replace(/\s+/g,' ');
     if(!text||seen.has(text)||text.length>40)continue;
     seen.add(text);items.push({text,el});
     if(items.length===16)break
   }
   return items
 };
 function focus(target,top=false){
   dock.classList.remove('lift');climb=0;
   const el=target||$('h1',page)||page;
   if(!el.hasAttribute('tabindex'))el.setAttribute('tabindex','-1');
   el.focus({preventScroll:true});
   const behavior=Life.reduced()?'instant':'smooth';
   if(top)scrollTo({top:0,behavior});else el.scrollIntoView({block:'start',behavior})
 }
 let climb=0,y=0,visit=-1,frame=0,height=0,resize=0,settle=0;
 function rest(){
   clearTimeout(settle);
   settle=setTimeout(()=>{
      if(!dock.contains(document.activeElement)&&!dock.matches(':hover')){
         dock.classList.remove('lift');climb=0
      }
   },3400)
 }
 dock.addEventListener('focusout',rest);
 dock.addEventListener('pointerleave',rest);
 const allowed=()=>!denied.has(UI.tab)&&!Edit.on&&!Cook.on&&!Player.on&&!Life.editing&&!UI.waiting&&
  !document.body.matches('.full,.nightFull,.foodFocus,.vwZen')&&
  !(UI.tab==='kitchen'&&['food','theater','compare','shelf'].includes(UI.sub))&&!BluuSpace.privateView();
 function remove(){
   if(dock.isConnected){
     dock.remove();dock.classList.remove('lift');
     dock.replaceChildren()
   }
   clearTimeout(settle);climb=0
 }
 function sync(){
   frame=0;
   const screen=window.innerHeight;
   if(height<=screen+Math.min(176,screen*.28)||!allowed()||document.hidden){remove();return}
   const back=!!$('#brTrail');
   const opt=option();
   const button=(action,icon,label)=>h`<button type="button" data-a="${action}">${ic(icon)}<span>${label}</span></button>`;
   const markup=val(h`<div>
     ${button('brTop','brUp','回頁首')}
     ${back?button('brReturn','search','回搜尋'):button('brMenu','list','跳至')}
     ${button('brPrimary',opt.icon,opt.name)}
   </div>`);
   BluuView.controls(dock,markup);
   if(!dock.isConnected){sheet.append(dock);y=scrollY}
 }
 // Fit a short confirmation between the camera and the entrance. Their
 // positions vary with the room, the font size and the chosen modules.
 let noticeFrame=0,activeNote=null;
 const roomResize=new ResizeObserver(()=>notice());
 function notice(node=activeNote){
   if(node!==activeNote){
     activeNote=node;
     if(node&&UI.tab==='home')roomResize.observe($('#stage'));
     else roomResize.disconnect()
   }
   if(!node||node.inert||noticeFrame)return;
   if(UI.tab!=='home'){delete node.dataset.bay;return}
   noticeFrame=requestAnimationFrame(()=>{
     noticeFrame=0;
     if(node.inert||node!==activeNote)return;
     const room=UI.tab==='home'&&$('#stage'),end=room&&$('.enter',room)?.getBoundingClientRect();
     if(!end?.width||end.bottom<86||end.bottom>innerHeight||document.body.matches('.compact,.noScene,.full')){
       delete node.dataset.bay;return
     }
     const shot=$('.brShot',room)?.getBoundingClientRect();
     const start=(shot?.width?shot.right:room.getBoundingClientRect().left)+8;
     const gap=Math.floor(end.left-8-start);
     if(gap<83){delete node.dataset.bay;return}
     node.style.setProperty('--br-x',Math.floor(start+gap/2)+'px');
     node.style.setProperty('--br-y',Math.floor(end.bottom)+'px');
     node.style.setProperty('--br-gap',gap+'px');
     node.dataset.bay=gap<149?'mini':gap<226?'narrow':'full'
   })
 }
 function after(){
   notice();
   const current=UI.waiting?-1:UI.visit;
   if(visit!==current){
     visit=current;remove();height=0;
     if(frame){cancelAnimationFrame(frame);frame=0}
     // A pending observation belongs to the former page. Start the new
     // visit with a fresh box, even when both views have the same height.
     observer.unobserve(page);
     if(!UI.waiting&&!denied.has(UI.tab))observer.observe(page);
     return
   }
   if((dock.isConnected||height>innerHeight)&&!frame)frame=requestAnimationFrame(sync)
 }
 const observer=new ResizeObserver(entries=>{
   // A loading cover can replace a tall view before the module arrives.
   // Do not re-subscribe from inside a stale resize delivery in WebKit.
   if(UI.waiting||UI.visit!==visit)return;
   const h=entries[0].contentRect.height;
   if(h===height)return;
   height=h;after()
 });
 // Natural footer on downward scroll. Bring it within reach on a deliberate
 // upward gesture, without measuring layout on each scroll event.
 addEventListener('scroll',()=>{
   if(UI.tab==='home')notice();
   if(!dock.isConnected)return;
   const pos=Math.max(0,scrollY),delta=y-pos;y=pos;
   const raised=dock.classList.contains('lift');
   if(pos<235||delta<0||document.activeElement.matches('input,textarea,select,[contenteditable=true]')){
     climb=0;if(raised)dock.classList.remove('lift')
   }else if(!raised&&(climb+=delta)>=58&&!Sheet.st.length){
     dock.classList.add('lift')
   }
   if(dock.classList.contains('lift'))rest()
 },{passive:true});
 addEventListener('resize',()=>{clearTimeout(resize);resize=setTimeout(after,90)},{passive:true});
 document.addEventListener('visibilitychange',after);
 ACTS.brTop=()=>focus(null,true);
 ACTS.brReturn=()=>{if($('#brTrail'))ACTS.brBack();else ACTS.apGlobal()};
 ACTS.brPrimary=()=>{
   if(!allowed())return;
   const opt=option();
   if(opt.name!==$('[data-a=brPrimary] span',dock)?.textContent){sync();return}
   if(opt.el)opt.el.click();else ACTS[opt.act]()
 };
 ACTS.brMenu=()=>{
   if(!allowed()||Sheet.top())return;
   const key=UI.visit;
   const dlg={title:'快速前往',protected:true,
     body:()=>{
       const nodes=sections();
       return h`<div class="brMenu"><div>
        ${btn('brGo:top','回頁首','s sm','brUp')}
        ${btn('brGo:find','搜尋','s sm','search')}
        ${BluuApps.allowed('quick')?btn('brGo:add','記一筆','s sm','plus'):''}
        </div>${nodes.map(({text},i)=>h`<button data-a="brGo:${i}"><small>${pad2(i+1)}</small>${text}${ic('right')}</button>`)}
        <button data-a="brGo:last">${ic('down')}前往頁尾</button></div>`
     },
     brMove:k=>{
       Sheet.close();if(UI.visit!==key||!allowed())return;
       if(k==='top')return ACTS.brTop();
       if(k==='last')return focus($('[data-a=brTop]',dock));
       if(k==='find')return ACTS.apGlobal();
       if(k==='add'&&BluuApps.allowed('quick'))return ACTS.quick();
       const node=sections()[Number(k)];
       if(node)focus(node.el)
     }};
   Sheet.open(dlg)
 };
 ACTS.brGo=k=>Sheet.top()?.brMove?.(k);
 addEventListener('keydown',e=>{
   if(!e.defaultPrevented&&e.altKey&&e.code==='KeyJ'&&!e.isComposing&&!e.metaKey&&!e.ctrlKey&&
     !e.target.matches?.('textarea,input,select,[contenteditable=true]')&&allowed()&&!Sheet.top()){
     e.preventDefault();ACTS.brMenu()
   }
 });
 // A long press never writes data. Resolve visible destinations afresh,
 // including module switches, display modes and the user’s journal filters.
 const related={
   health:'h_water h_med h_sleep',diary:'quick h_mood stats',h_med:'h_visit dossier stats',h_sleep:'rest h_dream night',
   h_period:'h_symptom diary stats',h_water:'diary stats health',h_mood:'colors h_journal relax',
   h_visit:'dossierClinic dossier dossierLab',h_journal:'colors later diary',dossier:'dossierClinic dossierLab dossierEmergency',
   daily:'dentist washCare linenCare',skin:'skinPlan vanity inci',vanity:'skinPlan inci skin',skinPlan:'skin vanity inci',
   kitchen:'pantry table recipes',pantry:'food table shop',recipes:'pantry mealbook table',table:'recipes pantry shop',
   mealbook:'photo table recipes',food:'recipes pantry shop',shop:'pantry table ledger',theater:'counter recipes classes',
   drink:'bake food cookTimer',bake:'drink food cookTimer',rest:'h_sleep h_dream night',nap:'rest h_sleep night',
   agenda:'lists deadline',lists:'agenda progress',deadline:'agenda lists',wallet:'shares accounts',accounts:'wallet shares',
   outfits:'sizes shopping',parcels:'returns shopping',returns:'parcels shopping',shopping:'prices coupon',coupon:'shopping prices',
   plants:'chores agenda',pets:'outdoor agenda',chores:'linenCare supplies',outdoor:'agenda travel',appliances:'documents expires',
   documents:'expires safe',subscription:'wallet deadline',progress:'lists resume',study:'lists free',waiting:'lists agenda',
   prices:'shopping wallet',last:'memory chores',storage:'storageRoom supplies sizes',supplies:'shopping expires storage',
   travel:'tripAI kit wish',tripAI:'travel kit wish',kit:'trWords travel wish',wish:'travel tripAI kit',trWords:'kit travel wish',
   move:'activity gear moveAI',activity:'move gear walk',walk:'move activity card',
   scrap:'colors later resume',library:'weekly memory later',later:'resume colors memory',colors:'scrap mem weekly',
   weekly:'diary stats library',quick:'diary lists agenda',ask:'dayLens find historyAI',dayLens:'inbox plain find',
   house:'touch closet collect',touch:'house closet collect',collect:'closet mem house',mem:'house collect colors',
   closet:'house collect mem',autoLife:'remind agenda lists',remind:'agenda lists autoLife'
 };
 const actions={
    kitchen:['kPreview','庫存配餐','recipes'],recipes:['kPreview','庫存配餐','pantry'],
    pantry:['fnew','新增食材','pantry'],outfits:['dhMatch','搭配衣物','outfits'],
    rest:['log2:sleep','記睡眠','h_sleep'],skin:['skAdd','寫日記','skin'],
    storage:['hmNew:item','新增物品','storage'],move:['mvFind','找課程','move'],
    daily:['dcNew','新增照護','daily'],dossier:['hfAdd','新增檔案','dossier']
 };
 const shortNames={h_water:'記飲水',h_sleep:'記睡眠',h_med:'用藥',health:'健康',pantry:'冰箱',kit:'隨身工具',
    h_journal:'寫日誌',h_mood:'記心情',h_dream:'記夢境',h_visit:'就醫',h_symptom:'記症狀',
    ledger:'廚房帳本',tripAI:'AI 行程',moveAI:'客製課程',daily:'日常照護',night:'晚安語音',
    dossierClinic:'聯絡簿',dossierLab:'檢驗',dossierEmergency:'緊急卡',vanity:'梳妝台',h_period:'月汐',stats:'健康報告'};
 const writeLog=new Set(['h_water','h_sleep','h_journal','h_mood','h_dream','h_symptom']);
 function links(id){
   const A=BluuApps,x=A.data.get(id);
   if(!x||!A.allowed(id))return [];
   const result=[];
   const add=(key,act,title,app,plus=false)=>{
     if(!act||typeof ACTS[act.split(':')[0]]!=='function'||!A.allowed(app))return;
     result.push({key,act,title,app,plus})
   };
   if(BluuDay.types.has(id)&&x.act==='go:days:'+id){
     const title=BluuDay.title(id);
     add('new','dyNew:'+id,id==='wallet'?'記一筆':'新增'+(title.length<=3?title:BluuDesk.label(id)),id,true)
   }
   if(id.startsWith('h_')&&id!=='h_med'&&Object.hasOwn(JOURNALS,id.slice(2)))add('log','log2:'+id.slice(2),'記一筆',id,true);
   if(Object.hasOwn(actions,id)){
     const [act,title,app]=actions[id];
     if(act!=='kPreview'||A.allowed('pantry'))add('extra',act,title,app,act!=='kPreview'&&act!=='mvFind'&&act!=='dhMatch')
   }
   for(const key of (Object.hasOwn(related,id)?related[id]:id.startsWith('h_')?'diary stats':'').split(' ')){
      const leaf=A.data.get(key);if(!leaf||id===key)continue;
      const act=writeLog.has(key)?'log2:'+key.slice(2):leaf.act;
      if(result.some(r=>r.act===act))continue;
      add(key,act,shortNames[key]||BluuDesk.label(key),key)
   }
   return result.slice(0,3)
 }
 function shortcuts(id,home=false){
   const item=BluuApps.data.get(id);if(!item||!BluuApps.allowed(id))return '';
   const arr=links(id);
   const tile=x=>{
     if(DB.pref('appIcon','clay')==='clay'){
       const art={kPreview:'bento',fnew:'veg',dhMatch:'hangers',trNewAI:'flight',trOpenTools:'compass',
         trWish:'wishpin','go:kitchen:fridge':'fridge','go:kitchen:recipes':'recipe','go:kitchen:plan':'plan',
         'go:days:returns':'parcel','go:days:shares':'mates','go:storage:size':'jeans','go:collection:memory':'polaroid'};
       if(art[x.act]&&imgSrc('dy_'+art[x.act]))return img('dy_'+art[x.act])
     }
     return BluuDesk.icon(x.app)
   };
   const main=()=>h`<button class="brEntry" data-a="brLaunch:open"><span class="dsArt">${BluuDesk.icon(id)}</span>
     <span><b>${item.n}</b><small>開啟應用</small></span>${ic('right')}</button>`;
   return h`<div class="brEntryMenu" role="group" aria-label="快捷操作">
      ${home?main():''}
      ${arr.length?h`<div class="brEntryList">
        ${arr.map(r=>h`<button data-a="brLaunch:${r.key}">
          <span class="dsArt">${tile(r)}${r.plus?h`<i>${ic('plus')}</i>`:''}</span>
          <b>${r.title}</b></button>`)}
      </div>`:''}
    </div>`
 }
 ACTS.brLaunch=(key,el)=>{
   const o=Sheet.top(),id=o?.launchFrom;
   if(!id||!BluuApps.allowed(id))return;
   const act=key==='open'&&o.peek?BluuApps.data.get(id)?.act:links(id).find(x=>x.key===key)?.act;
   if(!act)return toast('工具已變更，請重新開啟');
   const [fn,...args]=act.split(':');
   ACTS[fn]?.(...args,el)
 };
 // The native date inputs remain the source of truth, including when the
 // user types a date. The picker reads only visible, non-pending dates.
 function month(f,{input='d',end='',scope='',read}){
   const host=$('.brMonth',f),x=f.elements[input],y=end?f.elements[end]:null;
   if(!host||!x)return;
   const T=BluuTravel,first=x.min||'1000-01-01',last=x.max||'2999-12-31';
   const bounded=d=>d<=first?first:d>=last?last:d;
   const valid=d=>T.date(d)&&d>=first&&d<=last;
   const start=d=>d.slice(0,7)+'-01',week=d=>(new Date(d+'T12:00:00Z').getUTCDay()+6)%7;
   const monthEnd=d=>T.shift(start(d),new Date(Date.UTC(+d.slice(0,4),+d.slice(5,7),0)).getUTCDate()-1);
   const nextMonth=(d,dir)=>{
     const base=BluuCare.shiftMonth(d,dir);
     return bounded(T.shift(base,Math.min(+d.slice(8),+monthEnd(base).slice(8))-1))
   };
   const pair=()=>!!y&&host.dataset.range==='true';
   const readDates=(a,b)=>BluuSpace.privateView()||b<a?new Set():new Set(read(a,b).filter(valid));
   let cursor=valid(x.value)?x.value:bounded(today()),finish=false;
   if(y)host.dataset.range=String(!!y.value);
   const draw=(focus='')=>{
     const a=x.value,b=y?.value||'',base=start(cursor),stop=monthEnd(base);
     const number=+stop.slice(8),offset=week(base),now=today();
     const notes=readDates(bounded(base),bounded(stop)),hidden=BluuSpace.privateView();
     const count=pair()&&valid(a)&&valid(b)&&b>=a?T.diff(a,b)+1:0;
     const hint=finish?'選擇結束日':count?count+' 天':'選擇開始日';
     const active=pair()?b||a:a;
     const key=(action,label,word='',disabled=false)=>h`<button type="button" data-month="${action}" aria-label="${label}"${BluuKit.attr('disabled',disabled)}>${word||label}</button>`;
     host.innerHTML=val(h`
       ${y?h`<div class="brWhenMode">
        <button type="button" data-month="one" aria-pressed="${!pair()}">單日</button>
        <button type="button" data-month="period" aria-pressed="${pair()}">選區間</button>
        <small role="status">${pair()?hint:''}</small>
       </div>`:''}
       <div class="brPaper">
         <div class="brCalHead">
           ${key('prev','上個月',ic('left'),base<=first)}
           <strong aria-live="polite">${base.slice(0,4)} 年 ${Number(base.slice(5,7))} 月</strong>
           ${key('next','下個月',ic('right'),stop>=last)}
         </div>
         <div class="brCalGrid" role="group" aria-label="選擇紀錄日期">
           ${Array.from('一二三四五六日',s=>h`<span aria-hidden="true">${s}</span>`)}
           ${Array.from({length:offset},()=>h`<i></i>`)}
           ${Array.from({length:number},(_,i)=>{
              const d=base.slice(0,8)+String(i+1).padStart(2,'0'),on=d===a||d===active,inside=count&&d>a&&d<b;
              return h`<button type="button" data-month="${d}" tabindex="${d===cursor?'0':'-1'}"
                aria-label="${d} 週${wdOf(d)}${notes.has(d)?' 有紀錄':''}" aria-pressed="${!!(on||inside)}"
                class="${inside?'inRange':''}${notes.has(d)?' marked':''}"${BluuKit.attr('aria-current',d===now?'date':null)}${BluuKit.attr('disabled',!valid(d))}>
                ${i+1}</button>`
           })}
         </div>
         ${hidden?'':h`<div class="brCalFoot">
           <span>${scope} · ${notes.size} 天</span>
           ${key('before','前一次有紀錄的日期',h`${ic('left')}前次`,a<=first)}
           ${key('after','後一次有紀錄的日期',h`後次${ic('right')}`,a>=last)}
         </div>`}
       </div>`);
     if(focus)$('[data-month="'+focus+'"]',host)?.focus({preventScroll:true})
   };
   const choose=(d,single=false)=>{
     if(!valid(d))return;
     cursor=d;
     if(!single&&pair()&&finish&&valid(x.value)){
        const from=x.value;
        x.value=from<d?from:d;y.value=from<d?d:from;finish=false
     }else{
        x.value=d;
        if(y)y.value='';
        if(single)host.dataset.range='false';
        finish=pair()
     }
     draw(d)
   };
   const sync=el=>{
     finish=false;
     if(valid(el.value))cursor=el.value;
     if(el===y)host.dataset.range=String(!!el.value);
     draw()
   };
   x.onchange=()=>sync(x);if(y)y.onchange=()=>sync(y);
   host.onclick=e=>{
     const b=e.target.closest('button[data-month]');if(!b||b.disabled)return;
     const k=b.dataset.month;
     if(k==='prev'||k==='next'){
       cursor=nextMonth(cursor,k==='prev'?-1:1);
       draw(k);
       if(document.activeElement===document.body)$('[tabindex="0"]',host)?.focus({preventScroll:true});
       return
     }
     if(y&&(k==='one'||k==='period')){
       if(pair()===(k==='period'))return;
       host.dataset.range=String(k==='period');finish=false;
       if(!pair())y.value='';
       draw(k);return
     }
     if(k==='before'||k==='after'){
       if(BluuSpace.privateView())return draw();
       const forward=k==='after',ref=valid(x.value)?x.value:cursor;
       const from=bounded(T.shift(ref,forward?1:-365)),to=bounded(T.shift(ref,forward?365:-1));
       const list=[...readDates(from,to)].filter(d=>forward?d>ref:d<ref).sort();
       const found=forward?list[0]:list.at(-1);
       return found?choose(found,true):toast(forward?'往後一年沒有紀錄':'往前一年沒有紀錄')
     }
     choose(k)
   };
   host.onkeydown=e=>{
     if(e.isComposing||e.defaultPrevented||e.altKey||e.metaKey||e.ctrlKey)return;
     const d=e.target.dataset.month;if(!valid(d))return;
     const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7,Home:-week(d),End:6-week(d)};
     if(Object.hasOwn(delta,e.key))cursor=bounded(T.shift(d,delta[e.key]));
     else if(e.key==='PageUp'||e.key==='PageDown')cursor=nextMonth(d,e.key==='PageUp'?-1:1);
     else return;
     e.preventDefault();
     if(start(cursor)!==start(d))draw(cursor);
     else{
       e.target.tabIndex=-1;
       const el=$('[data-month="'+cursor+'"]',host);
       el.tabIndex=0;el.focus({preventScroll:true})
     }
     $('[tabindex="0"]',host)?.scrollIntoView({block:'nearest',behavior:'instant'})
   };
   draw()
 }
 // Swipes only on the weeks and paged grids. Keep OS back gestures, vertical
 // scrolling, dialogs, pinching and clicks independent from page turns.
 const dateStrip='.hcStrip,.vwLibCalendar .vwStrip,.wbStrip',shelf='[data-shelf]:not([data-shelf=""])';
 let glide=null,blockClick=0;
 const clearDrag=()=>{glide=null};
 const press=(strip,step)=>{
   const health=strip.classList.contains('hcStrip');
   const b=strip.querySelector('[aria-pressed=true]');
   (health?ACTS.hcSlide:strip.classList.contains('wbStrip')?ACTS.wbSlide:ACTS.lbSlide)(step);
   if(!b?.isConnected&&!Life.reduced()&&!BluuBudget.saving){
     $(dateStrip)?.animate?.([{translate:step*15+'px 0',opacity:.72},{translate:'0 0',opacity:1}],{duration:190,easing:'ease-out'})
   }
 };
 document.addEventListener('pointerdown',e=>{
   clearDrag();blockClick=0;
   if(!e.isPrimary||e.button!==0||Sheet.top())return;
   const grid=UI.tab==='kitchen'||UI.tab==='travel';
   if(!grid&&UI.tab!=='library'&&UI.tab!=='health'&&!(UI.tab==='days'&&UI.sub==='outfits'))return;
   const el=e.target.closest(grid?shelf:dateStrip);
   if(!el||grid&&e.target.closest('input,textarea,select,[draggable=true]'))return;
   if(e.pointerType!=='mouse'&&(e.clientX<24||e.clientX>innerWidth-24))return;
   glide={el,id:e.pointerId,x:e.clientX,y:e.clientY,at:e.timeStamp}
 },{passive:true});
 document.addEventListener('pointerup',e=>{
   const g=glide;clearDrag();
   if(!g||!g.el.isConnected||e.pointerId!==g.id||Sheet.top()||e.timeStamp-g.at>1000)return;
   const dx=g.x-e.clientX,dy=g.y-e.clientY;
   if(Math.abs(dx)<Math.max(42,1.7*Math.abs(dy)))return;
   blockClick=performance.now()+480;
   if(g.el.dataset.shelf)BluuCatalog.flip(g.el.dataset.shelf,dx>0?1:-1);
   else press(g.el,dx>0?1:-1)
 },{passive:true});
 document.addEventListener('click',e=>{
   if(!blockClick||performance.now()>blockClick||!e.detail||!e.target.closest(dateStrip+','+shelf))return;
   e.preventDefault();e.stopImmediatePropagation();blockClick=0
 },true);
 for(const type of ['blur','pointercancel','pagehide','bluu:covered'])addEventListener(type,clearDrag);
 page.addEventListener('keydown',e=>{
   if(e.defaultPrevented||Sheet.top()||e.isComposing||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
   const btn=e.target.closest('button'),strip=btn?.closest(dateStrip);
   if(!strip){
     if(!btn||!['kitchen','travel'].includes(UI.tab))return;
     const book=btn.closest(shelf)?.dataset.shelf,arrow=btn.dataset.a?.split(':');
     if(book&&(e.key==='PageUp'||e.key==='PageDown')){
       e.preventDefault();BluuCatalog.flip(book,e.key==='PageUp'?-1:1,false)
     }else if(arrow?.[0]==='catalogTurn'&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){
       e.preventDefault();BluuCatalog.flip(arrow[1],e.key==='ArrowLeft'?-1:1,false)
     }
     return
   }
   const d=btn.dataset.a.split(':')[1];
   const n=({ArrowRight:1,ArrowLeft:-1,ArrowUp:-7,ArrowDown:7})[e.key];
   let next;
   if(e.key==='PageUp'||e.key==='PageDown'){
     e.preventDefault();press(strip,e.key==='PageDown'?1:-1)
   }else{
     if(e.key==='Home'||e.key==='End'){
       const buttons=$$('button',strip);
       next=buttons[e.key==='Home'?0:buttons.length-1].dataset.a.split(':')[1]
     }else if(n)next=addDay(d,n);
     else return;
     e.preventDefault();
     (strip.classList.contains('hcStrip')?ACTS.hcDay:strip.classList.contains('wbStrip')?ACTS.wbDay:ACTS.lbDay)(next)
   }
   $(dateStrip)?.querySelector('[aria-pressed=true]')?.focus({preventScroll:true})
 });
 return {after,shortcuts,links,month,notice}
})();

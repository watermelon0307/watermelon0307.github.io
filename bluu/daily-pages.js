'use strict';
(()=>{
 const D=window.BluuDaily,C=BluuCare,K=BluuKit,T=BluuTravel,H=BluuHome,U=BluuHomeUI;
 const {input,group,select,area,num,row,tag,check,form,empty,quiet,attr}=K;
 const {text,values,checkDate,fmt}=H;
 const {tabs,entry,details,attempt,line}=U;
 const {data,items,sections,pg,plans,find,due,record,available,products,edited,clock,art,route,state,done,header,card,history,open,tools,when}=D;
 IC.dailyCare='<path d="M15 20c1 0 3-6 3-8 3-6 0-11-6-8C6 1 3 6 6 12c0 2 2 8 3 8 2 0 1-5 3-5s1 5 3 5ZM9 7l2 1"/>';
 IC.dcLinen='<rect x="4" y="2" width="16" height="20" rx="3"/><path d="M4 7h16M15 4.5h2"/><circle cx="12" cy="14" r="4.5"/>';
 const tilePage={
   oral:['hf_tooth','刷牙、牙線與牙位'],eyes:['hf_look','休息與鏡片紀錄'],wash:['dy_foam','洗髮、頭皮與感受'],linen:['dy_linens','毛巾、寢具和替換']
 };
 const privacy=()=>h`<div class="dcTools">${D.kinds.filter(k=>!Health.hidden(k)).map(k=>Vault.locked(k)?C.gate(k):btn('dcLock:'+k,JOURNALS[k][0]+'隱私','s sm','lock'))}</div>`;
 D.privacy=privacy;
 const suggestTime=(k,act='')=>{
    const day=D.dayList(today(),k);
    return h`${head2('今天的清單',route('plan'),'管理')}
      ${day.length?D.todayList(today(),k):card(act||route('plan'),'hf_steps','安排照護項目','自訂時段、重複日期與休息日')}`
 };
 const panel=(pic,name,tip,action,n,accent='')=>h`<section class="dcHero ${accent}">
    <div><h2>${name}</h2><p>${tip}</p>${btn(action,n,'sm','plus')}</div>${art(pic)}</section>`;
 const timer=(k,short=false)=>{
    const m=D.timers[k],t=Number(DB.pref('dcTimer'+k,m.base))||m.base;
    return h`<button class="dcTimerCard" data-a="focusTimer:${k}">
       ${art(m.pic)}<div><b>${m.n}</b><small>${clock(t)}${short?'':'　自訂時間'}</small></div><span>${ic('play')}</span></button>`
 };
 const more=k=>row(btn('statKind:'+k,'查看報告','s sm','list'),btn('go:health:'+k,'健康日誌','s sm','book'),btn('remindNew:'+k,'新增提醒','s sm','bell'));
 const short=(r)=>card(open(r),edited(r),text(r.planName||r.tag,r.value!==r.tag&&r.value!==r.planName?r.value:''),text(r.d,r.t,r.span,r.teeth?.length?'牙位 '+r.teeth.join('、'):'',r.product,r.note?.slice(0,55)));
 const historyFor=(a,max=6)=>h`${head2('最近紀錄',route('calendar'),'全部')}
    ${a.length?h`<div class="dcList">${a.slice(0,max).map(short)}</div>`:quiet('還沒有紀錄，點上方項目新增','paper')}`;
 const privacyNote=()=>D.kinds.some(k=>Vault.locked(k)||Health.hidden(k))?quiet('已隱藏或上鎖的日誌不會出現在這裡。','lock'):'';
 const checks=(a,max=5)=>{
   const next=a.filter(x=>x.next>=today()).sort((x,y)=>x.next.localeCompare(y.next));
   return next.length?h`${head2('下次確認',route('calendar'),'日曆')}
     <div class="dcList">${next.slice(0,max).map(x=>h`<div class="dcFollow">${card(open(x),edited(x),x.planName||x.tag,text(x.next,x.product))}${icoBtn('dcFollow:'+x.kind+':'+x.id,'bell','依日期新增提醒')}</div>`)}</div>`:''
 };
 let expanded=-1;
 ACTS.dcExpand=()=>{
    expanded=expanded===UI.visit?-1:UI.visit;
    const old=$$('.dcDayList .dcLine').length;
    UI.render();
    (expanded===UI.visit?$$('.dcDayList .dcItem')[old]:$('[data-a=dcExpand]'))?.focus({preventScroll:true})
 };
 const dayLayout=(a,day,masked)=>{
   if(masked)return h`<section class="bkMasked">${ic('vHide')}<b>今日摘要已隱藏</b>${btn('vwPeek','暫時顯示','s sm')}</section>`;
   const shown=expanded===UI.visit;
   const dueNow=D.dayList(day);
   const dated=dueNow.filter(x=>!x.rest.includes(day));
   const pending=dated.filter(x=>!D.logged(x,day)).length;
   return h`<div class="dcDayList">
     ${head2('今天的清單',route('plan'),'管理')}
     ${dueNow.length?h`<div class="dcStatus">${pending?pending+' 項待確認':dated.length?'今日安排已記錄':'今天休息'}</div>
       ${D.todayList(day,'',shown?Infinity:4)}
       ${dueNow.length>4?btn('dcExpand',shown?'收合清單':'查看全部 '+dueNow.length+' 項','s sm wide'):''}`:
        card(route('plan'),'hf_steps','安排照護項目','時段、重複日及休息日')}
     ${checks(a,3)}
     ${privacyNote()}
    </div>`
 };
 // A summary shortcut must only reveal when the journal is available.
 // The button opens a blank entry. A previous entry is never copied.
 const recent=(a,day)=>{
    const ids=K.uniq([...a.map(x=>edited(x)?.id),'brush','hair','sheet','look']).filter(id=>available(data[id].k)).slice(0,4);
    if(!ids.length)return '';
    const elapsed=x=>x.d===day?text('今天',x.t):(d=>d===1?'昨天':d>0&&d<8?d+' 天前':mdOf(x.d))(T.diff(x.d,day));
    return h`${head2('上次紀錄','dcNew','全部項目')}
      <div class="dcLast">${ids.map(id=>{
         const x=a.find(v=>edited(v)?.id===id);
         return h`<button data-a="dcRecord:${id}" aria-label="新增${data[id].n}，${x?elapsed(x):'未記錄'}">
           ${art(data[id])}<span><b>${data[id].n}</b><small>${x?elapsed(x):'未記錄'}</small></span>${ic('plus')}
          </button>`
       })}</div>`
 };
 pg['']=()=>{
   const masked=BluuView.withheld(),day=today(),a=masked?[]:record();
   const visible=Object.entries(tilePage).filter(([k])=>!Health.hidden(k==='oral'||k==='eyes'?k:'habit'));
   const toolsToday=D.kinds.filter(k=>!Health.hidden(k));
   return h`
     <div class="dcLayout dcOverview"><div>
       <div class="dcIntro">
         <div><small>${mdOf(day)} ・ 星期${wdOf(day)}</small><h2>今天的日常</h2>
          ${btn('dcNew','找項目','sm','search')}</div>
         ${art('dy_foam')}
       </div>
       <div class="dcTopics dcShortcuts">
         ${visible.map(([k,[pic,tip]])=>h`<button data-a="${route(k)}" aria-label="${tools[k]}，${tip}">${art(k==='wash'?'hf_bath':pic)}<b>${({oral:'口腔',eyes:'用眼',wash:'洗浴',linen:'居家'})[k]}</b></button>`)}
       </div>
       ${toolsToday.length?h`${head2('日常計時') }
        <div class="dcStart">${toolsToday.map(k=>timer(k,true))}</div>`:''}
       ${dayLayout(a,day,masked)}
     </div><div>
       ${masked?'':recent(a,day)}
       ${!masked&&a.length?historyFor(a,3):''}
       ${available('habit')?h`<details class="dcFold"><summary>我的習慣 ${ic('vCaret')}</summary>${D.grid(items.filter(x=>x.page==='life'))}</details>`:''}
       ${BluuApps.allowed('skin')&&!Health.hidden('skin')?card('go:skin','dy_dresser','肌膚研究所','早晚保養、產品與日誌'):''}
       ${BluuApps.allowed('supplies')?card('go:storage:stock','hm_brush','生活用品櫃','庫存、開封與回購'):''}
       <details class="dcFold"><summary>日誌與隱私 ${ic('vCaret')}</summary>${privacy()}</details>
     </div></div>`
 };
 pg.oral=()=>{
    const a=record('oral');
    return h`<div class="dcLayout">
     <div>${timer('oral')}${head2('我的牙齒圖譜') }${D.dental.panel()}${suggestTime('oral','dcNewPlan:brush')}</div>
     <div>${head2('口腔紀錄','go:dossier:contact','找院所')}${D.grid(items.filter(x=>x.k==='oral'))}${checks(a)}${historyFor(a)}
       ${D.supplies('oral')}${more('oral')}</div>
     </div>`
 };
 pg.eyes=()=>{
   const a=record('eyes'),lens=a.find(x=>edited(x)?.id==='lens');
   return h`<div class="dcLayout">
     <div>${timer('eyes')}${head2('用眼紀錄','go:dossier:contact','找院所')}${D.grid(items.filter(x=>x.k==='eyes'))}
       ${suggestTime('eyes','dcNewPlan:look')}
       ${D.supplies('eyes')}</div>
     <div>${head2('隱形眼鏡','dcRecord:lens','新增')}
       ${lens?h`<section class="dcNote dcLens">${art('hf_lens')}<div><b>${lens.product||lens.value||lens.tag}</b><p>${text(lens.where,lens.lensType)}</p>
       <p>啟用　${lens.lensOpen||'未填'}<br>效期　${lens.lensExp||'未填'}</p>
       ${btn(open(lens),'查看紀錄','s sm')}</div></section>`:
         card('dcRecord:lens','hf_lens','登記鏡片','依包裝標示填寫啟用日與效期')}
       ${quiet('配戴請依原廠標示與眼科指示')}
       ${checks(a)}${historyFor(a)}${more('eyes')}</div>
   </div>`
 };
 for(const k of ['wash','linen'])pg[k]=()=>{
    const a=record(k),wash=k==='wash';
    return h`<div class="dcLayout">
      <div>${wash?panel('dy_foam','泡泡浴時光','洗浴用品與當下感受','dcRecord:bath','記下洗澡','dcMint'):panel('dy_linens','把日常曬一曬','清潔、替換與下一次安排','dcRecord:sheet','記下換洗','dcSun')}
      ${head2(wash?'洗浴與頭皮':'家裡的日常')}
      ${D.grid(items.filter(x=>x.page===k))}
      ${suggestTime(k,wash?'dcNewPlan:hair':'dcNewPlan:towel')}
      ${wash&&!Health.hidden('skin')?jump('go:skin','cosmetic','肌膚研究所','護理、照片與產品'):''}
      </div>
      <div>${checks(a)}${historyFor(a)}${D.supplies(k)}${more('habit')}</div>
    </div>`
 };
 ACTS.dcFilter=k=>{
   if(k&&!Object.hasOwn(tools,k))return;
   state.filter=k;state.reveal=16;UI.render()
 };
 ACTS.dcMonth=n=>{state.day=state.month=C.shiftMonth(state.month||today(),n);state.reveal=16;UI.render()};
 ACTS.dcDay=d=>{if(T.date(d)){state.month=state.day=d;state.reveal=16;UI.render()}};
 ACTS.dcMore=()=>{state.reveal+=30;UI.render()};
 ACTS.dcQuery=q=>{state.q=values(q);state.reveal=16;searchRows()};
 const matched=()=>{
    const q=H.clean(state.q);
    return record(state.filter).filter(x=>!q||H.clean(text(x.d,x.t,x.tag,x.planName,x.value,D.extra(x),x.note)).includes(q))
 };
 const listResults=()=>{
    const a=matched();
    return a.length?h`<p class="dcTip">${a.length} 筆日誌</p><div class="dcList">${a.slice(0,state.reveal).map(short)}</div>${a.length>state.reveal?btn('dcMore','繼續查看','s wide'):''}`:quiet(state.q?'找不到相符的日誌。':'這個分類還沒有紀錄。','paper')
 };
 function searchRows(){const b=$('#dcResults');if(b)b.innerHTML=val(listResults())}
 pg.calendar=()=>{
   const d=T.date(state.day)?state.day:today(),k=state.filter,a=record(k);
   const dueEntries=a.filter(x=>x.next===d),logs=a.filter(x=>x.d===d);
   const days=C.byDay([...a,...a.filter(x=>x.next&&x.next!==x.d).map(x=>({d:x.next}))]);
   return h`${tabs([['','全部'],...Object.entries(tools)],k,'dcFilter','dcCategories')}
     ${privacyNote()}
     <div class="dcLayout"><div>
      ${C.month(state.month||d,days,'dcDay','dcMonth',d,'日誌與確認')}
      <p class="dcTip">含日誌和下次確認，同日同筆只算一次</p>
      ${head2(d,'dcMonth:0','回到今天')}
      ${logs.length?h`<div class="dcList">${logs.map(short)}</div>`:quiet('這天沒有照護日誌。')}
      ${dueEntries.length?h`${head2('當日確認')}<div class="dcList">${dueEntries.map(x=>h`<div class="dcFollow">${short(x)}${d>=today()?icoBtn('dcFollow:'+x.kind+':'+x.id,'bell','新增提醒'):''}</div>`)}</div>`:''}
      ${D.dayList(d,k).length?h`${head2('當天清單',route('plan'),'管理')}${D.todayList(d,k)}`:''}
      ${privacy()}
     </div><div>
      ${head2('所有日誌','dcNew','新增')}
      ${input('query','搜尋紀錄或牙位',state.q,'search',{ph:'例如　口腔、11、毛巾',input:'dcQuery',maxlength:200})}
      <section id="dcResults">${listResults()}</section>
     </div></div>`
 };
 const home=()=>{
   const n=BluuSpace.privateView()?0:D.dayList().filter(x=>due(x)&&!D.logged(x)).length;
   return h`${head2('日常照護',route('calendar'),'日曆')}
     <div class="dcTile">${card(route(''),'hf_steps','我的照護清單',n?'今天有 '+n+' 項安排':'查看照護日誌與計時器')}</div>`
 };
 for(const [id,n,i,k,hint,pic,short]of [
    ['daily','日常照護','dailyCare','','口腔、用眼、洗澡、寢具與清潔','hf_steps','照護'],
    ['dentist','牙齒圖譜','dailyCare','oral','牙位、牙線、計時與牙科病歷','hf_tooth','牙位'],
    ['eyeCare','用眼照護','eye','eyes','螢幕、隱形眼鏡、日期、感受與檢查','hf_lens','用眼'],
    ['washCare','洗浴與頭皮','drop','wash','洗澡、洗髮、個人清潔與用品','hf_bath','洗浴'],
    ['linenCare','居家清潔','dcLinen','linen','毛巾、寢具、床單、用品清潔與換洗','hf_laundry','家務'],
    ['myRitual','照護清單','check','plan','晨間、睡前、專注與休息','hm_clock','清單']
 ])BluuApps.add(id,n,i,route(k),3,hint,pic,short);
 C.links.push({k:'habit',a:route(''),n:'日常照護',desc:'刷牙、用眼、洗浴與清單',pic:'hf_tooth'});
 lifeParts.daily='日常照護';BluuApps.cards.daily=home;
 document.addEventListener('visibilitychange',()=>{if(document.hidden){state.q='';state.selected=''}})
})();

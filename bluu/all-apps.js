'use strict';
/* One five-slot bar and a single search surface across the dog, journals
   and utilities. The activity / kitchen preset remains available. */
const BluuApps=window.BluuApps=(()=>{
 const K=BluuKit,T=BluuTravel;
 const routes={
  home:['今日','home'],library:['生活庫','book'],health:['健康','pulse'],house:['布嚕','paw'],journal:['紀錄','book','health','timeline'],me:['我的','user'],
  move:['運動','move'],kitchen:['廚房','pot'],travel:['旅行','suitcase'],storage:['收納','hmBox'],apps:['應用','apps'],sleep:['睡眠','moon'],collection:['圖鑑','album'],ask:['聊天','spark']
 };
 const presets={life:['home','apps','house','library','me'],health:['home','health','house','journal','me'],classic:['home','move','kitchen','house','me']};
 const groups=['健康中心','睡眠中心','布嚕世界','智慧廚房','個人照護','活動中心','生活手帳','布嚕 AI','居家生活','日程與學習','消費購物'];
 const order=[8,9,10,0,1,5,3,4,6,2,7];
 const centers=[
   ['hf_kit','用藥、月汐與醫療','go:health'],
   ['hf_skybed','休息、音景與夢境','go:sleep'],
   ['s_wave','小屋、換裝與旅行','go:house'],
   ['s_cook','食譜、餐單與庫存','go:kitchen'],
   ['hf_mirror','護膚、口腔與清潔','go:routine'],
   ['s_walk','散步、伸展與課程','go:move'],
   ['hf_postnote','心情、收藏與回憶','go:journal'],
   ['s_think','對話、辨識與搜尋','go:ask'],
   ['dy_out','衣櫃、家務與收納','go:days:chores'],
   ['dy_plan','日曆、清單與進度','go:days:agenda'],
   ['dy_money','帳本、物流與購物','go:days:wallet']
 ];
 // The first 3.0 build exposed two names for each skin page.
 // Resolve old pinned keys on read only, including all six home profiles.
 const canonical=id=>id==='skinData'?'inci':id==='products'?'vanity':id;
 const folder=key=>{
   const id=canonical(key);
   if(window.BluuDesk?.section(id)!=null)return BluuDesk.section(id);
   if(['rest','nap','sleepClock','relax','night','h_sleep','h_relax','h_dream'].includes(id))return 1;
   if(['house','touch','closet','collect','mem','travel','tripAI','wish','card','kit','camera','roomTools','game'].includes(id))return 2;
   if(['photo','kitchen','recipes','pantry','food','table','theater','counter','shop','ledger','mealbook','chef','bake','drink','cookTimer','classes','ktools','imports'].includes(id))return 3;
   if(['skin','daily','dentist','eyeCare','washCare','linenCare','myRitual','supplies','h_eyes','h_oral','h_skin','h_habit','vanity','skinPlan','inci'].includes(id))return 4;
   if(['move','walk','activity','surprise','gear','moveAI'].includes(id))return 5;
   if(['diary','h_mood','h_journal','weekly','storage','storageRoom','storageBox','expires','sizes','scrap','later','handoff','resume','projects','colors','quick','batch','keep'].includes(id))return 6;
   if(['ask','find','inbox','plain','free','memory','stepsAI','historyAI','remind','chizu','flows'].includes(id))return 7;
   return 0
 };
 const hidden=g=>DB.pref('modules3',[]).includes?.(g)&&![0,6].includes(g);
 const allowed=k=>data.has(canonical(k))&&window.BluuDesk?.enabled(canonical(k))!==false&&!hidden(folder(k))&&(!k.startsWith('h_')||!Health.hidden(k.slice(2)));
 const belongs=tab=>({sleep:1,house:2,collection:2,travel:2,kitchen:3,routine:4,skin:4,move:5,ask:7})[tab];
 const data=new Map(),add=(id,n,icon,act,g,hint='',picture='',short='')=>data.set(id,{id,n,icon,act,g,hint,picture,short});
 const defaults=['h_med','rest','kitchen','skin'];
 for(const a of [
 ['move','運動教室','move','go:move',0,'課程、客製活動與紀錄','m_co_reach','動一動'],
 ['kitchen','小廚房','pot','go:kitchen',0,'食譜與餐桌','d_onigiri','吃什麼'],
 ['rest','布嚕晚安','moon','go:sleep',0,'睡眠和聲音','s_sleep','休息'],
 ['travel','旅行手帳','suitcase','go:travel',2,'行程、行李、預算與照片','','旅行'],
 ['tripAI','AI 安排行程','spark','trNewAI',2,'旅行規劃與每日安排','s_think','排行程'],
 ['apps','全部應用','apps','go:apps:tools',0,'搜尋所有工具','','應用'],
 ['photo','拍照記錄','camera','dynew',0,'寫一則美食手帳','g_k_diary','拍照'],
 ['ask','問問布嚕','spark','go:ask',0,'查詢與新增草稿','s_think','聊天'],
 ['health','健康中心','pulse','go:health',0,'今日健康與工具箱','s_report','健康'],
 ['diary','健康日誌','book','go:health:timeline',0,'跨類別時間軸','s_book','紀錄'],
 ['house','布嚕小屋','paw','go:house',1,'家具、玩具、房間','s_sit','小屋'],
 ['touch','摸摸布嚕','heart','go:house:touch',1,'觸摸互動與動作','s_love','互動'],
 ['closet','衣帽間','shirt','go:collection:closet',1,'套裝與配件','s_rain','換裝'],
 ['collect','布嚕圖鑑','album','go:collection',1,'造型、物品與回憶','s_wave','圖鑑'],
 ['mem','回憶相冊','photo','go:collection:memory',1,'照片、相框和貼紙','s_snow','相冊'],
 ['walk','散步旅行','walk','trWalk',2,'記步與虛擬散步','s_walk','散步'],
 ['wish','旅行願望','heart','trWish',2,'口袋清單','g_k_link','願望'],
 ['card','明信片','stampMail','trCardBook',2,'收藏旅行紀念','g_k_diary'],
 ['kit','隨身工具','globe','trOpenTools',2,'旅途中常用的工具','g_k_cal','工具'],
 ['recipes','食譜','book','go:kitchen:recipes',4,'食譜搜尋','g_k_book'],
 ['pantry','我的冰箱','stack','go:kitchen:fridge',4,'食材庫存','g_k_fridge','冰箱'],
 ['food','食材大全','harvest','go:kitchen:market',4,'食材與風味圖鑑','f_broccoli','食材'],
 ['table','每日餐單','cal','go:kitchen:plan',4,'餐桌與採買','g_k_cal','餐單'],
 ['theater','料理劇場','play','go:kitchen:theater',4,'觀看或一起做','s_cook','做料理'],
 ['counter','自由料理','pot','go:kitchen:counter',4,'自由組合食材','s_eat','料理'],
 ['shop','採買清單','pantryBag','go:kitchen:shop',4,'要買的食材','g_k_shop','採買'],
 ['ledger','伙食帳本','wallet','go:kitchen:ledger',4,'採買與餐費','g_k_coin','帳本'],
 ['mealbook','美食手帳','camera','go:kitchen:diary',4,'照片與心得','g_k_diary','手帳'],
 ['chizu','芝芝連動','apps','go:chizu',5,'CHIZU 吃什麼 待辦 日程 收支管理 起司錢包','g_k_link','芝芝'],
 ['weekly','生活週報','book','go:report',5,'一週回顧','s_report','週報'],
 ['stats','健康報告','pulse','go:health:stats',5,'期間查詢、PDF 與試算表','s_book','報告'],
 ['settings','設定','gear','settings',5,'個人化、資料與隱私','','設定'],
 ['remind','生活提醒','bell','reminders',5,'通知與日程','g_k_cal','提醒'],
 ['device','裝置資料','download','deviceData',5,'匯入健康紀錄','','裝置']
 ])add(...a);
 for(const [id,[n,icon,list]]of Object.entries(JOURNALS))add('h_'+id,n,icon,'go:health:'+id,3,list,healthArt[id]||'',n.slice(0,3));
 const always=()=>BluuSpace.get('nav2');
 const holdTarget=list=>list.includes('library')?'library':list.includes('journal')?'journal':list.includes('home')?'home':list[0];
 function bar(nav=always()){
  const base=Array.isArray(nav)&&nav.length===5&&nav.every(id=>Object.hasOwn(routes,id))&&new Set(nav).size===5?nav:presets.life;
  const used=base.filter(k=>!hidden(belongs(k)));
  const others=[...new Set([...presets.life,'health','journal','storage'])].filter(k=>!used.includes(k)&&!hidden(belongs(k)));
  return base.map(k=>used.includes(k)?k:others.shift())
 }
 function nav(){
  const list=bar(),tab=UI.tab,classic=list.join(',')===presets.classic.join(',');
  let id=(tab==='health'&&UI.sub==='timeline')||['journal','record'].includes(tab)?'journal':tab;
  if(!list.includes(id)&&list.includes('library')&&['journal','library','record'].includes(id))id='library';
  if(!list.includes(id)&&list.includes('apps')&&!['ask','house','collection','play','studio','report','chizu','safe'].includes(tab))id='apps';
  if(!list.includes(id)){
   const parent=tab==='ask'||tab==='apps'||tab==='travel'||tab==='storage'?'home':['move','kitchen','health','dossier','sleep','routine','skin','well'].includes(tab)?'health':['house','collection','play','studio'].includes(tab)?'house':'me';
   id=list.includes(parent)?parent:list.includes('me')?'me':list[0]
  }
  const target=$('#nav');if(target.getAttribute('aria-label')!=='主要功能')target.setAttribute('aria-label','主要功能');
  const stamp=id+':'+list.join(',');
  if(target.dataset.view===stamp&&target.firstElementChild?.dataset.a==='go:'+list[0]&&target.childElementCount===5)return;
  target.dataset.view=stamp;
  const hold=holdTarget(list);
  target.innerHTML=val(list.map(key=>{
   const [n,i,r,s]=routes[key],act='go:'+(r||key)+(s?':'+s:'');
   return h`<button data-a="${act}"${K.attr('aria-current',id===key?'page':null)}${key===hold?h` data-quick-add title="長按快速紀錄" aria-description="長按開啟快速紀錄" aria-keyshortcuts="Control+Shift+L Meta+Shift+L"`:''}>${ic(i)}<span>${classic&&key==='house'?'小屋':n}</span></button>`
  }))
 }
 // Directory links remain available on the desktop. They must not appear
 // inside their own directory or occupy an invisible home shortcut slot.
 const launchable=k=>allowed(k)&&data.get(k)?.act!=='go:apps:tools';
 const shortcuts=()=>{
  const chosen=BluuSpace.get('island');
  const list=Array.isArray(chosen)?[...new Set(chosen.map(canonical))].filter(launchable).slice(0,8):[];
  return list.length?list:['health','diary','quick'].filter(launchable)
 };
 const art=o=>{
  const style=DB.pref('appIcon','clay');
  if(style==='clay'&&o.picture&&imgSrc(o.picture))return img(o.picture);
  return h`<i class="apIcon ${style==='tiny'?'miniIcon':''}" style="--tone:${o.g}">${ic(o.icon)}</i>`
 };
 function shortcutRow(){
  const a=shortcuts();
  return h`<div class="shortcuts apShort" data-count="${a.length}" style="--slots:${a.length}">${a.map(id=>{
    const x=data.get(id);return h`<button data-a="${x.act}">${art(x)}<b>${({rest:'睡眠',skin:'護膚',kitchen:'廚房'})[id]||x.short||x.n}</b></button>`
  })}</div>`
 }
 function currentTool(tab,sub){
    const parent='go:'+tab,exact=parent+(sub?':'+sub:'');
    let fallback;
    for(const x of data.values()){
      if((x.act!==exact&&x.act!==parent)||!launchable(x.id))continue;
      if(x.act===exact)return x.id;
      fallback??=x.id
    }
    return fallback
 }
 function activeList(){return [...data.values()].filter(x=>launchable(x.id))}
 // Search by everyday words as well as the current interface label.
 // Extra terms are private to the local index and never replace user text.
 const words={
   h_med:'藥房 吃藥 藥盒 服藥 用藥提醒 用藥紀錄 藥物',
   h_water:'喝水 水杯 飲水紀錄 飲品',h_mood:'心情花園 情緒日記 心情日記 心情打卡',
   h_period:'經期 生理週期 月經 月汐日曆',h_vital:'量體溫 血壓 心跳 測量',
   h_sleep:'睡眠日誌 昨晚睡眠 睡眠紀錄 睡眠時間',rest:'白噪音 晚安模式 睡眠音景 冥想 雨聲',
   night:'朗讀 語音設定 鬧鐘',h_dream:'夢話 做夢',nap:'小憩 午休',
   h_visit:'就醫紀錄 看醫生 看診 回診 看病',h_skin:'肌膚日記 護膚日誌',h_symptom:'不舒服 身體感受',
   h_oral:'刷牙紀錄',dentist:'刷牙計時',linenCare:'換床單 洗床單 換被套 枕套 寢具',
   diary:'健康時間軸 今日紀錄 統一時間軸',weekly:'生活報告 健康週報',
   vanity:'護膚品 保養品與使用紀錄 購買 3D梳妝台 化妝品',inci:'保養品 成分標示',
   skinPlan:'晨間護理 晚間護理 護膚計畫 護膚方案 保養步驟',
   supplies:'用品庫 補貨 回購',dossierClinic:'醫生 電話 醫院 診所 通訊錄',
   move:'瑜伽 伸展 運動課程 舒展 健身 舞蹈',walk:'步數 遛狗 計步',activity:'運動紀錄',
   kitchen:'吃什麼 餐桌',shop:'購物清單 缺料 買菜',table:'每日菜單 餐單安排 每週餐單',
   food:'食材百科 全球食材圖鑑',pantry:'冷藏 冷凍 食材效期',theater:'3D料理 3D做飯 中華料理',
   closet:'更衣 服裝 換衣服',collect:'收藏冊',roomTools:'房間互動',mem:'相簿',
   travel:'行李清單 行程規劃 機票 住宿 交通 旅行計畫',tripAI:'AI排行程 AI行程 旅行規劃',
   inbox:'匯入 照片 截圖 收件匣',plain:'白話理解 商品標籤 說明書',later:'後來收藏 稍後看 智慧收藏 收藏庫',
   colors:'顏色日記',resume:'接續 進度接續 繼續上次的料理',memory:'上次換床單 生活記憶搜尋',
   free:'空閒時間 我有15分鐘',projects:'任務清單',batch:'批量新增',quick:'快速新增 補登',
   storage:'收納 遺失物品 找東西',settings:'個人中心 低耗電 字體 隱私 主題 資料備份',
   ask:'聊天 布嚕AI',remind:'生活提醒 推播 通知管理',historyAI:'撤銷 復原'
 };
 const synonyms=o=>[o.short,window.BluuDesk?.label(o.id),groups[folder(o.id)],o.hint,words[o.id]].filter(Boolean).join(' ');
 const description=o=>{
   const str=String(o.hint||'');
   return o.id==='chizu'?'待辦、日程、餐單與帳本':str.length<=20?str:
     (o.id.startsWith('h_')?str.split(' ').slice(0,3).join('、'):groups[folder(o.id)])
 };
 function findTools(q){
   const t=BluuFind.terms(q),first=[],related=[];
   for(const o of activeList()){
     const row={title:o.n,more:synonyms(o)};
     if(!BluuFind.match(row,t))continue;
     (BluuFind.match({title:o.n},t)?first:related).push(o)
   }
   return first.concat(related)
 }
 let activeGroup=null;
 const icons=arr=>h`<div class="apIcons">${arr.map(o=>h`<button data-a="${o.act}">${art(o)}<span>${o.n}</span></button>`)}</div>`;
 const show=()=>order.filter(k=>!hidden(k));
 function menu(){
   const ids=show();
   if(activeGroup!==null&&activeGroup!==-1&&!ids.includes(activeGroup))activeGroup=null;
   if(activeGroup===null){
     const recent=BluuSpace.soon().map(k=>data.get(k)).filter(Boolean);
     return h`<div class="spaceGrid apCategory" role="group" aria-label="工具分類">
       ${ids.map(i=>h`<button data-a="apGroup:${i}" aria-pressed="false" data-center="${i}">
        ${img(centers[i][0])}<span>${groups[i]}<small>${centers[i][1]}</small></span>${ic('right')}</button>`)}</div>
       ${recent.length?h`<section class="apGroup">${head2('最近使用','spaceClearRecent','清除')}${icons(recent)}</section>`:''}
       <div class="centerFoot">${btn('apGroup:-1','全部工具','s sm','apps')}${btn('spaceModules','管理工具','g sm','tune')}</div>`
   }
   const a=activeList();
   const from=activeGroup===-1?ids:[activeGroup];
   return h`<nav class="centerTabs apCategory" aria-label="切換中心">
     ${btn('apIndex','總覽','g sm','left')}
     ${ids.map(i=>chip('apGroup:'+i,groups[i],activeGroup===i))}${chip('apGroup:-1','全部',activeGroup===-1)}</nav>
     ${from.map(i=>{
       const rows=a.filter(o=>folder(o.id)===i);
       return h`<section class="apGroup spaceSection">${head2(groups[i],centers[i][2],'開啟')}${icons(rows)}</section>`
     })}`
 }
 function panel(query=''){
  const q=query.trim().toLowerCase().normalize('NFKC');
  if(!q)return menu();
  const items=findTools(q);
  if(!items.length)return K.empty('search','找不到工具','可以改查紀錄','apGlobal','查紀錄');
  return h`<section class="apGroup">${head2('找到 '+items.length+' 項','apClear','清除')}${icons(items)}</section>`
 }
 PAGES['apps-tools']=()=>h`<div class="apPage">${back('go:apps','應用桌面')}${title2('LIFE','全部工具',h`<div class="spaceBtns">${icoBtn('quick','plus','快速紀錄')}${icoBtn('spaceModules','tune','管理工具')}</div>`)}
  <div class="apFind">${ic('search')}<input type="search" placeholder="搜尋工具" aria-label="搜尋工具" data-i="apSearch" autocomplete="off">${btn('apGlobal','查紀錄','s sm')}</div>
  <div id="apResults" aria-live="polite">${panel()}</div></div>`;
 ACTS.apSearch=q=>{const results=$('#apResults');if(results)results.innerHTML=val(panel(q))};
 ACTS.apIndex=()=>{activeGroup=null;ACTS.apClear()};
 ACTS.apGroup=id=>{
  if(!/^(?:-1|[0-9]|10)$/.test(id)||hidden(+id))return;
  activeGroup=+id;
  const field=$('.apFind input');if(!field)return;
  field.value='';ACTS.apSearch('');
  const active=$('.apCategory [aria-pressed=true]');
  active?.scrollIntoView({block:'nearest',inline:'center'});
  if(scrollY>120)scrollTo(0,0);
  if(document.activeElement===document.body)active?.focus({preventScroll:true})
 };
 ACTS.spaceModules=()=>Sheet.open({panelKey:'modules',title:'管理工具',body:()=>h`
   ${K.quiet('隱藏入口會保留紀錄與提醒')}
   ${order.filter(k=>![0,6].includes(k)).map(k=>sw('spaceModule:'+k,!hidden(k),groups[k],centers[k][1]))}
   ${sw('spaceModule:3d',!DB.pref('stillWorld',false),'即時 3D 小屋','關閉時首頁只顯示靜態場景')}
   ${jump('modules','pulse','健康工具顯示')}
   ${Sheet.st.some(d=>d.panelKey==='mode')?'':jump('space','tune','首頁模式')}`,foot:()=>btn('close','完成','wide')});
 ACTS.spaceModule=k=>{
    if(k==='3d')DB.setPref('stillWorld',!DB.pref('stillWorld',false));
    else{
      const n=+k;if(!order.includes(n)||[0,6].includes(n))return;
      const list=DB.pref('modules3',[]);DB.setPref('modules3',hidden(n)?list.filter(x=>x!==n):[...list,n])
    }
    BluuFind.clear();UI.render();Sheet.refresh()
 };
 ACTS.apClear=()=>{const field=$('.apFind input');if(field){field.value='';ACTS.apSearch('');field.focus({preventScroll:true})}};
 ACTS.apSettings=()=>Sheet.open({panelKey:'home',title:'自訂首頁',body:()=>h`
  ${Sheet.st.some(d=>d.panelKey==='mode')?'':jump('space','sun','切換首頁模式',BluuSpace.profiles[BluuSpace.mode()][0]+'模式')}
  ${jump('dySchedule','time','時段與作息')}${jump('dsManage','apps','管理應用')}${jump('spaceTracking','check','選擇今日事項')}
  ${jump('apIsland','apps','自訂快捷應用','選擇首頁常用工具')}
  ${jump('apNavigation','layers','五項導覽',bar().map(x=>routes[x][0]).join('、'))}
  ${jump('editHome','tune','排列首頁卡片')}
  ${jump('hmToolTags','hmTag','快捷標籤','掃描 QR 或感應 NFC')}
  ${head2('工具圖示')}<div class="chips">${[['clay','布嚕黏土'],['line','細線'],['tiny','迷你方塊']].map(([k,n])=>chip('apIcon:'+k,n,DB.pref('appIcon','clay')===k))}</div>`});
 ACTS.apIcon=k=>{DB.setPref('appIcon',k);UI.render();Sheet.refresh()};
 function buttons(list,key){
  return list.map((k,i)=>h`<div class="apSlot"><b>${i+1}</b>${ic(key==='nav'?routes[k][1]:data.get(k)?.icon)}<span>${key==='nav'?routes[k][0]:data.get(k).n}</span>${icoBtn('apShift:'+i+':-1','up','前移')}${icoBtn('apShift:'+i+':1','down','後移')}${icoBtn('apShift:'+i+':x','x','移除')}</div>`)
 }
 function customize(key){
  const is=key==='nav',available=is?Object.keys(routes).filter(k=>!hidden(belongs(k))):[...data.keys()].filter(launchable);
  const dlg={title:is?'五項導覽':'快捷應用',picks:[...(is?bar():shortcuts())],n:is?5:8,key,body:()=>h`
   ${is?K.row(btn('apPreset:life','生活版','sm s'),btn('apPreset:health','健康版','sm s'),btn('apPreset:classic','運動和廚房版','sm s')):K.quiet('選 1 至 8 個工具，上下移動排序')}
   ${is&&dlg.picks.length?K.quiet('長按「'+routes[holdTarget(dlg.picks)][0]+'」可快速紀錄'):''}
   ${buttons(dlg.picks,key)}<div class="chips apChoices">${available.filter(k=>!dlg.picks.includes(k)).map(k=>chip('apAdd:'+k,is?routes[k][0]:data.get(k).n,false))}</div>`,
   foot:()=>h`${is?'':btn('apPreset:reset','重設','s')}${btn('apSave','套用','wide','check')}`};
  Sheet.open(dlg)
 }
 ACTS.apIsland=()=>customize('island');ACTS.apNavigation=()=>customize('nav');
 ACTS.apPreset=k=>{Sheet.top().picks=[...(k==='reset'?BluuSpace.def('island').filter(launchable):bar(presets[k]))];Sheet.refresh()};
 ACTS.apAdd=k=>{const {picks,n}=Sheet.top();if(picks.length>=n)return toast('可以先移除一個，再加入新的工具。');if(!picks.includes(k))picks.push(k);Sheet.refresh()};
 ACTS.apSave=()=>{const {picks,key}=Sheet.top();if(key==='nav'&&picks.length!==5||!picks.length)return toast('請選擇'+(key==='nav'?'五個入口':'至少一個工具'));BluuSpace.set(key==='nav'?'nav2':'island',picks);Sheet.closeAll(true);UI.render();toast('已更新')};
 ACTS.apShift=(i,t)=>{const {picks:l}=Sheet.top();if(t==='x')l.splice(+i,1);else{const j=clamp(+i+(+t),0,l.length-1);[l[i],l[j]]=[l[j],l[i]]}Sheet.refresh()};
 const cards={travel:()=>{
  const p=T.list().find(x=>!x.archived&&x.end>=today());
  return h`${head2('旅行手帳','go:travel','我的旅行')}${p?jump('go:travel:book:'+p.id,'suitcase',p.name,p.start+' — '+p.end):jump(BluuJournal.aiAvailable()?'trNewAI':'trNew','plane',BluuJournal.aiAvailable()?'AI 安排行程':'開始一趟旅行','安排景點、行李與預算')}`
 }};
 const App={cards,routes,presets,groups,data,add,art,nav,bar,shortcutRow,shortcuts,activeList,currentTool,folder,hidden,allowed,centers,synonyms,description,findTools,
   reset(){activeGroup=null},mount(){if(UI.tab!=='apps'||UI.sub!=='tools')activeGroup=null}};
 return App
})();

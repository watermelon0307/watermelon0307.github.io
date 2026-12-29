'use strict';
/* One five-slot bar and a single search surface across the dog, journals
   and utilities. The activity / kitchen preset remains available. */
const BluuApps=window.BluuApps=(()=>{
 const K=BluuKit,T=BluuTravel;
 const routes={
  home:['首頁','home'],library:['日記','book'],health:['健康','pulse'],house:['布嚕','paw'],journal:['紀錄','book','health','timeline'],me:['我的','user'],
  move:['運動','move'],kitchen:['廚房','pot'],travel:['旅行','suitcase'],storage:['收納','hmBox'],apps:['生活','apps'],sleep:['睡眠','moon'],collection:['圖鑑','album'],ask:['聊天','spark']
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
 // Areas are for finding a tool. The saved module numbers above are for
 // permissions and can span multiple areas. Never migrate or broaden those.
 const areas=new Map([
    [9,['今日生活','待辦與提醒','dy_today','agenda']],
    [0,['健康中心','健康與睡眠','dy_health','health']],
    [3,['布嚕小廚房','食譜與餐單','dy_stew','kitchen']],
    [10,['生活帳本','收支與訂閱','dy_money','wallet']],
    [8,['我的小家','家務與收納','dy_chores','chores']],
    [11,['植物花園','養護與成長','dy_plant','plants']],
    [6,['生活手帳','日記與相片','dy_journal','scrap']],
    [12,['收藏空間','收藏與進度','dy_starbox','later']],
    [2,['布嚕世界','小屋與旅行','s_wave','house']],
    [7,['BLUU AI','搜尋與規劃','s_think','ask']]
 ]);
 const zoneKeys=new Map();
 for(const [n,keys] of [
    [0,'diary h_mood'],[9,'remind h_habit projects free'],[11,'plants gardenBook gardenCare gardenAlbum'],
    [6,'h_dream mem memory last quick batch'],[8,'linenCare supplies storage storageBox storageRoom expires sizes handoff'],
    [12,'later resume wish'],[9,'settings']
 ])for(const k of keys.split(' '))zoneKeys.set(k,n);
 function centerOf(id){
    id=canonical(id);
    const group=folder(id);
    return zoneKeys.get(id)??([1,4,5].includes(group)?0:group)
 }
 const browse=()=>BluuSpace.get('browse')||(BluuSpace.get('desktop')||!BluuSpace.simpleDay()?'desk':'index');
 // The first 3.0 build exposed two names for each skin page.
 // Resolve old pinned keys on read only, including all six home profiles.
 const canonical=id=>id==='skinData'?'inci':id==='products'?'vanity':id;
 const folder=key=>{
   const id=canonical(key);
   if(window.BluuDesk?.section(id)!=null)return BluuDesk.section(id);
   if(['rest','nap','sleepClock','relax','night','h_sleep','h_relax','h_dream'].includes(id))return 1;
   if(['house','touch','pal','closet','collect','mem','travel','tripAI','wish','card','kit','camera','roomTools','game'].includes(id))return 2;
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
 ['diary','健康日記','book','go:health:timeline',0,'跨類別時間軸','s_book','紀錄'],
 ['house','布嚕小屋','paw','go:house',1,'家具、玩具、房間','s_sit','小屋'],
 ['touch','摸摸布嚕','heart','go:house:touch',1,'觸摸互動與動作','s_love','互動'],
 ['pal','我的布嚕','paw','palEdit',1,'外觀、毛色與個性','dy_pupbluu','外觀'],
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
  const opener=browse()==='desk'?'go:apps':'go:apps:tools';
  const stamp=id+':'+list.join(',')+':'+opener;
  if(target.childElementCount===5&&list.every((key,i)=>target.children[i].dataset.nav===key)){
   // Keep native focus, long presses and any active icon spring intact.
   if(target.dataset.view===stamp)return;
   target.dataset.view=stamp;
   const before=target.querySelector('[aria-current]'),after=target.children[list.indexOf(id)];
   if(before&&after&&before!==after&&BluuView.smooth()){
     // Equal slots. Let the current CSS rail determine the axis and
     // spacing. Reading offsets here would lay out the incoming page.
     after.style.setProperty('--le-slots',String(list.indexOf(before.dataset.nav)-list.indexOf(id)))
   }
   for(const b of target.children){
     if(b.dataset.nav==='apps'&&b.dataset.a!==opener)b.dataset.a=opener;
     if(b.dataset.nav===id)b.setAttribute('aria-current','page');
     else if(b.hasAttribute('aria-current'))b.removeAttribute('aria-current')
   }
   return
  }
  target.dataset.view=stamp;
  const hold=holdTarget(list);
  target.innerHTML=val(list.map(key=>{
   const [n,i,r,s]=routes[key],act=key==='apps'?opener:'go:'+(r||key)+(s?':'+s:'');
   return h`<button data-nav="${key}" data-a="${act}"${K.attr('aria-current',id===key?'page':null)}${key===hold?h` data-quick-add title="長按快速紀錄" aria-description="長按開啟快速紀錄" aria-keyshortcuts="Control+Shift+L Meta+Shift+L"`:''}>${BluuView.tabIcon(key,i)}<span>${classic&&key==='house'?'小屋':n}</span></button>`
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
   library:'生活庫 生活時間軸 八種記憶',
   game:'小遊戲 玩耍 益智 翻翻好朋友 記憶配對 拼拼小屋 拼图 游戏 玩具箱 認識蔬果 日文 英文 韓文 猜一猜 game match pairs puzzle',
   h_med:'藥房 吃藥 藥盒 服藥 用藥提醒 用藥紀錄 藥物',
   h_water:'喝水 水杯 飲水紀錄 飲品',h_mood:'心情花園 情緒日記 心情日記 心情打卡',
   h_period:'經期 生理週期 月經 月汐日曆',h_vital:'量體溫 血壓 心跳 測量',
   h_sleep:'睡眠日誌 昨晚睡眠 睡眠紀錄 睡眠時間',rest:'白噪音 晚安模式 睡眠音景 冥想 雨聲',
   night:'朗讀 語音設定 鬧鐘',h_dream:'夢話 做夢',nap:'小憩 午休',
   h_visit:'就醫紀錄 看醫生 看診 回診 看病',h_skin:'肌膚日記 護膚日誌',h_symptom:'不舒服 身體感受',
   h_oral:'刷牙紀錄',dentist:'刷牙計時',linenCare:'換床單 洗床單 換被套 枕套 寢具',
   diary:'健康日誌 健康時間軸 今日紀錄 統一時間軸',weekly:'生活報告 健康週報',
   vanity:'護膚品 保養品與使用紀錄 購買 3D梳妝台 化妝品',inci:'保養品 成分標示',
   skinPlan:'晨間護理 晚間護理 護膚計畫 護膚方案 保養步驟',
   supplies:'用品庫 補貨 回購',dossierClinic:'醫生 電話 醫院 診所 通訊錄',
   move:'瑜伽 伸展 運動課程 舒展 健身 舞蹈',walk:'步數 遛狗 計步',activity:'運動紀錄',
   kitchen:'吃什麼 餐桌',shop:'購物清單 缺料 買菜',table:'每日菜單 餐單安排 每週餐單',
   food:'食材百科 全球食材圖鑑',pantry:'冷藏 冷凍 食材效期',theater:'3D料理 3D做飯 中華料理',
   pal:'比熊 狗狗 柴犬 馬爾濟斯 性格 毛色 小狗 個性 活潑 幽默 安靜 吐槽',closet:'更衣 服裝 換衣服',collect:'收藏冊',roomTools:'房間互動',mem:'相簿',
   travel:'行李清單 行程規劃 機票 住宿 交通 旅行計畫 旅行工具箱 旅行帳本',tripAI:'AI排行程 AI行程 旅行規劃',
   inbox:'匯入 照片 截圖 收件匣',plain:'白話理解 商品標籤 說明書 生活資訊解析 帳單解讀',plants:'花園 陽台 植物圖鑑 植物照護 澆水 花草',later:'收藏空間 店家 技能 願望 後來收藏 稍後看 智慧收藏 收藏庫',
   colors:'顏色日記',resume:'接續 進度接續 繼續上次的料理',memory:'上次換床單 生活記憶搜尋',
   dossierEmergency:'緊急資訊卡 緊急聯絡卡 醫療資訊卡',templates:'自訂生活清單 我的範本 待辦模板 家務範本 出門範本',
   outdoor:'出門檢查 出門準備 隨身清單',lifeTags:'NFC生活標籤 感應卡 房間標籤 植物標籤 QR碼 掃描標籤',
   progress:'中斷管理 續續 追劇 集數 閱讀進度',documents:'文件到期助手 合約 證件 保存期限',
   handoff:'家庭交接 生活交接 交接手冊',appliances:'智慧家庭 智慧家電 情境',
   subscription:'自動扣款 訂閱管理 定期付款 續費',returns:'退換貨助手 退貨 售後',
   free:'空閒時間助手 我有15分鐘',projects:'任務清單',batch:'批量新增',quick:'快速新增 補登',
   storage:'收納 遺失物品 找東西 物品資料庫 物品定位',settings:'個人中心 低耗電 字體 隱私 主題 資料備份',
   ask:'聊天 布嚕AI',remind:'生活提醒 推播 通知管理',historyAI:'撤銷 復原'
 };
 const synonyms=o=>[o.short,window.BluuDesk?.label(o.id),groups[folder(o.id)],areas.get(centerOf(o.id))?.[0],o.hint,words[o.id]].filter(Boolean).join(' ');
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
 const icons=arr=>h`<div class="apIcons">${arr.map(o=>h`<button data-a="${o.act}">${art(o)}<span>${o.n}</span></button>`)}</div>`;
 const show=()=>order.filter(k=>!hidden(k));
 const healthBands=[
   ['健康日常','health diary h_water h_med h_period h_mood h_symptom h_vital h_gut h_environment modes'],
   ['睡眠與放鬆','rest h_sleep sleepClock nap relax h_relax night'],
   ['就醫與檔案','h_visit dossier dossierClinic dossierEmergency dossierLab dossierBill packCheck clinicWords device stats safe'],
   ['日常照護','daily skin vanity skinPlan inci h_skin washCare dentist h_oral eyeCare h_eyes myRitual'],
   ['日常活動','move walk activity moveAI surprise gear']
 ];
 const bands={
   0:healthBands,
   9:[['日程與待辦','agenda lists templates remind h_habit deadline projects'],['學習與休息','study free progress waiting']],
   8:[['家務','chores outdoor outfits pets handoff linenCare'],['物品與文件','storage storageRoom storageBox sizes appliances lifeTags supplies documents expires']],
   2:[['小屋與角色','house touch pal closet collect roomTools game'],['旅行工具','travel tripAI kit trWords card']],
   3:[['今天吃什麼','kitchen recipes pantry food table chef shop'],['料理與手帳','theater counter drink bake cookTimer photo mealbook ledger classes ktools imports']],
   7:[['生活助理','ask find plain inbox dayLens'],['自動化與授權','autoLife flows historyAI chizu']]
 };
 function shelves(i,rows,overview){
    if(!bands[i]||overview)return icons(rows);
    const rest=new Map(rows.map(o=>[o.id,o]));
    const parts=bands[i].map(([n,keys])=>{
       const list=keys.split(' ').map(k=>{const o=rest.get(k);rest.delete(k);return o}).filter(Boolean);
       return [n,list]
    }).filter(([,list])=>list.length);
    if(rest.size)parts.push(['其他工具',[...rest.values()]]);
    if(parts.length<2)return icons(rows);
    if(i===0)return h`<div class="leShelves leFolders">${parts.map(([n,list],j)=>h`<details data-folder="${j}"${j===0?h` open`:''}>
       <summary><b>${n}</b><span aria-hidden="true">${list.slice(0,3).map(art)}</span>${ic('vCaret')}</summary>
       ${icons(list)}</details>`)}</div>`;
    return h`<div class="leShelves">${parts.map(([n,list])=>h`<div><h3>${n}</h3>${icons(list)}</div>`)}</div>`
 }
 function directory(){
    const bins=new Map();
    for(const item of activeList()){
       const key=centerOf(item.id);
       if(!bins.has(key))bins.set(key,[]);
       bins.get(key).push(item)
    }
    return bins
 }
 function menu(){
   const bins=directory(),ids=[...areas.keys()].filter(k=>bins.has(k));
   const wanted=UI.arg!==''?Number(UI.arg):null;
   const selected=wanted===-1||ids.includes(wanted)?wanted:null;
   if(selected===null){
     const recent=BluuSpace.soon().filter(launchable).map(k=>data.get(k));
     return h`<div class="leAreas" role="group" aria-label="生活分類">
       ${ids.map(i=>{
          const [name,note,pic,main]=areas.get(i),cover=data.get(main);
          return h`<button data-a="apGroup:${i}" data-center="${i}">
             ${DB.pref('appIcon','clay')==='clay'||!cover?img(pic):art(cover)}
             <span>${name}<small>${note}</small></span>${ic('right')}</button>`
       })}</div>
       <div class="centerFoot">${btn('apGroup:-1','全部工具','s sm','apps')}${btn('dsControl','控制中心','g sm','tune')}</div>
       ${recent.length?h`<section class="apGroup">${head2('最近使用','spaceClearRecent','清除')}${icons(recent)}</section>`:''}`
   }
   return h`<nav class="leCenters" aria-label="切換中心">
     ${btn('apIndex','總覽','s sm','left')}<div class="centerTabs apCategory">
     ${ids.map(i=>chip('apGroup:'+i,areas.get(i)[0],selected===i))}${chip('apGroup:-1','全部',selected===-1)}</div></nav>
     ${(selected===-1?ids:[selected]).map(i=>{
       const [n,,photo,k]=areas.get(i),rows=bins.get(i);
       const title=selected!==-1&&DB.pref('appIcon','clay')==='clay'?h`<span class="leEmblem">${img(photo)}${n}</span>`:n;
       const primary=rows.find(o=>o.id===k);
       return h`<section class="apGroup spaceSection">${head2(title,primary?.act,'開啟')}${shelves(i,rows,selected===-1)}</section>`
     })}`
 }
 function centerActive(){
    const chip=$('.centerTabs [aria-pressed=true]');
    const folders=UI.positions.get(UI.spot)?.folders;
    if(folders&&UI.arg==='0')for(const d of document.querySelectorAll('.leFolders details'))d.open=folders.includes(d.dataset.folder);
    if(chip){
       const rail=chip.parentElement;
       if(rail.scrollWidth>rail.clientWidth)rail.scrollLeft+=chip.getBoundingClientRect().left-rail.getBoundingClientRect().left-(rail.clientWidth-chip.offsetWidth)/2
    }
 }
 function panel(query=''){
  const q=query.trim().toLowerCase().normalize('NFKC');
  if(!q)return menu();
  const items=findTools(q);
  if(!items.length)return K.empty('search','找不到工具','可以改查紀錄','apGlobal','查紀錄');
  return h`<section class="apGroup">${head2('找到 '+items.length+' 項','apClear','清除')}${icons(items)}</section>`
 }
 PAGES['apps-tools']=()=>h`<div class="apPage lePage">
  ${title2('LIFE','生活',h`<div class="spaceBtns">${btn('leBrowse:desk','桌面','sm s','apps')}${icoBtn('quick','plus','快速紀錄')}${icoBtn('spaceModules','tune','管理工具')}</div>`)}
  <div class="apFind">${ic('search')}<input type="search" maxlength="88" placeholder="搜尋生活工具" aria-label="搜尋工具" data-i="apSearch" autocomplete="off">${btn('apGlobal','查紀錄','s sm')}</div>
  <div id="apResults" aria-live="polite">${panel()}</div></div>`;
 ACTS.apSearch=q=>{
   const results=$('#apResults');
   if(!results)return;
   results.innerHTML=val(panel(q));if(!q.trim())centerActive()
 };
 ACTS.leBrowse=view=>{
   if(!['desk','index'].includes(view))return;
   BluuSpace.set('browse',view);UI.go('apps',view==='desk'?'':'tools')
 };
 ACTS.apIndex=()=>{
   const id=String(Number(UI.arg));
   const origin=()=>$('.leAreas [data-center="'+id+'"]');
   BluuView.lift($('.leEmblem img'),()=>origin()?.querySelector('img'),()=>UI.go('apps','tools','',{keep:true,quiet:true}));
   origin()?.focus({preventScroll:true})
 };
 ACTS.apGroup=id=>{
   if(UI.tab!=='apps'||UI.sub!=='tools'||id!=='-1'&&!areas.has(+id))return;
   BluuView.lift($('.leAreas [data-center="'+Number(id)+'"]>img'),()=>$('.leEmblem img'),
     ()=>UI.go('apps','tools',String(+id),{top:true,quiet:true}));
   $('.centerTabs [aria-pressed=true]')?.focus({preventScroll:true})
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
  ${BluuSpace.mode()==='life'?sw('dayCover',BluuSpace.simpleDay(),'精簡首頁','保留自訂捷徑與排列'):''}
  ${jump('dySchedule','time','時段與作息')}${jump('dsManage','apps','管理應用')}${jump('spaceTracking','check','選擇今日事項')}
  ${jump('apIsland','apps','自訂快捷應用','選擇首頁常用工具')}
  ${jump('apNavigation','layers','五項導覽',bar().map(x=>routes[x][0]).join('、'))}
  ${jump('editHome','tune','排列首頁卡片')}
  ${allowed('lifeTags')?jump('hmToolTags','hmTag','快捷標籤','掃描 QR 或感應 NFC'):''}
  ${head2('工具圖示')}<div class="chips">${[['clay','布嚕黏土'],['line','細線'],['tiny','迷你方塊']].map(([k,n])=>chip('apIcon:'+k,n,DB.pref('appIcon','clay')===k))}</div>`});
 ACTS.apIcon=k=>{DB.setPref('appIcon',k);UI.render();Sheet.refresh()};
 // The picker edits a draft. A replacement never displaces a pinned
 // tool until the user chooses a slot and applies the new arrangement.
 const candidate=(key,id)=>key==='nav'?Object.hasOwn(routes,id)&&!hidden(belongs(id)):launchable(id);
 function customize(key,pin,peek=false){
   const nav=key==='nav',picks=[...(nav?bar():shortcuts())],n=nav?5:8;
   peek=!!(peek&&!nav&&pin&&picks.includes(pin)&&candidate(key,pin));
   const o={title:peek?'快捷操作':nav?'五項導覽':'快捷應用',key,picks,n,picker:true,peek,launchFrom:peek?pin:null,
     nav,q:'',group:-1,limit:12,index:-1,replace:'',
     body:()=>o.peek?peekTools(o):h`<div class="vwPick">
       ${nav?h`<div class="vwPresets">${Object.entries({life:'生活',health:'健康',classic:'運動與廚房'}).map(([k,v])=>btn('apPreset:'+k,v,'sm s'))}</div>`:''}
       <div class="vwTray">${tray(o)}</div>
       ${nav?'':h`<label class="vwFind">${ic('search')}<input id="vwPickSearch" type="search" autocomplete="off" enterkeyhint="search" maxlength="64" placeholder="搜尋工具或用途" aria-label="搜尋工具或用途" value="${o.q}"/>
         <button type="button" data-a="vwPickClear" aria-label="清除搜尋" ${o.q?'':new Raw('hidden')}>${ic('x')}</button></label>
         <div class="vwPickGroups" role="group" aria-label="工具分類">
          ${[-1,...show()].map(g=>chip('vwPickGroup:'+g,g===-1?'全部':groups[g],o.group===g))}
         </div>`}
       <div class="vwPickList">${choices(o)}</div>
     </div>`,
     after:m=>!o.peek&&wirePicker(o,m),
     foot:()=>o.peek?btn('brArrange','編輯首頁應用','wide s','edit'):h`${nav?btn('close','取消','s'):btn('apPreset:reset','重設','s')}${btn('apSave','套用','wide','check')}`};
   if(!nav&&pin&&candidate(key,pin)){
     if(picks.includes(pin))o.index=picks.indexOf(pin);
     else if(picks.length<n){picks.push(pin);o.index=picks.length-1}
     else o.replace=pin
   }
   Sheet.open(o)
 }
 const peekTools=o=>{
   const i=o.index;
   return h`<section class="brPopup">
      ${BluuBreeze.shortcuts(o.launchFrom,true)}
      ${btn('dsPinWidget:'+o.launchFrom,'設為小組件','s sm','layers')}
      <div class="brArrange">
        <button data-a="apShift:${i}:-1"${K.attr('disabled',i===0)}>${ic('left')}前移</button>
        <span>${i+1} / ${o.picks.length}</span>
        <button data-a="apShift:${i}:1"${K.attr('disabled',i===o.picks.length-1)}>後移${ic('right')}</button>
        <button data-a="apShift:${i}:x"${K.attr('disabled',o.picks.length===1)}>${ic('minus')}移除</button>
      </div>
   </section>`
 };
 const nameOf=(o,k)=>o.nav?routes[k][0]:data.get(k)?.n||'';
 const imageOf=(o,k)=>o.nav?BluuView.tabIcon(k,routes[k][1]):art(data.get(k));
 const tray=o=>{
   const {index:i,picks,nav,replace}=o,selected=picks[i];
   const row=(a,icon,n,off=false)=>h`<button class="ico" data-a="${a}" title="${n}" aria-label="${n}" ${off?new Raw('disabled'):''}>${ic(icon)}</button>`;
   return h`<div class="vwCount"><b>${nav?'導覽順序':'首頁預覽'}</b>
      <span role="status">${replace?'點選要替換的位置':selected?'已選擇 '+nameOf(o,selected):'拖曳排序，點選可更換'}</span>
      <strong>${picks.length} / ${o.n}</strong></div>
    <div role="group" aria-label="已選工具" class="vwSlotsGrid ${nav?'vwFive':''}">
     ${picks.map((k,j)=>h`<button class="apSlot" data-pos="${j}" data-a="vwPickSlot:${j}" aria-pressed="${i===j}" aria-label="${j+1} ${nameOf(o,k)}" title="${nameOf(o,k)}">
       ${imageOf(o,k)}<span>${nav?nameOf(o,k):BluuDesk.label(k)}</span></button>`)}
     ${Array.from({length:o.n-picks.length},()=>h`<i aria-hidden="true">${ic('plus')}</i>`)}
    </div>
    <div class="vwPickOps">
     ${replace?h`${imageOf(o,replace)}<strong>換入${nameOf(o,replace)}</strong>${btn('vwPickSlot:-1','取消替換','s sm')}`:
       selected?h`<strong>${nameOf(o,selected)}</strong>
         ${row('apShift:'+i+':-1','left','前移',i===0)}${row('apShift:'+i+':1','right','後移',i===picks.length-1)}
         ${btn('apShift:'+i+':x','移除','s sm','x')}${row('vwPickSlot:-1','check','結束選取')}`:
       nav&&picks.length?h`${ic('time')}長按「${routes[holdTarget(picks)][0]}」可快速紀錄`:picks.length===o.n?'下方選工具，再點位置替換':'點選下方工具加入'}
    </div>`
 };
 const choices=o=>{
   const list=o.nav?Object.keys(routes):o.q.trim()?findTools(o.q.trim()).map(x=>x.id):[...data.keys()];
   const ids=list.filter(k=>candidate(o.key,k)&&!o.picks.includes(k)&&(o.group<0||folder(k)===o.group));
   return h`<div class="vwPickOptions">${ids.slice(0,o.limit).map(k=>h`<button data-a="apAdd:${k}" title="${nameOf(o,k)}" aria-pressed="${o.replace===k}">
        ${imageOf(o,k)}<span>${nameOf(o,k)}</span>${ic(o.index!==-1||o.picks.length===o.n?'right':'plus')}
      </button>`)}</div>
     ${ids.length>o.limit?btn('vwPickMore','顯示更多 · '+(ids.length-o.limit),'s wide sm','vCaret'):ids.length?'':h`<div class="vwNoTools" role="status">${K.quiet('沒有其他符合的工具')}${o.group>=0||o.q?btn('vwPickClear','清除篩選','s sm'):''}</div>`}`
 };
 const picker=()=>Sheet.top()?.picker?Sheet.top():null;
 const showOptions=(o)=>{
   const root=$('#modal .vwPickList');if(!root||o!==picker())return;
   root.innerHTML=val(choices(o));
   const clear=$('#modal [data-a=vwPickClear]');if(clear)clear.hidden=!o.q
 };
 function redraw(o,focus=''){
   if(o!==picker())return;
   if(o.peek){
     Object.assign(o,{title:'快捷應用',peek:false,launchFrom:null,sc:0});
     Sheet.refresh();
     $('#modal '+(focus||'[data-pos="'+Math.max(0,o.index)+'"]'))?.focus({preventScroll:true});
     return
   }
   const prev=Sheet.bookmark(),b=$('#modal .body');
   $('.vwTray',b).innerHTML=val(tray(o));
   showOptions(o);
   if(focus&&$(focus,b))$(focus,b).focus({preventScroll:true});
   else if(!b.contains(document.activeElement)&&prev)Sheet.restore($('#modal .panel'),prev);
   b.scrollTop=0
 }
 function swapPick(o,from,to){
   if(!o.picks[from]||!o.picks[to])return;
   o.picks.splice(to,0,o.picks.splice(from,1)[0]);o.index=to;o.replace='';
   redraw(o,'[data-pos="'+to+'"]')
 }
 function wirePicker(o,m){
    const el=$('.vwPick',m),field=$('#vwPickSearch',m);
    field?.addEventListener('input',()=>{
      if(picker()!==o)return;
      o.q=field.value;o.limit=12;showOptions(o)
    });
    field?.addEventListener('keydown',e=>{
      if(e.key!=='Enter'||e.isComposing)return;
      e.preventDefault();$('.vwPickOptions button',el)?.focus()
    });
    let drag,block=false;
    const cancel=()=>{
      if(!drag)return;
      drag.item.classList.remove('vwDragging');
      drag.over?.classList.remove('vwTarget');drag=null
    };
    el.addEventListener('pointerdown',e=>{
      block=false;
      const item=e.target.closest('[data-pos]');
      if(!item||!e.isPrimary||e.button!==0||o.replace)return;
      drag={item,id:e.pointerId,x:e.clientX,y:e.clientY};
      item.setPointerCapture?.(e.pointerId)
    });
    el.addEventListener('pointermove',e=>{
      if(!drag||drag.id!==e.pointerId)return;
      if(!block&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<7)return;
      block=true;drag.item.classList.add('vwDragging');
      drag.over?.classList.remove('vwTarget');
      const to=document.elementFromPoint(e.clientX,e.clientY)?.closest('.vwSlotsGrid [data-pos]');
      drag.over=to&&to!==drag.item&&el.contains(to)?to:null;
      drag.over?.classList.add('vwTarget')
    });
    el.addEventListener('pointerup',e=>{
      if(!drag||e.pointerId!==drag.id)return;
      const {item,over}=drag;cancel();
      if(over)swapPick(o,+item.dataset.pos,+over.dataset.pos)
    });
    for(const name of ['lostpointercapture','pointercancel'])el.addEventListener(name,cancel);
    el.addEventListener('dragstart',e=>e.preventDefault());
    el.addEventListener('click',e=>{
      if(!block||!e.detail)return;
      block=false;e.stopImmediatePropagation();e.preventDefault()
    },true);
    el.addEventListener('keydown',e=>{
      const item=e.target.closest('[data-pos]');if(!item)return;
      const cols=o.nav?5:4;
      const delta={ArrowLeft:-1,ArrowRight:1,ArrowDown:cols,ArrowUp:-cols}[e.key];
      if(!delta)return;
      const a=+item.dataset.pos,b=a+delta;
      e.preventDefault();if(!o.picks[b])return;
      if(e.altKey||e.shiftKey)swapPick(o,a,b);
      else $('[data-pos="'+b+'"]',el).focus()
    })
 }
 ACTS.brArrange=()=>{const o=picker();if(o?.peek)redraw(o)};
 ACTS.brCorner=k=>{if(!Sheet.top()&&UI.tab==='home'&&shortcuts().includes(k))customize('island',k,true)};
 ACTS.apIsland=k=>customize('island',typeof k==='string'?k:'');
 ACTS.apNavigation=()=>customize('nav');
 ACTS.vwPickGroup=g=>{
   const o=picker();if(!o||o.nav)return;
   o.group=+g;o.limit=12;
   for(const b of $$('.vwPickGroups button'))b.setAttribute('aria-pressed',String(b.dataset.a==='vwPickGroup:'+g));
   showOptions(o)
 };
 ACTS.vwPickMore=()=>{
   const o=picker();if(!o)return;
   const n=o.limit;o.limit+=24;showOptions(o);
   $$('.vwPickOptions button')[n]?.focus({preventScroll:true})
 };
 ACTS.vwPickClear=()=>{
   const o=picker();if(!o||o.nav)return;
   const field=$('#vwPickSearch');field.value=o.q='';ACTS.vwPickGroup(-1);field.focus({preventScroll:true})
 };
 ACTS.apPreset=k=>{
   const o=picker();if(!o)return;
   if(o.nav?!Object.hasOwn(presets,k):k!=='reset')return;
   o.picks=[...(o.nav?bar(presets[k]):BluuSpace.def('island').filter(launchable))];
   Object.assign(o,{index:-1,replace:'',q:'',limit:12,group:-1});
   Sheet.refresh();$('#modal .body').scrollTop=0
 };
 ACTS.vwPickSlot=p=>{
   const o=picker();if(!o)return;
   const i=+p;
   if(i>=0&&!o.picks[i])return;
   if(o.replace&&i>=0){o.picks[i]=o.replace;o.index=-1}
   else o.index=i===o.index?-1:i;
   o.replace='';redraw(o,'[data-pos="'+(i>=0?i:0)+'"]')
 };
 ACTS.apAdd=k=>{
   const o=picker();if(!o||!candidate(o.key,k)||o.picks.includes(k))return;
   if(o.picks[o.index]){o.picks[o.index]=k;o.index=-1;o.replace=''}
   else if(o.picks.length>=o.n)o.replace=o.replace===k?'':k;
   else o.picks.push(k);
   redraw(o,'[data-pos="'+Math.max(0,o.picks.indexOf(k))+'"]')
 };
 ACTS.apSave=()=>{
   const o=picker();if(!o)return;
   const {key,picks,n,replace}=o;
   if(replace)return toast('請先選擇替換位置');
   if(o.nav&&picks.length!==5||picks.length<1||picks.length>n)return toast('請選擇'+(o.nav?'五個入口':'至少一個工具'));
   if(picks.some(k=>!candidate(key,k))||new Set(picks).size!==picks.length)return toast('工具已變更，請重新開啟');
   BluuSpace.set(o.nav?'nav2':'island',picks.slice());Sheet.closeAll(true);UI.render();toast('已更新')
 };
 ACTS.apShift=(i,t)=>{
   const o=picker();if(!o||!o.picks[+i])return;
   if(t==='x'){
     o.picks.splice(+i,1);o.index=-1;o.replace='';
     redraw(o,'[data-pos="'+Math.min(+i,o.picks.length-1)+'"]')
   }else swapPick(o,+i,clamp(+i+Number(t),0,o.picks.length-1))
 };
 const cards={travel:()=>{
  const p=T.list().find(x=>!x.archived&&x.end>=today());
  return h`${head2('旅行手帳','go:travel','我的旅行')}${p?jump('go:travel:book:'+p.id,'suitcase',p.name,p.start+' — '+p.end):jump(BluuJournal.aiAvailable()?'trNewAI':'trNew','plane',BluuJournal.aiAvailable()?'AI 安排行程':'開始一趟旅行','安排景點、行李與預算')}`
 }};
 const App={cards,routes,presets,groups,data,add,art,nav,bar,shortcutRow,shortcuts,activeList,currentTool,folder,centerOf,areaName:id=>areas.get(centerOf(id))?.[0]||'',hidden,allowed,centers,synonyms,description,findTools,
   mount(){if(UI.tab==='apps'&&UI.sub==='tools')centerActive()}};
 return App
})();

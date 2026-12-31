'use strict';
/* The desktop references the live tool registry. Only allowlisted IDs are
   stored, never a callable action, user-supplied URL or line of script. */
const BluuDesk=window.BluuDesk=(()=>{
 const A=BluuApps,K=BluuKit,S=BluuSpace;
 const {attr,quiet,form,input,check,row,group,select}=K;
 const byId=k=>A.data.get(k),ids=arr=>Array.isArray(arr)?[...new Set(arr.filter(k=>typeof k==='string'&&byId(k)))]:[];
 const sections=new Map();
 const register=(id,title,short,art,icon,area,more,act='go:days:'+id)=>{
   sections.set(id,area);A.add(id,title,icon,act,area,more,art.startsWith('_')?art.slice(1):'dy_'+art,short)
 };
 [
 ['agenda','生活日曆','日程','plan','cal',9,'行程、課表和排班'],
 ['wallet','生活帳本','記帳','money','wallet',10,'收支、分類與多帳本'],
 ['outfits','電子衣櫃','衣櫃','wardrobe','shirt',8,'衣物、穿搭與洗衣'],
 ['parcels','包裹物流','物流','parcel','hmBox',10,'配送、取件與訂單'],
 ['plants','植物花園','植物','plant','leaf',8,'植物和照護紀錄'],
 ['gardenBook','植物圖鑑','圖鑑','pilea','book',8,'選一盆適合的植物'],
 ['gardenCare','養護日誌','養護','mentha','leaf',8,'澆水、修剪與觀察'],
 ['gardenAlbum','成長相簿','相簿','polaroid','camera',8,'對照不同時期的照片'],
 ['pets','寵物照護','寵物','pet','paw',8,'照護、用品和聯絡資料'],
 ['shopping','生活購物','購物','shopping','pantryBag',10,'採購、比價與願望'],
 ['chores','家務中心','家務','chores','hmBox',8,'清潔日程與分工'],
 ['study','學習空間','學習','study','book',9,'專注、課表與進度'],
 ['documents','文件中心','文件','papers','paper',8,'掃描、分類與效期'],
 ['lists','待辦清單','清單','tasks','check',9,'待辦、子任務及提醒'],
 ['templates','清單範本','範本','checklist','check',9,'重用待辦、家務或出門清單','ltAll'],
 ['lifeTags','快捷標籤','標籤','tag','hmTag',8,'掃描 QR 或感應 NFC','hmToolTags'],
 ['outdoor','出門助手','出門','out','check',8,'出門前逐項檢查'],
 ['appliances','家電管理','家電','_hm_cable','home',8,'智慧家庭、房間、保固與維修'],
 ['progress','專案進度','進度','resume','time',9,'作品進度與下一步'],
 ['deadline','倒數日','倒數','alarm','time',9,'距離重要日期還有多久'],
 ['waiting','等待管理','等待','_hm_clock','time',9,'退款、送修和申請'],
 ['last','最後一次','上次','search','search',9,'上次是哪一天'],
 ['subscription','訂閱管理','訂閱','alarm','cal',10,'費用與下次續費日'],
 ['returns','退換貨','退款','_hm_carton','swap',10,'退貨期限與退款進度'],
 ['prices','商品比價','比價','_hf_bill','wallet',10,'比較相同規格的單價'],
 ['coupon','優惠券錢包','票券','_hf_card','wallet',10,'折扣、會員點數與效期'],
 ['gift','送禮助手','送禮','_hm_bear','heart',10,'心意、對象與送禮紀錄'],
 ['accounts','資產錢包','錢包','_hm_wallet','wallet',10,'手動管理帳戶與餘額'],
 ['shares','多人分帳','分帳','_hf_family','wallet',10,'分攤、代墊和結清'],
 ['trWords','即時翻譯','翻譯','translate','globe',2,'常用旅行語、文字和語音','trTranslate'],
 ['dayLens','萬物相機','相機','camera','camera',7,'相片辨識、條碼與文件','dyLens'],
 ['autoLife','生活自動化','自動化','rules','tune',7,'簡報、提醒與回顧','go:rules'],
 ['library','日記','日記','memory','book',6,'生活時間軸與回憶','go:library'],
 ['game','布嚕玩具箱','玩具箱','playbox','paw',2,'接球、翻牌配對、拼圖和食材猜題','playbox'],
 ['dsTools','更多應用','更多','more','apps',6,'所有已啟用的工具','go:apps:tools']
 ].forEach(v=>register(...v));
 const labels={rest:'睡眠',kitchen:'廚房',skin:'護膚',move:'活動',travel:'旅行',storage:'收納',scrap:'手帳',later:'收藏',memory:'記憶',free:'空閒',ask:'布嚕 AI',plain:'原來',handoff:'接接',resume:'續續',projects:'辦辦',colors:'色日',remind:'提醒'};
 const pics={health:'health',rest:'night',kitchen:'kitchen',skin:'skin',move:'move',travel:'travel',storage:'box',scrap:'journal',later:'later',memory:'memory',free:'free',plain:'explain',handoff:'pass',resume:'resume',projects:'tasks',colors:'color',find:'search',remind:'alarm'};
 for(const [k,v]of Object.entries(pics))if(byId(k))byId(k).picture='dy_'+v;
 const label=id=>Object.hasOwn(labels,id)?labels[id]:byId(id)?.short||byId(id)?.n||'';
 const grid='health kitchen agenda wallet outfits travel parcels lists plants pets shopping chores rest move skin storage scrap later memory study free documents trWords dsTools outdoor supplies progress deadline subscription prices autoLife'.split(' ');
 const dock=['dayLens','quick','ask','remind'];
 const skins={sky:'晴空',garden:'小花園',dusk:'暮色',peach:'奶油',plain:'簡約'};
 const modes={
   health:'health rest h_med h_period h_symptom h_vital h_water skin routine daily dossier stats h_mood move',
   student:'agenda lists study progress deadline waiting projects later resume trWords free scrap',
   family:'chores plants pets storage supplies shop kitchen outdoor appliances shopping handoff parcels',
   kitchen:'kitchen pantry recipes shop table counter drink bake theater cookTimer food mealbook',
   trip:'travel tripAI kit trWords card wish outdoor deadline dossierClinic outfits diary wallet',
   work:'agenda study progress lists waiting deadline documents later handoff resume chizu plain',
   pet:'house touch closet collect mem game dayLens travel rest colors',
   simple:'find quick ask dsTools',
   night:'rest h_sleep h_dream h_relax night nap relax sleepClock'
 };
 const needsPlants=id=>['gardenBook','gardenCare','gardenAlbum'].includes(id);
 const enabled=id=>!['dsTools','apps','settings','find','quick'].includes(id)?!stopped().includes(id)&&(!needsPlants(id)||!stopped().includes('plants')):true;
 const stopped=()=>{const a=DB.pref('spacePaused');return Array.isArray(a)?a:[]};
 const first=()=>['life','own'].includes(S.mode())?grid:[...(modes[S.mode()]||'').split(' '),'dsTools'];
 const cleanTitle=v=>typeof v==='string'?v.trim().slice(0,20):'';
 function config(stored=S.get('desktop')){
   const raw=stored&&typeof stored==='object'&&!Array.isArray(stored)?stored:{};
   const bar=ids(Array.isArray(raw.dock)?raw.dock:dock).slice(0,4);
   const taken=new Set(bar),folders=new Map();
   const layout=Array.isArray(raw.order)?raw.order:first();
   const order=[];
   for(const entry of layout){
     if(typeof entry==='string'&&byId(entry)&&!taken.has(entry)){order.push(entry);taken.add(entry)}
     else if(entry&&typeof entry==='object'&&typeof entry.id==='string'&&/^f_[a-z0-9]{4,32}$/.test(entry.id)&&!folders.has(entry.id)){
       const items=ids(entry.items).filter(k=>!taken.has(k));
       if(!items.length)continue;
       for(const k of items)taken.add(k);
       folders.set(entry.id,{id:entry.id,title:cleanTitle(entry.title)||'資料夾',items});order.push(entry.id)
     }
   }
   return {order,bar,folders,taken,wall:Object.hasOwn(skins,raw.wall)?raw.wall:'sky',photo:K.isPhoto(raw.photo)?raw.photo:'',
     widgets:raw.widgets!==false,pair:tilePair(raw.pair),groups:groupsOf(raw.groups),clear:raw.clear!==false}
 }
 const shown=k=>A.allowed(k);
 const onDesk=(cfg,k)=>cfg.folders.has(k)?cfg.folders.get(k).items.some(shown):shown(k);
 const visible=cfg=>cfg.order.filter(k=>onDesk(cfg,k));
 const state={page:0,edit:false,mode:'',q:'',layout:null};
 const capacity=()=>matchMedia('(min-width: 820px)').matches?18:12;
 function save(cfg,focus=''){
   const value={dock:cfg.bar,order:cfg.order.map(k=>cfg.folders.get(k)||k),wall:cfg.wall,photo:cfg.photo,widgets:cfg.widgets,pair:tilePair(cfg.pair),groups:groupsOf(cfg.groups),clear:cfg.clear};
   const key=S.keyOf('desktop');
   if(!DB.commit([['pref/'+key,{id:key,v:value}]])){toast('沒有儲存，請檢查空間');return false}
   if(focus)state.page=Math.max(0,Math.floor(visible(cfg).indexOf(focus)/capacity()));
   return true
 }
 function remove(c,k){
   const filter=arr=>arr.filter(x=>x!==k);
   c.bar=filter(c.bar);c.order=filter(c.order);
   for(const [id,folder]of c.folders){
    folder.items=filter(folder.items);
    if(!folder.items.length){c.folders.delete(id);c.order=c.order.filter(i=>i!==id)}
   }
 }
 function move(k,t,op,c=config()){
   if(k===t||(!byId(k)&&!c.folders.has(k)))return;
   const at=c.order.indexOf(k),to=c.order.indexOf(t);
   if(op==='merge'&&(at<0&&c.bar.indexOf(k)<0||to<0||c.folders.has(k)))return;
   let focus=k;
   if(op==='page'){
     // Compute the requested page after taking out the source tile.
     // Hidden and paused apps stay in the layout, but take no visual slot.
     const page=+t,order=visible(c),per=capacity();
     if(!Number.isInteger(page)||page<0||page*per>=order.length||!order.includes(k)&&!c.bar.includes(k))return;
     const rest=order.filter(id=>id!==k);
     const dest=rest[page*per];
     c.bar=c.bar.filter(id=>id!==k);c.order=c.order.filter(id=>id!==k);
     c.order.splice(dest?c.order.indexOf(dest):c.order.length,0,k)
   }else if(op==='split'){
     const f=c.folders.get(k);if(!f)return;
     c.order.splice(at,1,...f.items);c.folders.delete(k);focus=f.items[0]
   }else if(op==='shift'){
     const list=at>=0?c.order:c.bar,active=at>=0?visible(c):c.bar.filter(shown);
     const ix=active.indexOf(k),final=list.indexOf(active[ix+Number(t)]);
     if(ix<0||final<0||![-1,1].includes(Number(t)))return;
     list.splice(list.indexOf(k),1);list.splice(final,0,k)
   }else if(op==='swap'){
     const ix=c.bar.indexOf(t),jx=c.bar.indexOf(k);
     if(ix<0||c.folders.has(k)||jx<0&&at<0)return;
     c.bar[ix]=k;
     if(jx>=0)c.bar[jx]=t;else c.order[at]=t
   }else{
     if(['before','after'].includes(op)&&to<0)return;
     if(op==='dock'&&(c.folders.has(k)||c.bar.length>=4))return toast('常用列最多四項');
     if(op==='into'&&!c.folders.has(t))return;
     remove(c,k);
     const target=c.order.indexOf(t);
     if(op==='merge'||op==='into'){
       if(c.folders.has(t)){c.folders.get(t).items.push(k);focus=t}
       else{
         const id=uid('f_');
         c.folders.set(id,{id,items:[t,k],title:'我的資料夾'});
         c.order.splice(target,1,id);focus=id
       }
     }else if(op==='after'||op==='before')c.order.splice(target+(op==='after'?1:0),0,k);
     else if(op==='dock')c.bar.push(k);
     else if(op==='hide')focus='';
     else if(op==='add')c.order.push(k);
     else return
   }
   return save(c,focus)
 }
 const icon=k=>A.art(byId(k));
 const app=(k,edit=false,inFolder=false)=>{
   const item=byId(k);if(!item)return '';
   const name=label(k);
   return h`<button class="dsApp" data-key="${k}" data-a="${edit?'dsPick:'+k:item.act}" aria-label="${edit?'調整'+item.n:item.n}"${attr('draggable',false)} title="${item.n}"${UI.tab==='home'?new Raw(' aria-description="長按看快捷操作或調整位置" aria-haspopup="dialog"'):''}>
     <span class="dsArt">${icon(k)}</span><span>${name}</span>${edit?ic('more'):''}</button>`
 };
 const lensButton=()=>A.allowed('dayLens')?h`<button class="ico lensButton" type="button" aria-label="萬物相機" data-a="dyLens">${ic('camera')}</button>`:'';
 // Two by two for the new start page. Custom pins still refer to live
 // tools, so a hidden module can never be launched from a stale card.
 const painted={
   agenda:['今日安排','日程與待辦','today','dyBrief'],
   kitchen:['小廚房','今天吃什麼','stew'],
   diary:['健康日記','近期紀錄','heartbook'],
   later:['我的收藏','生活靈感','starbox']
 };
 // Pin captions describe the action. The directory keeps each full hint.
 const captions={
   move:'探索課程',rest:'睡眠與音景',travel:'行程與行李',tripAI:'規劃旅程',apps:'搜尋工具',
   photo:'拍下美食',ask:'查詢與記錄',health:'健康工具',house:'佈置房間',touch:'互動與動作',
   pal:'外觀與個性',closet:'更換造型',collect:'造型與回憶',mem:'照片與貼紙',walk:'漫步探索',
   wish:'想去的地方',card:'旅行紀念',kit:'旅行工具',recipes:'找道料理',pantry:'庫存與效期',
   food:'風味圖鑑',table:'安排三餐',theater:'布嚕做菜',counter:'搭配食材',shop:'要買什麼',
   ledger:'餐飲支出',mealbook:'照片與心得',chizu:'選擇資料',weekly:'本週回顧',stats:'查詢與匯出',
   settings:'偏好與隱私',remind:'提醒與靜音',device:'匯入紀錄',h_water:'喝了什麼',h_med:'核對紀錄',
   h_sleep:'作息與感受',h_mood:'今天的感受',h_period:'生理週期',h_symptom:'記下不適',h_vital:'新增讀數',
   h_visit:'門診與預約',h_gut:'消化日誌',h_eyes:'螢幕與休息',h_oral:'刷牙與牙線',h_skin:'保養日誌',
   h_habit:'記錄日常',h_relax:'呼吸與音景',h_dream:'昨夜的夢',h_environment:'天氣與空氣',h_journal:'寫下心情',
   storage:'位置與借出',storageRoom:'按房間找',storageBox:'箱號與標籤',supplies:'庫存與回購',expires:'提醒與續約',
   sizes:'儲存尺寸',safe:'文件與照片',skin:'保養與相簿',vanity:'產品與效期',inci:'查詢成分',
   packCheck:'比對標示',dossier:'病歷與文件',dossierClinic:'查詢院所',dossierBill:'收據與理賠',
   dossierLab:'歷次數據',dossierEmergency:'聯絡與過敏',daily:'清潔與保養',dentist:'位置與紀錄',eyeCare:'眼鏡與檢查',
   washCare:'清潔與用品',linenCare:'床單與毛巾',myRitual:'早晚安排',clinicWords:'掛號與口譯',modes:'切換情境',
   quick:'新增與補記',find:'工具與紀錄',relax:'休息一下',sleepClock:'記下作息',nap:'設定時間',
   night:'試聽台詞',gear:'管理器材',moveAI:'安排活動',activity:'運動與散步',surprise:'探索活動',
   skinPlan:'早晚流程',chef:'用現有食材',classes:'跟著做菜',imports:'照片與文字',ktools:'設備清單',
   scrap:'照片與日記',colors:'今天的顏色',projects:'分步清單',handoff:'交代家務',resume:'回到進度',
   batch:'一次記多項',inbox:'照片與文件',plain:'整理重點',memory:'查詢過去',free:'找點事做',
   historyAI:'查看與復原',roomTools:'小屋捷徑',flows:'設定條件',drink:'調製步驟',bake:'製作糕點',cookTimer:'設定時間',
   wallet:'收支與分類',outfits:'穿搭與洗衣',parcels:'配送與取件',plants:'植物照護',gardenBook:'認識植物',
   gardenCare:'澆水與修剪',gardenAlbum:'比較照片',pets:'照護與用品',shopping:'採購與比價',chores:'清潔與分工',
   study:'課程與專注',documents:'分類與效期',lists:'安排任務',templates:'套用清單',lifeTags:'掃描與設定',
   outdoor:'出門前核對',appliances:'保固與維修',progress:'接續工作',deadline:'重要日子',waiting:'申請與送修',
   last:'上次是哪天',subscription:'費用與續訂',returns:'期限與退款',prices:'比較單價',coupon:'點數與效期',
   gift:'對象與心意',accounts:'帳戶與餘額',shares:'代墊與結清',trWords:'文字與語音',dayLens:'照片與條碼',
   autoLife:'簡報與提醒',library:'生活回憶',game:'玩個遊戲',dsTools:'搜尋工具'
 };
 const badge=k=>{
    if(!k||!Object.hasOwn(painted,k)||!S.simpleDay()||DB.pref('appIcon','clay')!=='clay')return '';
    return img('dy_'+painted[k][2],'','leBadge')
 };
 function homeCell(k){
    const item=byId(k);
    const [name,tip,art,act]=painted[k]||[k==='safe'?'資料保險庫':item.n,captions[k]||label(k)];
    const calendar=k==='agenda'&&!S.privateView()&&A.allowed('agenda');
    const count=calendar?BluuDay.planned().length:0;
    const subtitle=count?(count>99?'99+':count)+' 項安排':calendar&&BluuDay.onDay().length?'今天已完成':tip;
    const icon=art&&DB.pref('appIcon','clay')==='clay'?img('dy_'+art):A.art(item);
    return h`<button class="leTile" type="button" data-key="${k}" data-a="${act||item.act}" aria-haspopup="${act?'dialog':'false'}"
        aria-description="長按開啟快捷操作" title="${name} · ${subtitle}">
      <span class="leCopy${name.length>4?' leMulti':''}"><b>${name}</b><small>${subtitle}</small></span>
      <span class="leArt">${icon}</span></button>`
 }
 function home(){
   const next=A.shortcuts();
   if(S.simpleDay()&&next.length<=4){
     const plus=next.length%2===1;
     return h`<div class="dsHome leGrid">
       ${next.map(homeCell)}
       ${plus?h`<button data-a="apIsland" class="leAdd">${ic('plus')}新增捷徑</button>`:''}
     </div>`
   }
   return h`${head2('生活應用','go:apps','全部應用')}
    <div class="dsApps dsHome">${next.map(k=>app(k))}
     ${next.length<8?h`<button class="dsApp" data-a="apIsland"><span class="dsArt dsPlus">${ic('plus')}</span><span>新增</span></button>`:''}
    </div>`
 }
 const folderLabel=f=>S.privateView()?'資料夾':f.title;
 const folderView=f=>h`<button class="dsApp" data-key="${f.id}" data-a="${state.edit?'dsPick:':'dsFolder:'}${f.id}" aria-label="資料夾・${folderLabel(f)}">
   <span class="dsArt dsFolder">${f.items.filter(shown).slice(0,4).map(icon)}</span><span>${folderLabel(f)}</span>${state.edit?ic('more'):''}</button>`;
 const controls=()=>h`<div class="spaceBtns">
    ${icoBtn('apGlobal','search','全域搜尋')}${icoBtn('dsManage','tune','管理應用')}
    ${icoBtn('dsEdit',state.edit?'check':'edit',state.edit?'完成排列':'排列應用')}</div>`;
 const tiles={
   agenda:'生活日曆',ask:'布嚕 AI',lists:'今日待辦',outdoor:'出門助手',pantry:'冰箱提醒',table:'今日餐單',
   parcels:'待取包裹',wallet:'本月收支',plants:'植物照護',chores:'今日家務',travel:'旅行倒數',
   outfits:'今日穿搭',deadline:'倒數日',progress:'接續進度',library:'生活手帳',dayLens:'萬物相機',rest:'晚安小屋',
   free:'空閒助手',house:'布嚕小屋',health:'健康中心',quick:'快速紀錄',find:'生活搜尋'
 };
 const presetTiles={
   family:['chores','parcels'],student:['agenda','lists'],night:['rest','library'],work:['agenda','progress'],
   kitchen:['table','pantry'],health:['health','agenda'],trip:['travel','outdoor'],pet:['house','dayLens'],simple:['find','quick']
 };
 // The saved value is always a registry key, never a caption or URL.
 // Reevaluate access when painting, saving and launching a shortcut.
 const isTile=k=>typeof k==='string'&&!!byId(k)&&byId(k).act!=='go:apps:tools';
 const tileBins=()=>{
   const bins=new Map([['常用小組件',Object.entries(tiles).filter(([k])=>shown(k))]]);
   for(const {id,n} of A.activeList()){
      if(Object.hasOwn(tiles,id))continue;
      const name=A.areaName(id)||'生活';
      if(!bins.has(name))bins.set(name,[]);
      bins.get(name).push([id,n])
   }
   return bins
 };
 const tileOptions=()=>[...tileBins().values()].flat();
 const slotSelect=()=>{
   const bins=tileBins();
   return (key,name,value)=>K.label(name,h`<select class="in" name="${key}">${
     [...bins].map(([g,items])=>h`<optgroup label="${g}">${K.opts(items,value)}</optgroup>`)
   }</select>`)
 };
 // Persist two whitelisted keys per page. A disabled tool can be restored
 // later, but its old name, count, amount and photo must not linger onscreen.
 const tilePair=(raw,check=false)=>{
    const defaults=presetTiles[S.mode()]||['agenda','ask'];
    const options=[...(Array.isArray(raw)?raw:[]),...defaults,'quick','find'];
    return [...new Set(options.filter(k=>isTile(k)&&(!check||shown(k))))].slice(0,2)
 };
 function groupsOf(raw){
   const groups={};
   if(raw&&typeof raw==='object'&&!Array.isArray(raw)){
     for(const [id,pair] of Object.entries(raw)){
       if(!/^(0|[1-9]\d?)$/.test(id)||!Array.isArray(pair)||pair.length!==2||pair[0]===pair[1])continue;
       if(pair.every(isTile))groups[id]=pair.slice()
     }
   }
   return groups
 }
 function tile(k,live=false){
   const d=new Date(),D=BluuDay,T=BluuTravel,secret=S.privateView(),date=today();
   const base=byId(k),art=base.picture||'dy_more',open=base.act;
   if(!Object.hasOwn(tiles,k)){
      if(!isTile(k)||!shown(k))return '';
      return h`<button class="dsAI leLaunch" data-a="dsOpenTool:${k}" data-tile-id="${k}" aria-label="開啟${base.n}">
          <span>${base.n}</span><b>開啟 ${ic('right')}</b>${A.art(base)}</button>`
   }
   const simple=(label,p=art,act=open)=>h`<button data-tile-id="${k}" class="dsAI" data-a="${act}">
      <span>${tiles[k]}</span><b>${label} ${ic('right')}</b>${img(p)}</button>`;
   const metric=(value,unit,detail,act=open,p=art)=>h`<button data-tile-id="${k}" class="dsMetric" data-a="${act}">
      <span>${tiles[k]}</span><strong>${value}<small>${unit}</small></strong>
      <span>${detail}</span>${img(p)}</button>`;
   switch(k){
     case 'agenda':if(live===true){
       const start=monday(date);
       const key=secret?null:D.next();
       return h`<div class="vwCalCard${key?' dwBooked':''}">
         <button class="dsCal" data-tile-id="agenda" data-a="daSchedule:${date}">
            <span>生活日曆 ${ic('right')}</span>
            <strong><b>${pad2(d.getDate())}</b><small>${d.getMonth()+1}月<i>・</i><em>週${WD[d.getDay()]}</em></small></strong>
            ${img('dy_'+['winter','spring','summer','autumn'][Math.floor((d.getMonth()+1)%12/3)],'','dwIsle')}
            <span ${attr('title',key?D.words([key.time,key.n]):null)}>${secret?'開啟日曆':key?D.words([key.time,key.n]):'今日事項'}</span>
         </button>
         <div class="vwDeskWeek" role="group" aria-label="本週日曆">
          ${Array.from({length:7},(_,i)=>{
            const stamp=T.shift(start,i);
            return h`<button data-a="daSchedule:${stamp}" ${attr('aria-current',stamp===date?'date':null)} aria-label="${stamp} 星期${wdOf(stamp)}">
              <small>${wdOf(stamp)}</small>${Number(stamp.slice(-2))}
            </button>`
          })}
         </div>
       </div>`
     }
     return h`<button data-tile-id="agenda" class="dsCal" data-a="daSchedule:${date}">
       <span>生活日曆</span>
       <strong>${pad2(d.getDate())}<small>星期${WD[d.getDay()]}</small></strong>
       <span>${secret?'開啟日曆':D.next()?.n||'查看今日事項'}</span></button>`;
     case 'ask':if(live===true)return h`<div class="vwDeskAsk">
       <button class="dsAI" data-tile-id="ask" data-a="${open}">
         <span>布嚕 AI ${ic('vSpark')}</span><b>問問布嚕 ${ic('right')}</b>
         ${img('s_think')}
       </button>
       <div class="vwDeskPrompt">
        ${icoBtn('daVoice','mic','語音助手')}
        ${shown('dayLens')?icoBtn('dyLens','camera','萬物相機'):''}
       </div>
     </div>`;
     return simple('問問布嚕','s_think');
     case 'library':return simple('打開手帳','dy_journal');
     case 'health':return simple('照護工具','dy_health');
     case 'house':return simple('進入小屋','s_sit');
     case 'dayLens':return simple('拍照或選圖','dy_camera');
     case 'quick':return simple('新增一筆','dy_tasks');
     case 'free':return simple('找點靈感','dy_free');
     case 'rest':return simple('準備休息','dy_evening');
     case 'find':return simple('找紀錄','dy_search')
   }
   if(secret)return simple('開啟應用');
   switch(k){
     case 'table':{
       const menu=DB.isDemo('plan',date)?{}:DB.get('plan',date)||{};
       const a=['b','l','t','d'].map(t=>D.text(menu[t])).filter(Boolean);
       return metric(a.length,'餐',a[0]||'安排今天吃什麼',open,'dy_kitchen')
     }
     case 'travel':{
       const a=T.list().filter(x=>!x.archived&&x.end>=date).sort((a,b)=>a.start.localeCompare(b.start))[0];
       return a?metric(a.start<=date?'旅途':T.diff(date,a.start),a.start<=date?'第 '+(T.diff(a.start,date)+1)+' 天':'天後',a.name,open,'dy_travel'):simple('計畫旅行','dy_travel')
     }
     case 'parcels':{
       const a=BluuButler.track(true);
       return metric(a.length,'件',a[0]?.n||'查看配送進度')
     }
     case 'pantry':{
       const a=soonItems().filter(x=>!DB.isDemo('fridge',x.id));
       return metric(a.length,'項',a[0]?.n||'查看庫存',open,'dy_kitchen')
     }
     case 'wallet':{
       const rows=BluuMoney.filtered({}),all=BluuMoney.aggregate(rows);
       const info=all.length===1?'支出 '+BluuMoney.money(all[0].expenses,all[0].cur):all.length?all.length+' 種幣別':'新增一筆收支';
       return metric(rows.length,'筆',info,'dsMonth')
     }
     case 'deadline':{
       const a=D.all(k).map(x=>[x,D.when(x)]).filter(z=>z[1]).sort((a,b)=>a[1].localeCompare(b[1]))[0];
       return a?metric(T.diff(date,a[1]),'天',a[0].n):simple('新增日期')
     }
     case 'progress':{
       const x=D.all(k).filter(x=>!D.done(x)).sort((a,b)=>b.updated-a.updated)[0];
       return x?metric('接續','',x.n,'dyView:'+x.id):simple('保存進度')
     }
     default:{
       const kind=k==='outfits'?'ensemble':k;
       const a=(kind==='ensemble'?D.onDay():D.planned()).filter(r=>r.kind===kind);
       return metric(a.length,k==='outfits'?'套':'項',a[0]?.n||'查看'+base.short)
     }
   }
 }
 ACTS.dsMonth=()=>{
   if(!shown('wallet'))return;
   Object.assign(BluuDay.state('wallet'),{month:today().slice(0,7),book:'',account:'',q:'',filter:'',currency:'',limit:32});
   UI.go('days','wallet')
 };
 const widgets=c=>h`<div class="dsWidgets" title="長按調整小組件">${tilePair(c.groups[state.page]||c.pair,true).map(k=>tile(k,true))}</div>`;

 function desktop(){
   if(S.mode()!==state.mode){state.page=0;state.mode=S.mode();state.edit=false;state.layout=null}
   const c=config(),list=visible(c),per=capacity(),num=Math.max(1,Math.ceil(list.length/per));
   // Keep the same icon through both halves of a portrait → landscape
   // → portrait turn, even when no button has focus on a touch screen.
   let anchor=state.layout?.page===state.page?state.layout.anchor:'';
   if(anchor&&per!==state.layout.per){
     anchor=document.activeElement?.closest?.('.dsPaged [data-key]')?.dataset.key||anchor;
     const at=list.indexOf(anchor);
     if(at>=0)state.page=Math.floor(at/per)
   }
   state.page=clamp(state.page,0,num-1);
   const view=list.slice(per*state.page,per*(state.page+1));
   state.layout={per,page:state.page,anchor:view.includes(anchor)?anchor:view[0]};
   const bar=c.bar.filter(shown);
   return h`<div class="dsDesk${c.widgets?' vwHasWidgets':''}${state.edit?' dsEditing':''}${c.clear?' dsGlass':''}" data-wall="${c.wall}">
      ${c.photo&&!S.privateView()?h`<div class="dsWallpaper">${K.photo(c.photo)}</div>`:''}
      ${title2('OS','生活桌面',controls())}
      ${state.edit?h`<div class="dsHints">${img('s_book')}
        ${btn('dsManage','加減應用','s sm','plus')}${btn('dsCreate','建資料夾','s sm','apps')}${btn('dsWall','桌布','s sm','photo')}
        <small>疊放建資料夾，靠邊可翻頁</small></div>`:c.widgets?widgets(c):''}
      <div class="dsArea">
       <div class="dsApps dsPaged">${view.map(k=>c.folders.has(k)?folderView(c.folders.get(k)):app(k,state.edit))}</div>
       ${!view.length?K.empty('apps','這裡空空的','可以加入常用應用','dsManage','管理應用'):''}
       <div class="dsPageRail">
       <div class="dsPages" aria-label="桌面分頁">
        ${num>1?icoBtn('dsPage:'+((state.page-1+num)%num),'left','上一頁'):''}
        ${Array.from({length:num},(_,i)=>h`<button data-a="dsPage:${i}" aria-label="第 ${i+1} 頁" aria-pressed="${i===state.page}"><i></i></button>`)}
        ${num>1?icoBtn('dsPage:'+((state.page+1)%num),'right','下一頁'):''}
       </div>
       ${num>1&&!state.edit?h`<button data-a="dsOverview" type="button" aria-haspopup="dialog" class="dsZoom" aria-label="桌面總覽，第 ${state.page+1} 頁，共 ${num} 頁">${ic('layers')}<span>${state.page+1}/${num}</span></button>`:''}
       </div>
      </div>
      ${bar.length?h`<div class="dsApps dsDock" aria-label="常用列">${bar.map(k=>app(k,state.edit))}</div>`:''}
      <div class="dsLinks">${btn('leBrowse:index','生活總覽','g sm','apps')}${btn('dsControl','控制中心','g sm','tune')}</div>
   </div>`
 }
 PAGES.apps=desktop;
 ACTS.dsPage=n=>{state.page=+n||0;UI.render()};
 // The overview contains application artwork only. No screenshots of a
 // desktop, calendar text, personal photos or amounts are copied into it.
 function locations(){
    const c=config(),per=capacity(),list=visible(c),places=new Map(),rows=[];
    const place=(id,at,page,folder='')=>places.set(id,{id,at,page,folder});
    list.forEach((id,i)=>{
      const page=Math.floor(i/per),f=c.folders.get(id);
      (rows[page]??=[]).push(id);
      place(id,id,page);
      if(f)for(const k of f.items.filter(shown))place(k,id,page,id)
    });
    for(const k of c.bar.filter(shown))place(k,k,-1);
    return {c,per,places,rows}
 }
 function pageCards({c,per,rows}){
    const miniature=k=>{
       const f=c.folders.get(k);
       return f?h`<i class="dsMiniFolder">${f.items.filter(shown).slice(0,4).map(icon)}</i>`:h`<i>${icon(k)}</i>`
    };
    return h`<div class="dsCards" data-cols="${per/3}">${rows.map((ids,i)=>{
      const names=ids.map(k=>c.folders.has(k)?folderLabel(c.folders.get(k)):label(k));
      const on=state.page===i;
      return h`<button type="button" data-a="dsLocate:${ids[0]}" aria-current="${on?'page':'false'}"
           aria-label="第 ${i+1} 頁，${names.join('、')}">
         <span class="dsPageHead"><b>第 ${i+1} 頁</b>${on?ic('check'):h`<small>${ids.length} 項</small>`}</span>
         <span class="dsMosaic" aria-hidden="true">${ids.map(miniature)}</span>
       </button>`
    })}</div>`
 }
 function mapMatches(layout,q){
    const {c,places}=layout;
    const terms=BluuFind.terms(q);
    const rows=[...c.folders.keys()].filter(k=>places.has(k)&&BluuFind.match({title:folderLabel(c.folders.get(k))},terms))
      .concat(A.findTools(q).map(x=>x.id).filter(id=>places.has(id)));
    if(!rows.length)return h`<div class="dsNoPin">${img('dy_search')}<b>桌面上沒有這個應用</b>${btn('dsManage','管理應用','s sm','tune')}</div>`;
    return h`<div class="dsPins">
      ${rows.map(id=>{
         const {page,folder}=places.get(id),f=c.folders.get(id);
         const caption=page<0?'常用列':'第 '+(page+1)+' 頁'+(folder?' · '+folderLabel(c.folders.get(folder)):'');
         return h`<button type="button" data-a="dsLocate:${id}">${f?ic('apps'):icon(id)}
             <span><b>${f?folderLabel(f):byId(id).n}</b><small>${caption}</small></span>${ic('right')}</button>`
      })}
    </div>`
 }
 ACTS.dsOverview=()=>{
    if(!inDesk()||Sheet.top())return;
    const o={title:'桌面總覽',q:'',protected:true,
       body:()=>h`<div class="dsMap">
        <label class="apFind">${ic('search')}<input type="search" autocomplete="off" enterkeyhint="search" maxlength="72" data-i="dsLookup"
          placeholder="找出應用在哪一頁" aria-label="找出應用在哪一頁" value="${o.q}"></label>
        <div id="dsMapRows"></div></div>`,
       after:m=>{
         o.paint();
         const el=$('[data-i=dsLookup]',m);
         el.onkeydown=e=>{
           if(e.isComposing||!['Enter','ArrowDown'].includes(e.key))return;
           const target=$('#dsMapRows [aria-current=page]',m)||$('#dsMapRows button',m);
           if(!target)return;
           e.preventDefault();if(e.key==='Enter'&&o.q.trim())target.click();else target.focus()
         }
       },
       paint:()=>{
          const dest=$('#dsMapRows');if(!dest||Sheet.top()!==o)return;
          const q=o.q.trim(),items=locations();
          dest.innerHTML=val(q?mapMatches(items,q):pageCards(items));
          const scroller=$('#modal .body'),current=$('[aria-current=page]',dest);
          scroller.scrollTop=0;
          if(current){
            const r=current.getBoundingClientRect(),box=scroller.getBoundingClientRect();
            if(r.bottom>box.bottom-3)scroller.scrollTop+=Math.max(0,r.top-box.top-63)
          }
       },
       locate:id=>{
          const loc=locations().places.get(id);
          if(!loc){o.paint();return toast('桌面已更新')}
          Sheet.closeAll(true);
          if(loc.page>=0){state.page=loc.page;state.layout={page:loc.page,per:capacity(),anchor:loc.at}}
          UI.render();
          const app=$$('.dsDesk [data-key]').find(el=>el.dataset.key===loc.at);
          if(!app)return;
          function mark(el){
             el.focus({preventScroll:true});
             const box=el.getBoundingClientRect();
             if(box.top<40||box.bottom>innerHeight-95)el.scrollIntoView({block:'center',behavior:'instant'});
             if(o.q.trim()){
               el.classList.add('dsHere');setTimeout(()=>el.classList.remove('dsHere'),2100)
             }
          }
          mark(app);
          if(loc.folder){
             ACTS.dsFolder(loc.folder);
             const inner=$$('#modal [data-key]').find(el=>el.dataset.key===id);
             if(inner)mark(inner)
          }
       }
    };
    Sheet.open(o)
 };
 ACTS.dsLookup=q=>{const o=Sheet.top();if(o?.locate){o.q=q;o.paint()}};
 ACTS.dsLocate=id=>Sheet.top()?.locate?.(id);

 ACTS.dsEdit=()=>{state.edit=!state.edit;UI.render()};
 ACTS.dsFolder=id=>{
   const f=config().folders.get(id);if(!f)return;
   Sheet.open({title:folderLabel(f),body:()=>h`<div class="dsApps">${f.items.filter(shown).map(k=>app(k))}</div>`,tools:()=>icoBtn('dsPick:'+id,'edit','編輯資料夾')})
 };
 const rerender=()=>{Sheet.closeAll(true);UI.render()};
 ACTS.dsMove=(k,t,op)=>{if(move(k,t,op))rerender()};
 ACTS.dsPick=id=>{
   const c=config(),f=c.folders.get(id),item=byId(id),bar=c.bar.includes(id);
   if(!item&&!f)return;
   const apps=visible(c),count=Math.ceil(apps.length/capacity());
   const order=bar?c.bar.filter(shown):apps,i=order.indexOf(id);
   const folders=[...c.folders.values()];
   const launchFrom=!f&&!state.edit&&shown(id)?id:null;
   Sheet.open({title:f?.title||item.n,launchFrom,body:()=>h`
     ${launchFrom?BluuBreeze.shortcuts(id):''}
     ${row(i>0?btn('dsMove:'+id+':-1:shift','前移','s sm','left'):'',i<order.length-1?btn('dsMove:'+id+':1:shift','後移','s sm','right'):'')}
     ${count>1?h`<div class="dsChoosePage"><span>移到頁首</span>${Array.from({length:count},(_,n)=>h`<button type="button" data-a="dsMove:${id}:${n}:page" aria-label="移到第 ${n+1} 頁" aria-current="${!bar&&Math.floor(i/capacity())===n?'page':'false'}">${n+1}</button>`)}</div>`:''}
     ${f?h`${jump('dsCreate:'+id,'edit','名稱與內容',f.items.length+' 個應用')}
       <div class="dsApps">${f.items.filter(shown).map(k=>app(k))}</div>
       ${jump('dsMove:'+id+':x:split','apps','解散資料夾','應用會留在桌面')}`:
     h`${A.activeList().some(x=>x.id===id)?jump('apIsland:'+id,'home',A.shortcuts().includes(id)?'調整首頁位置':'放到首頁'):''}
       ${shown(id)&&isTile(id)?jump('dsPinWidget:'+id,'layers','設為小組件'):''}
       ${bar?jump('dsMove:'+id+':x:add','apps','移到桌面'):c.bar.length<4?jump('dsMove:'+id+':x:dock','plus','加入常用列'):''}
       ${jump('dsCreate::'+id,'plus','新資料夾')}
       ${folders.map(d=>jump('dsMove:'+id+':'+d.id+':into','book','移到「'+d.title+'」'))}
       ${jump('dsMove:'+id+':x:hide','minus','從桌面移除','不會刪除紀錄')}`}`})
 };
 ACTS.dsCreate=(arg,pre)=>{
   const id=typeof arg==='string'?arg:'',c=config(),f=c.folders.get(id),pref=S.get('desktop');
   const init=f?f.items:typeof pre==='string'?[pre]:[];
   const available=[...new Set([...init,...c.order.filter(byId),...c.bar,...first()])].filter(k=>byId(k)&&(init.includes(k)||(!c.taken.has(k)||c.bar.includes(k)||c.order.includes(k))&&shown(k)));
   form(f?'編輯資料夾':'新增資料夾',()=>h`${input('title','名稱',f?.title||'','text',{ph:'例如　我的收藏',maxlength:20,req:true})}
     ${quiet('選取應用移入，取消則移出')}
     <div class="dsSelect">${available.map(k=>check('items',label(k),init.includes(k),k))}</div>`,(v,form)=>{
       const items=new FormData(form).getAll('items').filter(k=>available.includes(k));
       if(!items.length)throw Error('請選取應用');
       if(pref!==S.get('desktop'))throw Error('桌面已變更，請重新開啟');
       if(f)c.order.push(...f.items.filter(k=>!items.includes(k)));
       const orig=c.order.slice(),at=orig.findIndex(k=>f?k===id:items.includes(k)),key=f?id:uid('f_');
       if(f){c.order.splice(at,1);c.folders.delete(key)}
       for(const k of items)remove(c,k);
       c.folders.set(key,{id:key,items,title:K.ensure(v.title)});
       c.order.splice(at<0?c.order.length:orig.slice(0,at).filter(k=>c.order.includes(k)).length,0,key);
       if(save(c,key))rerender()
     },{button:'完成'})
 };


 const fixed=new Set(['dsTools','apps','settings','find','quick']);
 ACTS.dsManage=()=>{
    const o={title:'管理應用',q:'',view:'desk',visible:32,
      body:()=>h`<div class="dsManage">
        <label class="apFind">${ic('search')}<input type="search" data-i="dsFilter" aria-label="查找應用" placeholder="查找應用" value="${o.q}"></label>
        <div class="chips">${[['desk','桌面'],['more','更多應用'],['pause','已停用']].map(([k,n])=>chip('dsView:'+k,n,o.view===k))}</div>
        <small class="dsCaption">${o.view==='pause'?'資料與原有提醒會保留':'「移除」只會從桌面隱藏'}</small>
        <div id="dsList"></div>
       </div>`,after:()=>o.draw(),
      draw(){
        const list=$('#dsList');if(!list)return;
        const c=config(),words=BluuFind.terms(o.q);
        let keys=[...new Set([...c.bar,...c.order.flatMap(k=>c.folders.get(k)?.items||[k]),...grid,...A.data.keys()])];
        const filtered=keys.filter(k=>{
          const x=byId(k);
          if(!x||k==='apps')return false;
          if(words.length&&!BluuFind.match({title:x.n,more:A.synonyms(x)},words))return false;
          if(words.length)return true;
          return o.view==='pause'?!shown(k):shown(k)&&((o.view==='desk')===c.taken.has(k))
        });
        const toggle=(id,off)=>h`<button type="button" data-a="dsToggle:${id}">${off?'啟用':'停用'}</button>`;
        list.innerHTML=val(h`${filtered.slice(0,o.visible).map(id=>{
          const x=byId(id),off=!enabled(id),offAll=A.hidden(A.folder(id)),health=id.startsWith('h_')&&Health.hidden(id.slice(2));
          const exists=c.taken.has(id),parentOff=needsPlants(id)&&!enabled('plants');
          const folder=[...c.folders.values()].find(f=>f.items.includes(id));
          return h`<div class="dsManageRow">${icon(id)}<span>${x.n}
             <small>${parentOff?'需啟用植物花園':off?'已停用':offAll?'已隱藏整個分類':health?'健康工具已隱藏':c.bar.includes(id)?'常用列':folder?'在「'+folderLabel(folder)+'」':A.areaName(id)}</small></span>
             ${shown(id)?h`<button type="button" data-a="dsPin:${id}">${exists?'移除':'加入'}</button>`:''}
             ${offAll||health?h`<button data-a="${offAll?'spaceModules':'modules'}">管理</button>`:fixed.has(id)?'':toggle(parentOff?'plants':id,off)}</div>`
        })}
        ${!filtered.length?quiet(words.length?'找不到相符應用':o.view==='pause'?'沒有停用的應用':'沒有其他項目'):''}
        ${filtered.length>o.visible?btn('dsNext','再顯示 32 項','wide s sm'):''}`)
      },
      foot:()=>h`${btn('spaceModules','分類','s sm','layers')}${btn('close','完成','wide','check')}`};
    Sheet.open(o)
 };
 ACTS.dsView=k=>{const o=Sheet.top();o.view=k;o.visible=32;o.q='';Sheet.refresh()};
 ACTS.dsNext=()=>{const o=Sheet.top();o.visible+=32;o.draw()};
 ACTS.dsFilter=q=>{const o=Sheet.top();o.q=q;o.visible=32;o.draw()};
 ACTS.dsPin=id=>{
   if(!byId(id)||!shown(id))return;
   const c=config(),pinned=c.taken.has(id);
   if(move(id,'',pinned?'hide':'add',c)){
     UI.render();Sheet.top()?.draw?.();toast(pinned?'已從桌面移除':'已加入桌面')
   }
 };
 ACTS.dsToggle=id=>{
   if(!byId(id)||fixed.has(id)||needsPlants(id)&&!enabled('plants'))return;
   const old=stopped(),v=enabled(id)?[...old,id]:old.filter(k=>k!==id);
   if(!DB.commit([['pref/spacePaused',{id:'spacePaused',v}]]))return toast('未能儲存設定');
   BluuFind.clear();Ask.clearPrivate();state.page=0;UI.render();Sheet.top()?.draw?.()
 };
 // Keep the shared layout intact unless the user edits it. Hidden widgets
 // can be enabled again later. Only slot IDs are saved, never their content.
 function wallpaper(choosePage=false,pin=''){
   const c=config(),pr=S.get('desktop'),owner=S.keyOf('desktop'),options=slotSelect();
   const count=Math.max(1,Math.ceil(visible(c).length/capacity()));
   const groups={...c.groups,all:c.pair},changed=new Set();
   const page=String(Math.min(count-1,state.page));
   const showTabs=count>1||!!c.groups[0];
   let tab=showTabs&&choosePage?page:'all';
   if(pin){
      if(!isTile(pin)||!shown(pin))return;
      const pair=tilePair(groups[tab]||groups.all,true);
      if(!pair.includes(pin))pair[1]=pin;
      groups[tab]=pair;changed.add(tab)
   }
   const preview=id=>groups[id]||groups.all;
   const allowed=pair=>pair.length===2&&pair[0]!==pair[1]&&pair.every(k=>isTile(k)&&shown(k));
   const tabs=!showTabs?['all']:['all',...Array.from({length:count},(_,n)=>String(n))];
   const slots=tilePair(preview(tab),true);
   form('桌布與小組件',()=>h`
     <div class="dsSwatches">${Object.entries(skins).map(([k,n])=>h`<label><input type="radio" name="wall" value="${k}"${attr('checked',k===c.wall)}><i data-wall="${k}"></i>${n}</label>`)}</div>
     ${check('widgets','顯示小組件',!!pin||c.widgets)}
     <div class="dsSlotOptions">
       ${showTabs?h`<div class="dwTabs" role="group" aria-label="小組件配置">
        ${tabs.map(id=>h`<button type="button" data-layout="${id}">${id==='all'?'共用':'第 '+(+id+1)+' 頁'}</button>`)}</div>`:''}
       ${group(options('left','左側',slots[0]),options('right','右側',slots[1]))}
       <div class="dsWidgets dsSample" inert aria-hidden="true"></div>
       ${showTabs?h`<div class="dwHint"><span role="status"></span>
          <button type="button" data-layout="inherit">恢復共用</button></div>`:''}
     </div>
     ${check('clear','半透明背景',c.clear)}
     ${K.filePick(c.photo,'ph','用自己的照片')}
     ${quiet('照片保存在本機，隱私模式會隱藏')}`,async(v,f,o)=>{
      if(v.widgets){
        o.pull();
        for(const id of changed)if(groups[id]&&!allowed(groups[id])){
          if(tab!==id)o.selectGroup(id);
          throw Error('請選兩個不同的小組件')
        }
      }
      const next=await K.upload(f,o,c.photo);
      if(o.closed||Sheet.top()!==o)return;
      if(S.keyOf('desktop')!==owner||S.get('desktop')!==pr)throw Error('桌面已變更，請重新開啟');
      const {all,...pages}=groups;
      if(save({...c,wall:v.wall,widgets:!!v.widgets,pair:v.widgets?all:c.pair,groups:v.widgets?pages:c.groups,clear:!!v.clear,photo:next})){
        if(c.photo!==next)K.drop(c.photo);K.update('已更新桌面')
      }
    },{protected:true,after:(f,o)=>{
      const pane=f.querySelector('.dsSlotOptions'),sample=pane.querySelector('.dsSample');
      const hint=pane.querySelector('.dwHint'),{left,right,widgets}=f.elements;
      let initial;
      const refresh=()=>{
        pane.hidden=!widgets.checked;
        if(pane.hidden){sample.replaceChildren();return}
        const pair=[left.value,right.value];
        sample.innerHTML=val(h`${pair.filter(k=>shown(k)&&isTile(k)).map(k=>tile(k))}`);
        if(!hint)return;
        const own=tab!=='all'&&!!groups[tab];
        hint.querySelector('button').hidden=!own;
        hint.querySelector('span').textContent=tab==='all'?'未自訂的頁面跟隨共用':own?'本頁獨立顯示':'更換小組件即可自訂';
        for(const el of pane.querySelectorAll('.dwTabs button')){
          const id=el.dataset.layout,custom=id!=='all'&&!!groups[id];
          el.setAttribute('aria-pressed',String(id===tab));
          el.setAttribute('aria-label',el.textContent+(custom?'，已自訂':''));
          el.classList.toggle('dwOwn',custom)
        }
      };
      o.pull=()=>{
        if(initial===left.value+'|'+right.value)return;
        groups[tab]=[left.value,right.value];changed.add(tab);initial=left.value+'|'+right.value
      };
      o.selectGroup=id=>{
        tab=id;[left.value,right.value]=changed.has(id)?groups[id]:tilePair(preview(id),true);
        initial=left.value+'|'+right.value;
        refresh();
        const b=pane.querySelector('[aria-pressed=true]');
        if(b){
          const rect=b.getBoundingClientRect(),sc=b.parentElement,wrap=sc.getBoundingClientRect();
          if(rect.left<wrap.left||rect.right>wrap.right)sc.scrollLeft+=(rect.left+rect.right-wrap.left-wrap.right)/2
        }
      };
      pane.onclick=e=>{
        const target=e.target.closest('[data-layout]');if(!target||o.busy)return;
        const id=target.dataset.layout;
        if(id==='inherit'){
          delete groups[tab];changed.delete(tab);o.selectGroup(tab);
          pane.querySelector('[aria-pressed=true]')?.focus({preventScroll:true})
        }else if(tabs.includes(id)){o.pull();o.selectGroup(id)}
      };
      widgets.onchange=refresh;
      for(const input of [left,right])input.onchange=()=>{o.pull();refresh()};
      o.selectGroup(tab)
    }})
 }
 ACTS.dsWall=()=>wallpaper();
 ACTS.dsPinWidget=k=>{
    if(!isTile(k)||!shown(k))return toast('請重新選擇工具');
    wallpaper(inDesk(),k)
 };
 ACTS.dsOpenTool=(k,el)=>{
    if(!isTile(k)||!shown(k))return toast('工具已停用');
    const [action,...args]=byId(k).act.split(':');
    ACTS[action]?.(...args,el)
 };
 ACTS.dsReset=()=>ask2('還原桌面？','還原本模式排列，保留生活紀錄','還原',()=>{
    const c=config();
    if(save(config({}))){K.drop(c.photo);state.page=0;state.edit=false;rerender()}
 });
 ACTS.dsControl=()=>Sheet.open({title:'控制中心',body:()=>h`<div class="dsControl">
   <div class="dsApps">
    ${[['space','dy_more','助手模式'],['dsWall','dy_color','桌布'],['dsManage','dy_tasks','應用'],['reminders','dy_alarm','通知']].map(([a,p,n])=>h`<button class="dsApp" data-a="${a}"><span class="dsArt">${img(p)}</span><span>${n}</span></button>`)}
   </div>
   <div class="leControl">
     <div>${btn('apIsland','自訂捷徑','g sm','tune')}${btn('apGlobal','搜尋工具','g sm','search')}</div>
     <div class="dsApps" aria-label="首頁捷徑" role="group">
      ${A.shortcuts().map(k=>h`<button class="dsApp" data-a="dsOpenTool:${k}" aria-label="${byId(k).n}">
       <span class="dsArt">${icon(k)}</span><span>${label(k)}</span></button>`)}
     </div>
   </div>
   ${sw('spaceGlobal:hideSummary',S.privateView(),'隱私模式','隱藏摘要與搜尋結果')}
   ${sw('dsLow',DB.pref('low',false),'低耗電','降低 3D 畫面更新頻率')}
   ${sw('spaceToggle:still',!S.get('still'),'介面動態')}
   ${jump('dySchedule','time','時段與作息')}
   ${jump('apNavigation','layers','自訂導覽')}
   ${jump('settings','gear','全部設定')}
   ${btn('dsReset','還原桌面','g sm wide')}</div>`});
 ACTS.dsLow=()=>{ACTS.hlow();Sheet.refresh()};
 const inDesk=()=>UI.tab==='apps'&&!UI.sub;
 function mount(){
    if(!inDesk()){state.edit=false;return}
    const host=$('.dsDesk');if(!host)return;
    host.oncontextmenu=e=>{
      if(e.target.closest('.dsWidgets')){
        e.preventDefault();
        if(!Sheet.top()&&!drag&&e.pointerType!=='touch')wallpaper(true);
        return
      }
      if(!e.target.closest('[data-key]'))return;
      e.preventDefault();if(e.pointerType==='mouse'&&!drag)ACTS.dsPick(e.target.closest('[data-key]').dataset.key)
    };
    const pager=host.querySelector('.dsPages'),here=pager?.querySelector('[aria-pressed=true]');
    BluuView.reveal(pager,here,'center');
    host.onpointerdown=down;
    host.onkeydown=e=>{
      if(e.target.closest('.dsWidgets')&&(e.key==='ContextMenu'||e.key==='F10'&&e.shiftKey)){
        e.preventDefault();if(!Sheet.top())wallpaper(true);return
      }
      const b=e.target.closest('[data-key]');if(!b||Sheet.top())return;
      if(e.key==='ContextMenu'||e.key==='F10'&&e.shiftKey){
         e.preventDefault();return ACTS.dsPick(b.dataset.key)
      }
      if(!state.edit&&!e.altKey&&!e.metaKey&&!e.ctrlKey){
        const grid=b.closest('.dsPaged,.dsDock');if(!grid)return;
        const cells=$$('button[data-key]',grid),i=cells.indexOf(b);
        const n=grid.classList.contains('dsDock')?4:capacity()/3;
        const j={ArrowRight:i+1,ArrowLeft:i-1,ArrowDown:i+n,ArrowUp:i-n,Home:0,End:cells.length-1}[e.key];
        if(cells[j]){e.preventDefault();return cells[j].focus()}
        const dir=e.key==='PageDown'?1:e.key==='PageUp'?-1:0;
        const page=state.page+dir;
        if(dir&&page>=0&&page<$$('.dsPages [aria-pressed]').length){
          e.preventDefault();ACTS.dsPage(page);$('.dsPaged [data-key]')?.focus()
        }
        return
      }
      if(!state.edit||!e.altKey)return;
      const id=b.dataset.key,pg=e.key==='PageUp'||e.key==='PageDown';
      if(!pg&&!['ArrowLeft','ArrowRight'].includes(e.key))return;
      e.preventDefault();
      const offset=e.key==='PageUp'||e.key==='ArrowLeft'?-1:1;
      if(move(id,pg?state.page+offset:offset,pg?'page':'shift')){
        UI.render();$('.dsDesk [data-key="'+id+'"]')?.focus()
      }
    }
 }
 let drag=null,suppress=null;
 // Never cancel native vertical scrolling in browse mode. A held tile turns
 // on edit mode. Edit mode also has a complete non-drag alternative.
 function down(e){
   if(!e.isPrimary||e.button!==0||Sheet.top()||drag)return;
   const el=e.target.closest('.dsDesk [data-key]'),area=e.target.closest('.dsArea');
   const widget=e.target.closest('.dsDesk .dsWidgets');
   if(!el&&!area&&!widget)return;
   const x=e.clientX,y=e.clientY;
   const d=drag={el,id:el?.dataset.key,x,y,p:e.pointerId,horizontal:!!area,edit:state.edit,start:e.timeStamp};
   if(widget&&!d.edit)d.timer=setTimeout(()=>{
     if(drag!==d||Sheet.top()||!widget.isConnected||document.hidden||window.BluuShell?.covered)return;
     d.held=true;wallpaper(true)
   },500);
   if(el&&!d.edit)d.timer=setTimeout(()=>{
     if(drag!==d||Sheet.top()||!el.isConnected)return;
     state.edit=true;d.held=true;d.edit=true;
     UI.render()
   },460);
   window.addEventListener('pointermove',over,{passive:false});
   window.addEventListener('pointerup',up,true);
   window.addEventListener('pointercancel',cancel,true)
 }
 function ghost(d){
   const el=$('.dsDesk [data-key="'+d.id+'"]');if(!el)return false;
   d.el=el;const r=el.getBoundingClientRect();
   const g=d.g=el.cloneNode(true);g.classList.add('dsGhost');g.inert=true;g.setAttribute('aria-hidden','true');
   g.style.width=r.width+'px';g.style.height=r.height+'px';
   document.body.append(g);el.classList.add('dsOrigin');return true
 }
 function cleanTarget(d){
   d.target?.classList.remove('dsMerge','dsBefore','dsAfter');d.target=null;d.drop=null
 }
 function over(e){
   const d=drag;if(!d||d.p!==e.pointerId)return;
   const dx=e.clientX-d.x,dy=e.clientY-d.y;
   if(!d.moved&&Math.hypot(dx,dy)<8)return;
   clearTimeout(d.timer);d.moved=true;
   if(!d.edit||!d.id)return;
   if(!d.g&&!ghost(d))return cancel();
   if(e.cancelable)e.preventDefault();
   const x=e.clientX,y=e.clientY;
   d.g.style.transform='translate3d('+x+'px,'+y+'px,0) translate(-50%,-55%) scale(1.1)';
   const target=document.elementFromPoint(x,y),el=target?.closest('.dsDesk [data-key]');
   const control=target?.closest('.dsPages [data-a^="dsPage:"]');
   const grid=$('.dsPaged'),rect=grid?.getBoundingClientRect();
   const zone=rect?clamp(rect.width*.055,16,40):0;
   const dir=rect&&y>=rect.top&&y<=rect.bottom&&x>=rect.left-16&&x<=rect.right+16?
       (x<=rect.left+zone?-1:x>=rect.right-zone?1:0):0;
   const page=control?Number(control.dataset.a.split(':')[1]):dir?state.page+dir:-1;
   cleanTarget(d);
   if(d.turned&&(dir||control))return;
   d.turned=false;
   if(d.turnPage!==page){
     clearTimeout(d.turn);d.turnPage=page;grid?.removeAttribute('data-edge');
     if(page>=0&&page!==state.page&&page<$('.dsPages')?.querySelectorAll('[aria-pressed]').length){
       if(dir)grid.dataset.edge=dir<0?'left':'right';
       d.turn=setTimeout(()=>{
         if(drag!==d||!inDesk()||Sheet.top())return;
         d.turned=true;d.turnPage=-1;
         cleanTarget(d);ACTS.dsPage(page)
       },490)
     }
   }
   if(!el||el.dataset.key===d.id)return;
   const r=el.getBoundingClientRect(),fraction=(x-r.x)/r.width,t=el.dataset.key;
   const bar=!!el.closest('.dsDock'),folder=d.id.startsWith('f_');
   if(bar&&folder)return;
   const op=bar?'swap':!folder&&fraction>.21&&fraction<.79?'merge':fraction<.5?'before':'after';
   d.target=el;d.drop=[d.id,t,op];
   el.classList.add(op==='before'?'dsBefore':op==='after'?'dsAfter':'dsMerge')
 }
 function cancel(e){
   if(!drag||e?.pointerId!=null&&e.pointerId!==drag.p)return;
   const d=drag;drag=null;
   $('.dsPaged')?.removeAttribute('data-edge');
   clearTimeout(d.timer);clearTimeout(d.turn);d.el?.classList.remove('dsOrigin');d.g?.remove();cleanTarget(d);
   window.removeEventListener('pointermove',over);
   window.removeEventListener('pointerup',up,true);
   window.removeEventListener('pointercancel',cancel,true)
 }
 function up(e){
   const d=drag;if(!d||e.pointerId!==d.p)return;
   const drop=d.drop||(d.turned?[d.id,state.page,'page']:null);
   cancel();
   if(d.held||d.moved)suppress={at:performance.now(),id:d.id};
   if(!inDesk()||Sheet.top())return;
   const dx=e.clientX-d.x,dy=e.clientY-d.y;
   if(drop){if(move(...drop))UI.render()}
   else if(!d.edit&&d.horizontal&&Math.abs(dx)>55&&Math.abs(dx)>1.6*Math.abs(dy))ACTS.dsPage(state.page+(dx<0?1:-1))
 }
 window.addEventListener('blur',()=>cancel());
 // Swallow only a synthetic click belonging to the completed drag. A new
 // pointer down starts a deliberate tap, including on controls outside the grid.
 document.addEventListener('pointerdown',()=>{suppress=null},true);
 document.addEventListener('click',e=>{
   if(!suppress||!e.isTrusted||e.detail===0||performance.now()-suppress.at>680||!e.target.closest('.dsDesk'))return;
   suppress=null;e.stopImmediatePropagation();e.preventDefault()
 },true);
 const size=matchMedia('(min-width: 820px)');
 size.addEventListener?.('change',()=>{
   if(!inDesk())return;
   cancel();
   if(Sheet.top()&&!Sheet.top().locate){UI.late=true;return}
   const active=document.activeElement?.closest?.('.dsPaged [data-key]');
   UI.render();
   if(Sheet.top()?.locate)Sheet.top().paint();
   if(!Sheet.top()&&active)$$('.dsPaged [data-key]').find(el=>el.dataset.key===active.dataset.key)?.focus({preventScroll:true})
 });
 function bookmark(){
   const focus=(Sheet.control||document.activeElement)?.closest?.('[data-key]')?.dataset.key;
   return {page:state.page,mode:S.mode(),anchor:state.layout?.anchor,focus}
 }
 function returnTo(saved){
   if(saved.mode!==S.mode())return;
   const {per,places,rows}=locations(),target=places.get(saved.focus);
   const pos=target?.page>=0?target:places.get(saved.anchor);
   state.page=pos?.page>=0?pos.page:clamp(saved.page,0,Math.max(0,rows.length-1));
   state.layout={page:state.page,per,anchor:pos?.at};
   state.edit=false;
   if(target)return ()=>{
      const el=$$('.dsDesk [data-key]').find(el=>el.dataset.key===target.at);
      if(!el||Sheet.top())return;
      el.focus({preventScroll:true});
      const box=el.getBoundingClientRect();
      if(box.bottom>innerHeight-90||box.top<25)el.scrollIntoView({block:'center',behavior:'instant'})
   }
 }
 return {bookmark,returnTo,badge,resting:()=>!state.edit&&!drag,enabled,config,tileOptions,tilePair,section:k=>sections.get(k),label,register,icon,home,app,lensButton,mount,move,visible,save,state,capacity}
})();

'use strict';
/* One five-slot bar and a single search surface across the dog, journals
   and utilities. The activity / kitchen preset remains available. */
const BluuApps=window.BluuApps=(()=>{
 const K=BluuKit,T=BluuTravel;
 const routes={
  home:['今日','home'],health:['健康','pulse'],house:['布嚕','paw'],journal:['紀錄','book','health','timeline'],me:['我的','user'],
  move:['運動','move'],kitchen:['廚房','pot'],travel:['旅行','suitcase'],storage:['收納','hmBox'],apps:['應用','apps'],sleep:['睡眠','moon'],collection:['圖鑑','album'],ask:['聊天','spark']
 };
 const presets={life:['home','health','house','journal','me'],classic:['home','move','kitchen','house','me']};
 const groups=['我的日常','布嚕小屋','旅行與收納','健康與照護','智慧廚房','報告與設定'];
 const data=new Map(),add=(id,n,icon,act,g,hint='',picture='',short='')=>data.set(id,{id,n,icon,act,g,hint,picture,short});
 const defaults=['move','kitchen','rest','travel','apps'];
 for(const a of [
 ['move','運動教室','move','go:move',0,'課程、客製活動與紀錄','m_co_reach','動一動'],
 ['kitchen','小廚房','pot','go:kitchen',0,'食譜與餐桌','d_onigiri','吃什麼'],
 ['rest','布嚕晚安','moon','go:sleep',0,'睡眠和聲音','s_sleep','休息'],
 ['travel','旅行手帳','suitcase','go:travel',2,'行程、行李、預算與照片','','旅行'],
 ['tripAI','AI 安排行程','spark','trNewAI',2,'旅行規劃與每日安排','s_think','排行程'],
 ['apps','全部應用','apps','go:apps',0,'搜尋所有工具','','應用'],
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
 const always=()=>DB.pref('nav2',presets.life);
 function bar(){
  const nav=always();return Array.isArray(nav)&&nav.length===5&&nav.every(id=>Object.hasOwn(routes,id))&&new Set(nav).size===5?nav:presets.life
 }
 function nav(){
  const list=bar(),tab=UI.tab,classic=list.join(',')===presets.classic.join(',');
  let id=tab==='health'&&UI.sub==='timeline'?'journal':tab;
  if(!list.includes(id)){
   const parent=tab==='ask'||tab==='apps'||tab==='travel'||tab==='storage'?'home':['move','kitchen','health','dossier','sleep','routine','skin','well'].includes(tab)?'health':['house','collection','play','studio'].includes(tab)?'house':'me';
   id=list.includes(parent)?parent:list.includes('me')?'me':list[0]
  }
  const target=$('#nav');target.setAttribute('aria-label','主要功能');
  target.innerHTML=val(list.map(key=>{
   const [n,i,r,s]=routes[key],act='go:'+(r||key)+(s?':'+s:'');
   return h`<button data-a="${act}"${K.attr('aria-current',id===key?'page':null)}>${ic(i)}<span>${classic&&key==='house'?'小屋':n}</span></button>`
  }))
 }
 const shortcuts=()=>{
  const chosen=DB.pref('island',defaults);
  return Array.isArray(chosen)&&chosen.length&&chosen.every(k=>data.has(k))?chosen.slice(0,6):defaults
 };
 const art=o=>{
  const style=DB.pref('appIcon','clay');
  if(style==='clay'&&o.picture&&imgSrc(o.picture))return img(o.picture);
  return h`<i class="apIcon ${style==='tiny'?'miniIcon':''}" style="--tone:${o.g}">${ic(o.icon)}</i>`
 };
 function shortcutRow(){
  const a=shortcuts();
  return h`<div class="shortcuts apShort" style="--slots:${a.length}">${a.map(id=>{
    const x=data.get(id);return h`<button data-a="${x.act}">${art(x)}<b>${x.short||x.n}</b></button>`
  })}</div>`
 }
 function activeList(){return [...data.values()].filter(x=>x.id!=='apps'&&(!x.id.startsWith('h_')||!Health.hidden(x.id.slice(2))))}
 const categories=[['日常','sun'],['小屋','paw'],['旅行收納','suitcase'],['健康','pulse'],['廚房','pot'],['報告設定','tune']];
 let activeGroup=0;
 function groupTabs(){
  return h`<div class="apCategory" role="group" aria-label="應用分類">${categories.map(([n,i],k)=>h`<button data-a="apGroup:${k}" aria-pressed="${activeGroup===k}">${ic(i)}<span>${n}</span></button>`)}</div>`
 }
 const panel=(query='')=>{
  const q=String(query).trim().toLowerCase(),browsing=!q&&activeGroup!==-1;
  const items=activeList().filter(x=>browsing?x.g===activeGroup:[x.n,x.hint,x.short,groups[x.g]].join(' ').toLowerCase().includes(q));
  const icons=arr=>h`<div class="apIcons">${arr.map(o=>h`<button data-a="${o.act}">${art(o)}<span>${o.n}</span></button>`)}</div>`;
  if(!items.length)return K.empty('search','找不到工具','請換個關鍵字');
  if(browsing)return h`<section class="apGroup">${head2(groups[activeGroup],'apGroup:-1','查看全部')}${icons(items)}</section>`;
  if(q)return h`<section class="apGroup">${head2('找到 '+items.length+' 項','apClear','清除')}${icons(items)}</section>`;
  return h`${groups.map((name,i)=>{
    const arr=items.filter(o=>o.g===i);
    return arr.length?h`<section class="apGroup">${head2(name,'apGroup:'+i,'只看這類')}${icons(arr)}</section>`:''
  })}`
 };
 PAGES.apps=()=>h`<div class="apPage">${title2('LIFE','全部應用',icoBtn('apSettings','tune','常用工具與導覽'))}
  <div class="apFind">${ic('search')}<input type="search" placeholder="搜尋工具" aria-label="搜尋工具" data-i="apSearch" autocomplete="off">${btn('apGlobal','查紀錄','s sm')}</div>
  ${groupTabs()}<div id="apResults" aria-live="polite">${panel()}</div></div>`;
 ACTS.apSearch=q=>{
  const results=$('#apResults');if(!results)return;
  results.innerHTML=val(panel(q));
  $$('.apCategory button').forEach((b,k)=>b.setAttribute('aria-pressed',!String(q).trim()&&activeGroup===k?'true':'false'))
 };
 ACTS.apGroup=id=>{
  if(!/^(?:-1|[0-5])$/.test(id))return;
  activeGroup=+id;
  const field=$('.apFind input');if(!field)return;
  field.value='';ACTS.apSearch('');
  if(scrollY>120)scrollTo(0,0);
  if(document.activeElement===document.body)$('.apCategory [aria-pressed=true],#apResults button')?.focus({preventScroll:true})
 };
 ACTS.apClear=()=>{const field=$('.apFind input');if(field){field.value='';ACTS.apSearch('');field.focus({preventScroll:true})}};
 ACTS.apSettings=()=>Sheet.open({title:'首頁和導覽',body:()=>h`
  ${jump('apIsland','apps','自訂快捷應用','選擇首頁常用工具')}
  ${jump('apNavigation','layers','五項導覽',bar().map(x=>routes[x][0]).join('、'))}
  ${jump('editHome','tune','排列首頁卡片')}
  ${head2('工具圖示')}<div class="chips">${[['clay','布嚕黏土'],['line','細線'],['tiny','迷你方塊']].map(([k,n])=>chip('apIcon:'+k,n,DB.pref('appIcon','clay')===k))}</div>`});
 ACTS.apIcon=k=>{DB.setPref('appIcon',k);UI.render();Sheet.refresh()};
 function buttons(list,key){
  return list.map((k,i)=>h`<div class="apSlot"><b>${i+1}</b>${ic(key==='nav'?routes[k][1]:data.get(k)?.icon)}<span>${key==='nav'?routes[k][0]:data.get(k).n}</span>${icoBtn('apShift:'+i+':-1','up','前移')}${icoBtn('apShift:'+i+':1','down','後移')}${icoBtn('apShift:'+i+':x','x','移除')}</div>`)
 }
 function customize(key){
  const is=key==='nav',available=is?Object.keys(routes):[...data.keys()];
  const dlg={title:is?'五項導覽':'快捷應用',picks:[...(is?bar():shortcuts())],n:is?5:6,key,body:()=>h`
   ${is?K.row(btn('apPreset:life','健康版','sm s'),btn('apPreset:classic','運動和廚房版','sm s')):K.quiet('選 1 至 6 個工具，上下移動排序')}
   ${buttons(dlg.picks,key)}<div class="chips apChoices">${available.filter(k=>!dlg.picks.includes(k)).map(k=>chip('apAdd:'+k,is?routes[k][0]:data.get(k).n,false))}</div>`,
   foot:()=>h`${is?'':btn('apPreset:reset','重設','s')}${btn('apSave','套用','wide','check')}`};
  Sheet.open(dlg)
 }
 ACTS.apIsland=()=>customize('island');ACTS.apNavigation=()=>customize('nav');
 ACTS.apPreset=k=>{Sheet.top().picks=[...(k==='reset'?defaults:presets[k])];Sheet.refresh()};
 ACTS.apAdd=k=>{const {picks,n}=Sheet.top();if(picks.length>=n)return toast('可以先移除一個，再加入新的工具。');if(!picks.includes(k))picks.push(k);Sheet.refresh()};
 ACTS.apSave=()=>{const {picks,key}=Sheet.top();if(key==='nav'&&picks.length!==5||!picks.length)return toast('請選擇'+(key==='nav'?'五個入口':'至少一個工具'));DB.setPref(key==='nav'?'nav2':'island',picks);Sheet.closeAll(true);UI.render();toast('已更新')};
 ACTS.apShift=(i,t)=>{const {picks:l}=Sheet.top();if(t==='x')l.splice(+i,1);else{const j=clamp(+i+(+t),0,l.length-1);[l[i],l[j]]=[l[j],l[i]]}Sheet.refresh()};
 const cards={travel:()=>{
  const p=T.list().find(x=>!x.archived&&x.end>=today());
  return h`${head2('旅行手帳','go:travel','我的旅行')}${p?jump('go:travel:book:'+p.id,'suitcase',p.name,p.start+' — '+p.end):jump(BluuJournal.aiAvailable()?'trNewAI':'trNew','plane',BluuJournal.aiAvailable()?'AI 安排行程':'開始一趟旅行','安排景點、行李與預算')}`
 }};
 const App={cards,routes,presets,groups,data,add,art,nav,bar,shortcutRow,activeList,mount(){}};
 return App
})();

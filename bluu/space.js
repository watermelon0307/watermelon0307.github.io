'use strict';
// Home layout preferences belong to this device and are independent from
// temporary care modes such as travel, work or recovery.
const BluuSpace=window.BluuSpace=(()=>{
 const K=BluuKit;
 const themes={sky:'雲朵藍',cream:'奶油黃',leaf:'薄荷綠',dream:'夢境紫',deep:'深海藍'};
 const profiles={
   life:['全能','s_love','sky',['rhythm','quick'],['agenda','kitchen','diary','later']],
   student:['學生','dy_study','sky',['rhythm','quick'],['agenda','study','lists','deadline','outdoor','rest','later']],
   family:['家庭','dy_chores','leaf',['rhythm','quick'],['chores','supplies','storage','shop','plants','pets','handoff']],
   trip:['旅行','dy_travel','cream',['rhythm','quick','travel'],['travel','tripAI','kit','trWords','card','outdoor','dossierClinic']],
   work:['工作','hf_work','sky',['rhythm','quick'],['agenda','lists','study','progress','documents','waiting','resume']],
   own:['自訂','dy_more','dream',['rhythm','quick'],['health','scrap','ask','dayLens']],
   health:['健康','s_report','leaf',['today','quick','health'],['h_symptom','h_vital','dossier','h_period']],
   simple:['極簡','s_sit','sky',['quick'],['ask','find','quick'],true,true],
   pet:['電子寵物','s_wave','dream',['quick','rhythm'],['touch','closet','collect','mem']],
   night:['晚安','s_sleep','deep',['quick','today'],['rest','h_dream','h_relax','h_sleep'],false,true,true],
   kitchen:['廚房','s_cook','cream',['quick','table','food'],['pantry','recipes','table','shop']]
 };
 const mode=()=>Object.hasOwn(profiles,DB.pref('space','life'))?DB.pref('space','life'):'life';
 // The classic layout and all eleven per-mode shortcuts keep their
 // original keys. Never migrate an explicit board or pin list on load.
 const classic=['health','kitchen','agenda','wallet','outfits','travel','parcels'];
 const simpleDay=()=>mode()==='life'&&DB.pref('space_life_cover',true)!==false;
 const def=key=>{
   const a=profiles[mode()];
   return {background:a[2],island:mode()==='life'&&!simpleDay()?classic:a[4],mini:!!a[5],still:!!a[6],mute:!!a[7],board:{},nav2:mode()==='health'?BluuApps.presets.health:BluuApps.presets.life,sceneFraction:57}[key]
 };
 const legacy=new Set(['mini','mute','board','island','nav2','sceneFraction']);
 const keyOf=k=>mode()==='life'&&legacy.has(k)?k:'space_'+mode()+'_'+k;
 const get=k=>DB.pref(keyOf(k),def(k));
 const set=(k,v)=>DB.setPref(keyOf(k),v);
 const privateView=()=>DB.pref('hideSummary',false)===true;
 // Keep recent tools in-memory only. Visiting a tool must not rewrite
 // the entire health database, or leave behind a sensitive trail.
 let history=[];
 const soon=()=>privateView()?[]:history.filter(BluuApps.allowed);
 const visible=k=>Object.hasOwn(JOURNALS,k)?BluuApps.allowed('h_'+k):k==='remind'||!BluuApps.hidden(BluuApps.folder(k));
 const showTile=v=>visible(v.id)&&(!privateView()||['quick','today','rhythm','food'].includes(v.id));
 const recent=()=>{
   if(privateView()||UI.tab==='home'||UI.tab==='apps'||UI.tab==='safe')return;
   const id=BluuApps.currentTool(UI.tab,UI.sub);
   if(!id)return;
   const keys=soon();
   if(keys[0]!==id)setRecent([id,...keys.filter(k=>k!==id)].slice(0,5))
 };
 function setRecent(ids){history=ids}
 function prefs(){
   const v=get('board')||{},old=mode()==='life'&&v.walk&&!v.today;
   // A saved 3.x board is already an explicit arrangement.
   const on=mode()==='life'&&v.today&&!v.rhythm?['today','quick']:profiles[mode()][3];
   const order=[...on,...Object.keys(lifeParts).filter(id=>!on.includes(id))];
   return order.map((id,i)=>({
     id,i:v[id]?.i??(old?(i<2?i-2:i+16):i),
     off:v[id]?.off??!on.includes(id),wide:v[id]?.wide??!['walk','food'].includes(id)
   })).sort((a,b)=>a.i-b.i)
 }
 function apply(sync=false){
    const root=document.documentElement,a=mode(),theme=get('background');
    const tint=Object.hasOwn(themes,theme)?theme:'sky';
    if(root.dataset.space!==a)root.dataset.space=a;
    if(root.dataset.tint!==tint)root.dataset.tint=tint;
    window.BluuAppearance?.apply(root.dataset.tint);
    root.classList.toggle('moreContrast',DB.pref('contrast3',false));
    root.classList.toggle('hideSummary',privateView());
    if(sync){Snd.mute(!!get('mute'));if(!Snd.on)Voice.stop();Life.motion()}
 }
 const layer=(act,key,icon,name)=>h`<button data-a="${act}" class="spaceSelector" aria-pressed="${mode()===key}">
   ${img(icon)}<span>${name}模式</span>${mode()===key?ic('check'):''}</button>`;
 function open(){
   const o={panelKey:'mode',title:'首頁模式',body:()=>h`<div class="spaceModes">${Object.entries(profiles).map(([k,[n,p]])=>layer('spaceChoose:'+k,k,p,n))}</div>
    ${head2(profiles[mode()][0]+'模式設定')}
    <div class="spaceTints">${Object.entries(themes).map(([id,n])=>h`<button aria-pressed="${get('background')===id}" data-a="spaceTint:${id}"><i data-color="${id}">${get('background')===id?ic('check'):''}</i>${n}</button>`)}</div>
    ${visible('travel')?sw('spaceToggle:mini',!get('mini'),'首頁顯示小屋'):''}
    ${mode()==='life'?sw('dayCover',simpleDay(),'精簡首頁','保留自訂捷徑與排列'):''}
    ${sw('spaceToggle:still',!get('still'),'介面動態',DB.pref('reduce',false)?'已開啟減少動態效果':'')}
    ${sw('spaceToggle:mute',!get('mute'),'操作音效')}
    ${Sheet.st.some(d=>d.panelKey==='home')?'':jump('apSettings','tune','卡片、快捷與導覽')}
    ${Sheet.st.some(d=>d.panelKey==='modules')?'':jump('spaceModules','layers','管理工具')}
    ${btn('spaceReset','還原本模式預設值','g wide sm')}`,foot:()=>btn('close','完成','wide','check')};
   Sheet.open(o);window.BluuAppearance?.prime()
 }
 function repaint(){
   apply(true);if(UI.tab==='home'&&Stage.ok)Stage.env(1);UI.render();Sheet.refresh()
 }
 ACTS.dayCover=()=>{if(mode()==='life'){set('cover',!simpleDay());repaint()}};
 ACTS.spaceChoose=id=>{if(Object.hasOwn(profiles,id)){DB.setPref('space',id);Life.editing=false;repaint()}};
 ACTS.spaceReset=()=>ask2('還原這個模式？','只重設這個模式的外觀和排列','還原',()=>{
    for(const k of ['island','nav2','mini','mute','board','background','dayTint','still','sceneFraction','tracking','fastLogs','desktop','timeSlots','cover','browse'])DB.del('pref',keyOf(k));
    repaint()
 });
 ACTS.spaceTint=id=>{if(Object.hasOwn(themes,id)){set('background',id);repaint()}};
 ACTS.spaceToggle=key=>{if(['mini','mute','still'].includes(key)){set(key,!get(key));repaint()}};
 ACTS.space=open;
 ACTS.spaceGlobal=k=>{
    if(!['hideSummary','contrast3'].includes(k))return;
    DB.setPref(k,!DB.pref(k,false));if(k==='hideSummary'&&privateView()){window.BluuActions?.clear();setRecent([]);Ask.clearPrivate();window.BluuFind?.clear()}
    repaint()
 };
 ACTS.spaceClearRecent=()=>{setRecent([]);UI.render()};
 const daily={
   med:['用藥紀錄','hf_bottle','go:health:med','尚未設定用藥計畫'],
   water:['飲水紀錄','hf_sip','log2:water','記下今天喝的飲品'],
   sleep:['睡眠日誌','hf_skybed','log2:sleep','記錄昨晚的休息情況'],
   mood:['今日心情','hf_bloom','log2:mood','今天過得怎麼樣？'],
   skin:['護膚日誌','hf_mirror','go:skin:diary','查看今天的護理'],
   oral:['口腔照護','hf_tooth','go:routine:oral','刷牙、牙線與清潔'],
   habit:['日常照護','hf_steps','go:routine:plan','查看照護安排'],
   journal:['生活筆記','hf_postnote','log2:journal','記下今天的小事'],
   symptom:['身體感受','hf_kit','log2:symptom','補充身體狀況'],
   vital:['生理數據','hf_pulse','log2:vital','記下量測結果']
 };
 const tracked=()=>{const ids=get('tracking');return Array.isArray(ids)&&ids.length?ids.filter(k=>Object.hasOwn(daily,k)):['med','water','sleep']};
 function tasks(inBrief=false){
   const day=today(),hide=privateView();
   const list=tracked().filter(k=>visible(k)).map(k=>{
      const [name,im,cmd,intro]=daily[k];
      if(Vault.locked(k)||hide)return {k,name,im,cmd,locked:true,more:Vault.locked(k)?'已上鎖':'點開查看紀錄'};
      const rows=Health.records(k,day).filter(x=>!x.book&&!DB.isDemo('care',x.id));
      let more=intro,done=!!rows.length,add=k!=='med',planned=true;
      if(k==='med'){
        const pending=Health.due(day).filter(r=>r.kind==='med'&&!DB.isDemo('remind',r.id));
        const checked=rows.filter(x=>['已服用','未服用'].includes(x.tag));
        done=checked.length>0&&!pending.length;
        planned=done||pending.length>0;
        more=pending.length?pending[0].time+' · '+pending.length+' 項待確認':done?'已確認 '+checked.length+' 項':DB.all('remind').some(r=>r.kind==='med'&&!DB.isDemo('remind',r.id))?'今天沒有待確認項目':intro
      }else if(k==='sleep'){
        const latest=rows.find(x=>x.tag==='夜間睡眠'&&x.minutes);
        if(Night.session)return {k,name:Night.session.nap?'午睡計時中':'睡眠計時中',im,cmd:'go:sleep',resume:true,done:!!latest,planned:true,more:'回到計時與提醒'};
        done=!!latest;more=latest?'已記錄 · '+duration2(latest.minutes):intro
      }else if(done){
        more=k==='water'?'今天已記錄 '+rows.length+' 杯':'今天已記錄 '+rows.length+' 次'
      }
      return {k,name,im,cmd,done,more,add,planned}
   });
   const known=list.filter(x=>!x.locked&&x.planned);
   const checked=known.filter(x=>x.done).length;
   return h`<div class="dayTitle"><h2>${inBrief===true?'日常照護':'今日事項'}</h2>${known.length?h`<span class="dayCount" aria-label="已記錄 ${checked} 項，共 ${known.length} 項">${known.length===list.length?checked+' / '+known.length:checked?'已記錄 '+checked+' 項':'尚未記錄'}</span>`:''}
     <button class="dayAdd" data-a="quick">${ic('plus')}快速紀錄</button></div>
    <div class="dayStack">${list.length?list.map(x=>h`<div class="dayTask" data-kind="${x.k}">
      <button data-a="${x.resume?x.cmd:'go:health:'+x.k}" class="dayLead">${img(x.im)}<span>${x.name}<small>${x.more}</small></span></button>
      ${x.locked?icoBtn('go:health:'+x.k,'lock','查看'+x.name):x.add?icoBtn(x.cmd,'plus','新增'+x.name):
         h`<button class="dayReview" data-a="${x.cmd}">${x.resume?'繼續':x.done?'查看':'開啟'}${ic('right')}</button>`}
      ${x.done?h`<span class="dayDone">${ic('check')}</span>`:''}
    </div>`):jump('spaceTracking','tune','選擇今日事項')}</div>`
 }
 ACTS.spaceTracking=()=>{
   const o={title:'今日事項',ids:[...tracked()],body:()=>h`${K.quiet('依點選順序顯示，最多五項')}
    <div class="spacePicks">${Object.entries(daily).filter(([k])=>visible(k)).map(([k,[name,image]])=>h`<button data-a="spacePick:${k}" aria-pressed="${o.ids.includes(k)}">${img(image)}${name}<i>${o.ids.includes(k)?o.ids.indexOf(k)+1:ic('plus')}</i></button>`)}</div>
    ${jump('modules','layers','顯示健康工具')}`,
    foot:()=>btn('spaceTrackSave','套用','wide','check')};
   o.ids=o.ids.filter(k=>visible(k));Sheet.open(o)
 };
 ACTS.spacePick=k=>{
   const o=Sheet.top();if(!o?.ids||!Object.hasOwn(daily,k))return;
   if(o.ids.includes(k))o.ids=o.ids.filter(x=>x!==k);
   else if(o.ids.length<5)o.ids.push(k);else return toast('最多五項');
   Sheet.refresh()
 };
 ACTS.spaceTrackSave=()=>{
   const ids=Sheet.top()?.ids;if(!ids?.length)return toast('請選擇至少一項');
   set('tracking',ids);Sheet.closeAll(true);UI.render()
 };
 function greeting(front=false){
   const d=new Date(),name=profiles[mode()][0],mini=get('mini');
   const add=front&&BluuApps.allowed('quick');
   return h`<header class="greeting spaceTop${front?' leTop':''}">
    <div class="spaceMark">${BluuView.wordmark()}
     <button class="vwDate" data-a="dyBrief" title="查看本週" aria-label="${d.getMonth()+1} 月 ${d.getDate()} 日，查看本週"><time>${d.getMonth()+1} 月 ${d.getDate()} 日</time><time class="brMD">${d.getMonth()+1}/${d.getDate()}</time><span> · 星期${WD[d.getDay()]}</span>${ic('right')}</button>
    </div>
    ${front?h`<button class="ico" data-a="apGlobal" title="全域搜尋" aria-label="全域搜尋">${ic('search')}</button>
     ${add?icoBtn('quick','plus','快速紀錄'):''}`:h`<button class="modePill" data-a="space" aria-label="首頁模式，${name}模式">${name==='電子寵物'?'寵物':name}${ic('vCaret')}</button>
    ${icoBtn('apGlobal','search','全域搜尋')}`}${icoBtn('apSettings','tune','自訂首頁')}
    ${mini&&visible('travel')?icoBtn('mini','expand','展開小屋'):''}
   </header>`
 }
 function quick(){
   return window.BluuDesk?.home()||h`${head2('生活應用','go:apps','全部應用')}${BluuApps.shortcutRow()}`
 }
 function scene(){
   return h`<button class="roomMini" data-a="mini" aria-label="收合小屋" title="收合小屋">${ic('home')}<span>布嚕的小屋</span>${ic('vCaret')}</button>${window.BluuApps?.allowed('mem')&&!privateView()?h`<button class="brShot" data-a="brShot" aria-label="拍下布嚕" title="拍下布嚕">${ic('camera')}</button>`:''}<button class="enter" data-a="go:house">進入小屋${ic('vArrow')}</button>`
 }
 // If a custom bar omits Journal, Home or the first remaining button
 // keeps the same long-press action, announced in the navigation editor.
 function init(){
   apply(true);
   const nav=$('#nav');let timer,tap,held=null;
   const blocked=()=>Sheet.st.length||Edit.on||Player.on||Cook.on;
   const cancel=()=>{clearTimeout(timer);tap=null};
   nav.addEventListener('pointerdown',e=>{
      cancel();held=null;
      const b=e.target.closest('[data-quick-add]');
      if(!b||e.button!==0||!e.isPrimary||blocked())return;
      tap=e;timer=setTimeout(()=>{
        cancel();if(!b.isConnected||document.hidden||blocked())return;
        held=b;ACTS.quick()
      },530)
   });
   nav.addEventListener('pointermove',e=>{if(tap&&Math.hypot(e.clientX-tap.clientX,e.clientY-tap.clientY)>10)cancel()});
   for(const ev of ['pointerup','pointercancel','pointerleave'])nav.addEventListener(ev,cancel);
   addEventListener('blur',cancel);
   document.addEventListener('visibilitychange',cancel);
   nav.addEventListener('contextmenu',e=>{if(e.pointerType==='touch'&&e.target.closest('[data-quick-add]'))e.preventDefault()});
   nav.addEventListener('click',e=>{
     if(held&&e.detail>0&&held===e.target.closest('[data-quick-add]')){e.preventDefault();e.stopImmediatePropagation()}
     held=null
   },true);
   document.addEventListener('keydown',e=>{
      if(e.defaultPrevented||e.isComposing||e.repeat||blocked()||e.target.matches?.('input,textarea,select,[contenteditable=true]'))return;
      if((e.key==='+'&&!e.metaKey&&!e.ctrlKey&&!e.altKey)||((e.metaKey||e.ctrlKey)&&e.shiftKey&&e.key.toLowerCase()==='l')){e.preventDefault();ACTS.quick()}
   })
 }
 Object.assign(lifeParts,{today:'今日事項',quick:'生活應用',rhythm:'時段助手'});
 Object.assign(BluuApps.cards,{today:tasks,quick});
 return {init,mode,simpleDay,get,set,keyOf,def,prefs,visible,tracked,showTile,apply,greeting,scene,privateView,soon,recent,profiles}
})();

// Direct links reuse the original editors, including confirmation & locks.
(()=>{
 const add=a=>BluuApps.add(...a);
 [
  ['quick','快速紀錄','plus','quick',6,'新增、跨日補記','hf_postnote'],
  ['find','全域搜尋','search','apGlobal',7,'搜尋所有已開放的工具與紀錄','s_think'],
  ['relax','自然呼吸','leaf','relax',1,'冥想放鬆','hf_cloudlet'],
  ['sleepClock','睡眠計時','moon','sleepStart',1,'入睡與起床','hf_doze'],
  ['nap','午睡計時','moon','nap2',1,'短暫休息','s_rest'],
  ['night','晚安語音','voice','nightSettings',1,'音效與鬧鐘','s_sleep'],
  ['gear','我的器材','layers','go:move:gear',5,'運動用品','m_co_reach'],
  ['moveAI','AI 客製課程','spark','customAI',5,'個人活動安排','s_think'],
  ['activity','活動紀錄','cal','go:move:log',5,'散步、運動與休息','hf_steps'],
  ['surprise','活動盲盒','dice','surprise',5,'探索課程','s_hop'],
  ['skinPlan','護理計畫','cal','go:skin:plan',4,'晨間和夜間流程','hf_mirror'],
  ['chef','AI 小廚師','spark','go:kitchen:chef',3,'用冰箱找料理','s_cook'],
  ['classes','料理教室','play','go:kitchen:class',3,'跟著食譜學料理','g_k_book'],
  ['imports','匯入食譜','download','go:kitchen:import',3,'照片和料理文字','g_k_link'],
  ['ktools','我的廚具','pot','utensils',3,'可用的烹飪設備','g_k_cook']
 ].forEach(add);
 const extras=[['steps','散步','s_walk',5],['lgadd','活動','m_co_reach',5],['dynew','美食手帳','g_k_diary',3],['reminders','提醒','g_k_cal',0]];
 // Group the original editors. No usage history or health data is needed
 // to order the buttons. Selections are separate for the six home profiles.
 const groupTitles=['常用','健康','照護','生活','日用'];
 const defaults={
   life:'dyNew:agenda dyNew:lists dyNew:wallet dynew water sleep med mood',
   student:'dyNew:agenda dyNew:study dyNew:lists dyNew:progress dyNew:deadline water sleep mood',
   work:'dyNew:agenda dyNew:progress dyNew:lists dyNew:waiting dyNew:wallet steps sleep water',
   family:'dyNew:chores dyNew:parcels dyNew:shopping dyNew:plants dyNew:wallet dyNew:pets dynew dyNew:agenda',
   trip:'dyNew:agenda dyNew:wallet dyNew:lists dynew lifeColor water sleep steps',simple:'water sleep mood steps',
   night:'sleep dream relax mood water habit reminders journal',
   health:'med vital symptom visit water sleep period gut',
   pet:'steps lgadd lifeColor mood dream relax dynew lifeSave:later',
   kitchen:'dynew water lifeSave:later journal reminders lifeNewTask gut mood'
 };
 const category=id=>id.startsWith('dyNew:')?4:'water med sleep period symptom vital visit gut'.split(' ').includes(id)?1:
   'eyes oral skin habit relax environment steps lgadd'.split(' ').includes(id)?2:3;
 const words={
   water:'喝水 水杯 飲料 咖啡 飲品',med:'吃藥 服藥 藥品 藥物 藥房',sleep:'休息 入睡 起床 午睡 晚安 補眠 睡覺',
   mood:'情緒 心情日記 感受',period:'經期 月經 生理期 週期',symptom:'不舒服 不適 身體感受',visit:'看診 醫療 門診 回診',
   skin:'護膚 肌膚 保養',gut:'排便 消化',oral:'牙齒 刷牙',eyes:'眼睛 視力',habit:'清潔 家務 作息',
   journal:'日記 手帳',relax:'冥想 呼吸',steps:'步數 走路 遛狗',lgadd:'運動 健身 伸展',dynew:'餐點 料理 三餐 早餐 午餐 晚餐 飲食 拍照 吃飯',
   lifeColor:'顏色 心情',reminders:'鬧鐘 通知',lifeNewTask:'待辦','lifeSave:later':'稍後看 書籤'
 };
 const fold=x=>String(x||'').normalize('NFKC').toLowerCase().replace(/\s/g,'');
 function picker(){
   const care=Object.entries(JOURNALS).filter(([k])=>!Health.hidden(k)&&BluuApps.allowed('h_'+k)).map(([k,[n]])=>['log2:'+k,n,healthArt[k]]);
   const base=[...care,...extras.filter(x=>!BluuApps.hidden(x[3]))];
   if(!BluuApps.hidden(6))base.push(...(window.BluuLife?.extras?.()||[]));
   base.push(...(window.BluuDay?.quick()||[]));
   const rows=base.map(([cmd,n,p])=>{
     const id=cmd.replace(/^log2:/,'');
     return {cmd,n,p,id,group:category(id),find:fold([n,words[id],JOURNALS[id]?.[2],id,id.startsWith('dyNew:')?BluuApps.data.get(id.slice(6))?.hint:''].join(' '))}
   });
   const mode=BluuSpace.mode(),map=new Map(rows.map(x=>[x.id,x])),stored=BluuSpace.get('fastLogs');
   const pinRows=rows.filter(x=>x.id!=='lifeBatch');
   const usable=a=>[...new Set(a)].filter(k=>map.has(k)&&k!=='lifeBatch').slice(0,8);
   const saved=Array.isArray(stored)?usable(stored):[],preset=usable((defaults[mode]||defaults.life).split(' '));
   if(!preset.length)preset.push(...pinRows.slice(0,8).map(x=>x.id));
   const logDate=BluuRecords.entryDate();
   const o={title:logDate?'補記 · '+logDate:'快速紀錄',protected:true,stagePause:true,logDate,chosen:saved.length?saved:preset,view:0,q:'',rows:pinRows,mode,preset,
    tools:()=>icoBtn('logArrange','tune','編輯常用'),
    body:()=>h`<div class="fastLog">
     <label class="apFind">${ic('search')}<input type="search" id="fastQuery" autocomplete="off" placeholder="找紀錄，例如喝水" aria-label="搜尋紀錄類型" enterkeyhint="search" data-i="logQuery" value="${o.q}"></label>
     <div class="logTabs" role="group" aria-label="紀錄分類">${groupTitles.map((n,i)=>h`<button data-a="logGroup:${i}" aria-pressed="${!o.q&&o.view===i}">${n}</button>`)}</div>
     <div id="logResults"></div>
     <div class="logExtras">${window.BluuLife?.quick?.()||''}</div></div>`,
    after(){
      const f=$('#fastQuery');
      f.onkeydown=e=>{
        if(e.key!=='Enter'||e.isComposing||e.keyCode===229)return;
        e.preventDefault();
        const b=$('#logResults button');
        if(b&&o.result.length===1&&fold(o.q))b.click();else b?.focus()
      };
      o.draw()
    },
    draw(){
      const t=fold(o.q);
      o.result=t?rows.filter(x=>x.find.includes(t)):o.view?pinRows.filter(x=>x.group===o.view):o.chosen.map(id=>map.get(id));
      $('.logExtras').hidden=!!t;
      $$('.logTabs button').forEach((b,i)=>b.setAttribute('aria-pressed',String(!t&&i===o.view)));
      $('#logResults').innerHTML=val(o.result.length?h`<div class="apIcons quickGrid">${o.result.map(x=>h`<button data-a="${x.cmd}">${img(x.p)}<span>${x.n}</span></button>`)}</div>`:
        h`<p role="status">${t?'沒有相符的紀錄':'這裡還沒有項目'}</p>${btn(t?'logClear':'logArrange',t?'清除搜尋':'編輯常用','s sm')}`)
    }
   };
   return o
 }
 ACTS.quick=()=>Sheet.open(picker());
 ACTS.logQuery=v=>{const o=Sheet.top();o.q=v;o.draw()};
 ACTS.logClear=()=>{const f=$('#fastQuery');f.value='';ACTS.logQuery('');f.focus()};
 ACTS.logGroup=i=>{
   const o=Sheet.top();if(!groupTitles[i])return;
   o.view=+i;$('#fastQuery').value='';ACTS.logQuery('')
 };
 ACTS.logArrange=()=>{
   const parent=Sheet.top(),{mode,rows}=parent;
   const o={title:'編輯常用',protected:true,parent,chosen:[...parent.chosen],
    body:()=>h`<p class="note">${BluuSpace.profiles[mode][0]}模式 · 依點選順序排列</p>
    <div class="apIcons quickGrid logPick">${rows.map(({id,n,p},i)=>{
      const at=o.chosen.indexOf(id);
      return h`<button data-a="logPin:${i}" aria-pressed="${at>=0}">${img(p)}<span>${n}</span>${at>=0?h`<i aria-hidden="true">${at+1}</i>`:''}</button>`
    })}</div>`,
    foot:()=>h`${btn('logDefault','還原預設','s')}<button class="btn" data-a="saveLogPins" ${o.chosen.length?'':'disabled'}>完成 · ${o.chosen.length} / 8</button>`};
   Sheet.open(o)
 };
 ACTS.logPin=i=>{
   const o=Sheet.top(),row=o.parent.rows[i];if(!row)return;
   const a=o.chosen,j=a.indexOf(row.id);
   if(j>=0)a.splice(j,1);else if(a.length<8)a.push(row.id);else return toast('最多 8 項，先取消一項');
   Sheet.refresh()
 };
 ACTS.logDefault=()=>{
   const o=Sheet.top();o.chosen=[...o.parent.preset];Sheet.refresh()
 };
 ACTS.saveLogPins=()=>{
   const o=Sheet.top(),p=o.parent;
   if(!o.chosen.length||BluuSpace.mode()!==p.mode)return;
   BluuSpace.set('fastLogs',o.chosen);Object.assign(p,{chosen:o.chosen,q:'',view:0});Sheet.close()
 };
})();

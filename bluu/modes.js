'use strict';
/* Opt-in temporary presentation. Never writes a health entry, changes a
   schedule, unlocks a costume, or replaces the user's home arrangement. */
const BluuModes=window.BluuModes=(()=>{
 const K=BluuKit,H=BluuHome,T=BluuTravel,C=BluuCare;
 const {select,group,input,check,row,quiet,form,tag}=K;
 const {values,text}=H;
 const things={
  water:['飲水','s_water','go:health:water','water'],
  sleep:['晚安','s_sleep','go:sleep','sleep'],
  mood:['心情','s_love','go:health:mood','mood'],
  period:['月汐','hf_warmth','go:health:period','period'],
  skin:['肌膚','hm_dropper','go:skin','skin'],
  visit:['就醫準備','hf_board','go:dossier:prep','visit'],
  contact:['聯絡簿','hf_book','go:dossier:contact','visit'],
  card:['緊急卡','hf_card','go:dossier:card','visit'],
  med:['用藥','hf_bottle','go:health:med','med'],
  vital:['數據','hf_report','go:health:vital','vital'],
  symptom:['症狀','hf_scope','go:health:symptom','symptom'],
  trip:['旅行','hm_luggage','go:travel'],
  eyes:['用眼','hf_look','go:routine:eyes','eyes'],
  plan:['照護清單','hf_steps','go:routine:plan','habit'],
  focus:['專注','hf_exam','focusTimer:habit','habit'],
  notices:['通知中心','hf_clock','reminders'],
  day:['生活用品','hm_refill','go:storage:stock'],
  sky:['環境日誌','hf_meter','go:health:environment','environment'],
  aid:['就醫溝通','hf_call','hfAid'],
  walk:['散步','s_walk','trWalk'],
  listen:['放鬆','s_rest','go:health:relax','relax'],
  diary:['手帳','s_book','go:health:journal','journal']
 };
 const actions={
   soft:['安靜小憩',['zen_lights','zen_paws','zen_breeze','zen_drift','zen_scent']],
   focus:['書桌時光',['learn_cards','learn_type','learn_pencil','learn_timer','learn_tidy','learn_mark']],
   explore:['旅行準備',['trip_camera','trip_atlas','trip_letter','trip_autumn']],
   cozy:['居家日常',['toy_bear','toy_hare','toy_windmill','toy_bubbles']],
   care:['整理資料',['care_time','care_towel','learn_mark','learn_tidy']]
 };
 const designs={
   cold:['感冒照護','hf_cocoa','症狀、飲水、休息','依需要查看原有的照護安排。','bed','night','soft',['symptom','water','sleep','med']],
   cycle:['經期照護','hf_warmth','月汐、用品、感受','留下感受，或查看日常用品。','bed','floral','soft',['period','day','mood','sleep']],
   rest:['休息模式','hf_doze','放鬆、晚安與音景','可以讓一般提醒暫停一會兒。','bed','night','soft',['sleep','listen','mood']],
   travel:['旅行照護','hm_luggage','手帳、聯絡簿、溝通卡','出發前核對隨身用品和聯絡方式。','living','acorn','explore',['trip','contact','aid','card']],
   exam:['考試期間','hf_exam','專注、用眼、心情','從短時間的專注或休息開始。','study','sprout','focus',['focus','eyes','mood','sleep']],
   work:['工作期間','hf_work','用眼、照護清單、飲水','安排一段安靜的時間。','study','garden','focus',['eyes','plan','focus','water']],
   season:['換季照護','hf_sunrain','天氣、日常清潔與肌膚','出門前查看當地天氣，準備合適用品。','living','duck','cozy',['sky','skin','day','plan']],
   visit:['就醫期間','hf_ward','準備清單、院所與用藥','先整理想詢問醫師的問題。','study','nurse','care',['visit','contact','med','symptom']],
   custom:['自訂照護','hf_mix','自己選擇需要的工具','選一組適合今天的工具。','living','classic','cozy',['water','mood','plan']]
 };
 const zones={living:'客廳',bed:'臥室',study:'書房',kitchen:'廚房',gym:'運動教室'};
 const duration=[['60','1 小時'],['120','2 小時'],['240','4 小時'],['480','8 小時'],['today','今天結束'],['until','指定時間'],['off','手動結束']];
 const modeKeys=Object.keys(designs),slots=Object.keys(things);
 const modeName=x=>x.custom||designs[x.id][0];
 const canUse=k=>Object.hasOwn(things,k)&&(!things[k][3]||!Health.hidden(things[k][3]));
 const show=k=>canUse(k)&&(!things[k][3]||!Vault.locked(things[k][3]));
 const knows=id=>Album.has(BluuBook.byId.get(id));
 const looks=()=>BluuBook.cats.looks?.filter(e=>Album.has(e))||[];
 const isLook=id=>typeof id==='string'&&id.startsWith('look_')&&knows(id)&&BluuBook.byId.get(id)?.cat==='looks';
 const load=()=>DB.pref('careMode',null);
 const valid=x=>!!x&&Object.hasOwn(designs,x.id)&&Array.isArray(x.tools)&&x.tools.length<=5&&x.tools.every(k=>Object.hasOwn(things,k))&&
    typeof x.custom==='string'&&x.custom.length<=24&&Number.isSafeInteger(x.start)&&Number.isSafeInteger(x.end)&&
    (!x.end||x.end>x.start)&&(!x.zone||Object.hasOwn(zones,x.zone))&&(!x.idle||Object.hasOwn(actions,x.idle))&&
    ['display','quiet','private','keep'].every(k=>typeof x[k]==='boolean');
 const active=x=>valid(x)&&(!x.end||Date.now()<x.end);
 let mode=null,look=null,skipDress=false,timer=null,restoreZone='',ready=false;
 const current=()=>mode&&(!mode.end||Date.now()<mode.end)?mode:null;
 const pauseAlerts=()=>!!current()?.quiet;
 const prefersCalm=()=>current()?.idle==='soft';
 const returnZone=()=>current()?.zone||'living';
 const inRoom=()=>ready&&['house','home'].includes(UI.tab)&&!Player.on&&!Cook.on&&!Edit.on&&!window.BluuShowcase?.page()&&!Album.live;
 const outfit=o=>!skipDress&&look&&current()&&inRoom()?look:o;
 const manual=()=>{if(current())skipDress=true};
 const candidates=x=>actions[x?.idle]?.[1].filter(id=>CLIPS[id]&&CLIPS[id].n!==Brain.label)||[];
 const idle=()=>{
    if(!mode||!inRoom()||Brain.cur||Brain.place||Brain.mode!=='life'||Brain.reduce||Brain.A?.sleep>.1||Brain.attn>0||W.scene!=='home')return false;
    const x=current();if(!x?.idle||x.zone&&W.zone!==x.zone||Math.random()>(x.idle==='soft'?.7:.48))return false;
    const a=candidates(x);
    if(!a.length)return false;
    const id=pick(a);
    return Brain.start(2,CLIPS[id].n,B.one(id),{careMode:x.id})
 };
 const until=x=>!x.end?'手動結束':(ymd(new Date(x.end))===today()?'':ymd(new Date(x.end))+' ')+BluuNotices.clock(x.end)+' 結束';
 const outfitName=x=>isLook(x.look)&&!(mode===x&&skipDress)?BluuBook.byId.get(x.look).name:'原有穿搭';
 const zoneName=x=>x.zone?zones[x.zone]:'原有房間';
 const behaviour=x=>x.idle?actions[x.idle][0]:'日常作息';
 function schedule(){
   clearTimeout(timer);
   if(!mode?.end)return;
   const delay=mode.end-Date.now();
   if(delay>0){timer=setTimeout(schedule,Math.min(delay+20,30*60000));return}
   stop(false)
 }
 const apply=x=>{
   mode=x;
   skipDress=false;
   look=x&&isLook(x.look)?cleanLook(BluuBook.byId.get(x.look).wear):null;
   schedule();Life.motion()
 };
 function init(){
   ready=true;const x=load();
   if(active(x)&&x.keep)apply(x);
   if(x&&!current())clear();
   document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule()});
 }
 function clear(){
   return !load()||(!DB.outdated()&&Vault.commit([['pref/careMode',null]]))
 }
 function stop(manualStop){
   const old=mode;if(!old)return;
   const ok=clear();apply(null);
   const room=restoreZone;restoreZone='';
   if(manualStop)Sheet.closeAll(true);
   if(Stage.ok&&inRoom()&&W.zone===old.zone&&W.scene==='home'&&old.zone!==room&&
      (!Brain.cur||Brain.cur.p<=2||Brain.cur.o.careMode))Brain.goZone(room||'living',{p:2});
   if(manualStop){UI.render();toast(ok?'已回到日常模式':'已結束這次照護，本機設定未能更新。')}
   else if(UI.tab==='well'||UI.tab==='health'||UI.tab==='home')UI.soft();
   BluuNotices.tick()
 }
 const endAt=(span,ymdValue,hm)=>{
   if(span==='off')return 0;
   if(span==='today')return +new Date(T.shift(today(),1)+'T00:00:00');
   if(span==='until'){
      if(!T.date(ymdValue)||!T.time(hm))throw Error('請填寫結束日期及時間。');
      const d=new Date(ymdValue+'T'+hm);
      if(!Number.isFinite(+d)||+d<=Date.now()||ymd(d)!==ymdValue||pad2(d.getHours())+':'+pad2(d.getMinutes())!==hm)throw Error('請選擇今天稍後或未來的時間。');
      return +d
   }
   if(!duration.some(([k])=>k===span))throw Error('請重新選擇時長。');
   return Date.now()+Number(span)*60000
 };
 const start=(x,prior)=>{
   if(!active(x)||!ready)throw Error('這份照護設定已失效。');
   if(load()!==prior||DB.outdated())throw Error('裝置上的設定已變更，請重新整理。');
   if(x.keep?!Vault.commit([['pref/careMode',{id:'careMode',v:x}]]):!clear())throw Error('裝置無法儲存變更。');
   if(!mode)restoreZone=Stage.ok&&W.scene==='home'?W.zone:'living';
   apply(x);
   UI.go('home','','',{top:true});
   toast('已開啟照護模式')
 };

 const preferredLook=id=>{
    const [,,,,,outfitId]=designs[id],pick='look_'+outfitId;
    if(isLook(pick))return pick;
    return ({cycle:'look_night',travel:'look_garden',exam:'look_classic',visit:'look_garden'})[id]||''
 };
 const summary=x=>text(zoneName(x),outfitName(x),behaviour(x));
 const templates=(id,m=designs[id])=>h`<button class="modeChoice mc_${id}" data-a="${'modeEdit:'+id}" aria-pressed="${current()?.id===id}">
      ${img(m[1])}<span><b>${m[0]}</b><small>${m[2]}</small></span>
   </button>`;
 const configured=(key)=>{
    const id=Object.hasOwn(designs,key)?key:'custom',d=designs[id],pr=load(),old=current(),sample=old?.id===id?old:null;
    const [,,,tip,zone,,idle,tools]=d;
    const base=sample||{id,custom:'',tools,display:true,quiet:id==='rest',private:['cycle','cold','visit'].includes(id),keep:false,
       idle,zone,look:preferredLook(id)};
    const update=()=>{
       const o=Sheet.top();if(!o?.modeEditor)return;
       const f=document.getElementById(o.id);if(!f)return;
       const fields=f.elements;
       const u=f.querySelector('[data-end-time]');
       u.hidden=fields.span.value!=='until';for(const el of u.querySelectorAll('input'))el.disabled=u.hidden;
       const tray=f.querySelector('.modeSelect');
       const n=C.ticks(f,'pick').length;
       tray.querySelector('output').textContent=n+' / 5';
       const label=f.querySelector('.modeSample');
       const look=fields.look.value;
       label.innerHTML=val(h`${isLook(look)?toyImg(look):img(d[1])}<div><b>${modeName({...base,custom:values(fields.custom?.value,24)})}</b>
            <small>${summary({zone:fields.zone.value,idle:fields.idle.value,look})}</small>
            <p>${fields.quiet.checked?'暫緩一般提醒':'沿用通知設定'}　${fields.display.checked?'顯示捷徑':'隱藏捷徑'}</p>
        </div>`)
    };
    const e=sample?.end?new Date(sample.end):new Date(Date.now()+7200000);
    const v=sample?(sample.end?'until':'off'):id==='rest'?'60':id==='work'||id==='exam'?'120':'today';
    const all=slots.filter(canUse);
    const options=all.map(t=>[t,things[t][0]]);
    form(d[0],()=>h`<div class="modeEditor">
       <div class="modeSample"></div><p class="envCaption">${tip}</p>
       ${id==='custom'?input('custom','自訂模式名稱',base.custom,'text',{ph:'例如　陪家人回診',maxlength:24,input:'modeTry'}):''}
       ${select('span','維持多久',duration,v,'modeTry')}
       <div data-end-time>${group(input('endDay','結束日期',ymd(e),'date',{req:true,min:today()}),input('endTime','結束時間',pad2(e.getHours())+':'+pad2(e.getMinutes()),'time',{req:true}))}</div>
       ${group(select('zone','首頁房間',[['','沿用平時'],...Object.entries(zones)],base.zone,'modeTry'),
          select('idle','待機動作',[['','平時作息'],...Object.entries(actions).map(([a,[n]])=>[a,n])],base.idle,'modeTry'))}
       ${select('look','暫時換裝',[['','原有穿搭'],...looks().map(o=>[o.id,o.name])],isLook(base.look)?base.look:'','modeTry','只使用已收藏造型。手動換裝優先。減少動態效果開啟時不播放隨機動作。')}
       <div class="modeSelect"><output></output>${C.choices('pick','常用工具',options,base.tools)}</div>
       ${check('display','在首頁顯示照護捷徑',base.display,'1','modeTry')}
       ${check('private','首頁只顯示「照護模式」，隱藏名稱與工具',base.private)}
       ${check('quiet','暫緩一般生活提醒',base.quiet,'1','modeTry')}
       ${quiet((BluuNotices.rules().always?'未靜音的用藥和就醫提醒照常發出。':'依通知中心設定，用藥與就醫提醒也會暫緩。')+'獨立鬧鐘和計時器照常運作。')}
       ${check('keep','下次開啟時繼續這個模式',base.keep)}
       ${quiet('勾選後，名稱、選項與結束時間會保留在這台裝置，直至模式結束。這些設定沒有日誌密碼保護。')}
       ${old&&old!==sample?quiet('開啟後會結束現有照護模式，保留你的日誌和排程。'):''}
    </div>`,(v,f,o)=>{
       if(o.closed||Sheet.top()!==o||current()!==old)throw Error('目前模式已有變更，請重新開啟。');
       const tools=C.ticks(f,'pick').filter(canUse);
       if(!tools.length||tools.length>5)throw Error('請選擇 1 至 5 項常用工具。');
       if(v.look&&!isLook(v.look))throw Error('請選擇已收藏的造型。');
       const x={id,custom:id==='custom'?values(v.custom,24):'',tools,zone:v.zone,idle:v.idle,look:v.look,
          display:!!v.display,private:!!v.private,quiet:!!v.quiet,keep:!!v.keep,start:Date.now(),end:endAt(v.span,v.endDay,v.endTime)};
       start(x,pr)
    },{protected:true,button:sample?'套用變更':'開啟模式',icon:'check',after:(f,o)=>{
       if(!o.modeEditor){o.modeEditor=true;f.addEventListener('change',update)}
       update()
    }})
 };
 const tools=x=>h`<nav class="modeTools" aria-label="模式捷徑">${x.tools.filter(show).map(k=>{
    const [n,pic,a]=things[k];return h`<button data-a="${a}">${img(pic)}<small>${n}</small></button>`
 })}</nav>`;
 const home=()=>{
   const x=current();if(!x?.display||Life.editing)return '';
   const priv=x.private||x.id==='cycle'&&Vault.locked('period')||x.id==='visit'&&Vault.locked('visit');
   return h`<section class="modeStrip">
     <button data-a="go:well">${ic('leaf')}<span>${priv?'照護模式':modeName(x)}</span><small>${until(x)}</small>${ic('right')}</button>
     ${priv?'':tools(x)}
   </section>`
 };
 const activeCard=x=>h`<section class="modeActive">
    <div class="modeSample">
      ${isLook(x.look)&&!skipDress?toyImg(x.look):img(designs[x.id][1])}
      <div><small>照護中 · ${until(x)}</small><b>${modeName(x)}</b>
        <small>${summary(x)}</small><p>${x.quiet?'暫緩一般生活提醒':'通知依照平常設定'}</p>
      </div>
    </div>
    ${tools(x)}
    ${row(btn('modeEdit:'+x.id,'調整','s','tune'),btn('modeEnd','結束模式','','check'))}
    ${x.tools.some(v=>!show(v))?quiet('隱藏或上鎖的工具不顯示在捷徑上。'):''}
 </section>`;
 PAGES.well=()=>{
   const x=current();
   return h`<div class="modePage">
     ${back('go:health','健康中心')}
     ${title2('CARE','照護模式',icoBtn('ntPrefs','bell','通知設定'))}
     ${x?activeCard(x):h`<div class="modeNote">${img('hf_mix')}<span><b>選一種今天的步調</b>
       <p>調整首頁工具和布嚕的日常。隨時可以結束，原本的排列會保留。</p></span></div>`}
     ${head2(x?'切換模式':'我的生活')}
     <div class="modeGrid">${modeKeys.map(i=>templates(i))}</div>
     ${quiet('依自己的需要選擇。照護模式不推斷疾病、不更改醫囑，也不會替你寫入日誌。')}
     ${jump('ntPrefs','bell','通知中心','安靜時段、分類靜音與摘要')}
   </div>`
 };
 const healthLink=()=>h`<button class="wellLink" data-a="go:well">${img('hf_mix')}
    <span>照護模式</span><small>${current()?until(current()):'選擇今天的安排'}</small>${ic('right')}</button>`;
 ACTS.modeEdit=configured;ACTS.modeTry=()=>document.querySelector('.modeEditor')?.closest('form')?.dispatchEvent(new Event('change'));
 ACTS.modeEnd=()=>stop(true);
 BluuApps.add('modes','照護模式','leaf','go:well',3,'休息、旅行、工作、考試、就醫、感冒、經期、換季、自訂','hf_mix','照護');
 return {current,modeKeys,things,designs,actions,active,valid,endAt,init,schedule,home,healthLink,returnZone,prefersCalm,pauseAlerts,outfit,idle,manual,candidates,configured,stop}
})();

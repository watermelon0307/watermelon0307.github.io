'use strict';
// Search the installed courses locally. The filter belongs to one open
// browser, so an empty result never changes future suggestions or logging.
const BluuMovement=window.BluuMovement=(()=>{
 const groups=Object.keys(classGroups),favorites=()=>DB.pref('favc',[]);
 let group='全部',more=false,lastSurprise='';
 // A representative movement differentiates courses inside a shared room.
 const signature={
   morning:'co_reach',desk:'co_wrist',freeten:'da_sway',yogabasic:'yo_down',yoganight:'yo_child',treeyoga:'yo_tree',
   pilates1:'mv_hundred',pilates2:'mv_bridge',homefit:'mv_squat',dumbbell:'mv_curl',bandback:'mv_row',
   stepbeat:'co_march',lowimpact:'mv_step',happyjump:'mv_jack',kpop:'da_kpop',jpop:'da_jpop',freedance:'da_free',
   balance5:'mv_balance',coord:'mv_twist',necksit:'mv_neck',shoulder10:'co_shoulder',wristdraw:'co_wave',
   full10:'mv_side',full15:'yo_cat',officechair:'mv_leg',beforewalk:'mv_calf',lying10:'mv_hugknee',calfroll:'mv_roll'
 };
 const cover=c=>mvImg(c.mv.includes(signature[c.id])?signature[c.id]:c.mv.find(m=>m!=='co_ready')||c.mv[0]);
 const three=matchMedia('(min-width:700px) and (max-width:1039px), (min-width:1440px)');
 const take=()=>three.matches?6:4;
 const gearLabel=c=>{
    const gs=courseGear(c);
    return gs.length?gs.map(gearName).join('、'):'不用器材'
 };
 function ready(c){const have=new Set(DB.pref('gear',[]));return courseGear(c).every(k=>have.has(k))}
 function cards(){
   const list=classGroups[group]||scenes;
   const all=allCourses(),n=list.length,max=take();
   return h`<div class="coverGrid">${list.slice(0,more?n:max).map(k=>{
    const [,name,desc,m]=catOf(k),lessons=all.filter(c=>c.cat===k);
    return h`<button data-a="go:move:cat:${k}">${sceneArt(k,'m_'+m)}<span><b>${name}</b><i>${lessons.length?lessons.length+' 堂':'建立'}</i></span><small>${desc}</small></button>`
   })}</div>${n>max?btn('moreClasses',more?'收合分類':'其餘 '+(n-max)+' 個分類','s wide','down'):''}`
 }
 const groupButton=k=>h`<button data-a="group:${k}" aria-pressed="${k===group}">${k}</button>`;
 const quick=(act,im,name)=>h`<button data-a="${act}">${img('dy_'+im)}<span>${name}</span></button>`;
 PAGES.move=()=>{
   const c=todayCourse()||COURSE[0],favorite=favorites().includes(c.id);
   return h`<div class="mvHub">
   ${title2('MOVE','動一動',h`<div class="mvTools">${icoBtn('mvFind','search','搜尋課程')}${icoBtn('go:move:log','cal','活動紀錄')}</div>`)}
   <div class="mvToday">
   ${window.BluuResume?.link('move')||''}
   <section class="spotlight">${sceneArt(c.cat,cover(c))}
     <div><small>${ic('vSpark')}今日推薦</small><h2>${c.n}</h2><p>${c.min} 分鐘　·　${c.mv.length} 個動作</p>
      ${btn('start:'+c.id,'開始活動','sm','play')}
      <button class="infoBtn" data-a="course:${c.id}">課程說明${ic('right')}</button>
     </div>
     <button aria-label="收藏今日課程" aria-pressed="${favorite}" class="mvLike" data-a="mvLike:${c.id}">${ic('heart')}</button>
   </section>
   <div class="twins">
    ${jump('customAI','vSpark','AI 客製課程','依今天的狀態安排')}
    ${jump('surprise','dice','活動盲盒','換種方式動一動')}
   </div>
   </div>
   <section class="mvExplore">
    ${head2('探索課程','mvFind','全部課程')}
    <div class="segments" role="group" aria-label="活動分類" style="--count:${groups.length};--sel:${groups.indexOf(group)}">${groups.map(groupButton)}</div>
    <div id="classes">${cards()}</div>
   </section>
   <section class="mvOwned"><h2>我的活動</h2>
    <div>${quick('mvFind:fav','later','收藏')}${quick('newcus','rules','自訂課程')}${quick('go:move:gear','duffle','我的器材')}${quick('go:move:log','journal','紀錄')}</div>
    ${DB.all('custom').length?jump('go:move:cat:custom','layers','已建立的課程'):''}
    <p class="note">卡通示範未經專業審核，不適請停止</p>
   </section></div>`
 };
 function show(){
   const host=$('#classes'),seg=$('.mvHub .segments');if(!host||!seg)return;
   seg.style.setProperty('--sel',groups.indexOf(group));
   $$('button',seg).forEach(b=>b.setAttribute('aria-pressed',b.textContent===group));
   host.innerHTML=val(cards())
 }
 three.addEventListener?.('change',()=>{if(!more&&UI.tab==='move'&&!UI.sub)show()});
 ACTS.group=k=>{if(!groups.includes(k))return;group=k;more=false;show()};
 ACTS.moreClasses=()=>{
   more=!more;show();
   const focus=more?$$('.coverGrid button')[take()]:$('[data-a=moreClasses]');
   if(focus){focus.focus({preventScroll:true});focus.scrollIntoView({block:'nearest'})}
 };
 ACTS.surprise=()=>{
    const a=COURSE.filter(c=>c.type!=='walk'&&ready(c));
    const c=pick(a.filter(c=>a.length<2||lastSurprise!==c.id));
    if(c){lastSurprise=c.id;ACTS.course(c.id)}
 };
 const filters={any:'全部器材',free:'免器材',mine:'現有器材'};
 const term=s=>String(s||'').normalize('NFKC').toLowerCase().trim();
 const gearOK=(c,id)=>id==='mine'?ready(c):id==='free'?!courseGear(c).length:true;
 function lookup(o){
   const words=term(o.text).split(/\s+/).filter(Boolean),stars=new Set(favorites());
   return allCourses().filter(c=>
    (!o.fav||stars.has(c.id))&&(!o.mine||c.cat==='custom')&&
    (!o.time||c.min<=o.time)&&gearOK(c,o.gear)&&(!words.length||
      (s=>words.every(w=>s.includes(w)))(term([c.n,catOf(c.cat)[1],c.desc,gearLabel(c),...(c.place||[]),...c.mv.map(mvName)].join(' ')))))
 }
 function rows(list){
   const stars=new Set(favorites());
   return list.map(c=>h`<div class="mvLesson">
    <button class="mvInspect" data-a="course:${c.id}">${sceneArt(c.cat,cover(c))}
    <span><b>${c.n}${stars.has(c.id)?ic('heart'):''}</b><small>${c.min} 分鐘 · ${gearLabel(c)}</small></span></button>
    <button class="mvPlay" aria-label="開始${c.n}" data-a="start:${c.id}">${ic('play')}</button>
   </div>`)
 }
 function results(o){
    const list=lookup(o);
    return h`<div class="mvResultTop"><b role="status">${list.length} 堂課程</b><button data-a="mvClear" type="button">清除條件</button></div>
      ${list.length?h`<div class="mvCourseList">${rows(list.slice(0,o.count))}</div>${list.length>o.count?btn('mvMore','更多課程','s wide','down'):''}`:
       h`<div class="mvBlank">${img('s_sit')}<b>${o.fav&&!favorites().length?'還沒有收藏的課程':'試試其他條件'}</b>${o.mine?btn('newcus','自訂課程','s sm','plus'):''}</div>`}`
 }
 const tag=(k,v,n,pressed)=>h`<button type="button" data-a="mvSet:${k}:${String(v)}" class="chip" aria-pressed="${pressed}">${n}</button>`;
 function hints(o){
    return h`<div role="group" aria-label="時間">${[0,5,10,15].map(v=>tag('time',v,v?v+' 分內':'不限',o.time===v))}</div>
    <div role="group" aria-label="器材">${Object.entries(filters).map(([v,n])=>tag('gear',v,n,o.gear===v))}</div>`
 }
 function paint(o,reset=true){
   if(!o?.mv||!$('#mvHits'))return;
   if(reset)o.count=9;
   const mark=$('#mvFilters');
   if(mark){
     for(const el of $$('button',mark)){
       const [,k,v]=el.dataset.a.split(':');
       el.setAttribute('aria-pressed',String(o[k])===v)
     }
   }
   $('#mvHits').innerHTML=val(results(o));
   if(reset)$('#modal .body').scrollTop=0
 }
 const defaults=()=>({time:0,gear:'any',fav:false,mine:false,text:'',count:9});
 ACTS.mvFind=v=>{
   const o={...defaults(),mv:true,title:'探索課程',fav:v==='fav',live:true,
     body:()=>h`<form class="mvSearch" data-s="mvSubmit">${ic('search')}<input value="${o.text}" name="q" placeholder="課程、動作或器材" aria-label="搜尋課程" autocomplete="off" maxlength="60" data-i="mvQuery" type="search" enterkeyhint="search"></form>
      <div class="mvFilters" id="mvFilters">${hints(o)}
      <div class="mvToggles">${tag('fav',true,'我的收藏',o.fav)}${tag('mine',true,'自訂課程',o.mine)}</div></div>
      <div id="mvHits">${results(o)}</div>`
   };
   Sheet.open(o)
 };
 ACTS.mvQuery=v=>{const o=Sheet.top();if(o?.mv){o.text=v;paint(o)}};
 ACTS.mvSubmit=()=>$('#mvHits .mvInspect')?.focus();
 ACTS.mvClear=()=>{
   const o=Sheet.top();if(!o?.mv)return;
   Object.assign(o,defaults());const input=$('.mvSearch input');input.value='';paint(o);input.focus({preventScroll:true})
 };
 ACTS.mvMore=()=>{
   const o=Sheet.top();if(!o?.mv)return;
   const idx=o.count;o.count+=9;paint(o,false);$$('#mvHits .mvInspect')[idx]?.focus()
 };
 ACTS.mvSet=(k,v)=>{
   const o=Sheet.top();if(!o?.mv)return;
   if(['fav','mine'].includes(k))o[k]=!o[k];
   else if(k==='time'&&[0,5,10,15].includes(+v))o.time=+v;
   else if(k==='gear'&&Object.hasOwn(filters,v))o.gear=v;
   paint(o)
 };
 PAGES['move-cat']=id=>{
   const [k,n,hint,pic]=catOf(id||'daily'),list=allCourses().filter(c=>c.cat===k);
   return h`<div class="mvRooms"><div class="rowHead">${back('bk:move','動一動')}${icoBtn('mvFind','search','搜尋課程')}</div>
    <section class="mvCategory">${sceneArt(k,'m_'+pic)}<div><h1>${n}</h1><p>${hint}</p>
      ${k==='custom'?btn('newcus','組合課程','sm','plus'):h`<small>${list.length} 堂課程</small>`}
    </div></section>
    <div class="mvCourseList">${rows(list)}</div>
    ${list.length?'':h`<p class="note">選幾個喜歡的動作，排成一套</p>`}
    ${head2('其他分類','mvFind:fav','我的收藏')}
    <div class="mvOther">${CATS.filter(x=>x[0]!==k).map(x=>h`<button class="chip" data-a="go:move:cat:${x[0]}">${x[1]}</button>`)}</div>
    <p class="note">卡通示範未經專業審核，不適請停止</p>
   </div>`
 };
 ACTS.mvLike=(id,b)=>{
   if(!getCourse(id))return;
   ACTS.favc(id)
 };
 function stage(){
    const p=Player,phase=p.active(),done=phase==='done';
    const still=Life.noGL&&!Stage.packError;
    const pic=phase==='rest'?'s_sit':done?'s_wave':mvImg(p.cur().m);
    return h`${still?h`<div class="mpPoster">${sceneArt(p.c.cat,pic)}<span>靜態模式</span></div>`:''}
     <div class="stagetop mpHead${done||p.walk||still?'':' hasAngles'}">${icoBtn('pquit','x',p.preview?'離開預覽':'離開課程')}
       <b>${p.preview?'動作預覽':p.c.n}</b>
       ${done||p.preview?'':icoBtn('mpList','list','所有動作')}
     </div>
     ${done||p.walk||still?'':h`<div class="stagebar mpAngle"><div class="seg" role="group" aria-label="觀看角度">
        ${[['front','正面'],['side','側面'],['back','背面'],['360','360°']].map(([key,label])=>h`<button data-a="pview:${key}" aria-pressed="${p.view===key}">${label}</button>`)}
     </div></div>`}`
 }
 const small=(a,icon,label,active,enabled=true)=>h`<button class="cbtn" data-a="${a}"${BluuKit.attr('aria-pressed',active===undefined?null:String(active))}${BluuKit.attr('disabled',!enabled)}>${ic(icon)}<span>${label}</span></button>`;
 function controls(){
   const p=Player,s=p.cur(),m=MOVE[s.m],phase=p.active(),paused=p.phase==='pause';
   const how=p.walk?WALKCUE:mvHow(s.m),rest=phase==='rest',gap=phase==='gap',ready=phase==='ready';
   const line=rest?'準備好了，隨時都能繼續。':gap?'接下來是'+mvName(p.st[p.i+1].m):how[p.hi]||how[0];
   const mentor=paused?'已暫停':rest?'休息中':gap?'下一個動作':ready?'準備中':p.preview?'循環預覽':m[1]+(m[5]?' · '+gearName(m[5]):'');
   const alt=s.o||m[4],swapOK=!!MOVE[alt]&&alt!==s.m&&alt!=='walk'&&!p.walk&&!gap&&!rest;
   return h`<section class="mpContent${p.preview?' isPreview':''}">
    ${p.preview?'':h`<div class="pbar" aria-hidden="true">${p.st.map((x,i)=>h`<i class="${i===p.i?'mpNow':''}" style="--p:${i<p.i?100:i===p.i?p.progress():0}%"></i>`)}</div>`}
    <div class="mpCurrent">
      <div><small>${p.preview?'BLUU MOVE':'動作 '+pad2(p.i+1)+' / '+pad2(p.st.length)}<i>·</i>${mentor}</small>
       <h1 class="mpTitle" aria-live="polite" tabindex="-1">${rest?'休息一下':gap?'換動作':m[0]}</h1>
      </div>
      ${p.preview?h`<span class="mpLoop">${ic('vLoop')} 預覽</span>`:h`<b id="ptime" role="timer" aria-label="剩餘時間">${p.clock()}</b>`}
    </div>
    <button data-a="mpGuide" class="mpCue" aria-label="查看動作說明"><i>${ic('book')}</i><span id="mpLine">${line}</span>${ic('right')}</button>
    <p class="mpNotice">${rest?'活動計時已暫停':p.preview?'預覽不會新增活動紀錄':m[3]}</p>
    <div class="ctl mpControls" role="group" aria-label="播放控制">
      ${p.preview?small('mpReplay','rewind','重播'):h`${small('pprev','prev',p.i?'上一個':'重來')}${small('prest','rest',rest?'結束休息':'休息',rest)}`}
      <button class="play" data-a="ppause" aria-label="${paused?'繼續':'暫停'}">${ic(paused?'play':'pause')}</button>
      ${p.preview?small('pquit','x','離開'):h`${p.walk?small('mpGuide','book','說明'):small('pswap','swap',s.o?'原動作':'替換',undefined,swapOK)}${small('pskip','next',p.i===p.st.length-1?'結束':'下一個')}`}
    </div>
    <div class="mpSub">
      ${p.walk?'':small('pslow','slow',p.speed()+'×',p.slow)}
      ${small('pvo',p.vo?'voice':'mute','講解',p.vo)}
      ${small('pmus','music','音樂',p.mus)}
      ${p.preview?'':small('pquit','stop','結束')}
    </div>
    <p class="mpSource">卡通演示，不舒服時請停止</p>
   </section>`
 }
 function inspect(){
    if(!Player.on||Player.phase==='done'||Sheet.top())return false;
    if(Player.phase!=='pause')Player.toggle();
    return true
 }
 ACTS.mpGuide=()=>{
    if(!inspect())return;
    const id=Player.cur().m,m=MOVE[id];
    Sheet.open({title:m[0],stagePause:true,body:()=>h`<div class="mvCategory">${sceneArt(Player.c.cat,mvImg(id))}
     <div><b>${m[1]}</b><p>${m[5]?gearName(m[5]):'不需要器材'}</p></div></div>
     <ol class="steps mpHow">${(id==='walk'?WALKCUE:mvHow(id)).map((n,i)=>h`<li${BluuKit.attr('aria-current',i===Player.hi?'step':null)}>${n}</li>`)}</ol>
     <p>${m[3]}</p><p class="note">卡通示範未經專業審核</p>`,
     foot:()=>btn('pback','繼續播放','wide','play')})
 };
 ACTS.mpList=()=>{
   if(!inspect()||Player.preview)return;
   Sheet.open({title:'所有動作',stagePause:true,body:()=>h`<p class="note">選擇動作後，再按播放。</p>
     <div class="mpList">${Player.st.map((s,i)=>h`<button data-a="mpSelect:${i}" aria-pressed="${i===Player.i}">${img(mvImg(s.m))}<span><small>${pad2(i+1)}　·　${s.s} 秒</small><b>${mvName(s.m)}</b></span>${ic(i===Player.i?'check':'right')}</button>`)}</div>`,
     foot:()=>btn('pback','繼續播放','wide','play')})
 };
 ACTS.mpSelect=i=>{
    if(!Player.on||!Player.st[i]||Player.phase!=='pause'||Player.preview)return;
    Sheet.close();
    if(+i!==Player.i){Player.move(+i-Player.i);BluuResume.remember()}
    $('#page [data-a=ppause]')?.focus({preventScroll:true})
 };
 ACTS.mpReplay=()=>{
    if(!Player.on||!Player.preview)return;
    Player.phase='go';Brain.pause=false;Player.last=performance.now();
    Player.enter();Player.music()
 };
 // Browser and embedded shells both stop a running lesson when covered.
 function away(){
   if(Player.on&&!['pause','done'].includes(Player.phase))Player.toggle()
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)away()});
 addEventListener('pagehide',away);
 addEventListener('bluu:covered',away);
 document.addEventListener('keydown',e=>{
   if(!Player.on||Sheet.st.length||e.isComposing||e.defaultPrevented||e.ctrlKey||e.altKey||e.metaKey||e.repeat||e.target.closest?.('input,textarea,select,[contenteditable=true]'))return;
   if(e.key==='Escape'){e.preventDefault();ACTS.pquit();return}
   if(Player.phase==='done')return;
   if(e.code==='Space'&&!e.target.closest?.('button')){e.preventDefault();Player.toggle()}
   if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
     const views=['front','side','back','360'];
     const i=Math.max(0,views.indexOf(Player.view));
     if(!Player.walk&&Stage.ok){
       e.preventDefault();ACTS.pview(views[(i+(e.key==='ArrowLeft'?3:1))%4]);
       if(e.target.closest?.('.mpAngle'))$('.mpAngle [aria-pressed=true]')?.focus({preventScroll:true})
     }
   }
 });
 return {cover,stage,controls}
})();

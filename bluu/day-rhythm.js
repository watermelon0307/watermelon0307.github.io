'use strict';
// A clock changes suggestions, never the user's records. The three manual
// choices are sticky until 自動 is selected. Care settings take priority.
const BluuRhythm=window.BluuRhythm=(()=>{
 const A=BluuApps,S=BluuSpace,K=BluuKit;
 const {input,select,check,form,group,quiet,row}=K;
 const bands=[['早晨','morning','day'],['下午','afternoon','day'],['晚上','evening','night']];
 const routine=[
   ['07:00',0,'早起時光','agenda','看看今天的行程','stretch sig_wave care_time'],
   ['08:00',0,'出門準備','outdoor','看看要帶的東西','trip_atlas style_cap'],
   ['09:00',0,'上午計畫','lists','挑一件想做的事','learn_cards learn_type learn_timer'],
   ['12:00',1,'午餐時間','kitchen','用冰箱的食材找靈感','ck_eat ck_taste'],
   ['15:00',1,'午後小憩','free','空出一小段時間','learn_break learn_mark zen_breeze'],
   ['17:00',1,'採買時間','shop','看看有什麼要補貨','trip_atlas learn_mark'],
   ['19:00',2,'晚間生活','chores','整理一下家務','learn_tidy care_towel'],
   ['21:00',2,'睡前時光','skinPlan','整理晚間護理','care_towel zen_scent'],
   ['22:30',2,'晚安小屋','rest','聽聽晚安音景','zen_lights zen_paws toy_bear']
 ];
 const times=()=>{const v=S.get('timeSlots');return v&&typeof v==='object'?v:{}};
 const rows=()=>{
   const cfg=times();
   return routine.map(([time,b,n,id,tip,codes],i)=>{
      const v=cfg.rows?.[i]||{};
      const app=A.data.has(v.id)?v.id:id;
      return {i,b,n,id:app,time:BluuTravel.time(v.time)?v.time:time,tip:app===id?tip:A.data.get(app).n,codes:codes.split(' '),active:v.active!==false}
   })
 };
 function current(now=nowHM()){
   const cfg=times(),items=rows();
   const on=items.filter(v=>v.active).sort((a,b)=>a.time.localeCompare(b.time));
   const current=on.filter(v=>v.time<=now).pop()||on.at(-1)||items[0];
   const manual=[0,1,2].includes(cfg.band),b=manual?cfg.band:current.b;
   const match=manual&&b!==current.b?on.find(v=>v.b===b)||items.find(v=>v.b===b):current;
   const [name,pic,light]=bands[b];
   return {...match,name,pic:'dy_'+pic,light,manual,animate:cfg.animate!==false}
 }
 let stamp='',lastAction='',hasTimer=false;
 const timeKey=()=>[today(),S.mode(),current().i,current().manual,nowHM()].join('/');
 const lighting=()=>{
   if(UI.tab!=='home'||Player.on||Cook.on)return '';
   if(S.mode()==='night')return 'night';
   const v=current();
   if(v.manual)return v.light;
   if(DB.pref('tod','auto')!=='auto')return '';
   return v.b===2?'night':v.i===5?'dusk':'day'
 };
 const update=()=>{
   if(document.hidden||Sheet.top()||UI.tab!=='home'||Player.on||Cook.on||Edit.on||Life.editing||S.privateView()&&UI.lock)return;
   const k=timeKey();if(stamp!==k){stamp=k;if(Stage.ok)Stage.env(1);UI.soft()}
 };
 const mark=()=>{
   if(hasTimer)return;
   hasTimer=true;
   setInterval(update,30000);document.addEventListener('visibilitychange',update)
 };
 const init=()=>{stamp=timeKey();mark();window.BluuLoop?.init()};
 function idle(){
   if(UI.tab!=='home'||W.scene!=='home'||Brain.cur||Brain.place||Brain.mode!=='life'||Brain.reduce||Brain.calm||Brain.A?.sleep>.1||Brain.attn>0||BluuModes.current()||Math.random()>.35)return false;
   const slot=current();if(!slot.animate)return false;
   const ok=slot.codes.filter(k=>CLIPS[k]&&CLIPS[k].n!==Brain.label&&k!==lastAction);
   if(!ok.length)return false;
   const id=pick(ok);lastAction=id;
   return Brain.start(2,CLIPS[id].n,B.one(id),{dayLife:slot.i})
 }
 const switcher=x=>h`<div class="dyBands" role="group" aria-label="時段">${bands.map(([name],i)=>h`<button data-a="dyBand:${i}" aria-pressed="${i===x.b}">${name}</button>`)}
   <button data-a="dyBand:auto" aria-pressed="${!x.manual}" aria-label="自動切換時段" title="自動">${ic('time')}</button></div>`;
 const sky=['dy_sunrise','dy_balloon','dy_moonlight'];
 const large=matchMedia('(min-width:700px)');
 large.addEventListener?.('change',()=>{if(UI.tab==='home'&&!Sheet.st.length)UI.soft()});
 const visibleWeek=()=>!S.privateView()&&A.allowed('agenda');
 const week=(d=today(),inside=false)=>{
   if(!visibleWeek())return '';
   const now=today(),start=monday(d),marks=inside||large.matches&&BluuDay.index().groups.size>0;
   // The home strip and the sheet always reference the same occurrence.
   // Do not materialise health records just to draw these calendar marks.
   return h`<div class="vwStrip" role="group" aria-label="一週日期">
    ${Array.from({length:7},(_,i)=>{
      const date=addDay(start,i),isToday=date===now;
      const count=marks?BluuDay.onDay(date).length:0;
      return h`<button data-a="${inside?'dyPickDay:':'dyBrief:'}${date}" aria-label="${date} 星期${wdOf(date)}${isToday?' 今天':''}${count?' '+count+' 項':''}"
       ${K.attr('aria-current',isToday?'date':null)} ${K.attr('aria-pressed',inside?String(date===d):null)} class="${count?'vwEvent':''}">
       <span>${isToday?'今':wdOf(date)}</span><b>${Number(date.slice(-2))}</b></button>`
    })}
   </div>`
 };
 // The home strip reflects the selected part of the day. In automatic
 // mode the next item can also be later today. Unscheduled items belong
 // to the whole day. Only a position is retained between swipes.
 let pos=0,version='';
 const scheduled=()=>rows().filter(v=>v.active).sort((a,b)=>a.time.localeCompare(b.time));
 function bucket(time,slots){
    for(let i=slots.length-1;i>=0;i--)if(slots[i].time<=time)return slots[i].b;
    return slots.at(-1)?.b
 }
 function cards(slot){
    if(!visibleWeek())return [];
    const day=today(),hm=nowHM(),key=[day,UI.visit,S.mode(),slot.i,slot.b,slot.manual,DB.version('lifeEntry'),DB.version('lifeEvent'),Vault.epoch].join('/');
    if(key!==version){pos=0;version=key}
    const list=BluuDay.planned(day);
    if(!list.length)return [];
    const slots=slot.manual?scheduled():null;
    const active=[],next=[],open=[],earlier=[];
    for(const x of list){
       const live=x.kind==='agenda'&&x.time&&x.time<=hm&&x.end>hm;
       if(x.time&&slots&&bucket(x.time,slots)!==slot.b&&!(live&&bucket(hm,slots)===slot.b))continue;
       (live?active:!x.time?open:x.time>=hm?next:earlier).push(x)
    }
    return active.concat(next,open,earlier)
 }
 ACTS.brFlip=n=>{
    if(UI.tab!=='home'||!visibleWeek()||Sheet.top()||Life.editing||!['1','-1'].includes(n))return;
    const total=cards(current()).length+1;
    if(total<2)return;
    pos=(pos+total+Number(n))%total;
    UI.render();
    const box=$('.vwBrief .dyMain');
    if(box&&!Life.reduced()&&!BluuBudget.saving)
       box.animate?.([{translate:(16*Number(n))+'px 0',opacity:.55},{translate:'0 0',opacity:1}],{duration:180,easing:'ease-out'})
 };
 // Vertical drags scroll normally, pinching never changes the selection.
 let slide=null,prevent=null;
 const cancel=()=>{slide=null};
 addEventListener('pointerdown',e=>{
   cancel();prevent=null;
   if(!e.isPrimary||e.button!==0||UI.tab!=='home'||Sheet.top()||Life.editing)return;
   const node=e.target.closest('.vwBrief');
   if(node?.querySelector('.brFlip')&&!e.target.closest('.dyBands,.dyPeriod,.brFlip'))
     slide={node,id:e.pointerId,x:e.clientX,y:e.clientY}
 },{passive:true});
 addEventListener('pointerup',e=>{
    const s=slide;cancel();
    if(!s||s.id!==e.pointerId||!s.node.isConnected)return;
    const dx=s.x-e.clientX,dy=s.y-e.clientY;
    if(Math.abs(dx)<Math.max(39,Math.abs(dy)*1.7))return;
    prevent=performance.now()+440;
    ACTS.brFlip(dx>0?'1':'-1')
 },{passive:true});
 addEventListener('click',e=>{
   if(!prevent||performance.now()>prevent||!e.detail||!e.target.closest('.vwBrief'))return;
   e.preventDefault();e.stopImmediatePropagation();prevent=null
 },true);
 for(const type of ['blur','pointercancel','pagehide','bluu:covered'])addEventListener(type,cancel);
 const extras=()=>h`${large.matches&&visibleWeek()?h`<div class="vwHomeWeek">${week()}</div>`:''}
    ${!S.privateView()&&window.BluuLoop?.strip?.()||''}`;
 // Use the same agenda cursor as the large clock card. The details and
 // manual time controls live one tap away, leaving the room unobscured.
 const greeting=['早安！','午安！','晚安！'];
 function periods(){
    const slot=current(),privateView=S.privateView();
    const act=!privateView&&A.allowed(slot.id)?A.data.get(slot.id):null;
    return h`<div class="lePeriod" data-band="${slot.b}">
      <div class="vwLandscape">${img(BluuBudget.saving?slot.pic:sky[slot.b])}</div>
      <strong>${greeting[slot.b]}</strong>
      <span>${slot.manual?'固定在'+slot.name:'依時間自動切換'}</span>
     </div>
     <div class="leChoose">${switcher(slot)}</div>
     ${act?jump(act.act,act.icon,slot.n,slot.tip):''}
     ${jump('dySchedule','time','時段與作息')}${jump('space','tune','首頁模式')}`
 }
 ACTS.leWhen=()=>Sheet.open({title:'今天的節奏',periods:true,body:periods,foot:()=>btn('close','完成','wide','check')});
 const brief=(front=false)=>{
   const x=current(),privateView=S.privateView(),enabled=A.allowed(x.id);
   const active=Night.session&&!S.privateView()&&A.allowed('rest')&&S.visible('sleep')&&!Vault.locked('sleep')&&S.tracked().includes('sleep');
   const list=active||privateView?[]:cards(x);
   if(pos>list.length)pos=0;
   const next=list[pos];
   const alt=list.length?h`<button class="brFlip" type="button" data-a="brFlip:1"
     aria-label="下一則，現在是第 ${pos+1} 則，共 ${list.length+1} 則"><span>${pos+1} / ${list.length+1}</span>${ic('right')}</button>`:'';
   const n=privateView?'管理隱私設定':next?.n?[(next.time||''),next.n].filter(Boolean).join('  '):enabled?x.tip:'你的生活，慢慢來。';
   const name=privateView?'生活摘要已隱藏':active?Night.session.nap?'午睡計時中':'睡眠計時中':next?(next.time&&next.time>nowHM()?'接下來':next.kind==='agenda'&&next.time&&next.end>nowHM()?'進行中':'今天的安排'):x.n;
   if(front){
     const title=active||next?name:greeting[x.b];
     const teaser=privateView?'生活摘要已隱藏':active?'回到計時與提醒':next?n:BluuPal.greeting();
     const jumpTo=privateView?'lbPrivacy':active?'go:sleep':next?'dyView:'+next.id+':'+today():A.allowed('ask')?'go:ask':'go:apps:tools';
     return h`<section class="leHello dyRhythm" data-band="${x.b}">
       <div class="leMoment vwBrief">
        <button class="dyMain" data-a="${jumpTo}" aria-live="polite">
         <b>${title}</b><small>${teaser}${next||active?ic('right'):''}</small>
        </button>
        ${alt}
        <button class="leClock" data-a="leWhen" aria-label="${x.name}，切換時段" aria-haspopup="dialog" title="時段與作息">
         ${img(['dy_rise','dy_sunny','dy_luna'][x.b])}${ic('vCaret')}
        </button>
       </div>
      </section>`
   }
   const poster=BluuBudget.saving?x.pic:sky[x.b];
   return h`<section class="dyRhythm" data-band="${x.b}">
      <div class="dyBrief vwBrief">
       <div class="vwLandscape${BluuBudget.saving?' vwSmall':''}">${img(poster)}</div>
       <div class="brRhythmBar">${switcher(x)}${alt}</div>
       <button class="dyMain" aria-live="polite" data-a="${privateView?'lbPrivacy':active?'go:sleep':next?'dyView:'+next.id+':'+today():enabled?A.data.get(x.id).act:'dyBrief'}">
         <span><b>${name} ${ic('right')}</b><small>${active?'回到計時與提醒':n}</small></span></button>
       <div class="dyPeriod">
        <button class="dyView" data-a="dyBrief">${ic('cal')}今日事項</button>
        <button class="dyQuick" data-a="quick">${ic('plus')}快速紀錄</button>
       </div>
      </div>
      ${visibleWeek()?h`<div class="vwHomeWeek">${week()}</div>`:''}
      ${!S.privateView()&&window.BluuLoop?.strip?.()||''}
    </section>`
 };
 A.cards.rhythm=brief;
 function dayBody(o){
   const D=BluuDay,avail=visibleWeek(),d=avail?o.date:today(),now=d===today();
   const rows=avail?D.onDay(d):[],label=d.slice(0,4)===today().slice(0,4)?Number(d.slice(5,7))+' 月 '+Number(d.slice(-2))+' 日':d;
   const earlier=avail&&now?D.planned(d,true).filter(x=>x.d<d&&x.repeat==='once'):[];
   const item=x=>jump('dyView:'+x.id+':'+(x.repeat==='once'?x.d:d),D.app(x.kind).icon,x.n,D.words([x.d<d&&x.repeat==='once'?D.dayName(x.d):'',x.time,D.title(x.kind),D.done(x,d)&&'已完成']));
   return h`<div class="dyAgenda">
     ${avail?h`<section class="vwPlanner">
       <header><b>${label} · 星期${wdOf(d)}</b>
        ${btn('dyPickDay:'+today(),'今天','s sm')}${icoBtn('dyPickDay:'+addDay(d,-7),'left','上一週')}${icoBtn('dyPickDay:'+addDay(d,7),'right','下一週')}</header>
       ${week(d,true)}
       <div class="vwDayTools">
          ${btn('daSchedule:'+d,'生活日曆','s sm','cal')}
          ${btn('dyNew:agenda:'+d,'新增日程','sm','plus')}
       </div>
       ${rows.length?h`<div class="vwSlots">${rows.slice(0,7).map(item)}
          ${rows.length>7?btn('daSchedule:'+d,'查看全部 '+rows.length+' 項','g sm wide'):''}</div>`:quiet('這天還沒有安排','cal')}
       ${earlier.length?h`<details class="vwCatch"><summary>之前的待辦 · ${earlier.length}</summary>${earlier.slice(0,6).map(item)}${earlier.length>6?btn('daSchedule:'+d,'查看日曆','s sm wide'):''}</details>`:''}
     </section>`:D.todayList()}
     ${now?h`${!S.privateView()&&A.allowed(current().id)?jump(A.data.get(current().id).act,A.data.get(current().id).icon,current().n,current().tip):''}
       <div class="vwCare">${A.cards.today(true)}</div>${A.allowed('remind')?jump('reminders','bell','生活提醒'):''}
       ${jump('spaceTracking','check','選擇健康事項')}`:''}
   </div>`
 }
 ACTS.dyBrief=date=>{
   const o={title:'今日事項',protected:true,weekView:true,date:visibleWeek()&&BluuTravel.date(date)?date:today(),tools:()=>icoBtn('dySchedule','tune','時段與作息'),body:()=>dayBody(o)};
   if(o.date!==today())o.title='每日安排';
   Sheet.open(o)
 };
 ACTS.dyPickDay=date=>{
   const o=Sheet.top();
   if(!o?.weekView||!visibleWeek()||!BluuTravel.date(date))return;
   o.date=date;o.title=date===today()?'今日事項':'每日安排';Sheet.refresh();
   $('#modal .body').scrollTop=0;
   $('#modal .vwStrip [aria-pressed=true]')?.focus({preventScroll:true})
 };
 function set(v){
   const key=S.keyOf('timeSlots');
   if(!DB.commit([['pref/'+key,{id:key,v}]]))return false;
   pos=0;stamp=timeKey();
   if(UI.tab==='home'&&Stage.ok){Stage.env(1);Stage.schedule()}
   UI.render();return true
 }
 ACTS.dyBand=k=>{
   if(!['0','1','2','auto'].includes(k))return;
   if(set({...times(),band:k==='auto'?null:+k})&&Sheet.top()?.periods)Sheet.refresh()
 };
 ACTS.dySchedule=()=>{
   const now=current(),existing=times(),slots=rows();
   const options=['agenda','outdoor','lists','study','kitchen','table','parcels','shop','wallet','plants','free','chores','skinPlan','rest','scrap','later','quick','h_water','health','move','travel','ask','outfits','projects','resume','house'];
   form('時段與作息',()=>h`
     ${select('band','切換方式',[['auto','依時間自動切換'],...bands.map(([name],i)=>[String(i),'固定在'+name])],now.manual?now.b:'auto')}
     ${check('animate','布嚕跟著時段切換動作',now.animate)}
     ${quiet('選擇顯示時間和捷徑')}
     <div class="dySchedule">${slots.map(x=>h`<div>
       ${check('on'+x.i,x.n,x.active)}
       ${group(input('t'+x.i,'開始',x.time,'time',{req:true}),select('k'+x.i,'開啟',[...new Set([x.id,...options.filter(A.allowed)])].map(k=>[k,A.data.get(k)?.n||'快速紀錄']),x.id))}
     </div>`)}</div>`,v=>{
       const rows=slots.map(x=>({time:v['t'+x.i],active:!!v['on'+x.i],id:v['k'+x.i]}));
       const on=rows.filter(x=>x.active);
       if(!on.length)throw Error('請至少保留一個時段');
       if(new Set(on.map(x=>x.time)).size!==on.length)throw Error('開始時間不可重複');
       if(on.some(x=>!A.data.has(x.id)||!BluuTravel.time(x.time)))throw Error('請檢查時段與工具');
       if(set({rows,animate:!!v.animate,band:v.band==='auto'?null:Number(v.band)})){Sheet.close();toast('已更新作息')}
     },{extra:()=>btn('dyReset','還原','s sm')})
 };
 ACTS.dyReset=()=>ask2('還原時段？','只會重設這個模式的作息','還原',()=>{if(set({}))Sheet.closeAll(true)});
 return {rows,current,lighting,init,idle,extras,lead:()=>brief(true)}
})();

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
         <b>${title}</b><small><span>${teaser}</span>${next||active?ic('right'):''}</small>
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
 // Drafts only live in the open drawer. Switching day or opening the full
 // editor must not change the target or silently discard another draft.
 function jot(o,d){
   if(!A.allowed('lists'))return '';
   return h`<form class="dyJot" data-s="dyJotSave:${d}" autocomplete="off">
      <div><input name="note" data-i="dyJotParse:${d}" type="text" enterkeyhint="done" maxlength="120"
         placeholder="加個待辦，例　下午三點取包裹" aria-label="快速新增待辦" aria-describedby="dyWhen"
         value="${o.drafts.get(d)||''}">
       <button type="submit" aria-label="加入待辦" disabled>${ic('plus')}</button></div>
      <div hidden><span id="dyWhen" aria-live="polite"></span>
        <button type="button" data-a="dyJotEdit:${d}">詳細設定${ic('right')}</button></div>
    </form>`
 }
 const canJot=(o,d)=>o?.weekView&&visibleWeek()&&o.date===d&&BluuTravel.date(d)&&A.allowed('lists');
 function entry(raw,d){
   // Repetition and notifications always go to an editable, unsaved form.
   const prefix=raw.trim().match(/^(提醒我|每天|每日|每週|每周|每星期|每個月)\s*/);
   let value=prefix?raw.trim().slice(prefix[0].length):raw;
   if(prefix&&/^每(週|周|星期)$/.test(prefix[1])&&/^[一二三四五六日天]/.test(value))value='週'+value;
   const x=BluuButler.slot(value,d);
   if(prefix){
     if(prefix[1]==='提醒我')x.remind=true;
     else x.repeat=prefix[1]==='每個月'?'month':/^每[天日]/.test(prefix[1])?'day':'week'
   }
   return x
 }
 const needsEditor=x=>x.end||x.remind||x.repeat;
 ACTS.dyJotParse=(v,d,el)=>{
   const o=Sheet.top();
   if(!canJot(o,d)||!el?.isConnected||!el.form)return;
   if(v.length)o.drafts.set(d,v);else o.drafts.delete(d);
   const x=entry(v,d),editor=!!needsEditor(x);
   const form=el.form,send=$('[type=submit]',form),hint=$('#dyWhen',form);
   send.disabled=!!x.error||!x.n;
   send.setAttribute('aria-label',editor?'核對安排':'加入待辦');
   const label=x.error||(v.trim()?BluuDay.words([BluuDay.dayName(x.d),BluuDay.words([x.time,x.end],' – '),!x.n?'再寫下要做的事':editor?'核對後加入':'待辦']):'');
   if(hint.textContent!==label)hint.textContent=label;
   hint.parentNode.hidden=!label;
   el.setAttribute('aria-invalid',String(!!x.error))
 };
 function jotAction(d,f,edit){
   const o=Sheet.top();
   if(!canJot(o,d)||!f?.isConnected||f!==$('#modal .dyJot'))return;
   const raw=f.elements.note.value,x=entry(raw,d);
   if(x.error&&!edit)return toast(x.error);
   const saved=item=>{
      o.drafts.delete(d);
      o.date=item.d;o.title=item.d===today()?'今日事項':'每日安排';
      o.pin=item.id
   };
   if(edit||needsEditor(x)){
      const k=x.end?'agenda':'lists';
      return BluuDay.edit(k,'',x,{saved})
   }
   if(!x.n)return f.elements.note.focus();
   try{
      const item=BluuDay.quickTask(x);
      saved(item);
      BluuDay.update();
      const input=$('#modal .dyJot input');
      if(input&&document.activeElement!==input)input.focus({preventScroll:true})
   }catch(e){toast(e.message)}
 }
 ACTS.dyJotSave=(_,d,f)=>jotAction(d,f,false);
 ACTS.dyJotEdit=(d,el)=>jotAction(d,el?.form,true);
 // A lighter view of the same occurrences, never a second list. Keep the
 // current row stable after a tick so a second tap cannot mark the next one.
 const simple=x=>['lists','agenda','chores','outdoor'].includes(x.kind)&&BluuDay.types.get(x.kind)?.tick;
 const oneRows=()=>visibleWeek()?BluuDay.onDay().filter(simple):[];
 function focusDay(o,mode){
   const list=mode==='one'?oneRows().filter(x=>!BluuDay.done(x)):[];
   const next=list.length&&BluuDay.next();
   o.reviewIds=mode==='done'?new Set():null;o.reviewPage=0;
   o.one=mode;o.stepId='';o.chosen=(list.find(x=>x===next)||list[0])?.id;
   o.title=mode==='one'?'一次一件':mode==='done'?'今天做過的事':'今日事項'
 }
 function changeView(mode){
   if(!visibleWeek())return;
   const o=Sheet.top();
   if(!o?.weekView)return openDay(today(),mode);
   if(o.date!==today())return;
   focusDay(o,mode);Sheet.refresh();
   $('#modal .body').scrollTop=0;
   $('#modal .dyOneTitle, #modal [data-a=dyOne], #modal .vwStrip [aria-pressed=true]')?.focus({preventScroll:true})
 }
 ACTS.dyOne=()=>changeView('one');
 ACTS.dyDone=()=>changeView('done');
 ACTS.dyBackList=()=>changeView('');
 const perPage=12;
 ACTS.dyTurnReview=delta=>{
   const o=Sheet.top();
   if(!o?.weekView||o.one!=='done'||o.date!==today()||!visibleWeek()||!['1','-1'].includes(delta))return;
   const next=o.reviewPage+Number(delta);
   if(next<0||next>=o.pages)return;
   o.reviewPage=next;Sheet.refresh();
   $('#modal .body').scrollTop=0;
   $('#modal .dyReviewPage')?.focus({preventScroll:true})
 };
 ACTS.dyAnother=()=>{
   const o=Sheet.top();
   if(!o?.weekView||o.one!=='one'||o.date!==today()||!visibleWeek())return;
   const list=oneRows(),i=list.findIndex(x=>x.id===o.chosen);
   const next=[...list.slice(i+1),...list.slice(0,Math.max(0,i))].find(x=>!BluuDay.done(x));
   if(!next)return;
   o.chosen=next.id;o.stepId='';Sheet.refresh();
   const body=$('#modal .body');body.scrollTop=0;
   $('#modal .dyOneTitle')?.focus({preventScroll:true})
 };
 // Reuse the checklist event and confirmation rules. Advancing never ticks
 // a step. A completed child still needs the user to confirm its parent.
 const stepsFor=(x,d)=>x?.steps?.length&&BluuDay.types.get(x.kind)?.requiresSteps?
   BluuAgenda.completedSteps(x,d):null;
 function oneStep(o,x,ok){
   const first=x.stepIds.find(id=>!ok.includes(id))||x.stepIds.at(-1);
   const key=x.stepIds.includes(o.stepId)?o.stepId:first;
   const i=x.stepIds.indexOf(key);o.stepId=key;
   const label=(i+1)+' / '+x.steps.length;
   return h`<div class="dySubstep">
      <div class="dySubhead">
       <small role="status">${label} · 已核對 ${ok.length} 項</small>
       ${x.steps.length>1?h`<div>${icoBtn('dyStep:-1','left','上一步')}${icoBtn('dyStep:1','right','下一步')}</div>`:''}
      </div>
      <div class="agSteps"><button data-a="agStepCheck:${x.id}:${i}:${o.date}" aria-pressed="${ok.includes(key)}">
         <i>${ic('check')}</i>${x.steps[i]}</button></div>
   </div>`
 }
 ACTS.dyStep=delta=>{
   const o=Sheet.top();
   if(!o?.weekView||o.one!=='one'||o.date!==today()||!visibleWeek()||!['1','-1'].includes(delta))return;
   const x=oneRows().find(x=>x.id===o.chosen);
   if(!x?.stepIds?.includes(o.stepId)||BluuDay.done(x))return;
   const n=x.stepIds.length,i=x.stepIds.indexOf(o.stepId);
   o.stepId=x.stepIds[(i+Number(delta)+n)%n];
   Sheet.refresh()
 };
 function oneView(o,rows,item){
   const list=rows.filter(simple),past=o.one==='done';
   // Hold only the IDs of items seen on this visit. Undo must not shift
   // another checkbox beneath a pointer. Visibility, labels and completion
   // are always read from the live, authorized day, even across pages.
   let visible,checked=0;
   if(past){
      const review=list.filter(x=>{
         if(BluuDay.done(x)){checked++;return true}
         return o.reviewIds.has(x.id)
      });
      o.pages=Math.max(1,Math.ceil(review.length/perPage));
      o.reviewPage=Math.min(o.reviewPage,o.pages-1);
      const start=o.reviewPage*perPage;
      visible=review.slice(start,start+perPage);
      for(const x of visible)o.reviewIds.add(x.id)
   }else visible=list.filter(x=>x.id===o.chosen);
   const current=past?null:visible[0],complete=current&&BluuDay.done(current);
   const steps=!complete&&stepsFor(current,o.date);
   const late=current&&BluuAgenda.shiftable(current);
   const moved=!past&&!current&&o.chosen&&BluuDay.get(o.chosen);
   const shifted=moved&&BluuDay.enabled(moved.kind)&&moved.d!==o.date;
   const more=!past&&list.some(x=>x.id!==o.chosen&&!BluuDay.done(x));
   const message=past?(checked?'今天完成了 '+checked+' 件':visible.length?'想勾回來，點一下就好':'慢慢來，照自己的步調'):
       complete?'這件完成了':steps&&steps.length===current.steps.length?'核對好了，完成後再勾選':
       shifted?'已留到另一天':visible.length?'先做這件就好':'留點空白也很好';
   return h`<section class="dyOnePane">
     <div class="dyOneLead">
       ${img(complete||past&&visible.length?'s_love':'s_sit')}
       <b class="dyOneTitle" tabindex="-1" role="status">${message}</b>
     </div>
     ${past&&o.pages>1?h`<div class="dyReviewNav">
       <button type="button" class="ico" data-a="dyTurnReview:-1" aria-label="上一頁" ${o.reviewPage?'':'disabled'}>${ic('left')}</button>
       <span class="dyReviewPage" role="status" tabindex="-1">第 ${o.reviewPage+1} / ${o.pages} 頁</span>
       <button type="button" class="ico" data-a="dyTurnReview:1" aria-label="下一頁" ${o.reviewPage+1<o.pages?'':'disabled'}>${ic('right')}</button>
     </div>`:''}
     <div class="dyOneList">${visible.map(item)}${steps?oneStep(o,current,steps):''}</div>
     <div class="dyOneTools">${btn('dyBackList','全部安排','s sm','left')}
       ${late?btn('agShift:'+current.id,'改期','s sm'):''}
       ${more?btn('dyAnother',complete||shifted?'看下一件':'換一件','sm','right'):''}</div>
   </section>`
 }
 function dayBody(o){
   const D=BluuDay,avail=visibleWeek(),d=avail?o.date:today(),now=d===today();
   const rows=avail?D.onDay(d):[],label=d.slice(0,4)===today().slice(0,4)?Number(d.slice(5,7))+' 月 '+Number(d.slice(-2))+' 日':d;
   const item=x=>{
     const date=x.repeat==='once'?x.d:d,act='dyView:'+x.id+':'+date;
     const note=D.words([date<d?D.dayName(date):'',D.words([x.time,x.end],' – '),D.title(x.kind)]);
     const done=D.done(x,date);
     if(date>today()||!simple(x))
       return jump(act,D.app(x.kind).icon,x.n,D.words([note,done&&'已完成']));
     return h`<div class="dyLine" data-done="${String(done)}">${BluuAgenda.mark(x,date)}
        <button data-a="${act}"><span>${x.n}<small>${note}</small></span>${ic('right')}</button></div>`
   };
   if(o.one&&avail&&now)return oneView(o,rows,item);
   const earlier=avail&&now?D.planned(d,true).filter(x=>x.d<d&&x.repeat==='once'):[];
   const done=[],pending=[];
   let finished=0,choices=0;
   for(const x of rows){
     const ok=D.done(x,d);
     (ok?done:pending).push(x);
     if(now&&simple(x)){if(ok)finished++;else choices++}
   }
   const count=done.length,offer=choices>1||choices>0&&pending.some(x=>simple(x)&&x.steps?.length);
   // Reserve the seven visible places for unfinished tasks when opening a
   // busy day. Keep them in place as the user works through this drawer.
   let subset=rows;
   if(rows.length>7){
     const prev=o.preview?.day===d?o.preview.ids:[];
     const keep=new Map(rows.map(x=>[x.id,x]));
     const priority=prev.map(id=>keep.get(id)).filter(Boolean);
     if(o.pin&&keep.has(o.pin)&&!priority.includes(keep.get(o.pin)))priority.unshift(keep.get(o.pin));
     subset=[...new Set([...priority,...pending.slice(0,7),...done.slice(0,7)])].slice(0,7)
   }
   o.preview={day:d,ids:rows.length>7?subset.map(x=>x.id):[]};
   return h`<div class="dyAgenda">
     ${avail?h`<section class="vwPlanner">
       <header><b><span>${label} · 星期${wdOf(d)}</span><time datetime="${d}">${d.slice(d.slice(0,4)===today().slice(0,4)?5:0).replaceAll('-','/')}（${wdOf(d)}）</time></b>
        ${btn('dyPickDay:'+today(),'今天','s sm')}${icoBtn('dyPickDay:'+addDay(d,-7),'left','上一週')}${icoBtn('dyPickDay:'+addDay(d,7),'right','下一週')}</header>
       ${week(d,true)}
       <div class="vwDayTools">
          ${btn('daSchedule:'+d,'生活日曆','s sm','cal')}
          ${btn('dyNew:agenda:'+d,'新增日程','sm','plus')}
       </div>
       ${jot(o,d)}
       ${rows.length?h`<div class="vwSlots">
          ${count||offer?h`<div class="dyAgendaTop">
            ${count?h`<div class="dyGood" role="status">${ic('check')}${count===rows.length?'這天的安排都完成了':'完成 '+count+' 件'}</div>`:''}
            ${offer?btn('dyOne','一次一件','s sm'):finished>1?btn('dyDone','看完成項目','s sm'):''}
          </div>`:''}
          ${subset.map(item)}
          ${rows.length>7?btn('daSchedule:'+d,'查看全部 '+rows.length+' 項','g sm wide'):''}</div>`:quiet(now?'今天可以慢慢安排':'這天還沒有安排','cal')}
       ${earlier.length?h`<details class="vwCatch"><summary>之前的待辦 · ${earlier.length}</summary>${earlier.slice(0,6).map(item)}${earlier.length>6?btn('daSchedule:'+d,'查看日曆','s sm wide'):''}</details>`:''}
     </section>`:D.todayList()}
     ${now?h`${!S.privateView()&&A.allowed(current().id)?jump(A.data.get(current().id).act,A.data.get(current().id).icon,current().n,current().tip):''}
       <div class="vwCare">${A.cards.today(true)}</div>${A.allowed('remind')?jump('reminders','bell','生活提醒'):''}
       ${jump('spaceTracking','check','選擇健康事項')}`:''}
   </div>`
 }
 function openDay(date,mode=''){
   const o={title:'今日事項',protected:true,weekView:true,drafts:new Map(),onClose:()=>o.drafts.clear(),after:m=>{
     const el=$('.dyJot input',m);
     if(el)ACTS.dyJotParse(el.value,o.date,el);
     else if(!visibleWeek()||!A.allowed('lists'))o.drafts.clear()
   },date:visibleWeek()&&BluuTravel.date(date)?date:today(),tools:()=>icoBtn('dySchedule','tune','時段與作息'),body:()=>dayBody(o)};
   if(o.date!==today())o.title='每日安排';
   else if(mode&&visibleWeek())focusDay(o,mode);
   Sheet.open(o)
 }
 ACTS.dyBrief=date=>openDay(date);
 ACTS.dyPickDay=date=>{
   const o=Sheet.top();
   if(!o?.weekView||!visibleWeek()||!BluuTravel.date(date))return;
   o.one='';o.date=date;o.title=date===today()?'今日事項':'每日安排';Sheet.refresh();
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

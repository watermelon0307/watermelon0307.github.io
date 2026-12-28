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
 const brief=()=>{
   const x=current(),enabled=A.allowed(x.id);
   const active=Night.session&&!S.privateView()&&A.allowed('rest')&&S.visible('sleep')&&!Vault.locked('sleep')&&S.tracked().includes('sleep');
   const next=active||S.privateView()?null:window.BluuDay?.next();
   const n=next?.n?[(next.time||''),next.n].filter(Boolean).join('  '):enabled?x.tip:'生活大小事，交給布嚕。';
   return h`<section class="dyRhythm" data-band="${x.b}">
     <div class="dyPeriod">${switcher(x)}
        <button class="dyQuick" data-a="quick">${ic('plus')}快速紀錄</button></div>
     <div class="dyBrief">
       <button class="dyMain" data-a="${active?'go:sleep':next?'dyView:'+next.id:enabled?A.data.get(x.id).act:'dyBrief'}">
         ${active?h`${img('hf_skybed')}<span><b>${Night.session.nap?'午睡':'睡眠'}計時中</b><small>回到計時與提醒</small></span>`:h`${img(x.pic)}<span><b>${x.name}生活助手</b><small>${n}</small></span>`}</button>
       <button class="dyView" data-a="dyBrief">今日事項${ic('right')}</button>
     </div>
     ${!S.privateView()&&window.BluuLoop?.strip?.()||''}
    </section>`
 };
 A.cards.rhythm=brief;
 ACTS.dyBrief=()=>{
   Sheet.open({title:'今日事項',protected:true,tools:()=>icoBtn('dySchedule','tune','時段與作息'),body:()=>{
     const x=current();
     return h`<div class="dyAgenda">
       ${A.allowed(x.id)?jump(A.data.get(x.id).act,A.data.get(x.id).icon,x.n,x.tip):''}
       ${window.BluuDay?.todayList?.()||''}
       ${A.cards.today()}${jump('reminders','bell','生活提醒')}
       ${jump('spaceTracking','check','選擇健康事項')}
     </div>`
   }})
 };
 function set(v){
   const key=S.keyOf('timeSlots');
   if(!DB.commit([['pref/'+key,{id:key,v}]]))return false;
   stamp=timeKey();
   if(UI.tab==='home'&&Stage.ok){Stage.env(1);Stage.schedule()}
   UI.render();return true
 }
 ACTS.dyBand=k=>{
   if(!['0','1','2','auto'].includes(k))return;
   set({...times(),band:k==='auto'?null:+k})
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
 return {rows,current,lighting,init,idle}
})();

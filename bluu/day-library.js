'use strict';
/* Selection, not replication. Timeline rows point back to their original
   editors. Decrypted details never enter a display cache or saved feed. */
const BluuLibrary=window.BluuLibrary=(()=>{
 const D=BluuDay,A=BluuApps,T=BluuTravel,S=BluuSpace,K=BluuKit;
 const {text,app,words,dayName,enabled}=D;
 const entries=[['later','後來','收藏'],['memory','剛剛','找紀錄'],['plain','原來','白話整理'],['handoff','接接','交接'],['resume','續續','接續'],['free','空空','空閒'],['projects','辦辦','任務'],['colors','色日','色彩日記']];
 const sections=[['','全部'],['todo','日程'],['home','居家'],['cash','消費'],['life','手帳'],['health','健康'],['meal','飲食'],['trip','旅行']];
 const source={later:'later',inbox:'inbox',handoff:'handoff',task:'projects',plain:'plain'};
 const alt={'運動':'move','步數':'walk','餐桌':'table','美食手帳':'mealbook','料理':'kitchen'};
 const art={'運動':'dy_move','步數':'s_walk','餐桌':'dy_kitchen','美食手帳':'g_k_diary','料理':'s_cook'};
 const dgroup=k=>app(k)?.g===8?'home':app(k)?.g===10?'cash':'todo';
 const byDate=(a,b)=>b.d.localeCompare(a.d)||b.t.localeCompare(a.t)||(b.at||0)-(a.at||0);
 const mayRead=k=>A.allowed('h_'+k)&&!Vault.locked(k)&&!Health.hidden(k);
 const healthEnabled=x=>mayRead(x.kind)&&!DB.isDemo('care',x.id);
 const visible=x=>x.book?enabled(source[x.book.type]||'scrap'):x.colorDay?A.allowed('colors'):true;
 const spot=k=>app(k)?.picture||'dy_memory';
 // Time slices keep processing proportional to records, not days × days.
 function read(start=today(),end=today(),section='',recorded=false,review=false){
   const a=[];
   if(S.privateView()&&!(review&&UI.tab==='report'&&!BluuView.withheld())||!T.date(start)||!T.date(end)||start>end)return a;
   const needs=g=>!section||section===g;
   const contains=d=>typeof d==='string'&&d>=start&&d<=end&&T.date(d);
   function add(d,t,g,n,caption,act,picture='',photo='',at=0,pending=false){
      if(!(recorded&&pending)&&needs(g)&&contains(d)&&n&&act)a.push({pending,d,t:T.time(t)?t:'',g,n,caption,act,picture:picture||'dy_memory',photo:K.isPhoto(photo)?photo:'',at})
   }
   const scheduled=new Set(['agenda','lists','outdoor','chores','deadline','waiting','gift','ensemble','subscription','coupon','parcels','returns']);
   if(!section||['todo','home','cash'].includes(section)){
      const byKind=new Map();
      const show=k=>{
         if(!byKind.has(k))byKind.set(k,needs(dgroup(k))&&enabled(k));
         return byKind.get(k)
      };
      // Completed tasks use their confirmed event. Other records retain
      // their original date, even when edited on a different day.
      for(const x of D.range(start,end)){
        if(!show(x.kind))continue;
        const k=x.kind;
        if(scheduled.has(k)){
           if(recorded)continue;
           // Show just the latest open slot per series. Confirmations have
           // their own dates and must never be collapsed or inferred.
           let d=D.previous(x,end);
           while(d&&d>=start&&D.done(x,d))d=x.repeat==='once'?'':D.previous(x,T.shift(d,-1));
           if(!d||d<start)continue;
           const more=words([x.repeat==='once'?'計畫':D.recurrence[x.repeat]+'計畫',k==='agenda'?words([x.category,x.place]):D.title(k)]);
           add(d,x.time,dgroup(k),x.n,more,'dyView:'+x.id+':'+d,spot(k),x.photo,x.created,true)
        }else{
           if(!contains(x.d)||['accounts','pets','plants','appliances','scenes'].includes(k))continue;
           const desc=k==='wallet'?words([x.flow,BluuMoney.moneyOf(x),x.book]):k==='shopping'?'購物計畫':D.title(k);
           add(x.d,x.time,dgroup(k),x.n,desc,'dyView:'+x.id,spot(k),x.photo,x.created,k==='shopping')
        }
      }
      for(const e of D.range(start,end,true)){
         if(!contains(e.d)||e.op==='step'||!show(e.kind))continue;
         const x=D.get(e.ref);if(!x)continue;
         add(e.d,e.time,dgroup(x.kind),x.n,words([D.title(x.kind),e.label]),'dyView:'+x.id+':'+(e.on||e.d),spot(x.kind),x.photo,e.updated)
      }
   }
   if(needs('health')||needs('meal')||needs('life')){
     // Recheck permissions on each read. This temporary map contains
     // only module flags, never decrypted entries or a saved decision.
     const records=Health.records('',start,end),canRead=new Map();
     for(const x of records){
        if(!canRead.has(x.kind))canRead.set(x.kind,mayRead(x.kind));
        if(!canRead.get(x.kind)||!contains(x.d)||DB.isDemo('care',x.id)||!visible(x)||!T.validId(x.id))continue;
        const life=x.kind==='journal',g=life?'life':'health';
        if(!needs(g))continue;
        const cmd=x.book?'lifeItem:'+x.id:x.colorDay?'lifeColor:'+x.id:'log2:'+x.kind+':'+x.id;
        const name=life?(x.value||x.tag||'生活手帳'):Health.label(x);
        const tag=life?(x.tag||'手帳'):JOURNALS[x.kind]?.[0];
        add(x.d,x.t,g,name,tag,cmd,x.colorDay?'dy_color':healthArt[x.kind]||'dy_health')
     }
     const show=new Map();
     if(needs('health')||needs('meal'))for(const r of BluuRecords.mix([],start,end)){
        const id=alt[r.kind]||'health';
        if(!show.has(id))show.set(id,A.allowed(id));
        if(!show.get(id))continue;
        add(r.d,r.t,['運動','步數'].includes(r.kind)?'health':'meal',Health.label(r)||r.kind,r.kind,r.action,art[r.kind],r.photo)
     }
   }
   if(needs('trip')&&enabled('travel'))for(const p of T.list()){
      if(DB.isDemo('journey',p.id)||!T.validId(p.id))continue;
      for(const x of p.entries||[])if(T.validId(x.id)&&contains(x.d))
        add(x.d,x.t,'trip',x.n||'旅行日記',p.name,'lbTravel:'+p.id+':'+x.id,'dy_travel')
   }
   return a.sort(byDate)
 }
 ACTS.lbTravel=(id,j)=>{
   const p=T.root(id);if(!enabled('travel')||!p?.entries?.some(x=>x.id===j))return;
   UI.go('travel','shots',p.id);ACTS.trEntry(j)
 };
 const range=()=>{
   const s=D.state('library');
   if(T.date(s.date))return [s.date,T.date(s.through)&&s.through>s.date?s.through:s.date];
   if(s.period===7||s.period===30)return [addDay(today(),1-s.period),today()];
   return [today(),today()]
 };
 const state=()=>D.state('library');
 const line=x=>h`<button class="lbLine ${x.pending?'vwPending':''}" data-a="${x.act}">
     <time>${x.t||(x.pending?'全天':'—')}</time>
     <i>${x.photo?K.photo(x.photo):img(x.picture)}</i>
     <span><b>${x.n}</b><small>${x.caption}</small></span>${ic('right')}</button>`;
 const dateLabel=d=>(d.slice(0,4)===today().slice(0,4)?'':d.slice(0,4)+' 年 ')+Number(d.slice(5,7))+' 月 '+Number(d.slice(-2))+' 日';
 function dates(s,start,end){
   const day=start===end,first=day?monday(start):start;
   const size=day?7:T.diff(start,end)+1;
   // Dots represent confirmed entries. A planned event never earns one.
   // Aggregate the visible categories only, without storing a second diary.
   const counts=new Map();
   if(day)for(const row of read(first,T.shift(first,6),s.filter,true))
      counts.set(row.d,(counts.get(row.d)||0)+1);
   const now=today();
   return h`<div class="vwLibCalendar">
      <div class="vwLibDates">
        <button data-a="lbPick" class="vwLibRange">${ic('cal')}<b>${day?dateLabel(start):dayName(start)+' – '+dayName(end)}</b>${ic('vCaret')}</button>
        <div>${icoBtn('lbSlide:-1','left',day?'上一週':'上一段')}${icoBtn('lbSlide:1','right',day?'下一週':'下一段')}</div>
      </div>
      ${day?h`<div class="vwStrip" role="group" aria-label="選擇日期">
       ${Array.from({length:7},(_,i)=>{
        const d=T.shift(first,i),n=counts.get(d)||0;
        return h`<button data-a="lbDay:${d}" aria-label="${d} 星期${wdOf(d)}，${n} 筆紀錄" title="${n} 筆紀錄" class="${n?'vwEvent':''}"
          ${K.attr('aria-current',d===now?'date':null)} aria-pressed="${start===d}"><span>${d===now?'今':wdOf(d)}</span><b>${Number(d.slice(-2))}</b></button>`
       })}</div>`:h`<div class="vwLibSelection">${size} 天${btn('lbToday','回到今天','g sm','cal')}</div>`}
     </div>`
 }
 const chart=(start,end,list)=>{
    const size=T.diff(start,end)+1;
    if(size<2||size>31)return '';
    const count=Array(size).fill(0);
    for(const x of list)if(!x.pending)count[T.diff(start,x.d)]++;
    const max=Math.max(...count);
    if(!max)return '';
    return h`<div class="vwMonths" role="group" aria-label="每天的紀錄筆數">${count.map((n,i)=>{
       const d=T.shift(start,i);
       return h`<button data-a="lbDay:${d}" title="${d} · ${n} 筆" aria-label="${d}，${n} 筆紀錄"><i style="height:${n?Math.ceil(32*n/max)+2:3}px"></i><span>${size<=10||i%5===0?Number(d.slice(-2)):''}</span></button>`
    })}</div>`
 };
 function trail(){
   const s=state(),[start,end]=range();
   if(S.privateView())return h`<div class="lbHidden">${ic('lock')}<b>生活摘要已隱藏</b>${btn('lbPrivacy','隱私設定','s sm','tune')}</div>`;
   return h`<section class="lbRail" aria-label="生活時間軸">
    <div class="lbHeading"><h2>生活時間軸</h2>
      ${A.allowed('diary')?btn('go:health:timeline','健康紀錄','s sm','pulse'):''}</div>
    <div class="vwLibPanel">
      <div class="dyTabs" role="group" aria-label="時間範圍">${[1,7,30].map((i,j)=>chip('lbPeriod:'+i,['今天','近 7 天','近 30 天'][j],!s.date&&(s.period||1)===i))}
        ${chip('lbDates','自訂',!!s.date)}
      </div>
      ${dates(s,start,end)}
    </div>
    ${D.filter('library',sections,true,'搜尋名稱、日期或分類')}
    ${D.list('library',()=>{
       if(S.privateView())return '';
       const rows=read(start,end,s.filter,s.recorded),q=BluuFind.terms(s.q);
       const found=q.length?rows.filter(x=>BluuFind.match({title:x.n,detail:words([x.d,x.caption])},q)):rows;
       const open=found.reduce((n,x)=>n+Number(x.pending),0);
       const info=h`<div class="lbResult"><span role="status">${found.length-open} 筆紀錄${open?' · '+open+' 項計畫':''}</span>
        <button data-a="lbOnly" aria-pressed="${!!s.recorded}">${ic(s.recorded?'check':'list')}只看紀錄</button></div>`;
       const filtered=!!(s.q||s.filter||s.recorded);
       if(!found.length)return h`${info}<div class="lbBlank">
         ${img(filtered?'s_think':'dy_color')}<div><b>${filtered?'找不到符合的紀錄':'還沒有紀錄'}</b>
         <span>${filtered?'試試其他條件':start>today()?'可以先安排生活日程':'留下一件小事吧'}</span></div>
         ${filtered?btn('lbReset','清除篩選','s sm','x'):start>today()&&enabled('agenda')?btn('dyNew:agenda:'+start,'排日程','sm','plus'):btn('quick','記一筆','sm','plus')}</div>`;
       return h`${info}${chart(start,end,found)}${D.limited('library',found,list=>h`<div class="lbEntries">${list.map((x,i)=>h`${start!==end&&list[i-1]?.d!==x.d?h`<h3>${dayName(x.d)}<small>星期${wdOf(x.d)}</small></h3>`:''}${line(x)}`)}</div>`)}`
    })}</section>`
 }
 ACTS.lbReset=()=>{Object.assign(state(),{filter:'',recorded:false,q:'',limit:32});UI.render()};
 ACTS.lbOnly=()=>{
   state().recorded=!state().recorded;state().limit=32;D.redraw('library');
   $('.lbResult [data-a=lbOnly]')?.focus({preventScroll:true})
 };
 ACTS.lbPeriod=n=>{if(![1,7,30].includes(+n))return;Object.assign(state(),{period:+n,date:'',through:'',limit:32});UI.render()};
 ACTS.lbToday=()=>ACTS.lbPeriod(1);
 ACTS.lbDay=d=>{
   if(!T.date(d)||S.privateView())return;
   Object.assign(state(),{date:d===today()?'':d,through:'',period:1,limit:32});UI.render();
   $('.lbRail .vwStrip [aria-pressed=true]')?.focus({preventScroll:true})
 };
 ACTS.lbSlide=n=>{
   if(![-1,1].includes(+n)||S.privateView())return;
   const [a,b]=range();
   if(a===b)return ACTS.lbDay(T.shift(a,+n*7));
   const delta=+n*(T.diff(a,b)+1),date=T.shift(a,delta),through=T.shift(b,delta);
   if(!T.date(date)||!T.date(through))return;
   Object.assign(state(),{date,through,limit:32});UI.render()
 };
 ACTS.lbDates=()=>ACTS.lbPick();
 ACTS.lbPick=()=>K.form('查看生活紀錄',()=>h`<div class="brMonth"></div>
    ${K.group(K.input('d','開始日期',range()[0],'date',{req:true}),
       K.input('end','結束日期',range()[0]===range()[1]?'':range()[1],'date'))}
    ${K.quiet('單日可留空結束日，最多一年')}`,v=>{
    D.assert(T.date(v.d)&&(!v.end||T.date(v.end)&&v.end>=v.d),'請檢查日期先後');
    D.assert(!v.end||T.diff(v.d,v.end)<=365,'請選擇一年內的日期');
    Object.assign(state(),{date:v.d,through:v.end||'',limit:32,q:''});K.update()
 },{button:'查看',protected:true,after:f=>{
   const shown=state().filter||'';
   const scope=(sections.find(s=>s[0]===shown)?.[1]||'全部')+'紀錄';
   BluuBreeze.month(f,{end:'end',scope,read:(a,b)=>read(a,b,shown,true).map(x=>x.d)})
 }});
 ACTS.lbPrivacy=()=>{ACTS.settings();ACTS.settingsTab('2')};
 function menu(){
    const show=entries.filter(([k])=>A.allowed(k));
    const recent=!S.privateView()&&enabled('resume')?S.soon().filter(k=>!['resume','library','apps','dsTools','find'].includes(k)&&A.allowed(k)).slice(0,3):[];
    return h`<section class="lbTools" data-expanded="${String(!!state().tools)}">
       <div class="vwShelfHead"><strong>生活記憶</strong>${show.length>4?h`<button aria-expanded="${!!state().tools}" aria-controls="vwShelf" data-a="lbShelf">${state().tools?'收合':'全部'}${ic('vCaret')}</button>`:''}</div><div class="lbStamp">
       <span>MY LITTLE WORLD</span><b>生活記憶</b>${img('dy_journal')}</div>
       <div id="vwShelf" class="lbGrid">${show.map(([k,n,small])=>{
          const a=A.data.get(k);
          return h`<button data-a="${a.act}" title="${n} · ${small}">${A.art(a)}<b>${n}</b><span>${small}</span></button>`
       })}</div></section>
       <div class="lbActions">${[['scrap','手帳'],['inbox','收件箱'],['batch','批次']].filter(([k])=>A.allowed(k)).map(([k,n])=>{const a=A.data.get(k);return btn(a.act,n,'s sm',a.icon)})}${btn('actHistory','復原','s sm','time')}</div>
       ${recent.length?h`<div class="lbRecent">${head2('最近使用','lifeResume','全部')}${recent.map(k=>{
          const a=A.data.get(k);return jump(a.act,a.icon,a.n)
       })}</div>`:''}`
 }
 ACTS.lbShelf=()=>{
    state().tools=!state().tools;UI.render();
    $('[data-a=lbShelf]')?.focus({preventScroll:true})
 };
 PAGES.library=()=>h`<section class="dyPage lbPage">
    ${title2('JOURNAL','日記',h`<div class="spaceBtns">${icoBtn('apGlobal','search','搜尋日記與生活紀錄')}${icoBtn('quick','plus','快速紀錄')}</div>`)}
    <div class="dySplit"><aside class="vwShelf">${menu()}</aside>${trail()}</div>
   </section>`;
 return {entries,read,range,visible,healthEnabled,sections,line}
})();

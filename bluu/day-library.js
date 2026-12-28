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
 const healthEnabled=x=>A.allowed('h_'+x.kind)&&!Vault.locked(x.kind)&&!Health.hidden(x.kind)&&!DB.isDemo('care',x.id);
 const visible=x=>x.book?enabled(source[x.book.type]||'scrap'):x.colorDay?A.allowed('colors'):true;
 const spot=k=>app(k)?.picture||'dy_memory';
 // Time slices keep processing proportional to records, not days × days.
 function read(start=today(),end=today(),section='',recorded=false){
   const a=[];
   if(S.privateView()||!T.date(start)||!T.date(end)||start>end)return a;
   const needs=g=>!section||section===g;
   const contains=d=>T.date(d)&&d>=start&&d<=end;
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
     const records=Health.records('',start===end?start:null);
     for(const x of records){
        if(!contains(x.d)||!healthEnabled(x)||!visible(x)||!T.validId(x.id))continue;
        const life=x.kind==='journal',g=life?'life':'health';
        if(!needs(g))continue;
        const cmd=x.book?'lifeItem:'+x.id:x.colorDay?'lifeColor:'+x.id:'log2:'+x.kind+':'+x.id;
        const name=life?(x.value||x.tag||'生活手帳'):Health.label(x);
        const tag=life?(x.tag||'手帳'):JOURNALS[x.kind]?.[0];
        add(x.d,x.t,g,name,tag,cmd,x.colorDay?'dy_color':healthArt[x.kind]||'dy_health')
     }
     if(needs('health')||needs('meal'))for(const r of BluuRecords.mix([],start,end)){
        if(!A.allowed(alt[r.kind]||'health'))continue;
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
 const line=x=>h`<button class="lbLine" data-a="${x.act}">
     <time>${x.t||'・'}</time>
     <i>${x.photo?K.photo(x.photo):img(x.picture)}</i>
     <span><b>${x.n}</b><small>${x.caption}</small></span>${ic('right')}</button>`;
 function trail(){
   const s=state(),[start,end]=range();
   if(S.privateView())return h`<div class="lbHidden">${ic('lock')}<b>生活摘要已隱藏</b>${btn('lbPrivacy','隱私設定','s sm','tune')}</div>`;
   return h`<div class="lbRail">
    <div class="lbHeading"><h2>生活時間軸</h2>
      <div>${btn('lbPick',T.date(s.date)?start!==end?'自訂區間':dayName(s.date):'選日期','s sm','cal')}</div></div>
    <div class="dyTabs">${[1,7,30].map((i,j)=>chip('lbPeriod:'+i,['今天','近 7 天','近 30 天'][j],!s.date&&(s.period||1)===i))}
       ${A.allowed('diary')?btn('go:health:timeline','健康紀錄','g sm','pulse'):''}</div>
    ${start!==end&&s.date?h`<div class="lbPeriod">${start} — ${end}</div>`:''}
    ${D.filter('library',sections,true,'搜尋名稱、日期或分類')}
    ${D.list('library',()=>{
       if(S.privateView())return '';
       const rows=read(start,end,s.filter,s.recorded),q=BluuFind.terms(s.q);
       const found=q.length?rows.filter(x=>BluuFind.match({title:x.n,detail:words([x.d,x.caption])},q)):rows;
       const info=h`<div class="lbResult"><span role="status">${found.length} 項${found.some(x=>x.pending)?' · 含計畫':''}</span>
        <button data-a="lbOnly" aria-pressed="${!!s.recorded}">${ic(s.recorded?'check':'list')}只看紀錄</button></div>`;
       if(!found.length)return h`${info}<div class="lbBlank">
         ${img('dy_memory')}<b>${s.q?'找不到符合的紀錄':'還沒有紀錄'}</b>
         <span>${s.q?'可以試試其他關鍵字':'從今天的小事開始'}</span>${btn(s.q?'apGlobal':'quick',s.q?'全域搜尋':'記一筆','sm',s.q?'search':'plus')}</div>`;
       return h`${info}${D.limited('library',found,list=>h`<div class="lbEntries">${list.map((x,i)=>h`${list[i-1]?.d!==x.d?h`<h3>${dayName(x.d)}<small>星期${wdOf(x.d)}</small></h3>`:''}${line(x)}`)}</div>`)}`
    })}</div>`
 }
 ACTS.lbOnly=()=>{state().recorded=!state().recorded;state().limit=32;D.redraw('library')};
 ACTS.lbPeriod=n=>{if(![1,7,30].includes(+n))return;Object.assign(state(),{period:+n,date:'',through:'',q:'',limit:32});UI.render()};
 ACTS.lbPick=()=>K.form('查看生活紀錄',()=>h`${K.input('d','日期',range()[0],'date',{req:true})}
    ${K.input('end','看到哪一天？',state().through||'','date')}${K.quiet('只看一天可留空，最多一年') }`,v=>{
    D.assert(T.date(v.d)&&(!v.end||T.date(v.end)&&v.end>=v.d),'請檢查日期先後');
    D.assert(!v.end||T.diff(v.d,v.end)<=365,'請選擇一年內的日期');
    Object.assign(state(),{date:v.d,through:v.end||'',limit:32,q:''});K.update()
 },{button:'查看'});
 ACTS.lbPrivacy=()=>{ACTS.settings();ACTS.settingsTab('2')};
 function menu(){
    const show=entries.filter(([k])=>A.allowed(k));
    const recent=!S.privateView()&&enabled('resume')?S.soon().filter(k=>!['resume','library','apps','dsTools','find'].includes(k)&&A.allowed(k)).slice(0,3):[];
    return h`<section class="lbTools"><div class="lbStamp">
       <span>MY LITTLE WORLD</span><b>生活記憶</b>${img('dy_journal')}</div>
       <div class="lbGrid">${show.map(([k,n,small])=>{
          const a=A.data.get(k);
          return h`<button data-a="${a.act}">${A.art(a)}<b>${n}</b><span>${small}</span></button>`
       })}</div></section>
       <div class="lbActions">${[['scrap','手帳'],['inbox','收件箱'],['batch','批次']].filter(([k])=>A.allowed(k)).map(([k,n])=>{const a=A.data.get(k);return btn(a.act,n,'s sm',a.icon)})}${btn('actHistory','復原','s sm','time')}</div>
       ${recent.length?h`<div class="lbRecent">${head2('最近使用','lifeResume','全部')}${recent.map(k=>{
          const a=A.data.get(k);return jump(a.act,a.icon,a.n)
       })}</div>`:''}`
 }
 PAGES.library=()=>h`<section class="dyPage lbPage">
    ${title2('LIBRARY','生活庫',h`<div class="spaceBtns">${icoBtn('apGlobal','search','搜尋生活庫')}${icoBtn('quick','plus','快速紀錄')}</div>`)}
    <div class="dySplit"><div>${menu()}</div>${trail()}</div>
   </section>`;
 return {entries,read,range,visible,healthEnabled}
})();

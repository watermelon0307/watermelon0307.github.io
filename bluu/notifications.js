'use strict';
/* One local inbox. A notification can acknowledge its own alert, never the
   fact of taking a medicine, making a clinical visit or any other journal. */
const BluuNotices=window.BluuNotices=(()=>{
 const T=BluuTravel,K=BluuKit,U=BluuHomeUI,H=BluuHome;
 const groups={
    med:['用藥','hf_bottle','依已確認醫囑設定的提醒'],
    visit:['就醫與回診','hf_clinic','門診、檢驗、疫苗與預約'],
    sleep:['睡眠與休息','s_sleep','睡前、放鬆與夢境日記'],
    body:['健康紀錄','hf_report','飲水、月汐、心情與身體紀錄'],
    habit:['日常與日程','hf_steps','口腔、用眼、清潔、習慣'],
    skin:['肌膚照護','hm_dropper','護理日程與產品'],
    food:['冰箱與餐單','g_k_fridge','食材、餐單與效期'],
    stock:['用品與文件','hm_spray','替換、補充、借還與期限'],
    travel:['旅行','hm_luggage','出發準備與行程'],
    pet:['小屋與活動','s_sit','布嚕世界與活動安排'],
    task:['助理任務','hm_tablet','自訂任務的確認時間'],
    social:['朋友與家人','hf_family','聯絡與集合時間']
 };
 const all=Object.keys(groups);
 const names={med:'用藥',visit:'就醫',sleep:'睡眠',body:'健康',habit:'日常',skin:'護理',food:'冰箱',stock:'用品',travel:'旅行',pet:'小屋',task:'任務',social:'親友'};
 const custom=['food','stock','travel','pet','task','social'];
 const kind=k=>k==='med'||k==='visit'||k==='skin'?k:['sleep','dream','relax'].includes(k)?'sleep':['oral','eyes','habit'].includes(k)?'habit':'body';
 const category=r=>r.kind==='habit'&&custom.includes(r.channel)?r.channel:kind(r.kind);
 const privateKind=k=>Vault.locked(k)||Health.hidden(k);
 const valid=t=>typeof t==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t);
 const pref=(k,d=false)=>DB.pref('notify'+k,d);
 const sources={
   med:['藥品庫','庫存或效期已達到自訂提醒值','go:health:pharmacy',()=>Health.hidden('med')?0:Pharmacy.alerts().length],
   visit:['就醫檔案','今天與明天的回診和後續確認','go:dossier:calendar',()=>{
       if(privateKind('visit'))return 0;
       return BluuDossier.future().filter(x=>x.d<=addDay(today(),1)).length
   }],
   food:['冰箱','達到食材自訂效期提醒天數','go:kitchen:fridge',()=>soonItems().length],
   stock:['生活用品與文件','替換、到期、補充或借還','hmAlerts',()=>{
      const selectSkin=rules().sources.includes('skin');
      const inventory=H.dueList();
      const due=inventory.filter(r=>r.k!=='stock'||!selectSkin||H.get('stock',r.id)?.cat!=='護膚');
      return due.length+H.all('stock').filter(x=>!x.closed&&x.low!=null&&x.low!==''&&+x.q<=+x.low&&!inventory.some(r=>r.id===x.id)).length
   }],
   skin:['梳妝台','護理產品的開封或標示效期','go:skin:shelf',()=>{
      if(privateKind('skin'))return 0;
      return H.dueList().filter(x=>x.k==='stock'&&H.get('stock',x.id)?.cat==='護膚').length
   }]
 };
 const readList=(v,keys)=>Array.isArray(v)?keys.filter(k=>v.includes(k)):[];
 const rules=()=>{
   const r=pref('Rules',{})||{};
   return {quiet:!!r.quiet,from:valid(r.from)?r.from:'22:00',to:valid(r.to)?r.to:'07:00',
      always:r.always!==false,mute:readList(r.mute,all),sources:readList(r.sources,Object.keys(sources)),
      at:valid(r.at)?r.at:'09:00',log:!!r.log,logLimit:Math.min(Math.max(Math.round(+r.logLimit)||14,1),90)}
 };
 const inQuiet=(t,r)=>r.quiet&&r.from!==r.to&&(r.from<r.to?t>=r.from&&t<r.to:t>=r.from||t<r.to);
 const timeLabel=v=>valid(v)?v:'';
 const rest=()=>!!window.BluuModes?.pauseAlerts?.();
 const suppress=(k,t,r)=>{
   if(r.mute.includes(k))return 'muted';
   if((k==='med'||k==='visit')&&r.always)return '';
   if(inQuiet(t,r)||rest())return 'quiet';
   return ''
 };
 const pending=()=>DB.all('remind').filter(r=>r.kind&&Object.hasOwn(JOURNALS,r.kind)&&valid(r.time)).sort((a,b)=>a.time.localeCompare(b.time));
 const clock=when=>new Date(when).toLocaleTimeString('zh-TW',{hour:'2-digit',minute:'2-digit',hour12:false});
 const freq=x=>{
   const linked=x.dailyPlan&&BluuDaily.find(x.dailyPlan);
   return linked?BluuDaily.freq(linked):x.date||(x.week?.length?'每週'+x.week.map(i=>WD[i]).join('、'):'每天')
 };
 const title=(x,full=false)=>{
    const g=category(x);
    if(privateKind(x.kind))return '私人提醒';
    if(!full&&(DB.pref('privateNotify',true)||DB.pref('hideSummary',false)))return '有一項生活提醒';
    if(x.dailyPlan){
       const plan=BluuDaily.find(x.dailyPlan);
       return full&&plan?plan.n:'查看日常照護'
    }
    return x.name||groups[g][0]
 };
 const opts=()=>{
    const seen=new Set(),arr=[];
    for(const k of all){
      const label=groups[k][0];
      for(const [id,v]of Object.entries(JOURNALS))if(kind(id)===k){seen.add(id);arr.push([id,v[0]])}
      if(custom.includes(k))arr.push(['ch_'+k,label])
    }
    for(const [id,v]of Object.entries(JOURNALS))if(!seen.has(id))arr.push([id,v[0]]);
    return arr
 };
 // These filters apply to optional summaries only. In particular an
 // expired label must never turn the record into a dose or a diagnosis.
 const summary=k=>{
   if(!Object.hasOwn(sources,k)||privateKind(k))return 0;
   const n=+sources[k][3]();
   return Number.isFinite(n)?Math.max(0,Math.floor(n)):0
 };
 const status={sent:'頁面提示',quiet:'安靜時段暫緩',muted:'分類靜音',resume:'安靜後摘要',late:'先前提醒',delay:'已延後',stock:'自訂摘要'};
 const history=(r=rules(),now=Date.now())=>{
   const a=pref('Log',[]);
   if(!Array.isArray(a))return [];
   return a.filter(x=>x&&all.includes(x.g)&&Object.hasOwn(status,x.s)&&Number.isSafeInteger(x.at)&&x.at>=now-r.logLimit*864e5&&x.at<=now&&x.n>=1&&Number.isInteger(x.n)).slice(0,200)
 };
 const events=(entries,r,now)=>{
    const before=pref('Log',[]);
    if(!r.log)return before?.length?{k:'Log',v:[]}:null;
    const memo=history(r,now),grouped=new Map();
    for(const {g,s}of entries){
      const key=g+'-'+s;
      const hit=grouped.get(key)||{g,s,at:now,n:0};
      hit.n++;grouped.set(key,hit)
    }
    return grouped.size||memo.length!==before?.length?{k:'Log',v:[...grouped.values(),...memo].slice(0,200)}:null
 };
 const pair=(k,v)=>['pref/notify'+k,{id:'notify'+k,v}];
 function deliver(rows){
    if(!rows.length)return;
    const d=rows.length===1?rows[0]:null;
    const anon=(DB.pref('privateNotify',true)||DB.pref('hideSummary',false));
    let msg=rows.length+' 項生活提醒待查看';
    if(d){
       msg=anon?'有一項生活提醒':d.s==='late'?'有先前的生活提醒可回顧':d.link?'有一項'+groups[d.g][0]+'摘要':title(d.item)
    }
    if(rows.some(y=>y.g==='med'))msg=anon?'有生活提醒待查看':rows.length===1&&!d.link&&d.s!=='late'?'請核對用藥安排 · '+title(d.item):'生活提醒內有用藥安排待核對';
    const now=Date.now();
    if(!document.hidden&&!document.body.dataset.present)toast(msg,['查看',()=>ACTS.reminders()]);
    if(DB.pref('notify',false)&&window.Notification?.permission==='granted')try{
       new Notification('Bluu.',{body:msg,tag:'bluu-inbox-'+now,silent:!!BluuSpace.get('mute')})
    }catch{}
 }
 let inTick=false;
 const postponement=(x,d=today())=>Number.isSafeInteger(x.defer)&&x.defer>0&&ymd(new Date(x.defer))===d?x.defer:0;
 function tick(){
    if(inTick||!DB.pref('inApp',true))return;
    inTick=true;
    try{
       const now=Date.now(),d=today(),tm=nowHM(),r=rules(),rows=Health.due(d),notify=[],logs=[],changes=[];
       for(const x of rows){
          if(!valid(x.time)||!Object.hasOwn(JOURNALS,x.kind))continue;
          const defer=postponement(x,d);
          if(now<defer||tm<x.time||(!x.date&&!defer&&x.created===d&&x.time<x.at))continue;
          const tag=d+x.time+(defer||'');
          if(tag===x.shown)continue;
          const g=category(x),reason=suppress(g,tm,r);
          const s=reason||(tag===x.waiting?'resume':'sent');
          if(s==='quiet'&&x.waiting===tag)continue;
          const row={s,g,item:x};logs.push(row);
          if(!reason)notify.push(row);
          const copy=s==='quiet'?{...x,defer,waiting:tag}:{...x,defer,shown:tag,waiting:''};
          changes.push(['remind/'+x.id,copy])
       }
       // A date change ends a quiet wait. Never tell someone to take a dose
       // based on a reminder from a previous day.
       for(const x of DB.all('remind')){
          if(!x.waiting||typeof x.waiting!=='string'||x.waiting.slice(0,10)>=d||changes.some(v=>v[0]==='remind/'+x.id))continue;
          const g=category(x),day=x.waiting.slice(0,10);
          if(suppress(g,tm,r)==='quiet')continue;
          const past=T.date(day)&&Health.due(day).some(y=>x.id===y.id);
          if(past&&valid(x.time)&&Object.hasOwn(JOURNALS,x.kind)&&!r.mute.includes(g)){
            const row={g,s:'late',item:x};notify.push(row);logs.push(row)
          }
          changes.push(['remind/'+x.id,{...x,shown:x.waiting,waiting:''}])
       }
       if(tm>=r.at&&r.sources.length){
         const last=pref('Daily',{})||{};
         const seen={};
         for(const k of r.sources){
            if(last[k]===d||suppress(k,tm,r)||privateKind(k))continue;
            const count=summary(k);
            seen[k]=d;
            if(count>0){
               const row={g:k,s:'stock',link:sources[k][2],count};
               notify.push(row);logs.push(row)
            }
         }
         if(Object.keys(seen).length)changes.push(pair('Daily',{...last,...seen}))
       }
       // A damaged optional brief must not discard a pending care reminder
       // or leave a delivery marker for something that was never delivered.
       if(window.BluuLoop){
          const n=notify.length,l=logs.length,c=changes.length;
          try{BluuLoop.collect(d,tm,r,notify,logs,changes)}
          catch{notify.length=n;logs.length=l;changes.length=c}
       }
       const entry=events(logs,r,now);
       if(entry)changes.push(pair(entry.k,entry.v));
       if(changes.length&&(DB.outdated()||!Vault.commit(changes)))return;
       deliver(notify)
    }finally{inTick=false}
 }
 function defer(id,n){
   const x=DB.get('remind',id),mins=+n;
   if(!x||![5,10,15,30,60].includes(mins)||!Health.due().some(y=>y.id===x.id))return toast('提醒狀態已變更。');
   const now=Date.now(),until=now+mins*60000;
   if(nowHM()<x.time)return toast('目前還沒到提醒時間。');
   if(ymd(new Date(until))!==today())return toast('時間會跨到明天，請另設明日提醒。');
   const writes=[['remind/'+id,{...x,defer:until,waiting:''}]];
   const memo=events([{s:'delay',g:category(x)}],rules(),now);
   if(memo)writes.push(pair(memo.k,memo.v));
   if(DB.outdated()||!Vault.commit(writes))return toast('未儲存變更。');
   Sheet.close();if(Sheet.top()?.isInbox)Sheet.refresh();toast('已延後 '+mins+' 分鐘提醒')
 }
 return {postponement,groups,all,names,custom,category,kind,valid,clock,privateKind,summary,status,sources,opts,timeLabel,history,rules,suppress,events,inQuiet,rest,freq,pending,title,pair,tick,defer}
})();

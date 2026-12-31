'use strict';
/* Local life records and immutable, user-confirmed events. An occurrence is
   addressed by local calendar day. Toggling today's box must not move the
   recurring item itself or mark a future occurrence as completed. */
const BluuDay=window.BluuDay=(()=>{
 const K=BluuKit,A=BluuApps,T=BluuTravel,S=BluuSpace;
 const {attr,input,area,group,select,check,form,photo,ensure,quiet,row,link}=K;
 const types=new Map(),pages=new Map(),linkId=k=>types.get(k)?.app||k;
 const app=k=>A.data.get(linkId(k)),enabled=k=>A.allowed(linkId(k));
 const title=k=>types.get(k)?.title||app(k)?.n||'生活紀錄';
 const route=k=>'go:days:'+(types.get(k)?.route||linkId(k));
 const words=(a,sep=' · ')=>a.filter(x=>x!==''&&x!=null&&x!==false).join(sep);
 const clip=(v,n=90)=>typeof v==='string'?v.trim().slice(0,n):'';
 const text=(v,n=90)=>clip(v,n).replace(/[\u0000-\u001f]/g,' ');
 const lines=(v,n=80)=>String(v||'').split(/[\r\n]+/).map(x=>text(x,180)).filter(Boolean).slice(0,n);
 const dayName=d=>!d?'':d===today()?'今天':d===T.shift(today(),1)?'明天':d===T.shift(today(),-1)?'昨天':d.substring(0,4)===today().slice(0,4)?d.slice(5).replace('-','/') :d;
 const keyOf=x=>'lifeEntry/'+x.id;
 const evtKey=e=>'lifeEvent/'+e.id;
 const fail=s=>{throw Error(s)};
 const assert=(ok,s='請檢查填寫的內容')=>ok||fail(s);
 const dateSort=(a,b)=>a.d.localeCompare(b.d)||(a.time||'24:00').localeCompare(b.time||'24:00')||b.updated-a.updated;
 const recent=(a,b)=>b.d.localeCompare(a.d)||(b.time||'').localeCompare(a.time||'')||b.updated-a.updated;
 const recurrence={once:'不重複',day:'每天',work:'週一至週五',week:'每週',month:'每月',year:'每年'};
 const photoId=v=>v===''||typeof v==='string'&&v.length<=60&&K.isPhoto(v);
 const cleanObj=v=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length<=58&&Object.entries(v).every(([k,x])=>
    /^[a-z][A-Za-z0-9]{0,29}$/.test(k)&&!Object.hasOwn(Object.prototype,k)&&
    (k==='cost'&&x===null||typeof x==='string'&&x.length<=5000||typeof x==='boolean'||Number.isFinite(x)&&Math.abs(x)<1e15||
      Array.isArray(x)&&x.length<=160&&x.every(s=>typeof s==='string'&&s.length<=320)));
 function valid(k,id,v){
   if(!T.validId(id)||v?.id!==id||!cleanObj(v)||!T.date(v.d)||v.time!==''&&!T.time(v.time)||
      typeof v.note!=='string'||!Number.isSafeInteger(v.updated)||!types.has(v.kind))return false;
   if(k==='lifeEvent')return T.validId(v.ref)&&
     (v.photo===undefined||v.kind==='plants'&&v.op==='care'&&photoId(v.photo))&&
     ['on','due'].every(key=>v[key]==null||typeof v[key]==='string')&&typeof v.op==='string'&&/^[a-zA-Z][\w]{0,28}$/.test(v.op)&&typeof v.label==='string'&&v.label.length<=72&&(!v.on||T.date(v.on))&&(!v.item||T.validId(v.item));
   const def=types.get(v.kind);
   return k==='lifeEntry'&&!!text(v.n)&&v.n.length<=120&&Number.isSafeInteger(v.created)&&
     photoId(v.photo)&&Object.hasOwn(recurrence,v.repeat)&&typeof v.until==='string'&&(!v.until||T.date(v.until)&&v.until>=v.d)&&
     (!!def.repeat||v.repeat==='once')&&(!!def.photo||!v.photo)&&(!v.url||typeof v.url==='string')&&
     (!v.end||T.time(v.end))&&(!v.url||!!K.validLink(v.url))&&
     typeof v.remind==='boolean'&&(!def.valid||def.valid(v)===true)
 }
 // Entries and events are immutable. Rebuilding a history must not rescan
 // unrelated entries when just one check mark changes.
 let cache;
 const bucket=(m,k,v)=>{const a=m.get(k);if(a)a.push(v);else m.set(k,[v])};
 const checked=new WeakSet();
 function usable(x){
    if(!x||typeof x!=='object')return false;
    if(checked.has(x))return true;
    const def=types.get(x.kind);
    if(!def||!T.validId(x.id)||typeof x.d!=='string'||!text(x.n)||typeof x.note!=='string'||typeof x.time!=='string'||
      !Object.hasOwn(recurrence,x.repeat)||!def.repeat&&x.repeat!=='once')return false;
    // Writes and imports undergo full validation. Protect a local restore
    // from damaged legacy tasks without throwing in the reminder loop.
    try{if(def.valid&&!def.valid(x))return false}catch{return false}
    checked.add(x);return true
 }
 function index(){
   const a=DB.version('lifeEntry'),b=DB.version('lifeEvent');
   if(cache&&cache.a===a&&cache.b===b)return cache;
   let entry=cache?.a===a?cache.entry:null;
   if(!entry){
      const groups=new Map(),map=new Map(),rows=[],dates=new Map(),recurring=[];
      for(const x of DB.all('lifeEntry')){
         if(!usable(x))continue;
         bucket(groups,x.kind,x);rows.push(x);map.set(x.id,x);
         if(x.repeat==='once')bucket(dates,x.d,x);else recurring.push(x)
      }
      entry={groups,map,rows,dates,recurring}
   }
   const past=new Map(),events=[],eventDates=new Map();
   for(const e of DB.all('lifeEvent')){
     if(!e||!e.kind||entry.map.get(e.ref)?.kind!==e.kind||typeof e.d!=='string'||typeof e.time!=='string')continue;
     bucket(past,e.ref,e);bucket(eventDates,e.d,e);events.push(e)
   }
   for(const es of past.values())if(es.length>1)es.sort(recent);
   return cache={a,b,entry,...entry,past,events,eventDates,queries:new Map()}
 }
 // Accelerate common edits to a loaded, large diary. Copy only the changed
 // arrays and buckets, preserving earlier snapshots held by open previews.
 // A date move, deletion, merge, or out-of-band write uses the full rebuild.
 function increment(previous,versions){
   if(!cache||cache.rows.length+cache.events.length<500||previous.size>8)return;
   const a=DB.version('lifeEntry'),b=DB.version('lifeEvent');
   if(cache.a===a&&cache.b===b)return;
   const prior=k=>(versions.get(k)||DB.generation)*2+Number(DB.useDemo);
   if(cache.a!==prior('lifeEntry')||cache.b!==prior('lifeEvent'))return;
   const edit=cache.a!==a,log=cache.b!==b;
   const {entry:old}=cache,entry=edit?{groups:new Map(old.groups),map:new Map(old.map),rows:old.rows.slice(),dates:new Map(old.dates),recurring:old.recurring}:old;
   const past=log?new Map(cache.past):cache.past,eventDates=log?new Map(cache.eventDates):cache.eventDates,events=log?cache.events.slice():cache.events;
   const amend=(arr,old,x)=>{
      if(old){
         const pos=arr.indexOf(old);if(pos<0)throw Error('index');
         arr[pos]=x
      }else arr.push(x);
      return arr
   };
   const revise=(map,key,before,value)=>map.set(key,amend((map.get(key)||[]).slice(),before,value));
   for(const [k,r] of previous){
      if(!k.startsWith('lifeEntry/'))continue;
      const x=DB.m[k]?.v,y=r?.v;
      if(!edit||!usable(x)||keyOf(x)!==k||r?.x||entry.map.get(x.id)!==y||
         y&&(x.kind!==y.kind||x.repeat!==y.repeat||x.d!==y.d))return;
      entry.map.set(x.id,x);
      amend(entry.rows,y,x);
      revise(entry.groups,x.kind,y,x);
      if(x.repeat==='once')revise(entry.dates,x.d,y,x);
      else entry.recurring=amend(entry.recurring.slice(),y,x)
   }
   for(const [k,r] of previous){
      if(!k.startsWith('lifeEvent/'))continue;
      const x=DB.m[k]?.v;
      if(!log||r||!x||evtKey(x)!==k||!valid('lifeEvent',x.id,x)||entry.map.get(x.ref)?.kind!==x.kind)return;
      events.push(x);revise(eventDates,x.d,null,x);
      revise(past,x.ref,null,x);past.get(x.ref).sort(recent)
   }
   cache={a,b,entry,...entry,past,events,eventDates,queries:new Map()}
 }
 // Bounded by local calendar days. Range lookups include recurring
 // candidates once, never expand a repeating task into separate records.
 function range(from,to,events=false){
    const I=index(),days=T.diff(from,to);
    if(days>90)return events?I.events:I.rows;
    const buckets=events?I.eventDates:I.dates,out=events?[]:I.recurring.slice();
    for(let i=0;i<=days;i++){
       const group=buckets.get(i?T.shift(from,i):from);
       if(group)for(const x of group)out.push(x)
    }
    return out
 }
 const get=id=>T.validId(id)?index().map.get(id):null;
 const all=k=>k?(index().groups.get(k)||[]).slice():index().rows.slice();
 const history=(x,op)=>(index().past.get(typeof x==='string'?x:x?.id)||[]).filter(e=>!op||e.op===op);
 const event=(x,op,label,extra={})=>({id:uid('de'),ref:x.id,kind:x.kind,d:today(),time:nowHM(),updated:Date.now(),op,label,note:'',...extra});
 function record(x,changes={},detail={}){
   const def=types.get(x?.kind);assert(def&&T.validId(x.id),'資料已變更，請重新開啟');
   const entries=[];
   const old=get(x.id);
   if(old&&old!==x||!old&&(DB.m[keyOf(x)]||!detail.create)||DB.outdated())fail('資料已變更，請重新開啟');
   const next={...x,...changes,updated:Date.now()};
   if(!valid('lifeEntry',next.id,next))fail('請檢查日期和欄位');
   if(!old||Object.keys(changes).length)entries.push([keyOf(next),next]);
   if(detail.event){
     const ev=detail.event;
     assert(valid('lifeEvent',ev.id,ev)&&ev.ref===x.id&&ev.kind===x.kind&&!DB.get('lifeEvent',ev.id));
     entries.push([evtKey(ev),ev])
   }
   const action=detail.title||(old?'修改':'新增')+title(x.kind);
   if(!DB.commit(entries,{title:action,toast:detail.toast||'已儲存',ai:!!detail.ai}))fail('未能儲存，請檢查本機空間');
   if(old?.photo&&old.photo!==next.photo)K.drop(old.photo);
   return get(next.id)
 }
 function mark(x,op,label,extra={},changes={}){
   if(!x||!enabled(x.kind))return;
   try{
     record(x,changes,{event:event(x,op,label,extra),title:label,toast:label});
     update();return true
   }catch(e){toast(e.message)}
 }
 function update(){
   if(Sheet.top()?.dyView){Sheet.refresh();fillPhotos()}
   else if(Sheet.top()?.weekView)Sheet.refresh()
   UI.render()
 }
 function remove(id){
   const x=get(id);if(!x||!enabled(x.kind))return;
   const why=types.get(x.kind).blocked?.(x);
   if(why)return toast(why);
   const past=history(x),files=[x.photo,...past.map(e=>e.photo)].filter(Boolean);
   ask2('刪除這筆紀錄？',x.n+(past.length?' 和相關歷程':'')+(files.length?'，含照片無法復原':''),'刪除',()=>{
      const now=history(x);
      if(!enabled(x.kind)||get(id)!==x||types.get(x.kind).blocked?.(x)||past.length!==now.length||now.some((e,i)=>e!==past[i]))return toast('資料已變更，請重新開啟');
      if(!DB.commit([[keyOf(x),null],...past.map(e=>[evtKey(e),null])],{title:'刪除'+title(x.kind),toast:'已刪除'}))return toast('未能刪除');
      K.dropMany(files);
      Sheet.closeAll(true);UI.render()
   })
 }
 const onMonth=(start,month)=>{
    const n=Number(start.slice(-2));
    const [year,m]=month.split('-').map(Number);
    return month+'-'+pad2(Math.min(n,new Date(Date.UTC(year,m,0)).getUTCDate()))
 };
 const matchesDate=(x,d)=>{
    if(d<x.d||x.until&&d>x.until)return false;
    switch(x.repeat){
      case 'day':return true;
      case 'work':{const w=new Date(d+'T00:00Z').getUTCDay();return w!==0&&w!==6}
      case 'week':return T.diff(x.d,d)%7===0;
      case 'year':if(x.d.slice(5,7)!==d.slice(5,7))return false;
      case 'month':return d===onMonth(x.d,d.slice(0,7));
      default:return x.d===d
    }
 };
 const occurs=(x,d=today())=>!!x&&T.date(d)&&matchesDate(x,d);
 // Constant-time next occurrence, including month-end and leap-year clamping.
 function when(x,from=today()){
   const day=x.d>from?x.d:from;
   if(occurs(x,day))return day;
   if(!x.repeat||x.repeat==='once'||x.until&&day>=x.until)return '';
   let next='';
   if(x.repeat==='month'||x.repeat==='year'){
      let y=+day.slice(0,4),m=+(x.repeat==='year'?x.d:day).slice(5,7);
      next=onMonth(x.d,y+'-'+pad2(m));
      if(next<day){
        if(x.repeat==='year')y++;
        else if(++m>12){m=1;y++}
        next=onMonth(x.d,y+'-'+pad2(m))
      }
   }else if(x.repeat==='week')next=T.shift(day,7-(T.diff(x.d,day)%7));
   else if(x.repeat==='work')next=T.shift(day,new Date(day+'T00:00Z').getUTCDay()===0?1:2);
   return next&&occurs(x,next)?next:''
 }
 // Previous occurrence for the library's most recent open slot. With a
 // clamped February date, always derive the next date from the original.
 function previous(x,through=today()){
    const d=x.until&&x.until<through?x.until:through;
    if(d<x.d)return '';
    if(x.repeat==='once')return x.d;
    if(occurs(x,d))return d;
    let prev='';
    if(x.repeat==='month'||x.repeat==='year'){
       let y=+d.slice(0,4),m=+(x.repeat==='year'?x.d:d).slice(5,7);
       prev=onMonth(x.d,y+'-'+pad2(m));
       if(prev>d){
          if(x.repeat==='year')y--;
          else if(--m<1){m=12;y--}
          prev=onMonth(x.d,y+'-'+pad2(m))
       }
    }else if(x.repeat==='week')prev=T.shift(d,-(T.diff(x.d,d)%7));
    else if(x.repeat==='work')prev=T.shift(d,new Date(d+'T00:00Z').getUTCDay()===0?-2:-1);
    return prev&&occurs(x,prev)?prev:''
 }
 const completeSteps=(x,d)=>x.steps.length===window.BluuAgenda?.completedSteps(x,d)?.length;
 const done=(x,on=today())=>{
   const def=types.get(x.kind);
   if(def.complete)return !!def.complete(x,on);
   const log=index().past.get(x.id);
   if(!log||def.requiresSteps&&x.steps.length&&!completeSteps(x,on))return false;
   return log.some(e=>e.op==='done'&&(x.repeat==='once'||e.on===on))
 };
 // The access set is checked on every read, including app / folder
 // visibility changes that do not change a row in the two life tables.
 const permitted=agenda=>new Set([...index().groups.keys()].filter(k=>(!agenda||types.get(k)?.agenda)&&enabled(k)));
 const cmp=(a,b)=>a===b?0:a<b?-1:1;
 const slotOrder=(a,b)=>cmp(a.time||'24:00',b.time||'24:00')||cmp(a.d,b.d)||b.updated-a.updated;
 function onDay(d=today(),overdue=false,pending=false){
    if(!T.date(d))return [];
    const I=index(),visible=permitted(true);
    const key=d+'|'+Number(overdue)+Number(pending)+'|'+[...visible].join(',');
    const old=I.queries.get(key);if(old)return old.slice();
    const out=[];
    for(const x of overdue?I.rows:range(d,d)){
       if(!visible.has(x.kind))continue;
       const spec=types.get(x.kind).agenda;
       const due=typeof spec==='function'?spec(x,d):x.repeat==='once'?x.d===d||overdue&&x.d<d:matchesDate(x,d);
       if(due&&(!pending||!done(x,d)))out.push(x)
    }
    out.sort(overdue&&pending?(a,b)=>Number(b.d<d&&b.repeat==='once')-Number(a.d<d&&a.repeat==='once')||slotOrder(a,b):slotOrder);
    if(I.queries.size>=48)I.queries.delete(I.queries.keys().next().value);
    I.queries.set(key,out);return out.slice()
 }
 const planned=(d=today(),overdue=false)=>onDay(d,overdue,true);
 function next(){
   if(S.privateView())return;
   const list=planned(),hm=nowHM();
   return list.find(x=>x.kind==='agenda'&&x.time&&x.time<=hm&&x.end>hm)
      ||list.find(x=>x.time&&x.time>=hm)||list.find(x=>!x.time)||list[0]
 }
 const todayList=()=>{
   if(S.privateView())return enabled('agenda')?jump('go:days:agenda','cal','開啟日程','已隱藏生活摘要'):'';
   const list=planned(today(),true);
   return h`${list.slice(0,6).map(x=>jump('dyView:'+x.id,app(x.kind).icon,x.n,words([x.d<today()&&x.repeat==='once'?dayName(x.d):'',x.time,title(x.kind)])))}
     ${enabled('agenda')?jump('go:days:agenda','cal','生活日曆',list.length?'還有 '+list.length+' 項':'查看或新增行程'):''}`
 };
 const repeatFields=x=>h`${group(select('repeat','重複',Object.entries(recurrence),x.repeat,'dyRecurring'),input('until','重複到',x.until,'date'))}`;
 const dateFields=(x,def)=>h`${def.date===false?'':group(input('d',def.date||'日期',x.d,'date',{req:true}),def.time?input('time',def.time===true?'時間':def.time,x.time,'time'):def.beside?.(x)||'')}
   ${def.repeat?repeatFields(x):''}`;
 ACTS.dyRecurring=(v,el)=>{
   const until=el.form.elements.until;if(!until)return;
   until.disabled=v==='once';until.closest('label').hidden=until.disabled
 };
 function blank(k,d){
    const now=Date.now();
    return {kind:k,id:uid('dl'),n:'',d,time:'',note:'',created:now,updated:now,repeat:'once',until:'',photo:'',remind:false}
 }
 // Same validator, single transaction and undo as the full task editor.
 function quickTask({n,d,time}){
   assert(enabled('lists')&&!S.privateView()&&T.date(d)&&(!time||T.time(time)),'請重新選擇日期');
   const base=blank('lists',d),name=text(ensure(n),120);
   assert(name&&n.length<=120,'請填入待辦');
   const fields=types.get('lists').read({},null,base);
   return record(base,{...fields,n:name,time:time||''},{create:true,toast:'已加入待辦 · '+dayName(d)})
 }
 function edit(k,id='',draft={},options={}){
   const def=types.get(k);
   if(!def||!enabled(k))return toast('這個應用已停用');
   const old=id?get(id):null;if(id&&old?.kind!==k)return toast('已沒有這筆紀錄');
   if(!draft||typeof draft!=='object')draft={};
   const base=blank(k,BluuRecords.entryDate()||today());
   const x=old?(options.prepare?{...old,...options.prepare(old)}:old):{...base,...def.initial?.(),...draft,id:base.id,kind:k};
   const dialog=form((old?'編輯':'新增')+title(k),o=>h`<div class="dyForm">
     ${options.notice?quiet(options.notice):''}
     ${input('n',def.name||'名稱',x.n,'text',{req:true,ph:def.example||'',maxlength:120})}
     ${def.first?.(x,o)||''}
     ${dateFields(x,def)}
     ${def.body?.(x,o)||''}
     ${def.reminders?check('remind','開啟時在布嚕提醒',x.remind):''}
     ${def.photo?h`<details class="dyPhotoForm"${attr('open',!!x.photo||!!options.file||!!def.showImage)}><summary>${ic('camera')}照片</summary>${K.filePick(x.photo)}${def.imageEdit?.(x,o)||''}</details>`:''}
     ${area('note','備註',x.note,'選填',2400,2)}
     ${def.footer?.(x)||''}</div>`,
     async(v,f,o)=>{
       if(id&&get(id)!==old)fail('紀錄已更新，請重新開啟');
       const d=def.date===false?x.d:v.d;
       const repeat=def.repeat&&Object.hasOwn(recurrence,v.repeat)?v.repeat:'once';
       const until=repeat==='once'?'':v.until||'';
       assert(T.date(d)&&(!until||T.date(until)&&until>=d),'請檢查起訖日期');
       const fields=def.read?.(v,f,x)||{};
       let image=x.photo||'';
       if(def.photo)image=def.upload?await def.upload(f,o,x):await K.upload(f,o,image);
       if(o.closed||Sheet.top()!==o)return;
       if(!enabled(k))fail('這個應用已停用');
       const changes={n:text(ensure(v.n),120),d,time:def.time?v.time||'':'',note:clip(v.note,2400),photo:image,repeat,until,remind:!!v.remind,...fields};
       options.checkSource?.();
       const out=record(old||base,changes,{ai:options.ai,create:!old});
       def.saved?.(out);options.saved?.(out);
       if(options.closeAll)Sheet.closeAll(true);else Sheet.close();
       UI.render();if(options.show)view(out.id)
     },{protected:true,button:options.button||'儲存',after:(f,o)=>{
        if(f.elements.repeat&&def.repeat)ACTS.dyRecurring(f.elements.repeat.value,f.elements.repeat);
        if(!o.setup){
          o.setup=true;def.bind?.(f,o,x);
          if(def.photo&&options.file)attach(f,options.file)
        }
      },onClose:o=>o.release?.()});
    return dialog
 }
 function attach(f,file){
   try{const input=f.elements.ph,dt=new DataTransfer();dt.items.add(file);input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));return true}
   catch{toast('需要再選一次相片');return false}
 }
 const fields=arr=>h`<dl class="dyFields">${arr.filter(([,v])=>v!==null&&v!==undefined&&v!==''&&v!==false).map(([n,v])=>h`<div><dt>${n}</dt><dd>${v}</dd></div>`)}</dl>`;
 const historyPanel=x=>{
   const rows=history(x).filter(v=>v.op!=='step');
   if(!rows.length)return '';
   const count=Sheet.top()?.limit||20;
   return h`<details class="dyHistory" open><summary>生活歷程 · ${rows.length}</summary>
    ${rows.slice(0,count).map(v=>h`<div><span>${v.d} ${v.time}</span><b>${v.label}</b>${v.kind==='plants'&&v.photo&&enabled('gardenAlbum')&&!S.privateView()?btn('leGrow:'+x.id+':'+v.id,'成長照片','s sm','camera'):''}${v.note?h`<p>${v.note}</p>`:''}</div>`)}
    ${rows.length>count?btn('dyHistory','查看更多','s sm wide'):''}</details>`
 };
 ACTS.dyHistory=()=>{const o=Sheet.top();o.limit=(o.limit||20)+20;Sheet.refresh()};
 function view(id,on=''){
   const x=get(id);
   if(!x||!enabled(x.kind))return toast('找不到這筆資料');
   const k=x.kind,def=types.get(k),date=T.date(on)?on:today();
   const o={title:title(k),protected:true,dyView:id,date,
     tools:()=>icoBtn('dyEdit:'+id,'edit','編輯'),
     body:()=>{
       const v=get(id);if(!v||!enabled(k))return quiet('已沒有這筆紀錄');
       const list=def.details?.(v,date)||[];
       return h`<div class="dyDetails">
        <div class="dySummary">${art(v)}<div><b>${v.n}</b><small>${def.caption?.(v,date)||words([v.d,v.time])}</small></div></div>
        ${def.content?.(v,date)||''}
        ${fields([...(def.date!==false&&def.showDate?.(v)!==false?[[def.date||'日期',words([v.d,v.time,v.end?'到 '+v.end:''])]]:[]),...list,
          ['重複',v.repeat!=='once'?words([recurrence[v.repeat],v.until?'至 '+v.until:'']):''],['備註',v.note]])}
        ${v.url?link(v.url,'開啟連結'):''}
        ${v.remind?quiet('開啟布嚕時提醒','bell'):''}
        ${def.actions?.(v,date)||''}${historyPanel(v)}
        ${route(k)!=='go:'+UI.tab+':'+UI.sub?jump(route(k),app(k).icon,'查看'+app(k).n):''}
        ${btn('dyRemove:'+id,'刪除紀錄','g sm wide','trash')}
       </div>`
     },after:()=>fillPhotos(),foot:()=>{const v=get(id);return v&&def.foot?def.foot(v,date):btn('close','完成','wide','check')}
   };
   Sheet.open(o)
 }
 const art=x=>x.photo?photo(x.photo,x.n):types.get(x.kind)?.art?.(x)||A.art(app(x.kind));
 const item=(x,when='',meta='',prefix='',trail=null,cls='')=>{
    const obj=typeof x==='string'?get(x):x;if(!obj)return '';
    const def=types.get(obj.kind);
    return h`<div class="dyRow ${cls}">${prefix}
      <button data-a="dyView:${obj.id}${when?':'+when:''}">
       ${prefix?'':art(obj)}
       <span><b>${obj.n}</b><small>${meta||def.caption?.(obj,when)||words([dayName(obj.d),obj.time])}</small></span>
       ${trail||ic('right')}</button></div>`
 };
 const empty=(k,n,about,act='')=>h`<section class="dyEmpty">
    ${A.art(app(k))}<h3>${n||'還沒有'+title(k)}</h3>${about?h`<p>${about}</p>`:''}
    ${act?btn(act,'新增'+title(k),'s sm','plus'):''}</section>`;
 const nav=ks=>h`<nav class="dyTabs" aria-label="切換工具">${ks.filter(enabled).map(k=>chip(route(k),BluuDesk.label(linkId(k)),UI.sub===k))}</nav>`;
 function shell(k,body,opt={}){
   const a=app(k),name=opt.title||a.n;
   return h`<section class="dyPage" data-area="${a.g}">
      <header class="vwToolHeading">
        ${icoBtn(opt.back||'bk:apps','left','回到'+(opt.from||'應用'),'vwBack')}
        ${title2(opt.en||'LIFE',name,h`<div class="spaceBtns">${opt.tools||''}${icoBtn('apGlobal','search','全域搜尋')}${opt.add===false?'':icoBtn(opt.add||'dyNew:'+k,'plus','新增'+title(k),'vwWrite')}</div>`)}
      </header>
      ${opt.nav?nav(opt.nav):''}
      ${body}
   </section>`
 }
 const texts=new WeakMap();
 const searchDoc=x=>{
    let doc=texts.get(x);
    if(doc)return doc;
    const detail=Object.entries(x).filter(([k])=>!['id','noteSecret','photo','url','created','updated','ref'].includes(k)).map(([,v])=>Array.isArray(v)?v.join(' '):v).join(' ');
    doc={title:x.n,detail};texts.set(x,doc);return doc
 };
 const findText=x=>searchDoc(x).detail;
 const choose=(k,options={})=>{
    const q=BluuFind.terms(options.q??''),filter=options.filter||(()=>true);
    return all(k).filter(x=>filter(x)&&(!q.length||BluuFind.match(searchDoc(x),q))).sort(options.order||dateSort)
 };
 const views=new Map();
 const state=k=>{if(!views.has(k))views.set(k,{q:'',filter:'',limit:32});return views.get(k)};
 const filter=(k,choices=[],always=false,ph='搜尋紀錄')=>{
   const s=state(k);
   return h`${always||(index().groups.get(k)?.length||0)>5||s.q?h`<label class="apFind">${ic('search')}<input type="search" autocomplete="off" placeholder="${ph}" aria-label="${ph}" data-i="dyQuery:${k}" value="${s.q}"></label>`:''}
     ${choices.length?h`<div class="chips dyFilter">${choices.map(t=>{const [id,n]=Array.isArray(t)?t:[t,t];return chip('dyFilter:'+k+':'+id,n,s.filter===id)})}</div>`:''}`
 };
 function redraw(k){
   if(!state(k).refresh)return;
   const root=$('#dyRows');if(!root)return;
   root.innerHTML=val(state(k).refresh());fillPhotos()
 }
 function list(k,render){
   state(k).refresh=render;return h`<div id="dyRows">${render()}</div>`
 }
 function limited(k,items,render){
   const s=state(k),chunk=items.slice(0,s.limit);
   return h`${render(chunk)}${items.length>chunk.length?btn('dyMore:'+k,'顯示更多 · '+(items.length-chunk.length),'wide sm s','down'):''}`
 }
 ACTS.dyQuery=(q,k)=>{Object.assign(state(k),{q,limit:32});redraw(k)};
 ACTS.dyFilter=(k,n)=>{Object.assign(state(k),{filter:n,limit:32});UI.render()};
 ACTS.dyMore=k=>{state(k).limit+=32;redraw(k)};
 ACTS.dyView=view;ACTS.dyEdit=id=>{if(get(id))edit(get(id).kind,id)};
 ACTS.dyNew=(k,d)=>edit(k,'',T.date(d)?{d}:{});
 ACTS.dyRemove=remove;
 function define(k,def){
   types.set(k,def)
 }
 const fallback=()=>h`${back('go:apps','應用')}${K.empty('apps','這個應用已停用','紀錄仍會保留','dsManage','管理應用')}`;
 PAGES.days=()=>PAGES.apps();
 function page(k,render,mount){
    pages.set(k,{render,mount});PAGES['days-'+k]=()=>enabled(k)?render():fallback()
 }
 function mount(){
    if(UI.tab==='days'){
      const active=$('.dyTabs [aria-pressed=true]');
      if(active)BluuView.reveal(active.closest('nav'),active,'center');
      if(enabled(UI.sub))pages.get(UI.sub)?.mount?.()
    }
 }
 const quick=()=>['agenda','lists','wallet','chores','parcels','outfits','plants','progress','last','shopping','pets','deadline'].filter(k=>types.has(k)&&enabled(k)).map(k=>['dyNew:'+k,title(k),app(k).picture]);
 BluuFind.stream('daily','生活',function*(){
   if(S.privateView())return;
   const visible=permitted(false);
   for(const x of index().rows){
     if(!visible.has(x.kind))continue;
     yield BluuFind.result(title(x.kind),app(x.kind).icon,x.n,words([x.d,x.time]),()=>view(x.id),findText(x))
   }
   for(const e of index().events){
     const x=get(e.ref);if(!x||!visible.has(x.kind)||e.op==='step')continue;
     yield BluuFind.result(title(x.kind),app(x.kind).icon,words([x.n,e.label]),words([e.d,e.time]),()=>view(x.id,e.d),e.note)
   }
 });
 function reset(){views.clear()}
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&UI.tab!=='days')reset()});
 addEventListener('bluu:covered',reset);
 return {types,pages,define,page,mount,art,quick,enabled,valid,app,route,title,linkId,words,clip,text,lines,dayName,assert,fail,recurrence,dateSort,recent,all,get,index,range,permitted,onDay,history,event,evtKey,record,mark,increment,update,occurs,when,previous,onMonth,done,planned,next,todayList,quickTask,edit,view,item,fields,empty,nav,shell,state,choose,filter,list,limited,findText,redraw,reset}
})();

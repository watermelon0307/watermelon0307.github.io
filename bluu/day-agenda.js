'use strict';
/* The month grid, reminders, home widget, assistant and library all address
   the same item. A repeat pattern is never expanded into saved copies. */
const BluuAgenda=window.BluuAgenda=(()=>{
 const D=BluuDay,K=BluuKit,T=BluuTravel,S=BluuSpace,A=BluuApps;
 const {input,select,check,area,group,row,quiet,form}=K;
 const {title,app,words,text,dayName,assert,history,done,enabled}=D;
 const tools=['agenda','lists','study','progress','deadline','waiting','last'];
 const dates=['日程','課表','排班','約定','提醒','其他'];
 const initial=()=>({d:today()});
 const date=()=>D.state('agenda').date||today();
 const set=d=>{if(!T.date(d))return;D.state('agenda').date=d};
 const correctDay=(x,d=today())=>x.repeat==='once'?x.d:d;
 const canTick=(x,d)=>x.repeat==='once'||d<=today()&&D.occurs(x,d);
 const tick=(x,d=today(),label='完成')=>canTick(x,d)?
    btn('agCheck:'+x.id+':'+d,done(x,d)?'取消完成':label,'wide'+(done(x,d)?' s':''),'check'):btn('close','返回','wide','left');
 const mark=(x,d)=>{
   const checked=done(x,d);if(!canTick(x,d))return h`<time class="dyTime">${x.time||dayName(d)}</time>`;
   return h`<button class="dyTick" aria-label="${(checked?'取消完成':x.steps?.length&&D.types.get(x.kind)?.requiresSteps&&x.steps.length>completedSteps(x,d).length?'核對':'完成')+' '+x.n}" aria-pressed="${checked}" data-a="agCheck:${x.id}:${d}">${checked?ic('check'):''}</button>`
 };
 ACTS.agCheck=(id,d)=>{
   const x=D.get(id);if(!x||!enabled(x.kind)||!T.date(d)||!canTick(x,d)||!D.types.get(x.kind)?.tick)return;
   const def=D.types.get(x.kind);
   const prev=history(x,'done').find(e=>x.repeat==='once'||e.on===d);
   if(prev){
      if(!DB.commit([[D.evtKey(prev),null]],{title:'取消完成',toast:'已取消完成'}))return toast('未能儲存');
      D.update();return
   }
   if(def.requiresSteps&&x.steps.length>completedSteps(x,d).length){
      if(Sheet.top()?.weekView||!Sheet.top()&&UI.tab==='days'&&UI.sub===x.kind)return D.view(id,d);
      return toast('先核對每一項')
   }
   D.mark(x,'done',def.completedLabel||'已完成',{on:correctDay(x,d),...d<today()&&x.repeat!=='once'?{d,time:''}:{}})
 };
 function monthStep(d,n){
   const day=new Date(Date.parse(d.slice(0,7)+'-01T00:00Z'));
   day.setUTCMonth(day.getUTCMonth()+n);
   const m=day.toISOString().slice(0,7);
   return D.onMonth(d,m)
 }
 function overlap(x,d,all=T.date(d)?D.range(d,d).filter(t=>t.kind==='agenda'):[]){
    if(!x.time||!x.end)return [];
    return all.filter(y=>x.id!==y.id&&y.time&&y.end&&D.occurs(y,d)&&x.time<y.end&&x.end>y.time)
 }
 const between=x=>x.time?x.time+(x.end?' – '+x.end:''):'全天';
 function warn(f,o,x){
   const fields=f.elements,view=f.querySelector('.agWarn');
   if(!view)return;
   const d=fields.d.value,t=fields.time.value,end=fields.end.value;
   const pending=overlap({id:x.id,time:t,end},d);
   view.textContent=!end?'':!t||t>=end?'結束時間應晚於開始':pending.length?'與「'+pending[0].n+'」時間重疊':'';
   view.hidden=!view.textContent
 }
 const basicStrings=(v,keys)=>keys.every(k=>typeof v[k]==='string');
 D.define('agenda',{
    title:'日程',name:'做什麼？',example:'放學後去圖書館',date:'開始日期',time:'開始時間',tick:true,
    repeat:true,reminders:true,agenda:true,initial,photo:true,
    body:x=>h`${group(input('end','結束時間',x.end,'time'),select('category','分類',dates,x.category))}<p class="agWarn" aria-live="polite" hidden></p>
      ${input('place','地點',x.place,'text',{ph:'選填'})}
      ${area('bring','要帶的物品',x.bring,'每行一件，會顯示在出門助手',800,2)}`,
    bind(f,o,x){f.addEventListener('input',()=>warn(f,o,x));warn(f,o,x)},
    read(v){
      assert(!v.end||v.time&&v.end>v.time,'請檢查開始與結束時間');
      return {end:v.end,category:v.category,place:text(v.place,120),bring:D.clip(v.bring,800)}
    },
    valid:x=>dates.includes(x.category)&&basicStrings(x,['end','place','bring'])&&(!x.end||!!x.time&&x.end>x.time),
    saved:x=>set(x.d),
    details:x=>[['類別',x.category],['地點',x.place],['攜帶',x.bring]],
    caption:x=>words([x.category,dayName(x.d),between(x)]),
    actions:(x,d)=>h`${x.bring&&enabled('outdoor')?jump('agPack:'+x.id+':'+d,'check','建立出門清單'):''}
      ${A.allowed('chizu')&&BluuChizu.hosted?jump('czSendDay:'+x.id+':'+d,'cal','交給芝芝','先核對日程草稿'):''}
      ${D.occurs(x,d)&&overlap(x,d).length?quiet('同時段另有行程','time'):''}`,
    foot:(x,d)=>tick(x,d,'已完成日程')
 });
 ACTS.agPack=(id,d)=>{
   const x=D.get(id);if(x?.kind!=='agenda'||!enabled('agenda'))return;
   const day=T.date(d)&&D.occurs(x,d)?d:D.when(x)||x.d;
   const old=D.all('outdoor').find(a=>a.source===id&&D.occurs(a,day));
   if(old)return D.view(old.id,day);
   D.edit('outdoor','',{n:x.n,d:day,time:x.time,place:x.place,steps:D.lines(x.bring),source:x.id})
 };
 const matches=(x,filter)=>!filter||x.category===filter||filter==='tasks'&&x.kind!=='agenda';
 function dayRows(d,filter='',over=false){
   const rows=D.onDay(d,over);return filter?rows.filter(x=>matches(x,filter)):rows
 }
 // Intervals sorted by start need only the furthest end seen so far.
 // Skip all-day and untimed slots, touching endpoints are not clashes.
 function conflicts(rs){
   const out=new Set();
   let far;
   for(const x of rs){
      if(x.kind!=='agenda'||!x.end||!x.time)continue;
      if(far&&x.time<far.end){out.add(x.id);out.add(far.id)}
      if(!far||x.end>far.end)far=x
   }
   return out
 }
 function calendar(selected,month,filter){
   const date=selected.slice(0,7),start=monday(month?date+'-01':selected);
   const count=month?Math.ceil(T.diff(start,monthStep(date+'-01',1))/7)*7:7;
   const current=today();
   return h`<section class="agCalendar" aria-label="生活日曆">
     <div class="agBar">
       <button data-a="agPick" aria-label="${date} 選擇日期">${date.slice(0,4)} 年 ${+date.slice(5)} 月 ${ic('vCaret')}</button>
       <button data-a="agMonth" aria-label="切換成${month?'週':'月'}曆" class="agSwitch">${month?'週':'月'}曆</button>
       ${btn('agDate:'+current,'今天','s sm')}
       ${icoBtn('agStep:-1','left',month?'上個月':'上週')}${icoBtn('agStep:1','right',month?'下個月':'下週')}
     </div>
     <div class="agGrid" role="group" aria-label="${month?'月曆':'週曆'}">
       ${[...'一二三四五六日'].map(w=>h`<small>${w}</small>`)}
       ${Array.from({length:count},(_,i)=>{
         const d=T.shift(start,i);
         if(!T.date(d))return h`<i></i>`;
         const rs=dayRows(d,filter),n=rs.length,events=n&&rs.some(x=>x.kind==='agenda'),tasks=n&&rs.some(x=>x.kind!=='agenda');
         return h`<button data-a="agDate:${d}" tabindex="${d===selected?0:-1}"
            aria-label="${d+' 星期'+wdOf(d)+(n?'・'+n+' 項':'')}" aria-pressed="${selected===d}" aria-current="${d===current?'date':'false'}"
            class="${d===current?'isToday':month&&!d.startsWith(date)?'otherMonth':''}">${+d.slice(8)}
            ${n?h`<span aria-hidden="true">${events?h`<i></i>`:''}${tasks?h`<i class="agTask"></i>`:''}</span>`:''}</button>`
       })}
     </div>
   </section>`
 }
 function pick(d,focus=false){
   if(!T.date(d))return;
   Object.assign(D.state('agenda'),{q:'',limit:32,search:false});
   set(d);UI.render();
   if(focus)$('#page .agGrid [aria-pressed=true]')?.focus({preventScroll:true})
 }
 ACTS.agDate=d=>pick(d);
 ACTS.agStep=s=>pick(D.state('agenda').week?T.shift(date(),7*Number(s)):monthStep(date(),Number(s)));
 ACTS.agMonth=()=>{const a=D.state('agenda');a.week=!a.week;UI.render()};
 ACTS.agPick=()=>form('跳到指定日期',()=>input('d','日期',date(),'date',{req:true,min:'1000-01-01',max:'2999-12-31'}),v=>{
    assert(T.date(v.d),'請檢查日期');Sheet.close();pick(v.d,true)
 },{button:'前往'});
 ACTS.agFind=()=>{
    const s=D.state('agenda'),open=!(s.q||s.search);
    Object.assign(s,{q:'',search:open,limit:32});UI.render();
    $(open?'.agPanel input[type=search]':'.agPanel [data-a=agFind]')?.focus({preventScroll:true})
 };
 function wireDays(){
   const grid=$('.agGrid');
   if(!grid||grid.dataset.vwTurn)return;
   BluuView.turn(grid,n=>ACTS.agStep(n));
   grid.addEventListener('keydown',e=>{
      if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.defaultPrevented||!e.target.matches('button'))return;
      const d=e.target.dataset.a.slice(7),steps={ArrowUp:-7,ArrowDown:7,ArrowLeft:-1,ArrowRight:1};
      if(!T.date(d))return;
      const next=Object.hasOwn(steps,e.key)?T.shift(d,steps[e.key]):e.key==='Home'?monday(d):e.key==='End'?T.shift(monday(d),6):
          e.key==='PageUp'?monthStep(d,-1):e.key==='PageDown'?monthStep(d,1):'';
      if(next){e.preventDefault();pick(next,true)}
   });
   $('.agPanel input[type=search]')?.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&!e.isComposing){e.preventDefault();ACTS.agFind()}
   })
 }
 const calendarCard=(x,d,clash)=>h`<div class="agSlot${done(x,d)?' agDone':''}" data-kind="${x.kind}" data-clash="${String(!!clash)}">
    <div>${x.time||'全天'}<small>${x.end||''}</small></div>
    <button data-a="dyView:${x.id}:${d}"><span>${x.n}</span><small>${words([x.kind==='agenda'?x.category:title(x.kind),x.place,clash?'時段重疊':''])}</small></button>
    ${D.types.get(x.kind).tick&&canTick(x,d)?mark(x,d):icoBtn('dyView:'+x.id+':'+d,'right','查看')}
 </div>`;
 function dayPanel(d){
   const s=D.state('agenda'),rs=dayRows(d,s.filter),clashing=conflicts(rs);
   const search=!!(s.search||s.q);
   return h`<section class="agPanel" data-search="${String(search)}">
    <div class="vwAgHead">
      <h2 aria-live="polite">${search?'搜尋所有日期':(d===today()?'今天 · ':'')+mdOf(d)+' 星期'+wdOf(d)}</h2>
      <button aria-label="${search?'關閉搜尋':'搜尋所有日期'}" data-a="agFind" aria-expanded="${search}">${ic(search?'x':'search')}</button>
      <button class="vwNew" data-a="dyNew:agenda:${d}">${ic('plus')} 新增日程</button>
    </div>
    ${D.filter('agenda',[['','全部'],'課表','排班',['tasks','生活事項']],true,'搜尋所有日期')}
    ${D.list('agenda',()=>{
      if(s.q){
        const allowed=D.permitted(true);
        const result=D.choose('',{q:s.q,filter:x=>allowed.has(x.kind)&&matches(x,s.filter)});
        return D.limited('agenda',result,rows=>rows.length?rows.map(x=>D.item(x)):quiet('找不到相符的日程'))
      }
      return D.limited('agenda',rs,rows=>rows.length?h`<div class="agSlots">${rows.map(x=>calendarCard(x,d,clashing.has(x.id)))}</div>`:
        D.empty('agenda',s.filter?'沒有相符項目':'這天還沒有安排',s.filter?'試試其他分類':'為自己留點時間'))
    })}
    ${S.privateView()||s.filter?'':h`<div class="dyStack">
      ${A.allowed('travel')?T.list().filter(x=>!x.archived&&d>=x.start&&d<=x.end).map(x=>jump('go:travel:book:'+x.id,'suitcase',x.name,'旅行手帳')):''}
      ${A.allowed('remind')&&Health.due(d).length?jump('reminders','bell','健康提醒','開啟原本的安排'):''}</div>`}
   </section>`
 }
 D.page('agenda',()=>{
    const sel=date(),s=D.state('agenda');
    return D.shell('agenda',h`<div class="dySplit"><div>${calendar(sel,!s.week,s.filter)}
     ${S.privateView()?'':h`<div class="agTools">${btn('wkView:'+sel,'一週安排','s sm','cal')}${btn('wkGaps:'+sel+':1','找空檔','s sm','time')}${btn('icalOpen','日曆工具','s sm','download')}</div>`}</div>
     ${dayPanel(sel)}</div>`,{en:'CALENDAR',add:'dyNew:agenda:'+sel,nav:tools})
 },wireDays);
 const checkCodes=x=>Array.isArray(x.steps)&&x.steps.length<=80&&Array.isArray(x.stepIds)&&x.stepIds.length===x.steps.length&&x.stepIds.every(T.validId)&&new Set(x.stepIds).size===x.steps.length;
 function stepData(v,x){
    const a=String(v||'').split(/\r?\n/).map(k=>k.trim()).filter(Boolean);
    assert(a.length<=80&&a.every(y=>y.length<=180),'最多 80 項，每項 180 字');
    const prev=[...(x.steps||[])];
    const ids=a.map(n=>{const at=prev.indexOf(n);if(at>=0&&x.stepIds?.[at]){prev[at]=null;return x.stepIds[at]}return uid('st')});
    return {steps:a,stepIds:ids}
 }
 function completedSteps(x,d=today()){
    const checked=new Set(history(x,'step').filter(e=>x.repeat==='once'||e.on===d).map(e=>e.item));
    return x.stepIds.filter(k=>checked.has(k))
 }
 const steps=(x,d)=>{
    if(!x.steps.length)return '';
    const ok=completedSteps(x,d);
    return h`<div class="agSteps">
      ${K.progress(ok.length,x.steps.length,'核對進度')}
      ${x.steps.map((s,i)=>h`<button data-a="agStepCheck:${x.id}:${i}:${d}" aria-pressed="${ok.includes(x.stepIds[i])}"${K.attr('disabled',!canTick(x,d))}><i>${ic('check')}</i>${s}</button>`)}
    </div>`
 };
 ACTS.agStepCheck=(id,i,d)=>{
    const x=D.get(id);if(!x||!enabled(x.kind)||!x.stepIds?.[i]||!T.date(d)||!canTick(x,d))return;
    const item=x.stepIds[i],e=history(x,'step').find(y=>y.item===item&&(x.repeat==='once'||y.on===d));
    const doneEvent=history(x,'done').find(y=>x.repeat==='once'||y.on===d);
    const change=e?[[D.evtKey(e),null]]:[];
    if(!e){
       const add=D.event(x,'step','已核對',{on:correctDay(x,d),item});
       change.push([D.evtKey(add),add])
    }
    if(doneEvent)change.push([D.evtKey(doneEvent),null]);
    if(!DB.commit(change,{title:'核對清單'}))return toast('未能儲存');
    D.update()
 };
 function defineTask(k,props={}){
   const n=props.title||'待辦';
   D.define(k,{
     title:n,tick:true,agenda:true,repeat:true,time:true,reminders:true,requiresSteps:true,
     date:props.date||'預定日期',name:props.name||'要做什麼？',example:props.example||'例　整理明天的書包',
     first:x=>group(input('who','負責人',x.who,'text',{ph:'自己'}),input('place',props.place||'地點',x.place)),
     body:x=>h`${area('steps',props.steps||'子任務',x.steps?.join('\n'),'每行一項',3800,4)}${input('url','相關連結',x.url,'url',{ph:'https://',maxlength:900})}`,
     initial:()=>({...initial(),repeat:props.repeat||'once'}),
     valid:x=>basicStrings(x,['who','place','source'])&&checkCodes(x),
     read(v,f,x){
        const parts=stepData(v.steps,x);
        assert(!props.mandatory||parts.steps.length,'請填入清單內容');
        return {...parts,who:text(v.who,120),place:text(v.place,120),source:T.validId(x.source)?x.source:'',url:v.url?ensureURL(v.url):''}
     },
     details:x=>[['負責人',x.who],[props.place||'地點',x.place]],
     caption:(x,d=today())=>words([x.repeat==='once'?dayName(x.d):D.recurrence[x.repeat],x.time,x.who,x.steps.length?completedSteps(x,d||today()).length+' / '+x.steps.length:'']),
     content:(x,d)=>steps(x,d),
     actions:(x,d)=>h`${k==='outdoor'&&A.allowed('agenda')&&D.get(x.source)?.kind==='agenda'?jump('dyView:'+x.source+':'+x.d,'cal','查看原本日程'):k==='chores'&&A.allowed('handoff')?jump('agHandoff:'+x.id,'stampMail','加入交接手冊'):''}
       ${x.steps.length&&enabled('templates')&&!S.privateView()?jump('ltKeep:'+x.id,'star','存為範本','只保留名稱與步驟'):''}
       ${k==='lists'&&A.allowed('chizu')&&BluuChizu.hosted?jump('czSendDay:'+x.id+':'+d,'cal','交給芝芝','先核對待辦草稿'):''}`,
     foot:(x,d)=>tick(x,d,props.finish||'完成待辦'),completedLabel:props.completedLabel||'已完成'
   })
 }
 function ensureURL(url){const u=K.validLink(url);assert(u,'請使用有效的 HTTPS 網址');return u}
 defineTask('lists');
 defineTask('chores',{title:'家務',date:'下次日期',place:'房間',example:'例　換床單',steps:'清潔步驟',finish:'完成家務',completedLabel:'完成家務'});
 defineTask('outdoor',{title:'出門清單',steps:'必帶物品',date:'出門日期',name:'清單名稱',mandatory:true,example:'例　上課用品',finish:'核對完畢'});
 // Drafts never write a task or subscribe the person to reminders. Editing
 // a one-off due date leaves the same item, checked steps and undo record.
 const examples={
    lists:[['上課準備','下載講義','整理筆記','放好文具'],['週末採買','看冰箱','列出缺的用品','帶購物袋'],['交件前','核對內容','檢查檔名','備份檔案']],
    chores:[['換床單','換枕套','換床單','清洗寢具'],['整理書桌','收好文具','擦桌面','文件歸位'],['冰箱整理','核對效期','整理分區','更新採買']],
    outdoor:[['日常出門','鑰匙','手機','錢包','水杯'],['雨天','雨傘','防水袋','小毛巾'],['拍照散步','相機','記憶卡','電池','水杯']]
 };
 ACTS.agExample=(k,i)=>{
    const a=Object.hasOwn(examples,k)&&examples[k][Number(i)];
    if(!a||!enabled(k))return;
    D.edit(k,'',{n:a[0],steps:a.slice(1)},{notice:'可增減勾選項目',saved:()=>Object.assign(D.state(k),{filter:'',q:'',limit:32})})
 };
 const shiftable=x=>x&&Object.hasOwn(examples,x.kind)&&x.repeat==='once'&&enabled(x.kind)&&!done(x);
 ACTS.agShift=id=>{
    const x=D.get(id);if(!shiftable(x))return;
    const base=today(),tomorrow=T.shift(base,1);
    form('調整日期',()=>h`<div class="agShift">
      <b>${x.n}</b><small>原定 ${words([x.d,x.time])}</small>
      <div class="chips">${[[base,'今天'],[tomorrow,'明天'],[T.shift(base,7),'一週後']].map(([v,label])=>h`<button type="button" class="chip" data-a="agDue:${v}" aria-pressed="${x.d===v}">${label}</button>`)}</div>
      ${group(input('d','日期',x.d,'date',{req:true}),input('time','時間',x.time,'time'))}
      ${x.remind?quiet('布嚕提醒會同步移動','bell'):''}</div>`,
      v=>{
         assert(shiftable(x)&&x===D.get(id),'清單有變動，請重新開啟');
         assert(T.date(v.d)&&(!v.time||T.time(v.time)),'請檢查日期與時間');
         if(x.d!==v.d||x.time!==v.time)D.record(x,{d:v.d,time:v.time||'',until:''},{title:'調整日期',toast:'已調整日期'});
         Sheet.close();D.update()
      },{protected:true,button:'確認日期',after:f=>{
         f.elements.d.oninput=()=>{for(const b of f.querySelectorAll('[data-a^="agDue:"]'))b.setAttribute('aria-pressed',b.dataset.a==='agDue:'+f.elements.d.value)}
      }})
 };
 ACTS.agDue=d=>{
    const input=$('#modal .agShift input[name=d]');if(input&&T.date(d)){input.value=d;input.oninput()}
 };
 function taskList(k,extra={}){
    const s=D.state(k),day=today(),list=D.all(k),has=list.length>0,nextDay=T.shift(day,1);
    // Rank once per render instead of scanning the pending array for
    // each row on each keystroke. Never complete an expired series.
    const slots=['之前的待辦','今天','接下來','已完成','重複已結束'],buckets=[0,0,0,0,0],info=new Map();
    for(const x of list){
       const once=x.repeat==='once',ok=done(x,day),due=once?x.d:D.when(x,day);
       const order=ok?3:!due?4:due<day?0:due===day?1:2;
       info.set(x,{due,order});buckets[order]++
    }
    const total=buckets[0]+buckets[1];
    const group=x=>info.get(x).order;
    const select=x=>s.filter==='all'||(s.filter==='done'?group(x)===3:s.filter==='now'?group(x)<=1:s.filter==='soon'?group(x)===2:group(x)<3||group(x)===3&&x.repeat!=='once'&&!!D.when(x,nextDay));
    const compare=(a,b)=>group(a)-group(b)||(group(a)===3?b.updated-a.updated:info.get(a).due.localeCompare(info.get(b).due)||(a.time||'24:00').localeCompare(b.time||'24:00')||b.updated-a.updated);
    const row=x=>{
        const {order,due}=info.get(x),repeat=x.repeat!=='once',ok=order===3;
        const linked=repeat&&order<3?D.recurrence[x.repeat]:'';
        const sub=words([order===4?'截至 '+dayName(x.until||x.d):due===day&&order===1?'':dayName(due),x.time,linked,x.place,x.who]);
        const date=order===2&&repeat?due:day,n=x.steps.length;
        const trail=n?h`<em class="agCount">${completedSteps(x,date).length}/${n}${ic('right')}</em>`:ic('right');
        return h`<div class="agWork">${D.item(x,date,sub||(ok?'已完成':'全天'),mark(x,date),trail,ok?'agDone':'')}
          ${!repeat&&!ok?icoBtn('agShift:'+x.id,'cal','改期 '+x.n):''}</div>`
    };
    const show=()=>{
       const rows=D.choose(k,{q:s.q,filter:select,order:compare});
       if(!rows.length)return h`<p class="agNone" role="status">${s.q?'找不到相符事項':s.filter==='done'?'還沒有完成的事項':s.filter==='soon'?'還沒有後續安排':'目前沒有待辦'}</p>`;
       const numbers=[0,0,0,0,0];for(const x of rows)numbers[group(x)]++;
       return D.limited(k,rows,chunk=>h`<div class="agTasks">${chunk.map((x,i)=>h`
         ${i===0||group(chunk[i-1])!==group(x)?h`<h3 data-cat="${group(x)}">${slots[group(x)]}<small>${numbers[group(x)]}</small></h3>`:''}${row(x)}`)}</div>`)
    };
    const mine=has&&BluuLists.forKind(k).length>0;
    const templates=h`<section class="agSeeds">${mine?'':BluuLists.header(k)}${examples[k].map(([name,...steps],i)=>jump('agExample:'+k+':'+i,['check','star','layers'][i],name,steps.join('、')))}</section>`;
    return D.shell(k,h`<div class="dySplit agWorkList"><div class="agToolsSide">
       <section class="dyHero">${A.art(app(k))}<div><small>${has?'截至今天':day.slice(5).replace('-',' / ')}</small><strong>${has?total+' 項待辦':k==='lists'?'先記一件事':k==='chores'?'從哪裡整理？':'要帶些什麼？'}</strong>
        ${btn('dyNew:'+k,'新增'+title(k),'sm','plus')}</div></section>
       <div class="agRelated">${extra.actions||''}</div>
       ${mine?h`<section class="agSeeds">${BluuLists.header(k,'我的範本')}</section>`:''}
       ${has?h`<details class="dyFold"><summary>${mine?'內建範本':'常用範本'}</summary>${templates}</details>`:''}</div>
       <section class="agMine">${has?h`${D.filter(k,[['','進行中'],['now','待處理'],['soon','接下來'],['done','已完成'],['all','全部']],true,'搜尋名稱、地點或步驟')}
       ${D.list(k,show)}`:templates}</section></div>`,{en:extra.en||'TASKS',nav:extra.nav||tools,add:has?undefined:false})
 }
 D.page('lists',()=>taskList('lists',{actions:h`${A.allowed('projects')?jump('lifeList:task','layers','生活任務','旅行、搬家和入學'):''}${enabled('outdoor')?jump('go:days:outdoor','check','出門助手'):''}${A.allowed('myRitual')?jump('go:routine:plan','cal','日常習慣'):''}`}));
 D.define('deadline',{title:'倒數日',date:'日期',repeat:true,agenda:true,reminders:true,photo:true,example:'例　畢業典禮',
   first:x=>input('person','對象或地點',x.person),read:v=>({person:text(v.person)}),valid:x=>typeof x.person==='string',
   caption:x=>words([x.person,x.d,D.recurrence[x.repeat]]),details:x=>[['對象或地點',x.person]]});
 D.page('deadline',()=>{
   const items=D.all('deadline').map(x=>({x,d:D.when(x)||x.d})).sort((a,b)=>a.d<today()!== (b.d<today())?a.d<today()?1:-1:a.d.localeCompare(b.d));
   return D.shell('deadline',h`${items.length?h`<div class="agCountdown">${items.map(({x,d})=>{
     const n=T.diff(today(),d);
     return h`<button data-a="dyView:${x.id}">${x.photo?K.photo(x.photo):A.art(app('deadline'))}<span><b>${x.n}</b><small>${d}</small></span><strong>${n===0?'今天':n>0?n+' 天':'已過 '+(-n)+' 天'}</strong></button>`
   })}</div>`:D.empty('deadline','記住重要的日子','選日期，也可以每年重複','dyNew:deadline')}`,{en:'COUNTDOWN',nav:tools})
 });
 D.define('waiting',{title:'等待事項',agenda:true,tick:true,reminders:true,date:'下次追蹤',time:true,photo:true,
    body:x=>h`${group(select('category','事項',['申請','退款','維修','回覆','其他'],x.category),input('who','聯絡人',x.who))}${input('url','進度連結',x.url,'url',{ph:'https://'})}`,
    read:v=>({category:text(v.category),who:text(v.who),url:v.url?ensureURL(v.url):''}),
    valid:x=>basicStrings(x,['category','who']),caption:x=>words([x.category,dayName(x.d),x.who,done(x)?'已結束':'']),
    details:x=>[['聯絡人',x.who]],actions:x=>btn('agNote:'+x.id,'補充進度','s wide','edit'),foot:(x,d)=>tick(x,d,'結束等待')
 });
 function addNote(id,preset,onSave){
   const x=D.get(id);if(!x||!enabled(x.kind))return;
   const release=x.kind==='progress'||x.kind==='study',waiting=x.kind==='waiting';
   const where=typeof preset==='string'&&preset?D.text(preset):x.where;
   form(release?'儲存進度':'補充紀錄',()=>h`${group(input('d','日期',today(),'date',{req:true,max:today()}),input('time','時間',nowHM(),'time',{req:true}))}
      ${release?input('where','上次停在',where,'text',{ph:'例如　第 32 頁'}):''}
      ${release?input('next','下一步',x.next):''}
      ${waiting?input('nextDay','下次追蹤',x.d,'date',{req:true}):''}
      ${area('note','這次的紀錄','','選填',900,3)}`,v=>{
      assert(T.date(v.d)&&v.d<=today()&&T.time(v.time),'請確認時間');
      assert(D.get(id)===x&&enabled(x.kind)&&(!onSave||D.enabled('ask')&&!BluuSpace.privateView()),'進度已變動，請重新核對');
      const changes=release?{where:text(v.where),next:text(v.next)}:waiting?{d:v.nextDay}:{};
      const label=release?'更新進度':waiting?'更新等待狀況':'已記錄';
      const note=words([release&&text(v.where),release&&v.next&&'接著 '+text(v.next),D.clip(v.note,900)],'\n');
      D.record(x,changes,{event:D.event(x,'note',label,{d:v.d,time:v.time,note}),title:label});
      onSave?.();K.update()
    },{protected:true})
 }
 ACTS.agNote=id=>addNote(id);
 D.define('last',{title:'上次紀錄',name:'做了什麼？',time:true,example:'換床單、剪頭髮',initial:()=>({time:nowHM()}),
   read:v=>{assert(v.d<=today(),'請選擇今天或之前的日期');return {}},
   caption:x=>words([x.d,x.time]),foot:x=>btn('agNote:'+x.id,'再記一次','wide','plus')
 });
 const lastList=()=>{
   const items=[],d=today(),I=D.index(),visible=D.permitted(false);
   if(visible.has('last'))for(const x of D.all('last'))items.push({x,d:x.d,time:x.time,label:'手動紀錄'});
   for(const e of I.events)if(visible.has(e.kind)&&!['step','share'].includes(e.op)&&e.d<=d)
       items.push({x:I.map.get(e.ref),d:e.d,time:e.time,label:e.label,note:e.note});
   return items.sort((a,b)=>b.d.localeCompare(a.d)||b.time.localeCompare(a.time))
 };
 const research=k=>{
    const s=D.state(k),last=k==='last';
    return D.shell(k,h`${D.filter(k,last?[]:[['','待回覆'],['all','全部']],true,last?'上次做了什麼？':'搜尋申請、退款或維修')}
      ${D.list(k,()=>{
        const q=BluuFind.terms(s.q);
        const rows=last?lastList().filter(o=>BluuFind.match({title:o.x.n,more:words([o.label,o.note,o.x.note])},q)):D.choose(k,{q:s.q,filter:x=>s.filter==='all'||!done(x)});
        return D.limited(k,rows,chunk=>chunk.length?h`<div class="dyStack">${chunk.map(o=>last?D.item(o.x,o.d,words([dayName(o.d),o.time,o.label])):D.item(o))}</div>`:D.empty(k,'目前沒有紀錄',last?'家務與照護歷程也會出現在這裡':'保留每次跟進的消息','dyNew:'+k))
      })}
      ${last&&A.allowed('memory')?jump('lifeMemory','search','搜尋生活記憶'):''}`,{en:last?'HISTORY':'WAITING',nav:tools})
 };
 for(const k of ['waiting','last'])D.page(k,()=>research(k));
 for(const k of ['study','progress']){
   D.define(k,{title:k==='study'?'學習計畫':'專案',name:k==='study'?'想學什麼？':'作品或專案',date:'開始日期',photo:true,
     body:x=>h`${input('where','上次停在',x.where)}${input('next','下一步',x.next,'text',{ph:'例如　複習第一章'})}${group(K.num('minutes','需要幾分鐘',x.minutes,{step:1,max:1440}),input('url','相關連結',x.url,'url',{ph:'https://',maxlength:900}))}`,
     read:v=>({where:text(v.where),next:text(v.next),minutes:Math.round(K.amount(v.minutes,1440)),url:v.url?ensureURL(v.url):''}),
     valid:x=>basicStrings(x,['where','next'])&&Number.isInteger(x.minutes)&&x.minutes>=0&&x.minutes<=1440,
     caption:x=>words([x.where,x.next?('接著 '+x.next):'',x.minutes?x.minutes+' 分':''])||'尚未記下進度',
     details:x=>[['上次停在',x.where],['下一步',x.next],['所需時間',x.minutes?x.minutes+' 分鐘':'']],
     actions:x=>h`${A.allowed('h_habit')?jump('focusTimer:habit','time','專注計時'):''}${jump('agCheck:'+x.id+':'+today(),'check',done(x)?'繼續進行':'標記完成')}`,
     tick:true,foot:x=>btn('agNote:'+x.id,'更新進度','wide','plus')});
   D.page(k,()=>{
      const s=D.state(k);
      return D.shell(k,h`<div class="dySplit"><div>
       <section class="dyHero">${A.art(app(k))}<div><small>${k==='study'?'學習空間':'接續上次的作品'}</small><strong>${D.all(k).filter(x=>!done(x)).length} 項進行中</strong>
       ${A.allowed('h_habit')?btn('focusTimer:habit','專注計時','sm','time'):btn('dyNew:'+k,'新增','sm','plus')}</div></section>
       ${enabled('agenda')?jump('agClass','cal','課表'):''}${A.allowed('free')?jump('lifeFree','time','空閒推薦'):''}${A.allowed('resume')?jump('lifeResume','right','繼續上次'):''}
       </div><div>${D.filter(k,[['','進行中'],['done','已完成']])}
       ${D.list(k,()=>{
          const a=D.choose(k,{q:s.q,filter:x=>done(x)===(s.filter==='done'),order:(a,b)=>b.updated-a.updated});
          return D.limited(k,a,rows=>rows.length?h`<div class="dyStack">${rows.map(x=>D.item(x))}</div>`:D.empty(k,'還沒有符合的計畫','記下進度，接著做','dyNew:'+k))
       })}</div></div>`,{en:k==='study'?'STUDY':'PROJECT',nav:tools})
   })
 }
 ACTS.agClass=()=>{D.state('agenda').filter='課表';UI.go('days','agenda')};
 return {addNote,date,set,dates,monthStep,dayRows,overlap,taskList,completedSteps,stepData,steps,shiftable,ensureURL,basicStrings,checkCodes,tools,tick,mark,lastList}
})();

/* A seven-day view backed by the same local calendar. Appointments lacking
   an end time are marked, never inferred to be a full-day reservation. */
const BluuWeek=window.BluuWeek=(()=>{
 const D=BluuDay,K=BluuKit,T=BluuTravel,S=BluuSpace;
 const {input,group,select,form,quiet,area}=K;
 const enabled=()=>D.enabled('agenda')&&!S.privateView();
 const labels=[15,30,45,60,90,120];
 const periods={day:['整天','08:00','21:00'],morning:['上午','08:00','12:00'],after:['下午','12:00','18:00'],night:['晚上','18:00','22:00']};
 const safeDate=d=>T.date(d)&&T.date(T.shift(d,6));
 const nextWeek=(d,by=0)=>T.shift(monday(d),by*7);
 const weekOf=s=>nextWeek(today(),/下(?:週|星期|禮拜)/.test(s)?1:/上(?:週|星期|禮拜)/.test(s)?-1:0);
 const pickSet=s=>/課表/.test(s)?'課表':/排班/.test(s)?'排班':/待辦/.test(s)?'tasks':'';
 function days(from,filter=''){
   if(!safeDate(from)||!enabled())return [];
   return Array.from({length:7},(_,i)=>{
      const d=T.shift(from,i);
      const all=BluuAgenda.dayRows(d,filter);
      return {d,all,pending:all.filter(x=>!D.done(x,d))}
   })
 }
 // Merge overlapping intervals by advancing the rightmost occupied minute.
 function openings(date,opts={}){
   if(!enabled()||!T.date(date))return [];
   let from=T.minutes(opts.from||'08:00'),to=T.minutes(opts.to||'21:00');
   const min=Number(opts.min)||30,now=opts.now??nowHM();
   if(from==null||to==null||from>=to||!Number.isInteger(min)||min<=0)return [];
   if(!opts.past){
     if(date<today())return [];
     if(date===today())from=Math.max(from,Math.ceil(T.minutes(now)/5)*5)
   }
   const blocks=D.onDay(date).filter(x=>x.kind==='agenda'&&T.time(x.time));
   const gaps=[];
   const push=end=>{if(end-from>=min)gaps.push({d:date,time:T.hm(from),end:T.hm(end),span:end-from})};
   for(const x of blocks){
      const start=T.minutes(x.time);
      if(start>=to)break;
      const end=T.minutes(x.end)??start+1;
      if(from>=end)continue;
      push(start);from=end
   }
   push(to);return gaps
 }
 const label=d=>D.dayName(d)+' 週'+wdOf(d);
 const query=s=>{
   const daySpecific=/(?:週|星期|禮拜)[一二三四五六日天](?!程)/.test(s);
   const multiple=!daySpecific&&/(?:下|這|本|上)(?:週|星期|禮拜)|週末/.test(s);
   const when=multiple?weekOf(s):BluuButler.dateOf(s);
   const slots=/空檔|有空|沒安排|空出|哪時有空|找.{0,5}空閒/.test(s);
   if(!slots&&!(multiple||daySpecific))return;
   if(!slots&&!/日程|課表|行事曆|排班|待辦|有什麼事|要做什麼|有哪些安排|行程|活動/.test(s))return;
   if(/出遊|旅行|行李|訂位|訂票|火車|提醒|新增|加入|記下|記得|排一|安排一下|幫我安排|幫我排|規劃|調整|採買|花費|記帳/.test(s))return;
   if(!safeDate(when)||!enabled())return;
   const rows=days(when,pickSet(s)).filter((o,i)=>multiple?(!/週末/.test(s)||i>4):i===0);
   const title=(multiple?(/下(?:週|禮拜|星期)/.test(s)?'下週':/上(?:週|禮拜|星期)/.test(s)?'上週':'本週')+(/週末/.test(s)?'末':''):D.dayName(when));
   if(slots){
     const key=/下午/.test(s)?'after':/早上|上午/.test(s)?'morning':/晚上/.test(s)?'night':'day';
     const [,from,to]=periods[key];
     const m=s.match(/(\d+)(小時|分鐘|分)/);
     const min=m?clamp(+m[1]*(m[2]==='小時'?60:1),1,1439):/一小時/.test(s)?60:30;
     const gaps=rows.flatMap(x=>openings(x.d,{min,from,to}));
     const links=gaps.slice(0,4).map(x=>({icon:'time',n:label(x.d),hint:x.time+' – '+x.end,act:'wkNew:'+x.d+':'+x.time.replace(':','')+':'+Math.min(min,x.span)}));
     return {name:title+'空檔',line:gaps.length?'依已填日曆時段估算':'未找到合適時段',links,actions:[['找空檔','wkGaps:'+rows[0].d+':'+(multiple?rows.length:1)+':'+key+':'+min],['整週安排','wkView:'+when]]}
   }
   const list=rows.flatMap(o=>o.all.map(x=>({x,d:o.d})));
   return {name:title+'的安排',line:list.length?list.length+' 項安排':'還沒有安排',
     links:list.slice(0,5).map(({x,d})=>({icon:D.app(x.kind).icon,n:x.n,hint:D.words([label(d),x.time,D.done(x,d)&&'已完成']),act:'dyView:'+x.id+':'+d})),
     actions:[['整週安排','wkView:'+when],['找空檔','wkGaps:'+rows[0].d+':'+rows.length]]}
 };
 const summary=(items,selected)=>{
   const total=items.reduce((n,x)=>n+x.all.length,0);
   return h`<div class="wkSummary">
      <span>${items[0].d.slice(0,4)} ・ ${mdOf(items[0].d)} – ${mdOf(items.at(-1).d)}</span>
      <small>${total} 項安排</small>
      <div class="wkStrip">${items.map(({d,all})=>h`<button data-a="wkDay:${d}" aria-label="${label(d)}，${all.length} 項" aria-pressed="${selected===d}">
        <span>${wdOf(d)}</span><b>${Number(d.slice(-2))}</b>
        <i style="--n:${Math.min(1,all.length/6)}"></i></button>`)}</div></div>`
 };
 const paint=o=>{
    if(!enabled())return quiet('生活摘要已隱藏');
    const a=days(o.from),selected=a.find(t=>t.d===o.day);
    if(!selected)return quiet('請檢查所選日期');
    const first=selected.all.slice(0,o.limit);
    return h`<div class="wkPlan">
      <div class="wkTurn">${icoBtn('wkMove:-1','left','上一週')}${btn('wkMove:0','本週','s sm')}${icoBtn('wkMove:1','right','下一週')}</div>
      ${summary(a,o.day)}
      <div class="wkActions">${btn('wkGaps:'+o.from+':7','找空檔','s sm','time')}
        ${D.enabled('ask')?btn('daPlan','批次安排','s sm','layers'):''}
        ${canPlan()&&[monday(),T.shift(monday(),7)].includes(o.from)?btn('wkLife:'+o.from,'安排生活','s sm','cal'):''}
      </div>
      ${head2(label(o.day),'daSchedule:'+o.day,'看日曆')}
      ${first.length?first.map(x=>jump('dyView:'+x.id+':'+o.day,D.app(x.kind).icon,x.n,D.words([x.time?x.time+(x.end?' – '+x.end:''):'全天',D.title(x.kind),D.done(x,o.day)&&'已完成']))):quiet('這天還沒有安排')}
      ${first.length<selected.all.length?btn('wkMore','查看更多','wide sm s','down'):''}</div>`
 };
 ACTS.wkView=d=>{
   if(!enabled())return toast(S.privateView()?'隱私模式已隱藏摘要':'請先啟用生活日曆');
   const day=T.date(d)?d:today();
   if(!safeDate(monday(day)))return toast('請檢查日期');
   const o={title:'一週安排',protected:true,week:true,day,from:monday(day),limit:12,
        body:()=>paint(o),foot:()=>enabled()?btn('dyNew:agenda:'+o.day,'新增日程','wide','plus'):''};
   Sheet.open(o)
 };
 ACTS.wkMore=()=>{const o=Sheet.top();if(o?.week){o.limit+=12;Sheet.refresh()}};
 ACTS.wkDay=d=>{
   const o=Sheet.top();
   if(!o?.week||!T.date(d)||monday(d)!==o.from)return;
   o.day=d;o.limit=12;Sheet.refresh()
 };
 ACTS.wkMove=n=>{
   const o=Sheet.top();if(!o?.week||!['-1','0','1'].includes(n))return;
   const day=Number(n)?T.shift(o.day,7*Number(n)):today(),from=monday(day);
   if(!safeDate(from))return toast('已到日期範圍');
   o.day=day;o.from=from;o.limit=12;Sheet.refresh()
 };
 ACTS.wkNew=(d,t,len)=>{
   const hm=t?.slice(0,2)+':'+t?.slice(2),min=Number(len);
   if(!enabled()||!T.date(d)||!T.time(hm)||!Number.isInteger(min)||min<1||min>1439)return;
   const end=T.hm(T.minutes(hm)+min);
   if(!end||!openings(d,{min,from:hm,to:end}).length)return toast('時段已變更，請重查');
   D.edit('agenda','',{d,time:hm,end},{notice:'請核對時間與其他安排'})
 };
 function drawGaps(v){
    const min=Number(v.len),num=Number(v.days);
    D.assert(enabled(),'請先開啟生活日曆與摘要');
    D.assert(safeDate(v.d)&&Number.isInteger(num)&&num>=1&&num<=7,'請確認起始日與天數');
    D.assert(T.time(v.from)&&T.time(v.to)&&v.to>v.from,'結束時間須晚於開始');
    D.assert(Number.isInteger(min)&&min>=1&&min<=1439,'請確認所需分鐘');
    const a=Array.from({length:num},(_,i)=>{
       const d=T.shift(v.d,i),gaps=openings(d,{min,from:v.from,to:v.to});
       return {d,gaps,notes:D.onDay(d).filter(x=>x.kind==='agenda'&&!x.end).length}
    });
    const count=a.reduce((n,x)=>n+x.gaps.length,0);
    const o={title:'可選時段',protected:true,body:()=>enabled()?h`
       ${quiet('依生活日曆時段估算，請核對其他安排')}
       ${a.map(({d,gaps,notes})=>h`<section class="wkResult">
         ${head2(label(d),'daSchedule:'+d,'看日曆')}
         ${notes?quiet(notes+' 筆未填完整時間','time'):''}
         ${gaps.length?h`<div class="wkList">${gaps.map(g=>btn('wkNew:'+d+':'+g.time.replace(':','')+':'+min,g.time+' – '+g.end,'sm s','plus'))}</div>`:quiet('未找到符合時段')}
       </section>`)}
     `:quiet('生活摘要已隱藏'),foot:()=>h`${btn('close','調整條件','wide s','left')}
        ${count&&enabled()&&D.enabled('ask')&&BluuHelp.ready()?btn('wkAssist','交給 AI','wide','spark'):''}`,
      available:a,span:min};
    Sheet.open(o)
 }
 ACTS.wkAssist=()=>{
    const o=Sheet.top();
    if(!o?.available||!enabled()||!D.enabled('ask')||!BluuHelp.ready())return;
    const times=o.available.flatMap(x=>x.gaps.slice(0,5)).slice(0,28);
    const lines=times.map(x=>x.d+' '+x.time+'–'+x.end);
    if(!lines.length)return;
    const src='請在以下空檔內安排日程，可自行刪減時段。\n'+lines.join('\n')+'\n每項 '+o.span+' 分鐘。我想安排：';
    BluuButler.planWithAI(src,{duration:o.span,allowed:times})
 };
 ACTS.wkGaps=(d,count,key,min)=>{
   if(!enabled())return toast('請先開啟生活日曆與摘要');
   const from=T.date(d)?d:today();
   const [,a,b]=periods[typeof key==='string'&&Object.hasOwn(periods,key)?key:'day'];
   const duration=Number.isInteger(+min)&&+min>0&&+min<1440?+min:30;
   const lengths=[...new Set([...labels,duration])].sort((a,b)=>a-b).map(n=>[String(n),n+' 分鐘']);
   form('找空檔',()=>h`
     ${group(input('d','起始日',from,'date',{req:true}),select('days','查詢天數',Array.from({length:7},(_,i)=>[String(i+1),i+1+' 天']),String(+count||1)))}
     ${group(input('from','從',a,'time',{req:true}),input('to','到',b,'time',{req:true}))}
     ${select('len','至少需要',lengths,String(duration))}
     ${quiet('只查生活日曆，不含外部行程') }`,drawGaps,{protected:true,button:'查找時段'})
 };
 // A proposal lives in this sheet alone. We never move an appointment,
 // check off a chore, or pass titles/locations to an online service.
 const spans=(d,rows=D.onDay(d))=>{
    let free=openings(d,{from:'08:00',to:'21:00',min:15}).map(a=>[T.minutes(a.time),T.minutes(a.end)]);
    // Reserve 15 minutes for items with only a start and for timed tasks.
    for(const x of rows)if(T.time(x.time)&&(!x.end||x.kind!=='agenda')){
       const at=T.minutes(x.time);
       free=minus(free,at,at+15)
    }
    return free
 };
 function minus(free,a,b){
    return free.flatMap(([lo,hi])=>hi<=a||lo>=b?[[lo,hi]]:[[lo,a],[b,hi]].filter(([l,h])=>h-l>=15))
 }
 function proposal(from){
    const all=days(from),items=[],slots=[];
    for(const cell of all){
       const {d,all:rows,pending}=cell;
       const first=items.length;
       let free=spans(d,rows);
       for(const [a,b]of free)slots.push({d,time:T.hm(a),end:T.hm(b)});
       const scheduled=new Set(rows.filter(x=>x.kind==='agenda').map(x=>x.n));
       const offer=(n,target,duration,source)=>{
          if(scheduled.has(n))return;
          let dist=Infinity,minute;
          for(const [lo,hi]of free){
             const earliest=Math.ceil(lo/5)*5;
             if(hi-earliest<duration)continue;
             const a=clamp(target,earliest,Math.floor((hi-duration)/5)*5);
             if(Math.abs(a-target)<dist){dist=Math.abs(a-target);minute=a}
          }
          if(minute==null)return;
          free=minus(free,minute,minute+duration);
          items.push({d,n,time:T.hm(minute),end:T.hm(minute+duration),source})
       };
       const open=x=>!x.time&&!scheduled.has('留給・'+D.text(x.n,70))&&!scheduled.has(x.n);
       const task=pending.find(x=>x.kind==='chores'&&open(x))||pending.find(x=>x.kind==='lists'&&open(x));
       if(task)offer('留給・'+D.text(task.n,70),task.kind==='chores'?1080:600,30,task);
       if(!rows.some(x=>x.kind==='agenda'&&/休息|小憩|放空|留白/.test(x.n)))offer('休息一下',900,15);
       cell.ideas=items.slice(first).map((x,j)=>({...x,index:j+first})).sort((a,b)=>a.time.localeCompare(b.time))
    }
    return {from,days:all.filter(x=>x.d>=today()),items,slots}
 }
 const canPlan=()=>enabled()&&D.enabled('ask');
 const planState=()=>{const o=Sheet.top();return o?.weekPlan&&canPlan()?o:null};
 ACTS.wkOnline=()=>{
    const o=planState();if(!o||!BluuHelp.ready())return;
    const allowed=o.weekPlan.slots.slice(0,28);
    if(!allowed.length)return toast('暫時沒有空檔');
    const text='請從下列空檔挑選，每項 15 分鐘。\n'+allowed.map(s=>s.d+' '+s.time+'–'+s.end).join('\n')+'\n我想安排：';
    BluuButler.planWithAI(text,{allowed,duration:15})
 };
 function choices(entry){
    const {d,all,ideas}=entry;
    const titles=all.filter(x=>x.time&&x.kind==='agenda');
    const note=titles.slice(0,2).map(x=>x.time+' '+D.text(x.n,16)).join('、');
    return h`<section>
      <header><b>${label(d)}</b><span>${all.length?'原有 '+all.length+' 項':'尚無安排'}</span></header>
      ${note?h`<small>${note}${titles.length>2?'…':''}</small>`:''}
      ${!ideas.length?h`<small>沒有新增建議</small>`:ideas.map(({n,time,end,index:i,source})=>h`<div class="leSlot">
        <label><input type="checkbox" name="slot" value="${i}">
          <span><strong>${n}</strong><small>${time} – ${end} · ${source?D.title(source.kind):'休息'}</small></span>
          ${ic('edit')}</label>
        <div class="leSlotEdit" hidden>${input('n'+i,'日程名稱',n,'text',{maxlength:76})}
        ${group(input('a'+i,'開始時間',time,'time'),input('b'+i,'結束時間',end,'time'))}</div>
      </div>`)}
    </section>`
 }
 function commitPlan(plan,v,f){
    const checked=new Set(new FormData(f).getAll('slot')),changes=[];
    D.assert(canPlan(),'請先啟用日曆與摘要');
    D.assert(checked.size,'先勾選想加入的時段');
    for(const [i,pick]of plan.items.entries()){
       if(!checked.has(String(i)))continue;
       const {d,source}=pick,n=D.text(v['n'+i],76),time=v['a'+i],end=v['b'+i];
       D.assert(n&&T.time(time)&&T.time(end)&&end>time,'請核對名稱與時間');
       const rows=D.onDay(d);
       if(source)D.assert(rows.includes(source)&&!D.done(source,d)&&D.enabled(source.kind),'待辦已變更，請重新安排');
       D.assert(!rows.some(x=>x.kind==='agenda'&&x.n===n)&&!changes.some(([,x])=>x.d===d&&x.n===n),'同日已有這項日程');
       const a=T.minutes(time),b=T.minutes(end);
       D.assert(spans(d,rows).some(([lo,hi])=>lo<=a&&hi>=b)&&
          !changes.some(([,x])=>x.d===d&&time<x.end&&end>x.time),'請選擇白天的空檔，避免重疊');
       const id=uid('dl'),now=Date.now();
       const x={id,kind:'agenda',n,d,time,end,category:'日程',place:'',bring:'',note:'',photo:'',
          repeat:'once',until:'',remind:false,created:now,updated:now};
       D.assert(!D.get(id)&&!changes.some(([,x])=>x.id===id)&&D.valid('lifeEntry',id,x));
       changes.push(['lifeEntry/'+id,x])
    }
    D.assert(changes.length===checked.size,'請重新選擇時段');
    D.assert(DB.commit(changes,{title:'一週安排',toast:'已加入 '+changes.length+' 項'}),'空間不足，尚未儲存');
    Sheet.closeAll(true);BluuAgenda.set(changes[0][1].d);UI.go('days','agenda')
 }
 ACTS.wkLife=from=>{
    if(!canPlan()||!safeDate(from)||![monday(),T.shift(monday(),7)].includes(from))return toast('請重新查詢本週或下週');
    const plan=proposal(from);
    if(!plan.items.length)return ACTS.wkView(from);
    const tip=plan.days.some(y=>y.all.some(x=>x.time&&!x.end));
    const weekName=from===monday()?'本週':'下週';
    return form(weekName+'生活安排',()=>h`
     <div class="lePlan"><div class="lePlanTop">
       ${img('dy_today')}<div><strong>${mdOf(plan.days[0].d)} – ${mdOf(plan.days.at(-1).d)}</strong>
       <small>勾選即可改名、調整時間</small></div>
     </div>
     ${quiet('建議時段 08:00 至 21:00')}
     ${tip?quiet('只有開始時間的項目先留 15 分鐘'):''}
     ${plan.days.map(choices)}
     ${quiet('只新增日程，原待辦保持不變','lock')}
     ${BluuHelp.ready()?btn('wkOnline','用空檔向 AI 提案','s sm wide','spark'):''}</div>`,
     (v,f)=>commitPlan(plan,v,f),{protected:true,button:'加入日曆',after:(f,o)=>{
        if(o.weekPlan)return;
        o.weekPlan=plan;
        f.addEventListener('change',e=>{
           if(e.target.name!=='slot')return;
           const editor=e.target.closest('.leSlot').querySelector('.leSlotEdit');
           editor.hidden=!e.target.checked;
           const n=f.querySelectorAll('[name=slot]:checked').length;
           const save=$('#modal footer button[data-a="sub:'+o.id+'"]');
           if(save)save.innerHTML=val(h`${ic('check')}${n?'加入 '+n+' 項':'加入日曆'}`)
        })
     }})
 };
 return {days,query,openings,enabled,proposal}
})();

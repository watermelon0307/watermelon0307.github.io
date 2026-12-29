'use strict';
const BluuRecords=window.BluuRecords=(()=>{
 const K=BluuKit,C=BluuTravel;
 const fields=['move','steps','table','diary','cooked','mine'];
 const chunk=32;
 let extras=[],stamp='',scope=null,limit=chunk,displayed='';
 const viewKey=()=>[DB.revision,DB.useDemo,Vault.epoch,today()].join('/');
 const real=tab=>DB.all(tab).filter(x=>!DB.isDemo(tab,x.id));
 // No health data goes into this cache. Encrypted records are mixed in at
 // the point of use, then discarded when the page leaves or vault closes.
 function mix(own,start='',end=''){
    own=own.filter(x=>!x.book);
    const key=[...fields.map(k=>DB.version(k)),DB.useDemo,today()].join('/');
    if(key!==stamp){
      const a=[],linked=new Set(),copied=new Set();
      for(const x of real('move'))a.push({d:x.d,t:x.t||'',kind:'運動',tag:x.n,value:x.min+' 分鐘',note:x.note,action:C.validId(x.id)?'lgo:'+x.id:'go:move:log'});
      for(const x of real('steps'))a.push({d:x.id,t:x.time||'',kind:'步數',value:x.n+' 步',action:C.date(x.id)&&x.id<=today()?'steps:'+x.id:'go:move:log'});
      for(const x of real('diary')){
        if(x.sourceCook)linked.add(x.sourceCook);
        if(x.sourceMeal)copied.add(JSON.stringify([x.d,x.sourceMeal,x.sourceText]));
        a.push({d:x.d,t:x.time||'',kind:'美食手帳',note:x.note,tag:x.meal,value:x.title,photo:x.ph,
          action:C.validId(x.id)?'dyopen:'+x.id:'go:kitchen:diary'})
      }
      for(const x of real('table'))for(const [k,tag] of TBL){
        if(!x[k])continue;
        const ref=x['source_'+k];
        if(copied.has(JSON.stringify([x.id,k,x[k]]))||ref&&linked.has(ref)&&x[k]===DB.get('cooked',ref)?.n)continue;
        if(ref)linked.add(ref);
        a.push({d:x.id,t:x['time_'+k]||'',kind:'餐桌',tag,value:x[k],photo:x['p'+k],
          action:x.id===today()?'meal:'+k:'bookMeal:'+x.id+':'+k})
      }
      for(const x of real('cooked'))if(!linked.has(x.id))a.push({d:x.d,t:x.t||'',kind:'料理',tag:'親手做',value:x.n,photo:x.ph,action:x.r&&C.validId(x.r)&&getRecipe(x.r)?'recipe:'+x.r:'go:kitchen:diary'});
      extras=a.sort(Health.newest);stamp=key
    }
    if(!extras.length)return own;
    const add=start?Health.sliceDates(extras,start,end):extras;
    return add.length?own.concat(add).sort(Health.newest):own
 }
 const periods={1:'今天',7:'近 7 天',30:'近 30 天',90:'近 90 天',365:'近 365 天'};
 function range(){
    const r=scope||{days:1,kind:''};
    return r.days?{...r,start:addDay(today(),1-r.days),end:today()}:r
 }
 const kinds=()=>[['','全部紀錄'],...Object.keys(JOURNALS).map(k=>[k,JOURNALS[k][0]]),...['運動','步數','餐桌','美食手帳','料理'].map(k=>[k,k])];
 const label=k=>JOURNALS[k]?.[0]||k||'全部紀錄';
 const name=d=>d===today()?'今天':d===addDay(today(),-1)?'昨天':d.slice(0,4)===today().slice(0,4)?mdOf(d):d;
 function entryDate(){
   if(UI.tab!=='health'||UI.sub!=='timeline')return '';
   const {start,end}=range();
   return start===end&&start<today()?start:''
 }
 function read({start,end,kind} = range()){
   const health=Object.hasOwn(JOURNALS,kind);
   let own=kind&&!health?[]:Health.records(kind,start,end);
   if(health)return own.filter(r=>!r.book);
   const all=mix(own,start,end);
   return kind?all.filter(r=>r.kind===kind):all
 }
 const art=r=>r.colorDay?'hf_postnote':healthArt[r.kind]||({'運動':'s_walk','步數':'hf_steps','餐桌':'g_k_cal','美食手帳':'g_k_diary','料理':'s_cook'})[r.kind]||'hf_book';
 function line(r){
   const photo=r.photo&&K.photo(r.photo,'餐點照片');
   const extra=CareViews.extra(r),action=r.action||'log2:'+r.kind+':'+r.id;
   const title=Health.label(r),color=r.colorDay?.color;
   return h`<button class="recordLine" data-a="${action}">
      <time>${r.t||'—'}</time>
      <span class="recordIcon">${color&&/^#[a-f0-9]{6}$/i.test(color)?h`<i style="background:${color}"></i>`:photo||img(art(r))}</span>
      <span class="recordText"><small>${r.colorDay?'色彩日記':label(r.kind)}${r.files?.length?' · '+r.files.length+' 個附件':''}</small>
         <b>${title||'查看紀錄'}</b>${extra||r.note?h`<em>${extra||r.note}</em>`:''}</span>
      ${ic('right')}
    </button>`
 }
 function lines(rows,first,single){
   const output=[];
   for(let i=first;i<Math.min(limit,rows.length);i++){
     const r=rows[i];
     if(!single&&rows[i-1]?.d!==r.d)output.push(h`<h3>${name(r.d)}<small>星期${wdOf(r.d)}</small></h3>`);
     output.push(line(r))
   }
   return h`${output}`
 }
 function recent(kind,end){
   const last=Health.combined().find(r=>(!kind||kind===r.kind)&&r.d<end&&C.date(r.d));
   return last?btn('bookJump:'+last.d,'上一筆 · '+last.d,'g sm','left'):''
 }
 function render(rows){
   const {start,end,days,kind}=range(),single=start===end;
   displayed=viewKey();
   return h`<div class="recordWrap">
     <div class="rowHead heading"><div>${BluuDesk.badge('diary')}<small class="over">BLUU JOURNAL</small><h1>健康時間軸</h1></div>
       <div class="spaceBtns noPrint">${icoBtn('bookScope','tune','日期、分類與匯出')}${icoBtn('quick','plus','快速紀錄')}</div></div>
     ${Vault.banner()}
     <div class="recordSwitch noPrint">${[['','時間軸'],['go:journal','生活手帳'],['rpFromLog','健康報告']].map(([cmd,n])=>cmd?h`<button data-a="${cmd}">${n}</button>`:h`<span aria-current="page">${n}</span>`)}</div>
     <div class="recordFilter noPrint">
       ${single?icoBtn('bookShift:-1','left','前一天'):''}
       <button data-a="bookScope" class="spanName">${ic('cal')}${single?name(start)+' · 星期'+wdOf(start):days?periods[days]:mdOf(start)+' – '+mdOf(end)}</button>
       ${single?icoBtn('bookShift:1','right','後一天'):''}
       ${days===1?btn('bookDays:7','近 7 天','s sm'):btn('bookDays:1','今天','s sm')}
     </div>
     <div class="recordTotal"><span>${start}${single?'':' ～ '+end}</span><button data-a="bookScope">${label(kind)} · ${rows.length} 筆 ${ic('down')}</button></div>
     <div class="recordList">${rows.length?lines(rows,0,single):h`<div class="recordEmpty">${img('hf_postnote')}<b>這段時間還沒有紀錄</b>${btn('quick','新增紀錄','sm','plus')}
       ${kind?btn('bookReset','查看全部類別','g sm'):''}${recent(kind,start)}</div>`}</div>
     ${rows.length>limit?btn('bookMore','顯示更多','s wide noPrint','down'):''}
    </div>`
 }
 PAGES['health-timeline']=()=>render(read());
 const change=r=>{limit=chunk;scope=r;UI.render();scrollTo(0,0)};
 ACTS.bookJump=d=>{if(C.date(d))change({kind:range().kind,start:d,end:d})};
 ACTS.bookMore=()=>{
    const box=$('.recordList'),button=$('[data-a=bookMore]');
    if(!box||!button)return;
    const rows=read(),first=limit,{start,end}=range();
    limit+=chunk;
    if(displayed!==viewKey()||box.querySelectorAll('.recordLine').length!==first){UI.render();return}
    const previous=box.lastElementChild;
    box.insertAdjacentHTML('beforeend',val(lines(rows,first,start===end)));
    if(rows.length<=limit)button.remove();
    const next=previous?.nextElementSibling;
    (next?.matches('.recordLine')?next:next?.nextElementSibling)?.focus({preventScroll:true});
    fillPhotos()
 };
 ACTS.bookDays=n=>{if(Object.hasOwn(periods,n)){const kind=range().kind;change({days:+n,kind})}};
 ACTS.bookReset=()=>change({...range(),kind:''});
 ACTS.bookShift=n=>{
    if(!['-1','1'].includes(n))return;
    const {start,kind}=range(),d=addDay(start,+n);if(C.date(d))change({kind,start:d,end:d})
 };
 const selection=f=>{
    const {start,end,kind}=Object.fromEntries(new FormData(f));
    if(!C.date(start)||!C.date(end)||start>end)return null;
    const n=f.querySelector('[data-a^="bookSpan:"][aria-pressed=true]')?.dataset.a.split(':')[1];
    return {start,end,kind,days:+n&&end===today()&&start===addDay(end,1-n)?+n:0}
 };
 function preview(f){
    const filter=selection(f),out=$('.recordPreview',f);
    const rows=filter?read(filter):[],days=new Map();
    for(const r of rows)days.set(r.d,(days.get(r.d)||0)+1);
    const s=[...days].slice(0,14);
    const bars=filter&&filter.end!==filter.start&&s.length;
    out.innerHTML=val(h`<div class="previewSum" role="status">
       <b>${!filter?'請核對日期範圍':label(filter.kind)+' · '+rows.length+' 筆'}</b>
       ${filter?h`<span>${days.size} 天有紀錄</span>`:''}
     </div>
     ${bars?h`<div class="recordDates" role="group" aria-label="只看這一天">
       ${s.map(([d,n])=>h`<button type="button" data-a="bookDay:${d}" aria-label="只選 ${d}，${n} 筆">
         <b>${name(d)}</b><small>${n} 筆</small></button>`)}
     </div>`:''}`);
    for(const b of $$('[data-a^="bookOut:"]',f))b.disabled=!rows.length;
    f._preview=JSON.stringify([filter,viewKey(),rows.length])
 }
 const reportRange=()=>{
    const [start,end]=Health.range||[addDay(today(),-6),today()];
    const n=Number(Object.keys(periods).find(x=>end===today()&&start===addDay(end,1-x)))||0;
    return {start,end,kind:Health.filter||'',days:n}
 };
 const apply=r=>{
    if(UI.tab==='health'&&UI.sub==='stats'){
       ACTS.range2(r);scrollTo(0,0);
    }else change(r)
 };
 ACTS.bookScope=()=>{
    const {start,end,kind,days}=UI.tab==='health'&&UI.sub==='stats'?reportRange():range();
    K.form('日期與類別',()=>h`<div class="chips recordPeriods" role="group" aria-label="最近幾天">${Object.entries(periods).map(([d,n])=>h`<button type="button" class="chip" data-a="bookSpan:${d}" aria-label="${n}" aria-pressed="${days===+d}">${n.replace('近 ','')}</button>`)}</div>
       ${K.group(K.input('start','開始日期',start,'date',{req:true}),K.input('end','結束日期',end,'date',{req:true}))}
       ${K.select('kind','紀錄類別',kinds(),kind)}
       <div class="recordPreview"></div>
       <div class="btns"><button type="button" class="btn s" data-a="bookOut:csv">匯出 CSV</button><button type="button" class="btn s" data-a="bookOut:print">列印 / PDF</button></div>
       ${K.quiet('只匯出所選範圍，略過上鎖日誌')}
       ${jump('actHistory','time','操作歷史與復原')}`,
       (v,f)=>{
         const filter=selection(f);
         if(!filter)throw Error('請核對日期範圍');
         Sheet.close();apply(filter)
       },{button:'套用',protected:true,after:f=>{
          f.oninput=e=>{
             if(e.target.type==='date')for(const b of f.querySelectorAll('.chip'))b.setAttribute('aria-pressed','false');
             preview(f)
          };
          preview(f)
       }})
 };
 ACTS.bookDay=(d,b)=>{
    if(!C.date(d))return;
    const f=b.form;f.elements.start.value=d;f.elements.end.value=d;
    for(const k of f.querySelectorAll('.chip'))k.setAttribute('aria-pressed',String(d===today()&&k.dataset.a==='bookSpan:1'));
    preview(f);f.elements.start.focus({preventScroll:true})
 };
 ACTS.bookOut=(how,b)=>{
    if(BluuView.withheld())return toast('請先顯示並核對要匯出的範圍');
    const f=b.form,old=f._preview,filter=selection(f);
    preview(f);
    if(!filter||old!==f._preview||b.disabled)return toast('資料已更新，請重新核對');
    Sheet.close();apply(filter);
    if(how==='print')ACTS.printCare();
    else if(how==='csv')ACTS.exportCare()
 };

 ACTS.bookSpan=(n,b)=>{
    if(!Object.hasOwn(periods,n))return;
    const f=b.form;f.elements.start.value=addDay(today(),1-n);f.elements.end.value=today();
    for(const k of f.querySelectorAll('.chip'))k.setAttribute('aria-pressed',String(b===k));
    preview(f)
 };
 ACTS.bookMeal=(date,k)=>{
   if(!C.date(date))return;
   const name=TBL.find(x=>x[0]===k)?.[1],row=DB.get('table',date);
   if(name&&row?.[k])Sheet.open({title:name,protected:true,body:()=>h`<p class="note">${date} ${row['time_'+k]}</p>${K.photo(row['p'+k])}<h2>${row[k]}</h2>`})
 };
 const before=()=>{
   if(UI.tab!=='health'||!['timeline','stats'].includes(UI.sub)||BluuView.withheld())return;
   const stats=UI.sub==='stats',wrap=$(stats?'.rpPage':'.recordWrap');if(!wrap)return;
   const print=document.createElement('section');print.id='printRecords';print.innerHTML=val(Health.list(read(stats?reportRange():range())));wrap.appendChild(print)
 };
 function clear(){document.getElementById('printRecords')?.remove()}
 addEventListener('beforeprint',()=>{clear();before()});addEventListener('afterprint',clear);
 function openDate(d,kind=''){
   if(!C.date(d)||kind&&!Object.hasOwn(JOURNALS,kind))return;
   limit=chunk;scope={kind,start:d,end:d};
   UI.go('health','timeline','',{top:true})
 }
 ACTS.rpToLog=()=>{
    if(UI.tab!=='health'||UI.sub!=='stats'||BluuView.withheld())return;
    limit=chunk;scope=reportRange();UI.go('health','timeline','',{top:true})
 };
 ACTS.rpFromLog=()=>{
    if(BluuView.withheld())return;
    const {start,end,kind}=range();
    Health.range=[start,end];Health.filter=kind;UI.go('health','stats','',{top:true})
 };
 return {mix,read,range,change,entryDate,openDate,reportRange,kinds,label,line}
})();

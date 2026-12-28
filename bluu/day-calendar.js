'use strict';
/* Local, review-only interchange. Read a narrow subset of RFC 5545. Treat every
   value as text. Do not resolve links, import instructions or set alarms.
   Use local calendar dates, not a UTC midnight for all-day events. */
const BluuCalendar=window.BluuCalendar=(()=>{
 const D=BluuDay,A=BluuAgenda,T=BluuTravel,J=BluuJournal,K=BluuKit,S=BluuSpace;
 const {group,form,input,select,check,quiet,row}=K;
 const {enabled,assert,words,text,dayName}=D;
 const permitted=()=>enabled('agenda')&&!S.privateView();
 const zone=()=>{try{return Intl.DateTimeFormat().resolvedOptions().timeZone||''}catch{return ''}};
 const day=x=>x.slice(0,4)+'-'+x.slice(4,6)+'-'+x.slice(6,8);
 const readable=s=>s.replace(/\\([Nn,;\\])/g,(_,a)=>/[Nn]/.test(a)?' ':a);
 const compact=s=>text(s,120).normalize('NFKC').toLowerCase().replace(/\s/g,'');
 const hash=x=>[x.d,x.time,compact(x.n)].join('|');
 const format=x=>words([x.d,x.time?x.time+(x.end?' – '+x.end:''):'全天']);
 const count=120;
 const invalid=()=>{throw Error('不支援的日程')};
 const timeZone=s=>typeof s==='string'&&/^[A-Za-z0-9+./_-]{1,70}$/.test(s);
 function local(d,t,z=''){
    if(!T.date(d)||t&&!T.time(t)||z&&(!timeZone(z)||!t))invalid();
    if(!t)return {d,time:'',instant:null};
    const here=zone(),utc=z||here;
    const at=J.instant(d,t,utc);
    if(!Number.isFinite(at)||!here)invalid();
    const v=J.clock(here,at);
    if(!v||!T.date(v.d)||J.instant(v.d,v.t,here)!==at)invalid();
    return {d:v.d,time:v.t,instant:at}
 }
 function stamp(x){
    if(!x||!/^\d{8}(?:T\d{4}(?:00)?Z?)?$/.test(x.value))invalid();
    const dayOnly=x.value.length===8,d=day(x.value);
    const props=x.params,t=dayOnly?'':x.value.slice(9,11)+':'+x.value.slice(11,13);
    if(props.VALUE&&props.VALUE!==(dayOnly?'DATE':'DATE-TIME')||props.TZID&&x.value.endsWith('Z'))invalid();
    return local(d,t,x.value.endsWith('Z')?'UTC':props.TZID||'')
 }
 function event(fields){
    const get=name=>fields.get(name)?.value||'';
    if(!get('SUMMARY')||get('STATUS').toUpperCase()==='CANCELLED')invalid();
    if([...fields.keys()].some(k=>['DURATION','EXDATE','EXRULE','RDATE','RRULE','RECURRENCE-ID'].includes(k)))invalid();
    const n=readable(get('SUMMARY')),place=readable(get('LOCATION'));
    if(!n.trim()||n.length>120||place.length>120)invalid();
    const start=stamp(fields.get('DTSTART')),finish=fields.has('DTEND')?stamp(fields.get('DTEND')):null;
    if(finish){
       if(!start.time){
          if(finish.time||finish.d!==T.shift(start.d,1))invalid()
       }else if(!finish.time||finish.d!==start.d||start.time>=finish.time||start.instant>=finish.instant)invalid()
    }
    return {n:text(n,120),d:start.d,time:start.time,end:finish?.time||'',place:text(place,120),category:'日程'}
 }
 function parse(s){
    assert(typeof s==='string'&&s.length<=1000000&&!s.includes('\0'),'請選 1 MB 以內的文字行事曆');
    const body=s.trim().replace(/\r\n?/g,'\n').replace(/\n[ \t]/g,'');
    assert(/^BEGIN:VCALENDAR\n/i.test(body)&&/\nEND:VCALENDAR$/i.test(body),'只支援 ICS 行事曆');
    const out=[],stack=[],used=new Set();
    const important=new Set('SUMMARY DTSTART DTEND LOCATION STATUS DURATION EXDATE EXRULE RDATE RRULE RECURRENCE-ID'.split(' '));
    let fields,skip=0,dupes=0,bad=false,seen=false;
    for(const row of body.split('\n')){
       if(!row)continue;
       assert(row.length<=64000,'有一行資料太長');
       const i=row.indexOf(':'),parts=row.slice(0,i).split(';'),name=parts.shift().toUpperCase(),value=row.slice(i+1);
       if(i<=0){if(fields)bad=true;continue}
       if(name==='BEGIN'||name==='END'){
          const k=value.toUpperCase();
          assert(/^[A-Z0-9_-]{1,50}$/.test(k)&&stack.length<12,'行事曆格式不完整');
          if(name==='BEGIN'){
             if(!stack.length){assert(!seen&&k==='VCALENDAR','一次選一份行事曆');seen=true}
             if(k==='VEVENT'){
                assert(stack.length===1,'不支援巢狀日程');fields=new Map();bad=false
             }
             stack.push(k);
          }else{
             assert(stack.pop()===k,'行事曆內容不完整');
             if(k==='VEVENT'){
                try{
                   if(bad)invalid();
                   const v=event(fields),key=hash(v);
                   if(used.has(key))dupes++;
                   else {out.push(v);used.add(key)}
                }catch{skip++}
                fields=null;
                assert(out.length+skip+dupes<=600,'請分成 600 筆以內')
             }
          }
          continue
       }
       if(!fields||stack.length!==2||!important.has(name))continue;
       if(fields.has(name)||parts.length>16){bad=true;continue}
       const params=Object.create(null);
       for(const p of parts){
          const i=p.indexOf('='),k=p.slice(0,i).toUpperCase();
          if(i<=0||Object.hasOwn(params,k)||k==='ENCODING'||k==='CHARSET'&&!/^UTF-8$/i.test(p.slice(i+1))){bad=true;continue}
          params[k]=p.slice(i+1).replace(/^"([^"]+)"$/,'$1')
       }
       fields.set(name,{params,value})
    }
    assert(!stack.length,'行事曆格式不完整');
    return {rows:out,skip,dupes}
 }
 function fromTrip(p,convert=true){
    assert(enabled('travel')&&p,'找不到旅行手帳');
    const rows=[],used=new Set();let skip=0,dupes=0;
    for(const x of p.stops){
       try{
          const f=p.files.find(y=>y.id===x.file);
          const z=f?.fromZone||p.cities.find(c=>c.name===x.city)?.zone||(x.city?'':T.cityAt(p,x.d)?.zone);
          if(convert&&x.t&&!z)invalid();
          const a=local(x.d,x.t||'',convert&&x.t?z:'');
          if(!x.n||x.n.length>120)invalid();
          const v={d:a.d,time:a.time,n:text(x.n,120),category:'日程',end:'',place:text(x.area||x.city||'',120)};
          if(v.time&&x.dur){
             if(!Number.isInteger(x.dur)||x.dur<=0||x.dur>=1440)invalid();
             const end=J.clock(zone(),a.instant+60000*x.dur);
             if(!end||end.d!==v.d||end.t<=v.time||J.instant(end.d,end.t,zone())!==a.instant+60000*x.dur)invalid();
             v.end=end.t
          }
          const key=hash(v);
          if(used.has(key))dupes++;else{rows.push(v);used.add(key)}
       }catch{skip++}
    }
    return {rows,dupes,skip,trip:p.id,rev:p.rev,convert}
 }
 const overlaps=(x,y)=>x.time&&y.time&&(!x.end||!y.end?x.time===y.time:x.time<y.end&&y.time<x.end);
 function annotate(rows,selected){
    const byDay=new Map(),seen=new Set();
    return rows.map((x,i)=>{
      if(!byDay.has(x.d)){
         const items=D.onDay(x.d).filter(y=>y.kind==='agenda');
         byDay.set(x.d,{items,names:new Set(items.map(y=>hash({...y,d:x.d})))})
      }
      const bucket=byDay.get(x.d),key=hash(x),dup=bucket.names.has(key)||seen.has(key);
      const clash=!dup&&bucket.items.some(y=>overlaps(x,y));seen.add(key);
      if(!dup&&selected.has(i))bucket.items.push(x);
      return {dup,clash}
    })
 }
 const usable=o=>o?.bridge&&permitted()&&(!o.trip||enabled('travel')&&T.root(o.trip)?.rev===o.rev);
 const owner=()=>Sheet.top()?.bridge?Sheet.top():null;
 function body(o){
    if(!usable(o))return quiet('資料有變更，請重新選取');
    const {rows,skip,dupes}=o,stats=annotate(rows,o.selected);
    let duplicates=dupes,clashes=0;
    for(const [i,a] of stats.entries()){
       if(a.dup){duplicates++;o.selected.delete(i)}
       if(a.clash)clashes++
    }
    const a=o.first,b=Math.min(a+18,rows.length),clear=rows.slice(a,b).every((x,i)=>stats[a+i].dup||o.selected.has(a+i));
    const summary=words([duplicates?duplicates+' 筆重複':'',clashes?clashes+' 筆重疊':'',skip?skip+' 筆不支援':'']);
    return h`<div class="icalIntro">${img('dy_plan')}<div>
      <b>${o.trip&&!o.convert?'保留當地鐘面時間':'裝置時間'} · ${zone()}</b>
      <small>${summary||'不匯入附件或提醒'}</small>
    </div></div>
    ${skip?quiet(o.trip?'跨日或時區不明的行程已略過':'略過循環、跨日或格式不符的日程'):''}
    ${o.trip?quiet('另存一份，不更改旅行手帳'):''}
    ${!rows.length?quiet('沒有可檢視的日程'):h`<div class="icalActions">
      ${o.first?icoBtn('icalTurn:-1','left','上一頁'):''}<span>${a+1} – ${b} / ${rows.length}</span>
      ${b<rows.length?icoBtn('icalTurn:1','right','下一頁'):''}
      ${btn('icalAll',clear?'取消全選':'選取這頁','s sm')}</div>`}
    <div class="icalItems">${rows.slice(a,b).map((x,j)=>{
       const i=a+j,{dup,clash}=stats[i],date=format(x);
       return h`<div class="${dup?'icalOld':''}">
         <button class="icalTick" data-a="icalMark:${i}" aria-label="選取${x.n}" aria-pressed="${o.selected.has(i)}"${K.attr('disabled',dup)}>
              <span class="outMark">${ic('check')}</span>
         </button>
         <button class="icalEntry" data-a="icalEdit:${i}">
           <span><b>${x.n}</b> ${dup?h`<em>重複</em>`:clash?h`<em>重疊</em>`:''}
           <small>${date}</small>${x.place?h`<small>${x.place}</small>`:''}</span>
           ${ic('edit')}
         </button></div>`
    })}</div>`
 }
 function review(data){
    if(!permitted())return;
    assert(data.rows.length<=800,'請選擇 800 筆以內');
    const o={...data,title:'核對日程',protected:true,bridge:true,selected:new Set(),first:0,
      body:()=>body(o),foot:()=>h`${btn('close','返回','s fit')}
          ${usable(o)&&o.rows.length?btn('icalSave','加入 '+o.selected.size+' 項','wide','plus'):''}`};
    Sheet.open(o)
 }
 function redraw(o){
    const n=$('#modal .body')?.scrollTop||0;Sheet.refresh();
    if($('#modal .body'))$('#modal .body').scrollTop=n
 }
 ACTS.icalTurn=n=>{const o=owner();if(o&&[-1,1].includes(+n)){
    const at=o.first+18*n;if(at>=0&&at<o.rows.length){o.first=at;Sheet.refresh()}
 }};
 ACTS.icalMark=i=>{
    const o=owner();if(!usable(o)||!o.rows[i])return;
    if(o.selected.has(+i))o.selected.delete(+i);
    else if(o.selected.size>=count)return toast('一次最多 '+count+' 項');
    else o.selected.add(+i);
    redraw(o)
 };
 ACTS.icalAll=()=>{
   const o=owner();if(!usable(o))return;
   const a=annotate(o.rows,o.selected),ids=o.rows.slice(o.first,o.first+18).map((_,j)=>o.first+j).filter(j=>!a[j].dup);
   const remove=ids.every(i=>o.selected.has(i));
   for(const i of ids){
      if(remove)o.selected.delete(i);else if(o.selected.size<count)o.selected.add(i)
   }
   redraw(o)
 };
 ACTS.icalEdit=i=>{
    const o=owner();if(!usable(o))return;
    const x=o.rows[+i];if(!x)return;
    form('調整日程',()=>h`${input('n','名稱',x.n,'text',{req:true,maxlength:120})}
        ${group(input('d','日期',x.d,'date',{req:true}),select('category','分類',A.dates,x.category))}
        ${group(input('time','開始',x.time,'time'),input('end','結束',x.end,'time'))}
        ${input('place','地點',x.place,'text',{maxlength:120})}
        ${quiet('只會更新這筆草稿')}`,v=>{
          assert(usable(o),'資料有變更，請重新選取');
          assert(text(v.n)&&T.date(v.d)&&(!v.time||T.time(v.time))&&(!v.end||T.time(v.end)&&!!v.time&&v.time<v.end),'請核對名稱、日期和起迄');
          if(v.time)local(v.d,v.time);if(v.end)local(v.d,v.end);
          o.rows[i]={...x,n:text(v.n,120),d:v.d,time:v.time,end:v.end,place:text(v.place,120),category:v.category};
          Sheet.close();redraw(o)
        },{button:'更新草稿',protected:true})
 };
 ACTS.icalSave=()=>{
    const o=owner();if(!usable(o))return toast('資料有變更，請重新選取');
    const pending=Array.from(o.selected).sort((a,b)=>a-b);
    if(!pending.length||pending.length>count)return toast('勾選 1 到 '+count+' 項');
    const stats=annotate(o.rows,o.selected);
    if(pending.some(i=>stats[i].dup)){redraw(o);return toast('略過了重複日程，請核對')}
    const overlap=pending.some(i=>stats[i].clash);
    const version=DB.version('lifeEntry');
    const save=()=>{
       if(!usable(o)||DB.version('lifeEntry')!==version)return toast('日程已更新，請再核對');
       const changes=pending.map(i=>{
          const id=uid('dl'),now=Date.now(),x=o.rows[i];
          return ['lifeEntry/'+id,{id,...x,kind:'agenda',note:'',photo:'',remind:false,repeat:'once',bring:'',until:'',created:now,updated:now}]
       });
       if(new Set(changes.map(x=>x[0])).size!==changes.length||changes.some(([,x])=>!!D.get(x.id)||!D.valid('lifeEntry',x.id,x)))return toast('請檢查日程內容');
       if(!DB.commit(changes,{title:'匯入日程',toast:'已加入 '+changes.length+' 項'}))return toast('空間不足，尚未儲存');
       Sheet.closeAll(true);A.set(changes[0][1].d);
       const s=D.state('agenda');s.q=s.filter='';UI.go('days','agenda')
    };
    if(overlap)ask2('有時段重疊','仍要加入這些日程嗎？','確認加入',save);
    else save()
 };
 function selected(from,to,keys,place=false){
    assert(permitted(),'請先開啟生活日曆與摘要');
    assert(T.date(from)&&T.date(to)&&from<=to&&T.diff(from,to)<366,'請選 1 到 366 天');
    const valid=new Set(['agenda','lists','outdoor','chores','study','progress','deadline'].filter(k=>enabled(k)&&keys.includes(k)));
    assert(valid.size,'請至少勾選一個應用');
    const out=[];
    for(let d=from;d<=to;d=T.shift(d,1))for(const x of D.onDay(d)){
       if(!valid.has(x.kind))continue;
       const dur=x.end&&x.time?T.minutes(x.end)-T.minutes(x.time):0;
       out.push({d,id:x.id+'-'+d,n:x.n,t:x.time||'',dur,openEnd:!dur,address:place?text(x.place,120):''});
       assert(out.length<=1000,'超過千筆，請縮小範圍')
    }
    return out
 }
 ACTS.icalExport=()=>{
    if(!permitted())return;
    const d=A.date(),to=T.shift(d,6);
    const ks=['agenda','lists','outdoor','chores','study','progress','deadline'].filter(enabled);
    form('匯出行事曆',()=>h`${group(input('from','開始日期',d,'date',{req:true}),input('to','結束日期',to,'date',{req:true}))}
       ${ks.map(k=>check('include',D.title(k),k==='agenda',k))}
       ${check('place','包含地點')}
       ${quiet('匯出日期內的每次安排')}
       ${quiet('時間依匯入裝置的時區顯示')}`,(v,f)=>{
         const list=selected(v.from,v.to,new FormData(f).getAll('include'),!!v.place);
         assert(list.length,'這段時間沒有日程');
         ask2('儲存 '+list.length+' 筆日程？',v.place?'檔案包含名稱、時間與地點':'檔案只含名稱和時間等日程資料','下載 ICS',()=>{
           if(!permitted()||ks.some(k=>!enabled(k)))return toast('應用有變更，請重新選取');
           saveLocal('Bluu-'+v.from+'.ics',BluuPages.calendar('schedule',list),'text/calendar;charset=utf-8');Sheet.close()
         })
       },{button:'檢查筆數',icon:'download',protected:true})
 };
 ACTS.icalFile=()=>{
    if(!permitted())return;
    form('匯入行事曆',()=>h`<label class="fld"><span>ICS 檔案 · 1 MB 內</span>
       <input class="in" type="file" name="ics" accept=".ics,text/calendar" required></label>
       ${quiet('支援單日與全天活動')}
       ${quiet('有時區的日程轉為裝置時間')}
       ${quiet('只在本機讀取，不發送邀請','lock')}`,async(_,f,o)=>{
         const file=f.elements.ics.files[0];
         assert(file&&file.size<=1000000,'請選 1 MB 以內的檔案');
         const s=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
         if(o.closed||Sheet.top()!==o)return;
         review(parse(s))
       },{button:'預覽日程',icon:'cal',protected:true})
 };
 ACTS.icalTrip=()=>{
    if(!permitted()||!enabled('travel'))return;
    const options=T.list().filter(p=>!DB.isDemo('journey',p.id)&&p.stops.length).map(p=>[p.id,words([p.name,p.start])]);
    if(!options.length)return toast('先在旅行手帳裡安排行程');
    form('選擇旅行',()=>h`${select('trip','旅行手帳',options)}
       ${check('convert','換算成裝置時間',true)}
       ${quiet('取消勾選會保留目的地鐘面時間')}
       ${quiet('日曆與旅行手帳各自儲存')}`,v=>review(fromTrip(T.root(v.trip),!!v.convert)),{button:'預覽行程',protected:true})
 };
 ACTS.icalOpen=()=>{
   if(!permitted())return toast('請開啟生活日曆與摘要');
   Sheet.open({title:'日曆工具',protected:true,body:()=>h`<div class="dyStack">
      ${jump('icalFile','cal','匯入行事曆','選取 ICS 檔案')}
      ${enabled('travel')?jump('icalTrip','suitcase','帶入旅行行程','從旅行手帳挑選時段'):''}
      ${jump('icalExport','download','匯出行事曆','自行選擇日期和應用')}
      ${enabled('outdoor')?jump('outPrep:'+A.date(),'check','準備出門',dayName(A.date())):''}
   </div>`})
 };
 return {parse,fromTrip,annotate,selected,review,zone,hash}
})();

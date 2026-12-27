'use strict';
(()=>{
 const D=BluuDossier,C=BluuCare,K=BluuKit,T=BluuTravel,H=BluuHome,U=BluuHomeUI,M=BluuHealthIndex;
 const {input,area,check,tag,attr,group,row,select,num,empty,quiet,form,link}=K;
 const {details,line,attempt,coins,money}=U;
 const {text,fmt,values,checkDate}=H;
 const {state,sections,days,view,route,action,read,byTags,visit,get,guard,done,add,open,record,item,when,banner,tab,emptyPanel,counts}=D;

 const hidden=k=>Health.hidden(k)||Vault.locked(k);
 const canShow=k=>!hidden(k)&&Object.hasOwn(JOURNALS,k);
 const name=t=>JOURNALS[t]?.[0]||'觀察';
 const showMax=(n,size=24)=>n>state.reveal?row(btn('hfMore:'+size,'再顯示 '+Math.min(size,n-state.reveal)+' 筆','s sm','down')):'';
 ACTS.hfMore=n=>{state.reveal+=+n||24;UI.render()};
 const list=(a,emptyTitle,hint,k,label)=>a.length?h`${visit(a,state.reveal)}${showMax(a.length)}`:emptyPanel(emptyTitle,hint,k,label);
 function rowsOf(x){return Array.isArray(x)?x:[]}
 function timeline(kind=''){
    const a=record().filter(x=>days.includes(x.tag));
    if(kind!=='clinical'){
      for(const r of D.future())if(r.tag!=='預約')a.push(r);
      if(canShow('symptom'))a.push(...read('symptom'))
    }
    if(kind==='all')return [...a,...record().filter(x=>!days.includes(x.tag))].sort(desc);
    return a.sort(desc)
 }
 function desc(a,b){return(b.d+b.t).localeCompare(a.d+a.t)}
 const yearsOf=rows=>K.uniq(rows.map(r=>r.d.slice(0,4))).sort().reverse();
 const getYear=(rows,year)=>rows.filter(r=>!year||r.d.slice(0,4)===year);
 const byYear=(rows,k,label='全部年度')=>{
    const years=yearsOf(rows);if(!years.includes(state[k]))state[k]='';
    return years.length?tab([['',label],...years.map(y=>[y,y+' 年'])],'hfYear:'+k,state[k]):''
 };
 ACTS.hfYear=(k,y)=>{
    if(!['year','expense'].includes(k))return;
    state[k]=y;state.reveal=24;UI.render()
 };
 ACTS.hfFilterSection=(k,t)=>{
    if(!['contacts','region','group','fee','filter','book','vax'].includes(k))return;
    if(k==='contacts')state.region='';state[k]=t;state.reveal=24;UI.render()
 };
 const filters=(k,arr)=>tab(arr,'hfFilterSection:'+k,state[k]);
 const sourceJump=k=>Vault.locked(k)?C.gate(k):Health.hidden(k)?'':jump('go:health:'+k,JOURNALS[k][1],name(k));
 const onlyDate=(a,year)=>a.filter(x=>!year||x.d.startsWith(year+'-'));
 view.calendar=()=>{
   const a=timeline(),byDate=C.byDay(a),d=state.month,up=D.future();
   const rows=byDate.get(d)||[];
   const isFuture=d>today();
   return h`<div class="hfCols"><div>
      ${C.month(d,byDate,'hfDay','hfMonth',d,'查看安排')}
      <div class="hfInline"><b>${d===today()?'今天':d}</b>
       ${row(!isFuture?add('門診','記下看診'):'',add('預約','排預約','sm'))}</div>
      ${rows.length?visit([...rows].reverse(),rows.length):quiet('這一天還沒有安排或紀錄。','cal')}
      ${quiet('日期上的數字包含已登記的就醫事項、後續安排和已開放的症狀日誌。','info')}
    </div><div>
      ${head2('接下來的安排','reminders','提醒中心')}
      ${up.length?visit(up,60):emptyPanel('目前沒有未來安排','依照院方的預約資訊新增日期和時間。','預約','新增預約')}
      ${jump(route('prep'),'list','看診準備','整理問題、症狀與用藥紀錄')}
      ${jump('hfDirectory','search','查詢院所名冊')}
      ${jump(route('year'),'book','依年查看紀錄')}</div></div>`
 };
 ACTS.hfDay=d=>{if(T.date(d)){state.month=d;UI.render()}};
 ACTS.hfMonth=n=>{const d=C.shiftMonth(state.month,n);if(T.date(d)){state.month=d;UI.render()}};
 view.year=()=>{
   const a=timeline('all'),segments=[['','全部'],['main','就醫'],['sym','症狀'],['test','檢驗'],['past','病史'],['doc','文件'],['cost','醫療支出']];
   const menu=byYear(a,'year');
   const match={main:r=>['預約','門診','檢查','手術','回診','疫苗','復原'].includes(r.tag),sym:r=>r.kind==='symptom',test:r=>D.labKinds.includes(r.tag),past:r=>D.historyKinds.includes(r.tag),doc:r=>r.files?.length||D.docKinds.includes(r.tag),cost:D.billed}[state.group];
   const rows=getYear(a,state.year).filter(r=>!match||match(r));
   const by=counts(rows.slice(0,state.reveal),r=>r.d.slice(0,4));
   return h`<div class="hfCols"><div>
      ${menu}${filters('group',segments)}
      ${by.length?by.map(([y,arr])=>h`<section class="hfYear"><h2>${y}<small> 年</small></h2>${visit(arr,arr.length)}</section>`):
          emptyPanel('這個範圍還沒有紀錄','切換年度或類別，也能先記下一件健康事件。','門診')}
      ${showMax(rows.length)}
    </div><div>
      ${banner('hf_file','MY TIMELINE',rows.length+' 筆健康事件',canShow('symptom')?'依日期整理就醫、檢查、症狀與復原，包括已登記的後續日期。':'這份履歷沒有包含已上鎖或隱藏的症狀。','hfExport','整理一份摘要')}
      ${row(add('復原','記錄恢復情況'),canShow('symptom')?btn('log2:symptom','記錄症狀','s sm','plus'):'')}
      ${sourceJump('symptom')}
      ${jump('hfSearch','search','搜尋就醫檔案')}</div></div>`
 };
 view.contact=()=>{
    const types=[['','全部'],['醫療聯絡簿','院所與醫師'],['緊急聯絡人','緊急聯絡人']];
    const all=byTags('醫療聯絡簿','緊急聯絡人').filter(x=>!state.contacts||x.tag===state.contacts);
    const region=x=>x.country||(x.src==='mohw25'?'台灣':'');
    const countries=Object.values(window.BluuClinicWorld.names).concat(['其他']).filter(c=>all.some(x=>region(x)===c));
    if(!countries.includes(state.region))state.region='';
    const a=all.filter(x=>!state.region||region(x)===state.region);
    return h`<div class="hfCols"><div>
      ${banner('hf_book','BLUU · DIRECTORY','醫療院所名冊','選擇地區，用院名、地址或電話離線查詢。核對後就能帶入聯絡簿或預約。','hfDirectory','查詢院所')}
      ${M.chooseCountry('hfDirectory','',true)}
      ${quiet('電話、地址及科別可能變動。預約前請向院方確認。')}
      ${row(add('醫療聯絡簿','自行登記院所'),add('緊急聯絡人','緊急聯絡人'))}
      ${jump('hfVerify','globe','官方院所查詢','核對機構登記、地址與服務範圍')}
      ${jump('hfAid','hfVoice','救護電話與就醫溝通','當地求助、掛號、看診及回診用語')}
      ${jump(route('card'),'safePin','我的緊急卡')}
    </div><div>${head2('我的聯絡簿','hfContactSearch','搜尋')}
      ${filters('contacts',types)}
      ${countries.length>1?filters('region',[['','各地區'],...countries.map(c=>[c,c])]):''}
      ${list(a,'還沒有聯絡人','只存需要的聯絡資訊。院所資料也能帶入預約草稿。',state.contacts||'醫療聯絡簿','新增聯絡人')}</div></div>`
 };
 view.vaccine=()=>{
    const a=byTags('疫苗'),up=a.filter(x=>x.due&&x.due>=today()).sort((a,b)=>a.due.localeCompare(b.due)),r=up[0];
    const by=counts(a,r=>r.value);
    return h`<div class="hfCols"><div>
      ${banner(r?'hf_clock':'hf_vial','MY VACCINES',r?'後續日期 · '+r.due:'疫苗接種冊',r?text(r.value,r.place):'按實際接種日期登記。劑次和下次日期由你依紀錄填寫。',r?open(r):'hfNew:疫苗',r?'查看安排':'登記疫苗')}
      ${row(add('疫苗','新增接種'),btn('hfImport','讀取文件','s sm','scan'))}
      ${up.slice(1).map(x=>jump(open(x),'cal',x.due,x.value))}
      ${jump(route('calendar'),'cal','查看就醫日曆')}
      ${jump('hfKind:疫苗','paper','匯出接種紀錄')}
      ${quiet('這份自填紀錄不具官方證明效力。這裡不會推算需要接種的劑次或日期。')}
    </div><div>${head2('接種歷史')}
       ${by.length?by.map(([n,arr])=>details(n+'　·　'+arr.length+' 筆',h`<div class="hfHistory">${arr.map(x=>jump(open(x),'cal',text(x.d,x.doseLabel),text(x.place,x.lot?'批號 '+x.lot:'')))}</div>`,true)):emptyPanel('尚未登記','可以保存接種單、批號、院所與接種後的觀察。','疫苗','新增接種')}</div></div>`
 };
 view.family=()=>{
    const tags=byTags('過敏原'),past=byTags('病史','手術','復原'),family=byTags('家族病史');
    return h`<div class="hfCols"><div>
      ${banner('hf_allergy','ALLERGY NOTES','已知過敏資訊',tags.length?'有 '+tags.length+' 筆紀錄，可挑選要放在緊急卡上的資料。':'沒有登記資料不代表沒有過敏。只填入已確認的資訊。','hfNew:過敏原','記下過敏原')}
      ${visit(tags,tags.length)}
      ${jump(route('card'),'safePin','查看緊急卡','自行勾選展示的資訊')}
      ${head2('家族病史','hfNew:家族病史','新增')}
      ${family.length?visit(family,family.length):quiet('可以用家人稱謂取代姓名。僅記錄已有同意、需要向醫師說明的資訊。','pals')}
    </div><div>${head2('個人病史與復原')}
      ${row(add('病史'),add('手術','手術紀錄'),add('復原','復原情況'))}
      ${past.length?list(past):quiet('在這裡保留病史、手術日期與恢復過程。')}
      ${jump('hfExport','download','選取要帶去看診的內容')}</div></div>`
 };
 view.prep=()=>{
   const q=record().filter(x=>['看診準備','就醫問題'].includes(x.tag)||x.question);
   const next=D.appointments()[0];
   const render=(k,n)=>{
     if(hidden(k))return sourceJump(k);
     const rows=read(k).filter(r=>T.diff(r.d,today())<=30&&r.d<=today());
     return h`${head2(n,'go:health:'+k,'日誌')}${rows.length?Health.list(rows.slice(0,4)):quiet('近 30 天沒有相關紀錄。')}`
   };
   return h`<div class="hfCols"><div>
      ${banner('hf_board',next?text(next.d,next.t):'BEFORE MY VISIT',next?.value||'帶著問題去看診',next?.place||'可以先列問題，確認要帶的文件。看診後再整理說明和後續安排。','hfNew:看診準備','新增準備清單')}
      ${head2('我的問題','hfNew:就醫問題','新增問題')}
      ${q.length?h`<div class="hfHistory">${q.slice(0,state.reveal).map(x=>jump(open(x),x.status==='已討論'?'check':'paper',x.question||x.value,text(x.d,x.value===x.question?'':x.tag==='看診準備'?'已確認 '+rowsOf(x.ready).length+'/'+D.checklist.length:x.status||x.tag)))}${showMax(q.length)}</div>`:quiet('有想詢問的事就記下來。')}
      ${jump('hfExport','paper','整理看診摘要','選擇日期、症狀、用藥和檢查紀錄')}
    </div><div>
      ${render('symptom','最近症狀')}${render('med','近期用藥紀錄')}
      ${quiet('用藥日誌只反映手動確認的狀態。請與藥袋或處方核對目前用藥。')}
      ${jump(route('family'),'heart','已知過敏與病史')}</div></div>`
 };
 view.library=()=>{
    const a=record().filter(x=>x.files?.length||D.docKinds.includes(x.tag));
    const f={files:x=>x.files?.length,rx:x=>x.tag==='處方',lab:x=>D.labKinds.includes(x.tag),insurance:x=>['收據','理賠','保險'].includes(x.tag),voice:x=>x.files?.some?.(r=>r.type?.startsWith('audio/'))};
    const rows=f[state.book]?a.filter(f[state.book]):a;
    return h`<div class="hfCols"><div>
      ${banner('hf_report','ON THIS DEVICE','整理醫療文件','掃描報告或收據，逐項核對文字後再開啟草稿。原件由你選擇是否另存。','hfImport','讀取文件')}
      ${row(add('報告','新增報告'),add('處方','新增處方'),add('收據','保存收據'))}
      ${jump('go:safe','lock','獨立保險庫','需要不同密碼或限時展示的文件')}
      ${C.gate('visit')}
      ${quiet('附件上限每筆 4 份、每份 8 MB。僅在目前裝置保留，移轉前請製作包含附件的加密備份。')}
    </div><div>${head2('我的文件','hfSearch','搜尋')}
      ${filters('book',[['','全部'],['files','附件'],['voice','錄音'],['lab','檢查'],['rx','處方'],['insurance','收據與保險']])}
      ${list(rows,'還沒有這類文件','可以附上原始單據、相片或看診備忘。','報告','新增一筆文件')}</div></div>`
 };
 Object.assign(D,{byYear,filters,showMax,canShow,onlyDate,yearsOf,getYear,desc,list})
})();

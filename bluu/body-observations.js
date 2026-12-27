'use strict';
(()=>{
 const L=BluuBodyLog,{keys,kinds,history,extra,reading}=L,B=BluuBody,C=BluuCare,U=BluuHomeUI,K=BluuKit,H=BluuHome,T=BluuTravel;
 const {text,values,fmt}=H,{input,group,row,quiet,select,form,empty,tag,check}=K;
 const common=()=>({view:'',day:'',a:'',b:'',q:'',cat:'',where:'',side:'',pain:'',unit:'',source:'',limit:18,metric:'',span:'month',month:'',chosen:''});
 const state=Object.fromEntries(keys.map(k=>[k,common()]));
 const reset=k=>{if(keys.includes(k)){state[k]=common();if(k==='symptom')B.reset()}};
 const enabled=k=>keys.includes(k)&&!Vault.locked(k);
 const next=k=>{if(!enabled(k))return;state[k].limit=18;UI.render()};
 const strip=(s='')=>String(s).normalize('NFKC').toLocaleLowerCase().replace(/\s+/g,'');
 const title=x=>x.kind==='vital'?text(L.vitalName(x),reading(x)):text(x.custom||x.tag,x.value);
 const desc=x=>x.kind==='vital'?text(x.source,x.device,x.place,(x.modified?'匯入後手動調整':'')):
     x.kind==='symptom'?text((x.side||'')+(x.where||''),x.detail,x.pain,x.span,x.frequency,x.course):text(x.stool,x.where,x.span,x.pain,x.meal);
 const variety=(a,key)=>K.uniq(a.map(x=>x[key]));
 const filtered=(k,rows=history(k))=>{
    const d=state[k],q=d.q.split(/\s+/).filter(Boolean).map(strip);
    return rows.filter(x=>{
       if(d.a&&x.d<d.a||d.b&&x.d>d.b||d.cat&&x.tag!==d.cat||d.where&&x.where!==d.where||d.side&&x.side!==d.side||d.pain&&x.pain!==d.pain||d.unit&&x.unit!==d.unit||d.source&&x.source!==d.source)return false;
       if(!q.length)return true;
       const hay=strip([x.tag,x.value,x.note,x.src,extra(x)].filter(Boolean).join(' '));
       return q.every(t=>hay.includes(t))
    })
 };
 const filterKeys=['a','b','q','cat','where','side','pain','unit','source'];
 const hasFilters=k=>filterKeys.some(key=>state[k][key]);
 const clear=k=>{for(const key of filterKeys)state[k][key]=''};
 ACTS.obView=(k,v)=>{
    if(!enabled(k)||!['main','history','day'].includes(v))return;
    const d=state[k];d.view=v==='main'?'':v;
    if(v==='day'){d.day||=today();d.month=d.day}
    next(k)
 };
 ACTS.obFilter=k=>{
    if(!enabled(k))return;
    const d=state[k],a=history(k);
    const pick=(key,n,from=key)=>select(key,n,[['','全部'],...K.uniq([...variety(a,from),d[key]])],d[key]);
    form('篩選'+kinds[k][0],()=>h`
       ${input('q','搜尋紀錄、感受或備註',d.q,'search',{ph:'可輸入多個關鍵字'})}
       ${group(input('a','開始日期',d.a,'date'),input('b','結束日期',d.b,'date'))}
       ${group(pick('cat','類別','tag'),k==='vital'?pick('source','資料來源'):pick('pain','不適程度'))}
       ${k==='vital'?pick('unit','原記錄單位'):k==='symptom'?group(pick('where','部位'),pick('side','位置')):pick('where','部位')}
       ${quiet('只搜尋這份日誌。離開頁面或上鎖時會清除搜尋條件。','lock')}`,
       (v,f,o)=>{
          if(!C.active(o,k))return;
          if(v.a&&!T.date(v.a)||v.b&&!T.date(v.b)||v.a&&v.b&&v.a>v.b)throw Error('請核對日期範圍。');
          for(const key of filterKeys)d[key]=values(v[key]||'',160);
          d.view='history';Sheet.close();next(k)
       },{button:'檢視時間軸',icon:'search',protected:true,extra:()=>btn('obClear:'+k,'重設','s')})
 };
 ACTS.obClear=k=>{if(enabled(k)){clear(k);Sheet.closeAll(true);next(k)}};
 ACTS.obMonth=(k,n)=>{
    if(!enabled(k))return;
    const d=state[k];d.month=+n?C.shiftMonth(d.month,+n):today();
    d.day=+n?d.month:today();next(k)
 };
 ACTS.obDay=(k,day)=>{
    if(!enabled(k)||!T.date(day))return;
    const d=state[k];d.day=d.month=day;d.view='day';next(k)
 };
 ACTS.obMore=k=>{if(enabled(k)){state[k].limit+=24;UI.render()}};
 ACTS.obNew=(k,day)=>{if(enabled(k))ACTS.log2(k,'',T.date(day)&&day<=today()?{d:day}:{})};
 ACTS.obLock=k=>{if(Vault.kinds.includes(k))Sheet.open({title:JOURNALS[k][0]+'隱私',protected:true,body:()=>h`
       ${C.gate(k)}${quiet('密碼只保護此日誌和附件。另存的檔案及自行建立的提醒請妥善保管。')}`})};
 const stamp=x=>text(x.d.replaceAll('-','.'),x.t);
 const series=(k,a,limit=state[k].limit)=>{
    let day='';
    if(!a.length)return empty('book','目前沒有紀錄','可以調整日期或新增一筆。');
    return h`<div class="obLog">
    ${a.slice(0,limit).map(x=>{
       const header=day!==x.d;day=x.d;
       return h`${header?h`<button class="obDate" data-a="obDay:${k}:${x.d}">${ic('cal')}${x.d}${ic('right')}</button>`:''}
         <button class="obEntry" data-a="obItem:${k}:${x.id}">
           <time>${x.t}</time>
           <span><b>${title(x)}</b><small>${desc(x)}</small>${x.files?.length?h`<small>附件 · ${x.files.length}</small>`:''}</span>
           ${ic('right')}
         </button>`
    })}</div>${a.length>limit?btn('obMore:'+k,'再看更多 · 還有 '+(a.length-limit)+' 筆','s sm','down'):''}`
 };
 const calendar=(k,a)=>{
    const d=state[k],day=d.day||today(),at=a.filter(x=>x.d===day);
    return h`<div class="obSplit">
      <aside>${C.month(d.month||day,C.byDay(a),'obDay:'+k,'obMonth:'+k,day,'查看日誌')}
        ${quiet('下方小數字代表該日的日誌筆數。未記錄的日期會留白。')}</aside>
      <article>${head2(day)}${row(day<=today()?btn('obNew:'+k+':'+day,'新增這一天','sm','plus'):'',btn('obSame:'+k+':'+day,'查看同期紀錄','s sm','book'))}
       ${series(k,at)}</article></div>`
 };
 const allowed={mood:['sleep','journal','period','symptom','relax','habit','environment'],journal:['mood','sleep','symptom','relax','habit'],period:['sleep','med','symptom','mood','vital','visit','gut','skin'],symptom:['visit','med','sleep','vital','gut','period','mood','skin','environment','eyes','oral'],
    gut:['table','symptom','med','water','sleep','visit','period'],
    vital:['symptom','visit','sleep','med','environment']};
 const labelFor=k=>k==='table'?'當日餐單':JOURNALS[k]?.[0];
 const canRead=k=>k==='table'||!!JOURNALS[k]&&!Vault.locked(k)&&!Health.hidden(k);
 const sameDay=(k,d)=>{
    if(k==='table'){
       const p=DB.get('table',d);if(!p||DB.isDemo('table',d))return [];
       return TBL.filter(([key])=>p[key]).map(([key,n])=>({kind:k,d,tag:n,value:p[key]}))
    }
    return Health.records(k,d)
 };
 const aside=(k,day,which)=>{
    return h`<div class="obContext"><h3>${day}</h3>
      ${quiet('同日記下的事情可能無關。這裡只按日期排列，不判斷原因。')}
      ${[k,...which].filter(canRead).map(t=>{
         const a=sameDay(t,day);
         return h`<section><h3>${labelFor(t)}　·　${a.length}</h3>
            ${a.length?a.map(x=>h`<p>${x.t||''}　${t==='table'?text(x.tag,x.value):Health.label(x)}</p>`):h`<p>這天沒有紀錄。</p>`}
            ${t==='table'?quiet('餐單是當天的安排，不代表實際吃過的餐點。'):''}</section>`
      })}
    </div>`
 };
 ACTS.obSame=(k,d)=>{
    if(!Object.hasOwn(allowed,k)||Vault.locked(k)||!T.date(d))return;
    const choices=allowed[k].filter(canRead);
    form('查看同期紀錄',()=>h`<h3>${d} · ${JOURNALS[k][0]}</h3>
        ${quiet('選擇這次要一起查看的日誌。未顯示已上鎖或隱藏的日誌。不會將內容寫入這筆紀錄。','lock')}
        ${choices.map(n=>check('other',labelFor(n),false,n))}`,(v,f,o)=>{
          if(!C.active(o,k))return;
          const which=C.ticks(f,'other').filter(t=>choices.includes(t)&&canRead(t));
          if(!which.length)throw Error('請選擇至少一種日誌。');
          Sheet.open({title:'同一天的生活',protected:true,body:()=>aside(k,d,which)})
        },{button:'一起查看',icon:'eye',protected:true})
 };
 ACTS.obItem=(k,id)=>{
    if(!enabled(k))return;const x=C.find(k,id);if(!x)return;
    const files=CareFiles.init(k,x);
    Sheet.open({title:kinds[k][0],protected:true,localFiles:files,body:()=>h`
       <div class="hfItemHead">${img('hf_'+kinds[k][3])}<div><small>${stamp(x)}</small><h2>${x.tag}</h2></div></div>
       <dl class="hfEntry">${x.custom?U.line('自訂症狀',x.custom):''}
          ${U.line(k==='vital'?'原始讀值':'自述',x.value)}
          ${L.attrs[k].map(([a,n])=>x[a]?U.line(n,x[a]):'')}
          ${x.src?U.line('匯入來源',text(x.src,x.modified?'匯入後手動調整':'')):''}
          ${U.line('備註',x.note)}
       </dl>
       ${files.queue.map(({file},i)=>jump('showAttachment:'+i,file.type?.startsWith('audio/')?'voice':'paper',file.name,Math.ceil(file.size/1024)+' KB'))}
       ${jump('obSame:'+k+':'+x.d,'cal','查看同期紀錄','選擇其他日誌並排查看')}
       ${jump('obVisit','book','醫療聯絡簿','選擇目的地或院所')}
       ${row(btn('obSummary:'+k+':'+id,'就醫摘要','s sm','paper'),btn('obDayItem:'+k+':'+x.d,'這一天','s sm','cal'))}`,
       foot:()=>btn('log2:'+k+':'+id,'編輯紀錄','wide','edit'),onClose:()=>CareFiles.close(files)})
 };
 ACTS.obDayItem=(k,d)=>{Sheet.closeAll(true);ACTS.obDay(k,d)};
 ACTS.obSummary=(k,id)=>{
    if(!enabled(k))return;
    const rows=typeof id==='string'?[C.find(k,id)].filter(Boolean):filtered(k);
    if(!rows.length)return toast('沒有可匯出的紀錄。');
    BluuDossier.subset(k,rows)
 };
 const heading=(k,a)=>{
    const d=state[k],v=d.view||'main';
    return h`<header class="hfHead">
       ${icoBtn('go:health','left','健康中心')}
       <div><small>${kinds[k][1]}</small><h1>${kinds[k][0]}</h1></div>
       ${icoBtn('obLock:'+k,'lock','日誌隱私')}${icoBtn('remindNew:'+k,'bell','新增提醒')}
    </header>
    ${U.tabs([['main',kinds[k][2]],['history','時間軸'],['day','日曆']],v,'obView:'+k)}`
 };
 const stream=(k,a)=>{
    const d=state[k],tags=filterKeys.map(t=>d[t]).filter(Boolean);
    return h`${head2('時間軸 · '+fmt(a.length)+' 筆','obFilter:'+k,'搜尋篩選')}
      ${tags.length?h`<div class="obFilters">${tags.map(n=>tag(n))}${btn('obClear:'+k,'清除篩選','s sm','x')}</div>`:''}
      ${row(btn('obNew:'+k,'新增紀錄','sm','plus'),btn('obSummary:'+k,'選擇就醫摘要','s sm','paper'))}
      ${series(k,a)}`
 };
 const main={};
 function page(k){
    if(!enabled(k)){reset(k);return Vault.gate(k)}
    const a=history(k),d=state[k];
    return h`<section class="obPage">${heading(k,a)}
       ${d.view==='history'?stream(k,filtered(k,a)):d.view==='day'?calendar(k,a):main[k](a,d)}
       ${jump('statKind:'+k,'pulse','歷史報告','比較不同期間與類別的紀錄')}
    </section>`
 }
 ACTS.obVisit=()=>{Sheet.closeAll(true);UI.go('dossier','contact')};
 // Discard filter text and selected parts when a journal is hidden.
 const leave=()=>keys.forEach(reset);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();else if(UI.tab==='health'&&keys.includes(UI.sub)&&!Sheet.st.length)UI.soft()});
 window.addEventListener('pagehide',leave);
 window.BluuObservations={state,main,page,reset,leave,filtered,enabled,series,stamp,title,desc};
})();

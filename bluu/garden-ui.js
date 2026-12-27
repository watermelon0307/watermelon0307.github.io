'use strict';
(()=>{
 const A=BluuGarden,M=BluuPetals,K=BluuKit,C=BluuCare,H=BluuHome,U=BluuHomeUI;
 const {row,empty,quiet,tag}=K,{fmt,text}=H;
 const dot=x=>h`<i class="egTint" style="--petal:${M.key(x)}">${ic('petal')}</i>`;
 const stamp=x=>text(x.d===today()?'今天':x.d.replaceAll('-','.'),x.t);
 const cut=(s,n=62)=>s?.length>n?s.slice(0,n)+'…':s;
 const collection=(a,k,n,more=false)=>{
   return h`<div class="egList">${a.slice(0,n).map(x=>h`<button type="button" data-a="egRead:${k}:${x.id}">
      ${k==='mood'?dot(x):img('hf_postnote')}
      <span><b>${x.tag}</b> <small>${stamp(x)}</small>
        ${x.value?h`<em>${cut(x.value)}</em>`:x.files?.length?tag('附件 '+x.files.length):''}
      </span>${x.kept?ic('heart'):''}${ic('right')}
   </button>`)}</div>${more&&a.length>n?btn('egMore:'+k,'顯示更多','s wide'):''}`
 };
 const fresh=(k,n='')=>btn('log2:'+k,n||(k==='mood'?'記下心情':'新增筆記'),'wide','plus');
 const launch=(k)=>{
   const v=k==='mood';
   return h`<footer class="egFoot">
     ${v&&!Health.hidden('journal')?jump('go:health:journal','book','私人筆記','自由書寫、支持資源與諮商筆記'):''}
     ${!v&&!Health.hidden('mood')?jump('go:health:mood','petal','心情花園','回顧每天的感受'):''}
     ${!Health.hidden('relax')?jump('go:sleep','moon','休息一下','自然呼吸和音景'):''}
     ${!Health.hidden('visit')?jump('go:dossier:contact','careCase','醫療聯絡簿','尋找院所或查看聯絡人'):''}
     </footer>`
 };
 const pot=(a,s)=>{
    const p=A.garden();
    return h`<div class="egLayout">
      <section><div class="egPot">
       <div class="egLine"><div><small>${s.days==='7'?'最近七天':'全部心情'}</small>
        <strong>${p.a.length?fmt(p.a.length)+' 朵花':'一盆新芽'}</strong></div>
       ${U.tabs([['7','近七天'],['all','全部']],s.days,'egRange')}</div>
       <div class="modelBox">${CareViews.canvas('flowers','心情花園，點花看日誌')}</div>
       ${p.pages>1?h`<div class="egPages">${icoBtn('egPot:'+((s.offset-1+p.pages)%p.pages),'left','上一盆')}第 ${s.offset+1} / ${p.pages} 盆${icoBtn('egPot:'+((s.offset+1)%p.pages),'right','下一盆')}</div>`:''}
       <p>${p.items.length?'轉動花盆，點一朵花看那天的心情。':'記下一個感受，選一朵喜歡的花。'}</p>
       </div>${row(fresh('mood'))}</section>
       <section>
         ${head2('這一盆的心情','egKeep:mood','我的收藏')}
         ${p.items.length?collection(p.items,'mood',7):empty('petal',a.length?'這段時間沒有紀錄':'還沒有心情紀錄',a.length?'選「全部」就能翻閱以前的花。':'想寫時再記下來。每個感受都有自己的顏色。')}
         ${a.length&&!p.items.length?btn('egRange:all','全部心情','s wide'):''}
       </section>
    </div>`
 };
 const diary=(a)=>{
    const help=a.filter(x=>x.tag==='我的支持資源');
    return h`<div class="egLayout">
     <section>
        <button type="button" class="egPaper" data-a="egPromptNew"><span><small>今天的書寫提示</small>
          <strong>${A.prompts[new Date().getDate()%A.prompts.length]}</strong>
          <em>寫下來 ${ic('right')}</em></span>${img('hf_postnote')}</button>
        ${row(btn('egJournal:6','自由書寫','wide','plus'))}
        <nav class="egShortcuts">
          ${[[3,'記下感謝','hf_bloom'],[1,'壓力感受','hf_cloudlet'],[4,'諮商筆記','hf_postnote'],[7,'支持資源','hf_call']].map(([i,n,p])=>h`<button data-a="egJournal:${i}">${img(p)}${n}</button>`)}
        </nav>
     </section>
     <section>${head2('近期筆記','egKeep:journal','我的收藏')}
        ${a.length?collection(a.filter(x=>x.tag!=='我的支持資源'),'journal',5):empty('book','這本日誌還沒有筆記','選個提示，或從一件想記得的小事開始。')}
        ${help.length?h`${head2('我的支持資源','egJournal:7','新增')}${collection(help,'journal',4)}`:
          jump('egJournal:7','heart','我的支持資源','自己記下信任的人、專業機構或聯絡方式')}
     </section></div>`
 };
 const cal=(a,s,k)=>{
    const days=C.byDay(a),arr=days.get(s.d)||[];
    const mark=(d,r)=>r?.length&&k==='mood'?{label:K.uniq(r.map(x=>x.tag)).join('、'),css:'egHue'+Object.keys(M.tones).indexOf(M.tone(r[0]))}:null;
    return h`<div class="egLayout">
      <section>${C.month(s.month,days,'egDay:'+k,'egMonth:'+k,s.d,'日誌',mark)}
      ${quiet(k==='mood'?'小圓點是當天最後一朵花的顏色。角標是已保存的筆數。':'角標是當天已保存的筆數。','cal')}</section>
      <section>${head2(s.d,s.d===today()?'':'egMonth:'+k+':0','回到今天')}
      ${s.d<=today()?row(btn('egDate:'+k,'記下這一天','sm','plus'),btn('obSame:'+k+':'+s.d,'查看同期紀錄','s sm','book')):''}
      ${arr.length?collection(arr,k,s.n,true):empty('book','這天沒有日誌','點選其他日期可以回顧過去的紀錄。')}
      </section>
    </div>`
 };
 const history=(a,s,k)=>{
    const v=A.visible(k),search=[s.q,s.tag,s.saved?'收藏':'',s.from,s.to].filter(Boolean);
    return h`${head2('時間軸 · '+fmt(v.length)+' 筆','egFilter:'+k,'搜尋篩選')}
     ${search.length?row(...search.map(n=>tag(n)),btn('egClear:'+k,'清除','s sm','x')):''}
     ${v.length?h`${row(btn('log2:'+k,'新增','sm','plus'),btn('egOut:'+k,'匯出選取紀錄','s sm','paper'))}${collection(v,k,s.n,true)}`:
       empty('book','沒有符合的紀錄',a.length?'調整篩選或查看其他日期。':'隨時都可以寫下自己的想法。','log2:'+k,'新增紀錄')}`
 };
 const weekView=(a,s,k)=>{
    const v=A.recent(a,s.week),[from,to]=A.interval(s.week),ds=C.byDay(v);
    const counts=new Map();
    for(const x of v){
       if(!counts.has(x.tag))counts.set(x.tag,[]);
       counts.get(x.tag).push(x)
    }
    return h`<div class="egWeekHead">${icoBtn('egWeek:'+k+':1','left','更早七天')}
      <span>${from} 至 ${to}</span>${s.week?icoBtn('egWeek:'+k+':-1','right','更晚七天'):h`<i></i>`}</div>
      ${v.length?h`<div class="egLayout">
        <section>${head2('記下的日子')}
         <div class="egDates">${Array.from({length:7},(_,i)=>{
             const day=BluuTravel.shift(from,i),entries=ds.get(day)||[];
             return h`<button type="button" data-a="egDay:${k}:${day}"><small>${Number(day.slice(-2))} 日</small>
               ${entries.length?k==='mood'?dot(entries[0]):ic('book'):h`<span>·</span>`}
               <small>${entries.length||'—'}</small></button>`
         })}</div>
         <div class="egTags">${[...counts].map(([n,items])=>h`<span>${k==='mood'?dot(items[0]):''}${n} · ${items.length} 筆</span>`)}</div>
         ${quiet('只整理當時寫下的分類與筆數。沒有紀錄的日子會保留空白。','book')}
         ${row(btn('egOut:'+k,'選擇匯出內容','s sm','download'))}
        </section>
        <section>${head2('這七天的紀錄')}${collection(v,k,s.n,true)}</section></div>`:empty('book','這七天還沒有紀錄','可用左箭頭查看更早的日子。')}`
 };
 const page=k=>{
    if(!A.active(k)){A.states[k]=A.init();return Vault.gate(k)}
    const s=A.states[k],m=k==='mood',a=A.read(k);
    C.keepSelected('.egPage .hmTabs');
    return h`<section class="egPage">
      <header class="hfHead">${icoBtn('go:health','left','健康中心')}
        <div><small>${m?'BLUU · IN BLOOM':'BLUU · MY NOTES'}</small><h1>${m?'心情花園':'私人筆記'}</h1></div>
        ${icoBtn('obLock:'+k,'lock','設定或鎖定日誌')}${icoBtn('egFilter:'+k,'search','搜尋紀錄')}</header>
      ${U.tabs([['main',m?'花園':'筆記'],['month','日曆'],['history','時間軸'],['week','週回顧']],s.v,'egTab:'+k)}
      ${s.v==='main'?m?pot(a,s):diary(a):s.v==='month'?cal(a,s,k):s.v==='history'?history(a,s,k):weekView(a,s,k)}
      ${launch(k)}
    </section>`
 };
 A.page=page
})();

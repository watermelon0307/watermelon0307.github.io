'use strict';
(()=>{
 const N=BluuNotices,K=BluuKit,U=BluuHomeUI,H=BluuHome;
 const {category,rules,custom,sources,history,groups,all,names,title,pair,suppress,privateKind,freq}=N;
 const {quiet,group,select,check,input,row,form,tag}=K;
 const {text}=H;
 const choice=()=>[['','全部'],...all.map(k=>[k,groups[k][0]])];
 const muteLabel=r=>text(r.mute.length?'已靜音 '+r.mute.length+' 類':'',r.quiet?r.from+' 至 '+r.to+' 安靜':'',N.rest()?'休息模式':'');
 function config(){
    const prior=DB.pref('notifyRules',null);
    const r=rules();
    const active=()=>Sheet.top()?.config;
    const apply=()=>{
       if(!active())return;
       const f=document.getElementById(Sheet.top().id);
       const enable=(key,on)=>{const b=f.querySelector('[data-nbox='+key+']');b.hidden=!on;for(const el of b.querySelectorAll('input,select'))el.disabled=!on};
       enable('quiet',f.elements.quiet.checked);enable('log',f.elements.log.checked);
       enable('daily',!!f.querySelector('[name=noticeSource]:checked'))
    };
    form('分類與安靜時段',()=>h`<div class="ntSettings">
       ${check('quiet','開啟安靜時段',r.quiet,'1','ntChange')}
       <div data-nbox="quiet">${group(input('from','從',r.from,'time',{req:true}),input('to','到',r.to,'time',{req:true}))}
       ${quiet('可跨日，結束後彙整提醒')}</div>
       ${check('always','用藥與就醫照常提醒',r.always)}
       ${quiet('讓用藥、就醫照常提醒，靜音分類除外')}
       ${head2('分類靜音')}
       <div class="ntChoices">${all.map(k=>h`<label>
          ${img(groups[k][1])}<span><b>${groups[k][0]}</b><small>${groups[k][2]}</small></span>
          <input type="checkbox" name="mute" value="${k}"${K.attr('checked',r.mute.includes(k))} aria-label="${'靜音'+groups[k][0]}">
       </label>`)}</div>
       ${quiet('靜音後只留在通知中心，不影響鬧鐘')}
       ${head2('自訂每日摘要')}
       <p>每天只彙整勾選且已解鎖的項目</p>
       ${Object.entries(sources).map(([k,[n,s]])=>h`<div class="ntSrc">${check('noticeSource',n,r.sources.includes(k),k,'ntChange')}<small>${s}</small></div>`)}
       <div data-nbox="daily">${input('at','每天檢查時間',r.at,'time',{req:true,note:'依本地時間，今日已檢查則明天生效'})}</div>
       ${head2('通知歷史')}
       ${check('log','保留本機通知歷史',r.log,'1','ntChange')}
       <div data-nbox="log">${select('logLimit','保留時間',[[1,'1 天'],[7,'7 天'],[14,'14 天'],[30,'30 天'],[90,'90 天']],r.logLimit)}</div>
       ${quiet('最多 200 筆，未加密。關閉即清除')}
     </div>`,(v,f,o)=>{
        if(o.closed||Sheet.top()!==o||DB.pref('notifyRules',null)!==prior)throw Error('設定已變更，請重新開啟。');
        const quiet=!!v.quiet,mute=BluuCare.ticks(f,'mute').filter(k=>all.includes(k)),sourcesOn=BluuCare.ticks(f,'noticeSource').filter(k=>Object.hasOwn(sources,k));
        const from=v.from||r.from,to=v.to||r.to,at=v.at||r.at;
        if(quiet&&(!N.valid(from)||!N.valid(to)||from===to))throw Error('請設定不同的開始與結束時間。');
        if(!N.valid(at))throw Error('請確認摘要時間。');
        const log=!!v.log,logLimit=+v.logLimit||r.logLimit;
        const x={quiet,from,to,always:!!v.always,mute,sources:sourcesOn,at,log,logLimit};
        const changes=[pair('Rules',x)];
        if(r.log||log||DB.pref('notifyLog',[]).length)changes.push(pair('Log',log?history(x):[]));
        if(DB.outdated()||!Vault.commit(changes))throw Error('尚未儲存設定。');
        Sheet.close();toast('通知設定已更新');UI.soft()
     },{button:'儲存設定',protected:true,after:(f,o)=>{o.config=true;o.apply=apply;apply()}})
 }
 ACTS.ntChange=()=>Sheet.top()?.apply?.();
 ACTS.ntConfig=config;
 const rowFor=(x,o,summary=false)=>{
    const k=category(x),c=groups[k],s=suppress(k,nowHM(),o.settings||rules());
    const delayed=N.postponement(x)>Date.now(),locked=Vault.locked(x.kind),blind=BluuSpace.privateView()||privateKind(x.kind);
    const p=summary?freq(x):text(delayed?'延至 '+N.clock(x.defer):s==='muted'?'分類靜音':s==='quiet'?'安靜中':'',x.dailyPlan?'照護清單':'');
    let act='remindNew:'+x.kind+':'+x.id;
    const show=x.kind==='med'?'核對':'收起';
    if(!summary&&!locked)act=x.kind==='med'?'doneReminder:'+x.id:x.dailyPlan?'dcMark:'+x.dailyPlan:'ntReview:'+x.id;
    return h`<article class="ntRow" data-later="${String(delayed)}">
      <button data-a="${act}">${img(blind?'hf_shield':c[1])}
       <span><small>${x.time}　${blind?'私人':names[k]}${p?' · '+p:''}</small>
       <b>${blind?'私人提醒':title(x,true)}</b></span>
       ${ic(locked?'lock':summary?'edit':'right')}</button>
       ${!summary?h`<div>${!locked?btn(x.kind==='med'?act:'doneReminder:'+x.id,x.dailyPlan?'收起提醒':show,'s sm',x.kind==='med'?'right':'check'):''}
          ${x.time<=nowHM()?btn('remDelay:'+x.id,delayed?'更改時間':'稍後','s sm','timer'):''}
          ${!locked&&x.kind!=='med'?icoBtn('remindNew:'+x.kind+':'+x.id,'edit','編輯提醒'):''}</div>`:''}
    </article>`
 };
 function setup(r){
   return h`<div class="ntManage">
    ${sw('prefDefault:inApp',DB.pref('inApp',true),'開啟生活提醒','只保留清單，暫停生活提醒')}
    ${BluuSpace.privateView()?quiet('隱私模式會隱藏提醒內容','lock'):sw('prefDefault:privateNotify',DB.pref('privateNotify',true),'隱藏提醒內容','首頁和通知只顯示概略內容')}
    ${window.Notification?sw('notify2',DB.pref('notify',false)&&Notification.permission==='granted','系統通知','需授權，依裝置與瀏覽器支援'):quiet('此裝置或頁面目前僅支援站內提醒。')}
    ${jump('ntConfig','tune','分類、摘要與安靜時段',muteLabel(r)||'設定靜音和摘要')}
    ${quiet('背景提醒可能延遲，重要事項請另設鬧鐘','bell')}
   </div>`
 }
 const digest=(r,g='')=>{
   if(BluuSpace.privateView())return quiet('隱私模式已隱藏摘要','lock');
   const a=r.sources.filter(k=>!g||k===g);
   return a.length?h`<section class="ntDigest">${a.map(k=>{
      const [n,info,act]=sources[k];
      if(privateKind(k))return jump(act,'lock',n,'請先確認模組顯示和日誌密碼');
      const c=N.summary(k);
      return jump(act,'cal',n,c?c+' 項　'+info:'沒有新的待確認事項')
   })}</section>`:
    quiet('請在通知設定選擇摘要項目','cal')
 };
 function todayRows(r,g,sel){
    const day=today(),hm=nowHM(),now=Date.now(),rows=Health.due(day).filter(x=>!g||category(x)===g);
    const due=[],later=[],future=[];
    const closed=sel.list.filter(x=>x.kind!=='med'&&x.done===day&&Health.scheduled(x,day));
    for(const row of rows)(N.postponement(row)>now?later:row.time<=hm?due:future).push(row);
    later.sort((a,b)=>a.defer-b.defer);
    const progress=[['due','待查看',due],['later','已延後',later],['future','稍後',future],['closed','已收起',closed]];
    if(!progress.some(item=>item[0]===sel.sliceKey&&item[2].length))sel.sliceKey='';
    const priv=BluuSpace.privateView();
    const choices=progress.filter(item=>item[2].length);
    const digestKeys=r.sources.filter(k=>!g||g===k);
    return h`${choices.length?h`
       <div class="ntFilter" role="group" aria-label="今日進度">
       ${choices.map(([k,n,a])=>h`<button type="button" data-a="ntScope:${k}" aria-pressed="${sel.sliceKey===k}">${n}<strong>${a.length}</strong></button>`)}
       </div>
       ${choices.filter(([k])=>!sel.sliceKey||k===sel.sliceKey).map(([k,n,a])=>{
           if(k==='closed')return sel.sliceKey?h`<div class="ntRestore">${quiet('只放回今天，不會新增日誌')}
             ${a.slice(0,sel.limit).map(x=>h`<div>${img(priv||privateKind(x.kind)?'hf_shield':groups[category(x)][1])}
               <span><small>${x.time}</small><b>${priv?'私人提醒':title(x,true)}</b></span>
               ${btn('ntRestore:'+x.id,'放回今天','s sm')}</div>`)}
             ${a.length>sel.limit?btn('ntMore','再顯示 '+Math.min(20,a.length-sel.limit)+' 項','s sm wide'):''}
           </div>`:'';
           const max=sel.limit;
           return h`${sel.sliceKey||k===choices[0]?.[0]?'':head2(n)}<div class="ntRows">
            ${a.slice(0,max).map(x=>rowFor(x,sel))}</div>${a.length>max?btn('ntMore','再顯示 '+Math.min(20,a.length-max)+' 項','s sm wide'):''}`
       })}
       ${!sel.sliceKey&&!rows.length?quiet('今日提醒都已收起','check'):''}
    `:quiet(g?'這個分類今天沒有提醒':'今天沒有待處理的提醒','bell')}
    ${!sel.sliceKey?h`
       ${window.BluuLoop?.listRows('today',g)}
       ${(!g||digestKeys.length)?h`${head2('我的摘要','ntConfig','選擇項目')}${digest(r,g)}`:''}
       ${!priv&&(!g||g==='med')?Pharmacy.alertRow():''}
       ${!priv&&(!g||g==='stock')?U.alertRow():''}
    `:''}
    ${rows.length?quiet('收起不改日誌，用藥要另行核對','paper'):''}`
 }
 ACTS.ntRestore=id=>{
    const o=Sheet.top(),r=DB.get('remind',id);
    if(!o?.isInbox||!r||r.kind==='med'||r.done!==today()||!Health.scheduled(r,today())||!o.list?.includes(r))return toast('狀態已變更，請重新開啟');
    if(Vault.locked(r.kind))return BluuCare.guard(r.kind,()=>ACTS.ntRestore(id));
    // Preserve the delivery marker. Reopening an item should not trigger
    // duplicate notifications or manufacture a journal entry.
    if(!Health.save('remind',id,{...r,done:''}))return;
    o.sliceKey='';Sheet.refresh();UI.soft();toast('已放回今天')
 };
 function logs(r,g,panel){
   const a=r.log?history(r).filter(x=>!g||x.g===g):[];
   const rows=a.slice(0,panel.limit),byDate=new Map();
   for(const e of rows){
     const d=ymd(new Date(e.at));
     if(!byDate.has(d))byDate.set(d,[]);
     byDate.get(d).push(e)
   }
   panel.logScope=g;
   panel.logBefore=DB.pref('notifyLog',null);
   const hide=BluuSpace.privateView();
   return h`<section class="ntLog">
      ${head2('本機歷史',a.length?'ntErase':'',g?'清除此類':'清除全部')}
      ${!r.log?jump('ntConfig','tune','選擇是否保留歷史','目前沒有保存提示時間或分類'):
      a.length?h`<p>最近 ${r.logLimit} 天 · 共 ${a.length} 筆</p><p>僅記錄提示時間，無法確認已讀</p>
        ${[...byDate].map(([date,list])=>h`<h3>${date===today()?'今天':date.replaceAll('-','.')}</h3>
        ${list.map(e=>h`<div class="ntLine">${img(hide?'hf_shield':groups[e.g][1])}<span><b>${hide?'生活提醒':groups[e.g][0]} · ${N.status[e.s]}</b><small>${N.clock(e.at)}${e.n>1?' · '+e.n+' 項':''}</small></span></div>`)}`)}
        ${a.length>rows.length?btn('ntMore','再顯示 '+Math.min(20,a.length-rows.length)+' 筆','s wide'):''}`:quiet('沒有相符的通知歷史')}
    </section>`
 }
 ACTS.ntErase=()=>{
   const o=Sheet.top(),g=o?.logScope,before=o?.logBefore;
   if(!o?.isInbox||!Array.isArray(before)||g&&!all.includes(g))return;
   ask2(g?'清除此分類的歷史？':'清除所有通知歷史？','提醒、藥品和日誌都會保留','清除',()=>{
     if(Sheet.top()!==o||DB.outdated()||before!==DB.pref('notifyLog',null))return toast('歷史已變更，請重新開啟');
     const remain=g?before.filter(x=>x?.g!==g):[];
     if(!Vault.commit([pair('Log',remain)]))return toast('未能清除');
     Sheet.refresh();toast(g?'已清除此類歷史':'已清除通知歷史')
   })
 };
 ACTS.ntReview=id=>{
    const r=DB.get('remind',id);if(!r||!Health.due().some(x=>x.id===id))return;
    const k=category(r);
    const a={food:'go:kitchen:fridge',stock:'go:storage:stock',travel:'go:travel',task:'go:ask',pet:'go:house',social:'go:dossier:contact'}[k]||'go:health:'+r.kind;
    Sheet.open({title:'生活提醒',protected:true,body:()=>h`<section class="ntReview">
      ${img(groups[k][1])}<h2>${BluuSpace.privateView()?'私人提醒':title(r,true)}</h2><p>${text(r.time,freq(r))}</p>
      ${row(btn(a,'打開對應工具','s','right'),btn('remindNew:'+r.kind+':'+id,'編輯','s','edit'))}
      ${quiet('只收起提醒，不新增日誌')}
    </section>`,foot:()=>h`${r.time<=nowHM()?btn('remDelay:'+id,'稍後','s'):''}${btn('ntDone:'+id,'標示已處理','wide','check')}`})
 };
 ACTS.ntDone=id=>{Sheet.close();ACTS.doneReminder(id)};
 ACTS.remDelay=id=>{
    const r=DB.get('remind',id);if(!r)return;
    Sheet.open({title:'稍後提醒',protected:true,body:()=>h`
     ${quiet(r.kind==='med'?'只延後通知，請勿自行改變用藥時間':'只變更今天的通知時間。','bell')}
     <div class="ntDelay">${[5,10,15,30,60].map(m=>btn('ntDelay:'+id+':'+m,m+' 分鐘','s','timer'))}</div>`})
 };
 ACTS.ntDelay=N.defer;
 const views=[['today','今天'],['plans','全部安排'],['log','歷史'],['prefs','設定']];
 const open=(a='today')=>{
   let view=views.some(v=>v[0]===a)?a:'today',g='';
   const panel={title:'通知中心',protected:true,isInbox:true,limit:20,sliceKey:'',body:()=>{
     const r=rules(),q=muteLabel(r);
     const icon=view==='prefs'?'hf_clock':view==='log'?'hf_book':'hf_date';
     const list=view==='today'||view==='plans'?N.pending().filter(x=>!g||category(x)===g):[];
     panel.settings=r;panel.list=list;
     return h`<section class="ntPanel">
       <button class="ntIntro" type="button" data-a="ntTab:prefs">
          ${img(icon)}<span><b>${DB.pref('inApp',true)?'生活提醒已開啟':'生活提醒已關閉'}</b>
          <small>${q||'只在頁面開啟期間檢查時間'}</small></span>${ic('tune')}
       </button>
       ${U.tabs(views,view,'ntTab')}
       ${view!=='prefs'?select('filter','分類',choice(),g,'ntGroup'):''}
       ${view==='plans'?window.BluuLoop?.listRows(view,g):''}
       ${view==='today'?todayRows(r,g,panel):view==='plans'?h`
          ${list.length?h`<div class="ntRows">${list.slice(0,panel.limit).map(x=>rowFor(x,panel,true))}</div>${list.length>panel.limit?btn('ntMore','再顯示 '+Math.min(20,list.length-panel.limit)+' 項','s sm wide'):''}`:quiet('這個分類還沒有提醒。')}
          ${jump('go:routine:plan','dailyCare','日常照護清單','選擇習慣、間隔與休息日')}
       `:view==='log'?logs(r,g,panel):setup(r)}
     </section>`
   },foot:()=>view==='prefs'?btn('ntConfig','調整通知設定','wide','tune'):btn('remindNew:'+({med:'med',sleep:'sleep',body:'water',skin:'skin',visit:'visit'}[g]||(custom.includes(g)?'ch_'+g:'habit')),'新增提醒','wide','plus'),
   page:v=>{if(views.some(k=>k[0]===v)){view=v;panel.limit=20;panel.sliceKey='';panel.sc=0;Sheet.draw(false)}},
   group:v=>{if(!v||all.includes(v)){g=v;panel.sliceKey='';panel.limit=20;panel.sc=0;Sheet.draw(false)}},
   after:()=>{const b=$('.ntPanel .hmTabs [aria-pressed=true]');if(b&&b.offsetLeft>b.parentNode.clientWidth-b.offsetWidth)b.parentNode.scrollLeft=b.offsetLeft}};
   Sheet.open(panel)
 };
 ACTS.ntMore=()=>{const p=Sheet.top();if(p?.isInbox){p.limit+=20;Sheet.refresh()}};
 ACTS.ntScope=k=>{
   const p=Sheet.top();
   if(!p?.isInbox||!['due','later','future','closed'].includes(k))return;
   p.sliceKey=p.sliceKey===k?'':k;p.limit=20;Sheet.refresh()
 };
 ACTS.ntGroup=v=>Sheet.top()?.group?.(v);
 ACTS.ntTab=k=>Sheet.top()?.page?.(k);
 ACTS.reminders=()=>open();
 ACTS.ntPrefs=()=>open('prefs');
 ACTS.ntHistory=()=>open('log');
 Object.assign(N,{open,digest});
 const menu=BluuApps.data.get('remind');
 if(menu)Object.assign(menu,{n:'通知中心',hint:'生活提醒、分類靜音、安靜時段、摘要與歷史',picture:'hf_clock'});
})();

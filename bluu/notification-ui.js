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
       ${quiet('可跨午夜。安靜時段結束時，頁面會彙整尚未處理的提醒。')}</div>
       ${check('always','用藥與就醫照常提醒',r.always)}
       ${quiet('開啟時，用藥和就醫提醒可略過安靜時段與休息模式。下方明確靜音的分類仍然不發通知。')}
       ${head2('分類靜音')}
       <div class="ntChoices">${all.map(k=>h`<label>
          ${img(groups[k][1])}<span><b>${groups[k][0]}</b><small>${groups[k][2]}</small></span>
          <input type="checkbox" name="mute" value="${k}"${K.attr('checked',r.mute.includes(k))} aria-label="${'靜音'+groups[k][0]}">
       </label>`)}</div>
       ${quiet('勾選的分類只保留在通知中心。已經設定的鬧鐘、手動計時器與個別聲音設定不受影響。小屋、助理和親友目前僅支援自行建立的提醒。')}
       ${head2('自訂每日摘要')}
       <p>只讀取勾選的資料，當天有待查看事項時提示一次。未解鎖的就醫日誌不會被讀取。</p>
       ${Object.entries(sources).map(([k,[n,s]])=>h`<div class="ntSrc">${check('noticeSource',n,r.sources.includes(k),k,'ntChange')}<small>${s}</small></div>`)}
       <div data-nbox="daily">${input('at','每天檢查時間',r.at,'time',{req:true,note:'使用裝置當地時間。當天若已檢查會在明天生效。'})}</div>
       ${head2('通知歷史')}
       ${check('log','保留本機通知歷史',r.log,'1','ntChange')}
       <div data-nbox="log">${select('logLimit','保留時間',[[1,'1 天'],[7,'7 天'],[14,'14 天'],[30,'30 天'],[90,'90 天']],r.logLimit)}</div>
       ${quiet('最多保留 200 組時間、分類與提示狀態，不包含姓名、藥名或提醒內容。歷史不受日誌密碼保護。關閉並儲存後會清除歷史。')}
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
    const k=category(x),c=groups[k],s=suppress(k,nowHM(),rules());
    const delayed=N.postponement(x)>Date.now(),locked=Vault.locked(x.kind);
    const p=summary?freq(x):text(delayed?'延至 '+N.clock(x.defer):s==='muted'?'分類靜音':s==='quiet'?'安靜中':'',x.dailyPlan?'照護清單':'');
    let act='remindNew:'+x.kind+':'+x.id;
    const show=x.kind==='med'?'核對':x.dailyPlan?'開啟清單':'已處理';
    if(!summary&&!locked)act=x.kind==='med'?'doneReminder:'+x.id:x.dailyPlan?'dcMark:'+x.dailyPlan:'ntReview:'+x.id;
    return h`<article class="ntRow">
      <button data-a="${act}">${img(locked?'hf_shield':c[1])}
       <span><small>${x.time}　${locked?'私人':names[k]}${p?' · '+p:''}</small>
       <b>${title(x,true)}</b></span>
       ${ic(locked?'lock':summary?'edit':'right')}</button>
       ${!summary?h`<div>${!locked?btn(x.kind==='med'?act:'doneReminder:'+x.id,x.dailyPlan?'收起提醒':show,'s sm',x.kind==='med'?'right':'check'):''}
          ${x.time<=nowHM()?btn('remDelay:'+x.id,delayed?'更改時間':'稍後','s sm','timer'):''}
          ${!locked&&x.kind!=='med'?icoBtn('remindNew:'+x.kind+':'+x.id,'edit','編輯提醒'):''}</div>`:''}
    </article>`
 };
 function setup(r){
   return h`<div class="ntManage">
    ${sw('prefDefault:inApp',DB.pref('inApp',true),'開啟生活提醒','關閉時仍可查看清單，頁面和系統都不會發出新的生活提醒。')}
    ${sw('prefDefault:privateNotify',DB.pref('privateNotify',true),'隱藏提醒內容','通知和首頁生活提醒以概括文字顯示。打開中心後可查看未上鎖的項目。')}
    ${window.Notification?sw('notify2',DB.pref('notify',false)&&Notification.permission==='granted','系統通知','需先授權。裝置和瀏覽器可能限制通知。'):quiet('此裝置或頁面目前僅支援站內提醒。')}
    ${jump('ntConfig','tune','分類、摘要與安靜時段',muteLabel(r)||'選擇靜音分類與每日摘要')}
    ${quiet('通知權限只在點選「系統通知」時請求。提醒會在頁面開啟時檢查。切到背景、關閉網頁或裝置省電時，無法保證準時送達。重要安排請另設系統鬧鐘。','bell')}
   </div>`
 }
 const digest=(r,g='')=>{
   const a=r.sources.filter(k=>!g||k===g);
   return a.length?h`<section class="ntDigest">${a.map(k=>{
      const [n,info,act]=sources[k];
      if(privateKind(k))return jump(act,'lock',n,'請先確認模組顯示和日誌密碼');
      const c=N.summary(k);
      return jump(act,'cal',n,c?c+' 項　'+info:'沒有新的待確認事項')
   })}</section>`:
    quiet('沒有選擇每日摘要。可以從通知設定勾選需要查看的資料。','cal')
 };
 function todayRows(r,g,sel){
    const rows=Health.due().filter(x=>!g||category(x)===g);
    const future=rows.filter(x=>x.time>nowHM());
    const due=rows.filter(x=>x.time<=nowHM());
    const at=(a,n)=>a.length?h`${head2(n)}<div class="ntRows">${a.map(x=>rowFor(x,sel))}</div>`:'';
    const groups=at(due,'待查看'),more=at(future,'稍後的安排');
    return h`${rows.length?h`${groups}${more}`:quiet(g?'今天這個分類沒有待處理的提醒。':'今天沒有待處理的提醒。','bell')}
       ${head2('我的摘要','ntConfig','選擇項目')}${digest(r,g)}
       ${!g||g==='med'?Pharmacy.alertRow():''}
       ${!g||g==='stock'?U.alertRow():''}
       ${quiet('收起提醒不會改變日誌。用藥請另外核對實際狀態。','paper')}`
 }
 function logs(r,g){
   const a=r.log?history(r).filter(x=>!g||x.g===g):[];
   return h`<section class="ntLog">
      ${head2('本機歷史',a.length?'ntErase':'','清除')}
      ${!r.log?jump('ntConfig','tune','選擇是否保留歷史','目前沒有保存提示時間或分類。'):
      a.length?h`<p>保留最近 ${r.logLimit} 天的提示狀態，無法確認系統是否已送達或使用者是否看過。</p>
        ${a.map(e=>h`<div>${img(groups[e.g][1])}<span><b>${groups[e.g][0]} · ${N.status[e.s]}</b><small>${text(H.stamp(e.at),e.n>1?e.n+' 項':'')}</small></span></div>`)}`:quiet('沒有相符的通知歷史。')}
    </section>`
 }
 ACTS.ntErase=()=>ask2('清除所有通知歷史？','提醒排程、藥品庫與實際日誌都會保留。','清除',()=>{
   if(DB.outdated()||!Vault.commit([pair('Log',[])]))return toast('未清除。');
   Sheet.refresh();toast('已清除通知歷史')
 });
 ACTS.ntReview=id=>{
    const r=DB.get('remind',id);if(!r||!Health.due().some(x=>x.id===id))return;
    const k=category(r);
    const a={food:'go:kitchen:fridge',stock:'go:storage:stock',travel:'go:travel',task:'go:ask',pet:'go:house',social:'go:dossier:contact'}[k]||'go:health:'+r.kind;
    Sheet.open({title:'生活提醒',protected:true,body:()=>h`<section class="ntReview">
      ${img(groups[k][1])}<h2>${title(r,true)}</h2><p>${text(r.time,freq(r))}</p>
      ${row(btn(a,'打開對應工具','s','right'),btn('remindNew:'+r.kind+':'+id,'編輯','s','edit'))}
      ${quiet('標示已處理只會收起這項提醒，不會寫入任何日誌。')}
    </section>`,foot:()=>h`${r.time<=nowHM()?btn('remDelay:'+id,'稍後','s'):''}${btn('ntDone:'+id,'標示已處理','wide','check')}`})
 };
 ACTS.ntDone=id=>{Sheet.close();ACTS.doneReminder(id)};
 ACTS.remDelay=id=>{
    const r=DB.get('remind',id);if(!r)return;
    Sheet.open({title:'稍後提醒',protected:true,body:()=>h`
     ${quiet(r.kind==='med'?'只延後提醒通知。不要因延後提醒而自行改變用藥時間。':'只變更今天的通知時間。','bell')}
     <div class="ntDelay">${[5,10,15,30,60].map(m=>btn('ntDelay:'+id+':'+m,m+' 分鐘','s','timer'))}</div>`})
 };
 ACTS.ntDelay=N.defer;
 const views=[['today','今天'],['plans','全部安排'],['log','歷史'],['prefs','設定']];
 const open=(a='today')=>{
   let view=views.some(v=>v[0]===a)?a:'today',g='';
   const panel={title:'通知中心',protected:true,isInbox:true,body:()=>{
     const r=rules(),q=muteLabel(r);
     const icon=view==='prefs'?'hf_clock':view==='log'?'hf_book':'hf_date';
     const list=N.pending().filter(x=>!g||category(x)===g);
     return h`<section class="ntPanel">
       <button class="ntIntro" type="button" data-a="ntTab:prefs">
          ${img(icon)}<span><b>${DB.pref('inApp',true)?'生活提醒已開啟':'生活提醒已關閉'}</b>
          <small>${q||'只在頁面開啟期間檢查時間'}</small></span>${ic('tune')}
       </button>
       ${U.tabs(views,view,'ntTab')}
       ${view!=='prefs'?select('filter','分類',choice(),g,'ntGroup'):''}
       ${view==='today'?todayRows(r,g,panel):view==='plans'?h`
          ${list.length?h`<div class="ntRows">${list.map(x=>rowFor(x,panel,true))}</div>`:quiet('這個分類還沒有提醒。')}
          ${jump('go:routine:plan','dailyCare','日常照護清單','選擇習慣、間隔與休息日')}
       `:view==='log'?logs(r,g):setup(r)}
     </section>`
   },foot:()=>view==='prefs'?btn('ntConfig','調整通知設定','wide','tune'):btn('remindNew:'+({med:'med',sleep:'sleep',body:'water',skin:'skin',visit:'visit'}[g]||(custom.includes(g)?'ch_'+g:'habit')),'新增提醒','wide','plus'),
   page:v=>{if(views.some(k=>k[0]===v)){view=v;panel.sc=0;Sheet.draw(false)}},
   group:v=>{if(!v||all.includes(v)){g=v;Sheet.refresh()}},
   after:()=>{const b=$('.ntPanel .hmTabs [aria-pressed=true]');if(b)b.scrollIntoView({block:'nearest',inline:'nearest'})}};
   Sheet.open(panel)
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

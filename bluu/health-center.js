'use strict';
// Public directories are always available, including when the medical record
// is locked. No patient details need to be read to open this search surface.
window.BluuCenter=(()=>{
 const groups=[
    ['common','常用',['symptom','vital','gut','period','@visit','@habit','@skin','@sleep','@move','@kitchen']],
    ['clinic','身體與就醫',['symptom','vital','gut','period','med','visit','@visit','@card','@lab','@prep','@device']],
    ['daily','生活照護',['@habit','oral','eyes','habit','@skin','skin','water','environment','@move','@kitchen']],
    ['calm','睡眠與心情',['@sleep','sleep','dream','mood','journal','relax']],
    ['all','全部',[]]
 ];
 // A hub is separate from its journal. Never lose the journal entry point.
 const areas=()=>[...BluuCare.links.map(x=>['@'+x.k,x.n,x.a,x.pic,x.k]),
    ['@sleep','布嚕晚安','go:sleep','hf_doze','sleep'],
    ['@move','運動教室','go:move','m_co_reach'],
    ['@kitchen','小廚房','go:kitchen','d_onigiri'],
    ['@card','緊急醫療卡','go:dossier:card','hf_card','visit'],
    ['@lab','檢驗比較','go:dossier:lab','hf_tubes','visit'],
    ['@prep','就醫準備','go:dossier:prep','hf_board','visit'],
    ['@device','匯入裝置','deviceData','hf_meter'],
    ...Object.entries(JOURNALS).map(([k,[n]])=>[k,n,'go:health:'+k,healthArt[k],k])];
 let group='common';
 const tools=(selected)=>{
    const shown=areas().filter(([id,,,,kind])=>kind?BluuApps.allowed('h_'+kind):
        id==='@move'?BluuApps.allowed('move'):id==='@kitchen'?BluuApps.allowed('kitchen'):true);
    const idx=new Map(shown.map(x=>[x[0],x]));
    const tools=(groups.find(g=>g[0]===selected)||groups[0])[2];
    const list=tools.length?tools.map(k=>idx.get(k)).filter(Boolean):shown;
    return h`<div class="hcKit" id="hcShortcuts">${list.length?list.map(([k,n,a,pic,journal])=>h`<button type="button" data-a="${a}" title="${n}">
     ${img(pic)}<span>${k==='@skin'?'護膚中心':k==='@card'?'醫療卡':n}${journal&&Vault.locked(journal)?ic('lock'):''}</span></button>`):h`<button type="button" class="hcMissing" data-a="modules">${ic('tune')}選擇要在這裡顯示的工具</button>`}</div>`
 };
 let anchor='',selected='';
 const defaults=['water','sleep','med','mood'];
 const valid=k=>Object.hasOwn(JOURNALS,k)&&BluuApps.allowed('h_'+k);
 const pins=()=>{
    const raw=DB.pref('healthPins',defaults);
    return [...new Set((Array.isArray(raw)&&raw.length?raw:defaults).filter(k=>typeof k==='string'&&valid(k)))].slice(0,6)
 };
 const date=()=>selected&&selected<=today()?selected:today();
 const noted=(start,end,active=pins())=>{
    if(BluuSpace.privateView())return [];
    const kinds=new Set(active.filter(k=>!Vault.locked(k)));
    return Health.records('',start,end).filter(x=>kinds.has(x.kind)&&!x.book&&!DB.isDemo('care',x.id)).map(x=>x.d)
 };
 const firstDay='1900-01-01',firstEnd=addDay(firstDay,6);
 const windowEnd=()=>anchor&&anchor<today()?(anchor<firstEnd?firstEnd:anchor):today();
 const arrow=(n,label,off)=>h`<button type="button" class="brWeek" data-a="hcSlide:${n}" aria-label="${label}" ${BluuKit.attr('disabled',off)}>${ic(n>0?'right':'left')}</button>`;
 const todayStrip=()=>{
    const d=date(),now=today(),end=windowEnd(),start=addDay(end,-6);
    const active=pins(),rows=Health.todayInfo(d,active);
    const has=new Set(noted(start,end,active));
    const recent=d===now;
    return h`<section class="hcDaily" aria-label="近期健康">
      <header class="hcDays">
       ${arrow(-1,'上一週',start===firstDay)}
       <button class="hcWhen" data-a="hcDate" aria-label="${d} 星期${wdOf(d)}，選擇日期">${ic('cal')}${recent?'今天 · ':d.slice(0,4)===now.slice(0,4)?'':d.slice(0,4)+'/'}${mdOf(d)}${ic('vCaret')}</button>
       ${arrow(1,'下一週',end===now)}
       ${recent?'':h`<button data-a="hcResetDay">回今天</button>`}
       <button class="hcArrange" data-a="hcPins">${ic('edit')}自訂</button>
      </header>
      <nav class="hcStrip" aria-label="健康日期">${Array.from({length:7},(_,i)=>{
        const a=addDay(start,i);
        return h`<button aria-label="${a}${has.has(a)?' 有紀錄':''}" data-a="hcDay:${a}" aria-pressed="${a===d}"><span>${a===now?'今':wdOf(a)}</span><b>${Number(a.slice(-2))}</b><i class="${has.has(a)?'noted':''}"></i></button>`
      })}</nav>
      <div class="hcToday">${rows.map(([k,v])=>h`<article data-kind="${k}">
        <button type="button" data-a="${recent?'go:health:'+k:'hcJournal:'+k}">${img(healthArt[k])}<span>${JOURNALS[k][0]}<b>${v}</b></span></button>
        ${k==='med'?ic('right'):icoBtn(recent?'log2:'+k:'hcLog:'+k,'plus',(recent?'新增':'補記')+JOURNALS[k][0])}
       </article>`)}
       ${!rows.length?h`<button class="hcPickStart" data-a="hcPins">${ic('plus')}選擇常用紀錄</button>`:''}
      </div>
    </section>`
 };
 ACTS.hcResetDay=()=>ACTS.hcDay(today());
 ACTS.hcDay=d=>{
   if(!BluuTravel.date(d)||d>today()||d<firstDay)return;
   selected=d===today()?'':d;
   const end=windowEnd();
   if(d===today()||d>end||d<addDay(end,-6))anchor=selected;
   if(Sheet.top()?.hcDate)Sheet.close();
   UI.render()
 };
 ACTS.hcSlide=n=>{
   if(![-1,1].includes(+n)||Sheet.top()||UI.tab!=='health'||UI.sub)return;
   const old=windowEnd(),now=today(),d=date(),next=addDay(old,7*n);
   const end=next>now?now:next<firstEnd?firstEnd:next;
   if(end===old)return;
   // Retain the selected column even when less than a full week is left.
   const days=BluuTravel.diff(d,old);
   anchor=end===now?'':end;
   ACTS.hcDay(addDay(end,-days));
   const b=$('.hcDays [data-a="hcSlide:'+n+'"]');
   if(b?.disabled)$('.hcStrip [aria-pressed=true]')?.focus({preventScroll:true})
 };
 ACTS.hcDate=()=>Sheet.open({title:'選擇日期',hcDate:true,protected:true,body:()=>h`<form id="hcWhen" data-s="hcWhen">
    <div class="brMonth"></div>
    ${field2('date','健康紀錄',date(),'date','required min="1900-01-01" max="'+today()+'"')}
    <div class="chips">${[0,1,7,30].map((n,i)=>chip('hcDay:'+addDay(today(),-n),['今天','昨天','一週前','30 天前'][i],addDay(today(),-n)===date()))}</div>
   </form>`,after:m=>BluuBreeze.month($('#hcWhen',m),{input:'date',scope:'常用紀錄',read:noted}),
    foot:()=>btn('sub:hcWhen','查看當日','wide')});
 ACTS.hcWhen=v=>ACTS.hcDay(v.date);
 ACTS.hcLog=k=>{if(valid(k)&&k!=='med')ACTS.log2(k,'',{d:date()})};
 ACTS.hcJournal=k=>{
   const kind=typeof k==='string'?k:'';
   if(kind&&!valid(kind))return;
   const d=date(),go=()=>BluuRecords.openDate(d,kind);
   if(kind&&Vault.locked(kind))return ACTS.pass('open',kind,go);
   go()
 };
 const pickGrid=selected=>h`<div class="hcPinState"><span>依選取順序排列</span><b aria-live="polite">${selected.length} / 6</b></div>
    <div class="hcPinSet">${Object.keys(JOURNALS).filter(valid).map(k=>{
      const i=selected.indexOf(k);
      return h`<button type="button" data-a="hcPin:${k}" aria-pressed="${i!==-1}" aria-label="${JOURNALS[k][0]}${i>=0?'，第 '+(i+1)+' 項':''}">
       ${img(healthArt[k])}${JOURNALS[k][0]}${i>=0?h`<i>${i+1}</i>`:''}
      </button>`
    })}</div>`;
 ACTS.hcPins=()=>{
    if(!Object.keys(JOURNALS).some(valid))return ACTS.modules();
    const draft=pins();
    Sheet.open({title:'常用健康紀錄',hcPins:draft,body:()=>pickGrid(draft),foot:()=>h`${btn('hcPin:default','恢復預設','s')}${btn('hcPinSave','套用')}`})
 };
 ACTS.hcPin=k=>{
   const draft=Sheet.top()?.hcPins;
   if(!draft)return;
   if(k==='default')draft.splice(0,draft.length,...defaults.filter(valid));
   else if(valid(k)){
     const i=draft.indexOf(k);
     if(i>=0)draft.splice(i,1);
     else if(draft.length<6)draft.push(k);
     else return toast('最多選擇 6 項')
   }
   Sheet.refresh()
 };
 ACTS.hcPinSave=()=>{
    const draft=Sheet.top()?.hcPins?.filter(valid);
    if(!draft?.length)return toast('請選擇至少 1 項');
    DB.setPref('healthPins',draft);Sheet.close();UI.render()
 };
 const quick=()=>h`<section class="hcQuick" aria-label="醫療聯絡簿">
    <button aria-label="醫療聯絡簿，查看院所與聯絡人" data-a="go:dossier:contact">
       ${toyImg('look_nurse','','brCarer',true)}<span>醫療聯絡簿<small>找院所和聯絡人</small></span>${ic('right')}</button>
    <button data-a="hfAid">${img('hf_call')}<span>就醫溝通<small>救護電話</small></span></button>
    <nav aria-label="查詢當地院所">${Object.entries(BluuClinicWorld.names).map(([k,n])=>h`<button type="button" aria-label="查詢${n}院所" data-a="hfDirectory:${k}">${n}</button>`)}</nav>
    </section>`;
 const page=()=>h`<div class="hcBoard">
    ${title2('HEALTH','健康中心',h`<div class="hcControls">${icoBtn('reminders','bell','生活提醒')}${icoBtn('modules','tune','管理工具')}</div>`)}
    <div class="hcColumns">
    ${todayStrip()}
    ${valid('visit')?quick():''}
    <section class="hcTools">
    ${head2('健康工具箱','go:health:stats','健康報告')}
    ${BluuHomeUI.tabs(groups.map(([k,n])=>[k,h`<span>${n}</span><span>${({clinic:'醫療',daily:'日常',calm:'身心'})[k]||n}</span>`]),group,'hcShow')}
    ${tools(group)}
    </section>
    <div class="hcBrief">${BluuModes.healthLink()}<button data-a="hcJournal">${ic('vBook')}當日日誌${ic('right')}</button></div>
    </div>
    <footer><button data-a="go:health:timeline">${ic('book')}健康日誌</button>
      <button data-a="deviceData" aria-label="匯入裝置紀錄">${ic('download')}匯入紀錄</button>
      <button data-a="go:apps">${ic('apps')}全部應用</button>
    </footer>
 </div>`;
 ACTS.hcShow=(k,el)=>{
    const box=$('#hcShortcuts');
    if(!box||!groups.some(g=>g[0]===k))return;
    group=k;
    for(const b of $$('.hcBoard .hmTabs button'))b.setAttribute('aria-pressed',b===el?'true':'false');
    el?.scrollIntoView?.({block:'nearest',inline:'nearest'});
    box.outerHTML=val(tools(k))
 };
 PAGES.health=page;
 return {page,areas}
})();

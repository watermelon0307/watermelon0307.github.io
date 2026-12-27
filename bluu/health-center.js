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
    return h`<div class="hcKit" id="hcShortcuts">${list.length?list.map(([k,n,a,pic,journal])=>h`<button type="button" data-a="${a}">
     ${img(pic)}<span>${n}${journal&&Vault.locked(journal)?ic('lock'):''}</span></button>`):h`<button type="button" class="hcMissing" data-a="modules">${ic('tune')}選擇要在這裡顯示的工具</button>`}</div>`
 };
 const todayStrip=()=>{
    const rows=Health.todayInfo();
    return !rows.length?'':h`${head2('今日健康','go:health:timeline','健康日誌')}
      <div class="hcToday">${rows.map(([k,v])=>h`<article data-kind="${k}">
        <button type="button" data-a="go:health:${k}">${img(healthArt[k])}<span>${JOURNALS[k][0]}<b>${v}</b></span></button>
        ${k==='med'?'':icoBtn('log2:'+k,'plus','新增'+JOURNALS[k][0])}
        </article>`)}</div>`
 };
 const quick=()=>h`<section class="hcQuick" aria-label="醫療聯絡簿">
    <button aria-label="醫療聯絡簿，查看院所與聯絡人" data-a="go:dossier:contact">
       ${img('hf_book')}<span>醫療聯絡簿<small>院所查詢與常用聯絡人</small></span>${ic('right')}</button>
    <button data-a="hfAid">${img('hf_call')}<span>就醫溝通<small>救護電話</small></span></button>
    <nav aria-label="查詢當地院所">${Object.entries(BluuClinicWorld.names).map(([k,n])=>h`<button type="button" aria-label="查詢${n}院所" data-a="hfDirectory:${k}">${n}</button>`)}</nav>
    </section>`;
 const page=()=>h`<div class="hcBoard">
    ${title2('HEALTH','健康中心',h`<div class="hcControls">${icoBtn('reminders','bell','生活提醒')}${icoBtn('modules','tune','管理工具')}</div>`)}
    <div class="hcTop">${Health.hidden('visit')?'':quick()}${BluuModes.healthLink()}</div>
    ${todayStrip()}
    ${head2('健康工具箱','go:health:stats','健康報告')}
    ${BluuHomeUI.tabs(groups.map(([k,n])=>[k,h`<span>${n}</span><span>${({clinic:'醫療',daily:'日常',calm:'身心'})[k]||n}</span>`]),group,'hcShow')}
    ${tools(group)}
    <footer>${jump('go:health:timeline','book','健康日誌')}${jump('deviceData','download','匯入裝置紀錄')}${jump('go:apps','apps','全部應用')}</footer>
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

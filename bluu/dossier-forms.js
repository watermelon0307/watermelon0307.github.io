'use strict';
(()=>{
 const D=BluuDossier,C=BluuCare,K=BluuKit,T=BluuTravel,H=BluuHome,U=BluuHomeUI,M=BluuHealthIndex;
 const {input,area,check,tag,attr,group,row,select,num,empty,quiet,form,link}=K;
 const {details,line,attempt,coins,money}=U;
 const {text,fmt,values,checkDate}=H;
 const {state,sections,days,view,route,action,read,byTags,visit,get,guard,done,add,open,record,item,when,banner,tab,emptyPanel,counts}=D;

 const kinds=C.options('visit');
 const labKinds=['報告','健檢','檢查'];
 const feeKinds=['門診','回診','檢查','手術','疫苗','健檢','費用','處方','收據'];
 const historyKinds=['病史','手術','過敏原','家族病史','復原'];
 const docKinds=['處方','檢查','報告','健檢','保險','理賠','收據','疫苗','手術'];
 const feeCats=['掛號','檢查','藥品','治療','住院','牙科','疫苗','其他'];
 const emergency=['緊急聯絡人','醫療卡','過敏原'];
 const checklist=['近期不舒服的情況與時間','用藥與過敏資訊','想詢問的問題','相關報告或文件','確認預約與交通安排'];
 const act=(n,label,i='plus')=>h`<button type="button" data-a="${n}" class="btn s sm">${ic(i)}${label}</button>`;
 const titleOf=k=>({
    '報告':'檢查或報告名稱','醫療聯絡簿':'聯絡名稱','過敏原':'已知過敏原','緊急聯絡人':'聯絡人姓名',
    '疫苗':'疫苗名稱（照接種紀錄填寫）','就醫問題':'想詢問的問題','看診準備':'這次想討論的事',
    '家族病史':'相關病史','病史':'健康狀況','醫療卡':'如何稱呼我','費用':'費用項目','收據':'收據名稱',
    '保險':'保險或方案名稱','理賠':'申請項目','處方':'處方名稱','預約':'預約項目'
 })[k]||'就醫項目或原因';
 const tests=x=>Array.isArray(x?.tests)?x.tests.filter(y=>y&&typeof y==='object'&&y.n&&y.value!=null):[];
 const testText=t=>text(t.n,[t.value,t.unit].filter(a=>a!==''&&a!=null).join(' '),t.ref?'原單範圍 '+t.ref:'');
 const labRow=(x={})=>h`<fieldset class="hfLabRow">
    <legend>檢驗項目</legend>
    ${input('labTitle','名稱',x.n,'text',{maxlength:120})}
    ${group(input('labValue','原單數值或文字',x.value,'text',{maxlength:96}),input('labUnit','單位',x.unit,'text',{maxlength:60}))}
    ${input('labRef','參考範圍（原單）',x.ref,'text',{maxlength:120})}
    ${act('hfDropTest','移除本行','trash')}</fieldset>`;
 const readTests=f=>{
    const a=[];
    for(const e of f.querySelectorAll('.hfLabRow')){
       const val=k=>values(e.querySelector('[name='+k+']').value,120);
       const t={n:val('labTitle'),value:val('labValue'),unit:val('labUnit'),ref:val('labRef')};
       if(!Object.values(t).some(Boolean))continue;
       if(!t.n||!t.value)throw Error('請補齊名稱和結果，或移除該行');
       a.push(t)
    }
    return a
 };
 ACTS.hfMoreTest=()=>{
   const e=$('#modal .hfLabRows');if(!e)return;
   if(e.children.length>=150)return toast('每張報告最多登記 150 個項目。');
   e.insertAdjacentHTML('beforeend',val(labRow()));e.lastElementChild.querySelector('input').focus();
 };
 ACTS.hfDropTest=b=>b.closest('.hfLabRow')?.remove();
 const labelList=[['country','國家或地區'],['confirmedOn','手動核對聯絡資料'],['website','院所網址'],['place','院所或單位'],['department','科別'],['doctor','醫師'],['phone','電話'],['address','地址'],['linkTo','關聯或來源'],['facility','機構代碼'],['relation','關係'],['status','進度'],['complaint','主訴與經過'],['question','想詢問醫師'],['answer','醫師說明或回覆'],['medNote','用藥資訊'],['doseLabel','劑次標示'],['lot','批號'],['reaction','反應紀錄'],['due','後續日期'],['help','協助需求'],['provider','承辦公司'],['claimRef','收據或理賠備註編號']];
 const directFields=[['medNote','用藥資訊'],['help','協助需求'],['reaction','反應紀錄'],['complaint','主訴與經過'],['answer','醫師說明或回覆'],['question','下次想問醫師的問題']];
 const paired=(x,allowed=null)=>labelList.filter(([k])=>x[k]&&(!allowed||allowed.includes(k)))
   .map(([k,n])=>[n,k==='country'?window.BluuClinicWorld.regionName(x[k]):x[k]]);
 const actual=x=>x.amount!==''&&x.amount!=null&&Number.isFinite(+x.amount)&&+x.amount>=0;
 const billed=x=>actual(x)&&!['待核對','僅存收據','不列入支出'].includes(x.status)&&!['預約','保險','理賠'].includes(x.tag);
 const amountText=x=>actual(x)?text(x.feeCat,money(Number(x.amount),x.cur||'TWD')):'';
 const extra=x=>text(window.BluuClinicWorld.recordRegion(x),x.place!==x.value?x.place:'',x.department,x.status,x.due?'後續 '+x.due:'',x.question,amountText(x));
 const customFields=(x,k)=>{
    const office=!['醫療卡','看診準備','緊急聯絡人','家族病史','過敏原','病史','理賠','保險'].includes(k)||x.place||x.address;
    const isContact=k==='醫療聯絡簿',isEmergency=k==='緊急聯絡人',isPrep=k==='看診準備';
    const medCard=k==='醫療卡',isAppt=k==='預約',isVacc=k==='疫苗',isLab=labKinds.includes(k),isReceipt=k==='收據',isClaim=k==='理賠';
    const status=k==='預約'?['預定','待確認','已結束','已取消']:k==='就醫問題'?['想詢問','已討論']:
      k==='理賠'?['整理資料','已送件','待補件','審核中','已核付','已入帳','已結束']:
      k==='收據'?['僅存收據','列入支出']:k==='保險'?['有效','待確認','已結束']:k==='費用'?['已支付','待核對']:null;
    const topic=k==='門診'||k==='回診'||isAppt||isPrep||k==='就醫問題';
    const placeholders={'醫療卡':'填寫希望在緊急時展示的名字','過敏原':'僅填寫已知資訊','回診':'例如　檢查後回診','門診':'例如　年度牙科檢查','預約':'例如　眼科回診'};
    const includeFee=feeKinds.includes(k)||actual(x);
    const first=k==='報告'||k==='健檢'||k==='檢查'?tests(x):[];
    return h`
      ${input('value',titleOf(k),x.value,'text',{ph:placeholders[k]||'',maxlength:200,req:true})}
      ${C.dt(x,{allowFuture:isAppt,dayLabel:isAppt?'預約日期':isVacc?'接種日期':k==='費用'?'付款日期':isLab?'檢查日期':'紀錄日期'})}
      ${status?select('status','狀態',K.uniq([...status,x.status]),x.status||status[0]):''}
      ${isEmergency||k==='家族病史'?input('relation','與我的關係',x.relation,'text',{ph:'可以只寫稱謂'}):''}
      ${isEmergency?input('phone','聯絡電話',x.phone,'tel',{req:true}):''}
      ${medCard?h`${area('help','需要的協助或重要醫療資訊',x.help,'例如　溝通方式或既有醫囑',1000,3)}
        ${area('medNote','目前用藥（自行核對後填寫）',x.medNote,'',1000,2)}
        ${quiet('手動填寫，展示時再勾選欄位')}`:''}
      ${isVacc?h`${group(input('doseLabel','劑次標示',x.doseLabel),input('lot','批號',x.lot))}
        ${quiet('請照接種紀錄填寫，向院方確認下次日期')}`:''}
      ${isClaim||k==='保險'?input('provider','承辦公司',x.provider):''}
      ${isClaim||isReceipt?input('claimRef','收據或案件代稱',x.claimRef,'text',{note:'可填自訂簡稱，避免輸入完整身分證號。'}):''}
      ${office?details('院所、地址與電話',h`
         ${select('country','國家或地區',[['','未指定'],...Object.values(window.BluuClinicWorld.names),'其他'],window.BluuClinicWorld.recordRegion(x))}
         ${act('hfPickPlace','查詢院所名冊','search')}
         ${input('place','院所或單位',x.place,'text',{maxlength:200})}
         ${group(input('department','科別',x.department),input('doctor','醫師',x.doctor))}
         ${input('phone','電話',x.phone,'tel')}
         ${input('address','地址',x.address,'text',{maxlength:280})}
         ${input('website','院所網址',x.website,'url',{ph:'https://',maxlength:280})}
         ${input('facility','機構代碼',x.facility)}
         ${isContact?h`${input('confirmedOn','親自核對日期（選填）',x.confirmedOn,'date',{max:today(),note:'已向院方或在官方網站核對後再填寫。'})}<input type="hidden" name="homeZone" value="${x.homeZone||''}">`:''}
         <input type="hidden" name="src" value="${x.src||''}">`,isContact||isAppt||!!x.place):''}
      ${isLab?h`<h3>原始檢驗結果</h3>
          <div class="hfLabRows">${first.length?first.map(labRow):labRow()}</div>
          ${row(act('hfMoreTest','再加一項'),act('hfPasteTests','貼上檢驗表','paper'))}
          ${quiet('保留原值和單位，檢驗方法可能不同')}`:''}
      ${isPrep?C.choices('ready','看診前確認',checklist,Array.isArray(x.ready)?x.ready:[]):''}
      ${topic&&k!=='就醫問題'||k==='復原'||x.complaint?area('complaint','主訴、時間與經過',x.complaint,'',1200,2):''}
      ${topic&&k!=='就醫問題'||x.question?area('question','想詢問醫師的問題',x.question,'可以一行寫一個問題',1200,3):''}
      ${topic&&!isAppt||x.answer?area('answer','看診說明與回覆',x.answer,'',1200,2):''}
      ${k==='過敏原'||isVacc||x.reaction?area('reaction','當時的反應與時間',x.reaction,'',1000,2):''}
      ${includeFee||isClaim?details(isClaim?'理賠金額':'費用與收據',h`
         ${!isClaim?select('feeCat','費用類別',feeCats,x.feeCat||(isVacc?'疫苗':isLab?'檢查':topic?'掛號':k==='處方'?'藥品':'其他')):''}
         ${group(num('amount',isClaim?'理賠金額':'實付金額',x.amount??'',{step:.01,req:k==='費用'}),select('cur','幣別',coins,x.cur||'TWD'))}
         ${quiet(isClaim?'只有「已入帳」會列在理賠收入。':isReceipt?'已登記費用請選「僅存收據」':'金額會計入醫療帳本，不用重複填寫')}`,actual(x)||isReceipt||k==='費用'||isClaim):''}
      ${!isAppt&&!medCard&&!isEmergency&&!isContact?input('due',isVacc?'後續接種或諮詢日期（選填）':isClaim?'追蹤日期（選填）':'後續日期（選填）',x.due,'date',{note:'儲存後可另設本機提醒。'}):''}
      ${C.free(x,isEmergency||medCard?'私人備註（緊急卡不會顯示）':'備註')}
    `
 };


 function validate(v,f,x){
    const k=v.tag;
    if(!k||!kinds.includes(k)&&k!==x.tag)throw Error('請選擇紀錄類別。');
    const result={...C.checkWhen(v,k==='預約'),tag:k,value:values(K.ensure(v.value,'請先填寫'+titleOf(k)+'。')),note:values(v.note,3000)};
    for(const [key] of labelList)if(Object.hasOwn(v,key))result[key]=values(v[key],directFields.some(([i])=>i===key)?1200:280);
    if(k==='緊急聯絡人')K.ensure(result.phone,'請填寫聯絡電話。');
    if(v.due){checkDate(v.due);if(v.due<v.d)throw Error('後續日期不能早於原紀錄日期。')}
    if(v.website&&!K.validLink(result.website))throw Error('網址請用 https:// 或留空');
    const world=window.BluuClinicWorld;
    if('src'in v)result.src=world.label(v.src)&&world.source[v.src]===world.country(result.country)?v.src:'';
    if(k==='醫療聯絡簿'){
       result.homeZone=world.country(result.country)==='CN'&&Object.hasOwn(window.BluuRegions.CN.counts,v.homeZone)?v.homeZone:'';
       if(result.confirmedOn){
          checkDate(result.confirmedOn);
          if(result.confirmedOn>today())throw Error('核對日期不可晚於今天。');
       }
    }
    if(labKinds.includes(k))result.tests=readTests(f);
    if(k==='看診準備')result.ready=C.ticks(f,'ready').filter(s=>checklist.includes(s));
    if(Object.hasOwn(v,'amount')){
       result.amount=v.amount===''?null:K.amount(v.amount);
       result.cur=coins.includes(v.cur)?v.cur:'TWD';result.feeCat=feeCats.includes(v.feeCat)?v.feeCat:'';
       if((k==='收據'&&v.status==='列入支出'||k==='理賠'&&v.status==='已入帳')&&result.amount==null)throw Error('請補上這筆金額。')
    }
    return result
 }
 const starter=k=>h`<input type="hidden" name="tag" value="${k}">`;
 function edit(id='',preset={}){
    if(!preset||typeof preset!=='object'||preset instanceof Element)preset={};
    if(!id&&!preset.tag)return choose(preset);
    const x=id?get(id):preset;if(id&&!x)return guard(()=>get(id)?edit(id):toast('這筆資料已經變動。'));
    const k=x.tag||'門診';
    return C.pageForm('visit',id,preset,{n:k,body:r=>h`${starter(k)}${customFields(r,k)}`,read:validate,
     afterSave:r=>{if(k==='預約'||UI.sub==='calendar')state.month=r.d;
       if(k==='醫療聯絡簿'||k==='緊急聯絡人'){state.region='';state.contacts=''}
       if(labKinds.includes(k)&&tests(r).length){state.b=state.a!==r.id?state.a:state.b;state.a=r.id}
       state.reveal=24;state.year=state.expense='';if(UI.sub==='year')state.group=''
     }})
 }
 const categories=[
    ['看診與安排',['預約','門診','回診','就醫問題','看診準備','復原']],
    ['檢驗與醫療文件',['報告','檢查','健檢','疫苗','手術','處方']],
    ['病史與聯絡方式',['病史','家族病史','過敏原','緊急聯絡人','醫療卡','醫療聯絡簿']],
    ['收據與保險',['費用','收據','保險','理賠']]
 ];
 function choose(preset={}){
    return guard(()=>Sheet.open({title:'新增就醫檔案',protected:true,seed:preset,
       body:()=>h`${categories.map(([n,a])=>h`<h3>${n}</h3><nav class="hfTypes">${a.map(k=>h`<button data-a="hfNew:${k}">${img(D.pic(k))}${k}</button>`)}</nav>`)}
         ${jump('hfImport','scan','從文件讀取文字','只用選取的欄位開啟草稿')}`}))
 }
 ACTS.hfNew=k=>guard(()=>{
    if(!kinds.includes(k))return;
    const seed=Sheet.top()?.seed||{};
    const d=T.date(seed.d)?seed.d:UI.tab==='dossier'&&UI.sub==='calendar'?state.month:'';
    edit('',{...seed,tag:k,d:d&&(d<=today()||k==='預約')?d:today()})
 });
 ACTS.hfAdd=()=>choose();
 ACTS.hfItem=id=>guard(()=>{
    const x=get(id);if(!x)return toast('找不到這一筆紀錄。');
    const files=CareFiles.init('visit',x);
    const appt=x.tag==='預約',due=appt?x.d:x.due;
    const related=['醫療聯絡簿','回診','門診','預約','檢查','健檢','疫苗'].includes(x.tag);
    const o={title:x.tag,protected:true,localFiles:files,body:()=>h`
       <div class="hfItemHead">${img(D.pic(x.tag))}<div><small>${when(x)}</small><h2>${x.value||x.tag}</h2></div></div>
       <dl class="hfEntry">${paired(x).map(([n,y])=>line(n,y))}
        ${line(x.tag==='理賠'?'理賠金額':'費用',amountText(x))}
        ${line('已確認',Array.isArray(x.ready)?x.ready.join('、'):'')}
        ${line('備註',x.note)}</dl>
       ${tests(x).length?h`${D.labDisplay(x)}${row(btn('hfCompare:'+id,'比較另一份檢驗','s sm','compare'))}`:''}
       ${x.address&&x.place?btn('hfAddress:'+id,'出示院所地址卡','sm s','eye'):''}
       ${M.contactTools(x)}
       ${M.institution(x)}${x.website?link(x.website,'開啟院所網站'):''}
       ${files.queue.length?h`<h3>附件</h3>${files.queue.map(({file},i)=>jump('showAttachment:'+i,file.type?.startsWith('audio/')?'voice':'paper',file.name,Math.ceil(file.size/1024)+' KB'))}`:''}
       ${due&&due>=today()&&!['已取消','已結束'].includes(x.status)?h`${jump('hfRemind:'+id,'time','建立本機提醒',due+' · 只有儲存提醒後才會通知')}
          ${quiet('改期或取消時，請一併調整提醒')}`:''}
       ${related?row(btn('hfSeed:'+id+':'+(appt?'門診':'預約'),appt?'記錄這次看診':'建立預約','s sm','cal'),x.tag!=='醫療聯絡簿'?btn('hfSeed:'+id+':醫療聯絡簿','存到聯絡簿','s sm','book'):''):''}
       ${BluuVaultUI.shortcut('visit',x)}
       ${['費用','理賠','收據','保險'].includes(x.tag)?jump(route('money'),'wallet','查看醫療帳本'):''}`,
       foot:()=>h`${btn('hfSingle:'+id,'選擇匯出','s','download')}${btn('log2:visit:'+id,'編輯','wide','edit')}`,
       onClose:()=>CareFiles.close(files)};
    Sheet.open(o)
 });
 ACTS.hfRemind=id=>guard(()=>{
    const x=get(id);if(!x)return;
    const appt=x.tag==='預約',d=appt?x.d:x.due;
    if(!T.date(d)||d<today())return;
    ACTS.remindNew('visit');
    const fields=$('#remForm')?.elements;if(!fields)return;
    fields.namedItem('name').value='查看就醫安排';fields.time.value=appt?x.t:'09:00';fields.date.value=d;
    Sheet.top().protected=true;
 });
 ACTS.hfSeed=(id,k)=>guard(()=>{
    const x=get(id);if(!x||!['醫療聯絡簿','預約','門診'].includes(k))return;
    const {place,address,doctor,department,phone,src,facility,country,website}=x;
    edit('',{tag:k,place,address,doctor,department,phone,src,facility,country,website,value:k==='醫療聯絡簿'?place||doctor||'':k==='門診'?x.value:'',question:k==='門診'?x.question:''})
 });
 C.register('visit',{handles:()=>true,edit});
 Object.assign(D,{labelList,choose,edit,extra,paired,kinds,labKinds,emergency,historyKinds,docKinds,checklist,feeCats,feeKinds,billed,actual,amountText,testText,tests,labRow,readTests,act,categories,titleOf})
})();

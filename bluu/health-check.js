'use strict';
/* Only explicit selection can create a draft. A package lookup cannot
   edit a schedule, use a dose, change inventory or save a medical note. */
(()=>{
 const M=BluuHealthIndex,K=BluuKit,H=BluuHome,U=BluuHomeUI;
 const {input,area,check,tag,attr,group,row,select,empty,quiet,form,link}=K;
 const {details,line}=U;
 const {text,fmt,values}=H;
 const statement=d=>h`<div class="hfNotice">
    <details class="briefGuide"><summary>完整出處與授權</summary>
    <span>${d.author}</span><p>${d.notice}</p></details>
    ${link(d.url,'查閱原始資料')} ${link(d.license,'政府資料開放授權條款')}</div>`;
 const credit=m=>h`<p class="hfCredit">${m.author} · <button type="button" data-a="hfNotice:${m===M.sites?'places':'labels'}">授權與版本</button></p>`;
 const who='https://info.nhi.gov.tw/INAE1000/INAE1000S01?formType=2';
 const fd='https://info.fda.gov.tw/MLMS/H0001.aspx';
 ACTS.hfNotice=k=>Sheet.open({title:'來源與版本',body:()=>k==='places'?h`
    ${statement(M.sites)}
    ${quiet('收錄 '+fmt(M.sites.count)+' 筆院所資料')}
    ${quiet('請另查特約狀態，向院方確認門診') }
    ${link(who,'健保署 · 特約醫事機構查詢')}`:h`
    ${statement(M.packs)}
    ${quiet('收錄 '+fmt(M.packs.count)+' 筆藥品標示')}
    ${quiet('藥證期限與手上藥品的效期不同')}
    ${quiet('掃碼只查本機登記的包裝號碼')}
    ${link(fd,'食藥署 · 藥品許可證查詢')}`});
 const boot=(m,n,cb)=>{
    const task={title:n,protected:true,body:()=>quiet('正在本機開啟資料…','book')};
    Sheet.open(task);
    setTimeout(async()=>{
       if(Sheet.top()!==task)return;
       try{
         if(m===M.names)await window.BluuPacks?.load('labels');
         if(Sheet.top()!==task)return;
         m();Sheet.close();cb()
       }
       catch{if(Sheet.top()===task){Sheet.close();toast('名錄未載入，可手動登記')}}
    },54)
 };
 function placePicker(){
    const f=$('#modal form');if(!f)return;
    M.directory(data=>{
       if(!f.isConnected)return;
       const apply=()=>{
          if(!f.isConnected)return;
          for(const [k,v] of Object.entries(data))if(f.elements[k])f.elements[k].value=v;
          if(f.elements.confirmedOn)f.elements.confirmedOn.value='';
          if(f.elements.value&&!f.elements.value.value&&f.elements.tag?.value==='醫療聯絡簿')f.elements.value.value=data.place;
          f.elements.place?.focus()
       };
       if(['place','address','phone','website','facility'].some(k=>f.elements[k]?.value))ask2('用名冊資料更新院所欄位？','將替換草稿的院所資料，尚未儲存','帶入',apply);
       else apply()
    },f.elements.country?.value)
 }
 ACTS.hfPickPlace=placePicker;
 M.credit=credit;


 function verify(x){
   form('核對藥袋標示',()=>h`<div class="hfItemHead">${img('s_report')}<div><small>${x.code}</small><h2>${x.n}</h2></div></div>
     <dl>${line('英文標示',x.en)}${line('劑型',x.form)}${line('申請商',x.maker)}</dl>
     ${credit(M.packs)}
     ${quiet('請核對品名、規格與藥證，疑問請教藥師','pill')}
     ${link(fd,'向食藥署核對')}
     ${check('confirm','我已核對手邊的藥袋或外包裝，資料相符')}`,v=>{
     if(!v.confirm)throw Error('尚未核對相符，請返回或先向藥師確認。');
     Sheet.closeAll(true);
     ACTS.medItem('',{name:x.n,permit:x.code,form:x.form,src:'tfda26'})
   },{protected:true,button:'帶入登記草稿',icon:'paper'})
 }
 ACTS.hfMatchDrug=i=>{const x=M.names()[+i];if(x)verify(x)};
 function listOf(arr){
    if(!arr.length)return h`${quiet('找不到完整標示，請向藥師核對') }${btn('medItem','自行登記','s sm','plus')}`;
    if(arr.length>20)return quiet('超過 20 筆，請補全品名或藥證號');
    return h`<div class="hfMatches">${arr.map(x=>jump('hfMatchDrug:'+x.i,'pill',x.n,text(x.code,x.form,x.maker)))}</div>`
 }
 function drugSearch(){
    boot(M.names,'核對藥袋',()=>{
      form('核對藥袋',()=>h`
         ${input('q','完整品名或許可證字號','','search',{maxlength:180,req:true})}
         ${row(btn('hfReadDrug','讀取藥袋文字','sm s','scan'),btn('hfDrugCode','對照本機條碼','sm s','hmTag'))}
         ${quiet('請抄寫至少三字，並逐字核對結果')}
         ${credit(M.packs)}
         <div id="hfDrugRows" role="status"></div>`,v=>{
           const s=values(v.q);
           if(M.key(s).length<3||/^\d+$/.test(s))throw Error('請輸入品名或包含前綴字樣的許可證字號。');
           const box=$('#hfDrugRows');
           box.innerHTML=val(listOf(M.match(s)));box.scrollIntoView({block:'nearest'})
         },{protected:true,button:'在本機核對',icon:'search'})
    })
 }
 ACTS.hfDrug=drugSearch;
 ACTS.hfReadDrug=()=>BluuReader.pickText(s=>boot(M.names,'核對標示',()=>{
    const list=M.scan(s);
    Sheet.open({title:'請逐筆核對藥袋',protected:true,body:()=>h`
       ${quiet('只比對完整品名或藥證號，請核對規格')}
       ${details('我核對過的原文',h`<p class="skPara">${s}</p>`)}
       ${listOf(list)}
       ${credit(M.packs)}`})
 }),{title:'讀取藥袋或外盒標示',limit:3500,button:'對照包裝'})
 const wrapCode=s=>String(s||'').normalize('NFKC').trim().replace(/\s+/g,'');
 const codeOK=s=>/^[\dA-Z._-]{4,80}$/i.test(wrapCode(s));
 function checkCode(s){
    const code=wrapCode(s);if(!codeOK(code))return;
    const list=Pharmacy.list().filter(v=>wrapCode(v.barcode)===code);
    Sheet.open({title:'對照已登記的條碼',protected:true,body:()=>h`
       ${quiet('掃描號碼　'+code,'scan')}
       ${list.length?h`${list.map(x=>jump('medItem:'+x.id,'pill',x.name,text(x.permit,x.place)))}
         ${quiet('同碼可能不同批，請核對名稱、規格及效期')}`:
          quiet('查無條碼，可建立草稿並手填品名')}
       ${quiet('掃碼不會新增、扣庫存或確認服藥','info')}`,
       foot:()=>btn('hfItemCode','以此號碼開新草稿','wide','plus'),
       manual:()=>ACTS.medItem('',{barcode:code})})
 }
 ACTS.hfDrugCode=()=>BluuCodes.scan(checkCode,{barcode:true,label:'對照本機已登記的條碼',test:codeOK});
 ACTS.hfItemCode=()=>Sheet.top()?.manual?.();
 ACTS.hfScanDrug=()=>{
    const field=$('#drugForm [name=barcode]');if(!field)return;
    BluuCodes.scan(s=>{
       const set=()=>{
          if(field.isConnected){
            field.value=wrapCode(s);field.focus();toast('已放入草稿，請核對包裝。')
          }
       };
       if(field.value&&field.value!==wrapCode(s))ask2('要更換這筆草稿的號碼？','新號碼　'+wrapCode(s),'更換',set);
       else set()
    },{barcode:true,label:'掃描藥袋條碼',test:codeOK})
 };
 M.checkCode=checkCode;M.codeOK=codeOK;
 M.shelf=()=>h`<div class="hfActions">${row(btn('hfDrug','藥袋核對','s sm','search'),btn('hfReadDrug','讀文字','s sm','paper'),btn('hfDrugCode','對條碼','s sm','scan'))}</div>`;
 M.drugFields=(x,linked)=>h`
   ${group(input('permit','許可證字號',x.permit,'text',{maxlength:90,readonly:linked&&!!x.permit}),input('form','劑型',x.form,'text',{maxlength:54,readonly:linked&&!!x.form}))}
   ${input('pkg','規格（照包裝填寫）',x.pkg,'text',{maxlength:120,readonly:linked&&!!x.pkg})}
   ${input('open','實際開封日',x.open,'date',{max:today()})}
   ${x.src==='tfda26'?h`<input type="hidden" name="src" value="tfda26">${credit(M.packs)}`:''}
   ${x.id?BluuVaultUI.shortcut('med',x,'處方與包裝附件'):''}`;
 BluuApps.add('packCheck','藥袋核對','pill','hfDrug',3,'院所藥袋、包裝原名與許可證字號','s_report','藥袋')
})();

'use strict';
(()=>{
 const D=BluuDossier,C=BluuCare,K=BluuKit,T=BluuTravel,H=BluuHome,U=BluuHomeUI,M=BluuHealthIndex;
 const {input,area,check,tag,attr,group,row,select,num,empty,quiet,form,link}=K;
 const {details,line,attempt,coins,money}=U;
 const {text,fmt,values,checkDate}=H;
 const {state,sections,days,view,route,action,read,byTags,visit,get,guard,done,add,open,record,item,when,banner,tab,emptyPanel,counts}=D;

 const selectable=['visit','symptom','med','vital','period','sleep','skin','gut','eyes','oral','water','mood','journal','habit','relax','dream'];
 const options=[['detailed','院所、科別與醫師'],['personal','稱呼、電話、地址與關係'],['topic','主訴、問題、反應與醫師說明'],['tests','檢驗項目、結果與原單範圍'],['amount','費用和理賠資訊'],['note','私人備註'],['other','其他日誌的詳細紀錄']];
 const fields={
    detailed:['country','website','place','department','doctor','facility'],personal:['relation','phone','address'],
    topic:['complaint','question','answer','help','medNote','reaction','lot','doseLabel'],
    amount:['provider','claimRef']
 };
 const defaults=[['pdf','列印或另存 PDF'],['txt','純文字'],['csv','CSV 試算表'],['html','離線 HTML']];
 const entry=(x,v)=>{
    const archive=x.kind==='visit',list=[];
    if(archive){
      const allowed=['status','due',...Object.entries(fields).flatMap(([key,n])=>v[key]?n:[])];
      for(const [k,n] of D.labelList)if(allowed.includes(k)&&x[k])list.push(n+'　'+x[k]);
      if(v.tests)list.push(...D.tests(x).map(D.testText));
      if(v.amount&&D.actual(x))list.push((x.tag==='理賠'?'理賠':'金額')+'　'+D.amountText(x))
    }else if(v.other&&CareViews.extra(x))list.push(CareViews.extra(x));
    if(v.note&&x.note)list.push('備註　'+x.note);
    return {title:Health.label(x),stamp:when(x),text:list.join('\n')}
 };
 function preview(picked,v){
    const list=picked.map(x=>({x,...entry(x,v)})),first=list[list.length-1].x.d,last=list[0].x.d;
    const dateText=first===last?first:first+' – '+last;
    return {doc:{title:'我的就醫摘要',series:'BLUU HEALTH　/　PERSONAL NOTES',
      sub:dateText+'　·　'+list.length+' 筆自填紀錄。內容依所選範圍整理，可能不完整，請對照原始文件。',
      sections:counts(list,r=>r.x.kind).map(([k,rows])=>({title:JOURNALS[k][0],rows:rows.map(({x,...r})=>r)}))},
      csv:[['日期','時間','日誌','內容','所選補充欄位'],...list.map(({x,title,text})=>[x.d,x.t,JOURNALS[x.kind][0],title,text])]}
 }
 const showDraft=(a,v)=>{
    const {doc,csv}=preview(a,v);
    form('核對匯出內容',()=>h`
      ${quiet(doc.sub,'paper')}
      ${doc.sections.map(s=>details(s.title+'　'+s.rows.length+' 筆',h`<div class="hfSummary">${s.rows.map(r=>h`<article>
         <small>${r.stamp}</small><b>${r.title}</b>${r.text?h`<p>${r.text}</p>`:''}</article>`)}</div>`,a.length<12))}
      ${select('fmt','輸出格式',defaults,'pdf')}
      ${check('ok','我已核對展示的紀錄。下載或列印的副本不受 App 密碼保護。')}`,
      async(v,f,o)=>{
        if(!C.active(o,a[0].kind))return;
        if(!v.ok)throw Error('請先確認匯出範圍。');
        if(!defaults.some(([k])=>k===v.fmt)||a.some(x=>Vault.locked(x.kind)||C.find(x.kind,x.id)!==x))throw Error('紀錄已變更，請重新選取。');
        const filename='BLUU-records-'+today();
        if(v.fmt==='csv'){K.saveCSV(filename,csv);Sheet.close();toast('已建立 CSV');return}
        return BluuPages.preview(doc,v.fmt,filename,o,{protected:true})
      },{button:'輸出所選內容',icon:'download',protected:true})
 };
 const choose=(list,v)=>{
    if(!list.length)throw Error('這個範圍沒有相符的紀錄。');
    if(list.length>500)throw Error('超過 500 筆，請縮小日期範圍或取消部分分類。');
    form('挑選要匯出的紀錄',()=>h`
      ${quiet('每筆都會包含日期、時間、類別與標題。請先排除不想分享的資料，下一步還可以查看完整內容。')}
      ${row(D.act('hfToggle:1','全選','check'),D.act('hfToggle:0','全部取消','x'))}
      <div class="hfChecks">${list.map((x,i)=>check('include',text(x.d,JOURNALS[x.kind][0],Health.label(x)),true,String(i)))}</div>`,(data,f)=>{
         const a=C.ticks(f,'include').map(i=>list[+i]).filter(Boolean);
         if(!a.length)throw Error('請至少選擇一筆。');
         showDraft(a,v)
      },{button:'查看完整摘要',icon:'eye',protected:true})
 };
 ACTS.hfToggle=n=>{for(const e of $$('#modal .hfChecks input[name=include]'))e.checked=+n===1};
 function selectScope({ids=[],kind=''}={}){
   const single=ids.length>0;
   const sources=selectable.filter(k=>(k==='visit'||D.canShow(k))&&read(k).length);
   const a=(single?ids.map(get).filter(Boolean):kind?byTags(kind):read('visit')).sort(D.desc);
   if((single||kind)&&!a.length||!sources.length)return toast('尚無可匯出的紀錄。');
   const from=kind?a.at(-1)?.d:T.shift(today(),-29),to=kind?a[0]?.d:today();
   form('整理就醫摘要',()=>h`
     ${single?visit(a):h`
       ${group(input('from','起始日期',from,'date',{req:true}),input('to','結束日期',to,'date',{req:true}))}
       ${kind?quiet('只選取類別「'+kind+'」'):h`
         ${C.choices('source','要納入的日誌',sources.map(k=>[k,JOURNALS[k][0]]),['visit'])}
         ${details('選擇就醫檔案類別',h`${C.choices('types','不勾選時包含全部類別',D.kinds)}`)}
         ${quiet('未列出已隱藏、上鎖或沒有紀錄的其他日誌。')}`}`}
     <h3>附加內容</h3>
     ${options.map(([k,n])=>check(k,n,k==='tests'&&(single||kind==='報告')))}
     ${quiet('不匯出任何附件、密碼或保險庫文件。請檢查標題本身是否含有私人資訊。','lock')}`,(v,f)=>{
      if(single)return showDraft(a,v);
      if(checkDate(v.from,true)>checkDate(v.to,true))throw Error('請核對日期順序。');
      const kinds=kind?['visit']:C.ticks(f,'source').filter(k=>sources.includes(k));
      if(!kinds.length)throw Error('至少選擇一種日誌。');
      const types=kind?[kind]:C.ticks(f,'types');
      const base=kinds.flatMap(k=>read(k)).filter(x=>x.d>=v.from&&x.d<=v.to&&(x.kind!=='visit'||!types.length||types.includes(x.tag))).sort(D.desc);
      choose(base,v)
    },{button:single?'預覽內容':'逐筆選擇',protected:true,icon:'right'})
 }
 // Share the field selection and final preview with each protected journal.
 D.subset=(k,rows)=>{
    if(!selectable.includes(k)||k==='visit'||Vault.locked(k)||!rows.length||rows.some(x=>x.kind!==k||C.find(k,x.id)!==x))return;
    form('整理'+JOURNALS[k][0]+'摘要',()=>h`
       ${quiet('這次選取 '+rows.length+' 筆，包含日期、時間、類別和原始內容。下一步還能移除個別紀錄。檔案不包含附件。')}
       ${check('other','加入日誌補充欄位',false)}
       ${check('note','加入私人備註',false)}`,(v,f,o)=>{
          if(C.active(o,k))choose(rows.slice().sort(D.desc),v)
       },{button:'逐筆選擇',icon:'right',protected:true})
 };
 ACTS.hfSingle=id=>guard(()=>selectScope({ids:[id]}));
 ACTS.hfKind=kind=>guard(()=>selectScope({kind}));
 ACTS.hfLabOut=()=>guard(()=>selectScope({ids:K.uniq([state.a,state.b])}));
 ACTS.hfExport=()=>guard(()=>selectScope());
 BluuApps.add('dossier','健康檔案','careCase',route(''),3,'個人健康履歷、疫苗、院所、就醫、文件與緊急醫療卡','hf_file','檔案');
 BluuApps.add('dossierClinic','醫療聯絡簿','book',route('contact'),3,'台灣、韓國、美國、日本、中國大陸醫院、診所與聯絡電話','hf_book','聯絡簿');
 BluuApps.add('dossierBill','醫療帳本','wallet',route('money'),3,'醫療費用、收據、保險與理賠','hf_purse','醫療費');
 BluuApps.add('dossierLab','檢驗比較','compare',route('lab'),3,'檢驗報告與檢驗數據庫','hf_tubes','檢驗');
 BluuApps.add('dossierEmergency','緊急醫療卡','safePin',route('card'),3,'緊急聯絡人、過敏資訊與就醫需求','hf_card','緊急卡');
 C.links.push({k:'visit',a:route(''),pic:'hf_file',n:'健康檔案',desc:'就醫、檢驗與緊急卡'});
 Object.assign(D,{selectScope,preview})
})();

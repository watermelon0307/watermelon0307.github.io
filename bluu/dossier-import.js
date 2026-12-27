'use strict';
(()=>{
 const D=BluuDossier,C=BluuCare,K=BluuKit,T=BluuTravel,H=BluuHome,U=BluuHomeUI,M=BluuHealthIndex;
 const {input,area,check,tag,attr,group,row,select,num,empty,quiet,form,link}=K;
 const {details,line,attempt,coins,money}=U;
 const {text,fmt,values,checkDate}=H;
 const {state,sections,days,view,route,action,read,byTags,visit,get,guard,done,add,open,record,item,when,banner,tab,emptyPanel,counts}=D;

 const clean=s=>String(s||'').normalize('NFKC').replace(/[ \u00a0]+/g,' ');
 const candidate=s=>{
    const raw=clean(s);
    const kind=( [
       ['理賠',/理賠|賠案|理赔|保険金請求|보험금 청구|insurance claim/],['收據',/收據|收据|實付|实付|繳納金額|自付合計|영수증|수납금액|납부금액|領収書|領収証|領収金額|invoice|receipt/i],['疫苗',/疫苗接種|疫苗接种|預防接種|予防接種|예방접종|vaccination/i],
       ['處方',/處方箋|处方笺|処方箋|처방전|prescription/i],['預約',/預約單|回診時間|掛號時間|預約時間|予約票|予約日時|预约时间|진료예약|진료 예약|appointment time/i],['健檢',/健康檢查|健康檢測|健檢報告|健康診断|健康检查|건강검진/],
       ['報告',/檢驗|檢查單|範圍|參考值|reference range/i]
    ].find(([,p])=>p.test(raw))||['報告'])[0];
    const dates=H.dateDraft(raw.replace(/(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일/g,'$1年$2月$3日'));
    const places=K.uniq(raw.split('\n').map(x=>x.trim().match(/^(?:院所|院所名稱|機構|機構名稱|就醫地點|醫療機構|병원명|의료기관명|医療機関名|Hospital Name|Facility)?[ :]*([^:\d,，\t]{2,44}(?:診所|醫院|衛生所|醫學中心|醫療中心|健康中心|医院|诊所|病院|診療所|クリニック|병원|의원|보건소|Hospital|Clinic|Medical Center|Medical Centre|Health Center))\s*$/i)?.[1]));
    // A printed total is a suggestion only. Reject ambiguous currency and thousands separators.
    const fees=[];
    for(const line of raw.split(/\n/)){
       const m=line.match(/^\s*(?:實收金額|應繳總額|實繳|實付(?:金額)?|自付合計|實收|收費總額|總計|合計|繳納金額|amount paid|total|实付金额|合计|实收|缴纳金额|領収金額|ご請求額|合計金額|お支払額|수납금액|납부금액|합계|본인부담금)[ :\t]+(NT\$|TWD|CNY|RMB|HK\$|US\$|USD|JPY|KRW|₩|¥|新臺幣|新台幣|\$)?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d\d?))?\s*(元|圓|円|원)?\s*$/i);
       if(!m)continue;
       const n=Number(m[2].replace(/,/g,'')+'.'+(m[3]||'00')),code=m[1]?.toUpperCase()||'';
       const cur=({'NT$':'TWD','新臺幣':'TWD','新台幣':'TWD','RMB':'CNY','US$':'USD','HK$':'HKD','₩':'KRW'})[code]||(coins.includes(code)?code:'');
       const tail=({円:'JPY',원:'KRW'})[m[4]]||'';
       if(n<=1e9&&!(tail&&cur&&cur!==tail))fees.push({amount:n,cur:cur||tail,line:values(line)})
       if(fees.length>=24)break
    }
    return {kind,places:places.slice(0,12),dates,fees,table:D.testTable(s)}
 };
 const scanChoices=()=>{
    const form=$('#modal form.hfImport');if(!form)return;
    const k=form.elements.tag.value;
    for(const el of form.querySelectorAll('fieldset[data-allow]')){
        const enabled=el.dataset.allow.split(' ').includes(k);
        el.hidden=el.disabled=!enabled
    }
 };
 ACTS.hfReviewType=scanChoices;
 function review(s){
    if(Vault.locked('visit'))return;
    const {kind,dates,places,fees,table}=candidate(s);
    const pick=[['','自行填寫'],...places];
    const amount=fees.map(({line},i)=>[String(i),line]);
    const formBody=()=>h`
      ${quiet('下列分類與欄位是依文字整理的建議。核對原件，移除不需要的私人資訊。','scan')}
      ${details('核對過的原文',h`<pre class="hfProof">${s}</pre>`)}
      ${select('tag','文件類別',D.kinds,kind,'hfReviewType')}
      ${input('value','這筆紀錄的名稱','','text',{maxlength:200,ph:'可以到下一步再填寫'})}
      ${select('date','原單日期',[['','自行填寫'],...dates.map(({text,format,context})=>[text,[text,format,context].filter(Boolean).join(' · ')])],'')}
      ${places.length?h`<fieldset class="hfCluster" data-allow="${[...days,'醫療聯絡簿','收據','費用'].join(' ')}">${select('place','院所或單位',pick,'')}</fieldset>`:''}
      ${fees.length?h`<fieldset class="hfCluster" data-allow="${[...D.feeKinds,'理賠'].join(' ')}">
         ${select('fee','帳面金額',[['','不帶入金額'],...amount],'')}
         ${select('currency','核對幣別',[['','請指定幣別'],...coins],'')}
         ${quiet('請確認實付金額和幣別，勿將應繳或保險給付當成實付。')}</fieldset>`:''}
      ${table.data.length?h`<fieldset class="hfCluster" data-allow="${D.labKinds.join(' ')}">${D.chooseTests(table)}</fieldset>`:''}
      ${check('keep','將文字加入私人備註（至多 3,000 字，預設關閉）')}
      ${check('sure','已核對原件與要帶入的欄位。')}
      ${quiet('這一步只會建立草稿。不會加入原始文件、通知、用藥安排或庫存。')}`;
    form('整理文件草稿',formBody,(v,f,o)=>{
      if(!C.active(o,'visit'))return;
      if(!v.sure)throw Error('先核對原件並勾選確認。');
      const draft={tag:v.tag,value:values(v.value)};
      if(v.date&&v.date>today()&&v.tag!=='預約')throw Error('紀錄日期請選已經發生的日期，未來日期可用預約。');
      if(v.date)draft.d=checkDate(v.date);
      if(v.place)draft.place=values(v.place);
      if(v.keep&&s.length>3000)throw Error('原文超過 3,000 字，請回上一步精簡，或取消加入備註。');
      if(v.keep)draft.note=s;
      if(v.fee){
         const m=fees[+v.fee];if(!m||!coins.includes(v.currency))throw Error('請確認金額與幣別。');
         if(m.cur&&m.cur!==v.currency)throw Error('所選幣別與文字不同。請再核對或改為手動填入。');
         draft.amount=m.amount;draft.cur=v.currency
      }
      if(D.labKinds.includes(v.tag))draft.tests=D.chosen(f,table.data);
      D.edit('',draft)
    },{icon:'right',button:'帶入草稿',protected:true,after:f=>{f.autocomplete='off';f.classList.add('hfImport');scanChoices()}})
 }
 ACTS.hfImport=()=>guard(()=>BluuReader.pickText(review,{title:'讀取醫療單據',limit:24000,button:'整理可選欄位'}));
 Object.assign(D,{candidate,review})
})();

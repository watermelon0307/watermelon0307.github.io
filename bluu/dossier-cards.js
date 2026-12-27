'use strict';
(()=>{
 const D=BluuDossier,C=BluuCare,K=BluuKit,T=BluuTravel,H=BluuHome,U=BluuHomeUI,M=BluuHealthIndex;
 const {input,area,check,tag,attr,group,row,select,num,empty,quiet,form,link}=K;
 const {details,line,attempt,coins,money}=U;
 const {text,fmt,values,checkDate}=H;
 const {state,sections,days,view,route,action,read,byTags,visit,get,guard,done,add,open,record,item,when,banner,tab,emptyPanel,counts}=D;

 const {actual,billed,amountText,feeCats}=D;
 const symbols=[['醫療卡','稱呼與照護'],['過敏原','已知過敏原'],['緊急聯絡人','緊急聯絡人']];
 const partsOf=x=>{
   switch(x.tag){
     case '醫療卡':return [['稱呼',x.value],['重要資訊',x.help],['用藥資訊',x.medNote]];
     case '過敏原':return [['已知過敏原',text(x.value,x.reaction)]];
     case '緊急聯絡人':return [['緊急聯絡人',text(x.value,x.relation,x.phone)]];
     default:return []
   }
 };
 const shareList=()=>symbols.flatMap(([k])=>byTags(k).flatMap(x=>partsOf(x).filter(([,n])=>n).map(a=>({x,a}))));
 const cardTime=[[30,'30 秒'],[60,'1 分鐘'],[180,'3 分鐘'],[300,'5 分鐘']];
 view.card=()=>{
   const a=shareList();
   return h`<div class="hfCols"><div>
       <article class="hfEmergency">
        <header><span>BLUU　/　MEDICAL ID</span>${ic('careCase')}</header>
        <h2>我的緊急醫療卡</h2>
        <p>${a.length?'選取本次想展示的內容，時間到會自動收起。':'先選擇一種資訊，自行登記想要展示的內容。'}</p>
        ${a.length?btn('hfShowCard','選擇展示內容','sm','eye'):add('醫療卡','填寫我的資料','sm')}
        <footer>OFFLINE　·　僅限本機</footer>
       </article>
       ${quiet('這是自填的醫療資訊，不會自動加入用藥庫、備註或附件。未填的欄位表示沒有提供資料。')}
       ${quiet('展示時請自己握著裝置。展示後請確認已收起頁面。應用程式無法阻止他人截圖。','safePin')}
       ${C.gate('visit')}
     </div><div>
      ${symbols.map(([k,n])=>{
         const list=byTags(k);
         return h`${head2(n,'hfNew:'+k,'新增')}
            ${list.length?visit(list,list.length,true):jump('hfNew:'+k,'plus','新增'+n)}`
      })}
      ${quiet('切到背景或系統鎖定時，無法透過布嚕的限時卡查閱資料。')}
     </div></div>`
 };
 ACTS.hfShowCard=()=>guard(()=>{
    const a=shareList();if(!a.length)return toast('請先新增醫療資訊。');
    form('這一次要展示什麼？',()=>h`
       ${quiet('只會展示已勾選的文字。請在自己的裝置上操作，時間到或離開畫面就會收起。')}
       <div class="hfChecks">${a.map(({a:[n,s]},i)=>check('reveal',text(n,s),false,String(i)))}</div>
       ${select('duration','展示時間',cardTime,60)}
       ${Vault.has('visit')?quiet('開始前會先鎖定完整的就醫檔案。','lock'):quiet('尚未設定密碼。展示期間請勿將已解鎖的裝置交給他人。','lock')}`,
       (v,f,o)=>{
          if(!C.active(o,'visit'))return;
          const data=C.ticks(f,'reveal').map(i=>a[+i]).filter(Boolean);
          if(!data.length)throw Error('請先勾選本次要展示的內容。');
          if(!cardTime.some(([n])=>n===+v.duration))throw Error('請選擇展示時間。');
          if(data.some(({x})=>get(x.id)!==x))throw Error('資料已變更，請重新開啟。');
          const note=data.map(({x,a:[n,s]})=>n+'　·　'+x.d+'\n'+s).join('\n\n')+'\n\n本人提供的部分資料，可能不完整。';
          Sheet.closeAll(true);if(Vault.has('visit'))Vault.lock('visit');UI.go('dossier','card');
          BluuPresent.showText('緊急醫療資訊',note,+v.duration)
       },{button:'開始限時展示',icon:'eye',protected:true})
 });
 const expenseLog=()=>record().filter(x=>actual(x)||['收據','理賠','保險','費用'].includes(x.tag));
 const paid=x=>x.tag==='理賠'&&x.status==='已入帳'&&actual(x);
 const sum=arr=>Math.round(arr.reduce((a,x)=>a+Math.round(100*x.amount),0))/100;
 const curOf=x=>x.cur||'TWD';
 const funding=a=>counts(a.filter(x=>paid(x)||billed(x)),curOf).map(([cur,rows])=>({
     cur,cost:sum(rows.filter(billed)),claim:sum(rows.filter(paid)),
     split:counts(rows.filter(billed),x=>x.feeCat||'其他').map(([n,items])=>[n,sum(items)])
 }));
 const distribution=({cur,cost,claim,split})=>h`<div class="hfFund">
     <div class="hfBill"><div><small>已列支出 · ${cur}</small><strong>${fmt(cost)}</strong></div>
       <div><small>理賠已入帳</small><b>${fmt(claim)}</b></div></div>
     ${split.map(([k,n])=>h`<div class="hfBars"><span>${k}</span><meter aria-label="${k}" max="${cost||1}" value="${n}"></meter><b>${fmt(n)}</b></div>`)}
     </div>`;
 const feeFilter=(a,k)=>a.filter(x=>{
    if(!k)return true;
    if(k==='paid')return billed(x);
    if(k==='open')return ['待核對','整理資料','已送件','待補件','審核中','已核付'].includes(x.status);
    return k===x.tag
 });
 view.money=()=>{
   const all=expenseLog(),selectYear=D.byYear(all,'expense'),a=D.getYear(all,state.expense);
   const totals=funding(a),list=feeFilter(a,state.fee);
   return h`${selectYear}<div class="hfCols"><div>
      ${totals.length?h`${head2((state.expense||'所有年度')+' · 支出與理賠','hfPayCsv','匯出帳本')}
         ${totals.map(distribution)}`:banner('hf_purse','CARE LEDGER','醫療支出與理賠','按年度、幣別與項目整理，理賠入帳分開計算。','hfNew:費用','新增醫療費用')}
      ${row(add('費用'),add('收據','收據'),add('保險','保險'),add('理賠','理賠'))}
      ${quiet('金額按登記日期和原幣統計。預約、僅存的收據及尚未核對的費用不計支出。理賠只有在你選擇已入帳時才計入收入。')}
      ${jump('hfImport','scan','收據文字辨識','在本機核對日期、金額與院所')}
      ${jump('hfPayCsv','wallet','匯出記帳 CSV','自選欄位後在本機下載')}
    </div><div>
      ${head2('醫療明細','hfSearch','搜尋')}
      ${D.filters('fee',[['','全部'],['paid','已列支出'],['open','待追蹤'],['收據','收據'],['保險','保險'],['理賠','理賠']])}
      <div class="hfHistory">${list.slice(0,state.reveal).map(x=>jump(open(x),x.tag==='保險'?'paper':'wallet',x.value,text(x.d,x.tag,amountText(x),x.status)))}</div>
      ${D.showMax(list.length)}
      ${!list.length?quiet('這個範圍沒有相符的明細。'):''}
    </div></div>`
 };
 ACTS.hfPayCsv=()=>guard(()=>{
    const list=expenseLog().filter(x=>billed(x)||paid(x));
    if(!list.length)return toast('還沒有已列入的收支項目。');
    form('匯出記帳 CSV',()=>h`
        ${select('year','日期範圍',[['','所有年度'],...D.yearsOf(list)],state.expense)}
        ${select('status','收支項目',[['all','已列支出及理賠入帳'],['out','已列支出'],['in','僅理賠入帳']],'all')}
        ${check('detail','包含個人填寫的標題')}
        ${check('place','包含院所名稱')}
        ${quiet('預設只匯出日期、幣別、金額、收支與分類，沒有備註、電話、證件或附件。可交給支援 CSV 的記帳工具，未連接芝芝帳號。')}
        ${check('ok','我確認下載的副本沒有密碼保護。')}`,(v,f,o)=>{
          if(!C.active(o,'visit'))return;
          if(!v.ok)throw Error('請先確認下載內容。');
          const arr=D.getYear(list,v.year).filter(x=>v.status==='all'||(v.status==='in'?paid(x):billed(x)));
          if(!arr.length)throw Error('這個範圍沒有收支資料。');
          K.saveCSV('BLUU-care-ledger-'+(v.year||'all'),[['日期','幣別','金額','收支','分類',...v.detail?['標題']:[],...v.place?['院所']:[]],
             ...arr.map(x=>[x.d,curOf(x),+x.amount,paid(x)?'收入':'支出',paid(x)?'理賠':x.feeCat||'其他',...v.detail?[x.value]:[],...v.place?[x.place]:[]])]);
          Sheet.close();toast('已建立記帳檔')
        },{button:'下載 CSV',icon:'download',protected:true})
 });
 Object.assign(D,{shareList,expenseLog,paid,feeFilter,funding})
})();


/* A destination card never borrows a contact's private label, doctor,
   personal note, scheduled appointment, or diagnosis. */
(()=>{
 const W=window.BluuClinicWorld,D=BluuDossier,K=BluuKit;
 const phrases={TW:'請帶我到這裡，謝謝。',KR:'여기로 가 주세요. 감사합니다.',US:'Please take me to this address. Thank you.',JP:'ここまでお願いします。',CN:'请送我到这里，谢谢。'};
 ACTS.hfAddress=id=>D.guard(()=>{
    const x=D.get(id);if(!x?.address||!x.place)return;
    const cc=W.country(x.country)||W.source[x.src]||'TW';
    K.form('核對院所地址卡',()=>h`
       <p>只在這台裝置上展示下方文字。時間到或離開畫面就會收起。</p>
       <div class="hfAddrBlock"><b>${phrases[cc]||phrases.TW}</b><h3>${x.place}</h3><p>${x.address}</p></div>
       ${x.phone?K.check('phone','也顯示這支電話　'+x.phone):''}
       ${K.select('sec','展示時間',[[30,'30 秒'],[60,'1 分鐘'],[180,'3 分鐘']],60)}
       ${K.quiet(Vault.has('visit')?'開始展示時會鎖定就醫檔案。':'請留意周圍，避免旁人看到畫面。','lock')}`,
       (v,f,o)=>{
          if(!BluuCare.active(o,'visit')||D.get(id)!==x)throw Error('資料已變更，請重開再試。');
          if(![30,60,180].includes(+v.sec))throw Error('請選擇展示時間。');
          const msg=[x.place,x.address,v.phone?x.phone:''].filter(Boolean).join('\n\n');
          Sheet.closeAll(true);if(Vault.has('visit'))Vault.lock('visit');UI.go('dossier','contact');
          BluuPresent.showText(phrases[cc]||phrases.TW,msg,+v.sec)
       },{protected:true,icon:'eye',button:'開始展示'})
 })
})();

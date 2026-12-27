'use strict';
(()=>{
 const D=BluuGoods,H=BluuHome,U=BluuHomeUI,K=BluuKit,C=BluuCodes,T=BluuTravel;
 const {input,num,select,area,check,group,row,attr,quiet,tag,empty,link}=K;
 const {text,get,all,matches,path,location,kids,stamp,fmt,event,put,checkDate,values}=H;
 const {scope,entry,result,save,attempt,openers,editors,addons,history,trash,pics,line,details,detailTop,editFoot,selectItem,renderers,view}=U;
 const u=U.jumpTo('dates');
 function monthOf(){
    const s=scope('dates');if(!T.date(s.month))s.month=today().slice(0,7)+'-01';
    return s.month
 }
 function list(st){
   return all('date').filter(x=>{
     if(!matches(st.q,x.n,x.org,x.cat,x.due,x.tasks?.map(v=>v.n),x.note))return false;
     if(st.filter==='closed')return x.closed;
     if(x.closed)return false;
     const n=H.days(x.due);
     return !st.filter||st.filter==='soon'&&n>=0&&n<=x.notice||st.filter==='past'&&n<0||st.filter==='todo'&&x.tasks?.some(y=>!y.done)
   }).sort((a,b)=>a.due.localeCompare(b.due))
 }
 function calendar(st,rows){
    const month=monthOf(),[yy,mm]=month.split('-').map(Number),days=new Date(Date.UTC(yy,mm,0)).getUTCDate(),blanks=new Date(month+'T00:00:00Z').getUTCDay();
    return h`<section class="hmCalendar">
      <div class="hmMonth">${icoBtn('hmDayMonth:-1','left','上個月')}<button data-a="hmDayMonth:0">${yy} 年 ${mm} 月</button>${icoBtn('hmDayMonth:1','right','下個月')}</div>
      <div class="hmGrid7">${[...'日一二三四五六'].map(n=>h`<i>${n}</i>`)}${Array.from({length:blanks},()=>h`<i></i>`)}
       ${Array.from({length:days},(_,i)=>{
         const d=T.shift(month,i),n=rows.filter(x=>x.due===d).length;
         return h`<button data-a="hmDay:${d}" class="${n?'hmHasDay':''} ${d===today()?'hmNow':''}" aria-label="${d+'，'+n+' 件'}" aria-pressed="${st.date===d}">${i+1}${n?h`<em>${n}</em>`:''}</button>`
       })}</div>
    </section>`
 }
 ACTS.hmDayMonth=n=>{
   const st=scope('dates'),m=monthOf();
   st.month=+n?new Date(Date.UTC(+m.slice(0,4),+m.slice(5,7)-1+(+n),1)).toISOString().slice(0,10):today().slice(0,7)+'-01';
   U.change({date:''})
 };
 ACTS.hmDay=d=>U.change({date:scope('dates').date===d?'':d});
 ACTS.hmDateMode=k=>U.change({calendar:k==='cal',date:''});
 const lineOf=x=>entry('date',x,{desc:text(x.due,x.org||x.cat,x.closed?'已歸檔':x.tasks?.length?x.tasks.filter(a=>a.done).length+'/'+x.tasks.length+' 項完成':'')});
 renderers.date={
   body(st){
      const src=all('date'),l=list(st),f=st.calendar&&st.date?l.filter(x=>x.due===st.date):l;
      const count=H.dueList().filter(y=>y.k==='date').length;
      return h`<div class="hmActions">
        ${row(btn('hmReadExp','辨識日期','s sm','scan'),btn('hmAllDates','日曆檔','sm s','cal'))}
        ${U.tabs([['list','清單'],['cal','月曆']],st.calendar?'cal':'list','hmDateMode')}</div>
        ${U.tabs([['','全部'],['soon','即將到期'],['past','已到期'],['todo','待辦'],['closed','已歸檔']],st.filter,'hmFilter')}
        ${st.calendar?calendar(st,l):''}
        ${head2(st.date&&st.calendar?st.date+' · '+f.length+' 件':st.filter?'符合條件 · '+f.length:'文件 · '+f.length,count?'hmKit':'',count+' 件提醒')}
        ${f.length?h`<div class="hmStack">${f.map(lineOf)}</div>`:st.date&&st.calendar?empty('cal','這天沒有符合的期限','可以點其他日期，或新增這一天的文件。','hmNew:date','新增文件'):src.length?U.filterEmpty():empty('hmDue','重要的期限，放在一起','保固、合約、票券與證件都能設定提醒。','hmNew:date','記下期限')}
        ${quiet('到期提醒會顯示在收納提醒中。匯出日曆檔後，請在裝置日曆確認提示時間。','bell')}`
   }
 };
 const categories=H.docs;
 const draft=s=>{
   const cat=categories.find(x=>s.includes(x))||(/PASSPORT/i.test(s)?'護照':/VISA/i.test(s)?'簽證':/保固|保修|WARRANTY/i.test(s)?'商品保固':'其他');
   return {cat,n:cat==='其他'?'':cat,dates:H.dateDraft(s)}
 };
 function chooseDate(a,callback){
   const list=a.dates;
   if(!list.length)return callback({...a,due:'',missing:true});
   const o={title:'選擇正確的期限',protected:true,body:()=>h`${quiet('請對照原件。日、月順序不明的日期會列出兩種讀法。')}
      <div class="hmStack">${list.map((z,i)=>h`<button class="hmEntry" data-a="hmPickExp:${i}">
       <span><strong>${z.text}</strong><small>${text(z.format,z.context)}</small></span>${ic('right')}</button>`)}</div>`,
     foot:()=>btn('hmPickExp:-1','改為手動輸入','wide s','edit'),pick:i=>{if(Sheet.top()===o){Sheet.close();callback({...a,due:list[i]?.text||''})}}};
   Sheet.open(o)
 }
 ACTS.hmPickExp=i=>Sheet.top()?.pick?.(+i);
 ACTS.hmReadExp=()=>BluuReader.pickText(s=>chooseDate(draft(s),a=>editors.date(null,'','',a)),{title:'讀取文件日期',limit:90000,button:'查看日期'});
 ACTS.hmDateScan=()=>{
    const f=$('#modal form'),to=f?.elements.due;
    if(!to)return;
    BluuReader.pickText(s=>chooseDate(draft(s),a=>{
       if(!to.isConnected)return;
       if(a.due){to.value=a.due;to.focus()}else toast('請自行輸入完整日期。')
    }),{title:'讀取期限',limit:90000,button:'查看日期'})
 };
 const designs={'租屋合約':'folder',保險:'folder',護照:'passport',簽證:'passport','會員資格':'wallet','網路方案':'tablet','家電保固':'dryer','學生證':'book',票券:'folder'};
 const checklist=(l,old=[])=>H.lines(l).map(n=>({n,done:old.find(x=>x.n===n)?.done||false}));
 editors.date=(old,kind,id,seeds={})=>{
    const x=old||seeds,rel=kind==='item'&&get('item',id);
    const due=x.due||(scope('dates').calendar?scope('dates').date:'')||'';
    const name=x.n||rel?.n||'';
    K.form(old?'編輯期限':'新增文件期限',()=>h`
     ${x.missing?quiet('沒有讀到明確日期，請依文件輸入。'):''}
     ${input('n','文件名稱',name,'text',{req:true,ph:'例如　耳機保固'})}
     ${group(select('cat','文件類別',categories,x.cat||draft(name).cat),input('due','到期日',due,'date',{req:true}))}
     ${btn('hmDateScan','讀取文件日期','s sm','scan')}
     ${group(num('notice','提前幾天提醒',x.notice??30,{req:true,max:3660,step:1}),input('clock','行事曆時間',x.clock||'09:00','time',{req:true}))}
     ${input('org','發行或服務單位',x.org)}${input('link','辦理網址',x.link,'url',{ph:'https://',maxlength:1450})}
     ${area('tasks','辦理清單，每行一項',x.tasks?.map(v=>v.n).join('\n'),'確認續約條件\n整理要帶的文件')}
     ${selectItem({item:x.item||rel?.id})}
     ${area('note','備註',x.note)}
     ${quiet('此處只記基本資訊。請勿填寫證號、密碼或支付資料。','lock')}`,
      v=>{
        const url=values(v.link,1450);if(url&&!K.validLink(url))throw Error('請使用 https:// 開頭的完整網址。');
        const data={...old,n:K.ensure(v.n),cat:v.cat,org:values(v.org),design:designs[v.cat]||'folder',due:checkDate(v.due,true),notice:K.amount(v.notice,3660),clock:v.clock||'09:00',
          link:url,item:U.safeId(v.item),tasks:checklist(v.tasks,x.tasks),note:v.note};
        const out=put('date',event(data,old?'更新資料':'記下期限',old&&old.due!==data.due?old.due+' → '+data.due:data.due),old);
        if(U.main()&&UI.sub==='dates'&&scope().calendar){scope().month=out.due.slice(0,7)+'-01';scope().date=out.due}
        result('已儲存文件期限','close',{k:'date',id:out.id,new:!old})
      },{protected:true,button:'儲存期限'})
 };
 openers.date=y=>Sheet.open({title:'文件期限',protected:true,body:()=>{
    const x=get('date',y.id);if(!x)return '';
    const c=x.tasks||[],n=c.filter(a=>a.done).length,rel=get('item',x.item);
    return h`${detailTop('date',x,text(x.cat,x.due,H.dueLabel(x.due)))}
     ${x.closed?quiet('已歸檔，到期提醒暫停。','paper'):quiet('從 '+T.shift(x.due,-x.notice)+' 顯示到期提醒。','bell')}
     ${row(btn('hmRenew:'+x.id,'續期','sm','cal'),btn('hmDatesIcs:'+x.id,'日曆檔','sm s','download'),btn('hmArchive:'+x.id,x.closed?'還原':'歸檔','sm s','paper'))}
     <dl>${line('單位',x.org)}${line('說明',x.note)}</dl>${link(x.link,'辦理網站')}
     ${rel?entry('item',rel):''}
     ${c.length?h`${head2('辦理清單 · '+n+'/'+c.length)}
       ${K.progress(n,c.length,'辦理進度')}${c.map((a,i)=>check('hmt'+i,a.n,a.done,'1','hmTask:'+x.id+':'+i))}`:''}
     ${x.renewals?.length?h`${head2('歷次續期')}${x.renewals.slice().reverse().map(a=>line(a.when,text(a.before+' → '+a.after,a.note)))}`:''}
     ${history(x)}${window.BluuVaultUI?.shortcut?.('date',x)||''}${trash('date',x)}`
 },foot:()=>editFoot('date',y)});
 ACTS.hmTask=(yes,id,i)=>attempt(()=>{
   const x=get('date',id);if(!x?.tasks[+i])return;
   put('date',{...x,tasks:x.tasks.map((a,j)=>j===+i?{...a,done:yes}:a)},x);
   UI.render();Sheet.refresh()
 });
 ACTS.hmArchive=id=>attempt(()=>{
   const x=get('date',id);if(!x)return;
   put('date',event({...x,closed:!x.closed},x.closed?'還原':'歸檔'),x);result(x.closed?'已還原':'已歸檔','none');Sheet.refresh()
 });
 ACTS.hmRenew=id=>{
   const x=get('date',id);if(!x)return;
   K.form('續期紀錄',()=>h`${quiet(x.n+' · 原期限 '+x.due,'cal')}
     ${group(input('when','辦理日期',today(),'date',{req:true,max:today()}),input('due','新的到期日','','date',{req:true}))}
     ${btn('hmDateScan','讀取新的日期','sm s','scan')}
     ${area('note','辦理備註') }${x.tasks?.length?check('reset','將辦理清單重設為待辦',false):''}`,v=>{
       const d=checkDate(v.due,true),when=checkDate(v.when,true);
       if(d<=when||d<=x.due)throw Error('新期限需晚於目前期限和辦理日期。日期更正請使用「編輯」。');
       const renewal={before:x.due,after:d,when,note:v.note},next={...x,due:d,closed:false,renewals:[...x.renewals||[],renewal],tasks:x.tasks.map(a=>({...a,done:v.reset?false:a.done}))};
       put('date',event(next,'續期',x.due+' → '+d),x);
       result('已保存新的期限和續期紀錄')
    },{protected:true,button:'確認續期'})
 };
 function exportDates(rows){
   if(!rows.length)return toast('目前沒有可匯出的期限。');
   K.form('匯出日曆檔',()=>h`${quiet('只匯出日期和提醒，不包含號碼、網址或備註。匯入的日曆可能會同步至你的其他裝置。','lock')}
     ${check('hide','將所有事件名稱改為「查看文件期限」',true)}
     ${check('alert','加入提前提醒',true)}
     ${rows.map(x=>check('chosen',text(x.n,x.due),true,x.id))}`,(v,f)=>{
       const ids=new FormData(f).getAll('chosen');
       const selected=rows.filter(x=>ids.includes(x.id));
       if(!selected.length)throw Error('請勾選至少一筆。');
       const events=selected.map(x=>({id:x.id,n:v.hide?'查看文件期限':x.n+' · 到期日',d:x.due,t:x.clock||'09:00',alarm:v.alert?x.notice*1440:0}));
       saveLocal('BLUU-dates.ics',BluuPages.calendar('exp',events),'text/calendar;charset=utf-8');Sheet.close()
   },{protected:true,button:'下載 .ics',icon:'download'})
 }
 ACTS.hmDatesIcs=id=>{const x=get('date',id);if(x)exportDates([x])};
 ACTS.hmAllDates=()=>exportDates(list(scope('dates')));
 Object.assign(U,{draftExp:draft,chooseDate,exportDates});
})();

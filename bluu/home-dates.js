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
    const n=new Map();
    for(const x of rows)n.set(x.due,(n.get(x.due)||0)+1);
    return BluuCare.month(monthOf(),n,'hmDay','hmDayMonth',st.date,'文件到期')
 }
 ACTS.hmDayMonth=n=>{
    const next=BluuCare.shiftMonth(monthOf(),n);
    U.change({month:next.slice(0,7)+'-01',date:+n?'':next})
 };
 ACTS.hmDay=d=>{
    if(!T.date(d))return;
    U.change({month:d.slice(0,7)+'-01',date:scope('dates').date===d?'':d})
 };
 ACTS.hmDateMode=k=>{
    const st=scope('dates'),next=k==='cal';
    const p=next&&(!st.month||!T.date(st.month))?list(st):[];
    const first=p.find(x=>x.due>=today())||p.at(-1);
    U.change({calendar:next,date:'',...(first?{month:first.due.slice(0,7)+'-01'}:{})})
 };
 const lineOf=x=>entry('date',x,{desc:text(x.due,x.org||x.cat,x.closed?'已歸檔':x.tasks?.length?x.tasks.filter(a=>a.done).length+'/'+x.tasks.length+' 項完成':'')});
 function selected(st,l){
    if(!st.calendar)return l;
    const prefix=st.date||monthOf().slice(0,7);
    return l.filter(x=>x.due.startsWith(prefix))
 }
 ACTS.vwDueMore=()=>{
    const st=scope('dates'),n=((st.page||0)+1)*24;
    U.change({page:(st.page||0)+1});
    $$('.vwDueStack .hmEntry')[n]?.focus()
 };
 ACTS.vwDueMonth=()=>U.change({date:''});
 ACTS.vwDueAll=()=>{
    const field=$('.hmFind [data-i=hmSearch]');if(field)field.value='';
    U.change({date:'',filter:'',calendar:false,q:'',month:''})
 };
 renderers.date={
   body(st){
      const src=all('date'),l=list(st),f=selected(st,l),limit=((st.page||0)+1)*24;
      const count=src.reduce((a,x)=>a+(!x.closed&&H.days(x.due)<=x.notice?1:0),0);
      const caption=st.calendar?st.date||monthOf().slice(0,7):st.filter||st.q?'篩選結果':'目前文件';
      return h`<section class="vwDueDates">
        <div class="hmActions">
        ${U.tabs([['list','清單','list'],['cal','月曆','cal']],st.calendar?'cal':'list','hmDateMode')}
        ${row(btn('hmReadExp','辨識日期','s sm','scan'),f.length?btn('hmAllDates','匯出','sm s','download'):'')}
        </div>
        ${src.length?U.tabs([['','全部'],['soon','即將到期'],['past','已到期'],['todo','待辦'],['closed','已歸檔']],st.filter,'hmFilter'):''}
        <div class="${st.calendar?'vwDueCalendar':'vwDueAll'}">
         ${st.calendar?calendar(st,l):''}
         <div>
          ${src.length||st.calendar?head2(caption+' · '+f.length+' 件',st.date&&st.calendar?'vwDueMonth':count?'hmAlerts':'',st.date&&st.calendar?'整月':count+' 件提醒'):''}
          ${f.length?h`<div class="vwDueStack">${f.slice(0,limit).map(lineOf)}</div>
              ${limit<f.length?btn('vwDueMore','顯示更多 · '+(f.length-limit),'s wide sm','down'):''}`:
             h`<div class="bkNoResults">
               ${img('dy_folders')}
               <b>${st.calendar?st.date?'這天沒有相符的期限':'本月沒有相符的期限':src.length?'找不到符合條件的文件':'記下重要文件的期限'}</b>
               ${!src.length?h`<small>保固、合約、票券與證件</small>`:''}
               ${src.length&&(st.calendar||st.q||st.filter)?btn('vwDueAll','所有文件','sm s','rewind'):''}
               ${btn('hmNew:date',st.date&&st.calendar?'新增這天的期限':'新增文件','sm','plus')}
             </div>`}
          ${BluuApps.allowed('documents')?jump('go:days:documents','paper','文件中心','收件箱和文件工具'):''}
         </div>
        </div>
      </section>`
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
   const o={title:'選擇正確的期限',protected:true,body:()=>h`${quiet('日月不明時顯示兩種日期，請核對原件')}
      <div class="hmStack">${list.map((z,i)=>h`<button class="hmEntry" data-a="hmPickExp:${i}">
       <span><strong>${z.text}</strong><small>${text(z.format,z.context)}</small></span>${ic('right')}</button>`)}</div>`,
     foot:()=>btn('hmPickExp:-1','改為手動輸入','wide s','edit'),pick:i=>{if(Sheet.top()===o){Sheet.close();callback({...a,due:list[i]?.text||''})}}};
   Sheet.open(o)
 }
 ACTS.hmPickExp=i=>Sheet.top()?.pick?.(+i);
 ACTS.hmReadExp=()=>BluuReader.pickText(s=>chooseDate(draft(s),a=>editors.date(null,'','',a)),{title:'讀取文件日期',limit:90000,button:'查看日期'});
 // A private document stays inside the notebook. Only a date and generic
 // category can be passed to the local, unencrypted expiry editor.
 ACTS.vwReadDue=id=>{
    const allowed=()=>BluuApps.allowed('inbox')&&BluuApps.allowed('expires')&&!Vault.locked('journal');
    if(!allowed())return;
    const x=BluuCare.find('journal',id);
    if(x?.book?.type!=='inbox'||!x.note)return toast('請重新開啟此項目');
    const current=()=>allowed()&&BluuCare.find('journal',id)===x;
    Sheet.open({title:'擷取日期',protected:true,body:()=>h`<p>只帶入日期和類別</p>
       ${quiet('文件期限獨立保存，未套用手帳鎖','lock')}`,
       foot:()=>h`${btn('close','先不要','s')}${btn('yes2','查看日期','','cal')}`,yes:()=>{
          if(!current())return toast('資料已更新，請重新核對');
          chooseDate(draft(x.note),a=>{
             if(!current())return toast('資料已更新，請重新核對');
             editors.date(null,'','',{cat:a.cat,n:a.n,due:a.due,missing:a.missing,fromInbox:true})
          })
       }})
 };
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
    const due=x.due||(!x.fromInbox&&scope('dates').calendar?scope('dates').date:'')||'';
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
     ${quiet('請勿填寫證號、密碼或付款資料','lock')}`,
      v=>{
        const url=values(v.link,1450);if(url&&!K.validLink(url))throw Error('網址請以 https:// 開頭');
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
       if(d<=when||d<=x.due)throw Error('新期限需晚於原期限和辦理日');
       const renewal={before:x.due,after:d,when,note:v.note},next={...x,due:d,closed:false,renewals:[...x.renewals||[],renewal],tasks:x.tasks.map(a=>({...a,done:v.reset?false:a.done}))};
       put('date',event(next,'續期',x.due+' → '+d),x);
       if(U.main()&&UI.sub==='dates'&&scope().calendar)Object.assign(scope(),{date:d,month:d.slice(0,7)+'-01',page:0,filter:''});
       result('已保存新的期限和續期紀錄')
    },{protected:true,button:'確認續期'})
 };
 function exportDates(rows){
   if(!rows.length)return toast('目前沒有可匯出的期限。');
   K.form('匯出日曆檔',()=>h`${quiet('只匯出提醒與日期，日曆可能跨裝置同步','lock')}
     ${check('hide','隱藏文件名稱',true)}
     ${check('alert','加入提前提醒',true)}
     ${rows.map(x=>check('chosen',text(x.n,x.due),true,x.id))}`,(v,f)=>{
       const ids=new FormData(f).getAll('chosen');
       const selected=rows.filter(x=>ids.includes(x.id));
       if(!selected.length)throw Error('請勾選至少一筆。');
       if(selected.some(x=>get('date',x.id)!==x))throw Error('資料已更新，請重新開啟');
       const events=selected.map(x=>({id:x.id,n:v.hide?'查看文件期限':x.n+' · 到期日',d:x.due,t:x.clock||'09:00',alarm:v.alert?x.notice*1440:0}));
       saveLocal('BLUU-dates.ics',BluuPages.calendar('exp',events),'text/calendar;charset=utf-8');Sheet.close()
   },{protected:true,button:'下載 .ics',icon:'download'})
 }
 ACTS.hmDatesIcs=id=>{const x=get('date',id);if(x)exportDates([x])};
 ACTS.hmAllDates=()=>{const st=scope('dates');exportDates(selected(st,list(st)))};
 Object.assign(U,{draftExp:draft,chooseDate,exportDates});
})();

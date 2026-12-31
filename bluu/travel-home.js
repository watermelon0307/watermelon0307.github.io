'use strict';
(()=>{
 const A=BluuAtlas,T=BluuTravel,J=BluuJournal,K=BluuKit;
 const {input,num,select,area,check,group,row,attr,quiet,tag,empty,link}=K;
 const {work,go,url,state,sub,action,edit,day,span,ticket,views}=J;
 const tiles=[
 ['route','行程','route'],['pack','行李','suitcase'],['prep','須知','safePin'],['ledger','預算','wallet'],
 ['flight','機票','plane'],['hotel','住宿','lodge'],['map','地圖','tripMap'],['shots','相冊','camera'],
 ['travelbook','票券','pass'],['talk','翻譯','globe'],['group','旅伴','pals'],['tools','工具箱','apps']
 ];
 const art={route:'road',pack:'travel',prep:'rules',ledger:'money',flight:'flight',hotel:'lodge',map:'world',shots:'camera',travelbook:'ticket',talk:'translate',group:'mates',tools:'compass'};
 function tileRow(p,compact=false){
  const stats=compact?{route:T.days(p)+' 天',pack:p.pack.filter(x=>x.done).length+'/'+p.pack.length,prep:p.notes.filter(x=>x.done).length+'/'+p.notes.length}:{};
  return h`<div class="trGrid trClay">${tiles.filter(([k])=>views.has(k)).map(([k,n,icon])=>h`<button data-a="${url(k,p)}"><i>${art[k]?img('dy_'+art[k]):ic(icon)}${stats[k]?h`<small>${stats[k]}</small>`:''}</i>${n}</button>`)}</div>`
 }
 function nextTicket(p){
  const list=p.files.filter(f=>f.d>=today()&&!['取消','已退款'].includes(f.status)&&['flight','hotel','ride','event'].includes(f.type)).sort(T.compare),f=list[0];if(!f)return '';
  return jump('trFile:'+f.id,({flight:'plane',hotel:'lodge',ride:'transit',event:'pass'})[f.type],f.n,[day(f.d),f.t,f.address].filter(Boolean).join(' · '))
 }
 sub('book','旅行總覽','album',(p,s)=>{
  const summary=T.prep(p),stats=T.stats(p);
  const d=J.current(p);
  const i=T.diff(p.start,d),stops=p.stops.filter(x=>x.d===d).sort(T.compare),alerts=T.issues(p,d);
  const unscheduled=p.stops.filter(x=>x.d<p.start||x.d>p.end||!x.t).length;
  return h`<div class="trColumns"><div>
   <button class="trProgress" data-a="${url('prep',p)}"><div><b>出發準備</b><strong>${summary.pct}% ${ic('right')}</strong></div>${K.progress(summary.n,summary.total,'已確認的準備項目')}<small class="trBrief"><span>已勾 ${summary.n} / ${summary.total} 項</span><span>入境資格請另查</span></small></button>
   ${tileRow(p,true)}
   ${btn('trPlanAI','AI 安排行程','wide','spark')}
   ${row(btn('trGuide','攻略與分享','s sm','book'),btn('trPlanAsk','詢問布嚕','s sm','paw'))}
  </div><div>
   ${head2(d===today()?'今日安排':'第 '+(i+1)+' 天 · '+T.cityAt(p,d).name,'trFocus:'+i,'整天行程')}
   ${J.daysBar(p)}
   ${alerts.length||unscheduled?jump('trConflicts','info','待確認行程',alerts.length+' 項時間提醒 · '+unscheduled+' 項待安排'):''}
   <div class="trBites">${stops.slice(0,3).map(x=>h`<button data-a="trStop:${x.id}"><time>${x.t||'待定'}</time><i></i>${x.n}${ic('right')}</button>`)}</div>
   ${!stops.length?jump('trAddStop:'+d,'plus','加入第一站','記下時間、地點與交通安排'):''}
   ${nextTicket(p)}
   ${head2('旅費小計',url('ledger',p),'帳本')}
   <div class="trBalance"><span>已記支出</span><b>${T.money(stats.spent,p.base)}</b>${stats.budget?h`<small class="trBrief"><span>預算 ${T.money(stats.budget,p.base)}</span><span>${stats.left<0?'超出':'剩餘'} ${T.money(Math.abs(stats.left),p.base)}</span></small>`:h`<small>還沒設定旅費預算</small>`}</div>
   ${jump('trWeather','cloud','目的地天氣',window.BluuWeather?.summary(T.cityAt(p,d),d)||'逐時預報、空氣與雨天備案')}
   ${jump('trSync','layers','更新準備建議','檢查遺漏的行李和待辦')}
  </div></div>`
 },'總覽');
 ACTS.trFocus=i=>{Object.assign(state(work()),{day:+i,mode:'line'});go('route')};
 ACTS.trMenu=()=>{const p=work();if(!p)return;Sheet.open({title:p.name,body:()=>h`${tileRow(p)}${jump('trPlanAI','spark','AI 安排行程')}${jump('trGuide','book','離線攻略書')}${jump('trPlanAsk','paw','詢問布嚕')}`})};
 ACTS.trMore=()=>{
  const p=work();if(!p)return;
  Sheet.open({title:'管理手帳',body:()=>h`
   ${jump('trEdit','edit','編輯這趟旅行',span(p))}
   ${jump('trSync','layers','根據行程更新準備建議')}
   ${jump('trReplan','swap','比較方案與重排')}${jump('trHistory','rewind','行程歷史',p.history.length+' 個可還原的版本')}
   ${jump('trImport','download','匯入行程或文字攻略')}
   ${jump('trGuide','share','匯出、離線與分享')}
   ${jump('trCopy','copy','複製成新旅行','不複製帳本、文件、相片與旅伴資料')}
   ${jump('trArchive','album',p.archived?'放回旅行清單':'收入回憶')}
   ${jump('trDelete','trash','刪除這本旅行手帳')}`})
 };
 ACTS.trSync=()=>{
  const p=work(),s=T.propose(p,true);
  if(!Object.values(s).flat().length)return toast('目前的建議都已整理好。');
  J.proposal(p,{reconsider:true,msg:'已更新準備項目'})
 };
 ACTS.trArchive=()=>action(p=>p.archived=!p.archived,{all:true,after:()=>{J.show='all';go('',null)}});
 ACTS.trDelete=()=>{
  const p=work();
  ask2('刪除「'+p.name+'」？','一併刪除這趟行程、歷史、支出與附件','確認刪除',()=>{
    if(work()?.rev!==p.rev)return toast('手帳有異動，請重新確認。');
    const ids=J.mediaRefs(p).map(x=>x.id);
    const key='journey/'+p.id,old=DB.m[key];DB.del('journey',p.id);DB.saveNow();if(DB.full){DB.replace(key,old);return toast('尚未刪除，請確認儲存空間。')}for(const id of ids)K.drop(id);
    go('',null);toast('已刪除這本手帳')
  })
 };
 ACTS.trCase=()=>{
  const list=J.sorted();
  if(!list.length)return ACTS.trNew();
  if(list.length===1)return go('pack',list[0]);
  Sheet.open({title:'要整理哪一趟行李？',body:()=>h`${list.map(x=>jump(url('pack',x),'suitcase',x.name,span(x)))}`})
 };

 ACTS.trDest=(v,el)=>{
  const last=v.split(/[、，,;；\n→]+/).at(-1).trim(),box=$('#trNames');
  if(A.pending(last,box,()=>ACTS.trDest(v,el)))return;
  const list=last?A.search(last,6):[];
  box.innerHTML=val(list.map((x,i)=>h`<button type="button" data-a="trSetCity:${i}">${x.name}<small>${x.region}</small></button>`));
  box.list=list
 };
 ACTS.trSetCity=i=>{
  const city=$('#trNames')?.list[i],f=$('#trNames')?.closest('form');
  if(!city||!f)return;
  const el=f.elements.dest,values=el.value.split(/[、，,;；\n→]+/);
  values.pop();values.push(city.name);el.value=values.join('、');
  const dlg=Sheet.top();dlg.chosen=dlg.chosen||new Map();dlg.chosen.set(city.name,city);
  $('#trNames').replaceChildren();el.focus()
 };
 // A duration belongs to a new draft. Manual return dates and edits of
 // existing tickets always take precedence over the suggested length.
 function dateButtons(){
   const saturday=J.relativeTrip('週末')?.start;
   return h`<div class="brTripLengths" role="group" aria-label="設定日期或天數">
     ${saturday?h`<button type="button" data-a="brTripLen:weekend" data-start="${saturday}">${ic('cal')}<span>週末 ${+saturday.slice(5,7)}/${+saturday.slice(8)}</span></button>`:''}
     ${[2,3,5,7].map(n=>h`<button type="button" data-a="brTripLen:${n}">${n} 天</button>`)}
   </div>`
 }
 function datesHint(f){
  const {start,end}=f.elements,a=start.value,b=end.value,n=T.date(a)&&T.date(b)?T.diff(a,b)+1:0;
  const box=$('#trRange',f);
  if(!box)return;
  const days=n>0?n:!b?Number(start.dataset.days)||0:0;
  for(const button of $$('.brTripLengths button',f)){
    const key=button.dataset.a.split(':')[1];
    if(key==='weekend'){
      const sat=J.relativeTrip('週末',T.date(a)?a:today())?.start;
      if(sat&&button.dataset.start!==sat){
        button.dataset.start=sat;
        $('span',button).textContent='週末 '+ +sat.slice(5,7)+'/'+ +sat.slice(8)
      }
      button.title=sat+' 起的週末'
    }
    button.setAttribute('aria-pressed',String(key==='weekend'?a===button.dataset.start&&n===2:+key===days))
  }
  const label=$('.brTripRangeText',f);
  const wd=d=>'週'+'日一二三四五六'[new Date(d+'T12:00:00').getDay()];
  const desc=n===1?'當日來回':n+' 天 '+(n-1)+' 夜';
  const error=n<0||b&&a&&n===0||n>730;
  box.classList.toggle('brTripCheck',!!error);
  if(n>0&&n<=730)label.textContent=(n===1?wd(a):wd(a)+' → '+wd(b))+'　'+desc;
  else if(error)label.textContent=n>730?'最多 730 天，請調整日期':'請確認回程日期';
  else if(days>0)label.textContent='選出發日後帶入 '+days+' 天';
  else label.textContent=a?'請選擇回程日期':b?'請選擇出發日期':'選日期，或先選天數';
  return n
 }
 ACTS.brTripLen=(key,button)=>{
   const f=button.closest('form'),o=Sheet.top();if(!f||o?.id!==f.id||o.busy)return;
   const {start,end}=f.elements;
   if(key==='weekend'){
     const sat=button.dataset.start;
     if(sat!==J.relativeTrip('週末',T.date(start.value)?start.value:today())?.start)return toast('日期已變更，請重新開啟');
     start.value=sat;
     key='2'
   }
   if(!['2','3','5','7'].includes(key))return;
   if(!start.value&&T.date(end.value))start.value=T.shift(end.value,1-Number(key));
   start.dataset.days=key;
   if(T.date(start.value))end.value=T.shift(start.value,Number(key)-1);
   start.dataset.lastEnd=end.value;
   datesHint(f)
 };
 ACTS.trRange=(v,el)=>{
  const f=el.closest('form');const {start,end}=f.elements;
  if(el===start&&T.date(start.value)){
   const fixed=start.dataset.days&&start.dataset.lastEnd===end.value;
   if(fixed||(!end.value&&!start.hasAttribute('data-edit-trip'))){
     end.value=T.shift(start.value,(Number(start.dataset.days)||5)-1);
     start.dataset.lastEnd=end.value
   }
  }else if(el===end){
   delete start.dataset.lastEnd;delete start.dataset.days
  }
  datesHint(f)
 };
 // One editable amount. Changing the basis always keeps the number the
 // user typed. Show its consequence beside the switch before saving.
 function amounts(pref){
   const total=T.fixedBudget(pref);
   const field=h`<div class="trAmount fld bkField">
     <div role="group" aria-label="預算方式">
      ${[['per','每人預算'],['all','總預算']].map(([k,title])=>h`<button type="button" data-a="trBasis:${k}" aria-label="${title}" aria-pressed="${String((k==='all')===total)}">${title}</button>`)}
     </div>
     <input type="hidden" name="budgetBasis" value="${total?'all':'per'}">
     <input class="in" name="per" type="number" min="0" max="1000000000" step="0.01" inputmode="decimal" placeholder="旅行預算" aria-label="${total?'總預算':'每人預算'}" value="${total?pref.totalBudget:pref.per||''}" autocomplete="off" aria-describedby="trEstimate">
   </div>`;
   return h`<div class="trFunds">${group(field,select('base','幣別',T.currencies,pref.base||'TWD'))}
      <small id="trEstimate" aria-live="polite"></small></div>`
 }
 function estimate(f){
   const {budgetBasis,per,size,base}=f.elements;
   const all=budgetBasis.value==='all',amount=Number(per.value),n=Number(size.value);
   let text='';
   if(!per.validity.valid)text='請核對預算';
   else if(!per.value)text=per.dataset.conflict?'請確認預算':'';
   else if(size.validity.valid&&n>1){
     text=all?'每人約 '+T.money(amount/n,base.value):'共 '+T.money(amount*n,base.value)
   }
   const output=$('#trEstimate',f);
   if(output.textContent!==text)output.textContent=text
 }
 ACTS.trBasis=(k,el)=>{
   const f=el.closest('form'),o=Sheet.top();
   if(!f||o?.id!==f.id||o.busy||!['all','per'].includes(k))return;
   f.elements.budgetBasis.value=k;
   f.elements.per.setAttribute('aria-label',k==='all'?'總預算':'每人預算');
   for(const b of $$('.trAmount button',f))b.setAttribute('aria-pressed',String(el===b));
   estimate(f)
 };
 // Opt-in, one draft in this tab. Only the editable trip fields and
 // resolved city choices survive. Never store prompt text, AI permissions,
 // files, request handles, account objects or a detached form here.
 let parked=null;
 const discard=()=>{parked=null;$('#page .trParked')?.remove()};
 const eligible=()=>!BluuSpace.privateView()&&BluuApps.allowed('travel')&&
    (!window.YWIdn?.isCurrent||window.YWIdn.isCurrent());
 const resumable=()=>parked&&parked.demo===DB.useDemo&&eligible();
 addEventListener('pagehide',discard);
 addEventListener('bluu:covered',discard);
 DB.subs.push(k=>{
   if(parked&&(k==='sync'||k==='pref/hideSummary'||DB.useDemo!==parked.demo||k?.startsWith?.('pref/')&&!eligible()))discard()
 });
 J.parkedTrip=()=>resumable()?h`<div class="trParked">
    <button data-a="trResumeForm">${ic('rewind')}繼續旅行草稿${ic('right')}</button>
    ${icoBtn('trForgetForm','x','清除旅行草稿')}</div>`:'';
 ACTS.trForgetForm=()=>{
   if(!resumable())return;
   const was=parked;
   ask2('清除旅行草稿？','已建立的手帳會保留','清除',()=>{
     if(parked===was){discard();UI.render();toast('已清除草稿')}
   })
 };
 J.hasParkedTrip=()=>!!resumable();
 ACTS.trResumeHere=()=>{
   if(!resumable()||Sheet.top())return;
   if(UI.tab!=='travel'||UI.sub)UI.go('travel');
   ACTS.trResumeForm()
 };
 ACTS.trResumeForm=()=>{
   if(!resumable()||Sheet.top()||UI.tab!=='travel'||UI.sub)return;
   launch(parked.pref,'new',parked)
 };
 ACTS.trParkForm=()=>{
   const sheet=Sheet.top(),f=sheet?.id&&document.getElementById(sheet.id);
   if(!sheet?.canPark||sheet.busy||!eligible()||!f?.elements.dest)return;
   const old=parked;
   const keep=()=>{
     if(!eligible()||sheet!==Sheet.top()||sheet.busy||old!==parked||!f.isConnected)return;
     const data=new FormData(f),pref={};
     for(const k of ['mode','dest','start','end','size','pace','base','name','must','origin','ride','border','climate','needs'])pref[k]=String(data.get(k)??'');
     pref.tags=data.getAll('theme');
     const total=data.get('budgetBasis')==='all',price=String(data.get('per')??'');
     if(total&&price)pref.totalBudget=Number(price);
     else pref.per=price;
     const start=f.elements.start;
     if(+start.dataset.days)pref.draftDays=+start.dataset.days;
     parked={pref,demo:DB.useDemo,total,price,size:pref.size,extra:!!$('details[open]',f),
       chosen:new Map(sheet.chosen||[])};
     UI.go('travel','','',{top:true});
     $('#page [data-a=trResumeForm]')?.focus({preventScroll:true});
     toast('已暫放於旅行頁')
   };
   if(sheet.resuming&&old===sheet.resuming)return keep();
   ask2(old?'取代上一份草稿？':'先把草稿放在旅行頁？','離開布嚕或開啟隱私時清除','暫放',keep)
 };
 const launch=(pref={},kind='new',resuming=null)=>{
  const orig=kind==='edit',isCopy=kind==='copy',d0=isCopy?'':pref.start;
  const defaults=(pref.cities||[]).map(c=>c.name).join('、')||pref.dest;
  const canPark=!orig&&!isCopy&&!pref.pins&&eligible();
  const body=()=>h`<div class="trCreate">
   ${orig||isCopy?'':h`<div class="brTripMode">${img('dy_flight')}${select('mode','規劃方式',[['online','AI 安排行程'],['local','布嚕本機安排'],['manual','自己規劃']],pref.mode||(J.aiAvailable()?'online':'local'))}</div>`}
   ${input('dest','想去哪裡？',defaults,'text',{ph:'多城用「、」分隔　例 東京、京都',input:'trDest',req:true,maxlength:280})}
   <div id="trNames"></div>
   <div class="brDateBox">
    ${group(input('start','出發日期',d0,'date',{req:true,change:'trRange'}),input('end','回程日期',isCopy?'':pref.end,'date',{req:true,change:'trRange'}))}
    ${orig?'':dateButtons()}
    <small id="trRange" aria-live="polite">${ic('route')}<span class="brTripRangeText"></span></small>
   </div>
   ${group(num('size','人數',pref.checkSize?'':pref.size||1,{req:true,min:1,max:60,step:1}),select('pace','節奏',T.paces,pref.pace||'經典'))}
   ${amounts(pref)}
   <h3>想體驗什麼？</h3>
   <div class="trTags">${T.interests.map(t=>check('theme',t,pref.tags?.includes(t),t))}</div>
   ${input('name','手帳名稱',isCopy?'':pref.name,'text',{ph:'例如東京春日旅行',maxlength:66})}
   ${area('must','一定想去的地方',pref.must,'可用換行或頓號分隔',900,2)}
   <details${attr('open',orig)}><summary>出發地、交通、同行需求</summary>
    ${group(input('origin','出發城市',pref.origin),select('ride','偏好交通',T.transports,pref.ride||'電車'))}
    ${group(select('border','是否跨境',['待核對','境內','跨境'],pref.border),select('climate','衣物建議',['依月份參考','偏冷','換季','偏熱','自行確認'],pref.climate))}
    ${area('needs','同行需求與備註',pref.needs,'例如無障礙交通、寵物同行',360,2)}
   </details>
   ${orig?check('move','行程移動，已確認預約不變',true):''}
   ${quiet(orig?'保留原景點，可到「比較方案與重排」調整':'確認前不會傳送或寫入')}
  </div>`;
  return K.form(orig?'編輯旅行':isCopy?'複製旅行':'開始一趟旅行',body,async(v,f,o)=>{
   const stops=T.split(v.dest),known=n=>o.chosen?.get(n)||pref.cities?.find(c=>c.name===n);
   if(A.needCities(stops.filter(n=>!known(n)))&&!await A.resolveForm(f))return;
   const args={...v,totalBudget:v.budgetBasis==='all'&&v.per!==''?Number(v.per):null,cities:stops.map(n=>known(n)||A.get(n)),tags:new FormData(f).getAll('theme')};
   if(orig){
    const p=T.update(T.copy(pref),args,!!v.move);
    if(v.start!==pref.start||v.end!==pref.end||v.dest!==defaults||p.size!==pref.size||p.per!==pref.per||p.totalBudget!==pref.totalBudget||p.base!==pref.base){
      const count=p.stops.filter(x=>x.d<p.start||x.d>p.end).length;
      return J.proposal(p,{confirm:h`<p>${span(pref)} → ${span(p)}</p><p>${p.size} 人 · 總預算 ${T.money(T.budgetOf(p),p.base)}</p>${count?quiet(count+' 站在新日期範圍外，會留在待安排清單。'):''}`,msg:'旅行資料已更新'})
    }
    return J.proposal(p,{all:true,msg:'旅行資料已更新'})
   }
   const p=T.plan(args);
   if(isCopy){
    const shift=T.diff(pref.start,p.start);
    p.stops=pref.stops.filter(s=>!s.file).map(x=>T.slot(T.shift(x.d,shift),x.t,x.n,x.dur,x.kind,{city:x.city,lat:x.lat,lng:x.lng,ride:x.ride,pin:x.pin,auto:x.auto}));
    p.pack=pref.pack.map(x=>({id:uid('g'),n:x.n,kind:x.kind,q:x.q,g:x.g,bin:'b0',who:'m0',back:false,done:false}));
    T.apply(p,T.propose(p))
   }
   if(pref.pins){p.stops=pref.pins(p);T.apply(p,T.propose(p))}
   if(!isCopy&&v.mode==='online')return J.online(p,preview,{text:pref.aiRequest||''});
   preview(p)
  },{protected:!!(pref.aiRequest||resuming),button:orig?'檢查變更':'預覽旅行計畫',icon:'right',
   extra:()=>canPark?btn('trParkForm','暫放','s sm'):'',after:(f,o)=>{
   o.canPark=canPark;o.resuming=resuming;
   if(!BluuPlaces.cities.length)A.loadCities().catch(()=>{});
   if(f.elements.mode){
    const update=()=>{const b=$('#modal footer button.wide');if(b)b.textContent=f.elements.mode.value==='online'?'確認 AI 設定':'預覽旅行計畫'};
    f.elements.mode.onchange=update;update()
   }
   const el=f.elements.start;
   const fresh=!el.dataset.draftReady;
   if(fresh){
     if(resuming){
       o.chosen=new Map(resuming.chosen);
       f.elements.per.value=resuming.price;f.elements.size.value=resuming.size;
       if(resuming.total&&f.elements.budgetBasis.value!=='all'){
         const b=$('[data-a="trBasis:all"]',f);ACTS.trBasis('all',b)
       }
       if(resuming.extra)$('details',f).open=true
     }
     if(pref.checkBudget)f.elements.per.dataset.conflict='1';
     for(const key of ['size','per','base'])f.elements[key].addEventListener('input',()=>estimate(f));
     el.dataset.draftReady='1';
     if(orig||pref.checkEnd)el.setAttribute('data-edit-trip','');
     if(pref.draftDays&&!orig&&!isCopy){el.dataset.days=pref.draftDays;el.dataset.lastEnd=f.elements.end.value}
   }
   estimate(f);
   datesHint(f);
   if(fresh&&(pref.checkDate||pref.checkEnd))$('#trRange span',f).textContent=pref.checkDate?'請確認日期':'請確認回程日期';
  }})
 };
 J.launch=launch;
 ACTS.trNew=button=>{
   const text=J.quickText(button),draft=text?J.planPrefs(text):Sheet.top()?.localDraft;
   return launch({...draft,mode:'local',aiRequest:text})
 };
 ACTS.trEdit=()=>launch(work(),'edit');
 ACTS.trCopy=()=>launch(work(),'copy');

 // Allocate controls only to new suggestions. Identifiers also present
 // in the original itinerary are immutable here, even for earlier AI days.
 // An entire date left unchecked keeps the previous version of that date.
 function stagePlan(p,rows,keep,focus){
   const source=rows.filter(x=>!keep?.has(x.id)&&!J.fixedStop(x)&&(!keep||x.ai));
   if(!source.length)return null;
   const ids=new Map(source.map((x,i)=>[x.id,i])),off=new Set(),changes=new Map();
   const days=[...new Set((keep?source:rows).map(x=>x.d))].sort();
   const chosen=x=>!off.has(x.id);
   const stop=x=>changes.get(x.id)||x;
   const card={p,rows,keep,source,ids,off,changes,days,chosen,stop,
      expanded:null,page:Math.max(0,Math.floor(days.indexOf(focus)/7)),
      capture(){
        card.expanded=new Set($$('#modal .trDraftDays details[open]').map(el=>el.dataset.d))
      },
      display(){return rows.map(stop)},
      include(list){
        // A stopped suggestion can be re-enabled after another stop moved.
        // Check both the incoming and already-enabled rows for collisions.
        const selecting=new Set(list.map(x=>x.id));
        const taken=rows.filter(x=>chosen(x)||selecting.has(x.id)).map(stop);
        for(const [id,x] of changes){
           if(!chosen(x)&&!selecting.has(id))continue;
           const a=T.minutes(x.t),b=a+x.dur;
           const conflict=taken.find(y=>y.d===x.d&&y.id!==x.id&&T.time(y.t)&&a<T.minutes(y.t)+(+y.dur||0)&&T.minutes(y.t)<b);
           if(conflict){toast('行程重疊，請先調整時間');return false}
        }
        for(const x of list)off.delete(x.id);
        return true
      },
      result(){
        const use=source.filter(chosen),dates=new Set(use.map(x=>x.d));
        const list=!keep?rows.filter(chosen):[
          ...p.stops.filter(x=>!dates.has(x.d)),
          ...rows.filter(x=>dates.has(x.d)&&chosen(x))
        ];
        const stops=list.map(stop).sort(T.compare);
        const count=new Set(use.filter(x=>x.ai).map(x=>x.d)).size;
        return {stops,count,total:use.length,notice:count?'採用 AI 建議 '+count+' 天':'未選取 AI 建議'}
      },
      finalize(){
        if(!off.size&&!changes.size)return p;
        const q={...p},result=card.result();
        q.stops=result.stops;
        if(p.mode==='online'){q.onlineDay=result.count;q.onlineNotice=result.notice;if(!result.count)q.mode='manual'}
        // Recompute only the items generated with a brand-new trip. A saved
        // trip goes through the regular packing/notes proposal instead.
        if(off.size){
          for(const k of ['pack','notes','todo'])q[k]=p[k].filter(x=>!x.auto||x.keep||x.done||x.before!=null);
          T.apply(q,T.propose(q))
        }
        return q
      },
      header(){
        const count=source.length-off.size;
        return h`<div class="trSelect">
          <span role="status">已選 ${count} / ${source.length} 站</span>
          <button data-a="trChooseAll">${off.size?'全選':'清除選取'}</button>
          ${changes.size?h`<button data-a="trResetTimes">還原時間</button>`:''}
        </div>`
      }
   };
   return card
 }
 J.stagePlan=stagePlan;
 function refreshDraft(card,what){
   if(!card||Sheet.top()?.itinerary!==card)return;
   card.capture();Sheet.refresh();
   const button=what&&$('#modal [data-a="'+what+'"]');
   button?.focus({preventScroll:true})
 }
 ACTS.trChooseAll=()=>{
   const c=Sheet.top()?.itinerary;if(!c)return;
   if(c.off.size){if(!c.include(c.source))return}else c.source.forEach(x=>c.off.add(x.id));
   refreshDraft(c,'trChooseAll')
 };
 ACTS.trResetTimes=()=>{
   const c=Sheet.top()?.itinerary;if(!c)return;
   c.changes.clear();refreshDraft(c,'trChooseAll')
 };
 ACTS.trChooseDay=d=>{
   const c=Sheet.top()?.itinerary;if(!c)return;
   const rows=c.source.filter(x=>x.d===d),all=rows.every(c.chosen);
   if(all)rows.forEach(x=>c.off.add(x.id));else c.include(rows);
   refreshDraft(c,'trChooseDay:'+d)
 };
 ACTS.trChooseStop=i=>{
    const c=Sheet.top()?.itinerary,x=c?.source[i];if(!x)return;
    if(c.chosen(x))c.off.add(x.id);else c.include([x]);
    refreshDraft(c,'trChooseStop:'+i)
 };
 ACTS.trDraftTime=i=>{
    const c=Sheet.top()?.itinerary,x=c?.source[i];
    if(!x||!c.chosen(x))return;
    const s=c.stop(x);
    const others=c.display().filter(r=>r.id!==x.id&&r.d===x.d&&c.chosen(r)&&T.time(r.t)).sort(T.compare);
    const fixed=J.planGaps({...c.p,stops:c.rows.filter(r=>!c.ids.has(r.id))},x.d);
    function checkTime(v){
       const a=T.minutes(v.t),n=+v.dur,b=a+n;
       if(!T.time(v.t)||!Number.isInteger(n)||n<5||n>360)return '停留時間請填 5 至 360 分鐘';
       if(b>1440)return '這一站會跨到隔天';
       for(const y of others){
         const start=T.minutes(y.t),end=start+(+y.dur||0);
         if(a<end&&b>start)return '與「'+y.n+'」重疊';
       }
       if(!fixed.some(([l,r])=>l<=a&&b<=r))return '請保留轉場與搭機時間';
       return ''
    }
    K.form('調整時間',()=>h`<div class="trRetiming">
      <small>${day(s.d)} · ${T.cityAt(c.p,s.d).name}</small><h3>${s.n}</h3>
      <div class="bkFields">${input('t','到達時間',s.t,'time',{req:true})}${num('dur','停留分鐘',s.dur,{min:5,max:360,step:1,req:true})}</div>
      <div role="status" class="trClockResult"></div>
      ${others.length?h`<div class="trAside">${others.map(y=>h`<p><time>${y.t} – ${T.hm(T.minutes(y.t)+(+y.dur||0))||'次日'}</time>${y.n}</p>`)}</div>`:''}
     </div>`,v=>{
       const error=checkTime(v);if(error)throw Error(error);
       if(x.t===v.t&&x.dur===+v.dur)c.changes.delete(x.id);
       else c.changes.set(x.id,{...x,t:v.t,dur:+v.dur});
       Sheet.close();
       $('#modal [data-a="trDraftTime:'+i+'"]')?.scrollIntoView({block:'nearest'})
     },{button:'套用到草稿',after:f=>{
       const update=()=>{
         const v={t:f.elements.t.value,dur:f.elements.dur.value},target=$('.trClockResult',f);
         $('.bkError',f).textContent='';
         const bad=checkTime(v),end=T.minutes(v.t)+Number(v.dur);
         const tight=others.some(y=>{
           const a=T.minutes(y.t),b=a+(+y.dur||0);
           return T.minutes(v.t)<b+15&&end>a-15
         });
         target.textContent=bad||'預計離開 '+(T.hm(end)||'24:00')+(tight?' · 轉場少於 15 分鐘':'')
       };
       f.oninput=update;update()
     }})
 };
 function previewStop(x,kept,card){
  const pin=A.coord(x.lat,x.lng),saved=kept?.has(x.id),label=saved?'保留':x.ai?'AI':x.keep?'指定':'';
  const i=card?.ids.get(x.id),pick=i!==undefined,on=!pick||card.chosen(x);
  const time=pick&&on?h`<button class="trTimePick" data-a="trDraftTime:${i}" aria-label="修改${x.n}的時間，${x.t}">${x.t||'待定'}</button>`:x.t||'待定';
  return h`<li class="trDraftRow ${on?'':'trOff'}">
   <time>${time}</time><i>${ic(J.code(x.kind))}</i>
   <span><b>${x.n}</b><small>${[label,x.area||x.kind,x.dur?J.minutesLabel(x.dur):''].filter(Boolean).join(' · ')}${pin?h`<span class="trLocated" role="img" aria-label="已標記" title="已標記">${ic('pin')}</span>`:''}</small></span>
   ${pick?h`<button class="trTick" data-a="trChooseStop:${i}" aria-pressed="${on}" aria-label="選擇${x.n}"><span>${on?ic('check'):''}</span></button>`:''}
  </li>`
 }
 ACTS.trPreviewPage=n=>{
   const c=Sheet.top()?.itinerary;
   if(!c||+n<0||+n*7>=(c.keep?c.days.length:T.days(c.p)))return;
   c.page=+n;c.expanded=null;Sheet.refresh();
   const rail=$('#modal .trPreviewRail');
   rail?.scrollIntoView({block:'nearest'});$('.trPreviewRail button:not([disabled])')?.focus({preventScroll:true})
 };
 J.draftDays=(p,rows,keep,card)=>{
  const groups=new Map();
  for(const x of rows.slice().sort(T.compare)){
   if(!groups.has(x.d))groups.set(x.d,[]);
   groups.get(x.d).push(x)
  }
  const all=keep?[...groups.keys()].filter(d=>groups.get(d).some(x=>!keep.has(x.id))):T.dates(p);
  const start=(card?.page||0)*7,dates=card?all.slice(start,start+7):all;
  const first=dates.find(d=>groups.has(d));
  return h`${card?.header()||''}${card&&all.length>7?h`<div class="trPreviewRail">
    <button data-a="trPreviewPage:${card.page-1}" aria-label="前 7 天" ${attr('disabled',!start)}>${ic('left')}</button>
    <span>${day(dates[0])} – ${day(dates.at(-1))}</span>
    <button data-a="trPreviewPage:${card.page+1}" aria-label="後 7 天" ${attr('disabled',start+7>=all.length)}>${ic('right')}</button></div>`:''}
   <div class="trDraftDays">${dates.map(d=>{
   const stops=groups.get(d)||[],label=day(d)+' · '+T.cityAt(p,d).name;
   const optional=card?stops.filter(x=>card.ids.has(x.id)):[];
   const total=stops.filter(x=>!card||card.chosen(x)).length;
   const list=stops.length?h`<ol>${stops.map(x=>previewStop(x,keep,card))}</ol>
     ${optional.length>1?h`<button class="trChooseDay" data-a="trChooseDay:${d}">${optional.every(card.chosen)?'取消這天的建議':'全選這天的建議'}</button>`:''}
     ${keep&&optional.length&&!optional.some(card.chosen)?quiet('當天保留原行程'):''}`:quiet('保留空檔');
   return all.length===1?h`<h3>${label}</h3>${list}`:h`<details data-d="${d}"${attr('open',card?.expanded?card.expanded.has(d):first===d)}><summary>${label} <small>${total} 站</small></summary>${list}</details>`
  })}</div>`
 };

 function preview(p){
   const days=T.days(p),allocated=T.stats(p).budget,ai=p.mode==='online';
   const c=stagePlan(p,p.stops);
   const o={itinerary:c,capture:()=>c?.capture(),title:ai?'預覽 AI 行程':'預覽旅行計畫',trip:p,body:()=>{
    const q=c?.finalize()||p;
    return h`<div class="trPage trPreview">
    <div class="trStamp">
     <div><span class="over">BLUU ・ ${ai?'AI DRAFT':'TRIP'}</span>
      <h2>${p.name}</h2><p class="trBrief"><span>${span(p)}</span><span>${days} 天${days>1?' '+(days-1)+' 夜':''} · ${p.size} 人</span></p></div>
     <span aria-hidden="true">${img(p.ride==='電車'?'dy_train':'dy_flight')}</span>
    </div>
    ${p.stops.length?J.draftDays(p,c?.display()||p.stops,null,c):''}
    ${ai&&days>1?quiet(q.onlineNotice||'AI 已安排 '+q.onlineDay+' 天','spark'):''}
    ${J.aiReview(p,c?.off.size?q.stops.filter(x=>x.ai):null)}
    ${!ai&&p.cities.some(c=>!A.pins(c).length)?quiet('未收錄的地點可自行安排'):''}
    ${p.stops.length?quiet('請核對開放時間和班次'):''}
    <div class="trNumbers">${[[q.stops.length,'行程'],[q.pack.length,'行李'],[q.notes.length,'須知']].map(([x,n])=>h`<div><strong>${x}</strong><span>${n}</span></div>`)}</div>
    ${p.cities.map(c=>h`<p class="trCityLine">${ic('pin')}<b>${c.name}</b>${BluuAtlas.regionOf(c)||'待確認地區'}<small>${c.zone||'時區待確認'} · ${c.currency||'幣別待確認'}</small></p>`)}
    ${allocated?h`${head2('總預算　'+T.money(allocated,p.base))}<p>每日預算 ${T.money(allocated/days,p.base)}</p>`:quiet('預算可在帳本補登','wallet')}
   </div>`},foot:()=>h`${btn('close','回去修改','s')}${btn('trConfirm','建立手帳','','book')}`};
   Sheet.open(o)
 }
 J.preview=preview;
 ACTS.trConfirm=()=>{
  const o=Sheet.top(),p=o?.itinerary?.finalize()||o?.trip;if(!o?.trip||!p)return;
  try{J.store(p);if(parked&&Sheet.st.some(x=>x.resuming===parked))discard();J.show='all';go('book',p);toast('已建立「'+p.name+'」')}catch(e){toast(e.message)}
 };
 // A draft belongs to one picker. Typing and selecting are local, even if
 // the next screen offers online planning. No destination log is created.
 const cityKey=c=>c.key||c.cc+' '+c.name;
 const available=(c,rows)=>rows.find(r=>cityKey(r.c)===cityKey(c));
 const stampQuery=(v,target,ph)=>h`<label class="brSpotSearch">${ic('search')}<input data-i="${target}" value="${v}" type="search" placeholder="${ph}" aria-label="${ph}" maxlength="86" autocomplete="off" spellcheck="false" enterkeyhint="search"></label>`;
 const pickLabel=({c,pins},i)=>h`<article class="brPickedCity">
    <button data-a="trSpot:${i}" type="button"><small>${i+1}</small>${J.cityArt(c.key)}<span><b>${c.name}</b><em>${pins.length?pins.length+' 個景點':'選景點'}</em></span></button>
    <div>${i?icoBtn('trUp:'+i,'left','往前移動'+c.name):''}${icoBtn('trDropCity:'+i,'x','移除'+c.name)}</div>
  </article>`;
 function canPlan(rows){
   const dest=rows.map(r=>r.c.name);
   if(rows.length>40||dest.join('、').length>280)return toast('這條路線太長，請分開安排');
   if(new Set(dest).size!==dest.length)return toast('同名城市請分開安排');
   if(dest.some(n=>T.split(n).length!==1))return toast('請自行輸入城市簡稱');
   if(rows.flatMap(r=>r.pins).map(p=>p.n).join('、').length>900)return toast('景點太多，請分開安排');
   return true
 }
 function planCities(rows){
   if(!rows?.length||canPlan(rows)!==true)return;
   const all=rows.flatMap(r=>r.pins);
   return launch({cities:rows.map(r=>r.c),must:all.map(x=>x.n).join('、'),tags:K.uniq(all.map(x=>x.kind))})
 }
 function cityResult(o){
   const host=$('#trSpotResults');if(!host||o!==Sheet.top())return;
   const q=o.query.trim();
   o.choices=[];
   if(q&&A.pending(q,host,()=>cityResult(o)))return;
   host._atlas=null;
   const list=q?A.search(q,28):[...A.featured.values()];
   const cards=list.filter(c=>A.featured.has(c.key)),others=list.filter(c=>!A.featured.has(c.key));
   o.choices=others;
   const result=h`${cards.length?h`<div class="trCities all">${cards.map(c=>J.cityCard(c.key,!!available(c,o.cities)))}</div>`:''}
     ${others.length?h`<div class="brOtherCities">${others.map((c,i)=>h`<button data-a="trResultCity:${i}" type="button">
       ${ic(available(c,o.cities)?'check':'pin')}<span><b>${c.name}</b><small>${A.regionOf(c)} · ${c.zone}</small></span>${ic('right')}</button>`)}</div>`:''}
     ${!list.length?quiet('沒有結果，也可手動填寫'):''}
     ${q?h`<button class="brCityFree" type="button" data-a="trSpotFree">${ic('edit')}自行輸入目的地</button>`:''}`;
   host.innerHTML=val(result)
 }
 ACTS.trFindCity=(v,el)=>{
   const o=Sheet.top();if(!o?.cities||!el.isConnected)return;
   o.query=v;
   if(!o.composing)cityResult(o)
 };
 ACTS.trSpotFree=()=>{
   const o=Sheet.top();if(!o?.cities)return;
   const cities=o.cities.map(r=>r.c),all=o.cities.flatMap(r=>r.pins);
   const dest=cities.map(c=>c.name).concat(o.query.trim()).filter(Boolean).join('、');
   if(dest.length>280)return toast('城市名稱太長，請分開安排');
   const f=launch({dest,must:all.map(x=>x.n).join('、'),tags:K.uniq(all.map(x=>x.kind))});
   f.chosen=new Map(cities.map(c=>[c.name,c]))
 };
 function openAtlas(cities=[]){
   const o={title:'探索目的地',cities,query:'',choices:[],protected:true,
    body:()=>h`<div class="trPage brSpotHub">
      ${stampQuery(o.query,'trFindCity','搜尋城市或地區')}
      ${o.cities.length?h`<div class="brCityStrip" role="group" aria-label="選取的城市">${o.cities.map(pickLabel)}</div>`:''}
      <div id="trSpotResults" aria-live="polite"></div>
    </div>`,
    foot:()=>o.cities.length?btn('trPlanCities','安排旅行 · '+o.cities.length+' 城','wide','route'):btn('trSpotFree','自己輸入目的地','wide s','edit'),
    after(){
     const el=$('#modal [data-i="trFindCity"]');
     o.composing=false;
     el.oncompositionstart=()=>o.composing=true;
     el.oncompositionend=()=>{o.composing=false;ACTS.trFindCity(el.value,el)};
     cityResult(o);
     if(o.shiftTo!=null){
       const strip=$('.brCityStrip');
       const node=strip?.children[o.shiftTo];
       if(node)strip.scrollLeft=node.offsetLeft-strip.offsetLeft;
       o.shiftTo=null
     }
    },
    onClose(){o.query='';o.cities=[];o.choices=[]}
   };
   Sheet.open(o)
 }
 ACTS.trExplore=()=>openAtlas();
 ACTS.trUp=i=>{
  const o=Sheet.top(),a=o?.cities;
  if(!a?.[i]||!a[i-1])return;
  a.splice(i-1,0,a.splice(+i,1)[0]);o.shiftTo=+i-1;Sheet.refresh();
  const el=$('.brCityStrip')?.children[i-1];
  if(el)$(i>1?'[data-a^="trUp:"]':'[data-a^="trSpot:"]',el)?.focus({preventScroll:true})
 };
 ACTS.trDropCity=i=>{
  const o=Sheet.top();if(!o?.cities?.[i])return;
  o.cities.splice(+i,1);o.shiftTo=Math.min(+i,o.cities.length-1);Sheet.refresh()
 };
 ACTS.trPlanCities=()=>planCities(Sheet.top()?.cities);
 function paintSpots(o){
   const box=$('#modal .brPinList');if(o!==Sheet.top()||!box)return;
   const list=o.all.filter(x=>A.matches(x,o.filter));
   box.innerHTML=val(h`<div class="trTagList">${list.slice(0,o.limit).map(x=>check('trPin',x.n,o.marked.has(x.id),x.id))}</div>
     ${!list.length?quiet('找不到景點，換個名稱試試'):''}
     ${list.length>o.limit?btn('trMorePins','更多景點 · '+(list.length-o.limit),'s sm wide','down'):''}`)
 }
 function showCity(c,owner){
  if(!c)return;
  const row=available(c,owner?.cities||[]);
  const all=A.landmarks(c).filter(x=>T.split(x.n).length===1&&A.matchPin(c,x.n)?.id===x.id);
  const official=A.browse(c);
  const name=A.featured.has(c.key)?(c.key==='HongKong'?'Hong Kong':c.key):'';
  const o={title:c.name,city:c,owner,all,limit:14,marked:new Set((row?.pins||[]).map(x=>x.id)),filter:'',protected:true,
   body:()=>h`<section class="brSpot">
     <div class="trSpotHead">${J.cityArt(c.key)}<div>
       ${name&&name!==c.name?h`<h3>${name}</h3>`:''}
       <p>${A.regionOf(c)}${c.currency?' · '+c.currency:''}</p>
       ${!name&&c.zone?h`<p>時區 · ${c.zone}</p>`:''}
       ${official?link(official[1],official[0].length>11?'旅遊參考資料':official[0]):''}
     </div></div>
     ${all.length?h`<div class="brPinHeader"><h3>想逛哪些地方？</h3><span role="status">已選 ${o.marked.size}</span></div>
      ${all.length>10?stampQuery(o.filter,'trFindPin','找景點、區域或主題'):''}
      <div class="brPinList"></div>`:quiet('加入後可自行填寫景點')}
     ${!owner?h`<button data-a="trSpotAdd" class="brCityFree" type="button">${ic('plus')}再加一座城市</button>`:''}
   </section>`,
   foot:()=>h`${btn('trSpotWish','存願望','s','heart')}
      ${owner?btn('trSpotAdd',row?'更新景點':'加入路線','',row?'check':'plus'):btn('trFromCity','安排旅行','','plane')}`,
   after(){
     if(!all.length)return;
     paintSpots(o);
     $('.brPinList').onchange=e=>{
       const {value,checked,name}=e.target;if(name!=='trPin')return;
       if(checked)o.marked.add(value);else o.marked.delete(value);
       $('.brPinHeader span').textContent='已選 '+o.marked.size
     }
   }
  };
  Sheet.open(o)
 }
 const packPlace=o=>({c:o.city,pins:o.all.filter(x=>o.marked.has(x.id))});
 ACTS.trCity=k=>showCity(A.featured.get(k),Sheet.top()?.cities?Sheet.top():null);
 ACTS.trSpot=i=>showCity(Sheet.top()?.cities?.[i]?.c,Sheet.top());
 ACTS.trResultCity=i=>showCity(Sheet.top()?.choices?.[i],Sheet.top());
 ACTS.trSpotWish=()=>{const o=Sheet.top();if(o?.city)wishForm(o.city,packPlace(o).pins)};
 ACTS.trMorePins=()=>{
   const o=Sheet.top(),n=o.limit;o.limit+=14;paintSpots(o);
   $$('.brPinList input')[n]?.focus()
 };
 ACTS.trFindPin=v=>{const o=Sheet.top();o.filter=v;o.limit=14;paintSpots(o)};
 ACTS.trSpotAdd=()=>{
   const o=Sheet.top();if(!o?.marked)return;
   const item=packPlace(o),a=o.owner?.cities?.slice()||[];
   const i=a.indexOf(available(o.city,a)),j=i<0?a.length:i;
   a[j]=item;
   if(canPlan(a)!==true)return;
   if(!o.owner)return openAtlas(a);
   o.owner.cities=a;o.owner.query='';o.owner.shiftTo=j;o.owner.sc=0;
   Sheet.close();
   $('.brCityStrip button[data-a="trSpot:'+j+'"]')?.focus({preventScroll:true})
 };
 ACTS.trFromCity=()=>{
   const o=Sheet.top();if(o?.marked)planCities([packPlace(o)])
 };
 function wishForm(c,pins=[]){
  const preserve=!!Sheet.top()?.marked;
  return K.form('旅行願望',()=>h`${input('n','想去的地方',c?.name||'','text',{req:true})}${area('note','想看的風景',pins.map(x=>x.n).join('、'),'想拜訪的店、想拍的畫面…')}${input('url','參考網址',A.browse(c)?.[1]||'','url',{ph:'https://…',maxlength:1000})}`,v=>{
   const id=uid('wish');K.save('tripWish',{id,n:K.ensure(v.n),at:today(),note:v.note,url:K.validLink(v.url)});
   if(preserve){Sheet.close();toast('已加入旅行願望');return}
   Sheet.closeAll(true);ACTS.trWish()
  },{button:'加入願望清單',icon:'heart',protected:true})
 }
 ACTS.trAddWish=k=>wishForm(A.featured.get(k));
 ACTS.trWish=()=>Sheet.open({title:'旅行願望清單',protected:true,body:()=>{
  const list=DB.all('tripWish').filter(x=>T.validId(x.id));
  return h`${list.length?list.map(x=>h`<section class="trWish"><h3>${x.n}</h3><p>${x.note}</p>${x.url?link(x.url,'參考資料'):''}${row(btn('trWishPlan:'+x.id,'安排旅行','sm s','plane'),icoBtn('trForget:'+x.id,'trash','移除願望'))}</section>`):empty('heart','還沒有想去的地方','在這裡記下想去的城市或口袋名單。','trExplore','探索目的地')}`
 },foot:()=>h`${btn('trExplore','找城市','s','globe')}${btn('trAddWish','新增願望','','plus')}`});
 ACTS.trForget=id=>ask2('移除願望？','不會影響旅行行程。','移除',()=>{DB.del('tripWish',id);Sheet.refresh()});
 ACTS.trWishPlan=id=>{
  const x=DB.get('tripWish',id);if(!x)return;
  const city=[...A.featured.values()].find(c=>c.name===x.n);
  const pins=city&&T.split(x.note).map(s=>A.matchPin(city,s)).filter(Boolean);
  if(pins?.length&&pins.map(x=>x.n).join('、').length<=900)return planCities([{c:city,pins}]);
  launch({dest:x.n})
 };
})();

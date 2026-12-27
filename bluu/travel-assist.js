'use strict';
(()=>{
 const A=BluuAtlas,T=BluuTravel,J=BluuJournal,K=BluuKit;
 const {input,num,select,area,check,group,row,attr,quiet,tag,empty,link,form,amount,ensure}=K;
 const {work,go,url,state,sub,action,edit,item,remove,day,span,ticket,views,current,daysBar}=J;

 // Travel questions stay local. The planner has a separate consent step.
 const cleanAsk=n=>String(n||'').trim().toLowerCase().normalize('NFKC');
 const found=(q,p)=>{
   const m=cleanAsk(q).replace(/^(幫我|請問|我想知道|查詢|查看|找找|搜尋|幫我找)+/g,'').replace(/(在哪[裡裏兒]?|放哪[裡裏兒]?|放在哪裡|是什麼|時間|費用|[。? ]+)$/g,'');
   const hit=J.find?.(p,m).slice(0,4)||[];
   return hit
 };
 function answer(p,q){
   const currency=v=>T.money(v,p.base),due=T.prep(p),matches=q.match(/(?:day|第)\s*(\d{1,3}|[一二三四五六七八九十])/i);
   const dn=matches?+matches[1]||'零一二三四五六七八九十'.indexOf(matches[1]):0;
   const dayRef=dn?T.shift(p.start,dn-1):/今天|今日|明[天日]/.test(q)?T.shift(today(),/明/.test(q)?1:0):current(p);
   const ofType=(items,kind,sub,description,emptyText='目前還沒有資料。')=>[items.length?(description||'共 '+items.length+' 項')+'\n'+items.slice(0,6).map(kind).join('\n')+(items.length>6?'\n其他 '+(items.length-6)+' 項可展開查看。':''):emptyText,sub];
   if(/護照|入境|簽證|資格|警示|海關|疫苗/.test(q))return['請向官方核對入境條件，勾選只表示已讀','prep'];
   if(/求助|安全|緊急|走失|遺失/.test(q))return['安全卡可以離線查看自己登記的聯絡方式。','trSafety'];
   if(/花了|多少錢|帳本|支出|預算|花費|旅費/.test(q)){
    const x=T.stats(p);return['已記支出 '+currency(x.spent)+(x.budget?'，'+(x.left<0?'超出預算 ':'預算剩 ')+currency(Math.abs(x.left)):'，尚未設定預算')+'。預估費用與實際支出分開。','ledger']
   }
   if(/還沒帶|打包|沒裝|要帶|行李|漏帶|行囊/.test(q)){
    const back=/回程|回家/.test(q),list=p.pack.filter(x=>!x[back?'back':'done']);
    return ofType(list,x=>x.n+' × '+x.q+'　'+(item(p,'bins',x.bin)?.n||''),'pack',(back?'回程':'出發')+'還有 '+list.length+' 件待確認。','目前沒有待清點項目。')
   }
   if(/投票|選票/.test(q))return ofType(p.ballots||[],x=>x.n+' · '+Object.keys(x.picks||{}).length+' 份回覆','group');
   if(/集合|公告/.test(q))return ofType((p.posts||[]).filter(x=>q.includes(x.kind)).sort(T.compare),x=>[x.d,x.t,x.n].filter(Boolean).join(' '),'group');
   if(/分工|誰(帶|負責)/.test(q))return ofType(p.members,x=>x.n+' · '+p.pack.filter(y=>y.who===x.id).length+' 件行李、'+p.todo.filter(y=>y.who===x.id&&!y.done).length+' 項待辦','group');
   if(/準備|提醒|待辦|檢查|出發/.test(q)&&!/航班|車站|機票/.test(q))return ofType(p.todo.filter(x=>!x.done).sort(T.compare),x=>x.d+' '+x.n,'prep','準備清單已確認 '+due.n+' / '+due.total+' 項，還要留意這些待辦。','目前沒有待辦。準備清單已核對 '+due.n+' / '+due.total+' 項。');
   if(/延誤|機票|航班|航廈|飛機/.test(q))return ofType(p.files.filter(x=>x.type==='flight').sort(T.compare),x=>[x.d,x.t,x.n,x.status].filter(Boolean).join(' · '),'flight','已登記的航班，請向承運業者核對即時狀態。');
   if(/旅館|住宿|飯店/.test(q))return ofType(p.files.filter(x=>x.type==='hotel').sort(T.compare),x=>x.d+'　'+x.n,'hotel');
   if(/雨天|下雨|雨備/.test(q))return['可以比較室內行程，確認後才會變更安排。','trReplan:rain'];
   if(/天氣|氣溫|空氣|紫外線/.test(q))return[BluuWeather.summary(T.cityAt(p,dayRef),dayRef)||'選好城市，同意連線後就能查預報。','trWeather'];
   if(/衝突|重疊|來得及/.test(q)){
    const list=T.dates(p).filter(d=>T.issues(p,d).length);return[list.length?'找到 '+list.length+' 天有待核對時段。':'暫無重疊，請再確認班次和路程','trConflicts']
   }
   if(dn||/當天|今天|明天|今日|行程|去哪|安排/.test(q)){
    if(dayRef<p.start||dayRef>p.end)return['這天在手帳日期範圍外。這趟旅行共 '+T.days(p)+' 天。','route'];
    const list=J.byDay(p,dayRef);return ofType(list,x=>(x.t||'待定')+'　'+x.n,'trFocus:'+T.diff(p.start,dayRef),day(dayRef)+' · '+T.cityAt(p,dayRef).name,'這天還沒有安排。')
   }
   if(/攻略|分享|匯出|列印/.test(q))return['選擇章節，另存離線網頁、電子書或列印','trGuide'];
   const hits=found(q,p);if(hits.length)return['在這趟旅行找到\n'+hits.map(o=>[o.title,o.detail].filter(Boolean).join(' · ')).join('\n'),'trSearch'];
   return['問行程、行李或支出，也能加入草稿','trSearch']
 }
 const actions={trSafety:'開啟安全卡','trReplan:rain':'比較雨天備案',trWeather:'查天氣',trConflicts:'查看行程檢查',trSearch:'搜尋手帳',trGuide:'製作攻略書'};
 const samples=['第一天去哪裡','行李還沒帶什麼','還有什麼待辦','行程重疊嗎','預算還剩多少','下雨怎麼辦','旅伴分工','航班確認','整理公告'];
 function linkTo(p,key){
  if(views.has(key))return jump(url(key,p),views.get(key).icon,'前往'+views.get(key).label);
  if(/^trFocus:\d+$/.test(key))return jump(key,'route','查看整天行程');
  return Object.hasOwn(actions,key)?jump(key,'right',actions[key]):''
 }
 function ask(p=work()){
  const history=Array.isArray(p.dialogue)?p.dialogue.slice(-30):[];
  const o={title:'詢問布嚕',protected:true,body:()=>h`
    <div class="trAssistantTitle">${img('s_think')}<span><b>${p.name}</b><small>本機整理 · 只查這趟旅行</small></span></div>
    ${btn('trPlanAI:ask','AI 安排行程','wide','spark')}
    <div class="trPrompts">${samples.map((n,i)=>chip('trPrompt:'+i,n,false))}</div>
    <form class="bkForm" id="trTalk" data-s="trAskSend">
     ${area('q','想查什麼？','','例如　第二天的安排',440,2,true)}
     ${check('save','將這次問答留在這本手帳',false)}
     ${row(btn('sub:trTalk','查詢','','paw'),btn('trAskDraft','加入草稿','s','plus'))}
     <div id="trReply" role="status"></div>
    </form>
    ${history.length?h`<details><summary>以前的問答 · ${history.length}</summary>
     ${history.slice().reverse().map(x=>h`<article class="trAnswer"><b>${x.q}</b><p>${x.a}</p><small>${x.d} · 當時的紀錄</small></article>`)}
     ${btn('trAskWipe','清除這本的問答','s sm warn','trash')}</details>`:''}
    ${quiet('僅本機保留最近 30 則，不附在攻略') }`,
    capture:()=>{o.copy=$('#trTalk')},after:()=>{if(o.copy){$('#trTalk').replaceWith(o.copy);o.copy=null}}
  };Sheet.open(o)
 }
 ACTS.trPlanAsk=()=>ask();
 ACTS.trPrompt=i=>{const f=$('#trTalk');f.elements.q.value=samples[i];f.elements.save.checked=false;f.requestSubmit()};
 ACTS.trAskSend=(v,f)=>{
   const p=work(),n=v.q.trim();if(!n||!p)return;
   if(J.planIntent(n))return J.planWithAI(n);
   const [a,k]=answer(p,n);let tip='';
   if(v.save){
     try{const q=T.copy(p);q.dialogue=[...(q.dialogue||[]).slice(-29),{q:n,a,d:today()}];J.store(q);UI.render();tip='已留下這次問答';f.elements.save.checked=false}
     catch{tip='這次未儲存，請檢查本機空間。'}
   }
   f.querySelector('#trReply').innerHTML=val(h`<article class="trAnswer"><b>${n}</b><p>${a}</p>${linkTo(p,k)}<small>${tip}</small></article>`);
   f.querySelector('#trReply').scrollIntoView({block:'nearest',behavior:'auto'})
 };
 ACTS.trAskDraft=()=>{
   const p=work(),q=$('#trTalk').elements.q.value.trim();
   if(!q)return ACTS.trImport();
   try{J.importPreview(p,J.parse(q,p,current(p)))}catch(e){toast(e.message)}
 };
 ACTS.trAskWipe=()=>ask2('清除這本的問答？','旅程、行李和照片都會保留。','清除',()=>action(q=>{q.dialogue=[]},{all:true,after:()=>ask()}));
 Object.assign(J,{answer})
})();

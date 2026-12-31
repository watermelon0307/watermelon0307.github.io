'use strict';
/* Build results on demand. Entries have a display value and a callable that
   stays in memory. User-entered text is never parsed as a command. */
const BluuFind=window.BluuFind=(()=>{
 const K=BluuKit,J=BluuJournal,T=BluuTravel;
 const sections=[['stops','行程','route','trStop','route'],['files','票券','pass','trFile','travelbook'],['pack','行李','suitcase','trPack','pack'],
   ['bins','行李箱','suitcase','trBin','pack'],['todo','待辦','check','trTodo','prep'],['notes','須知','safePin','trNote','prep'],
   ['ledger','帳本','wallet','trCharge','ledger'],['places','收藏景點','pin','trPlace','map'],['photos','相冊','photo','trPhoto','shots'],
   ['entries','旅行日記','book','trEntry','shots'],['pilgrims','巡禮','camera','trStory','shots'],['posts','旅伴','pals','trGroupPost','group'],['ballots','投票','pals','trBallotShow','group']];
 // Plain ASCII and unified Han text already have their normal form. Keep
 // compatibility folding for fullwidth digits, kana, symbols and accents.
 function fold(value){
   let s=String(value||'');
   const ordinary=!/[^\x00-\x7f·\u3400-\u9fff]/.test(s);
   if(!ordinary||/[A-Z]/.test(s))s=s.toLowerCase();
   if(!ordinary)s=s.normalize('NFKC');
   return /[臺裏「」《》"“”]/.test(s)?s.replace(/臺/g,'台').replace(/裏/g,'裡').replace(/[「」《》"“”]/g,''):s
 }
 const plain=x=>typeof x==='string'?x:typeof x==='number'?String(x):'';
 function join(...a){
  let out='';
  for(const x of a){
   const s=plain(x);
   if(s)out+=out?' · '+s:s
  }
  return out
 }
 const terms=q=>fold(q).trim().split(/\s+/).filter(Boolean);
 const result=(group,icon,title,detail,run,more='')=>({group,icon,title:plain(title),detail:plain(detail),run,more,_fold:null,_title:null});
 const textFor=r=>r._fold??=fold(join(r.title,r.detail,r.group,r.more));
 const hasTerms=(s,t)=>{
   for(let i=0;i<t.length;i++)if(!s.includes(t[i]))return false;
   return true
 };
 const match=(r,t)=>hasTerms(textFor(r),t);
 function runAction(a){
   const [k,...v]=a.split(':');if(!Object.hasOwn(ACTS,k))return;
   const b=document.createElement('button');b.dataset.a=a;ACTS[k](...v,b)
 }
 function links(p,t,prefix=false){
   const out=[];
   const go=(key,cmd,x)=>{
     const source=T.root(p.id);if(!source)return toast('已移除這趟旅行');
     if(T.date(x.d)&&x.d>=p.start&&x.d<=p.end)J.state(source).day=T.diff(p.start,x.d);
     if(UI.tab!=='travel'||UI.arg!==p.id)J.go(key,source);
     if(cmd)ACTS[cmd](x.id)
   };
   const test=r=>{if(match(r,t))out.push(r)};
   if(prefix)test(result('旅行','suitcase',p.name,join(J.span(p),p.cities.map(c=>c.name).join('、')),()=>J.go('book',p)));
   for(const [k,n,i,cmd,key]of sections)for(const x of p[k]||[]){
    if(!T.validId(x.id))continue;
    let origin='';
    if(k==='pack')origin=join(J.item(p,'bins',x.bin)?.n,x.place);
    if(k==='files')origin=join(J.fileMenu(x.type)[0],x.status);
    if(k==='ledger')origin=T.money(x.value,p.base);
    const desc=join(prefix?p.name:'',x.d,x.t,origin,x.city,x.story,x.where,x.address,x.shop,x.gate,x.note,x.body);
    const extra=join(x.area,x.kind,x.whoFor,x.carrier,x.store,x.from,x.to,x.model,x.menu,x.contact,x.via,x.guide,x.breakfast,x.line,x.where,x.why,x.platform,x.room,x.caption);
    test(result(n,i,x.n,desc,()=>go(key,cmd,x),extra))
   }
   return out
 }
 J.find=(p,q)=>terms(q).length?links(p,terms(q)):[];
 const providers=new Map();
 const enabled=k=>k==='trip'?BluuApps.allowed('travel'):k==='food'?!BluuApps.hidden(3):k==='collect'?!BluuApps.hidden(2)||!BluuApps.hidden(5):true;
 const cache=new Map();
 // Save just the current search position, never a result, callback or copy of
 // the underlying records. A return always rebuilds against current permissions.
 let trail=null,timer;
 function forget(){
   if(!trail)return;
   clearTimeout(timer);trail=null;$('#brTrail')?.remove();window.BluuBreeze?.after()
 }
 function clear(){cache.clear();forget()}
 function permitted(x){
   return x&&x.epoch===Vault.epoch&&x.demo===DB.useDemo&&!BluuSpace.privateView()&&
     !document.hidden&&!window.BluuShell?.covered&&Date.now()<x.until&&
     (!x.trip||enabled('trip')&&T.root(x.trip))
 }
 function offer(x){
   if(!permitted(x)||$('#apFinder')||UI.tab==='safe'||Edit.on||Player.on||Cook.on)return;
   forget();trail=x;timer=setTimeout(forget,Math.max(0,x.until-Date.now()));
   const node=document.createElement('div');
   node.id='brTrail';node.className='noPrint';
   node.innerHTML=val(h`<button type="button" data-a="brBack">${ic('left')}返回搜尋${ic('search')}</button>
     <button type="button" data-a="brClear" aria-label="結束這次搜尋">${ic('x')}</button>`);
   if(UI.tab==='house'&&!UI.sub||UI.tab==='home'){
     $('#layout').append(node);node.classList.add('overStage')
   }else $('#sheet').prepend(node)
 }
 function resume(x){
   forget();if(!permitted(x)||Sheet.st.length||Edit.on||Player.on||Cook.on)return;
   panel(x.trip?T.root(x.trip):null,x.query,x)
 }
 function move(tab,sub,arg,back){
   const x=trail;if(!x)return;
   forget();
   if(back&&x.origin[0]===tab&&x.origin[1]===sub&&x.origin[2]===arg)return ()=>resume(x)
 }
 ACTS.brBack=()=>resume(trail);
 ACTS.brClear=()=>{forget();const t=$('#page h1');if(t){t.tabIndex=-1;t.focus({preventScroll:true})}};
 window.addEventListener('bluu:covered',clear);
 const add=(id,n,query)=>{cache.delete(id);providers.set(id,{n,query})};
 DB.subs.push(k=>{
   cache.clear();
   if(k==='sync'||k==='pref/hideSummary'||k==='pref/spacePaused'||k==='pref/hiddenTools'||trail&&!permitted(trail))forget()
 });
 window.addEventListener('pagehide',clear);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clear()});
 const stamp=()=>[DB.revision,DB.useDemo,Vault.epoch,today(),BluuApps.data.size].join('/');
 // Large sources are iterable, so the panel can yield between batches.
 // Programmatic searches still return a complete array synchronously.
 function stream(key,name,rows){
   add(key,name,t=>Array.from(rows(t)));
   providers.get(key).rows=rows
 }
 add('tools','應用',()=>{
   return BluuApps.activeList().map(x=>{
     const row=result('應用',x.icon,x.n,BluuApps.description(x),()=>runAction(x.act),BluuApps.synonyms(x));
     row.tool=x.id;return row
   })
 });
 stream('log','健康',function*(){
   const a=Health.combined(),hidden=new Set(DB.pref('hiddenTools',[]));
   for(const kind of Object.keys(JOURNALS))if(!BluuApps.allowed('h_'+kind))hidden.add(kind);
   if(!BluuApps.allowed('table'))hidden.add('餐桌');
   if(!BluuApps.allowed('move'))hidden.add('運動');
   if(!BluuApps.allowed('walk'))hidden.add('步數');
   if(BluuApps.hidden(3))for(const k of ['餐桌','料理'])hidden.add(k);
   if(BluuApps.hidden(5))for(const k of ['運動','步數'])hidden.add(k);
   for(const kind of Vault.kinds)if(Vault.locked(kind))hidden.add(kind);
   for(const x of a){
    if(hidden.has(x.kind))continue;
    const name=Object.hasOwn(JOURNALS,x.kind)?JOURNALS[x.kind]:null;
    const open=()=>{
      if(name&&T.validId(x.id)){
       if(Vault.locked(x.kind))return toast('請先解鎖');
       if(BluuFind.openLog?.(x))return;
       return ACTS.log2(x.kind,x.id)
      }
      if(x.action&&['運動','步數','餐桌','料理'].includes(x.kind))return runAction(x.action);
      if(x.kind==='運動')return UI.go('move','log');
      if(x.kind==='步數'&&x.d===today())return ACTS.steps();
      if(x.kind==='餐桌')return UI.go('kitchen','plan');
      UI.go('health','timeline')
    };
    if(!name&&!['運動','步數','餐桌','料理'].includes(x.kind))continue;
    const n=name?name[0]:x.kind;
    yield result('健康',name?.[1]||'pulse',join(n,x.tag,x.value),join(x.d,x.t,x.note),open,x.files?.map(a=>a.n).join(' '))
   }
   if(BluuApps.allowed('remind'))for(const x of DB.all('remind'))if(!Vault.locked(x.kind)&&!Health.hidden(x.kind)&&BluuApps.allowed('h_'+x.kind))yield result('提醒','bell',x.name,join(x.date,x.time),()=>ACTS.reminders());
 });
 add('trip','旅行',t=>T.list().flatMap(p=>links(p,t,true)));
 stream('food','廚房',function*(){
   function* rows(table){
    for(const x of DB.all(table))if(T.validId(x.id)&&!DB.isDemo(table,x.id))yield x
   }
   if(BluuApps.allowed('pantry'))for(const x of rows('fridge')){
     const d=Pantry.find(x.n);
     yield result('冰箱','stack',x.n,join(x.brand,x.z,x.exp,nq(x.q,x.u),x.note),()=>ACTS.fitem(x.id),
      join(x.spec,x.buy,d?.n,d?.en,d?.ja,d?.ko,d?.alias?.join(' ')))
   }
   if(BluuApps.allowed('shop'))for(const x of rows('shop'))yield result('採買','pantryBag',x.n,join(x.done?'已採買':'待採買',nq(x.q,x.u)),()=>UI.go('kitchen','shop'));
   if(BluuApps.allowed('mealbook'))for(const x of rows('diary'))yield result('飲食手帳','camera',x.title,join(x.d,x.time,x.note,x.meal||x.m),()=>ACTS.dyopen(x.id));
   if(BluuApps.allowed('food'))for(const x of Pantry.rows)yield result('食材','harvest',x.n,join(x.en,x.ja,x.ko),()=>ACTS.foodOpen(x.id,'market'),join(x.alias.join(' '),x.look,x.region,x.flavor));
   if(BluuApps.allowed('recipes'))for(const x of allRecipes())if(T.validId(x.id)&&!avoid(x).length)yield result('食譜','pot',x.n,join(x.cu,x.min?x.min+' 分鐘':''),()=>ACTS.recipe(x.id),x.ing?.map(a=>a.n).join(' '));
 });
 add('collect','小屋',()=>{
  const a=[];
  if(BluuApps.allowed('collect'))for(const x of BluuBook.byId.values())if(T.validId(x.id))a.push(result('圖鑑','album',x.name,join(x.code,BluuBook.groups[x.cat]?.[0]),()=>UI.go('collection','view',x.id)));
  if(BluuApps.allowed('move'))for(const x of allCourses())if(T.validId(x.id))a.push(result('課程','move',x.n,join(x.sub,x.scene),()=>ACTS.course(x.id)));
  return a
 });
 // Shared by local search and the assistant. Parse only explicit requests.
 // Keep the date on the draft in case the user opens its card tomorrow.
 const clean=q=>fold(q).replace(/[。!?！？]+$/,'').trim().replace(/^(?:(?:布嚕|請|幫我|新增|登記|記下|記錄|設定|設置|設個|設一個)\s*)+/g,'');
 function quickDraft(q){
  const t=clean(q);
  if(BluuApps.allowed('cookTimer')){
   const m=t.replace(/\s+/g,'').match(/^(?:料理|廚房|烹飪|煮飯)?(?:計時(?:器)?|倒數(?:計時)?)(?:(\d{1,3})分鐘?)?(?:(\d{1,4})秒鐘?)?$/);
   if(m){
    const a=+(m[1]||0),b=+(m[2]||0),total=a*60+b;
    if(total>0&&total<=43200&&(!m[1]||b<60)){
     const minute=Math.floor(total/60),second=total%60;
     return {id:'cookTimer',icon:'timer',title:'計時 · '+(minute?minute+' 分':'')+(second?(minute?' ':'')+second+' 秒':''),detail:'確認後才開始倒數',
       open:done=>BluuCooking.timer.show({minute,second},done)}
    }
   }
  }
  const times=t.match(/^(昨晚|昨天|今天|今日)?\s*(睡眠|午睡|睡覺|睡了|睡|夜間睡眠)?\s*([01]?\d|2[0-3]):([0-5]\d)\s*(?:到|至|~|–|—|-)\s*([01]?\d|2[0-3]):([0-5]\d)$/);
  if(times&&(times[2]||times[1]==='昨晚')&&BluuApps.allowed('h_sleep')){
   const from=times[3].padStart(2,'0')+':'+times[4],to=times[5].padStart(2,'0')+':'+times[6];
   const nap=times[2]==='午睡';
   // Explicit day prefixes describe the start. Without one, use the last wake date.
   const when=times[1]?addDay(today(),(/昨/.test(times[1])?-1:0)+(from>to?1:0)):today();
   const span=SleepSpan.compute(when,from,to);
   if(span&&when<=today())return {id:'h_sleep',icon:'moon',title:(nap?'午睡':'睡眠')+' · '+from+' – '+to,detail:when+' 起床 · '+duration2(span.minutes),
     open:done=>ACTS.log2('sleep','',{tag:nap?'午睡':'夜間睡眠',bedTime:from,t:to,d:when},done)}
  }
 }
 const commands=q=>{
  const a=[],t=clean(q),draft=quickDraft(q),how=window.BluuGuide?.intent(q);
  if(how)a.push(result('操作說明','vHelp',how[0],how[1],()=>runAction(how[2])));
  if(how?.[2]==='vwGuideRead:ai')return a;
  const direct=window.BluuButler?.shortcut(q);
  if(direct&&!BluuSpace.privateView()){
     if(direct==='trResumeHere'){
       if(enabled('trip')&&J.hasParkedTrip?.())a.push(result('快捷操作','plane','繼續旅行草稿','接著填寫暫放的旅行',()=>runAction(direct)))
     }else if(BluuApps.allowed('agenda')){
       const single=direct==='dyOne';
       a.push(result('快捷操作',single?'cal':'check',single?'一次一件':'今天做過的事',
         single?'從今天的安排挑一件':'查看已勾選的日常事項',()=>runAction(direct)))
     }
  }
  // A request to resume a trip is never a destination, including when
  // no draft is available or when the application is hidden.
  if(direct==='trResumeHere')return a;
  if(draft)a.push(result('快捷草稿',draft.icon,draft.title,draft.detail,()=>draft.open()));
  const m=t.match(/^(?:剛剛)?(?:喝了?|飲水|喝水|水)\s*(\d{1,4})\s*(?:ml|毫升|cc|ml的水)?\s*水?$/i);
  if(m&&Number(m[1])>0&&Number(m[1])<=3000&&!Health.hidden('water'))a.push(result('快捷草稿','drop','飲水 · '+m[1]+' mL','先確認時間與容量，再儲存',()=>ACTS.cup(m[1])));
  const d=!draft&&t.match(/^(心情|日記|夢境|症狀|用藥|月汐|看診|就醫|睡眠|提醒|皮膚|刷牙)(?:[ :]+(.*))?$/);
  if(d){
   const kind=({心情:'mood',日記:'journal',夢境:'dream',症狀:'symptom',用藥:'med',月汐:'period',看診:'visit',就醫:'visit',睡眠:'sleep',提醒:'remind',皮膚:'skin',刷牙:'oral'})[d[1]];
   if(kind==='remind'||BluuApps.allowed('h_'+kind))a.push(result('快捷草稿','plus','新增'+d[1],'開啟表單，確認後才會儲存',()=>kind==='remind'?ACTS.remindNew('habit'):ACTS.log2(kind,'',{note:d[2]||''})))
  }
  const target=t.match(/^(?:去|旅行|旅遊|出發到|想去|規劃旅行)\s*([^\d]{1,28})(?:旅行|旅遊|玩)?$/);
  if(enabled('trip')&&J.planIntent(q)){
   const v=J.planPrefs(q),text=[v.dest,v.start,v.end||(v.draftDays?v.draftDays+' 天':'')].filter(Boolean).join(' · ');
   a.push(result('快捷草稿','plane','AI 安排行程',text||'先核對地點和日期',()=>J.requestPlan(q)))
  }else if(target&&enabled('trip')){
   const city=target[1].replace(/(玩|旅行|旅遊)$/,'').trim();
   if(city)a.push(result('快捷草稿','plane','規劃到'+city+'的旅行','可自行更改日期、地點和人數',()=>J.launch({dest:city})))
  }
  return a
 };
 const mark=(text,t)=>{
   const a=String(text||''),s=t.filter(x=>x&&!/[<>]/.test(x)).sort((a,b)=>b.length-a.length).find(x=>a.toLowerCase().includes(x));
   if(!s)return a;
   const i=a.toLowerCase().indexOf(s);return h`${a.slice(0,i)}<mark>${a.slice(i,i+s.length)}</mark>${a.slice(i+s.length)}`
 };
 function* collect(q,which,p,t,version){
  if(!t.length)return [];
  if(p)return links(p,t);
  const out=which?[]:commands(q);
  let count=0;
  for(const [key,provider]of providers)if(enabled(key)&&(!which||which===key)){
    const secondary=[];
    // No unlocked records, requests or trip files enter the reusable index.
    const reusable=['tools','log','food','collect','daily','life'].includes(key)&&!Vault.open.size,entry=reusable&&cache.get(key);
    const reuse=entry&&entry.stamp===version;
    const rows=reuse?entry.rows:(provider.rows||provider.query)(t);
    const collecting=reusable&&!reuse&&!Array.isArray(rows)?[]:null;
    for(const row of rows){
      if(collecting)collecting.push(row);
      if(match(row,t)){
       const title=row._title??=fold(row.title);
       (hasTerms(title,t)?out:secondary).push(row)
      }
      if(++count%128===0)yield
    }
    if(reusable&&!reuse&&version===stamp())cache.set(key,{stamp:version,rows:collecting||rows});
    for(const row of secondary)out.push(row)
  }
  return out
 }
 function search(q,which,p){
  const job=collect(q,which,p,terms(q),stamp());
  let step;
  do{step=job.next()}while(!step.done);
  return step.value
 }
 const PAGE=35;
 // Suggestions are tool identifiers or local examples. Never put past
 // searches, document excerpts or any saved values on the starting screen.
 const ideas=[
   ['h_water','drop','喝水 200 ml'],['cookTimer','timer','計時 5 分鐘'],
   ['tripAI','plane','規劃東京旅行 3 天'],['h_sleep','moon','昨晚 23:10 到 07:15']
 ];
 function welcome(dlg){
   const app=BluuApps,kind=dlg.kind;
   const start=BluuSpace.soon().filter(k=>app.allowed(k)).slice(0,4);
   const pick=start.length?start:app.shortcuts().slice(0,4);
   if(kind&&kind!=='tools'){
     const label=providers.get(kind)?.n||'這個範圍';
     return h`<div class="vwSearchScope">${ic('search')}<h3>搜尋${label}</h3>
       <small>輸入名稱或日期</small>${scopeReset()}</div>`
   }
   const apps=pick.map(id=>app.data.get(id)).filter(x=>x&&app.allowed(x.id));
   const prompts=kind?[]:ideas.filter(([key])=>app.allowed(key));
   return h`<div class="vwSearchStart">
     ${apps.length?h`<h3>${start.length?'最近使用':'首頁捷徑'}</h3>
       <div class="vwSearchTools">${apps.map(x=>h`<button type="button" aria-label="${x.n}" data-a="vwFindOpen:${x.id}">
         ${app.art(x)}<b>${BluuDesk.label(x.id)}</b></button>`)}</div>`:''}
     ${prompts.length?h`<h3>試試這樣說</h3><div class="vwSearchIdeas">
      ${prompts.map(([key,icon,n])=>h`<button type="button" data-a="vwFindIdea:${key}">${ic(icon)}<span>${n}</span>${ic('vArrow')}</button>`)}
     </div>`:''}
     <small class="vwLocal">${ic('safePin')}只查本機已開放的內容</small>
    </div>`
 }
 const scopeReset=()=>h`<button class="vwResetScope" type="button" data-a="apScope:">搜尋全部範圍${ic('right')}</button>`;
 const blank=scope=>h`<div class="vwSearchScope">${img('dy_more')}
   <h3 role="status">沒有符合的項目</h3><small>${scope?'範圍內沒有相符內容':'換個詞或減少關鍵字'}</small>
   ${scope?scopeReset():''}
   </div>`;
 function panel(p=null,q='',position=null){
  forget();
  let saved=position;
  const dlg={
   title:p?'搜尋這趟旅行':'在布嚕搜尋',protected:true,stagePause:true,list:[],query:q,trip:p?.id||'',kind:saved?.kind||'',count:saved?.count||PAGE,
   body:()=>h`<form class="bkForm" data-s="apQueryFirst" id="apFinder" role="search">
    <div class="apQueryBar"><div class="vwSearchHead">
      ${ic('search')}<input name="q" type="search" data-i="apQuery" value="${dlg.query}" maxlength="120" autocomplete="off" spellcheck="false"
       enterkeyhint="search" aria-label="${p?p.name:'搜尋應用與生活紀錄'}" aria-controls="apHitList" placeholder="${p?'行程、日期或物品':'應用、生活紀錄、物品…'}">
      <button type="button" data-a="vwFindClear" aria-label="清除搜尋" ${K.attr('hidden',!dlg.query)}>${ic('x')}</button>
    </div>
    ${p?'':h`<div class="trPrompts" id="apScopes" role="group" aria-label="搜尋範圍"></div>`}</div>
    <div id="apHitList" class="apHits"></div></form>`,
   after:()=>{
    const f=$('#apFinder'),i=f.elements.q;
    dlg.composing=false;
    i.addEventListener('compositionstart',()=>{dlg.composing=true});
    i.addEventListener('compositionend',()=>{dlg.composing=false;if(i.isConnected)ACTS.apQuery(i.value)});
    f.onkeydown=e=>{
     if(e.isComposing||e.keyCode===229||dlg.composing||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
     const b=e.target,x=b===i,scope=b.closest('#apScopes');
     let next;
     if(scope&&['ArrowRight','ArrowLeft'].includes(e.key)){
       next=e.key==='ArrowRight'?b.nextElementSibling:b.previousElementSibling
     }else if(!scope&&['ArrowDown','ArrowUp'].includes(e.key)){
       const down=e.key==='ArrowDown',all=$$('#apHitList button:not(.vwPin)');
       const row=b.closest('.vwAppHit')?.querySelector('.apHit')||b;
       next=x?(down?all[0]:null):all[all.indexOf(row)+(down?1:-1)]||(!down?i:null)
     }else if(b.closest('.vwAppHit')){
       if(e.key==='ArrowRight')next=b.closest('.vwAppHit').querySelector('.vwPin');
       if(e.key==='ArrowLeft')next=b.closest('.vwAppHit').querySelector('.apHit')
     }
     if(next){e.preventDefault();next.focus({preventScroll:true});next.scrollIntoView({block:'nearest',inline:'nearest'})}
    };
    dlg.draw();
    if(!dlg.query)i.focus({preventScroll:true})
   },
   onClose:()=>{saved=null;dlg.cancel();dlg.list=[];dlg.query='';dlg.tokens=[];clear()},
   scopes(){
    if(p)return;
    const el=$('#apScopes'),picks=[['','全部'],...[...providers].filter(([id])=>enabled(id)).map(([id,x])=>[id,id==='collect'&&BluuApps.hidden(2)?'課程':x.n])];
    if(!picks.some(([k])=>k===dlg.kind))dlg.kind='';
    const signature=JSON.stringify(picks);
    if(!el.children.length||signature!==dlg.signature){
      el.innerHTML=val(picks.map(([k,n])=>h`<button type="button" class="chip" data-a="apScope:${k}">${n}</button>`));
      dlg.signature=signature
    }
    for(const b of el.children){
      const active=b.dataset.a==='apScope:'+dlg.kind;
      if(b.getAttribute('aria-pressed')!==String(active)){
        b.setAttribute('aria-pressed',String(active));
        if(active&&dlg.kind)b.scrollIntoView({block:'nearest',inline:'nearest'})
      }
    }
   },
   cancel(){
    clearTimeout(dlg.next);
    dlg.job=null;dlg.enter=false
   },
   draw(){
    dlg.cancel();
    dlg.scopes();
    dlg.tokens=terms(dlg.query);
    const target=$('#apHitList');
    $('#apFinder [data-a=vwFindClear]').hidden=!dlg.query;
    const box=$('#modal .body');
    if(box.scrollTop)box.scrollTop=0;
    const n=DB.all('care').length+DB.all('diary').length+DB.all('fridge').length+DB.all('shop').length;
    dlg.stamp=stamp();
    const job=dlg.job=collect(dlg.query,dlg.kind,p,dlg.tokens,dlg.stamp);
    const advance=()=>{
     if(dlg.job!==job||!target.isConnected||Sheet.top()!==dlg)return;
     // If a record or lock changed while waiting, the old result and any
     // pending Enter are both obsolete. Resolve against current data.
     if(dlg.stamp!==stamp())return dlg.draw();
     const until=performance.now()+7;
     let step;
     do{step=job.next()}while(!step.done&&(n<1500||performance.now()<until));
     if(!step.done){
       if(!target.hasAttribute('aria-busy')){
         dlg.list=[];
         target.setAttribute('aria-busy','true');
         target.innerHTML=val(K.quiet('正在搜尋…','search'))
       }
       dlg.next=setTimeout(advance,0);
       return
     }
     dlg.job=null;dlg.list=step.value;
     target.removeAttribute('aria-busy');
     dlg.paint(target);
     if(saved){
       const old=saved;saved=null;
       if(dlg.query===old.query&&dlg.kind===old.kind&&!dlg.enter){
         const scopes=$('#apScopes');
         if(scopes)scopes.scrollLeft=old.left;
         const i=Math.min(old.index,dlg.list.length-1);
         const hit=$('[data-a="apHit:'+i+'"]',target);
         box.scrollTop=old.scroll;
         if(hit){
           hit.focus({preventScroll:true});
           const r=hit.getBoundingClientRect(),b=box.getBoundingClientRect();
           const edge=$('.apQueryBar',box).getBoundingClientRect().bottom;
           if(r.bottom>b.bottom||r.top<edge)box.scrollTop+=r.top-(edge+b.bottom-r.height)/2
         }else $('#apFinder input').focus({preventScroll:true})
       }
     }
     if(dlg.enter&&!dlg.composing)ACTS.apQueryFirst()
    };
    advance()
   },
   paint(target){
    target.innerHTML=val(!dlg.tokens.length?(p?K.quiet('搜尋行程、行李與回憶','search'):welcome(dlg)):
     !dlg.list.length?blank(!p&&dlg.kind):
      h`<span class="apMoreHits" role="status">找到 ${dlg.list.length} 項</span>${dlg.rows(0)}`)
   },
   rows(start){
    const end=Math.min(dlg.list.length,dlg.count),out=[],pinned=BluuApps.shortcuts();
    for(let i=start;i<end;i++){
      const r=dlg.list[i];
      if(dlg.list[i-1]?.group!==r.group)out.push(h`<h3>${r.group}</h3>`);
      const tool=r.tool&&BluuApps.data.get(r.tool);
      const hit=h`<button class="apHit" type="button" data-a="apHit:${i}">
         ${tool?BluuApps.art(tool):h`<i>${ic(r.icon)}</i>`}
         <span><b>${mark(r.title,dlg.tokens)}</b>${r.detail?h`<small>${mark(r.detail,dlg.tokens)}</small>`:''}</span>${tool?'':ic('right')}</button>`;
      if(!tool){out.push(hit);continue}
      const home=pinned.includes(tool.id),label=home?'調整首頁位置':'放到首頁';
      out.push(h`<div class="vwAppHit">${hit}
         <button class="vwPin" type="button" data-a="vwPin:${i}" title="${label}" aria-label="${tool.n}，${label}" data-home="${String(home)}">${ic(home?'vToday':'plus')}</button>
       </div>`)
    }
    if(end<dlg.list.length)out.push(h`<button type="button" class="btn s wide sm" data-a="apNextPage">更多結果</button>`);
    return h`${out}`
   },
   fresh(){
    if(dlg.composing||dlg.job)return false;
    if(dlg.stamp===stamp())return true;
    // Never act on an index from an earlier database or a newly locked journal.
    if(p&&T.root(p.id)!==p){Sheet.close();toast('旅行已更新，請重新搜尋');return false}
    dlg.count=PAGE;dlg.draw();toast('搜尋結果已更新，請重新選擇');return false
   }
  };
  Sheet.open(dlg)
 }
 ACTS.vwFindClear=()=>{
   const o=Sheet.top(),i=$('#apFinder input');if(!o?.fresh||!i||o.composing)return;
   i.value='';ACTS.apQuery('');i.focus({preventScroll:true})
 };
 ACTS.vwFindOpen=id=>{
   const o=Sheet.top();
   if(o?.tokens?.length||!o?.fresh?.()||!BluuApps.allowed(id))return;
   const t=BluuApps.data.get(id);if(!t)return;
   Sheet.closeAll(true);runAction(t.act)
 };
 ACTS.vwFindIdea=id=>{
   const o=Sheet.top(),i=$('#apFinder input'),idea=ideas.find(([key])=>key===id);
   if(!idea||!o?.fresh?.()||!i||!BluuApps.allowed(id))return;
   i.value=idea[2];ACTS.apQuery(i.value);i.focus({preventScroll:true})
 };
 ACTS.vwPin=i=>{
   const o=Sheet.top();if(!o?.fresh?.())return;
   const id=o.list[i]?.tool;if(id&&BluuApps.allowed(id))ACTS.apIsland(id)
 };
 ACTS.apGlobal=()=>panel(null,$('input[data-i="apSearch"]')?.value||'');
 ACTS.apQuery=q=>{
   const o=Sheet.top();if(!o?.fresh||o.composing||o.query===q)return;
   o.query=q;o.count=PAGE;o.draw()
 };
 ACTS.apScope=k=>{
   const o=Sheet.top();if(!o?.fresh||o.kind===k)return;
   o.kind=k;o.count=PAGE;o.draw();$('#modal .body').scrollTop=0
 };
 ACTS.apNextPage=()=>{
   const o=Sheet.top();if(!o?.fresh?.()||o.count>=o.list.length)return;
   const next=$('#apHitList [data-a="apNextPage"]'),start=o.count;
   o.count+=PAGE;
   next.insertAdjacentHTML('afterend',val(o.rows(start)));
   next.remove();
   $('#apHitList [data-a="apHit:'+start+'"]').focus({preventScroll:true})
 };
 ACTS.apQueryFirst=()=>{
   const o=Sheet.top();
   if(o?.job&&!o.composing&&o.fresh){o.enter=true;return}
   if(!o?.fresh?.())return;
   if(o.list.length===1)ACTS.apHit(0);else $('#apHitList button')?.focus()
 };
 ACTS.apHit=i=>{
   const o=Sheet.top();if(!o?.fresh?.())return;
   const r=o.list[i];if(!r)return;
   const x=BluuSpace.privateView()?null:{
     origin:[UI.tab,UI.sub,UI.arg],query:o.query,trip:o.trip,kind:o.kind,count:o.count,
     index:+i,scroll:$('#modal .body').scrollTop,left:$('#apScopes')?.scrollLeft||0,
     epoch:Vault.epoch,demo:DB.useDemo,until:Date.now()+300000
   };
   Sheet.closeAll(true);r.run();offer(x)
 };
 ACTS.trSearch=()=>panel(J.work());
 document.addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.isComposing||Sheet.st.length||Edit.on||Player.on||Cook.on||e.target.matches?.('input,select,textarea,[contenteditable=true]'))return;
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'||e.key==='/'){e.preventDefault();if(permitted(trail))resume(trail);else panel()}
 });
 return {add,stream,result,terms,match,search,panel,commands,quickDraft,links,providers,runAction,clear,move}
})();

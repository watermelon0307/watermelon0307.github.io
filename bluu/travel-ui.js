'use strict';
/* A journey is a page inside BLUU. Only its opaque key goes in history.
   All update paths work on a copy, check its revision and leave the old
   itinerary untouched if validation or storage fails. */
const BluuJournal=window.BluuJournal=(()=>{
 const A=BluuAtlas,T=BluuTravel,K=BluuKit;
 const {input,num,select,area,check,group,row,attr,quiet,tag,empty,link}=K;
 const states=new Map(),views=new Map();
 const state=p=>{
  if(!states.has(p.id))states.set(p.id,{day:today()>=p.start&&today()<=p.end?T.diff(p.start,today()):0,mode:'line',fileType:'flight',map:'day',packing:'out',q:'',active:'',focusDay:''});
  return states.get(p.id)
 };
 const work=()=>T.root(UI.arg);
 const current=(p=work())=>T.shift(p.start,T.num(state(p).day,0,T.days(p)-1));
 const stamp=d=>d.slice(5,7)+'.'+d.slice(8);
 const day=d=>stamp(d)+' 週'+WD[new Date(d+'T12:00:00').getDay()];
 const span=p=>p.start.slice(0,4)+' / '+stamp(p.start)+(p.start!==p.end?' — '+(p.end.slice(0,4)!==p.start.slice(0,4)?p.end.slice(0,4)+' / ':'')+stamp(p.end):'');
 const when=(p,d=today())=>{
   if(p.archived)return '已收藏';
   if(d>p.end)return '旅行回顧';
   const left=T.diff(d,p.start);
   return left>0?'倒數 '+left+' 天':!left?'今天出發':'旅途第 '+(1-left)+' 天'
 };
 const go=(s='book',p=work(),o={})=>UI.go('travel',s,p?.id||'',{top:true,...o});
 const url=(s,p=work())=>'go:travel:'+s+':'+p.id;
 const sub=(name,label,icon,render,short=label)=>{views.set(name,{name,label,icon,render,short});PAGES['travel-'+name]=id=>page(name,id)};
 const item=(p,k,id)=>p?.[k]?.find(x=>x.id===id);
 function missing(){return h`${back('go:travel','布嚕旅行手帳')}${empty('suitcase','找不到這趟旅行','請從這台裝置上的旅行手帳重新選擇。')}${btn('go:travel','我的旅行','wide','book')}`}
 function store(p){
  const ok=T.commit(p);
  if(ok!==true)throw Error(ok==='conflict'?'手帳已更新，請保留草稿再重新載入':'目前無法寫入，請檢查內容與儲存空間。')
 }
 function edit(fn,opt={}){
  const source=opt.p||work();if(!source)throw Error('找不到這趟旅行。');
  const p=T.copy(source);fn(p);if(!T.hasPlan(p))throw Error('請檢查日期與行程資料。');
  if(opt.link)return proposal(p,opt);
  store(p);finish(p,opt);return p
 }
 function action(fn,opt={}){
  try{return edit(fn,opt)}catch(e){toast(e.message)}
 }
 function finish(p,opt={}){
   // Applying changes to this trip's visible day is an edit. Re-entering
   // the route resets scroll, pushes duplicate history and replays the
   // page transition while the mobile shell is releasing its overlay.
   const same=opt.go&&UI.tab==='travel'&&UI.sub===opt.go&&UI.arg===p.id;
   const offset=same?scrollY:0,control=opt.returnTo||Sheet.from?.dataset?.a;
   if(opt.all)Sheet.closeAll(true);else if(opt.close&&Sheet.st.length)Sheet.close();
   if(opt.go&&!same)go(opt.go,p);
   else{
     UI.render();
     if(same){
       const button=control&&$$('#page button[data-a]').find(el=>el.dataset.a===control);
       const target=button||$('#page h1');
       if(target){
         if(!button)target.tabIndex=-1;
         target.focus({preventScroll:true})
       }
       if(Math.abs(scrollY-offset)>1)window.scrollTo(0,offset)
     }
   }
   if(opt.msg)toast(opt.msg);
   opt.after?.(p)
 }
 function suggestRows(q){
  return ['pack','notes','todo'].map((k,i)=>q[k].length?h`<section class="trProposed"><h3>${['行李建議','旅行須知','待辦事項'][i]}</h3>${q[k].map(x=>check('pick',h`<b>${x.n}</b><small>${x.why||x.body||x.d}</small>`,true,x.id))}</section>`:'')
 }
 function proposal(p,opt){
  const s=T.propose(p,!!opt.reconsider),number=s.pack.length+s.notes.length+s.todo.length;
  if(!number&&!s.review.length&&!opt.confirm){store(p);finish(p,opt);return p}
  const dlg=K.form(opt.title||'一起更新手帳',()=>h`
   ${opt.confirm||''}
   ${number?h`<p>根據這次的變更，布嚕找到 ${number} 個可一起加入的項目。</p>${suggestRows(s)}`:''}
   ${s.review.length?h`<section class="trReview"><h3>先為你保留</h3>${s.review.map(x=>h`<p>${x.n} · ${x.reason}</p>`)}</section>`:''}
   ${quiet('只加勾選項目，保留現有物品和預約','safePin')}`,(v,f)=>{
    const sel=new FormData(f).getAll('pick'),out=T.copy(p);
    T.apply(out,s,[...s.pack,...s.notes,...s.todo].filter(x=>!sel.includes(x.id)).map(x=>x.id));
    store(out);Sheet.closeAll(true);finish(out,{...opt,close:false,all:false})
  },{button:'確認變更'});
  return dlg
 }
 function remove(k,id,title,after,editOpt={}){
  const saved=work();if(!saved)return;
  const r=item(saved,k,id);if(!r)return;
  ask2('移除'+title+'？',r.n||r.note||'只會移除這筆資料。','移除',()=>action(p=>{
   p[k]=p[k].filter(x=>x.id!==id);after?.(p,r)
  },{p:saved,all:true,msg:'已移除',...editOpt}))
 }
 function daysBar(p){
  const n=T.days(p),i=Math.trunc(T.num(state(p).day,0,n-1)),size=15;
  const first=Math.max(0,Math.min(n-size,i-(size-1)/2)),end=Math.min(n,first+size);
  const marked=new Set(p.stops.map(x=>x.d)),now=today();
  function jumpDay(j,label,icon){return h`<button class="trFar" data-a="trDay:${j}" aria-label="${label}">${ic(icon)}</button>`}
  const keys=Array.from({length:end-first},(_,k)=>first+k);
  return h`<div class="trDayBar"><div class="trDays" role="group" aria-label="日期選擇">
    ${first?jumpDay(Math.max(0,first-7),'前一週','left'):''}
    ${keys.map(j=>{
     const d=T.shift(p.start,j),has=marked.has(d);
     return h`<button data-a="trDay:${j}" tabindex="${j===i?0:-1}" aria-pressed="${i===j}" aria-label="第 ${j+1} 天，${day(d)}${has?'，有行程':''}"><small>${d===now?'今天':'DAY '+pad2(j+1)}${has?h`<i></i>`:''}</small><b>${day(d)}</b></button>`
    })}
    ${end<n?jumpDay(Math.min(n-1,end+6),'下一週','right'):''}
  </div>${icoBtn('trDayPick','cal','選擇日期')}</div>`
 }
 document.addEventListener('keydown',e=>{
  if(UI.tab!=='travel'||e.isComposing||e.altKey||e.ctrlKey||e.metaKey||e.defaultPrevented||Sheet.st.length)return;
  const button=e.target.closest?.('.trDays [aria-pressed]'),p=button&&work();
  if(!p)return;
  const j=state(p).day;
  const value=({ArrowLeft:j-1,ArrowRight:j+1,Home:0,End:T.days(p)-1,PageUp:j-7,PageDown:j+7})[e.key];
  if(!Number.isFinite(value))return;
  e.preventDefault();ACTS.trDay(value,button)
 });
 function tabs(p,key){
  const order=['book','route','pack','prep','ledger','map','travelbook','shots','tools'];
  if(!order.includes(key))order.splice(1,0,key);
  return h`<nav class="trRack bkRack" aria-label="旅行分頁">${icoBtn('trSection:-1','left','上一組工具')}
    <div class="trTabRow">${order.filter(k=>views.has(k)).map(k=>h`<button data-a="${url(k,p)}" aria-pressed="${key===k}">${ic(views.get(k).icon)}${views.get(k).short}</button>`)}</div>${icoBtn('trSection:1','right','下一組工具')}</nav>`
 }
 function page(key,id){
  const p=T.root(id);if(!p)return missing();const meta=views.get(key),s=state(p);
  const first=key==='book';s.day=T.num(s.day,0,T.days(p)-1);
  return h`<div class="trPage trSub${key}">
   <header class="trCrumb">${back(first?'go:travel':url('book',p),first?'布嚕旅行手帳':p.name)}<div>${icoBtn('trSearch','search','在本趟旅行搜尋')}${icoBtn('trMore','more','手帳選單')}</div></header>
   ${first?ticket(p,true):h`<div class="trTitle"><div><small class="over">${span(p)}</small><h1>${meta.label}</h1></div>${icoBtn('trMenu','apps','旅行工具')}</div>`}
   ${first?'':tabs(p,key)}
   <div class="trContents">${meta.render(p,s)}</div>
  </div>`
 }
 function ticket(p,large=false,d=today()){
  const c=p.cities[0],n=T.days(p),stampCode=String(c.key||'').match(/^[A-Z]/)?c.key.toUpperCase():c.cc||'BLUU';
  return h`<div class="trTicket ${large?'expanded':''}" style="--ticket:${['#cfe5fa','#fce8c9','#d5eae7','#e1daf1'][p.theme%4||0]}">
    <div class="trTicketCore"><small>${ic('plane')}${when(p,d)}</small>
     ${large?h`<h1>${p.name}</h1>`:h`<h2>${p.name}</h2>`}
     <p>${span(p)}</p>
     ${large?h`<span>${ic('route')}${p.cities.map(x=>x.name).join(' → ')}</span><span>${n} 天 ${n-1} 夜 · ${p.size} 人</span>`:''}
    </div>
    <div class="trStub"><i class="trSeal"><span>BLUU</span>${ic('paw')}<b>${stampCode.slice(0,8)}</b></i>
    ${large?h`<button data-a="trEdit" class="more">編輯 ${ic('edit')}</button>`:h`<span>${n} 天 ${n-1} 夜</span>`}</div>
    ${large?'':h`<button class="trTicketHit" data-a="${url('book',p)}" aria-label="開啟${p.name}"></button>`}
   </div>`
 }
 const sorted=(d=today())=>T.list().sort((a,b)=>(!!a.archived-!!b.archived)||Number(a.end<d)-Number(b.end<d)||(a.end<d?b.start.localeCompare(a.start):a.start.localeCompare(b.start)));
 const ongoing=(p,d)=>!p.archived&&p.end>=d;
 const norm=v=>String(v||'').normalize('NFKC').toLowerCase().trim();
 let queryKey=0,inspiration,shown=null;
 const masked=()=>BluuSpace.privateView()&&shown!==UI.visit;
 function clearPeek(){
   shown=null;
   if(UI.tab!=='travel'||UI.sub||!masked())return;
   const b=$('#trQuick');if(b)b.value='';
   UI.render()
 }
 // A temporary view never persists across app changes or route history.
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clearPeek()});
 addEventListener('pagehide',clearPeek);
 addEventListener('bluu:covered',clearPeek);
 DB.subs.push(k=>{if(k==='pref/hideSummary'||k==='sync')shown=null});
 ACTS.trPeek=()=>{
   if(UI.tab!=='travel'||UI.sub)return;
   shown=masked()?UI.visit:null;UI.render()
 };
 function results(d,list,query){
   const show=J.show||'all',terms=norm(query).split(/\s+/).filter(Boolean);
   const visible=list.filter(p=>{
     if(show!=='all'&&ongoing(p,d)!==(show==='next'))return false;
     if(!terms.length)return true;
     const title=norm([p.name,p.start,p.end,...p.cities.flatMap(c=>[c.name,c.key,c.region])].join(' '));
     return terms.every(t=>title.includes(t))
   });
   const page=BluuCatalog.slice('journey',visible,[show,terms.length?queryKey:0]);
   return h`${page.pager('top')}<div class="trTickets" data-shelf="${page.flip}">${page.list.map(p=>ticket(p,false,d))}</div>${page.pager('bottom')}
    ${visible.length?'':quiet(terms.length?'找不到符合的旅行':'這一頁還沒有旅行。','book')}`
 }
 function repaint(){
   const box=$('#trResults');if(!box)return;
   const d=today();
   box.innerHTML=val(results(d,sorted(d),$('#trQuery')?.value))
 }
 ACTS.trFindTrip=()=>{queryKey++;repaint()};
 const visits=new WeakMap();
 function quickText(button){
   const field=button?.closest?.('.trLobby')?.querySelector('#trQuick');
   return field&&visits.get(field)===UI.visit?field.value.trim().slice(0,240):''
 }
 function previewPrefs(q){
   if(!q.trim())return '';
   const v=J.planPrefs(q),n=v.start&&v.end?T.days(v):v.draftDays;
   const date=(d,y)=>d.slice(0,4)===y?stamp(d):d.replaceAll('-','.');
   const different=v.end&&v.end.slice(0,4)!==v.start.slice(0,4);
   const range=v.start?date(v.start,different?'':today().slice(0,4))+
    (v.end&&!different&&v.end!==v.start?'–'+stamp(v.end):' 出發'):'';
   const details=[v.dest||'',v.checkDate?'請確認日期':range,different?date(v.end,'')+' 回程':'',v.checkEnd?'請確認回程':'',n?n+' 天':'',v.size?v.size+' 人':v.checkSize?'請確認人數':'',v.per?'每人 '+T.money(v.per,v.base):v.totalBudget?'共 '+T.money(v.totalBudget,v.base):v.checkBudget?'請確認預算':'',v.pace,...v.tags].filter(Boolean);
   return details.length?details.map(t=>h`<span>${t}</span>`):'下一步可補上城市和日期'
 }
 const needFit=()=>!CSS.supports('field-sizing','content');
 function fitTrip(field){
   if(!field||!needFit())return;
   if(field.value)BluuView.fitAsk(field);
   else field.style.removeProperty('height')
 }
 // The keyboard changes the visual viewport on mobile, often without a
 // layout resize. Keep the two actions in reach, only while actively typing.
 let nextView=0;
 function showTripEditor(){
   if(document.activeElement?.id!=='trQuick'||nextView)return;
   nextView=requestAnimationFrame(()=>{
     nextView=0;
     const el=document.activeElement,view=window.visualViewport;
     if(el?.id!=='trQuick'||Sheet.top()||!el.form||view&&view.scale>1.05)return;
     const top=(view?.offsetTop||0)+12,nav=$('#nav')?.getBoundingClientRect();
     const edge=nav&&nav.bottom>0&&nav.height<innerHeight*.4?nav.top:innerHeight;
     const bottom=Math.min(edge,(view?.offsetTop||0)+(view?.height||innerHeight))-12;
     const a=el.parentElement.getBoundingClientRect(),b=$('.trLaunch',el.form).getBoundingClientRect();
     if(bottom<=top||b.bottom<top||a.top>bottom)return;
     const delta=Math.min(a.top-top,Math.max(0,b.bottom-bottom));
     if(Math.abs(delta)>1)window.scrollBy(0,Math.round(delta))
   })
 }
 document.addEventListener('focusin',e=>{if(e.target.id==='trQuick')showTripEditor()});
 window.visualViewport?.addEventListener('resize',showTripEditor);
 window.addEventListener('resize',()=>{
   if(UI.tab!=='travel'||UI.sub)return;
   fitTrip($('#trQuick'));showTripEditor()
 });
 ACTS.trClearPlan=el=>{
   const field=el.form?.elements.trip;
   if(!field)return;
   field.value='';
   ACTS.trPreviewPrefs('',field);
   field.focus({preventScroll:true})
 };
 ACTS.trPreviewPrefs=(q,el)=>{
   const box=el.closest('form')?.querySelector('.trPlanHint');
   if(box)box.innerHTML=val(previewPrefs(q));
   fitTrip(el);showTripEditor()
 };
 ACTS.trQuick=(_,f)=>ACTS.trNewAI(f);
 function home(){
   const d=today(),hide=masked(),list=hide?[]:sorted(d),show=J.show||'all';
   const n=list.filter(p=>ongoing(p,d)).length;
   const query=list.length>6?$('#trQuery')?.value||'':'';
   const draft=quickText($('#trQuick'));
   return h`<div class="trPage trLobby"><div class="trTitle"><div><small class="over">BLUU　/　TRAVEL JOURNAL</small><h1>布嚕旅行手帳</h1></div>${icoBtn('trAbout','info','手帳說明與資料來源')}</div>
    <form class="trPlanner" data-s="trQuick">
    <div class="trPlanLine">${ic('pin')}
     <textarea id="trQuick" name="trip" rows="1" data-i="trPreviewPrefs" placeholder="想去哪裡？例　東京 4 天 2 人" aria-label="目的地、日期與人數" maxlength="240" autocomplete="off" enterkeyhint="next">${draft}</textarea>
     <button type="button" class="ico" data-a="trClearPlan" aria-label="清除旅行需求">${ic('x')}</button>
    </div>
    <div class="trPlanHint" role="status" aria-live="polite">${previewPrefs(draft)}</div>
    <div class="trLaunch">${btn('trNewAI','AI 安排行程','','spark')}${btn('trNew','新增旅行','s','plane')}${icoBtn('trImportRoot','download','匯入旅行行程')}</div>
    </form>
    ${!hide&&J.parkedTrip?.()||''}
    <div class="trHomeLinks">${[['trWish','wishpin','願望清單'],['trCardBook','post','明信片'],['trWalk','sneaker','散步旅行'],['trOpenTools','compass','隨身工具']].map(([a,i,n])=>h`<button data-a="${a}"><i>${img('dy_'+i)}</i><span>${n}</span></button>`)}</div>
    ${hide?btn('trPeek','暫時顯示旅行','s wide','vHide'):list.length?h`<div class="trListHead"><h2>我的旅行${BluuSpace.privateView()?icoBtn('trPeek','vOpen','隱藏我的旅行'):''}</h2><div>${[['all','全部'],['next','將出發 '+n],['past','回憶']].map(([id,n])=>h`<button data-a="trFilter:${id}" aria-pressed="${show===id}">${n}</button>`)}</div></div>
    ${list.length>6?h`<div class="ask trLookup">${ic('search')}<input id="trQuery" data-i="trFindTrip" type="search" value="${query}" maxlength="100" autocomplete="off" enterkeyhint="search" aria-label="搜尋旅行" placeholder="旅行名稱、城市或日期"></div>`:''}
    <div id="trResults">${results(d,list,query)}</div>`:(inspiration??=h`<section class="trInspire">${head2('收集想去的地方','trExplore','所有城市')}<div class="trCities">${['Tokyo','Kyoto','Seoul','Taipei','Osaka','Paris','Busan','London'].map(k=>cityCard(k))}</div></section>`)}
    ${list.length||hide?jump('trExplore','globe','探索目的地'):''}${jump('go:apps','apps','全部應用')}
   </div>`
 }
 function cityCard(key,picked=false){
   const c=A.featured.get(key);if(!c)return '';
   return h`<button type="button" class="trCity c${key}" data-a="trCity:${key}">
     ${cityArt(key)}<span><b>${c.name}</b><small>${key==='HongKong'?'Hong Kong':key}</small></span>
     ${picked?h`<i>${ic('check')}<span class="sr">已加入</span></i>`:''}
   </button>`
 }
 // Each miniature is a local clay vignette, independent of the world map.
 function cityArt(key){
   const name=A.featured.has(key)?'stamp'+key.toLowerCase():'travel';
   return img('dy_'+name,'','trCityArt c'+name)
 }
 const J={work,go,url,views,state,current,edit,action,item,finish,store,sub,remove,day,stamp,span,when,daysBar,proposal,ticket,cityArt,cityCard,sorted,repaint,quickText};
 PAGES.travel=home;
 J.who=p=>[['','未分配'],...p.members.map(m=>[m.id,m.n])];
 ACTS.trFilter=a=>{J.show=a;UI.render()};
 ACTS.trDay=(d,b)=>{
  const p=work();if(!p)return;
  const here=!!b?.closest?.('.trDays')&&b===document.activeElement;
  state(p).day=Math.trunc(T.num(d,0,T.days(p)-1));UI.render();
  if(here)$('.trDays [aria-pressed=true]')?.focus({preventScroll:true})
 };
 ACTS.trDayPick=()=>{const p=work();if(!p)return;
  const days=new Set(p.stops.map(s=>s.d));
  K.form('跳到指定日期',h`<div class="brMonth"></div>${input('d','旅行日期',current(p),'date',{min:p.start,max:p.end,req:true})}`,
    v=>{if(!T.date(v.d)||v.d<p.start||v.d>p.end)throw Error('請選擇旅行中的日期');Sheet.close();ACTS.trDay(T.diff(p.start,v.d))},
    {button:'查看',after:f=>BluuBreeze.month(f,{scope:'有行程',read:(a,b)=>[...days].filter(d=>d>=a&&d<=b)})})
 };
 ACTS.trSection=K.stepSections;
 J.align=()=>{
  J.mapLeave?.();window.BluuWalk?.align?.();
  if(UI.tab!=='travel')return;
  if(!UI.sub){
    // Keep the visit boundary even when an empty form was reused.
    const field=$('#trQuick');
    if(field){visits.set(field,UI.visit);fitTrip(field);J.resumePlanner?.(field)}
  }
  for(const e of $$('.trDays [aria-pressed=true],.trMode [aria-pressed=true]')){
   BluuView.reveal(e.parentElement,e)
  }
  const p=work();if(p)views.get(UI.sub)?.mounted?.(p,state(p))
 };
 ACTS.trAbout=()=>Sheet.open({title:'布嚕旅行手帳',body:()=>h`
  <p>規劃旅行，也能做張明信片</p>
  ${quiet('手帳未加密，敏感文件請另存保險庫')}
  <h3>AI 安排行程</h3>
  <p>沿用餘溫選用的模型</p>
  <p>確認送出前可檢查資料</p>
  <p>每段至多六天，也能逐天送出</p>
  <p>依模型服務與請求次數計費</p>
  <p>採用前請核對地點與交通</p>
  <h3>地點與地圖</h3>
  <p>離線地名 ${A.count.toLocaleString()} 筆</p><p>${A.featured.size} 座城市的精選行程</p>
  <p>${A.coverage.cities} 座城市 · ${A.coverage.points} 個地標</p>
  <p>地標名稱和座標來源為維基數據</p><p>座標為概略位置，連線表示順序</p>
  ${link('https://www.geonames.org/','地名與時區 © GeoNames')}${link('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0・合併別名及簡化座標')}
  ${link('https://www.naturalearthdata.com/','海岸線・Natural Earth')}<p>公有領域海岸線，已簡化</p>
  <p>按下查詢才會連線取用預報或匯率</p>
  ${link('https://open-meteo.com/','Open-Meteo')} ${link('https://frankfurter.dev/','Frankfurter')}
 `});
 return J
})();

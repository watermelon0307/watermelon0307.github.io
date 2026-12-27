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
 function tileRow(p){
  return h`<div class="trGrid">${tiles.filter(([k])=>views.has(k)).map(([k,n,icon])=>h`<button data-a="${url(k,p)}"><i>${ic(icon)}</i>${n}</button>`)}</div>`
 }
 function nextTicket(p){
  const list=p.files.filter(f=>f.d>=today()&&!['取消','已退款'].includes(f.status)&&['flight','hotel','ride','event'].includes(f.type)).sort(T.compare),f=list[0];if(!f)return '';
  return jump('trFile:'+f.id,({flight:'plane',hotel:'lodge',ride:'transit',event:'pass'})[f.type],f.n,[day(f.d),f.t,f.address].filter(Boolean).join(' · '))
 }
 sub('book','旅行總覽','album',(p,s)=>{
  const summary=T.prep(p),ready=p.pack.filter(x=>x.done).length,read=p.notes.filter(x=>x.done).length,stats=T.stats(p);
  const d=p.start<=today()&&p.end>=today()?today():p.start;
  const i=T.diff(p.start,d),stops=p.stops.filter(x=>x.d===d),alerts=T.issues(p,d);
  const unscheduled=p.stops.filter(x=>x.d<p.start||x.d>p.end||!x.t).length;
  return h`<div class="trColumns"><div>
   <div class="trNumbers">${[['route',T.days(p),'天','旅行行程'],['pack',ready+'/'+p.pack.length,'','行李物品'],['prep',read+'/'+p.notes.length,'','旅行須知']].map(([k,v,u,label])=>h`<button data-a="${url(k,p)}"><strong>${v}<small>${u}</small></strong><span>${label}</span></button>`)}</div>
   ${tileRow(p)}
   <button class="trProgress" data-a="${url('prep',p)}"><div><b>旅行準備進度</b><strong>${summary.pct}% ${ic('right')}</strong></div>${K.progress(summary.n,summary.total,'已確認的準備項目')}<small>已勾選 ${summary.n} / ${summary.total} 項 · 請另向官方核對入境資格</small></button>
   ${row(btn('trGuide','製作攻略書','s sm','book'),btn('trPlanAsk','詢問布嚕','s sm','paw'))}
  </div><div>
   ${head2(d===today()?'今日安排':'第一天的旅行','trFocus:'+i,'整天行程')}
   ${alerts.length||unscheduled?jump('trConflicts','info','有需要確認的行程',alerts.length+' 項時間提醒 · '+unscheduled+' 項待安排'):''}
   <div class="trBites">${stops.slice(0,3).map(x=>h`<button data-a="trStop:${x.id}"><time>${x.t||'待定'}</time><i></i>${x.n}${ic('right')}</button>`)}</div>
   ${!stops.length?jump('trAddStop:'+d,'plus','加入第一站','記下時間、地點與交通安排'):''}
   ${nextTicket(p)}
   ${head2('旅費小計',url('ledger',p),'帳本')}
   <div class="trBalance"><span>已記支出</span><b>${T.money(stats.spent,p.base)}</b>${stats.budget?h`<small>預算 ${T.money(stats.budget,p.base)} · ${stats.left<0?'超出':'剩餘'} ${T.money(Math.abs(stats.left),p.base)}</small>`:h`<small>還沒設定旅費預算</small>`}</div>
   ${jump('trWeather','cloud','目的地天氣',window.BluuWeather?.summary(T.cityAt(p,d),d)||'逐時預報、空氣與雨天備案')}
   ${jump('trSync','layers','更新準備建議','從行程找出還沒加入的物品與待辦')}
   ${jump('trGuide','download','離線與分享','攻略書、日曆、可匯入的行程')}
  </div></div>`
 },'總覽');
 ACTS.trFocus=i=>{state(work()).day=+i;go('route')};
 ACTS.trMenu=()=>{const p=work();if(!p)return;Sheet.open({title:p.name,body:()=>h`${tileRow(p)}${jump('trGuide','book','離線攻略書')}${jump('trPlanAsk','paw','詢問布嚕')}`})};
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
  ask2('刪除「'+p.name+'」？','會移除此本手帳、行程歷史、支出及關聯檔案。匯出的副本、其他旅行與健康紀錄不會變更。','確認刪除',()=>{
    if(work()?.rev!==p.rev)return toast('手帳有異動，請重新確認。');
    const ids=J.mediaRefs(p).map(x=>x.id);
    const key='journey/'+p.id,old=DB.m[key];DB.del('journey',p.id);DB.saveNow();if(DB.full){DB.m[key]=old;return toast('尚未刪除，請確認儲存空間。')}for(const id of ids)K.drop(id);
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
  if(!box)return;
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
 ACTS.trRange=(v,el)=>{
  const f=el.closest('form');const {start,end}=f.elements;
  if(!T.date(start.value))return;
  if(el===start&&(!T.date(end.value)||end.value<start.value))end.value=T.shift(start.value,4);
  const n=T.diff(start.value,end.value);
  $('#trRange').textContent=T.date(end.value)&&n>=0?(n+1)+' 天 '+n+' 夜':'請確認回程日期'
 };
 const launch=(pref={},kind='new')=>{
  const orig=kind==='edit',isCopy=kind==='copy',d0=isCopy?'':pref.start;
  const defaults=(pref.cities||[]).map(c=>c.name).join('、')||pref.dest;
  const body=()=>h`<div class="trCreate">
   <span class="over">BLUU　/　${isCopy?'REVISIT':'NEXT JOURNEY'}</span>
   ${input('dest','想去哪裡？',defaults,'text',{ph:'東京、京都',input:'trDest',req:true,maxlength:280,note:'多個城市用「、」隔開，依造訪順序填寫。'})}
   <div id="trNames"></div>
   ${group(input('start','出發日期',d0,'date',{req:true,change:'trRange'}),input('end','回程日期',isCopy?'':pref.end,'date',{req:true,change:'trRange'}))}
   <small id="trRange" aria-live="polite"></small>
   ${group(num('size','旅行人數',pref.size||1,{req:true,min:1,max:60,step:1}),num('per','每人預算',pref.per||'',{ph:'可稍後再填',step:.01}))}
   ${group(select('base','預算幣別',T.currencies,pref.base||'TWD'),select('pace','旅行節奏',T.paces,pref.pace||'經典'))}
   <h3>想體驗什麼？</h3>
   <div class="trTags">${T.interests.map(t=>check('theme',t,pref.tags?.includes(t),t))}</div>
   ${input('name','手帳名稱',isCopy?'':pref.name,'text',{ph:'例如東京春日旅行',maxlength:66})}
   ${area('must','一定想去的地方',pref.must,'可用換行或頓號分隔',900,2)}
   <details${attr('open',orig)}><summary>出發地、交通、同行需求</summary>
    ${group(input('origin','出發城市',pref.origin),select('ride','偏好交通',T.transports,pref.ride||'電車'))}
    ${group(select('border','是否跨境',['待核對','境內','跨境'],pref.border),select('climate','衣物建議',['依月份參考','偏冷','換季','偏熱','自行確認'],pref.climate))}
    ${area('needs','同行需求與備註',pref.needs,'例如無障礙交通、寵物同行',360,2)}
   </details>
   ${orig?check('move','日期變更時一起平移行程，已確認預約的日期不變',true):isCopy?'':select('mode','行程草稿',[['local','布嚕依偏好安排 · 本機'],['manual','自己規劃每日行程'],...(AI.ok?[['online','請 AI 建議行程 · 需同意傳送']]:[])],pref.mode||'local')}
   ${quiet(orig?'原有景點會保留。改城市後可從「比較方案與重排」重新安排。':'先預覽再建立。行程、交通和時間均可修改，不會代訂或付款。')}
  </div>`;
  return K.form(orig?'編輯旅行':isCopy?'複製旅行':'開始一趟旅行',body,async(v,f,o)=>{
   const args={...v,cities:T.split(v.dest).map(n=>o.chosen?.get(n)||pref.cities?.find(c=>c.name===n)||A.get(n)),tags:new FormData(f).getAll('theme')};
   if(orig){
    const p=T.update(T.copy(pref),args,!!v.move);
    if(v.start!==pref.start||v.end!==pref.end||v.dest!==defaults||args.size!=pref.size||args.per!=pref.per){
      const count=p.stops.filter(x=>x.d<p.start||x.d>p.end).length;
      return J.proposal(p,{confirm:h`<p>${span(pref)} → ${span(p)}</p><p>${p.size} 人 · 總預算 ${T.money(p.size*p.per,p.base)}</p>${count?quiet(count+' 站在新日期範圍外，會留在待安排清單。'):''}`,msg:'旅行資料已更新'})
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
   if(v.mode==='online')return J.online(p,preview);
   preview(p)
  },{button:orig?'檢查變更':'預覽旅行計畫',icon:'right',after:f=>{
   const el=f.elements.start;if(T.date(el.value)&&T.date(f.elements.end.value))ACTS.trRange(el.value,el)
  }})
 };
 J.launch=launch;
 ACTS.trNew=()=>launch();
 ACTS.trEdit=()=>launch(work(),'edit');
 ACTS.trCopy=()=>launch(work(),'copy');

 function preview(p){
   const days=T.days(p),allocated=T.stats(p).budget,first=p.stops.filter(x=>x.d===p.start);
   const o={title:'預覽旅行計畫',trip:p,body:()=>h`<div class="trPage trPreview">
    <span class="over">BLUU　/　${p.mode==='online'?'AI DRAFT':'PREVIEW'}</span>
    <h2>${p.name}</h2><p>${span(p)} · ${days} 天 ${days-1} 夜 · ${p.size} 人</p>
    <div class="trNumbers">${[[p.stops.length,'行程'],[p.pack.length,'行李'],[p.notes.length,'須知']].map(([x,n])=>h`<div><strong>${x}</strong><span>${n}</span></div>`)}</div>
    ${p.cities.map(c=>h`<p class="trCityLine">${ic('pin')}<b>${c.name}</b>${c.region||'待確認地區'}<small>${c.zone||'時區待確認'} · ${c.currency||'幣別待確認'}</small></p>`)}
    ${p.onlineNotice?quiet(p.onlineNotice):p.mode==='online'?quiet('AI 提供了 '+p.onlineDay+' 天的草稿，其他時段由本機保留。服務未查核地點、班次或營業資訊。'): ''}
    ${p.cities.some(c=>!A.pins(c).length)?quiet('部分城市沒有內建景點，會先保留時間空檔。可加入自己的收藏或貼上行程。'):''}
    ${head2('總預算　'+T.money(allocated,p.base))}
    <p>${allocated?'每日參考 '+T.money(allocated/days,p.base)+' · 依天數均分':'未填預算，可以在帳本補登。'}</p>
    ${first.length?h`<h3>第一天 · ${day(p.start)}</h3>${first.map(x=>h`<p>${x.t||'待定'}　${x.n}</p>`)}<details><summary>展開所有日期</summary>
    ${T.dates(p).slice(1).map(d=>h`<h3>${day(d)}</h3>${p.stops.filter(x=>x.d===d).map(x=>h`<p>${x.t||'待定'}　${x.n}</p>`)}`)}</details>`:''}
    ${quiet('各城市的停留時間、交通與景點均為草稿。出發前請另查開放資訊與實際班次。')}
   </div>`,foot:()=>h`${btn('close','回去修改','s')}${btn('trConfirm','建立這本手帳','','book')}`};
   Sheet.open(o)
 }
 J.preview=preview;
 ACTS.trConfirm=()=>{
  const p=Sheet.top()?.trip;if(!p)return;
  try{J.store(p);J.show='all';go('book',p);toast('已建立「'+p.name+'」')}catch(e){toast(e.message)}
 };
 ACTS.trExplore=()=>Sheet.open({title:'探索目的地',body:()=>h`<div class="trPage"><div class="trCities all">${[...A.featured.keys()].map(J.cityCard)}</div>${quiet('這些城市有布嚕整理的景點起點。建立旅行也可以直接輸入其他地名。')}${btn('trNew','自己輸入目的地','wide','plus')}</div>`});
 ACTS.trCity=k=>{
  const c=A.featured.get(k);if(!c)return;
  Sheet.open({title:c.name,body:()=>h`<div class="trSpotHead">${J.cityArt(k)}<div><h3>${k}</h3><p>${c.region} · ${c.currency}</p>${A.browse(c)?link(A.browse(c)[1],A.browse(c)[0]):''}</div></div>
    <h3>想逛哪些地方？</h3><div class="trTagList">${A.pins(c).map(x=>check('trPin',x.n,false,x.id))}</div>${quiet('選取想去的景點，建立時可先放進行程。')}`,city:c,foot:()=>h`${btn('trAddWish:'+k,'存願望','s','heart')}${btn('trFromCity','安排旅行','','plane')}`})
 };
 ACTS.trFromCity=()=>{
  const c=Sheet.top()?.city;if(!c)return;
  const ids=$$('#modal input[name="trPin"]:checked').map(x=>x.value),pins=A.pins(c).filter(x=>ids.includes(x.id));
  launch({cities:[c],tags:K.uniq(pins.map(x=>x.kind)),must:pins.map(x=>x.n).join('、')})
 };
 function wishForm(c){
  return K.form('旅行願望',()=>h`${input('n','想去的地方',c?.name||'','text',{req:true})}${area('note','想看的風景','','想拜訪的店、想拍的畫面…')}${input('url','參考網址',A.browse(c)?.[1]||'','url',{ph:'https://…',maxlength:1000})}`,v=>{
   const id=uid('wish');K.save('tripWish',{id,n:K.ensure(v.n),at:today(),note:v.note,url:K.validLink(v.url)});
   Sheet.closeAll(true);ACTS.trWish()
  },{button:'加入願望清單',icon:'heart'})
 }
 ACTS.trAddWish=k=>wishForm(A.featured.get(k));
 ACTS.trWish=()=>Sheet.open({title:'旅行願望清單',body:()=>{
  const list=DB.all('tripWish').filter(x=>T.validId(x.id));
  return h`${list.length?list.map(x=>h`<section class="trWish"><h3>${x.n}</h3><p>${x.note}</p>${x.url?link(x.url,'參考資料'):''}${row(btn('trWishPlan:'+x.id,'安排旅行','sm s','plane'),icoBtn('trForget:'+x.id,'trash','移除願望'))}</section>`):empty('heart','還沒有想去的地方','在這裡記下想去的城市或口袋名單。','trExplore','探索目的地')}`
 },foot:()=>btn('trAddWish','新增願望','wide','plus')});
 ACTS.trForget=id=>ask2('移除願望？','不會影響旅行行程。','移除',()=>{DB.del('tripWish',id);Sheet.refresh()});
 ACTS.trWishPlan=id=>{const x=DB.get('tripWish',id);if(x)launch({dest:x.n})};
})();

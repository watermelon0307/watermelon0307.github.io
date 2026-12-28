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
 ACTS.trRange=(v,el)=>{
  const f=el.closest('form');const {start,end}=f.elements;
  if(!T.date(start.value))return;
  if(el===start&&(!T.date(end.value)||end.value<start.value||start.dataset.lastEnd===end.value)){
   end.value=T.shift(start.value,(Number(start.dataset.days)||5)-1);
   if(start.dataset.days)start.dataset.lastEnd=end.value
  }else if(el===end)delete start.dataset.lastEnd;
  const n=T.diff(start.value,end.value);
  $('#trRange').textContent=T.date(end.value)&&n>=0?(n+1)+' 天 '+n+' 夜':'請確認回程日期'
 };
 const launch=(pref={},kind='new')=>{
  const orig=kind==='edit',isCopy=kind==='copy',d0=isCopy?'':pref.start;
  const defaults=(pref.cities||[]).map(c=>c.name).join('、')||pref.dest;
  const body=()=>h`<div class="trCreate">
   ${orig||isCopy?'':select('mode','規劃方式',[['online','AI 安排行程'],['local','布嚕本機安排'],['manual','自己規劃']],pref.mode||(J.aiAvailable()?'online':'local'))}
   ${input('dest','想去哪裡？',defaults,'text',{ph:'東京、京都',input:'trDest',req:true,maxlength:280,note:'多座城市依序用「、」隔開'})}
   <div id="trNames"></div>
   ${group(input('start','出發日期',d0,'date',{req:true,change:'trRange'}),input('end','回程日期',isCopy?'':pref.end,'date',{req:true,change:'trRange'}))}
   <small id="trRange" aria-live="polite"></small>
   ${group(num('size','人數',pref.size||1,{req:true,min:1,max:60,step:1}),select('pace','節奏',T.paces,pref.pace||'經典'))}
   ${group(num('per','每人預算',pref.per||'',{ph:'選填',step:.01}),select('base','幣別',T.currencies,pref.base||'TWD'))}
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
   const args={...v,cities:stops.map(n=>known(n)||A.get(n)),tags:new FormData(f).getAll('theme')};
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
   if(!isCopy&&v.mode==='online')return J.online(p,preview,{text:pref.aiRequest||''});
   preview(p)
  },{protected:!!pref.aiRequest,button:orig?'檢查變更':'預覽旅行計畫',icon:'right',after:f=>{
   if(!BluuPlaces.cities.length)A.loadCities().catch(()=>{});
   if(f.elements.mode){
    const update=()=>{const b=$('#modal footer button.wide');if(b)b.textContent=f.elements.mode.value==='online'?'下一步 · 確認 AI 設定':'預覽旅行計畫'};
    f.elements.mode.onchange=update;update()
   }
   const el=f.elements.start;
   if(pref.draftDays){el.dataset.days=pref.draftDays;el.dataset.lastEnd=f.elements.end.value}
   if(T.date(el.value)&&T.date(f.elements.end.value))ACTS.trRange(el.value,el);
   else if(pref.checkEnd)$('#trRange').textContent='請確認回程日期';
   else if(pref.draftDays)$('#trRange').textContent='選出發日後帶入 '+pref.draftDays+' 天'
  }})
 };
 J.launch=launch;
 ACTS.trNew=button=>{
   const text=J.quickText(button),draft=text?J.planPrefs(text):Sheet.top()?.localDraft;
   return launch({...draft,mode:'local',aiRequest:text})
 };
 ACTS.trEdit=()=>launch(work(),'edit');
 ACTS.trCopy=()=>launch(work(),'copy');

 function previewStop(x,kept){
  const pin=A.coord(x.lat,x.lng),saved=kept?.has(x.id),label=saved?'保留':x.ai?'AI':x.keep?'指定':'';
  return h`<li class="trDraftRow">
   <time>${x.t||'待定'}</time><i>${ic(J.code(x.kind))}</i>
   <span><b>${x.n}</b><small>${[label,x.area||x.kind,x.dur?J.minutesLabel(x.dur):''].filter(Boolean).join(' · ')}</small></span>
   ${pin?h`<span class="trLocated" role="img" aria-label="已標記" title="已標記">${ic('pin')}</span>`:''}
  </li>`
 }
 J.draftDays=(p,rows,keep)=>{
  const groups=new Map();
  for(const x of rows.slice().sort(T.compare)){
   if(!groups.has(x.d))groups.set(x.d,[]);
   groups.get(x.d).push(x)
  }
  const dates=keep?[...groups.keys()].filter(d=>groups.get(d).some(x=>!keep.has(x.id))):T.dates(p);
  const first=dates.find(d=>groups.has(d));
  return h`<div class="trDraftDays">${dates.map(d=>{
   const stops=groups.get(d)||[],label=day(d)+' · '+T.cityAt(p,d).name;
   const list=stops.length?h`<ol>${stops.map(x=>previewStop(x,keep))}</ol>`:quiet('保留空檔');
   return dates.length===1?h`<h3>${label}</h3>${list}`:h`<details${attr('open',first===d)}><summary>${label} <small>${stops.length} 站</small></summary>${list}</details>`
  })}</div>`
 };
 function preview(p){
   const days=T.days(p),allocated=T.stats(p).budget,ai=p.mode==='online';
   const o={title:ai?'預覽 AI 行程':'預覽旅行計畫',trip:p,body:()=>h`<div class="trPage trPreview">
    <span class="over">BLUU　/　${ai?'AI DRAFT':'PREVIEW'}</span>
    <h2>${p.name}</h2><p class="trBrief"><span>${span(p)}</span><span>${days} 天${days>1?' '+(days-1)+' 夜':''} · ${p.size} 人</span></p>
    ${p.stops.length?J.draftDays(p,p.stops):''}
    ${ai&&days>1?quiet(p.onlineNotice||'AI 已安排 '+p.onlineDay+' 天','spark'):''}
    ${J.aiReview(p)}
    ${!ai&&p.cities.some(c=>!A.pins(c).length)?quiet('未收錄的地點可自行安排'):''}
    ${p.stops.length?quiet('請核對開放時間和班次'):''}
    <div class="trNumbers">${[[p.stops.length,'行程'],[p.pack.length,'行李'],[p.notes.length,'須知']].map(([x,n])=>h`<div><strong>${x}</strong><span>${n}</span></div>`)}</div>
    ${p.cities.map(c=>h`<p class="trCityLine">${ic('pin')}<b>${c.name}</b>${BluuAtlas.regionOf(c)||'待確認地區'}<small>${c.zone||'時區待確認'} · ${c.currency||'幣別待確認'}</small></p>`)}
    ${allocated?h`${head2('總預算　'+T.money(allocated,p.base))}<p>每日預算 ${T.money(allocated/days,p.base)}</p>`:quiet('預算可在帳本補登','wallet')}
   </div>`,foot:()=>h`${btn('close','回去修改','s')}${btn('trConfirm','建立這本手帳','','book')}`};
   Sheet.open(o)
 }
 J.preview=preview;
 ACTS.trConfirm=()=>{
  const p=Sheet.top()?.trip;if(!p)return;
  try{J.store(p);J.show='all';go('book',p);toast('已建立「'+p.name+'」')}catch(e){toast(e.message)}
 };
 ACTS.trExplore=()=>Sheet.open({title:'探索目的地',body:()=>h`<div class="trPage"><div class="trCities all">${[...A.featured.keys()].map(J.cityCard)}</div>${quiet('也可以輸入清單外的地名')}${btn('trNew','自己輸入目的地','wide','plus')}</div>`});
 ACTS.trCity=k=>{
  const c=A.featured.get(k);if(!c)return;
  Sheet.open({title:c.name,body:()=>h`<div class="trSpotHead">${J.cityArt(k)}<div><h3>${k}</h3><p>${BluuAtlas.regionOf(c)} · ${c.currency}</p>${A.browse(c)?link(A.browse(c)[1],A.browse(c)[0]):''}</div></div>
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

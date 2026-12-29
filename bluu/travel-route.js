'use strict';
(()=>{
 const A=BluuAtlas,T=BluuTravel,J=BluuJournal,K=BluuKit;
 const {input,num,select,area,check,group,row,attr,quiet,tag,empty,link,form,amount,ensure}=K;
 const {work,go,url,state,sub,action,edit,item,remove,day,span,ticket,views,current,daysBar}=J;

 const modes=[['line','時間軸'],['list','清單'],['board','看板'],['calendar','月曆'],['map','地圖']];
 const mode=(a,list,k)=>h`<div class="trMode">${list.map(([id,n])=>h`<button aria-pressed="${k===id}" data-a="${a}:${id}">${n}</button>`)}</div>`;
 const byDay=(p,d)=>p.stops.filter(x=>x.d===d).sort(T.compare);
 const areaName=(p,d)=>T.cityAt(p,d).name;
 const dated=(p,s)=>s.d>=p.start&&s.d<=p.end;
 const fix=x=>x.booking||x.file;
 const code=x=>['交通'].includes(x)?'transit':['咖啡廳','美食'].includes(x)?'pot':({休息:'rest',攝影:'camera',住宿:'lodge',動漫巡禮:'cards',集合:'pals',展覽:'pass',購物:'pantryBag'}[x]||'pin');
 const label=(x,n)=>n||(x.booking?'預約':x.keep?'保留':x.flex?'彈性':x.ai&&x.auto?'AI':x.auto?'建議':'');
 const notify=p=>p.stops.filter(x=>!dated(p,x)||!x.t);
 const dist=(a,b)=>{const m=a&&A.distance(a,b);return (m||m===0)?(m<1?Math.round(m*1000)+' m':T.round(m)+' km'):''};
 const clock=x=>x.t?(x.t+'–'+(T.hm(T.minutes(x.t)+(+x.dur||0))||'隔日')):'待定';
 const active=(a,n,on=false)=>h`<button class="trPill" data-a="${a}" aria-pressed="${on}">${n}</button>`;
 const minutesLabel=n=>n<60?n+' 分':Math.floor(n/60)+' 小時'+(n%60?' '+n%60+' 分':'');
 function line(p,x,i,rows,simple=false){
  const flag=label(x),km=i?dist(rows[i-1],x):'',gap=i&&x.t&&rows[i-1].t?T.minutes(x.t)-T.minutes(rows[i-1].t)-rows[i-1].dur:null;
  return h`<div class="trSlot ${simple?'compact':''}" data-slotid="${x.id}">
   ${!simple&&i>0&&(x.ride||km||gap!=null&&gap<0)?h`<div class="trHop">${ic(x.ride==='步行'?'walk':'route')}${[x.ride,km?'直線 '+km:'',gap!=null?(gap<0?'重疊 ':'間隔 ')+minutesLabel(Math.abs(gap)):''].filter(Boolean).join('　')}</div>`:''}
   <div class="trStopRow">
    <time>${x.t||'待定'}${!simple?h`<small>${x.dur} 分</small>`:''}</time>
    <i>${ic(code(x.kind))}</i>
    <button class="trStopBody" data-a="trStop:${x.id}">
     <b>${x.n}</b>
     <small>${K.uniq([!simple?x.area||x.city:'',x.kind,flag,x.cost?T.money(x.cost,p.base):'']).join(' · ')}</small>
     ${simple?'':x.address||x.note&&!(x.ai&&x.note==='AI 草稿，請核對地點與班次')?h`<span>${x.address||x.note}</span>`:''}
    </button>
    ${simple?icoBtn('trStop:'+x.id,'right','查看行程'):fix(x)?icoBtn('trStop:'+x.id,'pass','檢視預約'):h`<button class="trGrip" aria-label="移動${x.n}" title="拖曳到其他時間，或點按調整順序" data-a="trMove:${x.id}">${ic('drag')}</button>`}
   </div>
  </div>`
 }
 function section(p,d,m){
  const rows=byDay(p,d),issues=T.issues(p,d),waiting=notify(p),city=T.cityAt(p,d),hotel=p.files.find(x=>x.type==='hotel'&&x.d<=d&&(x.end||x.d)>=d);
  const pane=h`${head2(day(d)+' · '+city.name,'trDayCity','換城市')}
    ${btn('trPlanAI:day','AI 安排行程','wide','spark')}
    ${hotel?jump('trFile:'+hotel.id,'lodge',hotel.n,hotel.address||'住宿資訊'):''}
    ${issues.length||waiting.length?jump('trConflicts','info',issues.length?'有 '+issues.length+' 項時間提醒':'有 '+waiting.length+' 項待安排',issues[0]?.msg||'查看日期或時間'):''}
    ${rows.length?h`<div class="trScrollStops">${rows.map((x,i)=>line(p,x,i,rows,m==='list'))}</div>`:empty('pin','留白的一天','加個景點，或留給當天決定。')}
    ${row(btn('trAddStop','新增行程','','plus'),btn('trPickPoi','找景點','s','pin'))}`;
  return h`<div class="trColumns trTimeline"><section>${pane}</section><section>
    ${head2('接下來去哪裡？','trReplan','比較方案')}
    ${(J.miniMap&&rows.length)?J.miniMap(p,d):''}
    ${jump('trTidy','route','減少往返','查看鄰近順序，固定預約維持原時段')}
    ${jump('trRain','cloud','雨天備案','收藏室內安排和改天想法')}
    ${jump('trImport','download','匯入行程','貼上文字、清單或開啟檔案')}
    ${jump('trHistory','rewind','歷史版本',p.history.length?'查看先前的 '+p.history.length+' 份行程':'編輯前的行程會出現在這裡')}
   </section></div>`
 }
 function board(p,s){
  const from=Math.floor(s.day/6)*6,ds=T.dates(p),num=Math.min(from+6,ds.length);
  return h`${btn('trPlanAI','AI 安排行程','wide','spark')}<div class="trBHead">${icoBtn('trDay:'+Math.max(0,from-6),'left','前六天')}<b>DAY ${pad2(from+1)} — ${pad2(num)}</b>${icoBtn('trDay:'+Math.min(ds.length-1,num),'right','後六天')}</div>
  <div class="trBoard">${ds.slice(from,num).map((d,i)=>h`<article><button class="trBH" data-a="trSee:${from+i}"><b>${day(d)}</b><span>${areaName(p,d)}</span>${ic('right')}</button>
    ${byDay(p,d).map(s=>h`<button class="trPost" data-a="trStop:${s.id}"><span>${ic(code(s.kind))}${clock(s)}</span><b>${s.n}</b><small>${s.kind}　${label(s)}</small></button>`)}
    ${btn('trDayAdd:'+(from+i),'加入','s sm wide','plus')}</article>`)}</div>`
 }
 function calendar(p,s){
  const ds=T.dates(p),m=current(p).slice(0,7),date0=m+'-01',first=new Date(date0+'T12:00:00').getDay(),end=32-new Date(m+'-01T12:00:00').getDate();
  const days=new Date(Date.UTC(+m.slice(0,4),+m.slice(-2),0)).getUTCDate(),d1=Math.max(0,T.diff(p.start,date0)-1),d2=Math.min(ds.length-1,T.diff(p.start,date0)+days);
  return h`<div class="trBHead">${icoBtn('trDay:'+d1,'left','前一個月')}<b>${m.slice(0,4)} 年 ${Number(m.slice(5))} 月</b>${icoBtn('trDay:'+d2,'right','下一個月')}</div>
   <div class="trMonth">${[...WD].map(t=>h`<span>${t}</span>`)}${Array.from({length:first},()=>h`<i></i>`)}${Array.from({length:days},(_,i)=>{
    const d=T.shift(date0,i),j=ds.indexOf(d),x=byDay(p,d);
    return j<0?h`<i>${i+1}</i>`:h`<button data-a="trSee:${j}" aria-pressed="${s.day===j}">${i+1}<small>${x.length} 站</small></button>`
   })}</div>${section(p,current(p),'list')}`
 }
 function render(p,s){
  const d=current(p),m=s.mode;
  return h`${mode('trMode',modes,m)}${m==='board'?board(p,s):m==='calendar'?calendar(p,s):h`${daysBar(p)}${section(p,d,m)}`}`
 }
 sub('route','每日行程','route',render,'行程');
 ACTS.trMode=k=>{if(k==='map')return go('map');state(work()).mode=k;UI.render()};
 ACTS.trSee=i=>{state(work()).mode='line';ACTS.trDay(i)};
 ACTS.trDayAdd=i=>{state(work()).day=+i;ACTS.trAddStop()};
 ACTS.trDayCity=()=>{
  const p=work(),d=current(p);
  form(day(d)+' 的城市',()=>h`${select('c','這天的目的地',p.cities.map((x,i)=>[i,x.name]),p.cities.indexOf(T.cityAt(p,d)))}${quiet('只換建議城市，保留已加地點')}`,v=>edit(q=>q.areas[d]=+v.c,{p,all:true,msg:'已調整'}))
 };
 const steps=(p=work())=>T.dates(p).map(d=>[d,day(d)+'　'+areaName(p,d)]);
 const mini=x=>h`<p class="trBrief"><time>${x.d.slice(5).replace('-','.')} · ${x.t||'待定'}</time> <b>${x.n}</b>${x.kind?h`<small>${x.kind}</small>`:''}</p>`;
 const nofile=['','不連結'];
 const who=J.who;
 function addStop(p=work(),x=null,preset={}){
  const has=!!x,d=x?.d||current(p),last=byDay(p,d).filter(x=>x.t).at(-1),t=last?T.hm(T.minutes(last.t)+last.dur+30):'09:00';
  x=x||T.slot(d,t,'',60,'自由探索',{city:areaName(p,d),...preset});
  const types=K.uniq([...T.kinds,x.kind]),places=K.uniq(p.cities.map(y=>y.name).concat(x.city));
  // Re-resolve a library pin when a place changes. Never overwrite manual coordinates.
  function proposal(values){
   const coords=A.coord(values.lat,values.lng);
   if(coords&&(!x.pin||+values.lat!==x.lat||+values.lng!==x.lng)||!coords&&(x.pin||A.coord(x.lat,x.lng)))return null;
   const city=p.cities.find(c=>c.name===values.city);
   if(!city||!values.n.trim()||has&&values.city===x.city&&values.n.trim()===x.n)return null;
   const point=A.matchPin(city,values.n);
   if(point?.id===x.pin||!point&&!x.pin)return null;
   return {point,label:point?(x.pin?'改標「':'標記「')+point.n+'」':'清除原地圖標記'}
  }
  function mapPrompt(f){
   const box=f.querySelector('.trMapHint');
   function paint(){
    const {n,city,lat,lng}=f.elements;
    const v=proposal({n:n.value,city:city.value,lat:lat.value,lng:lng.value});
    if(box.dataset.hint===(v?.label||''))return;
    box.dataset.hint=v?.label||'';
    box.innerHTML=v?val(check('mapChoice',v.label,true)):''
   }
   f.oninput=paint;f.onchange=paint;paint()
  }
  const header=h`${input('n','地點或活動',x.n,'text',{ph:'例　海邊散步',req:true})}
   ${group(select('kind','活動類別',types,x.kind),select('city','城市',places,x.city||areaName(p,d)))}
   <div class="trMapHint" aria-live="polite"></div>
   ${input('d','當地日期',d,'date',{min:p.start,max:p.end,req:true})}
   ${group(input('t','開始時間',x.t,'time'),num('dur','停留幾分鐘',x.dur,{step:1,min:1,max:1440,req:true}))}
   ${group(select('ride','怎麼前往',[['','待決定'],...T.transports],x.ride),num('transfer','交通預留分鐘',x.transfer??'',{max:1440,step:1}))}`;
  form(has?'編輯行程':'新增行程',()=>h`${header}
   ${input('address','地址或集合點',x.address,'text',{maxlength:230})}
   ${area('note','旅行筆記',x.note,'交通、訂位提醒或攝影角度')}
   ${group(num('cost','預估費用 · '+p.base,x.cost),select('who','聯絡人',who(p),x.who))}
   ${check('keep','重排時保留這一站',x.keep||x.booking||!has)}${check('booking','這是已確認的預約',x.booking)}
   <details class="trExtra"${attr('open',!!x.rain||!!x.file)}><summary>開放時間、座標與備案</summary>
    ${group(input('open','開放',x.open,'time'),input('close','結束',x.close,'time'))}
    ${group(num('lat','緯度',x.lat,{min:-90,max:90}),num('lng','經度',x.lng,{min:-180,max:180}))}
    ${input('rain','雨天備案',x.rain)}${input('site','查證網址',x.site,'url',{ph:'https://',maxlength:1000})}
    ${select('file','關聯票券',[nofile,...p.files.map(y=>[y.id,y.n])],x.file)}
   </details>`,v=>{
    const n=ensure(v.n);if((v.lat!==''||v.lng!=='')&&!A.coord(v.lat,v.lng))throw Error('請同時填寫有效的經度與緯度。');
    if(v.site&&!K.validLink(v.site))throw Error('請使用 https 開頭的完整網址。');
    const r={...x,...v,n,keep:!!(v.keep||v.booking),booking:!!v.booking,auto:false,flex:false,dur:+v.dur,cost:+v.cost,lat:v.lat===''?null:+v.lat,lng:v.lng===''?null:+v.lng,transfer:v.transfer===''?null:+v.transfer};
    const map=v.mapChoice&&proposal(v);
    delete r.mapChoice;
    if(map){
     const a=map.point;
     Object.assign(r,{pin:a?.id||'',lat:a?.lat??null,lng:a?.lng??null,area:a?.area||''})
    }else if(r.pin&&(!A.coord(r.lat,r.lng)||r.lat!==x.lat||r.lng!==x.lng)){r.pin='';r.area=''}
    if(x.city!==r.city&&x.pin===r.pin){r.pin='';r.area=''}
    if(x.pin&&x.pin!==r.pin){
     const old=A.landmarks(p.cities.find(c=>c.name===x.city)).find(z=>z.id===x.pin);
     if(old&&r.note===old.note)r.note=''
    }
    const stops=p.stops.filter(x=>x.id!==r.id).concat(r).sort(T.compare);
    const issues=T.issues({...p,stops},r.d).filter(i=>i.id===r.id||i.msg.includes(r.n));
    edit(q=>T.savePlan(q,has?'編輯「'+n+'」前':'加入「'+n+'」前',stops),{p,all:true,link:true,confirm:issues.length?h`<h3>時間提醒</h3>${issues.map(x=>quiet(x.n+' · '+x.msg))}`:'',msg:'已儲存行程',after:q=>{
     state(q).day=T.diff(p.start,r.d);state(q).active=r.id;
     if(UI.sub==='map'||UI.sub==='route'||UI.sub==='book')UI.render()
    }})
   },{button:has?'儲存這一站':'加入行程',icon:has?'check':'plus',after:mapPrompt})
 }
 ACTS.trAddStop=()=>addStop();
 ACTS.trStopEdit=id=>{const p=work(),x=item(p,'stops',id);if(x?.viaTicket&&item(p,'files',x.file)){ACTS.trFileEdit(x.file);return}if(x)addStop(p,x)};
 ACTS.trStopCopy=id=>{const p=work(),x=item(p,'stops',id);if(x)addStop(p,null,{...x,id:uid('s'),d:current(p),file:'',viaTicket:false,booking:false,votes:[],keep:true})};
 ACTS.trStopRemove=id=>{
  const p=work(),x=item(p,'stops',id);if(!x)return;
  ask2('移除這一站？',x.n+'。只移除行程，保留票券、預約和費用','移除行程',()=>{
   action(q=>T.savePlan(q,'移除「'+x.n+'」前',q.stops.filter(y=>y.id!==id)),{p,all:true,link:true,msg:'已從行程移除'})
  })
 };
 ACTS.trStop=id=>{
  const p=work(),x=item(p,'stops',id);if(!x)return;
  const who=item(p,'members',x.who),file=item(p,'files',x.file);
  const source=A.source(p.cities.find(c=>c.name===x.city)||T.cityAt(p,x.d),x);
  Sheet.open({title:x.n,body:()=>h`<div class="trPage">
   <div class="trTags">${[x.kind,x.city,x.area,label(x)].filter(Boolean).map(y=>tag(y))}</div>
   <h2>${day(x.d)}　${clock(x)}</h2>
   ${quiet([x.ride,x.transfer!=null?'預留 '+x.transfer+' 分鐘':'','停留 '+x.dur+' 分鐘',x.cost?T.money(x.cost,p.base):''].filter(Boolean).join(' · '),'route')}
   ${x.address?h`<p>${ic('pin')} ${x.address}</p>`:''}${x.note?h`<p class="trText">${x.note}</p>`:''}
   ${x.rain?quiet('雨天備案 · '+x.rain,'cloud'):''}
   ${x.site?link(x.site,'查看地點資訊'):''}${x.open||x.close?quiet('開放時段 '+(x.open||'？')+' — '+(x.close||'？'),'time'):''}
   ${source?link(source,'維基數據 · 地標資料'):''}
   ${who?h`<p>聯絡人 · ${who.n}</p>`:''}
   ${T.issues(p,x.d).filter(y=>y.id===id).map(y=>quiet(y.msg))}
   ${file?jump('trFile:'+file.id,'pass',file.n,'關聯票券與預約'):''}
   ${jump('trPinGo:'+id,'tripMap',A.coord(x.lat,x.lng)?'在地圖上查看':'在地圖上標記')}
   ${J.stopExtras?.(p,x)||''}
   ${row(btn('trStopCopy:'+id,'複製','s sm','layers'),btn('trStopRemove:'+id,'移除','warn s sm','trash'))}
  </div>`,foot:()=>btn('trStopEdit:'+id,'編輯行程','wide','edit')})
 };
 ACTS.trConflicts=()=>{
  const p=work(),pending=notify(p),opts=T.dates(p).flatMap(d=>T.issues(p,d).map(x=>({...x,d})));
  Sheet.open({title:'需要確認的安排',body:()=>h`
   ${pending.length?head2('待安排'):''}${pending.map(x=>jump('trStopEdit:'+x.id,'pin',x.n,x.d+'　'+(!dated(p,x)?'超出旅行日期':'待填時間')))}
   ${opts.length?head2('時間提醒'):''}${opts.map(x=>jump((x.file?'trFile:':'trStop:')+x.id,'info',x.n,day(x.d)+'　'+x.msg))}
   ${!pending.length&&!opts.length?empty('check','目前沒有時間衝突','這裡只檢查已填入的時間。'):''}
   ${quiet('時間依各地時區，請核對交通和報到時間')}`})
 };
 // Reuse the same offline place picker in itinerary and map mode.
 function results(pins,forId,q='',max=8){
  const items=[];
  pins.forEach((a,i)=>{if(A.matches(a,q))items.push([a,i])});
  const shown=items.slice(0,max);
  return h`<small role="status">找到 ${items.length} 個地點</small>
   ${shown.map(([a,i])=>jump(forId?'trMarkSpot:'+forId+':'+i:'trPoi:'+i,code(a.kind),a.n,a.area+' · '+a.kind))}
   ${shown.length<items.length?btn('trVenueMore','再看一些','s sm wide'):''}`
 }
 J.venueChooser=(pins,id='',q='',max)=>h`<div class="trVenue">
   <input class="in" type="search" data-i="trVenueSearch" aria-label="搜尋地點與地區" placeholder="搜尋地點或地區" maxlength="80" autocomplete="off" value="${q}">
   <div id="trVenueResults">${results(pins,id,q,max)}</div>
  </div>`;
 function filterVenues(q,more=false){
  const s=Sheet.top(),box=$('#trVenueResults');
  if(!box||!s?.pins)return;
  s.query=q;s.max=more?(s.max||8)+8:8;
  box.innerHTML=val(results(s.pins,s.forId,q,s.max))
 }
 ACTS.trVenueSearch=q=>filterVenues(q);
 ACTS.trVenueMore=()=>filterVenues(Sheet.top().query||'',true);
 ACTS.trPickPoi=()=>{
  const p=work(),city=T.cityAt(p,current(p)),pins=A.landmarks(city);
  const panel={title:city.name+'的小旅行',pins,body:()=>h`
   ${pins.length?h`${quiet('離線景點，請核對交通和開放時間','pin')}
    ${J.venueChooser(pins,'',panel.query,panel.max)}`:quiet('可自行加入地點與座標')}
   ${btn('trAddStop','手動新增','wide s','plus')}`};
  Sheet.open(panel)
 };
 ACTS.trPoi=i=>{
  const p=work(),a=Sheet.top()?.pins?.[i];if(!a)return;
  addStop(p,null,{n:a.n,city:a.city,area:a.area,kind:a.kind,pin:a.id,note:a.note,lat:a.lat,lng:a.lng})
 };
 ACTS.trRain=()=>{
  const p=work(),ds=byDay(p,current(p)),custom=ds.filter(x=>x.rain);
  Sheet.open({title:'雨天備案',body:()=>h`${custom.map(x=>jump('trStop:'+x.id,'cloud',x.n,x.rain))}
   ${quiet('雨天優先找室內景點，可自訂備案')}
   ${jump('trReplan:rain','swap','比較雨天方案')}${jump('trPickPoi','pin','自己選景點')}`})
 };


 // A drag exchanges ordered time slots. The duration, cost, note and
 // coordinates stay with the place. Ticket reservations are never swapped.
 function schedule(rows,ordered){
  const moving=rows.filter(x=>!fix(x));
  if(moving.length!==ordered.length||moving.some(x=>!ordered.includes(x)))throw Error('請重新選擇行程。');
  let end=0;
  const timed=new Map();
  moving.forEach((x,i)=>{
   const start=T.time(x.t)?Math.max(end,T.minutes(x.t)):null;
   const s=ordered[i];
   const t=start==null?'':T.hm(start);
   if(start!=null)end=start+s.dur+(s.transfer??10);
   timed.set(s.id,{...s,t})
  });
  const merged=rows.map(s=>timed.get(s.id)||s);
  return merged.sort(T.compare)
 }
 function arrange(p,d,ordered,reason,checkAll=false){
  const dayStops=schedule(byDay(p,d),ordered),stops=[...p.stops.filter(x=>x.d!==d),...dayStops].sort(T.compare);
  const issues=T.issues({...p,stops},d);
  const swap=q=>T.savePlan(q,reason+'前',stops);
  if(checkAll||issues.length||dayStops.some(x=>!x.t))form(reason,()=>h`
   ${dayStops.map(mini)}
   ${dayStops.some(x=>!x.t)?quiet('有尚未安排時間的地點。'):''}
   ${issues.map(y=>quiet(y.n+' · '+y.msg))}
   ${quiet('保留預約時段，請核對交通','time')}`,()=>edit(swap,{p,all:true,msg:'已更改順序'}),{button:'採用新順序'});
  else action(swap,{p,all:true,msg:'已調整，可從行程歷史還原'})
 }
 function moveSlot(p,id,other){
  const d=current(p),rows=byDay(p,d).filter(x=>!fix(x)),i=rows.findIndex(x=>x.id===id),j=rows.findIndex(x=>x.id===other);
  if(i===j||i<0||j<0)return;
  rows.splice(j,0,rows.splice(i,1)[0]);arrange(p,d,rows,'調整順序')
 }
 ACTS.trMove=id=>{
  const p=work(),d=current(p),m=byDay(p,d).filter(x=>!fix(x)),i=m.findIndex(y=>y.id===id);
  if(i<0)return;
  Sheet.open({title:'移動這一站',body:()=>h`<h3>${m[i].n}</h3>
   ${i?jump('trMoveTo:'+id+':'+m[i-1].id,'up','移到上一站',m[i-1].n):''}
   ${i<m.length-1?jump('trMoveTo:'+id+':'+m[i+1].id,'down','移到下一站',m[i+1].n):''}
   ${jump('trStopEdit:'+id,'cal','換日期或時間')}${quiet('保留預約，必要時順延其他站')}`})
 };
 ACTS.trMoveTo=(id,other)=>moveSlot(work(),id,other);
 function bind(p){
  for(const el of $$('.trGrip')){
   el.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    const line=el.closest('.trSlot'),y=e.clientY,x=e.clientX;
    let to=null,moving=false;
    el.setPointerCapture(e.pointerId);
    el.onpointermove=ev=>{
      if(ev.pointerId!==e.pointerId)return;
      if(!moving&&Math.hypot(ev.clientX-x,ev.clientY-y)<7)return;
      moving=true;line.classList.add('moving');to?.classList.remove('willmove');
      const targets=$$('.trSlot').filter(x=>x.querySelector('.trGrip')),midel=t=>{const a=t.getBoundingClientRect();return Math.abs((a.top+a.bottom)/2-ev.clientY)};
      to=targets.sort((a,b)=>midel(a)-midel(b))[0];
      if(to&&to!==line)to.classList.add('willmove');
      if(ev.clientY>innerHeight-110)scrollBy(0,13);else if(ev.clientY<75)scrollBy(0,-13)
    };
    el.onpointerup=el.onlostpointercapture=el.onpointercancel=ev=>{
     el.onpointermove=el.onpointerup=el.onlostpointercapture=el.onpointercancel=null;
     line.classList.remove('moving');to?.classList.remove('willmove');
     if(!moving||ev.type!=='pointerup')return;
     const consume=c=>c.stopImmediatePropagation();
     el.addEventListener('click',consume,{once:true});setTimeout(()=>el.removeEventListener('click',consume),240);
     if(to&&to!==line&&line.isConnected)moveSlot(p,line.dataset.slotid,to.dataset.slotid)
    }
   }
  }
  J.bindMini?.(p)
 }
 views.get('route').mounted=bind;
 ACTS.trTidy=()=>{
  const p=work(),d=current(p),m=byDay(p,d).filter(x=>!fix(x)),pts=T.route(m);
  if(pts.length<3)return Sheet.open({title:'調整每日路線',body:()=>h`${quiet('至少選三個可移動的定位點，從首站出發')}${btn(url('map',p),'在地圖上標記','wide s','tripMap')}`});
  const distance=a=>a.slice(1).reduce((t,x,i)=>t+A.distance(x,a[i]),0);
  const was=m.filter(x=>A.coord(x.lat,x.lng));
  // Uncross the nearest-neighbour seed, keeping the start fixed.
  if(pts.length<=100)for(let n=0;n<3;n++){
   let better=false;
   for(let i=1;i<pts.length-1;i++)for(let j=i+1;j<pts.length;j++){
    const old=A.distance(pts[i-1],pts[i])+(pts[j+1]?A.distance(pts[j],pts[j+1]):0);
    const now=A.distance(pts[i-1],pts[j])+(pts[j+1]?A.distance(pts[i],pts[j+1]):0);
    if(old>now+.001){pts.splice(i,j-i+1,...pts.slice(i,j+1).reverse());better=true}
   }
   if(!better)break
  }
  const old=distance(was),next=distance(pts);
  if(next>=old-.005)return toast('沒找到更短的直線路徑');
  let i=0;
  arrange(p,d,m.map(x=>A.coord(x.lat,x.lng)?pts[i++]:x),'估計直線 '+T.round(old)+' → '+T.round(next)+' km',true)
 };
 function listing(p,rows,ix=0){
  const groups=new Map();
  for(const x of rows.slice().sort(T.compare)){if(!groups.has(x.d))groups.set(x.d,[]);groups.get(x.d).push(x)}
  return h`<div class="trDigest">${Array.from(groups,([d,a],i)=>h`<details${attr('open',T.diff(p.start,d)===ix)}><summary>${day(d)} · ${areaName(p,d)}<small>${a.length} 站</small></summary>${a.map(mini)}</details>`)}${!groups.size?quiet('手動安排的空白行程'):''}</div>`
 }
 function comparePlan(p,what='經典',opt={}){
  const pinned=p.stops.filter(x=>x.keep||fix(x)||opt.manual&&!x.auto),must=T.split(p.must).filter(n=>!pinned.some(y=>y.n===n));
  const pace=T.paces.includes(what)?what:p.pace;
  const rows=opt.rows||T.generate(p,{keep:pinned,pace,rain:what==='雨天',offset:+(opt.offset||0),must});
  const focused=opt.focus?T.diff(p.start,opt.focus):state(p).day;
  const keep=opt.ai?new Set(p.stops.map(s=>s.id)):null;
  const c=opt.ai?J.stagePlan(p,rows,keep,opt.focus):null;
  const dlg={itinerary:c,capture:()=>c?.capture(),title:opt.ai?'比較 AI 行程':opt.rows?'預覽歷史版本':'比較行程方案',kind:'plan',p,rows,what,pace,opt,
   after:m=>{if(c)$('[data-a=trAdopt]',m).disabled=c.off.size===c.source.length},
   body:()=>{
    const decision=c?.result(),stops=decision?.stops||rows;
    const next=new Set(stops.map(x=>x.id)),note=p.stops.filter(x=>!next.has(x.id));
    const issues=T.dates(p).flatMap(d=>T.issues({...p,stops},d));
    const selected=c?.off.size?stops.filter(x=>x.ai&&!keep.has(x.id)):null;
    return h`<div class="trPage">
    ${opt.ai?h`${quiet(selected?decision.notice:opt.ai,'spark')}${J.draftDays(p,c?.display()||rows,keep,c)}${typeof opt.review==='function'?opt.review(selected):opt.review||''}${quiet('請核對開放時間和班次')}`:''}
    ${!opt.rows?h`${mode('trPlanMode',[...T.paces,'雨天'].map(n=>[n,n]),what)}
    ${row(btn('trPlanShift','換一組','s sm','swap'),active('trPlanManual','保留手動行程',opt.manual!==false))}
    ${quiet('本機重排保留預約與指定站點','paw')}
    ${btn('trPlanAI','AI 安排行程','s wide','spark')}`:''}
    ${opt.ai?h`<details class="trExtra"><summary>查看原行程 · ${p.stops.length} 站</summary>${listing(p,p.stops,focused)}</details>`:h`<div class="trCompare"><section><h3>目前 · ${p.stops.length} 站</h3>${listing(p,p.stops,focused)}</section><section><h3>${opt.rows?'還原後':what+'版'} · ${rows.length} 站</h3>${listing(p,rows,focused)}</section></div>`}
    ${issues.map(x=>quiet(x.n+' · '+x.msg))}
    ${note.length?h`<details class="trExtra"><summary>將被替換的 ${note.length} 站</summary>${note.map(mini)}</details>`:''}
    ${quiet('保留票券、預約、費用與行李')}<p class="bkError" role="alert"></p>
   </div>`},foot:()=>h`${btn('close','返回','s')}${btn('trAdopt',opt.ai?'採用 AI 草稿':opt.rows?'還原行程':'採用方案','','check')}`};
  Sheet.open(dlg)
 }
 ACTS.trReplan=key=>{const p=work();comparePlan(p,key==='rain'?'雨天':p.pace,{manual:true})};
 function redisplay(extra={},n){
  const {kind,p,what,opt}=Sheet.top();if(kind!=='plan')return;
  Sheet.close();comparePlan(p,n||what,{...opt,...extra})
 }
 ACTS.trPlanMode=k=>redisplay({},k);
 ACTS.trPlanShift=()=>redisplay({offset:(Sheet.top().opt.offset||0)+1});
 ACTS.trPlanManual=()=>redisplay({manual:!Sheet.top().opt.manual});
 ACTS.trAdopt=()=>{
  const {p,pace,rows,opt,itinerary}=Sheet.top();
  const draft=itinerary?.result();
  if(draft&&!draft.total)return toast('請選擇要採用的行程');
  action(q=>{
   if(!opt.rows)q.pace=pace;
   if(opt.ai){q.mode='online';q.onlineDay=draft?.count||opt.dayCount;q.onlineNotice=itinerary?.off.size?draft.notice:opt.ai}
   T.savePlan(q,opt.ai?'AI 安排前':opt.rows?'還原版本之前':'再次規劃前',draft?.stops||rows)
  },{p,all:true,link:true,go:'route',returnTo:opt.ai?'trPlanAI:day':opt.rows?'trHistory':'trReplan',msg:'手帳已更新'})
 };
 ACTS.trHistory=()=>{
  const p=work();
  Sheet.open({title:'行程歷史',body:()=>h`${quiet('保留最近 10 版行程，不含附件與帳本')}
   ${p.history.length?p.history.map((x,i)=>jump('trRecover:'+i,'rewind',x.n,new Date(x.at).toLocaleString('zh-TW')+' · '+x.stops.length+' 站')):empty('rewind','還沒有先前版本','更改行程後可以到這裡預覽與還原。')}`})
 };
 ACTS.trRecover=i=>{
  const p=work(),past=p.history[i];if(!past)return;
  const keep=p.stops.filter(fix),s=[...past.stops.filter(x=>!keep.some(y=>x.id===y.id)),...keep].sort(T.compare);
  comparePlan(p,'還原',{rows:s})
 };
 Object.assign(J,{mode,steps,who,mini,listing,code,minutesLabel,stopClock:clock,byDay,addStop,dist,comparePlan})
})();

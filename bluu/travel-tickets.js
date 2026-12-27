'use strict';
(()=>{
 const A=BluuAtlas,T=BluuTravel,J=BluuJournal,K=BluuKit;
 const {input,num,select,area,check,group,row,attr,quiet,tag,empty,link,form,amount,ensure}=K;
 const {work,go,url,state,sub,action,edit,item,remove,day,span,ticket,views,current,daysBar}=J;

 const kinds={
  flight:['航班','plane'],hotel:['住宿','lodge'],ride:['交通','transit'],event:['活動','pass'],table:['餐廳','pot'],ticket:['票券','pass'],net:['eSIM','globe'],cover:['保險','safePin'],doc:['文件','paper'],shop:['購物','pantryBag'],order:['郵寄','stampMail']
 };
 const bookKeys=['flight','hotel','ride','event','table','ticket'];
 const docs=['doc','cover'];
 const stateNames=['待確認','已預訂','已確認','延誤','取消','退款申請中','已退款','完成'];
 const transferData=[
   ['flight','前往機場前',['航班、出發機場與航廈','官方報到、託運和登機截止時間','護照、簽證及轉機要求','行李與電池規則','交通、集合與報到預留']],
   ['flight','機場報到',['看航班資訊板核對櫃檯','依航空公司流程報到和託運','收好行李牌與登機證','跟隨安檢和出境標示','再次確認登機口和時間']],
   ['flight','轉機與抵達',['確認航廈、轉機和再安檢要求','向承運公司確認行李是否直掛','入境、行李轉盤和海關','核對接機人與集合點','檢查行李，異常時保留憑證並向服務台詢問']],
   ['flight','異動與遺失',['查閱航空公司最新公告','向服務櫃檯確認後續航段和住宿','核對退改與保險條款','保管延誤、遺失申報與費用單據','告知同行者與接機人']],
   ['hotel','辦理入住',['核對訂房與取消條款','確認入住、押金和退房時間','查看安全出口及設施開放時間','確認早餐、行李寄放及領取方式']],
   ['ride','乘車前',['核對班次、車站與出口','確認月台、方向和末班時間','核對座位、轉乘和車票效期','留意營運異動和無障礙動線']]
 ];
 const choices=Object.keys(kinds).map(k=>[k,kinds[k][0]]);
 const zones=()=>{try{return Intl.supportedValuesOf('timeZone')}catch{return K.uniq(BluuPlaces.zones)}};
 const homeZone=()=>Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';
 const zoneList=(p,x,y)=>[['','未指定'],...K.uniq([homeZone(),...p.cities.map(c=>c.zone),x,y,'UTC',...zones()])];
 const clocks=new Map();
 function clock(zone,when=Date.now()){
  try{
   let fmt=clocks.get(zone);if(!fmt){
    fmt=new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});clocks.set(zone,fmt)
   }
   const a=Object.fromEntries(fmt.formatToParts(new Date(when)).map(x=>[x.type,x.value]));
   return {d:[a.year,a.month,a.day].join('-'),t:a.hour+':'+a.minute}
  }catch{return null}
 }
 // Resolve local wall time independently in both zones. Missing and
 // ambiguous times during daylight-saving transitions need human checking.
 function instant(d,t,z){
  if(!T.date(d)||!T.time(t)||!z)return null;
  const wanted=Date.parse(d+'T'+t+':00Z'),valid=new Set();
  for(const offset of [-1,0,1]){
   const base=wanted+offset*86400000,c=clock(z,base);if(!c)continue;
   const cand=wanted+base-Date.parse(c.d+'T'+c.t+':00Z'),back=clock(z,cand);
   if(back?.d===d&&back.t===t)valid.add(cand)
  }
  return valid.size===1?[...valid][0]:null
 }
 function timing(x){
  const a=instant(x.d,x.t,x.fromZone),b=instant(x.end||x.d,x.arrive,x.toZone);
  return {a,b,min:a!=null&&b!=null?(b-a)/60000:null}
 }
 const spanMin=n=>n==null?'待核對時區':n<0?'抵達早於出發，請核對':(Math.floor(n/60)?Math.floor(n/60)+' 小時 ':'')+n%60+' 分';
 const subInfo=x=>[x.d&&T.date(x.d)?day(x.d):'',x.t,x.status].filter(Boolean).join(' · ');
 const menu=k=>K.keyOf(kinds,k,kinds.ticket);
 const extras={
   flight:[['carrier','航空公司'],['seat','座位'],['counter','報到櫃檯'],['gate','登機門'],['checkin','報到時間'],['board','登機時間'],['bag','行李額度'],['belt','轉盤'],['pickup','抵達接機'],['via','轉機與行李直掛'],['delay','異動與遺失處理'],['cancel','退改政策']],
   hotel:[['room','房型'],['floor','樓層'],['breakfast','早餐時段及地點'],['facility','設施與服務'],['luggage','寄放與領取時間'],['deposit','押金和其他費用'],['cancel','取消條件'],['access','交通便利性'],['feedback','住宿心得與回訪意願']],
   ride:[['line','路線與終點方向'],['platform','月台與出口'],['car','車廂'],['seat','座位'],['via','轉乘'],['card','交通卡或周遊券'],['balance','餘額／使用期限'],['parking','停車或還車資訊']],
   table:[['number','候位號碼'],['people','人數'],['menu','想點的料理'],['diet','已向店家確認的需求']],
   event:[['work','展覽／作品'],['guide','場館規則'],['seat','座位及集合'],['cancel','取消條件']],
   ticket:[['guide','使用規則'],['cancel','退換期限']],
   doc:[['purpose','用途'],['guide','需準備的文件'],['statusNote','辦理進度']],
   cover:[['carrier','保險公司'],['scope','保障範圍'],['claim','理賠進度及所需資料']],
   net:[['carrier','電信商'],['country','適用地區'],['limit','流量上限'],['used','已用流量'],['guide','啟用及客服資訊']],
   shop:[['store','店家'],['whoFor','對象、數量'],['model','規格或尺寸'],['compare','其他店家與價格'],['cancel','退換貨期限'],['tax','退稅辦理情形']],
   order:[['carrier','物流公司'],['parcel','包裹備註'],['where','取件方式及追蹤資訊']]
 };
 function stamp(x){
  const isMove=x.type==='flight'||x.type==='ride';
  return h`<button data-a="trFile:${x.id}" class="trPass ${x.type==='hotel'?'stay':''}">
   <span class="trPassMark">${ic(menu(x.type)[1])} ${menu(x.type)[0]} <b>${subInfo(x)}</b></span>
   <strong>${x.n}</strong>
   ${isMove?h`<span class="trTransport"><span>${x.from||'出發'}<b>${x.t||'待定'}</b></span>${ic('right')}<span>${x.to||'抵達'}<b>${x.arrive||'待定'}</b></span></span>`:
   h`<span>${[x.end&&x.end!==x.d?'至 '+x.end:'',x.address,x.room].filter(Boolean).join(' · ')}</span>`}
   <span class="trPassFooter">${[x.moving,x.carrier,x.seat,x.gate?'登機門 '+x.gate:'',x.type==='hotel'?x.arrive?'退房 '+x.arrive:'退房時間未填':''].filter(Boolean).join(' · ')||'查看詳情'}${ic('right')}</span>
  </button>`
 }
 function layovers(list){
  const rows=list.filter(x=>x.type==='flight'&&!['取消','已退款'].includes(x.status)).map(x=>({...timing(x),x})).filter(x=>x.a!=null&&x.b!=null).sort((a,b)=>a.a-b.a);
  return rows.slice(1).map(({a,x},i)=>{
   const prev=rows[i],gap=(a-prev.b)/60000;
   if(gap>1440)return '';
   const warn=gap<0?'兩段航班重疊':gap<(+prev.x.exit||0)+(+x.buffer||0)?'短於自行設定的緩衝':'請再確認換航廈與行李時間';
   return jump('trFile:'+x.id,'time',prev.x.n+' → '+x.n,(gap>=0?spanMin(gap)+' · ':'')+warn)
  }).filter(Boolean)
 }
 function pane(p,s,section){
  const flight=section==='flight',hotel=section==='hotel',all=!flight&&!hotel;
  const k=flight?'flight':hotel?'hotel':s.fileCategory||'all',n=menu(k)[0];
  const data=p.files.filter(x=>k==='all'||k===x.type).sort(T.compare),lay=flight?layovers(data):[];
  const map=all?'ticket':k;
  return h`${all?J.mode('trPassTab',[['all','全部'],...choices],k):''}
    ${row(btn('trNewFile:'+map,'新增'+(all&&k==='all'?'資料':n),'','plus'),btn('trFileRead','貼上訂單','s','paper'))}
    <div class="trColumns"><div>
    ${data.length?h`<div class="trPassList">${data.map(stamp)}</div>`:empty(menu(k)[1],'還沒有'+(k==='all'?'檔案':n),'加入手動紀錄、照片或 PDF，出發前可以離線查閱。')}
    </div><div>
    ${hotel&&data.length>1?jump('trHotelCompare','compare','比較住宿',data.length+' 個選項'):''}
    ${flight?h`${head2('航班與轉機')}${lay}
      ${jump('trConflicts','route','行程銜接檢查','查看機場緩衝時間和重疊安排')}
      ${jump(url('travelbook',p),'transit','火車、地鐵與接送','管理其他交通與票券')}
      ${quiet('班次和狀態由你手動核對。時差依裝置的時區資料計算，請以航空公司最新通知為準。')}`:''}
    ${hotel?h`${jump('trBringHome','lodge','退房檢查','收拾房間和行李')}
      ${jump(url('map',p),'tripMap','地圖與交通')}`:''}
    ${all?h`${jump('trPassTab:ride','transit','交通與周遊券') }${jump('trPassTab:net','globe','網路方案') }${jump('trPassTab:shop','pantryBag','旅途中購物') }${jump('trPassTab:doc','paper','文件效期與備註')}`:''}
    ${jump('trSafety','careCase','緊急資訊')}
    ${quiet('手帳的附件保存在本機，未加密。證號、付款條碼、身分文件與密碼請另行妥善保管。')}
    ${J.vaultJump?.(p)||''}
    </div></div>`
 }
 for(const [s,n,i,label]of [['flight','機票與轉機','plane','機票'],['hotel','飯店管理','lodge','住宿'],['travelbook','票券與文件','pass','票券']])sub(s,n,i,(p,state)=>pane(p,state,s),label);
 ACTS.trPassTab=k=>{state(work()).fileCategory=k;UI.render()};
 const fileField=(x,k,n,ph)=>input(k,n,x?.[k],'text',{ph:ph||'',maxlength:240});
 const details=(x,k)=>h`<div class="bkFields">${(extras[k]||[]).map(([key,n])=>fileField(x,key,n))}</div>`;
 function fileForm(p,x,key,preset={}){
  const a=x||{d:current(p),...preset},k=Object.hasOwn(kinds,key)?key:'ticket',moving=k==='flight'||k==='ride',hotel=k==='hotel',flight=k==='flight',options=zoneList(p,a.fromZone,a.toZone);
  const n=menu(k)[0],us=a.end||a.d||p.start;
  form(x?'編輯'+n:'新增'+n,()=>h`
    ${input('n',flight?'航班號碼':hotel?'住宿名稱':'名稱',a.n,'text',{req:true,ph:flight?'核對機票上的航班號碼':''})}
    ${group(select('status','目前狀態',stateNames,a.status||'待確認'),select('who','負責人',J.who(p),a.who))}
    ${group(input('d',hotel?'入住日':moving?'出發日期':'開始日',a.d,'date',{req:true}),input('t',hotel?'入住時間':moving?'當地出發時間':'時間',a.t,'time'))}
    ${group(input('end',hotel?'退房日':moving?'抵達日期':'結束或效期',x?.end||preset.end,'date',{req:hotel}),input('arrive',hotel?'退房時間':moving?'當地抵達時間':'結束時間',a.arrive,'time'))}
    ${moving?h`${k==='ride'?select('moving','交通工具',T.transports,a.moving):''}
      ${group(fileField(a,'from',flight?'出發機場、航廈':'出發站'),fileField(a,'to',flight?'抵達機場、航廈':'抵達站'))}
      ${group(select('fromZone','出發時區',options,a.fromZone||''),select('toZone','抵達時區',options,a.toZone||''))}
      ${flight?group(num('buffer','出發前預留分鐘',a.buffer??120,{max:1440,step:1}),num('exit','抵達後預留分鐘',a.exit??45,{max:1440,step:1})):''}
      ${quiet('跨時區時請選擇兩地時區。預留時間可調整，請依實際行程填寫。')}`:''}
    ${fileField(a,'address',hotel?'飯店地址（當地文字）':'地址或集合地點')}
    ${hotel?group(num('lat','緯度',a.lat,{min:-90,max:90}),num('lng','經度',a.lng,{min:-180,max:180})):''}
    ${group(num('cost','預計總費用 · '+p.base,a.cost||'',{step:.01}),input('deadline','確認期限',a.deadline,'date'))}
    <details class="trExtra"${attr('open',!!x)}><summary>${n}詳細資訊</summary>${details(a,k)}
     ${fileField(a,'contact','聯絡窗口')}${input('site','官方查詢網址',a.site,'url',{ph:'https://',maxlength:1400})}
    </details>
    ${area('note','備註',a.note)}
    ${a.pdf?h`${tag('已附 PDF')}${check('fileRemove','移除原附件')}${K.pick('file','替換附件','image/*,application/pdf')}`:K.filePick(a.file,'file','照片或 PDF',true)}
    ${quiet('只附不含敏感資訊的檔案。圖片會縮小，請留存原始票券。')}
    ${bookKeys.includes(k)?check('sync','把已填時段連到行程',x?p.stops.some(r=>r.file===x.id&&r.viaTicket):false):''}`,async(v,f,o)=>{
     const name=ensure(v.n),id=x?.id||uid('r');
     if(v.site&&!K.validLink(v.site))throw Error('請填完整的 https 網址。');
     if(hotel&&(v.lat||v.lng)&&!A.coord(v.lat,v.lng))throw Error('請同時填寫經緯度。');
     if(v.end&&v.end<v.d&&!moving)throw Error('請再確認開始及結束日期。');
     if(v.sync&&!v.t)throw Error('請先填入開始時間，再連到行程。');
     const r={...x,...v,id,type:k,n:name,cost:+v.cost,exit:+v.exit||0,buffer:+v.buffer||0,lat:v.lat?+v.lat:null,lng:v.lng?+v.lng:null};
     const timingNow=timing(r);
     if(moving&&timingNow.min!=null&&timingNow.min<0)throw Error('抵達時間早於出發，請檢查日期與兩地時區。');
     const file=await K.upload(f,o,x?.file,'file',true);
     r.file=file;r.pdf=!!file&&(file===x?.file?x.pdf:f.elements.file.files[0]?.type==='application/pdf');
     delete r.fileRemove;delete r.sync;
     const previous=p.stops.filter(s=>s.file===id&&s.viaTicket);
     const linked=!!v.sync&&!['取消','已退款'].includes(r.status);
     edit(q=>{
      J.upsert(q,'files',r);
      if(linked||previous.length&&v.sync||previous.length&&x){
       const old=q.stops.filter(s=>!(s.viaTicket&&s.file===id));
       const slot=(d,t,name,dur,piece='out')=>{
        const last=previous.find(y=>y.piece===piece);
        return {...T.slot(d,t,name,dur,hotel?'住宿':moving?'交通':k==='table'?'美食':'其他'),id:last?.id||uid('s'),file:id,viaTicket:true,piece,booking:true,keep:true,city:T.cityAt(q,d).name,address:v.address||'',lat:r.lat,lng:r.lng,ride:v.moving||'',note:'已連結'+n+' · '+r.status}
       };
       if(linked){
        old.push(slot(r.d,r.t,(hotel?'入住 · ':'')+r.n,moving?(timingNow.min>0&&timingNow.min<=1440?timingNow.min:60):hotel?25:60));
        if(hotel&&r.end&&r.arrive)old.push(slot(r.end,r.arrive,'退房 · '+r.n,20,'back'))
       }
       T.savePlan(q,'更新'+n+'前',old.sort(T.compare))
      }
     },{p,all:true,link:true,msg:'已儲存'+n,confirm:previous.length||linked?h`${quiet(linked?'同步手帳內的時段與地址。請核對其他行程是否受影響。':'解除自動連結，手帳中對應的時段會移除。此操作不會取消實際預約。')}`:'',after:()=>{
      K.drop(x?.file);if(UI.sub==='travelbook'){state(p).fileCategory=k;UI.render()}
     }})
    },{button:'儲存'+n})
 }


 ACTS.trNewFile=k=>{
  const p=work();
  if(k==='ticket'&&(state(p).fileCategory||'all')==='all')return Sheet.open({title:'新增什麼？',body:()=>h`<div class="trGrid">${choices.map(([k,n])=>h`<button data-a="trAddFile:${k}"><i>${ic(menu(k)[1])}</i>${n}</button>`)}</div>`});
  fileForm(p,null,k)
 };
 ACTS.trAddFile=k=>fileForm(work(),null,k);
 ACTS.trFileEdit=id=>{const p=work(),x=item(p,'files',id);if(x)fileForm(p,x,x.type)};
 function fields(x){
  const d=timing(x),data=[
   ['狀態',x.status],['日期時間',[x.d,x.t,x.end||x.arrive?'→':'',x.end,x.arrive].filter(Boolean).join(' ')],
   ['出發地',x.from],['目的地',x.to],['時區',[x.fromZone,x.toZone].filter(Boolean).join(' → ')],['跨區時間',d.min==null?x.fromZone&&x.toZone&&x.t&&x.arrive?'時間可能缺漏或遇到夏令時間切換，請另行核對。':'':spanMin(d.min)],
   ['地址',x.address],['聯絡',x.contact],['確認期限',x.deadline],['交通',x.moving],
   ...(extras[x.type]||[]).map(([k,n])=>[n,x[k]]),['備註',x.note]
  ];
  return h`<dl class="trInfo">${data.filter(([n,v])=>v).map(([n,v])=>h`<dt>${n}</dt><dd>${v}</dd>`)}</dl>`
 }
 const tile=x=>h`<div class="trPaper"><small>BLUU　/　${menu(x.type)[0]}</small><h2>${x.n}</h2>${fields(x)}</div>`;
 ACTS.trFile=id=>{
  const p=work(),x=item(p,'files',id);if(!x)return toast('這份資料已經移除。');
  const noHotel=x.type!=='hotel',links=p.stops.filter(y=>y.file===id),alert=p.todo.find(y=>y.link===id&&!y.done);
  Sheet.open({title:x.n,body:()=>h`<div class="trPage">${tile(x)}
    ${x.cost?quiet('預估 '+T.money(x.cost,p.base),'wallet'):''}
    ${x.site?link(x.site,'開啟登記的網站'):''}
    ${x.file?h`${x.pdf?'':h`<div class="trEvidence">${K.photo(x.file,x.n)}</div>`}${jump('trFileSave:'+id,'download','另存'+(x.pdf?' PDF':'圖片'),'檔案會留在下載資料夾')}`:''}
    ${!noHotel||x.address?jump('trAddress:'+id,'lodge','地址卡與路線'):''}
    ${transferData.some(([k])=>k===x.type)?jump('trBefore:'+id,'list','核對流程'):''}
    ${x.type==='flight'?jump('trConflicts','route','行程時間檢查'):''}
    ${jump('trFileCharge:'+id,'wallet','另記一筆費用','確認後才加入帳本')}
    ${jump('trFileRemind:'+id,'cal',alert?'查看準備待辦':'新增準備待辦',alert?.n||x.deadline||x.d)}
    ${links.map(r=>jump('trStop:'+r.id,'pin',r.n,r.d+' · '+(r.t||'待定')))}
    ${btn('trFileRemove:'+id,'移除資料','s warn sm','trash')}
   </div>`,foot:()=>btn('trFileEdit:'+id,'編輯'+menu(x.type)[0],'wide','edit')})
 };
 ACTS.trBefore=id=>{
  const get=()=>item(work(),'files',id);
  Sheet.open({title:'行程確認',body:()=>h`
   ${transferData.map(([k,n,arr],i)=>k!==get().type?'':h`<h3>${n}</h3>
    ${arr.map((t,j)=>check('done',t,get().checked?.includes('a'+i+j),'1','trChecked:'+id+':a'+i+j))}`)}
   ${get().type==='hotel'?jump('trBringHome','lodge','退房檢查'):''}
   ${quiet('依實際機場、飯店及運輸單位規定辦理。勾選只用於個人紀錄。')}`})
 };
 ACTS.trChecked=(yes,id,k)=>action(p=>{const f=item(p,'files',id);f.checked=yes?K.uniq([...(f.checked||[]),k]):(f.checked||[]).filter(x=>x!==k)});
 ACTS.trFileRemind=id=>{
  const p=work(),x=item(p,'files',id),alert=p.todo.find(y=>y.link===id&&!y.done);
  if(alert)return ACTS.trTodo(alert.id);
  J.taskForm('todo','',{link:id,n:'確認 · '+x.n,d:x.deadline||x.d,who:x.who})
 };
 ACTS.trFileCharge=id=>{
  const p=work(),x=item(p,'files',id);
  J.charge(p,null,{n:x.n,currency:p.base,kind:({ride:'交通',flight:'交通',table:'餐飲',hotel:'住宿',event:'門票',cover:'保險',shop:'購物'})[x.type]||'其他',raw:x.cost||''})
 };
 ACTS.trFileSave=async id=>{
  const p=work(),x=item(p,'files',id);
  try{
    const b=await K.getBlob(x.file);if(!b)throw Error();
    if(work()?.id!==p.id)return;
    const ext={'application/pdf':'.pdf','image/jpeg':'.jpg','image/webp':'.webp','image/png':'.png'}[b.type];
    if(!ext)throw Error();saveLocal('BLUU-ticket-'+x.id+ext,b)
  }catch{toast('本機沒有這個附件，請重新選擇檔案。')}
 };
 ACTS.trFileRemove=id=>{
  const p=work(),x=item(p,'files',id);
  const auto=p.stops.filter(r=>r.file===id&&r.viaTicket);
  ask2('移除這份手帳資料？','會移除本機附件'+(auto.length?'和 '+auto.length+' 個連結時段':'')+'。保留其他行程、手動待辦和帳目，不會取消實際預約。','移除',()=>action(q=>{
    q.files=q.files.filter(x=>x.id!==id);q.todo=q.todo.filter(x=>x.link!==id||!x.auto);
    for(const row of q.todo)if(row.link===id)delete row.link;
    q.stops=q.stops.filter(r=>r.file!==id||!r.viaTicket).map(y=>y.file===id?{...y,file:''}:y);
    // A deleted ticket cannot be resurrected from an itinerary snapshot.
    for(const h of q.history)h.stops=h.stops.filter(s=>s.file!==id||!s.viaTicket).map(s=>s.file===id?{...s,file:''}:s)
  },{p,all:true,msg:'已移除手帳資料',after:()=>K.drop(x.file)}))
 };
 ACTS.trHotelCompare=()=>{
  const p=work(),list=p.files.filter(x=>x.type==='hotel').sort((a,b)=>(a.cost||1e12)-(b.cost||1e12));
  Sheet.open({title:'比較住宿',body:()=>h`<div class="trHotels">${list.map(x=>{
   const nights=x.end?T.diff(x.d,x.end):0;
   return h`<section class="trPaper"><b>${x.n}</b>
    <p>${x.cost?T.money(x.cost,p.base):'未填房價'} ${nights>0&&x.cost?' · 每晚 '+T.money(x.cost/nights,p.base):''}</p>
    <p>${x.room||'房型未填'}</p><p>${x.access||x.address||'交通待查'}</p><p>${x.cancel||'取消條件待確認'}</p>
    ${btn('trFile:'+x.id,'查看','s sm','right')}</section>`
  })}</div>${quiet('以手動輸入的住宿總價排序，請另核對稅費與取消期限。')}`})
 };
 ACTS.trAddress=id=>{
  const x=item(work(),'files',id);if(!x)return;
  Sheet.open({title:'住宿與地址卡',body:()=>h`
   <div class="trPostcard"><small>BLUU　/　ADDRESS</small><h2>${x.n}</h2>
   <p>${x.address||'尚未填地址'}</p><p>${x.contact}</p></div>
   ${J.journey(x)}`})
 };
 function readDraft(s,k,d){
   const lines=s.split(/\n/).map(x=>x.trim()).filter(Boolean);
   const flight=lines.join(' ').match(/\b([A-Z]{2}|[0-9][A-Z]|[A-Z][0-9])[\s-]?(\d{1,4})\b/);
   const dates=[...s.matchAll(/(\d{4})[.\-/年](\d{1,2})[.\-/月](\d{1,2})日?/g)].map(m=>m[1]+'-'+pad2(m[2])+'-'+pad2(m[3])).filter(T.date);
   const times=[...s.matchAll(/(?<!\d)([01]?\d|2[0-3])[:：]([0-5]\d)(?!\d)/g)].map(m=>pad2(m[1])+':'+m[2]);
   const source=k==='flight'&&flight?flight[1]+flight[2]:lines[0].replace(/^(名稱|飯店|住宿)[：:\s]+/,'');
   const address=lines.find(s=>/^(地址|address)[\s:：]/i.test(s))?.replace(/^(地址|address)[\s:：]+/i,'');
   return {n:source.slice(0,110),d:dates[0]||d,end:dates[1],t:times[0],arrive:times[1],address}
 }
 ACTS.trFileRead=()=>{
  const p=work(),k=UI.sub==='flight'||UI.sub==='hotel'?UI.sub:'ticket';
  form('貼上訂單文字',()=>h`
   ${select('k','類別',choices,k)}
   ${area('raw','名稱、當地日期、時間和地址','','飯店名稱\n2027-04-03 15:00\n2027-04-08 11:00\n地址：…',6000,6,true)}
   ${J.scanButton?.('raw','booking')||''}
   ${quiet('請先移除證號和付款資料。本機會擷取可能的日期、時間和名稱，在下一頁核對才能保存。')}`,
   v=>fileForm(p,null,v.k,readDraft(ensure(v.raw),v.k,current(p))),{button:'預覽資料',icon:'right'})
 };
 Object.assign(J,{clock,instant,timing,spanMin,fileForm,fileStamp:stamp,fields,layovers,readDraft,fileMenu:menu,homeZone,zoneList})
})();

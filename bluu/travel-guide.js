'use strict';
(()=>{
 const A=BluuAtlas,T=BluuTravel,J=BluuJournal,K=BluuKit;
 const {input,num,select,area,check,group,row,attr,quiet,tag,empty,link,form,amount,ensure}=K;
 const {work,go,url,state,sub,action,edit,item,remove,day,span,ticket,views,current,daysBar}=J;

 const B=BluuPages;
 const choices=[
  ['route','每日行程',1],['transport','機票、住宿與其他票券'],['map','路線圖與收藏座標'],['places','景點與美食收藏'],['packs','行李清單',1],['notes','旅行須知及來源',1],['budget','預算與分類合計'],['phrase','隨身溝通卡',1],['safety','手動填入的求助資訊'],['todo','準備與回程待辦',1],['photos','旅行相冊與日記'],['detail','其他手動備註與地址']
 ];
 const info=(k,selected)=>selected.includes(k);
 const line=(...values)=>values.filter(x=>x!==''&&x!=null&&x!==false).join('　·　');
 function core(p,sel){
  const addr=info('detail',sel);
  const sections=[],images={};
  const help=p.safety||{};
  const add=(title,rows)=>{if(rows.length)sections.push({title,rows})};
  const plan=info('route',sel),a=T.stats(p);
  add('旅行總覽',[{title:p.cities.map(x=>x.name).join(' → '),text:p.cities.map(c=>line(c.name,c.region,c.zone,c.currency)).join('\n')},
   {title:'旅程備忘',text:'行程時間按各地鐘面表示。交通、開放與入境要求請再向官方核實。'}]);
  if(info('transport',sel))add('機票、住宿與預約',p.files.filter(x=>['hotel','flight','event','ticket','table','ride'].includes(x.type)).slice().sort(T.compare).map(x=>({
    stamp:line(J.fileMenu(x.type)[0],x.status),title:x.n,text:[line(x.d,x.t,x.from,x.fromZone),line(x.end,x.arrive,x.to,x.toZone),addr&&line(x.address,x.note)].filter(Boolean).join('\n')
  })));
  if(plan)for(const [i,d]of T.dates(p).entries()){
    const list=J.byDay(p,d);
    const alert=T.issues(p,d);
    add('DAY '+pad2(i+1)+'　'+day(d)+'　'+T.cityAt(p,d).name,list.length?
     [...list.map(x=>({stamp:line(J.stopClock(x),x.kind,x.ride,x.booking?'預約':''),title:x.n,text:[x.area,addr&&x.address,addr&&x.note,addr&&x.rain?'雨天備案　'+x.rain:''].filter(Boolean).join('\n')})),
      ...alert.map(x=>({stamp:'時間提醒',title:x.n,text:x.msg}))]:[{title:'自由活動'}])
  }
  if(info('map',sel)){
    const cv=document.createElement('canvas');
    const rows=J.stopPins(p,{map:'all'});
    J.paintMap(cv,p,{width:790,height:445,ratio:1.8,rows,mini:true});
    const key='BLUU-map';
    images[key]=new Promise(ok=>cv.toBlob(ok,'image/png'));
    add('旅行地圖',[{title:'手帳地圖',photo:key,text:'虛線代表排列順序，位置為概略示意。海岸線 Natural Earth。地名取自 GeoNames，經整理及座標簡化。',link:'https://www.geonames.org/',label:'GeoNames'},
     {stamp:'地名使用許可',link:'https://creativecommons.org/licenses/by/4.0/',label:'CC BY 4.0'},...rows.map(x=>({title:(x.index||x.icon)+' · '+x.n,text:line(x.d,x.lat+', '+x.lng)}))])
  }
  if(info('places',sel))add('收藏地點與作品巡禮',[...(p.places||[]),...(p.pilgrims||[])].map(x=>({title:x.n,stamp:line(x.kind,x.story,x.source),text:addr?line(x.note,x.address,x.town):''})));
  if(info('packs',sel))add('行李清單',p.pack.map(x=>({title:(x.done?'☑ ':'☐ ')+x.n+' × '+x.q,text:line(x.kind,J.boxOf(p,x).n,x.g?x.g*x.q+' g':'',addr&&x.place,addr&&x.note)})));
  if(info('notes',sel))add('旅行須知',p.notes.map(x=>{const r=J.ref(p,x);return {stamp:x.updated?'自填核對日 '+x.updated:'出發前請向官方查證',title:x.n,text:line(x.body,x.applies),link:r?.[1],label:r?.[0]}}));
  if(info('budget',sel))add('旅行預算與已登記支出',[{title:'整趟預算　'+T.money(a.budget,p.base),text:line('已記 '+T.money(a.spent,p.base),'餘額 '+T.money(a.left,p.base))},...T.expenseTypes.map((k,i)=>({title:k,text:T.money(a.by[i],p.base)}))]);
  if(info('phrase',sel)&&J.phraseRows)add('常用語',J.phraseRows(p));
  if(info('safety',sel)){
    add('緊急資訊',Object.entries(J.helpFields||{}).filter(([k])=>!!help[k]).map(([k,n])=>({title:n,text:help[k]})))
  }
  if(info('todo',sel))add('準備與回程',[...p.todo].sort(T.compare).concat(p.checks).map(x=>({title:(x.done?'☑ ':'☐ ')+x.n,stamp:line(x.d,x.t),text:addr?x.note||'':''})));
  if(info('photos',sel))add('旅行相冊與日記',[...p.photos,...(p.entries||[])].sort(T.compare).map(x=>({stamp:line(x.d,x.where),title:x.n,text:x.note,photo:x.photo})));
  return {title:p.name,series:'BLUU　 /　 TRAVEL GUIDEBOOK',sub:span(p)+'　'+T.days(p)+' 天 · '+(T.days(p)-1)+' 夜 · '+p.size+' 人',sections,images}
 }
 async function finish(doc){
  for(const [name,b]of Object.entries(doc.images))doc.images[name]=await b;
  return doc
 }
 const guide=async(p,selected)=>finish(core(p,selected));
 const exportName=(p,kind)=>'BLUU-'+p.start+'-'+kind;
 function begin(p){
  form('我的旅行攻略書',()=>h`
    <section class="trPaper"><small>BLUU　/　TRAVEL GUIDEBOOK</small><h2>${p.name}</h2>${span(p)} · ${T.days(p)} 天</section>
    ${select('mode','製作格式',[['pdf','列印或另存 PDF'],['html','可離線開啟的單一網頁'],['epub','電子書 · EPUB'],['txt','純文字備忘']],'pdf')}
    <div class="trChoices">${choices.map(([k,n,on])=>check('data',n,on,k))}</div>
    ${quiet('匯出會包含勾選欄位的文字。照片可能含私人內容。預設不附個人聯絡方式、手動地址、票券或相片。票券原檔、私人證件、健康資料與聊天不會打包。')}
    ${row(btn('trAgenda','日曆','s sm','cal'),btn('trRouteShare','行程檔','s sm','download'),btn('trLong','行程長圖','s sm','photo'))}
    ${jump('trTransfer','lock','整本手帳的加密備份','包含私人附件，請勿當成分享用的行程檔')}`,
    async(v,f,o)=>{
      const selected=new FormData(f).getAll('data');
      const doc=await guide(p,selected);
      if(o.closed)return;
      await B.preview(doc,v.mode,exportName(p,'guide'),o)
    },{button:'製作攻略書',icon:'book'})
 }
 ACTS.trGuide=()=>begin(work());
 const stopsFor=(p,start,end)=>p.stops.filter(x=>x.d>=start&&x.d<=end).sort(T.compare);
 function range(p,start=p.start,end=p.end){
  return group(input('start','從',start,'date',{req:true,min:p.start,max:p.end}),input('end','至',end,'date',{req:true,min:p.start,max:p.end}))
 }
 ACTS.trRouteShare=()=>{
  const p=work();
  form('可匯入的行程檔',()=>h`${range(p)}
   ${select('format','檔案格式',[['json','布嚕行程 JSON'],['csv','試算表 CSV']],'json')}
   ${quiet('只含旅行名稱、目的地、起訖日期和這段期間的行程名稱、時間、類別、區域、交通。匯入不會覆蓋原本的行程。')}
   ${quiet('下載的是一般檔案，不會自動寄給旅伴。分享前請自行核對名稱與地點。','safePin')}`,v=>{
     const list=stopsFor(p,v.start,v.end);if(v.start>v.end||!list.length)throw Error('這段期間沒有行程。');
     const wire=J.wire(p,list),name=exportName(p,'route');
     if(v.format==='csv')K.saveCSV(name,[['日期','時間','地點','時長','分類','城市','街區','交通'],...wire.stops.map(x=>[x.d,x.t,x.n,x.dur,x.kind,x.city,x.area,x.ride])]);
     else{
      const data=JSON.stringify(wire);
      if(data.length>160000||list.length>650)throw Error('這個檔案較大，請分段匯出。');
      saveLocal(name+'.json',data,'application/json')
     }
     Sheet.close()
   },{button:'下載行程檔',icon:'download'})
 };
 function events(p,v){
   const out=[],add=(x,mt)=>{
    const k=item(p,'files',x.file),zone=k?.fromZone||p.cities.find(c=>c.name===x.city)?.zone||(x.city?'':T.cityAt(p,x.d).zone);
    const utc=mt&&v.zones?J.instant(x.d,x.t,zone):null;
    if(mt&&v.zones&&zone&&x.t&&utc==null)throw Error('有含夏令時間歧義的時段。請核對或改用當地鐘面時間。');
    out.push({id:x.id,n:x.n,t:x.t,d:x.d,dur:x.dur||20,utc,zone,note:v.extras?x.note:'',address:v.extras?x.address:'',alarm:v.alarm?+v.mins:0})
   };
   if(v.stops)for(const x of stopsFor(p,v.start,v.end))add(x,true);
   if(v.prep)for(const x of p.todo.filter(x=>!x.done&&x.d))add(x,false);
   if(v.files)for(const x of p.files.filter(x=>x.deadline))add({...x,d:x.deadline,n:'確認期限 · '+x.n,t:''},false);
   return out
 }
 ACTS.trAgenda=()=>{
   const p=work(),prep=UI.sub==='prep';
   form('匯出日曆',()=>h`
    ${check('stops','每日行程',!prep)}
    ${range(p)}
    ${check('prep','所有未完成的準備待辦',prep)}
    ${check('files','票券與預約確認期限')}
    ${check('zones','依已填時區換算到絕對時間',true)}
    ${check('extras','包含地址、備註')}
    ${check('alarm','在日曆檔內加上提醒')}
    ${num('mins','提前幾分鐘',30,{step:1,min:1,max:10080,req:true})}
    ${quiet('未指定時區的行程與準備待辦沿用日曆所在時區。行程範圍只限制每日行程。請核對提醒和跨區時間，下載後由你決定是否加入系統日曆。')}`,v=>{
     if(v.stops&&v.start>v.end)throw Error('請確認日期範圍。');
     const a=events(p,v);if(!a.length)throw Error('目前的選擇還沒有日程。');
     saveLocal(exportName(p,'calendar')+'.ics',B.calendar(p.id,a),'text/calendar;charset=utf-8');Sheet.close()
    },{button:'下載 ICS',icon:'download'})
 };
 async function routePic(p,start,end){
  const cv=document.createElement('canvas');cv.width=1080;const c=cv.getContext('2d');
  const rows=stopsFor(p,start,end);
  if(!rows.length)throw Error('這段期間沒有行程。');
  await document.fonts.ready;c.font='600 38px "Huninn UI",sans-serif';
  const ds=K.uniq(rows.map(x=>x.d)),plan=ds.map(d=>({d,list:rows.filter(x=>x.d===d).map(x=>({t:x.t||'待定',lines:J.caption(c,x.n,682,7)}))}));
  const height=364+plan.reduce((y,v)=>y+148+v.list.reduce((a,r)=>a+40+r.lines.length*58,0),0);
  if(height>14600)throw Error('圖片較長，請縮小日期範圍。');
  cv.height=height;c.fillStyle='#f5f8fc';c.fillRect(0,0,cv.width,cv.height);c.fillStyle='#dcecf9';c.fillRect(0,0,1080,270);
  c.font='bold 29px sans-serif';c.fillStyle='#4b769e';c.fillText('BLUU   /   ITINERARY',64,72);
  c.font='bold 64px "Huninn UI",sans-serif';c.fillStyle='#36536e';c.fillText(p.name,64,162,810);
  c.font='32px sans-serif';c.fillText(start+'    —    '+end,64,224,820);J.paw(c,943,133,64,'#669ac7');
  let y=335;
  for(const {d,list}of plan){
   c.fillStyle='#43739a';c.font='bold 41px "Huninn UI",sans-serif';c.fillText('DAY '+pad2(T.diff(p.start,d)+1)+'   /   '+day(d)+'    '+T.cityAt(p,d).name,65,y,972);
   y+=73;
   for(const x of list){
    c.font='bold 36px "Huninn UI",sans-serif';c.fillStyle='#446984';c.fillText(x.t,62,y,160);c.fillStyle='#91b4d1';c.beginPath();c.arc(221,y-13,10,0,7);c.fill();
    c.fillStyle='#34485e';c.font='600 38px "Huninn UI",sans-serif';
    for(const l of x.lines){c.fillText(l,267,y,730);y+=58}
    y+=40
   }
   y+=75
  }
  c.font='28px sans-serif';c.fillStyle='#50769a';c.fillText('bluu.　旅行手帳',65,height-43);
  return new Promise(ok=>cv.toBlob(ok,'image/png'))
 }
 ACTS.trLong=()=>{
  const p=work();
  form('行程長圖',()=>h`${range(p,p.start,T.shift(p.start,Math.min(T.days(p)-1,5)))}
   ${quiet('圖片包含日期、城市、時間和活動名稱。行程較多時可以分段製作。')}`,async(v,f,o)=>{
    const b=await routePic(p,v.start,v.end);if(!b)throw Error('圖片太長，請改用較短日期。');
    if(!o.closed){saveLocal(exportName(p,'itinerary-'+v.start)+'.png',b);Sheet.close()}
  },{button:'下載長圖',icon:'download'})
 };
 Object.assign(J,{guide,coreGuide:core,events,routePic,range,exportName})
})();

'use strict';
(()=>{
 const A=BluuAtlas,T=BluuTravel,J=BluuJournal,K=BluuKit;
 const {input,num,select,area,check,group,row,attr,quiet,tag,empty,link,form,amount,ensure}=K;
 const {work,go,url,state,sub,action,edit,item,remove,day,span,ticket,views,current,daysBar}=J;

 const inks=['#3d6e98','#8674a8','#8c5d3c','#326e6a','#374774'];
 const paper=['#e6f2ff','#f1e8fa','#fff1d9','#dff2e8','#dee7f9'];
 const styles=['晴空','櫻花','奶茶','森之風','星空'];
 const stamps=['爪印','星星','花朵','泡泡','愛心','無'];
 const wrap=(g,str,w,limit)=>{
  let lines=[''];
  for(const c of [...(str||'')]){
   if(c==='\n'||g.measureText(lines.at(-1)+c).width>w){
    if(lines.length>=limit){lines[lines.length-1]=lines.at(-1).slice(0,-1)+'…';break}
    lines.push('')
   }
   if(c!=='\n')lines[lines.length-1]+=c
  }
  return lines
 };
 async function decoded(blob){
  if(!blob||!/^image\/(png|webp|jpeg)$/.test(blob.type))return;
  const url=URL.createObjectURL(blob);
  try{return await loadImg(url)}finally{URL.revokeObjectURL(url)}
 }
 function imageFit(g,img,x,y,w,h,crop=true){
   if(!img)return;
   const scale=(crop?Math.max:Math.min)(w/img.width,h/img.height),a=img.width*scale,b=img.height*scale;
   g.save();g.beginPath();g.roundRect(x,y,w,h,16);g.clip();g.drawImage(img,x+(w-a)/2,y+(h-b)/2,a,b);g.restore()
 }
 function paw(g,x,y,r,color,kind='爪印'){
  if(kind==='無')return;
  g.save();g.translate(x,y);g.rotate(-.2);g.scale(r,r);g.fillStyle=color;g.strokeStyle=color;g.lineWidth=.07;
  const oval=(a,b,r1,r2,theta=0,o=false)=>{g.beginPath();g.ellipse(a,b,r1,r2,theta,0,Math.PI*2);if(o)g.stroke();else g.fill()};
  if(kind==='星星'){
    g.beginPath();for(let i=0;i<10;i++){const t=(i-2.5)*Math.PI/5,s=i%2?.46:1;g.lineTo(s*Math.cos(t),s*Math.sin(t))}g.fill()
  }else if(kind==='花朵'){
    for(let i=0;i<5;i++){g.rotate(Math.PI*.4);oval(0,-.51,.36,.52)}
    g.fillStyle='#fff0bb';oval(0,0,.31,.31)
  }else if(kind==='泡泡'){
   oval(-.21,.2,.61,.61,0,true);oval(.54,-.5,.34,.34,0,true);oval(-.4,0,.09,.16,.6)
  }else if(kind==='愛心'){
   g.beginPath();g.moveTo(0,.81);g.bezierCurveTo(-1.65,-.24,-.69,-1.29,0,-.58);g.bezierCurveTo(.69,-1.29,1.65,-.24,0,.81);g.fill()
  }else{
   for(const side of [-1,1]){oval(.26*side,-.55,.19,.28,side*.17);oval(.69*side,-.19,.18,.235,side*.4)}
   oval(0,.38,.62,.45);oval(0,.22,.43,.39)
  }
  g.restore()
 }
 function card(g,photos,info,im){
  const index=T.num(info.style,0,4),tone=inks[index],length=photos.length,y=info.note||'',asPost=length===1;
  g.save();g.fillStyle=paper[index];g.fillRect(0,0,1500,1000);
  for(let j=0;j<5500;j++){
   g.fillStyle=j%2?'#6b645907':'#ffffff55';g.fillRect(((j*397)%5471)/5471*1500,(j*101%5303)/5303*1000,3,1)
  }
  g.fillStyle='#fffdf7';g.beginPath();g.roundRect(32,32,1436,936,25);g.fill();
  g.save();g.translate(1340,169);g.rotate(.095);g.fillStyle=paper[index];g.fillRect(-76,-94,152,188);
  for(let i=0;i<9;i++){g.fillStyle='#fffdf7';for(const dir of [-1,1]){
   g.beginPath();g.arc(-71+i*18,dir*94,5,0,7);g.fill();
   g.beginPath();g.arc(dir*76,-84+i*21,5,0,7);g.fill()
  }}
  paw(g,0,-4,45,tone,info.sticker||'爪印');
  g.fillStyle=tone;g.textAlign='center';g.font='bold 18px sans-serif';g.fillText('B L U U',0,69);g.restore();
  const tx=asPost?948:75;
  if(asPost){
    g.fillStyle=paper[index];g.beginPath();g.roundRect(70,79,821,842,23);g.fill();
    imageFit(g,im[0],81,90,799,820,true);
    g.fillStyle=tone;g.font='600 21px "Huninn UI",sans-serif';g.fillText('POSTCARD  /  BLUU',tx,132);
    g.font='bold 49px "Huninn UI",sans-serif';
    const title=wrap(g,info.n,456,2);title.forEach((t,j)=>g.fillText(t,tx,345+61*j));
    g.font='29px "Huninn UI",sans-serif';g.fillText(info.d+'　'+(info.where||''),tx,467,440);
    const lines=wrap(g,y,445,5);
    for(let i=0;i<5;i++){g.beginPath();g.moveTo(tx,560+i*56);g.lineTo(1408,560+i*56);g.strokeStyle='#bfcdd8';g.lineWidth=1.4;g.stroke();g.fillText(lines[i]||'',tx,545+i*56)}
    g.font='bold 46px "Huninn UI",sans-serif';g.fillText('bluu.',tx,880);
    g.beginPath();g.arc(1355,845,70,0,2*Math.PI);g.lineWidth=4;g.strokeStyle=tone;g.stroke();
    g.setLineDash([5,5]);g.beginPath();g.arc(1355,845,58,0,2*Math.PI);g.lineWidth=2;g.stroke();g.setLineDash([]);
    g.save();g.translate(1355,845);g.rotate(-.23);g.font='bold 15px sans-serif';g.textAlign='center';g.fillText('TRAVEL',0,-24);
    paw(g,0,3,19,tone);g.font='14px sans-serif';g.fillText(info.d.slice(0,4),0,38);g.restore()
  }else{
    g.fillStyle=tone;g.font='bold 52px "Huninn UI",sans-serif';g.fillText(info.n,80,126,1050);g.font='26px "Huninn UI",sans-serif';g.fillText('BLUU　 /　'+info.d+'　'+(info.where||''),82,182,1050);
    const r=length>3?2:1,c=Math.ceil(length/r),w=1340/c,H=608/r;
    for(let i=0;i<length;i++){
     const x=75+i%c*w,Y=224+Math.floor(i/c)*H;
     const width=length%2&&i===length-1&&r===2?w*2:w;
     g.save();g.translate(x+width/2,Y+H/2);g.rotate((i%3-1)*.022);
     g.fillStyle=paper[index];g.fillRect(5-width/2,4-H/2,width-10,H-6);
     imageFit(g,im[i],14-width/2,12-H/2,width-28,H-65);
     g.font='bold 22px "Huninn UI",sans-serif';g.fillStyle=tone;
     g.fillText(photos[i].n,25-width/2,H/2-21,width-45);g.restore()
    }
    g.fillStyle=tone;g.font='27px "Huninn UI",sans-serif';g.fillText(y||'My little journey',80,904,1200);
    g.font='bold 40px "Huninn UI",sans-serif';g.fillText('bluu.',1300,904)
  }
  g.restore()
 }
 function poster(photos,info,images,out){
  const cv=out||document.createElement('canvas');cv.width=1500;cv.height=1000;
  card(cv.getContext('2d'),photos,info,images);return cv
 }
 async function show(photos,info,blobs){
  const requested=work()?.id,all=await Promise.all((blobs||await Promise.all(photos.map(x=>K.getBlob(x.photo)))).map(decoded));
  if(work()?.id!==requested||all.some(x=>!x))return toast('找不到完整的本機照片。');
  const update=f=>{
    const s=Object.fromEntries(new FormData(f));
    poster(photos,s,all,$('#trPrintPhoto'))
  };
  form(photos.length===1?'印一張明信片':'旅行照片拼貼',()=>h`
   <canvas id="trPrintPhoto" class="trPrintCanvas"></canvas>
   ${input('n','標題',info.n,'text',{req:true,maxlength:44,input:'trStyle'})}
   ${group(select('style','相紙',styles.map((x,i)=>[i,x]),info.style,'trStyle'),select('sticker','郵票',stamps,info.sticker,'trStyle'))}
   ${group(input('d','日期',info.d,'date',{req:true,change:'trStyle'}),input('where','地點',info.where,'text',{input:'trStyle'}))}
   ${area('note','寫一段話',info.note,'',160)}
   ${quiet('下載檔會包含預覽中顯示的文字和照片，不含座標欄位。')}`,async(v,f,o)=>{
    update(f);const b=await new Promise(ok=>$('#trPrintPhoto').toBlob(ok,'image/png'));if(!b)throw Error('這台裝置無法輸出照片。');
    if(o.closed)return;saveLocal('BLUU-'+v.d+'-postcard.png',b);
    Album.earn('board','做一張旅行明信片');Sheet.close()
   },{button:'下載 PNG',icon:'download',after:(f,o)=>{o.update=()=>update(f);f.elements.note.oninput=o.update;update(f)}})
 }
 ACTS.trStyle=()=>Sheet.top()?.update?.();
 const picture=(p,x,i)=>h`<button class="trPrint" data-a="trPhoto:${x.id}" style="--lean:${[-1.7,1.4,-.4][i%3]}deg">${K.photo(x.photo,x.n)}
   <b>${x.n}</b><small>${x.d} · ${x.where||x.kind}</small></button>`;
 const categories=['照片','布嚕明信片','美食','作品巡禮','景點','紀念品','交通','旅行日記'];
 function shots(p,s){
  const k=s.photoKind||'',list=p.photos.filter(x=>!k||x.kind===k).slice().sort(T.compare);
  const group=K.uniq(list.map(x=>x.d));
  return h`<div class="trAlbumTop">${btn('trPhotoNew','加入回憶','','plus')}${btn('trPaperWork','做明信片','s','stampMail')}${icoBtn('trShotMap','tripMap','地圖相冊')}</div>
   <div class="trShortcuts">${['',...categories.filter(c=>p.photos.some(x=>x.kind===c))].map(s=>chip('trPhotoKind:'+s,s||'全部',s===k))}</div>
   ${group.length?group.map(d=>h`<section>${head2(day(d))}<div class="trPrints">${list.filter(x=>x.d===d).map((x,i)=>picture(p,x,i))}</div></section>`):
     empty('camera','留下第一張風景','加一張照片，或從布嚕的旅行場景拍明信片。','trLaunchCam','去找布嚕')}
   ${(p.entries||[]).map(x=>jump('trEntry:'+x.id,'book',x.n,x.d))}
   ${jump('trLaunchCam','paw','和布嚕拍一張','選佈景，旋轉或暫停後點相機')}
   ${jump('trPilgrim','ribbon','作品巡禮手帳','整理作品、場景與實景照片')}
   ${p.photos.length?jump('trAlbumNote','book','整理旅行日記','依選取的照片和手記製作草稿'):''}`
 }
 sub('shots','旅行相冊','camera',shots,'相冊');
 ACTS.trShotMap=()=>{const p=work();state(p).map='photos';go('map')};
 ACTS.trPhotoKind=k=>{state(work()).photoKind=k;UI.render()};
 ACTS.trLaunchCam=()=>{
  const p=work();if(p)J.nextShot=p.id;
  go('',null);if(Stage.ok)toast('構圖後點右上角的相機。')
 };
 function photoForm(p,x=null,seed={},blob=null){
  const a=x||seed,src=blob?URL.createObjectURL(blob):'',def=p?.id||J.nextShot||'';
  let destroy=false;
  const list=T.list();
  form(x?'修改回憶':blob?'旅行明信片':'新增旅行回憶',()=>h`
    ${blob?h`<img src="${src}" class="trSnapshot" alt="布嚕的佈景照片">${select('trip','保存在',[['','布嚕小屋相簿'],...list.map(t=>[t.id,t.name])],def)}`:
    h`${K.filePick(a.photo,'ph','選擇照片')}${quiet('旅行相片會縮小儲存在本機，日期與地點由你填入。')}`}
    ${input('n','標題',a.n,'text',{req:true,ph:'這張照片的故事'})}
    ${group(input('d','日期',a.d||current(p),'date',{req:true}),select('kind','類別',categories,a.kind))}
    ${input('where','地點標籤',a.where)}
    ${area('note','旅行日記',a.note,'')}
    <details class="trExtra"><summary>拍立得、地圖與作品資料</summary>
     ${group(select('style','相紙',styles.map((x,i)=>[i,x]),a.style),select('sticker','郵票',stamps,a.sticker))}
     ${group(num('lat','緯度',a.lat,{min:-90,max:90}),num('lng','經度',a.lng,{min:-180,max:180}))}
     ${input('work','作品名稱',a.work)}${select('source','場景來源',['自行觀察','官方確認','愛好者推測'],a.source)}
     ${input('angle','攝影角度',a.angle)}${input('ref','參考網址',a.ref,'url',{maxlength:1200})}
    </details>`,async(v,f,o)=>{
     const n=ensure(v.n),r=blob?list.find(x=>x.id===v.trip):p;
     if(v.trip&&!r)throw Error('這趟旅行已經移除。');
     if((v.lng||v.lat)&&!A.coord(v.lat,v.lng))throw Error('請同時填寫經緯度。');
     if(v.ref&&!K.validLink(v.ref))throw Error('請填寫完整的 https 網址。');
     const ph=blob?await K.putBlob(blob):await K.upload(f,o,a.photo);
     if(!ph)throw Error('請先選擇一張照片。');
     if(blob)o.files.push(ph);
     if(o.closed){K.drop(ph);return}
     if(!r){
       K.save('souvenir',{id:uid('s'),title:n,ph,at:Date.now(),caption:v.note||'',frame:'plain',item:'',journey:true,stampDay:v.d,where:v.where,style:+v.style,sticker:v.sticker});
       Sheet.closeAll(true);J.nextShot='';toast('已存入布嚕小屋相簿',['做明信片',ACTS.trCardBook])
     }else{
      let photo={...a,...v,id:a.id||uid('p'),photo:ph,n,lat:v.lat?+v.lat:null,lng:v.lng?+v.lng:null,style:+v.style};
      delete photo.ph;delete photo.phRemove;delete photo.trip;
      edit(q=>J.upsert(q,'photos',photo),{p:r,all:true,go:'shots',msg:'已存入旅行相冊',after:()=>{K.drop(a.photo);J.nextShot=''}})
     }
     if(blob)Album.earn('diary','旅行留影')
    },{button:x?'儲存變更':'保存照片',icon:'camera',onClose:()=>{if(src)URL.revokeObjectURL(src)}})
 }
 ACTS.trCapture=()=>{
  if(!Stage.ok||!BluuTripStage.playing)return toast('這台裝置沒有開啟即時 3D。');
  let blob;try{blob=studioBlob()}catch{return toast('這個場景暫時無法擷取。')}
  const name=BluuTripStage.themes[BluuTripStage.i][0];
  photoForm(null,null,{n:'布嚕在'+name,d:today(),kind:'布嚕明信片',style:BluuTripStage.i||0},blob)
 };
 ACTS.trPhotoNew=()=>photoForm(work());
 ACTS.trPhotoEdit=id=>photoForm(work(),item(work(),'photos',id));
 ACTS.trPhoto=id=>{
  const p=work(),x=item(p,'photos',id);if(!x)return;
  Sheet.open({title:x.n,body:()=>h`<div class="trSnapshotBox">${K.photo(x.photo,x.n)}</div>
   ${row(tag(x.d,'cal'),tag(x.kind),x.where?tag(x.where,'pin'):'')}
   <p class="trText">${x.note}</p>
   ${x.work?h`<h3>${x.work}</h3><p>${x.source} · ${x.angle}</p>${link(x.ref,'查看來源')}`:''}
   ${row(btn('trPhotoEdit:'+id,'編輯','sm s','edit'),btn('trPhotoDel:'+id,'移除','sm warn s','trash'))}`,
   foot:()=>btn('trPhotoPaper:'+id,'製作明信片','wide','stampMail')})
 };
 ACTS.trPhotoDel=id=>{const p=work(),x=item(p,'photos',id);remove('photos',id,'照片',null,{after:()=>K.drop(x.photo)})};
 ACTS.trPhotoPaper=id=>{const x=item(work(),'photos',id);if(x)show([x],x).catch(()=>toast('無法開啟照片。'))};


 function choose(p,fn,title,max){
  if(!p.photos.length)return toast('先加入一張照片。');
  form(title,()=>h`<p>選 1 至 ${max} 張照片。只使用「${p.name}」的回憶。</p>
   <div class="trChooser">${p.photos.slice().sort(T.compare).map((x,i)=>check('imgs',h`${K.photo(x.photo)}<b>${x.n}</b>`,i===0,x.id))}</div>`,async(v,f)=>{
   const ids=new FormData(f).getAll('imgs'),list=ids.map(id=>item(p,'photos',id)).filter(Boolean);
   if(list.length>max||!list.length)throw Error('請選 1 至 '+max+' 張。');
   await fn(list)
  },{button:'下一步',icon:'right'})
 }
 ACTS.trPaperWork=()=>{
  const p=work();
  choose(p,list=>show(list,list.length>1?{...list[0],n:p.name,note:''}:list[0]),'明信片與照片拼貼',6)
 };
 ACTS.trCardBook=()=>{
  const p=work();if(p)return go('shots',p);
  const shots=DB.all('souvenir').filter(x=>x.journey).sort((a,b)=>b.at-a.at);
  Sheet.open({title:'旅行明信片',body:()=>h`
   ${shots.length?h`<div class="trPrints">${shots.map(x=>h`<button data-a="trCardOpen:${x.id}" class="trPrint">${K.photo(x.ph,x.title)}<b>${x.title}</b><small>${x.stampDay||K.fmtDay(x.at)}</small></button>`)}</div>`:quiet('從布嚕旅行場景按相機，就能用 3D 布嚕製作一張明信片。','stampMail')}
   ${T.list().length?head2('選擇旅行相冊'):''}
   ${J.sorted().map(q=>jump(url('shots',q),'book',q.name,q.photos.length+' 張照片'))}
   ${jump('go:collection:memory','album','布嚕小屋相簿')}`,foot:()=>btn('trLaunchCam','去旅行佈景','wide','camera')})
 };
 ACTS.trCardOpen=async id=>{
  const x=DB.get('souvenir',id);if(!x||!x.journey)return;
  const shot={n:x.title,d:x.stampDay||today(),note:x.caption,photo:x.ph,where:x.where,style:x.style,sticker:x.sticker};
  try{await show([shot],shot)}catch{toast('無法載入照片。')}
 };
 ACTS.trAlbumNote=()=>{
  const p=work();
  choose(p,list=>{
   const initial=list.map(x=>day(x.d)+' '+[x.where,x.n].filter(Boolean).join(' · ')+'\n'+(x.note||'')).join('\n\n');
   form('整理成旅行日記',()=>h`${input('n','標題',p.name+'的回憶','text',{req:true})}
    ${area('note','按日期編排的手記',initial,'',10000,11,true)}
    ${quiet('選取的原始照片和說明都會保留。','book')}`,v=>{
      edit(q=>{q.entries=q.entries||[];q.entries.push({id:uid('w'),n:ensure(v.n),d:list[0].d,note:ensure(v.note),ids:list.map(x=>x.id)})},
        {p,all:true,msg:'日記已保存'})
    },{button:'保存日記',icon:'book'})
  },'選擇整理項目',24)
 };
 ACTS.trEntry=id=>{
  const p=work(),x=item(p,'entries',id);if(!x)return;
  form('旅行日記',()=>h`${input('n','標題',x.n,'text',{req:true})}${area('note','內容',x.note,'',10000,10,true)}
    <div class="trPrints">${x.ids.map(id=>item(p,'photos',id)).filter(Boolean).map((x,i)=>picture(p,x,i))}</div>`,v=>edit(q=>J.upsert(q,'entries',{...x,n:ensure(v.n),note:ensure(v.note)}),{p,all:true,msg:'日記已更新'}),{extra:()=>btn('trEntryDel:'+id,'刪除','warn s')})
 };
 ACTS.trEntryDel=id=>remove('entries',id,'旅行日記');
 ACTS.trPilgrim=()=>{
  const p=work(),list=(p.pilgrims||[]),pics=p.photos.filter(x=>x.work||x.kind==='作品巡禮');
  const dlg={title:'作品巡禮手帳',body:()=>h`
   ${quiet('把官方確認、個人觀察與愛好者推測分開標記。只在允許拍攝的公共區域停留，尊重周圍住戶。','safePin')}
   ${input('story','搜尋作品與實景地點','','search',{input:'trStoryFilter'})}
   <div id="trStories">${storyList(list,'')}</div>
   ${pics.length?head2('巡禮回憶'):''}
   <div class="trPrints">${pics.map((x,i)=>picture(p,x,i))}</div>
   ${btn('trStorySnap','登記實景照片','s sm','camera')}`,
   foot:()=>btn('trStory','新增巡禮地點','wide','plus')};
  Sheet.open(dlg)
 };
 const storyList=(list,q)=>list.filter(x=>[x.n,x.story,x.town,x.kind].join('').toLowerCase().includes(q.toLowerCase().trim())).map(x=>jump('trStory:'+x.id,'ribbon',x.story+' · '+x.n,x.source+'　'+x.kind));
 ACTS.trStoryFilter=v=>{$('#trStories').innerHTML=val(storyList(work()?.pilgrims||[],v))};
 ACTS.trStorySnap=()=>photoForm(work(),null,{kind:'作品巡禮'});
 ACTS.trStory=id=>{
  const p=work(),x=item(p,'pilgrims',id),list=p.photos.filter(a=>a.work===x?.story);
  form('作品與實景',()=>h`
   ${input('story','作品',x?.story,'text',{req:true})}
   ${input('n','實景地點',x?.n,'text',{req:true})}
   ${select('kind','類別',['作品取景','展覽','周邊商店','聯名咖啡廳','快閃店','其他'],x?.kind)}
   ${select('source','資訊依據',['自行觀察','愛好者推測','官方確認'],x?.source)}
   ${input('url','來源或場地網站',x?.url,'url',{maxlength:1100,ph:'https://'})}
   ${input('town','城市與地址',x?.town)}
   ${area('note','攝影角度與路線筆記',x?.note)}
   ${K.filePick(x?.photo,'ph','加入自己有權使用的參考圖')}
   ${x?row(btn('trStoryPlan:'+x.id,'排入行程','s sm','route'),link(x.url,'查看來源')):''}
   ${x&&list.length?h`<div class="trPrints">${(x.photo?[{photo:x.photo,n:'參考圖',id:'ref'},...list]:list).map(a=>h`<div class="trPrint">${K.photo(a.photo)}<b>${a.n}</b></div>`)}</div>`:''}`,
   async(v,f,o)=>{
    if(v.source==='官方確認'&&!v.url)throw Error('標記為官方確認時，請附上官方來源。');
    if(v.url&&!K.validLink(v.url))throw Error('請使用 https 網址。');
    const photo=await K.upload(f,o,x?.photo);
    const r={id:x?.id||uid('s'),photo,story:ensure(v.story),n:ensure(v.n),kind:v.kind,source:v.source,url:v.url,town:v.town,note:v.note};
    edit(q=>{q.pilgrims=q.pilgrims||[];J.upsert(q,'pilgrims',r)},{p,all:true,after:()=>{K.drop(x?.photo);ACTS.trPilgrim()}})
   },{extra:()=>x?btn('trStoryDel:'+x.id,'移除','s warn'):''})
 };
 ACTS.trStoryPlan=id=>{
   const p=work(),x=item(p,'pilgrims',id);
   J.addStop(p,null,{n:x.n,kind:'動漫巡禮',address:x.town,site:x.url,note:[x.story,x.source,x.note].join(' · ')})
 };
 ACTS.trStoryDel=id=>{const p=work(),x=item(p,'pilgrims',id);remove('pilgrims',id,'巡禮地點',null,{after:()=>K.drop(x.photo)})};
 Object.assign(J,{photoForm,poster,decoded,paw,imageFit,caption:wrap})
})();

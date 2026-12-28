'use strict';
(()=>{
 const A=BluuAtlas,T=BluuTravel,J=BluuJournal,K=BluuKit;
 const {input,num,select,area,check,group,row,attr,quiet,tag,empty,link,form,amount,ensure}=K;
 const {work,go,url,state,sub,action,edit,item,remove,day,span,ticket,views,current,daysBar}=J;

/* No tile server, geocoder, device permission, or analytics on map load.
   Compact Natural Earth polygons. Screen-space hit tests have equivalent
   itinerary buttons below the map. Longitude wraps across the Pacific. */
 const colors=['#4f86bf','#d78253','#779e68','#9d7dc2','#bb6376','#578e94'];
 const pathCache=new Map(),rad=Math.PI/180,valid=x=>x&&A.coord(x.lat,x.lng);
 const wrap=x=>((x%360+540)%360)-180;
 const unwrap=(x,center)=>center+wrap(x-center);
 function geometry(k){
  if(pathCache.has(k))return pathCache.get(k);
  const [,rr,bb,tt,str]=BluuPlaces.land[k],p=new Path2D();
  let i=0,x=0,y=0,a=true;
  const next=()=>{let n=0,m=0,b=0;do{b=str.charCodeAt(i++)-63;n|=(b&31)<<m;m+=5}while(b>=32);return (n>>>1)^-(n&1)};
  while(i<str.length){
   x+=next();y+=next();if(a)p.moveTo(x*.001,y*.001);else p.lineTo(x*.001,y*.001);a=false
  }
  p.closePath();pathCache.set(k,p);return p
 }
 function centre(rows){
  const good=rows.filter(valid);
  if(!good.length)return {lng:126,lat:28,dx:39,dy:23};
  const xs=good.map(x=>+x.lng).sort((a,b)=>a-b),ys=good.map(x=>+x.lat);
  let start=xs[0],gap=0;
  for(let i=0;i<xs.length;i++){
   const right=i===xs.length-1?xs[0]+360:xs[i+1];
   if(right-xs[i]>gap){start=right;gap=right-xs[i]}
  }
  const max=Math.max(...ys),min=Math.min(...ys),dx=360-gap;
  return {lng:wrap(start+dx/2),lat:(max+min)/2,dx,dy:max-min}
 }
 function fit(rows,w,h,detail){
  const c=centre(rows),cos=Math.max(.115,Math.cos(c.lat*rad)),a=detail?134:78;
  let z=Math.min((w-a)/Math.max(.004,c.dx*cos),(h-85)/Math.max(.004,c.dy));
  if(c.dx<.0002&&c.dy<.0002)z=Math.min(z,detail?5700:3200);
  return {...c,z:Math.max(z,w/370)}
 }
 function stopPins(p,s=state(p)){
   const all=s.map==='all',d=current(p),items=(all?p.stops.slice().sort(T.compare):J.byDay(p,d));
   const stage=items.filter(valid).map((x,i)=>({...x,key:x.id,tone:colors[Math.max(0,T.diff(p.start,x.d))%colors.length],index:i+1}));
   const stays=p.files.filter(x=>x.type==='hotel'&&(all||x.d<=d&&x.end>=d)&&valid(x)).map(x=>({...x,icon:'宿',key:'f-'+x.id,tone:'#ad6c51'}));
   const spots=(p.places||[]).filter(x=>all||!x.d||x.d===d).filter(valid).map(x=>({...x,key:'k-'+x.id,icon:x.kind==='集合'?'合':x.kind==='美食'?'食':'★',tone:'#8472ad'}));
   const photos=s.map==='photos'?p.photos.filter(valid).map(x=>({...x,key:'p-'+x.id,icon:'▧',tone:'#8a6eac'})):[];
   const cities=(all||s.map==='cities'?p.cities:[T.cityAt(p,d)]).filter(valid).map(x=>({...x,key:'c-'+p.cities.indexOf(x),icon:'●',n:x.name,tone:'#377c79'}));
   if(s.map==='photos')return photos;
   if(s.map==='cities')return cities;
   if(s.map==='places')return [ ...stays,...spots ];
   return [...stage,...stays,...spots]
 }
 const markPage=(p,x)=>x?.key?.startsWith('f-')?'trFile:'+x.id:x?.key?.startsWith('p-')?'trPhoto:'+x.id:x?.key?.startsWith('k-')?'trPlace:'+x.id:x?.key?.startsWith('c-')?'trCityFind:'+x.key.slice(2):'trStop:'+x.id;
 const nearby=(p,s)=>s.map==='all'||s.map==='cities'?p.cities:[T.cityAt(p,current(p))];
 function fallback(p,s){return nearby(p,s).map(c=>valid(c)?c:null).filter(Boolean)}
 const frac=(n,d=5)=>Number(n.toFixed(d));
 function paint(cv,p,opt={}){
  if(!cv)return;
  if(!opt.towns&&!BluuPlaces.cities.length&&!cv._towns){
    cv._towns=true;
    A.loadCities().then(()=>{if(cv.isConnected)cv._fit?.()},()=>{})
  }
  if(window.BluuPacks&&!BluuPacks.ready('land')&&!cv._coast){
    cv._coast=true;
    BluuPacks.load('land').then(()=>{if(cv.isConnected)cv._fit?.()},()=>{
      if(cv.isConnected){const by=cv.parentElement?.querySelector('.trMapCC');if(by)by.textContent='離線 · 僅顯示地點與路線'}
    })
  }
  const s=state(p),w=opt.width||cv.clientWidth,h=opt.height||cv.clientHeight;
  if(!w||!h)return;
  const dpr=opt.ratio||Math.min(2,window.devicePixelRatio||1),c=cv.getContext('2d');
  if(!c)return;
  const mini=opt.mini,rows=opt.rows||stopPins(p,mini?{map:'day'}:s);
  const bounds=rows.length?rows:fallback(p,s);
  const fitCam=fit(bounds,w,h,!mini),view=opt.cam||fitCam;
  const cy=clamp(view.lat,-88,88),cx=wrap(view.lng),z=clamp(view.z,w/390,62000);
  const sx=z*Math.max(.115,Math.cos(cy*rad)),sy=z;
  cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr);
  c.setTransform(dpr,0,0,dpr,0,0);
  const at=x=>[(unwrap(+x.lng,cx)-cx)*sx+w/2,(cy-x.lat)*sy+h/2];
  const un=(x,y)=>({lng:wrap(cx+(x-w/2)/sx),lat:clamp(cy-(y-h/2)/sy,-90,90)});
  c.fillStyle='#d9eaf6';c.fillRect(0,0,w,h);
  const minY=cy-h/2/sy,maxY=cy+h/2/sy,left=cx-w/2/sx,right=cx+w/2/sx;
  c.fillStyle='#f4f1db';c.strokeStyle='#abcfc2';c.lineWidth=1.3/Math.sqrt(sx*sy);
  c.lineJoin='round';c.lineCap='round';
  for(let r=Math.floor((left+180)/360);r<=Math.floor((right+180)/360);r++){
   c.save();c.translate(w/2+(r*360-cx)*sx,h/2+cy*sy);c.scale(sx,-sy);
   for(let i=0;i<BluuPlaces.land.length;i++){
    const [a,b,lo,hi]=BluuPlaces.land[i];if(b+r*360<left||a+r*360>right||lo>maxY||hi<minY)continue;
    const path=geometry(i);c.fill(path);c.stroke(path)
   }
   c.restore()
  }
  const grid=val=>{const a=10**Math.floor(Math.log10(val)),n=val/a;return(n>=5?5:n>=2?2:1)*a};
  const gx=grid(92/sx),gy=grid(85/sy);
  c.beginPath();c.strokeStyle='#6d9b9e23';c.lineWidth=1;
  for(let x=Math.ceil(left/gx)*gx;x<right;x+=gx){const a=Math.floor((x-cx)*sx+w/2)+.5;c.moveTo(a,0);c.lineTo(a,h)}
  for(let y=Math.ceil(minY/gy)*gy;y<maxY;y+=gy){const a=Math.floor((cy-y)*sy+h/2)+.5;c.moveTo(0,a);c.lineTo(w,a)}
  c.stroke();
  const cell=mini?[{x:w-43,y:26,a:83,b:45}]:[{x:w-28,y:99,a:63,b:206}],collide=(x,y,a,b)=>cell.some(r=>Math.abs(x-r.x)<(a+r.a)/2&&Math.abs(y-r.y)<(b+r.b)/2),hits=[];
  const drawPin=(x,y,t,txt,fill,active=false)=>{
   const rr=active?15:mini?9:12;
   c.beginPath();c.arc(x,y-rr,rr,0,Math.PI*2);c.fillStyle=fill;c.fill();c.strokeStyle='#fff';c.lineWidth=active?3:2;c.stroke();
   c.beginPath();c.moveTo(x-6,y-rr*.44);c.lineTo(x,y+4);c.lineTo(x+6,y-rr*.44);c.fill();
   c.textAlign='center';c.font='bold '+(mini?10:13)+'px sans-serif';c.fillStyle='#fff';c.fillText(txt,x,y-rr+4);
   cell.push({x,y:y-rr,a:rr*2+3,b:rr*2+6});hits.push({x,y:y-rr,id:t.key,t})
  };
  const label=(txt,x,y,em=false,size=12)=>{
   c.font=(em?'600 ':'')+size+'px "Huninn UI",sans-serif';c.textAlign='center';
   const a=c.measureText(txt).width+10,b=size+8;
   if(x-a/2<1||x+a/2>w-2||y<12||y>h-14||collide(x,y,a,b))return false;
   c.lineJoin='round';c.lineWidth=3;c.strokeStyle='#fffef4';c.fillStyle=em?'#344d65':'#597d80';
   c.strokeText(txt,x,y+4);c.fillText(txt,x,y+4);
   cell.push({x,y,a,b});return true
  };
  let prev;
  for(const x of rows){
   if(!(x.index||s.map==='cities'))continue;
   const [a,b]=at(x);
   if(prev&&Math.abs(a-prev.a)<sx*179){
    c.beginPath();c.moveTo(prev.a,prev.b);c.lineTo(a,b);
    c.lineWidth=5;c.strokeStyle='#fffdf6';c.stroke();c.strokeStyle=x.tone;c.lineWidth=2.5;c.setLineDash([6,4]);c.stroke();c.setLineDash([])
   }
   prev={a,b}
  }
  const foreground=rows.slice().sort((a,b)=>Number(a.key===s.active)-Number(b.key===s.active));
  for(const x of foreground){
    const [a,b]=at(x);if(a<-28||b<-28||a>w+28||b>h+36)continue;
    drawPin(a,b,x,String(x.icon||x.index),x.tone,x.key===s.active)
  }
  if(opt.here){
   const [x,y]=at(opt.here);c.beginPath();c.arc(x,y,13,0,Math.PI*2);c.fillStyle='#3c81e942';c.fill();c.beginPath();c.arc(x,y,6,0,Math.PI*2);c.fillStyle='#3575db';c.fill();c.strokeStyle='white';c.lineWidth=2;c.stroke()
  }
  for(const x of foreground.slice().reverse()){
   const [a,b]=at(x),txt=x.n?.length>13?x.n.slice(0,12)+'…':x.n||'';
   label(txt,a,b+18,true,mini?11:13)||label(txt,a,b-43,true)
  }
  for(const x of p.cities.filter(valid)){
   const [a,b]=at(x);label(x.name,a,b,true,14)
  }
  const lim=mini?7:23;
  const local=opt.towns||BluuPlaces.cities;
  for(const [cc,name,lt,lg]of local){
    if(cell.length>Math.max(lim,rows.length*1.5+lim))break;
    if(lt<minY||lt>maxY)continue;
    const [x,y]=at({lat:lt,lng:lg});if(x<0||x>w)continue;
    const t=name.split('|');label(t.find(x=>/^[一-鿿]{2,12}$/.test(x))||t[0],x,y,false,mini?10:11)
  }
  const km=grid(78*111.195/sy),len=km*sy/111.195;
  c.strokeStyle='#4d6b7e';c.fillStyle='#3b566c';c.textAlign='left';c.lineWidth=1.6;c.font='600 10px sans-serif';
  c.fillText(km>=1?frac(km)+' km':Math.round(km*1000)+' m',15,h-19);
  c.beginPath();c.moveTo(15,h-15);c.lineTo(15,h-11);c.lineTo(15+len,h-11);c.lineTo(15+len,h-15);c.stroke();
  return {w,h,at,un,hits,cam:{lng:cx,lat:cy,z},mini}
 }
 const frame=(p,d,mini=false)=>h`<div class="trMapWrap ${mini?'small':''}">
   <canvas id="${mini?'miniCanvas':'atlasCanvas'}" role="img" aria-label="旅行路線順序示意"></canvas>
   ${mini?h`<button data-a="${url('map',p)}">${ic('tripMap')} 大圖</button>`:h`<div class="trMapBtns">${icoBtn('trZoom:1','plus','放大') }${icoBtn('trZoom:-1','minus','縮小')}${icoBtn('trZoom:0','route','顯示全部地點')}${icoBtn('trHere','pin','查看目前位置')}</div>`}
   <span class="trMapCC">GeoNames · Natural Earth</span>
  </div>`;
 J.miniMap=(p,d)=>J.byDay(p,d).some(valid)?frame(p,d,true):'';
 J.bindMini=p=>{
  const cv=$('#miniCanvas');if(!cv)return;
  const f=()=>{if(cv.isConnected)paint(cv,p,{mini:true})};f();cv._fit=f
 };
 let board=null;
 function render(p,s){
   const d=current(p),a=stopPins(p),focused=a.find(x=>x.key===s.active);
   const missing=J.byDay(p,d).filter(x=>!valid(x));
   return h`${J.mode('trMapTab',[['day','每日'],['all','全部'],['cities','城市'],['places','收藏'],['photos','照片']],s.map)}
    ${s.map==='day'?daysBar(p):''}
    <div class="trAtlas"><div>
    ${frame(p,d)}
    ${quiet('點空白處加圖釘，虛線只表示順序','tripMap')}
    ${row(btn('trPlace','加圖釘','sm','plus'),btn('trLocalCity','離線地名','s sm','pin'),icoBtn('trRouteOut','globe','查交通與路線'))}
    ${focused?jump(markPage(p,focused),J.code(focused.kind),focused.n,focused.address||[focused.lat,focused.lng].join(' , ')):''}
    </div><section>
     ${head2('圖上地點','trAbout','資料來源')}
     ${a.length?h`<div class="trPinList">${a.map((x,i)=>h`<div class="trPin">
       <button data-a="trLocate:${i}"><i style="background:${x.tone}">${x.icon||x.index}</i>
       <span><b>${x.n}</b><small>${[x.d?day(x.d):'',x.t,x.kind,x.address].filter(Boolean).map((v,i)=>h`${i?' · ':''}<span>${v}</span>`)}</small></span></button>
       ${icoBtn(markPage(p,x),'right','查看'+x.n)}
       </div>`)}</div>`:quiet('尚無座標，可手動加入或選離線城市')}
     ${s.map==='day'&&missing.length?h`${head2('待標記')}${missing.map(x=>jump('trPinGo:'+x.id,'pin',x.n,'加入座標或選擇地圖點位'))}`:''}
     ${jump('trNearby','globe','附近與交通','查詢車站、公共設施與交通資訊')}
    </section></div>`
 }
 sub('map','旅行地圖','tripMap',render,'地圖');
 ACTS.trMapTab=m=>{
  const p=work();state(p).map=m;state(p).active='';UI.render()
 };
 ACTS.trPinGo=id=>{
  const p=work(),s=state(p),r=item(p,'stops',id);if(!r)return;
  s.day=T.diff(p.start,r.d);s.map='day';s.active=id;go('map');
  if(!valid(r))choose(p,r);else focus(id)
 };
 function focus(key){
  if(!board?.cv?.isConnected)return;
  const x=board.rows.find(x=>x.key===key);if(!x)return;
  const s=state(board.p);s.active=key;
  board.cam={lng:+x.lng,lat:+x.lat,z:Math.max(4200,board.info.cam.z)};board.paint()
 }
 ACTS.trLocate=i=>{
  const p=work(),x=stopPins(p)[i];if(!x)return;
  state(p).active=x.key;UI.render();focus(x.key);$('#atlasCanvas')?.scrollIntoView({block:'nearest'})
 };


 const sep=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 function mount(p,s){
  const cv=$('#atlasCanvas');if(!cv)return;
  const touches=new Map(),rows=stopPins(p),data={cv,p,rows};
  board=data;
  const draw=data.paint=()=>{
   if(!cv.isConnected||board!==data)return;
   data.info=paint(cv,p,data)
  };
  let raf,origin;
  const update=()=>{if(!raf)raf=requestAnimationFrame(()=>{raf=0;draw()})};
  draw();cv._fit=draw;
  const focusOn=rows.find(x=>x.key===s.active);
  if(focusOn&&!s.locating)focus(s.active);
  const pos=e=>{const r=cv.getBoundingClientRect();return {x:e.clientX-r.x,y:e.clientY-r.y}};
  function init(e,restart=false){
   if(!data.info)return;
   const [a,b]=Array.from(touches.values()),point=b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2}:a;
   const cam=data.info.cam;
   origin={point,cam,moved:restart||!!b,d:b?Math.max(1,sep(a,b)):null};
   try{cv.setPointerCapture(e.pointerId)}catch{}
  }
  cv.onpointerdown=e=>{
   if(e.button!==0)return;
   touches.set(e.pointerId,pos(e));init(e)
  };
  cv.onpointermove=e=>{
   if(!origin||!touches.has(e.pointerId))return;
   touches.set(e.pointerId,pos(e));
   const [a,b]=Array.from(touches.values()),q=b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2}:a;
   if(!origin.moved&&sep(q,origin.point)<5)return;
   origin.moved=true;
   const old=origin.cam,z=clamp(old.z*(b?sep(a,b)/origin.d:1),cv.clientWidth/390,62000),cos=Math.max(.115,Math.cos(old.lat*rad)),pt=origin.point;
   const lat=old.lat-(pt.y-cv.clientHeight/2)/old.z+(q.y-cv.clientHeight/2)/z;
   const lng=old.lng+(pt.x-cv.clientWidth/2)/old.z/cos-(q.x-cv.clientWidth/2)/z/Math.max(.115,Math.cos(lat*rad));
   data.cam={lat,lng,z};update()
  };
  cv.onpointercancel=cv.onpointerup=cv.onlostpointercapture=e=>{
   if(!origin||!touches.has(e.pointerId))return;
   const o=origin;touches.delete(e.pointerId);origin=null;
   if(touches.size){init({pointerId:touches.keys().next().value},true);return}
   if(e.type!=='pointerup'||o.moved||!data.info)return;
   const q=pos(e),x=data.info.hits.filter(a=>sep(a,q)<24).sort((a,b)=>sep(a,q)-sep(b,q))[0];
   if(x&&!s.locating){
    s.active=x.id;const [act,id]=markPage(p,x.t).split(':');ACTS[act]?.(id);return
   }
   const location=data.info.un(q.x,q.y),point={lat:frac(location.lat),lng:frac(location.lng)};
   const stop=item(p,'stops',s.locating);
   if(stop)pickApply(p,stop,point);
   else placeForm(p,null,point)
  };
  cv.onwheel=e=>{
   if(e.ctrlKey||e.metaKey||e.shiftKey){e.preventDefault();ACTS.trZoom(e.deltaY>0?'-1':'1')}
  };
  if(s.locating)showMarker(s)
 }
 function showMarker(s){
  const area=$('.trMapWrap:not(.small)');if(!area||!s.locating)return;
  if(!$('.trTarget',area))area.insertAdjacentHTML('beforeend',val(h`<button class="trTarget" data-a="trCancelPin">點一下地圖標記 · 取消 ${ic('x')}</button>`))
 }
 ACTS.trCancelPin=()=>{state(work()).locating=null;$('.trTarget')?.remove()};
 views.get('map').mounted=mount;
 const reset=()=>{if(board&&!board.cv.isConnected)board=null};
 J.mapLeave=reset;
 addEventListener('resize',()=>{$('#miniCanvas')?._fit?.();$('#atlasCanvas')?._fit?.()});
 ACTS.trZoom=dir=>{
  if(!board?.cv?.isConnected||!board.info)return;
  board.cam=+dir?{...board.info.cam,z:board.info.cam.z*(+dir>0?1.8:1/1.8)}:null;
  board.paint()
 };
 ACTS.trHere=()=>{
  if(!board?.cv?.isConnected)return;
  const b=board;
  if(b.here){b.here=null;b.cam=null;b.paint();return toast('已清除這次位置')}
  if(!navigator.geolocation||!window.isSecureContext)return toast('這個環境沒有定位權限，可自行標記地點。');
  ask2('在地圖上顯示目前位置？','單次定位可能連線，不儲存或分享','單次定位',()=>{
   if(!b.cv.isConnected)return;
   navigator.geolocation.getCurrentPosition(r=>{
     if(board!==b||!b.cv.isConnected)return;
     b.here={lat:frac(r.coords.latitude,3),lng:frac(r.coords.longitude,3)};
     b.cam={...b.here,z:4300};b.paint();toast('藍點為概略位置')
   },()=>{if(board===b)toast('無法取得位置，可以手動搜尋城市。')},{enableHighAccuracy:false,timeout:14000,maximumAge:20000})
  })
 };
 function pickApply(p,x,point){
  const lat=frac(+point.lat),lng=frac(+point.lng);
  form('確認圖釘位置',()=>h`<h3>${x.n}</h3>${group(num('lat','緯度',lat,{req:true,min:-90,max:90}),num('lng','經度',lng,{req:true,min:-180,max:180}))}
    ${point.n?quiet('比對地點 · '+point.n,'pin'):''}${quiet('座標僅供參考，請核對位置')}`,v=>{
   const pin=point.qid&&+v.lat===lat&&+v.lng===lng?point.id:'';
   const rows=p.stops.map(y=>y.id===x.id?{...y,lat:+v.lat,lng:+v.lng,pin}:y);
   edit(q=>T.savePlan(q,'調整地圖標記前',rows),{p,all:true,after:()=>{state(p).locating=null;UI.render();focus(x.id)},msg:'已標記'})
  })
 }
 function choose(p,x){
  const c=p.cities.find(c=>c.name===x.city)||T.cityAt(p,x.d);
  const pins=A.landmarks(c),matched=A.matchPin(c,x.n);
  const panel={title:x.n,pins,forId:x.id,query:matched?matched.n:'',body:()=>h`
   ${jump('trStopEdit:'+x.id,'edit','輸入已知座標')}
   ${jump('trMark:'+x.id,'pin','在地圖上點選')}
   ${pins.length?h`${head2(c.name+' 景點')}${J.venueChooser(pins,x.id,panel.query,panel.max)}`:''}`};
  Sheet.open(panel)
 }
 ACTS.trMarkSpot=(id,i)=>{
  const p=work(),x=item(p,'stops',id),owner=Sheet.top();
  if(owner?.forId!==id||!x)return;
  const pin=owner.pins?.[i];if(pin)pickApply(p,x,pin)
 };
 ACTS.trMark=id=>{
  const p=work();state(p).locating=id;Sheet.closeAll(true);showMarker(state(p));$('#atlasCanvas')?.scrollIntoView({block:'nearest'})
 };
 function placeForm(p,x,seed={}){
  const a=x||seed;
  form(x?'地圖收藏':'新增圖釘',()=>h`
   ${input('n','名稱',a.n,'text',{req:true,ph:'例　車站集合點'})}
   ${group(select('kind','分類',K.uniq(['景點','購物','美食','集合','旅館','電影場景','周邊商店','洗衣','充電','電車站',...T.kinds]),a.kind),input('d','日期（可留白）',a.d,'date',{min:p.start,max:p.end}))}
   ${group(num('lat','緯度',a.lat,{min:-90,max:90,req:true}),num('lng','經度',a.lng,{min:-180,max:180,req:true}))}
   ${input('address','地址',a.address)}${area('note','備註',a.note)}
   ${input('site','參考頁面',a.site,'url',{ph:'https://',maxlength:1200})}
   ${x?row(btn('trPlaceAdd:'+x.id,'排入行程','s sm','plus'),btn('trPlaceOpen:'+x.id,'查路線','s sm','route')):quiet('可從地圖點選位置，或填入已核對的座標。')}`,v=>{
    const r={...v,id:x?.id||uid('k'),n:ensure(v.n),lat:+v.lat,lng:+v.lng};
    if(v.site&&!K.validLink(v.site))throw Error('請使用 https 網址。');
    edit(q=>{q.places=q.places||[];J.upsert(q,'places',r)},{p,all:true,msg:'已加入收藏地圖',after:()=>{
     const s=state(p);s.active='k-'+r.id;s.map=r.d?'day':'all';if(r.d)s.day=T.diff(p.start,r.d);UI.render();focus(s.active)
    }})
   },{extra:()=>x?btn('trPlaceDrop:'+x.id,'移除','s warn'):''})
 }
 ACTS.trPlace=id=>placeForm(work(),item(work(),'places',id));
 ACTS.trPlaceDrop=id=>remove('places',id,'圖釘');
 ACTS.trPlaceAdd=id=>{const p=work(),x=item(p,'places',id);if(x){
   if(x.d)state(p).day=T.diff(p.start,x.d);
   J.addStop(p,null,{...x,id:uid('s'),d:x.d||current(p)})
 }};
 const osm=x=>'https://www.openstreetmap.org/?mlat='+x.lat+'&mlon='+x.lng+'#map=16/'+x.lat+'/'+x.lng;
 const strPoint=x=>valid(x)?frac(+x.lat)+','+frac(+x.lng):[x.city,x.address||x.n].filter(Boolean).join(' ');
 const query=text=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(text);
 const path=(x,y,mode)=>'https://www.google.com/maps/dir/?api=1&origin='+encodeURIComponent(strPoint(x))+'&destination='+encodeURIComponent(strPoint(y))+'&travelmode='+mode;
 function journey(x,y){
  return h`${y?h`<h3>${x.n} → ${y.n}</h3>${link(path(x,y,'transit'),'大眾運輸') }${link(path(x,y,'walking'),'步行路線')}${link(path(x,y,'driving'),'開車路線')}`:''}
    ${link(query(strPoint(y||x)),'Google 地圖 · '+(y||x).n)}
    ${valid(y||x)?link(osm(y||x),'OpenStreetMap · 街道圖'):''}
    ${quiet('開外部地圖只傳所選地點，不傳目前位置','globe')}`
 }
 ACTS.trPlaceOpen=id=>{const x=item(work(),'places',id);if(x)Sheet.open({title:x.n,body:()=>journey(x)})};
 ACTS.trRouteOut=()=>{
  const p=work(),list=[...J.byDay(p,current(p)),...p.files.filter(x=>x.type==='hotel'),...(p.places||[])];
  if(!list.length)return toast('先加入地點或行程。');
  const a=list.map((x,i)=>[i,x.n]);
  form('查詢兩站間的交通',()=>h`${select('x','出發地',a,0)}${select('y','目的地',a,Math.min(1,a.length-1))}
    ${quiet('下一步預覽外部地圖連結。')}`,v=>Sheet.open({title:'路線連結',body:()=>journey(list[v.x],v.y!==v.x?list[v.y]:null)}),{button:'預覽地圖連結',icon:'route'})
 };
 ACTS.trNearby=()=>{
  const p=work(),city=T.cityAt(p,current(p));
  Sheet.open({title:'附近與交通',body:()=>h`
   ${quiet('依 '+city.name+' 搜尋，外部地圖不附本機定位')}
   ${['地鐵出口','巴士站','公共廁所','飲水機','便利商店','行李寄放','免費 Wi-Fi','自助洗衣','充電站','無障礙出入口','旅客服務中心'].map(s=>link(query(city.name+' '+s),s))}
   ${A.ref(city,'Train')?link(A.ref(city,'Train')[1],A.ref(city,'Train')[0]):''}`})
 };
 ACTS.trLocalCity=()=>{
  const dlg={title:'離線地名',cities:[],body:()=>h`${input('n','中文、外語或地區','','search',{input:'trLocalFind'})}
   <div id="trPlaces"></div>`,after:()=>ACTS.trLocalFind('')};Sheet.open(dlg)
 };
 ACTS.trLocalFind=q=>{
   if(A.pending(q,$('#trPlaces'),()=>ACTS.trLocalFind(q)))return;
   const dlg=Sheet.top();dlg.cities=A.search(q,16);$('#trPlaces').innerHTML=val(dlg.cities.map((x,i)=>jump('trCityMark:'+i,'globe',x.name,x.region+' · '+x.zone)))
 };
 ACTS.trCityMark=i=>{const c=Sheet.top()?.cities?.[i];if(c)placeForm(work(),null,{n:c.name+' · 市中心',lat:c.lat,lng:c.lng,note:'概略城市中心，出發前請查核實際目的地。'})};
 ACTS.trCityFind=i=>{const c=work()?.cities[i];if(c)Sheet.open({title:c.name,body:()=>journey({...c,n:c.name})})};
 Object.assign(J,{paintMap:paint,stopPins,strPoint,query,journey,centre})
})();

'use strict';
/* Virtual locations and the real walking stopwatch are independent.
   GPS is opt-in while visible. Routes are never sent to the atlas provider. */
const BluuWalk=window.BluuWalk=(()=>{
 const S=BluuTripStage,T=BluuTravel,J=BluuJournal,A=BluuAtlas,K=BluuKit,sec=SecureStore;
 const {form,check,input,num,area,row,tag,quiet}=K;
 const themes=S.themes;
 const shots=['春天的花見橋','有微風的海邊','楓紅的山丘','初雪的山城'];
 const treasure=['paperPlane','shell','fallLeaf','locomotive'];
 const gifts=['一架紙飛機','一枚小貝殼','一片焦糖落葉','一輛小火車'];
 const entries=['石橋後面有一座小小的山，幾朵花瓣飄落在布嚕的鼻尖。','潮水退去，露出了一條貝殼小路。跟著燈塔的光找找看。','走到金黃色的轉角，有一片葉子和布嚕的耳朵一樣圓。','月台的燈亮了，遠方有一班慢慢開進山裡的小火車。'];
 let watch=null,epoch=0,clockId=null,series=0;
 const fresh=()=>({start:0,at:0,ms:0,note:'',points:[],km:0});
 let walk=fresh();
 const active=()=>UI.tab==='travel'&&UI.sub==='walk';
 const elapsed=()=>Math.max(0,Math.floor((walk.ms+(walk.at?Math.max(0,performance.now()-walk.at):0))/1000));
 const hms=s=>[Math.floor(s/3600),Math.floor(s%3600/60),s%60].map(pad2).join(':');
 const pathLen=rows=>rows.slice(1).reduce((acc,x,i)=>acc+(x.cut?0:A.distance(rows[i],x)),0);
 const km=n=>n>=1?K.balance(n,2)+' 公里':Math.round(n*1000)+' 公尺';
 const onChange=()=>{if(active())UI.render()};
 function stopGPS(reason){
   epoch++;if(watch!==null){try{navigator.geolocation.clearWatch(watch)}catch{}watch=null}
   if(reason)walk.note=reason
 }
 function sync(){
   if(!active()||document.hidden)return;
   const label=$('#trTicker');if(label)label.textContent=hms(elapsed());
   const tip=$('#trWalkState');if(tip)tip.textContent=[watch!==null?'定位中':'',walk.note,walk.points.length?walk.points.length+' 點 · 約 '+km(walk.km):''].filter(Boolean).join(' · ');
   const stop=$('#trStopLoc');if(stop)stop.hidden=watch===null;
   if(elapsed()>=86400&&walk.at){pause();onChange()}
 }
 function align(){
   clearInterval(clockId);clockId=null;
   if(!active()){
    if(watch!==null)stopGPS('已離開散步畫面，停止定位');return
   }
   sync();
   if(!document.hidden&&walk.at)clockId=setInterval(sync,500)
 }
 function record(c,now=Date.now()){
   if(!c||!A.coord(c.latitude,c.longitude)||!Number.isFinite(c.accuracy)||c.accuracy>65){walk.note='精度不足，這一點未記下';return}
   const last=walk.points.at(-1);
   if(last&&now-last.at<3500)return;
   const x={lat:+c.latitude.toFixed(5),lng:+c.longitude.toFixed(5),at:now,part:series};
   x.cut=!last||last.part!==series||now-last.at>120000;
   if(!x.cut){
     const dist=A.distance(last,x);if(dist<.006)return;
     if(dist*1e6/(now-last.at)>9){walk.note='座標跳動，這一點未記下';return}
     walk.km+=dist
   }
   walk.points.push(x);walk.note='';if(walk.points.length>=2500)stopGPS('這段已達 2,500 點，定位已停止');
   if(!last||watch===null)onChange();else sync()
 }
 function watchHere(){
   if(!active()||!walk.at||watch!==null||document.hidden)return;
   if(!navigator.geolocation||!isSecureContext)return toast('無法使用定位，可繼續計時。');
   const id=++epoch;series++;
   const fail=()=>{if(epoch!==id)return;stopGPS('定位不可用，仍可計時');onChange()};
   try{
     walk.note='等待第一個定位點';
     watch=navigator.geolocation.watchPosition(info=>{
       if(epoch===id&&!document.hidden&&active()&&walk.at)record(info.coords)
     },fail,{enableHighAccuracy:true,maximumAge:3000,timeout:20000})
   }catch{return fail()}
   onChange()
 }
 function pause(){
   if(walk.at)walk.ms+=Math.max(0,performance.now()-walk.at);
   walk.at=0;stopGPS(walk.points.length?'定位已停止':'')
 }
 function reset(){stopGPS();walk=fresh();onChange()}
 function start(){
   if(!walk.start)walk.start=Date.now();
   if(!walk.at)walk.at=performance.now()||.001;
   onChange()
 }
 function trail(rows){
   const a=rows.map(x=>x.lat),b=rows.map(x=>x.lng),avg=(Math.max(...a)+Math.min(...a))/2;
   const cos=Math.cos(avg*Math.PI/180);
   const x0=Math.min(...b),y0=Math.min(...a),dx=(Math.max(...b)-x0)*cos,dy=Math.max(...a)-y0;
   const k=Math.min(282/Math.max(dx,.00001),144/Math.max(dy,.00001));
   const pt=rows.map(x=>[(160+((x.lng-x0)*cos-dx/2)*k).toFixed(2),(90-(x.lat-y0-dy/2)*k).toFixed(2)]);
   const path=pt.map((q,i)=>(rows[i].cut||!i?'M':'L')+q.join(' ')).join(' ');
   return h`<svg class="trTrail" viewBox="0 0 320 180" role="img" aria-label="散步路線示意，北方朝上">
    <path fill="none" stroke="#548ecd" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" d="${path}"/>
    ${[pt[0],pt.at(-1)].map(([x,y],i)=>h`<circle cx="${x}" cy="${y}" r="6" fill="${i?'#e77172':'#5fa688'}" stroke="white" stroke-width="2"/>`)}
    <path fill="#486a89" d="M298 29 303 12 308 29 303 25Z"/><text x="298" y="42" fill="#486a89" style="font-size:12px">北</text></svg>`
 }
 function render(){
   const i=S.stored??0,steps=DB.get('steps',today());
   const recent=DB.all('move').filter(x=>x.walk).sort((a,b)=>(b.d+b.t).localeCompare(a.d+a.t));
   const saved=DB.get('tripSpot','view'+i);
   const course=COURSE.find(c=>c.mv[0]==='walk');
   return h`<div class="trPage trWalking">
    ${back('go:travel','布嚕旅行手帳')}
    <div class="trTitle"><div><small class="over">BLUU　/　LITTLE WALK</small><h1>散步旅行</h1></div>${icoBtn('trCardBook','stampMail','我的明信片')}</div>
    <div class="trWalkScene"><div class="trWorlds">${themes.map(([n,clip,a,b,c,d,e,f,u,v],j)=>h`<button aria-pressed="${j===i}" data-a="trVisit:${j}" style="--a:${u};--b:${v};--c:${a}"><i>${ic(['flowers','sun','harvest','snow'][j])}</i>${n}</button>`)}</div>
    <h3>${shots[i]}</h3><p>${entries[i]}</p>
    ${row(btn('trTreasure',saved?'查看紀念品':'收下'+gifts[i],'sm s',saved?'album':'heart'),btn('trCapture','明信片','s sm','camera'))}</div>
    ${head2('散步計時','steps',steps&&!DB.isDemo('steps',today())?'今天 '+steps.n.toLocaleString()+' 步':'手動記步')}
    <div class="trWatch">
     <div><span id="trTicker">${hms(elapsed())}</span>${walk.start?tag(walk.at?'計時中':'已暫停','time'):''}</div>
     <small id="trWalkState"></small>
     ${!walk.start?row(btn('trTimerStart','開始計時','','play'),btn('trWalkGuide','計時說明','s','info')):h`
       ${row(walk.at?btn('trTimerPause','暫停','s','pause'):btn('trTimerStart','繼續','s','play'),btn('trTimerEnd','結束並檢視','','stop'))}
       ${row(walk.at?(watch===null?btn('trGPS','記錄路線','s sm','route'):h`<button class="btn sm s" id="trStopLoc" data-a="trNoGPS">停止定位</button>`):'',
        walk.points.length?btn('trFootprint','查看路線','s sm','tripMap'):'',btn('trTimerDrop','捨棄','s sm warn'))}`}
    </div>
    ${quiet('在這裡看風景、拿紀念品不會增加步數。實際散步可另行計時，按下儲存才會加入活動紀錄。')}
    ${recent.length?head2('上次散步','go:move:log','所有活動'):''}
    ${recent.slice(0,6).map(x=>jump('trWalkLog:'+x.id,'walk',x.n,[x.d,x.t,hms(x.seconds),x.pathBox?'已加密路線':''].filter(Boolean).join('　')))}
    ${course?jump('course:'+course.id,'move','布嚕散步課程',course.n):''}${jump('deviceData','download','匯入步數與活動')} </div>`
 }
 function review(){
  pause();onChange();
  if(elapsed()<1)return toast('尚未滿一秒，請繼續計時或捨棄。');
  const time=new Date(walk.start),t=pad2(time.getHours())+':'+pad2(time.getMinutes()),has=walk.points.length>1;
  const id=uid('m'),seconds=Math.min(86400,elapsed());
  form('散步紀錄',()=>h`<div class="trTotal">${hms(seconds)}</div>
    ${input('n','名稱','散步','text',{req:true})}${K.group(input('d','日期',ymd(time),'date',{max:today(),req:true}),input('t','開始時間',t,'time',{req:true}))}
    ${num('distance','實際距離（公里，選填）',has?+walk.km.toFixed(3):'',{max:1000,note:'定位誤差可能影響距離，儲存前可調整或清空。'})}
    ${area('note','感受與備註')}
    ${has?h`<details><summary>這次的定位資料</summary>${trail(walk.points)}${quiet('未開啟儲存時，所有座標會在完成記錄後清除。')}</details>
      ${sec.available()?h`${check('keep','加密保存這次的座標',false,'1','trRoutePass')}
       <div id="trGate" hidden>${input('pw','這段路線的密碼','','password',{maxlength:200})}${input('again','再輸入密碼','','password',{maxlength:200})}
       ${quiet('請用至少 8 個字元。布嚕無法復原忘記的密碼。')}</div>`:quiet('這台裝置無法加密，本次不會保存定位資料。')}`:''}
    ${quiet('只會在活動紀錄中保存已確認的名稱、時間、距離和備註。步數另記，路線預設不保存。') }`,
    async(v,f,o)=>{
      const row={d:v.d,t:v.t,n:K.ensure(v.n),c:'',walk:true,cat:COURSE.find(c=>c.mv[0]==='walk')?.cat||'daily',min:Math.round(seconds/60*100)/100,seconds,before:0,after:0,dist:v.distance!==''?+v.distance:null,note:v.note.trim()};
      if(v.keep&&has){
        if(v.pw.length<8||v.pw!==v.again)throw Error('兩次密碼要相同，且至少 8 個字元。');
        const salt=sec.b64(sec.fresh(16)),key=await sec.key(v.pw,salt);
        row.pathBox={salt,...await sec.seal(key,walk.points,'bluu.walk/'+id)}
      }
      if(o.closed||Sheet.top()!==o)return;
      K.save('move',{...row,id});Sheet.closeAll(true);reset();toast('已儲存這段散步')
    },{protected:true,button:'儲存散步'})
 }
 ACTS.trWalk=()=>J.go('walk',null);
 ACTS.trTimerStart=start;ACTS.trTimerPause=()=>{pause();onChange()};
 ACTS.trTimerEnd=review;
 ACTS.trTimerDrop=()=>ask2('捨棄這段散步？','會停止計時並清除這次的暫存路線。','捨棄',reset);
 ACTS.trRoutePass=enabled=>{$('#trGate').hidden=!enabled};
 ACTS.trWalkGuide=()=>Sheet.open({title:'關於計時',body:()=>h`
    <p>散步計時可隨時暫停。離開這個畫面仍會繼續計時，關閉分頁或重整將清除未儲存的計時和路線。</p>
    <p>定位功能需另行開啟。轉到背景、暫停或離開此頁就停止定位，不會自動再次開啟。</p>
    ${quiet('網頁不會自行讀取手機步數，可手動登記或匯入支援格式的裝置紀錄。')}`});
 ACTS.trGPS=()=>ask2('要在這台裝置暫存路線嗎？','僅在開啟此頁且畫面可見時計算距離。座標可能包含住家等敏感位置，不會分享。結束時預設不保存路線。','開啟定位',watchHere);
 ACTS.trNoGPS=()=>{stopGPS('定位已停止');onChange()};
 ACTS.trFootprint=()=>{if(walk.points.length)Sheet.open({title:'散步路線',protected:true,body:()=>h`${trail(walk.points)}${quiet('綠色為起點，紅色為最後一點。路線依定位點連線，未記錄的路段不相連。')}`})};
 ACTS.trWalkLog=id=>{
   const x=DB.get('move',id);if(!x?.walk)return;
   Sheet.open({title:x.n,protected:true,body:()=>h`<div class="trPaper"><small>${x.d}　${x.t}</small><h2>${hms(x.seconds)}</h2>
      ${x.dist!=null?tag(km(x.dist),'route'):''}<p>${x.note}</p></div>
     ${x.pathBox?jump('trShowPath:'+id,'lock','查看加密路線','需要這次散步的密碼'):''}
     ${x.pathBox?btn('trDropPath:'+id,'只刪除定位資料','s sm warn','trash'):''}
     ${jump('lgo:'+id,'walk','活動紀錄與刪除')}`})
 };
 ACTS.trShowPath=id=>{
   const x=DB.get('move',id);if(!x?.pathBox)return;
   form('解鎖路線',()=>input('pw','這段路線的密碼','','password',{maxlength:200,req:true}),async(v,f,o)=>{
     let pt;
     try{const key=await sec.key(v.pw,x.pathBox.salt);pt=await sec.read(key,x.pathBox,'bluu.walk/'+id)}catch{throw Error('無法開啟，請核對密碼。')}
     if(o.closed||Sheet.top()!==o)return;
     Sheet.close();Sheet.open({title:'散步路線',protected:true,body:()=>h`${trail(pt)}${quiet('約 '+km(pathLen(pt))+'　·　'+pt.length+' 個定位點')}`,onClose:()=>{pt.length=0}})
   },{button:'解鎖',protected:true})
 };
 ACTS.trDropPath=id=>ask2('刪除定位資料？','散步時間、手動距離與備註都會保留。','刪除',()=>{
   const x=DB.get('move',id);if(!x)return;
   const out={...x};delete out.pathBox;if(Health.save('move',id,out)){Sheet.closeAll(true);onChange();toast('已移除路線')}
 });
 ACTS.trTreasure=()=>{
    const j=S.stored??0,key='view'+j;
    if(!DB.get('tripSpot',key)){
      if(!Health.save('tripSpot',key,{d:today(),n:shots[j]}))return;
      Album.earn(treasure[j],'自由散步',true);onChange()
    }else ACTS.bookView(treasure[j])
 };
 ACTS.trVisit=i=>{
   S.stored=S.i=+i;S.preset=0;if(Stage.ok&&S.playing)S.run();onChange();BluuShowcase.overlay()
 };
 const leave=()=>{if(watch!==null)stopGPS('畫面已離開，定位已停止')};
 document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();else if(active())onChange()});
 window.addEventListener('pagehide',leave);
 PAGES['travel-walk']=render;
 BluuShowcase.pages.set('travel-walk',S);
 return {align,change:onChange,elapsed,start,stopGPS,km,trail}
})();

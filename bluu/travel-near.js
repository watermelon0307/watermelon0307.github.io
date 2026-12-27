'use strict';
(()=>{
 const A=BluuAtlas,T=BluuTravel,J=BluuJournal,K=BluuKit;
 const {input,num,select,area,check,group,row,attr,quiet,tag,empty,link,form,amount,ensure}=K;
 const {work,go,url,state,sub,action,edit,item,remove,day,span,ticket,views,current,daysBar}=J;

 // Private, one-to-one, in-memory WebRTC data channel. No directory,
 // server, relay, public links, background listeners, or automatic uploads.
 const prefix='BLUU1.',S=SecureStore,Q=BluuCodes;
 const able=()=>typeof RTCPeerConnection==='function'&&S.available();
 const startId=()=>S.b64(S.fresh(9));
 function pack(obj){
   return prefix+S.b64(fflate.deflateSync(S.encode(JSON.stringify(obj))))
 }
 function unpack(text,type){
   text=text.trim().replace(/\s/g,'');
   if(!text.startsWith(prefix)||text.length>6000)throw Error('請使用布嚕剛產生的配對碼。');
   let o;
   try{
     const buffer=new Uint8Array(65536);
     o=JSON.parse(S.text(fflate.inflateSync(S.bytes(text.slice(prefix.length)),{out:buffer})))
   }catch{}
   if(o?.type!==type||typeof o.sdp!=='string'||o.sdp.length>32768||typeof o.slot!=='string'||o.slot.length!==12||!Number.isFinite(o.when))throw Error('配對碼格式不符，請重新交換。');
   if(Math.abs(Date.now()-o.when)>240000)throw Error('配對碼已過期。請檢查裝置時間，重新連線。');
   const lines=o.sdp.split(/\r?\n/),media=lines.filter(x=>x.startsWith('m='));
   if(media.length!==1||!/^m=application \d+ UDP\/DTLS\/SCTP webrtc-datachannel$/.test(media[0])||
    !finger(o)||lines.some(x=>/^a=candidate:/.test(x)&&(!x.includes(' typ host')||!/ (?:udp|tcp) /i.test(x))))throw Error('需要使用同一網路的本機資料通道。');
   return o
 }
 const finger=o=>o?.sdp.match(/^a=fingerprint:sha-256 ((?:[0-9A-F]{2}:){31}[0-9A-F]{2})\r?$/im)?.[1]?.toUpperCase();
 async function printCode(pc){
   const a=finger(pc.localDescription),b=finger(pc.remoteDescription);if(!a||!b||a===b)throw Error('無法核對連線。');
   const digest=await crypto.subtle.digest('SHA-256',S.encode([a,b].sort().join('|')));
   return String(new DataView(digest).getUint32(0)%1e8).padStart(8,'0').replace(/(.{4})/,'$1 ')
 }
 const supported=(c)=>c?.readyState==='open';
 const waitIce=pc=>new Promise((ok,no)=>{
   if(pc.iceGatheringState==='complete')return ok();
   const finish=()=>{clearTimeout(timer);pc.removeEventListener('icegatheringstatechange',test);ok()};
   const test=()=>{if(pc.iceGatheringState==='complete')finish()};
   const timer=setTimeout(finish,6500);
   pc.addEventListener('icegatheringstatechange',test)
 });
 function make(p,draw){
   const s={p,draw,slot:'',stage:'start',local:false,remote:false,proof:'',inCode:'',code:'',chat:[],msg:'',texts:[],packets:[],status:'',busy:false,localPos:null,request:null,peerPos:null,share:null,consent:null};
   const update=()=>{if(!s.done)draw?.(s)};
   function send(type,fields={}){
    if(!supported(s.channel)||s.done||!s.ready&&type!=='verified')return false;
    try{
      const v=JSON.stringify({type,...fields});
      if(v.length>27000||S.encode(v).length>52000||s.channel.bufferedAmount>160000)return false;
      s.channel.send(v);return true
    }catch{return false}
   }
   function halt(report=true){
     const id=s.share?.id;
     if(s.watch!=null){try{navigator.geolocation.clearWatch(s.watch)}catch{}}
     clearTimeout(s.gpsTimer);
     s.watch=null;s.share=null;s.localPos=null;s.awaitingGPS=false;
     if(report&&id)send('end',{id})
   }
   function unwatch(report=true){
     const id=(s.consent||s.request)?.id;
     clearTimeout(s.peerTimer);
     s.peerPos=null;s.consent=null;s.request=null;
     if(report&&id)send('deny',{id})
   }
   function cancelAll(){
     halt();unwatch();s.status='已停止位置分享';update()
   }
   function hide(){
     if(document.hidden&&(s.share||s.peerPos||s.consent||s.request))cancelAll()
   }
   function close(message='已結束連線'){
    if(s.done)return;halt();unwatch();
    s.done=true;s.ready=s.local=s.remote=false;
    clearTimeout(s.expire);clearInterval(s.timer);
    document.removeEventListener('visibilitychange',hide);
    removeEventListener('pagehide',leave);
    try{s.channel?.close()}catch{}
    try{s.pc?.close()}catch{}
    s.stage='end';s.msg=message;s.requests=[];s.chat=[];s.packets=[];s.proof=s.inCode=s.code=s.draft='';
    draw?.(s)
   }
   const leave=()=>close();
   async function authorize(){
     if(!s.pc||!s.channel||s.done)return;
     try{
      const v=await printCode(s.pc);
      if(s.done)return;
      s.proof=v;s.code=s.inCode='';s.stage='proof';s.msg='';update()
     }catch{close('連線核對失敗，請重新配對。')}
   }
   function arm(){
     if(!s.proof||!s.local||!s.remote||s.done||s.ready)return;
     s.ready=true;s.stage='room';s.msg='';clearTimeout(s.expire);
     s.expire=setTimeout(()=>close('這次連線已到時。'),45*60000);update()
   }
   function confirm(){
     if(!s.proof||s.done||s.stage!=='proof')return;
     if(!send('verified'))return close('對方已離線。');
     s.local=true;update();arm()
   }
   function note(row){
    s.chat.push({...row,at:Date.now(),k:uid('h')});
    if(s.chat.length>70)s.chat.shift();update()
   }
   function outgoing(text){
     const body=T.str(text,1200);if(!body||!send('msg',{body}))return false;
     s.draft='';note({body,mine:true});return true
   }
   function route(rows){
    if(!Array.isArray(rows)||!rows.length||rows.length>35)return false;
    const stops=J.wire(p,rows).stops;
    if(!send('stops',{stops}))return false;
    note({body:'送出 '+stops.length+' 站草稿',mine:true});return true
   }
   function location(min){
    if(!s.ready||!navigator.geolocation||document.hidden||s.share)return;
    const id=startId(),duration=T.num(min,1,5)*60000,until=Date.now()+duration;
    s.share={id,until,phase:'waiting'};
    s.status='';
    s.gpsTimer=setTimeout(()=>{halt();s.status='分享時間已到';update()},duration);
    if(!send('offerPosition',{id,duration})){halt();s.status='無法送出邀請。'}
    update()
   }
   function allow(){
    if(!s.request||s.request.until<=Date.now()||document.hidden)return;
    s.consent=s.request;s.request=null;s.status='';send('receive',{id:s.consent.id});update()
   }
   function watch(){
     if(!s.share||s.share.phase!=='waiting'||s.share.until<=Date.now()||document.hidden)return;
     const deal=s.share;
     deal.phase='starting';update();
     const fail=()=>{if(s.share!==deal)return;halt();s.status='定位已停止。請檢查權限與裝置訊號。';update()};
     let last=0;
     try{
      s.watch=navigator.geolocation.watchPosition(({coords,timestamp})=>{
        if(s.share!==deal||s.done)return;
        if(document.hidden||Date.now()>=deal.until)return cancelAll();
        if(Date.now()-timestamp>25000||Date.now()-last<5000||!A.coord(coords.latitude,coords.longitude))return;
        last=Date.now();
        const point={lat:+coords.latitude.toFixed(3),lng:+coords.longitude.toFixed(3)};
        if(!send('position',{id:deal.id,...point}))return fail();
        s.localPos=point;deal.phase='sharing';update()
      },fail,{enableHighAccuracy:false,maximumAge:8000,timeout:20000})
     }catch{fail()}
   }
   function receive(v){
    if(s.done||typeof v!=='string'||v.length>27000)return;
    let r;try{r=JSON.parse(v)}catch{return}
    if(!r||typeof r.type!=='string')return;
    if(r.type==='verified'){s.remote=true;update();arm();return}
    if(!s.ready)return;
    if(r.type==='msg'&&typeof r.body==='string'&&r.body.trim()&&r.body.length<=1200)return note({body:r.body});
    if(r.type==='stops'&&Array.isArray(r.stops)&&r.stops.length>0&&r.stops.length<=35){
      if(!r.stops.every(x=>x&&typeof x.n==='string'&&x.n.length<=120&&T.date(x.d)))return;
      const stops=J.wire(p,r.stops).stops;
      return note({body:'收到 '+stops.length+' 站草稿',stops})
    }
    if(typeof r.id!=='string'||r.id.length!==12)return;
    if(r.type==='deny'&&s.share?.id===r.id){halt(false);s.status='對方已停止接收';update()}
    if(r.type==='end'&&(s.request||s.consent)?.id===r.id){unwatch(false);s.status='對方已停止分享';update()}
    if(r.type==='offerPosition'&&Number.isFinite(r.duration)){
      if(s.consent||s.request||document.hidden||r.duration>300000||r.duration<1000){send('deny',{id:r.id});return}
      s.request={id:r.id,until:Date.now()+r.duration};s.status='';
      s.peerTimer=setTimeout(()=>{unwatch();s.status='接收時間已到';update()},r.duration);update()
    }
    if(r.type==='receive'&&s.share?.id===r.id)watch();
    if(r.type==='position'&&s.consent?.id===r.id&&s.consent.until>Date.now()&&!document.hidden&&Number.isFinite(r.lat)&&Number.isFinite(r.lng)&&A.coord(r.lat,r.lng)){
     s.peerPos={lat:+r.lat.toFixed(3),lng:+r.lng.toFixed(3),at:Date.now()};update()
    }
   }
   function attach(channel){
    if(s.channel||channel.label!=='bluu-near-1')return channel.close();
    s.channel=channel;channel.onopen=authorize;channel.onmessage=e=>receive(e.data);
    channel.onerror=channel.onclose=()=>close('對方已結束連線。');
    if(supported(channel))authorize()
   }
   function create(){
    if(!able())throw Error('這個瀏覽器不支援本機連線。');
    if(s.pc)throw Error('已經在配對中。');
    const pc=s.pc=new RTCPeerConnection({iceServers:[],iceCandidatePoolSize:0});
    pc.ondatachannel=e=>attach(e.channel);
    pc.onconnectionstatechange=()=>{
      if(['failed','disconnected','closed'].includes(pc.connectionState))close('連線中斷，所有分享已停止。')
    };
    s.expire=setTimeout(()=>close('配對碼已過期，請重新配對。'),240000);
    return pc
   }
   async function encode(pc){
    await waitIce(pc);if(s.done||s.proof)return;
    if(!pc.localDescription||!pc.localDescription.sdp.includes('a=candidate:'))throw Error('這個網路無法提供區域連線。');
    const {type,sdp}=pc.localDescription;
    s.code=pack({type,sdp,slot:s.slot,when:Date.now()});
    s.stage=type==='offer'?'offer':'answer';s.inCode=''
   }
   async function perform(which,input){
    if(s.done||s.busy)return;
    s.msg='';s.busy=true;update();
    try{
     if(which==='offer'){
       s.slot=startId();const pc=create();attach(pc.createDataChannel('bluu-near-1'));
       await pc.setLocalDescription(await pc.createOffer());await encode(pc)
     }else if(which==='answer'){
       const incoming=unpack(input,'offer');s.slot=incoming.slot;
       const pc=create();
       await pc.setRemoteDescription({type:'offer',sdp:incoming.sdp});
       await pc.setLocalDescription(await pc.createAnswer());await encode(pc)
     }else if(which==='finish'&&s.pc?.signalingState==='have-local-offer'){
       const incoming=unpack(input,'answer');
       if(incoming.slot!==s.slot)throw Error('這份回覆屬於另一組配對。');
       s.stage='linking';await s.pc.setRemoteDescription({type:'answer',sdp:incoming.sdp});
       s.inCode=s.code=''
     }
    }catch(e){
      const msg=/[\u4e00-\u9fa5]/.test(e.message)?e.message:'這個網路或裝置無法建立資料連線。';
      if(s.pc&&(which!=='finish'||s.stage==='linking'))close(msg);else s.msg=msg
    }finally{s.busy=false;update()}
   }
   document.addEventListener('visibilitychange',hide);
   addEventListener('pagehide',leave);
   s.timer=setInterval(()=>{
     if(s.done||!(s.share||s.request||s.consent))return;
     if(s.share&&s.share.until<=Date.now())halt();
     if((s.request||s.consent)?.until<=Date.now())unwatch();
     if(s.peerPos&&Date.now()-s.peerPos.at>=75000)s.peerPos=null;
     update()
   },1000);
   return Object.assign(s,{perform,confirm,outgoing,route,location,allow,halt,unwatch,cancelAll,close})
 }


 function ttl(x){return Math.max(0,Math.ceil((x.until-Date.now())/1000))}
 const locationPanel=s=>{
   const deal=s.request||s.consent;
   if(!deal&&!s.share)return h`${row(btn('trOfferPoint','限時分享位置','s sm','pin'),btn('trNearPlan','選幾站給對方','s sm','route'))}`;
   return h`<div class="nearLocation">
   ${s.request?h`<b>家人想分享概略位置</b>
      <p>只接收這次位置，不會回傳你的位置。收到的位置會顯示於本頁，離開時清除。</p>
      ${row(btn('trNearAllow','同意接收','','check'),btn('trNearRefuse','拒絕','s'))}`:''}
   ${s.share?h`<b>${({waiting:'等待對方同意',starting:'等待裝置定位',sharing:'正在分享概略位置'})[s.share.phase]}　${ttl(s.share)} 秒</b>
     ${s.localPos?h`<p>已送出 ${s.localPos.lat}, ${s.localPos.lng}</p>`:''}`:''}
   ${s.consent?h`<b>接收家人位置　${ttl(s.consent)} 秒</b>
    ${s.peerPos?h`<p>${s.peerPos.lat}, ${s.peerPos.lng}　·　${Math.floor((Date.now()-s.peerPos.at)/1000)} 秒前</p><canvas aria-label="家人概略位置圖" id="nearMap"></canvas>`:h`<p>等待定位更新</p>`}`:''}
   ${(s.share||s.consent)?btn('trNearHalt','立即停止位置分享','wide s danger','x'):''}
   </div>`
 };
 function body(s){
  const base=[['建立','點「建立配對」，讓家人掃描第一個代碼。'],['加入','家人先點「加入配對」，掃描第一個代碼後會出現回覆碼。'],['核對','建立者掃描回覆碼。雙方當面核對八位數，確認後才會開放傳輸。']];
  const display=()=>s.code?h`<canvas id="nearQR" class="bkQR" aria-label="本次配對碼"></canvas>
    <details><summary>顯示文字配對碼</summary><p class="bkCode">${s.code}</p>${btn('trNearCopy','複製配對碼','s sm','copy')}</details>`:'';
  const scan=()=>h`${btn('trNearScan','掃描對方的代碼','wide s','scan')}
   ${area('peerCode','或貼上收到的代碼',s.inCode,'只使用身邊家人出示的代碼',6000,2)}`;
  switch(s.stage){
    case 'start':return h`<div class="trPaper"><small>BLUU　/　NEARBY</small><h2>兩本手帳，一起討論</h2><p>在同個可信任網路裡，和身邊的家人交換文字或選定行程。</p></div>
     ${base.map(([n,t],i)=>quiet(h`<b>${n}</b>　${t}`,i===0?'pals':i===1?'scan':'check'))}
     ${quiet('配對碼含本機連線資料，只供當面使用，四分鐘後過期。請勿公開或傳給陌生人。雙方均可結束連線，不會同步整本手帳。','lock')}
     ${row(btn('trNearBegin:offer','建立配對','','plus'),btn('trNearJoin','加入配對','s','scan'))}`;
    case 'join':return h`<h3>掃描家人的配對碼</h3>${scan()}${btn('trNearBegin:answer','建立回覆碼','wide','pals')}`;
    case 'offer':return h`<b>讓家人掃描第一個代碼</b>${display()}<h3>收到回覆碼了嗎？</h3>${scan()}${btn('trNearBegin:finish','連線與核對','wide','pals')}`;
    case 'answer':return h`<b>讓建立者掃描這份回覆碼</b>${display()}${quiet('請等對方連線，再一起核對數字。')}`;
    case 'linking':return quiet('正在嘗試連線。若等候過久，請確認使用同一網路及裝置是否允許本機連線。','pals');
    case 'proof':return h`<section class="nearProof"><h3>兩台裝置數字一致嗎？</h3><strong>${s.proof}</strong>
     <p>請核對家人螢幕上的八位數。不同時請直接結束，重新配對。</p>
     ${s.local?quiet('已核對，正在等待家人。','check'):btn('trNearYes','數字一致，同意連線','wide','check')}</section>`;
    case 'room':return h`<div class="nearRoom"><div class="nearHead">${tag('與家人連線中','pals')}<small>關閉即清除</small></div>
     <div id="nearPins">${locationPanel(s)}</div>
     <p role="status" id="nearInfo">${s.status}</p>
     <div class="nearTexts" id="nearTexts" role="log" aria-live="polite">${log(s)}</div>
     ${area('message','寫給這位家人的訊息',s.draft,'避免傳送醫療、證件和付款資料',1200,2)}
     ${btn('trNearSend','傳送這段文字','wide','stampMail')}</div>`;
    default:return quiet('這次連線已關閉。訊息與位置會從布嚕的連線視窗移除。')
  }
 }
 const log=s=>s.chat.map(x=>h`<article class="${x.mine?'me':''}"><small>${x.mine?'我':'家人'}</small>
   <p>${x.body}</p>
   ${x.stops?btn('trNearRead:'+x.k,'檢查行程','s sm','route'):''}</article>`);
 function map(s){
    const cv=$('#nearMap');if(!cv||!s.peerPos)return;
    const p=s.p;
    const pts=[{n:'家人附近',key:'near',tone:'#1975b9',icon:'家',...s.peerPos}];
    // Only use landmarks already available to this user. No location leaves
    // this device through a third party map search or geocoder.
    const a=p.cities.flatMap(c=>[...A.pins(c),{...c,n:c.name}])
      .filter(x=>A.coord(x.lat,x.lng)&&A.distance(x,s.peerPos)<12)
      .sort((a,b)=>A.distance(a,s.peerPos)-A.distance(b,s.peerPos)).slice(0,3);
    a.forEach((x,i)=>pts.push({...x,tone:'#917d68',key:'v'+i,icon:'·'}));
    J.paintMap(cv,p,{mini:true,width:cv.clientWidth||300,height:195,rows:pts})
 }
 function open(){
   const p=work();if(!p)return;
   if(!able())return toast('需要支援 WebRTC 與安全連線的瀏覽器。可改用手帳的行程檔。');
   const o={title:'家人連線',body:()=>h`${body(o.s)}
     ${o.s.busy?quiet('準備連線中，請稍候…','globe'):''}
     <p class="bkError" role="alert">${o.s.msg}</p>`,
     foot:()=>btn('close',o.s.stage==='start'||o.s.done?'關閉':'結束連線','s wide','x'),
     after:()=>{
       const s=o.s;
       if(s.code&&$('#nearQR'))try{Q.draw($('#nearQR'),s.code)}catch{$('#nearQR').hidden=true}
       const el=$('#modal [name=peerCode]');if(el)el.oninput=()=>{s.inCode=el.value};
       const field=$('#modal [name=message]');if(field)field.oninput=()=>{s.draft=field.value};
       const timeline=$('#nearTexts');if(timeline)timeline.scrollTop=timeline.scrollHeight;
       if(s.stage==='room')map(s)
     },onClose:()=>o.s?.close()};
   let last,top;
   const s=o.s=make(p,s=>{
     if(o!==Sheet.top())return;
     if(s.stage==='room'&&$('#nearPins')){
       const info=$('#nearInfo'),pins=$('#nearPins'),timeline=$('#nearTexts');
       const key=[s.share?.phase,s.request?.id,s.consent?.id,s.peerPos?.at,Math.floor(Date.now()/1000)].join();
       if(top!==key){top=key;pins.innerHTML=val(locationPanel(s));map(s)}
       info.textContent=s.status||'';
       if(last!==s.chat.at(-1)?.k){
         last=s.chat.at(-1)?.k;timeline.innerHTML=val(log(s));timeline.scrollTop=timeline.scrollHeight
       }
       return
     }
     Sheet.refresh()
   });
   Sheet.open(o)
 }
 const live=()=>Sheet.top()?.s;
 J.peerEntry=()=>able()?jump('trNear','pals','和身邊的家人連線','同一網路 · 一對一文字、行程與限時位置'):jump('trRouteShare','download','下載選定行程','可匯入另一本手帳');
 ACTS.trNear=open;
 ACTS.trNearJoin=()=>{const s=live();if(s&&!s.busy){s.stage='join';Sheet.refresh()}};
 ACTS.trNearBegin=k=>{const s=live();s?.perform(k,s?.inCode)};
 ACTS.trNearCopy=()=>{const s=live();if(s?.code)Q.copy(s.code)};
 ACTS.trNearYes=()=>live()?.confirm();
 ACTS.trNearScan=()=>{
   const s=live();if(!s)return;
   Q.scan(code=>{if(s!==live()||s.done)return;s.inCode=code;Sheet.refresh();toast('已填入代碼，請核對後繼續。')},{test:v=>v.startsWith(prefix),label:'掃描家人裝置上的配對碼'})
 };
 ACTS.trNearSend=()=>{
   const t=$('#modal [name=message]');if(live()?.outgoing(t?.value)){t.value='';t.focus()}else toast('請輸入訊息並確認已連線。')
 };
 ACTS.trNearPlan=()=>{
    const s=live(),p=work();if(!p||!s?.ready)return;
    if(!p.stops.length)return toast('這趟旅行還沒有行程。');
    form('選擇要給家人的行程',()=>h`${quiet('只傳送勾選的站點名稱、日期時間、時長、城市、區域、交通和類別。最多 35 站。')}
     <div class="trImportRows">${p.stops.slice().sort(T.compare).map(x=>check('pick',h`<b>${x.n}</b><small>${[x.d,x.t,x.dur+' 分',x.city,x.area,x.ride,x.kind].filter(Boolean).join(' · ')}</small>`,false,x.id))}</div>`,(v,f)=>{
       const ids=new FormData(f).getAll('pick');
       if(!ids.length||ids.length>35)throw Error('請選擇 1 至 35 站。');
       if(!s.route(p.stops.filter(a=>ids.includes(a.id))))throw Error('未能送出，請確認連線或減少項目。');
       Sheet.close()
     },{button:'傳送勾選的行程'})
 };
 ACTS.trNearRead=k=>{
   const s=live(),x=s?.chat.find(a=>a.k===k);if(!x?.stops)return;
   try{const p=work();J.importPreview(p,J.parse(JSON.stringify(x.stops),p))}catch(e){toast(e.message)}
 };
 ACTS.trOfferPoint=()=>{
   const s=live();if(!s?.ready)return;
   if(!navigator.geolocation)return toast('這台裝置不支援定位。');
   form('限時分享概略位置',()=>h`
    ${quiet('僅與當面核對代碼的家人分享。對方同意接收後，才向裝置申請定位。座標只保留三位小數，仍可能透露你的所在位置。','pin')}
    ${select('min','分享上限',[['1','1 分鐘'],['3','3 分鐘'],['5','5 分鐘']],'1')}
    ${quiet('不保存軌跡。切到背景、離線、關閉視窗或到時會停用。對方仍可能截圖或另行記下，確認安全後再繼續。')}
    ${check('consent','我同意將位置提供給這位家人')}`,v=>{
     if(!v.consent)throw Error('尚未同意，本次不會分享。');
     if(!s.ready)throw Error('連線已關閉。');Sheet.close();s.location(+v.min)
    },{button:'邀請對方接收',icon:'pin',protected:true})
 };
 ACTS.trNearAllow=()=>live()?.allow();
 ACTS.trNearRefuse=()=>{live()?.unwatch();Sheet.refresh()};
 ACTS.trNearHalt=()=>live()?.cancelAll();
 J.near={able,make,unpack}
})();

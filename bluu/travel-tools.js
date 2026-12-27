'use strict';
(()=>{
 const A=BluuAtlas,T=BluuTravel,J=BluuJournal,K=BluuKit;
 const {input,num,select,area,check,group,row,attr,quiet,tag,empty,link,form,amount,ensure}=K;
 const {work,go,url,state,sub,action,edit,item,remove,day,span,ticket,views,current,daysBar}=J;

 const common=[
  ['常用',[['trWeather','cloud','天氣空氣'],['trPhraseBook','globe','溝通卡'],['trTranslate','paper','文字翻譯'],['trAllergy','careCase','過敏卡']]],
  ['時間與花費',[['trClock','time','世界時鐘'],['trDates','cal','時差天數'],['trFX','swap','匯率換算'],['trTip','wallet','小費分帳'],['trUnits','tapeMeasure','單位尺寸'],['trPassWorth','transit','交通票價'],['trParking','pass','停車費'],['trRegion','pin','城市小抄']]]
 ];
 const groups=p=>[
  ['旅途中',[['trSafety','careCase','安全卡'],['trWeather','cloud','天氣空氣'],['trNear','pals','家人連線'],['trNearby','pin','附近設施'],
    ['trPhraseBook','cards','溝通卡'],['trTranslate','globe','文字翻譯'],['trAllergy','safePin','過敏卡'],['trWhereStay','lodge','回住宿處']]],
  common[1],
  ['交通和預約',[[url('flight',p),'plane','航班'],[url('hotel',p),'lodge','住宿'],['trKitFile:ride','transit','車票與卡'],['trRouteOut','route','查路線'],
    ['trLocalCity','tripMap','地名圖釘'],['trKitFile:event','pass','活動展覽'],['trKitFile:doc','paper','旅行文件'],['trKitFile:cover','safePin','保險']]],
  ['逛逛小店',[['trDining','pot','美食地圖'],['trKitFile:table','list','候位訂位'],['trGift','pantryBag','伴手禮'],['trKitFile:order','stampMail','海外郵寄'],
    ['trNetwork','globe','網路方案'],['trPilgrim','camera','聖地巡禮'],['trBringHome','check','出門檢查'],['trBins','suitcase','行李位置']]]
 ];
 const render=([n,l])=>h`<section class="trToolSection">${head2(n)}<div class="trGrid">${l.map(([a,i,m])=>h`<button data-a="${a}"><i>${ic(i)}</i>${m}</button>`)}</div></section>`;
 sub('tools','旅行工具箱','apps',p=>h`<div class="trTools">${groups(p).map(render)}</div>
   ${jump('trPlanAsk','paw','詢問布嚕','找行程、費用、行李與下一個地點')}
   ${jump('trGuide','book','製作旅行攻略書')}${quiet('手帳會保存這趟旅行的紀錄。外部連結和即時查詢需要網路。')}`,'工具');
 ACTS.trOpenTools=()=>{
   if(work())return go('tools');
   Sheet.open({title:'布嚕隨身工具',body:()=>h`<div class="trPage">${common.map(render)}
     ${jump('go:travel','suitcase','旅行手帳','開啟一趟旅行，使用行李、交通、預約和預算等工具')}
     ${jump('trCardBook','stampMail','旅行明信片')}</div>`})
 };
 ACTS.trKitFile=k=>{const p=work();state(p).fileCategory=k;go('travelbook',p)};
 ACTS.trWhereStay=()=>{
   const p=work(),rows=p.files.filter(x=>x.type==='hotel'&&!['已退款','取消'].includes(x.status)).sort(T.compare);
   const d=p.start<=today()&&today()<=p.end?today():current(p),now=rows.find(x=>x.d<=d&&(x.end||x.d)>=d);
   if(rows.length===1&&rows[0].address)return ACTS.trAddress(rows[0].id);
   Sheet.open({title:'回住宿處',body:()=>h`${now?quiet(day(d)+' · '+now.n,'lodge'):''}
    ${rows.length?rows.map(x=>jump((x.address?'trAddress:':'trFileEdit:')+x.id,'lodge',x.n,x.address||'補上當地地址')):quiet('先加入住宿地址，方便離線出示。')}
    ${jump('trAddFile:hotel','plus','新增住宿')}`})
 };
 ACTS.trBins=()=>{
   const p=work();Sheet.open({title:'行李位置',body:()=>h`
    ${p.bins.map(x=>h`${jump('trBin:'+x.id,'suitcase',x.n,x.where||'登記位置、照片或遺失資料')}
     <div class="trItemsWrap">${p.pack.filter(y=>y.bin===x.id).map(y=>chip('trPack:'+y.id,y.n+(y.place?' · '+y.place:''),!!y.done))}</div>`)}
    ${btn('trBin','加一只行李箱','s sm','plus')}`})
 };
 const guides=[
  ['隨身物遺失',['在安全的地方確認最後使用地點','向場站或住宿服務台登記，保留回條','如果有付款工具或手機，透過官方管道掛失及保護帳戶','通知可信任的家人或同行者']],
  ['旅行證件遺失',['聯絡當地警方，請對方說明報案和證明文件流程','透過政府官網確認所屬駐外機構和聯絡方式','依館處指示準備補件，向承運業者核對後續安排','如有保險，保留證明和收據並詢問理賠流程']],
  ['醫療協助',['緊急狀況先向當地緊急服務求助','請可信任的人協助，向醫護人員出示已核對的過敏和用藥資料','必要時聯絡保險公司，保留醫療文件和費用證明']]
 ];
 const helpFields=J.helpFields={alarm:'當地緊急電話',trusted:'可信任的聯絡人與電話',mission:'駐外機構與電話',insurer:'保險服務電話',clinic:'醫療協助窗口',where:'約定集合點與備用地址',note:'其他求助資訊'};
 const official=pair=>pair?link(pair[1],pair[0]):'';
 ACTS.trSafety=()=>{
  const p=work();if(!p)return;
  const f=p.safety||{},stay=p.files.filter(x=>x.type==='hotel'&&x.address);
  const refs=new Map([...p.cities.map(c=>A.ref(c,'safe')),A.links.mission,A.links.general,A.links.health].filter(Boolean).map(pair=>[pair[1],pair]));
  Sheet.open({title:'安全與聯絡方式',body:()=>h`
    <div class="trPaper"><small>BLUU　 /　 ${p.name}</small>
    ${Object.keys(helpFields).some(k=>!!f[k])?h`<dl class="trInfo">${Object.entries(helpFields).filter(([k])=>f[k]).map(([k,n])=>h`<dt>${n}</dt><dd>${f[k]}</dd>`)}</dl>`:h`<p>從官方網站核對電話和求助地址，出發前抄到這張離線卡。</p>`}</div>
    ${stay.map(x=>jump('trAddress:'+x.id,'lodge',x.n,x.address))}
    ${[...new Set(p.cities.map(c=>c.cc))].filter(k=>window.BluuClinicWorld.cc.includes(k)).map(k=>jump('hfDest:'+k,'book',window.BluuClinicWorld.names[k]+' · 查詢當地院所','在布嚕醫療聯絡簿離線查閱'))}
    ${jump('hfAid','hfVoice','救護電話與就醫溝通','確認目前所在地，出示當地語言的文字卡')}
    ${jump('go:dossier:card','safePin','開啟我的緊急醫療卡','只在這台裝置開啟，內容不會加入行程或旅行攻略')}
    ${jump('trNear','pals','與家人短暫連線','雙方同意後，可隨時停止')}
    ${head2('需要幫忙時')}
    ${guides.map(([n,steps],i)=>h`<details><summary>${n}</summary>
     ${steps.map((t,k)=>check('step',t,pick(i,k),1,'trSafeTick:'+i+':'+k))}</details>`)}
    ${head2('官方資訊')}${[...refs.values()].map(official)}
    ${quiet('請依目的地和身分確認適用的政府機關。本機可離線開啟，製作攻略書時預設不附安全卡。','safePin')}`,
    foot:()=>btn('trSafetyEdit','編輯安全卡','wide','edit')});
  function pick(i,k){return !!work()?.safeTicks?.includes('t'+i+'-'+k)}
 };
 ACTS.trSafeTick=(on,i,k)=>{
   const key='t'+i+'-'+k;
   action(q=>{const a=q.safeTicks||[];q.safeTicks=on?K.uniq([...a,key]):a.filter(x=>x!==key)})
 };
 ACTS.trSafetyEdit=()=>{
  const p=work(),x=p.safety||{};
  form('編輯安全卡',()=>h`
   ${Object.entries(helpFields).map(([k,n])=>k==='note'?area(k,n,x[k]):input(k,n,x[k]))}
   ${quiet('這裡的文字保存在本機手帳，沒有加密。請勿填入證號、付款資訊或私人病歷。') }`,v=>{
     edit(q=>q.safety=Object.fromEntries(Object.keys(helpFields).map(k=>[k,v[k]?.trim()||''])),{p,all:true,after:ACTS.trSafety,msg:'已更新離線安全卡'})
   })
 };
 const netValue=x=>{
   const cap=Number(x.gb),used=Number(x.spent);
   return [cap>0?'剩 '+K.balance(Math.max(0,cap-used),3)+' / '+cap+' GB':'',cap&&used>cap?'已超過登記流量':'',x.end?(x.end<today()?'已到期':x.end+' 到期'):'',x.cost?T.money(x.cost,work().base):''].filter(Boolean).join('　·　')
 };
 ACTS.trNetwork=()=>{
  const p=work(),list=p.files.filter(x=>x.type==='net');
  Sheet.open({title:'SIM 與網路',body:()=>h`
   ${list.length?list.map(x=>h`${jump('trFile:'+x.id,'globe',x.n,netValue(x)||x.limit||x.guide)}
    ${+x.gb?K.progress(Math.min(+x.spent||0,+x.gb),+x.gb,'已使用流量'):''}
    ${row(btn('trUsed:'+x.id,'更新流量','s sm','edit'),tag(x.country||x.carrier||'網路方案'))}`):quiet('新增電信商、費用、流量及效期，出發前並排比較。資料依你登記的內容顯示。')}
    ${jump('trAddFile:net','plus','新增網路方案')}
    <details><summary>連不上網路？</summary><p>先確認訊號、飛航模式及選用的數據線路，再查看電信商的啟用條件、涵蓋範圍與剩餘流量。變更漫遊設定前請確認可能產生的費用。</p></details>`})
 };
 ACTS.trUsed=id=>{
  const p=work(),x=item(p,'files',id);if(x?.type!=='net')return;
  form('更新流量',()=>h`${group(num('gb','總流量 GB',x.gb||'',{req:true,min:.001,max:100000}),num('spent','已使用 GB',x.spent||0,{req:true,max:1e6}))}
   ${quiet('依電信商顯示的數字登記，這裡不會讀取手機流量。')}`,
   v=>edit(q=>{Object.assign(item(q,'files',id),{gb:+v.gb,spent:+v.spent})},{p,all:true,after:ACTS.trNetwork}))
 };
 ACTS.trGift=()=>{
  const p=work(),list=p.files.filter(x=>x.type==='shop');
  Sheet.open({title:'伴手禮與比價',body:()=>h`
    ${list.length?list.map(x=>{
      const y=p.pack.find(z=>z.gift===x.id);
      return h`${jump('trFile:'+x.id,'pantryBag',x.n,[x.store,x.whoFor,x.model,x.cost?T.money(x.cost,p.base):'',x.compare].filter(Boolean).join(' · '))}
       ${row(btn(y?'trPack:'+y.id:'trGiftPack:'+x.id,y?'查看行李':'放進行李','s sm','suitcase'),btn('trFileCharge:'+x.id,'記費用','s sm','wallet'))}`
    }):quiet('先把想找的伴手禮收進來，記下對象、商店、規格與退換貨資訊。')}
    ${jump('trAddFile:shop','plus','新增購物項目')}${jump('trKitFile:order','stampMail','寄回家與包裹追蹤')}`})
 };
 ACTS.trGiftPack=id=>{
   const p=work(),x=item(p,'files',id);if(x?.type!=='shop'||p.pack.some(a=>a.gift===id))return;
   form('放進行李',()=>h`${input('n','物品名稱',x.n,'text',{req:true})}
    ${group(num('q','數量',1,{req:true,min:1,max:9999,step:1}),num('g','每件重量（g）','',{max:1e6}))}
    ${group(select('bin','行李箱',p.bins.map(x=>[x.id,x.n])),select('who','負責人',J.who(p)))}
    ${input('place','箱內位置') }${area('note','收禮人與備註',x.whoFor)}
    ${check('done','已放進行李')}${quiet('不會自動記帳。')}`,v=>{
      const a={...v,id:uid('i'),n:ensure(v.n),q:+v.q,g:+v.g,kind:'伴手禮',gift:id,back:false,done:!!v.done,keep:true};
      edit(q=>q.pack.push(a),{p,all:true,after:ACTS.trGift,msg:'已加入行李'})
    })
 };
 const dining=p=>{
  const by=new Set();
  return [['files','trFile:',x=>x.type==='table'&&!['取消','已退款'].includes(x.status)],['places','trPlace:',x=>x.kind==='美食'],['stops','trStop:',x=>x.kind==='美食'&&(!x.auto||x.pin)]].flatMap(([k,a,test])=>(p[k]||[]).filter(test).map(x=>({n:x.n,address:x.address||x.area||x.menu,act:a+x.id}))).filter(x=>!by.has(x.n)&&by.add(x.n))
 };
 ACTS.trDining=()=>{
   const p=work(),l=dining(p),m={title:'旅行美食',last:-1,body:()=>h`
    ${l.length>1?btn('trMealRoll','幫我選一家','wide','swap'):''}
    ${l.length?l.map(x=>jump(x.act,'pot',x.n,x.address||'查看收藏')):quiet('把餐廳、夜市小攤記在候位清單或收藏地圖，之後可以隨機選一家。')}
    ${jump('trAddFile:table','plus','候位與預約')}
    ${jump(url('map',p),'tripMap','地圖與美食圖釘')}
    ${jump('trAllergy','careCase','過敏溝通卡')}${jump('trPilgrim','camera','主題店與巡禮紀錄')}`};
   Sheet.open(m)
 };
 ACTS.trMealRoll=()=>{
  const p=work(),a=dining(p);if(!a.length)return;
  const o=Sheet.top(),prev=o.last??-1;
  o.last=prev<0?Math.floor(Math.random()*a.length):(prev+1+Math.floor(Math.random()*Math.max(1,a.length-1)))%a.length;
  const x=a[o.last];Sheet.open({title:'今天去哪裡？',body:()=>h`<div class="trPaper"><small>BLUU　/　FOOD</small><h2>${x.n}</h2>${x.address||''}</div>
    ${quiet('開放情況、座位及過敏原請先聯絡店家。')}`,foot:()=>btn(x.act,'打開紀錄','wide','right')})
 };
 Object.assign(J,{groups,common,dining})
})();

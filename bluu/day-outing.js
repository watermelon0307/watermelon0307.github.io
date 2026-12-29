'use strict';
/* Compute a kit on demand. No automatic geolocation or weather requests.
   The user's packing list, scheduled outfits and actual wear are separate. */
const BluuOuting=window.BluuOuting=(()=>{
 const D=BluuDay,K=BluuKit,A=BluuApps,T=BluuTravel,B=BluuWeather,S=BluuSpace,V=BluuHelp;
 const {form,quiet,input}=K;
 const {all,get,app,assert,words,text,dayName,enabled,history}=D;
 const ok=(d,k)=>!S.privateView()&&enabled(k)&&T.date(d);
 const wordKey=v=>text(v,180).normalize('NFKC').toLowerCase().replace(/\s/g,'');
 const activeTrips=d=>ok(d,'travel')?T.list().filter(p=>!p.archived&&!DB.isDemo('journey',p.id)&&p.start<=d&&d<=p.end):[];
 function forecasts(d){
    if(!ok(d,'h_environment')||Vault.locked('environment'))return [];
    const list=[];
    for(const x of B.snapshot()){
       const city=text(x.city?.name,24),r=x.daily.find(a=>a.d===d);
       if(!city||!r)continue;
       const age=Date.now()-x.at;
       const num=(a,l,h)=>Number.isFinite(a)&&l<=a&&a<=h?a:null;
       const [lo,hi,rain]=[num(r.min,-95,65),num(r.max,-95,65),num(r.rain,0,100)];
       const stale=age>43200000||age<0;
       const known=!stale&&lo!==null&&hi!==null&&lo<=hi;
       const season=known?(hi<16?'冬天':lo>=21?'夏天':'春秋'):'';
       list.push({city,key:B.key(x.city),stale,lo,hi,rain,season,at:x.at,validRain:!stale&&rain!==null,known,
         line:words([lo!==null&&hi!==null&&lo<=hi?Math.round(lo)+' – '+Math.round(hi)+' °C':'',rain!==null?'降雨 '+Math.round(rain)+'%':'']),
         text:stale?'舊預報，請先更新':'已存預報'})
    }
    return list
 }
 function closet(d,wx,season,rotate=0,keep){
    if(!ok(d,'outfits'))return {parts:[],plans:[],missing:[],count:0};
    const plans=all('ensemble').filter(y=>y.d===d).sort((a,b)=>b.updated-a.updated);
    const selected=new Set(plans.flatMap(x=>x.parts));
    const missing=[...selected].map(get).filter(y=>y?.kind==='outfits'&&y.wash!=='乾淨');
    const ready=all('outfits').filter(x=>x.d<=d&&x.wash==='乾淨');
    const choice=['春秋','夏天','冬天','四季'].includes(season)?season:wx?.season||'';
    const options=ready.filter(x=>!choice||choice==='四季'||x.season===choice||x.season==='四季');
    const bins=new Map();
    for(const x of options){
       // One-tap completion never replaces a manually chosen layer.
       const k=x.category;
       if(keep?.has(k)||k==='連身'&&(keep?.has('上衣')||keep?.has('下身'))
          ||(k==='上衣'||k==='下身')&&keep?.has('連身'))continue;
       if(!bins.has(x.category))bins.set(x.category,[]);
       const wears=history(x,'wear');
       bins.get(x.category).push({x,date:wears[0]?.d||'',used:wears.length})
    }
    for(const a of bins.values())a.sort((x,y)=>x.date.localeCompare(y.date)||x.used-y.used||x.x.id.localeCompare(y.x.id));
    const parts=[],take=(k,i=rotate)=>{
       const a=bins.get(k);if(a?.length)parts.push(a[i%a.length].x)
    };
    const full=bins.has('上衣')&&bins.has('下身'),both=full&&bins.has('連身');
    const turn=both?Math.floor(rotate/2):rotate;
    if(bins.has('連身')&&(!full||rotate%2))take('連身',turn);
    else{take('上衣',turn);take('下身',turn)}
    if(choice!=='夏天'&&(season||!wx?.known||wx.lo<19||choice==='冬天'))take('外套');
    take('鞋子');take('包包');take('配件');
    if(!parts.length)take('其他');
    return {parts,plans,missing,count:ready.length,alternatives:both||parts.some(x=>bins.get(x.category).length>1),choice}
 }
 // Local place names never enter the weather request or the AI prompt.
 // Routes accept known numeric groups only. Even a private address stays
 // out of the action string, the history stack and the generated title.
 const kits=[
    ['日常','dy_out',/日常出門|一般外出|日常外出/,'鑰匙、手機、錢包、水杯'],
    ['學校','dy_study',/學校|上學|教室|上課|補習|校園|考場/,'學生證、筆袋、課本、作業、水杯'],
    ['圖書館','dy_journal',/圖書館|借書|還書|自習室/,'借書證、要還的書、筆記本、耳機'],
    ['公司','dy_satchel',/辦公室|公司|上班|出差/,'識別證、電腦、充電器、文件'],
    ['採買','dy_shopping',/超市|市場|採買|買菜|賣場|超商|購物/,'購物袋、採買清單、保冷袋'],
    ['健身房','dy_move',/健身房|體育館|運動中心|球場|瑜伽館/,'運動鞋、毛巾、水杯、換洗衣物'],
    ['公園','dy_forest',/公園|郊遊|踏青|綠地|散步/,'水杯、帽子、防曬用品、手帕'],
    ['野餐','dy_bento',/野餐|露營|野炊/,'野餐墊、餐具、水杯、垃圾袋、保冷袋'],
    ['海邊','dy_sea',/海邊|海岸|海灘|沙灘|海水浴場/,'帽子、防曬用品、毛巾、換洗衣物、防水袋、水杯'],
    ['泳池','dy_goggles',/游泳|泳池|水上樂園/,'泳衣、泳帽、泳鏡、毛巾、防水袋、換洗衣物'],
    ['車站','dy_train',/車站|高鐵|火車|搭車|電車|捷運/,'車票、交通卡、耳機、行動電源、水杯'],
    ['機場','dy_flight',/機場|搭機|搭飛機/,'旅行證件、行程資料、充電線、耳機、行李牌'],
    ['攝影','dy_camera',/攝影|拍照|外拍/,'相機、記憶卡、備用電池、鏡頭布'],
    ['展演','dy_ticket',/演唱會|展覽|博物館|音樂會|劇場|看展|美術館/,'票券、交通卡、行動電源、入場須知'],
    ['旅宿','dy_lodge',/飯店|旅館|旅店|酒店|住宿|過夜|民宿/,'訂房資料、盥洗用品、換洗衣物、充電器、睡衣'],
    ['寄件','dy_post',/寄件|郵局|寄包裹|寄信/,'包裹、收件資料、寄件資料、寄件單']
 ].map(([n,im,re,raw],i)=>({i,n,im,re,items:raw.split('、')}));
 const places=s=>kits.filter(x=>x.re.test(s)).map(x=>x.i);
 const unpack=s=>typeof s==='string'?kits.filter(x=>s.split('.').includes(String(x.i))).map(x=>x.i):[];
 function hints(d){
    if(!ok(d,'agenda'))return [];
    const names=D.onDay(d).filter(x=>x.kind==='agenda'&&!D.done(x,d)).map(x=>x.n+'\n'+x.place);
    return kits.filter(x=>names.some(n=>x.re.test(n))).map(x=>x.i)
 }
 function bag(d,wx,extra=[],where=[]){
    if(!ok(d,'outdoor'))return {lines:[],lists:[],trips:[]};
    const lists=D.onDay(d).filter(x=>x.kind==='outdoor'),trips=activeTrips(d);
    const exist=new Set(lists.flatMap(x=>x.steps.map(wordKey)));
    const map=new Map();
    const add=(word,info,origin)=>{
        const n=text(word,180),key=wordKey(n);if(!key||exist.has(key))return;
        if(!map.has(key))map.set(key,{n,key,info:[],origin});
        const a=map.get(key);
        if(!a.info.includes(info)&&a.info.length<3)a.info.push(info)
    };
    for(const x of BluuHousehold.bring(d))for(const y of D.lines(x.bring))add(y,x.n,'agenda');
    if(wx?.validRain&&wx.rain>=50)add('雨傘','降雨 '+Math.round(wx.rain)+'%','weather');
    for(const trip of trips){
       if(trip.start!==d&&trip.end!==d)continue;
       const comeback=d===trip.end&&trip.start!==trip.end;
       for(const x of trip.pack){
          if(x.who&&x.who!==trip.members[0]?.id||x[comeback?'back':'done'])continue;
          add(x.n,words([comeback?'回程':'行李',trip.name,x.q>1?'× '+x.q:'']),'travel')
       }
    }
    for(const kit of kits)if(where.includes(kit.i))for(const n of kit.items)add(n,kit.n,'place');
    if(enabled('ask'))for(const x of extra)add(x,'AI 補充','idea');
    return {lines:[...map.values()],lists,trips}
 }
 const current=()=>Sheet.top()?.outing?Sheet.top():null;
 const weather=o=>forecasts(o.d).find(x=>x.key===o.city);
 const cover=D.art;
 const fresh=o=>ok(o.d,o.mode);
 function show(o){
    if(!fresh(o))return quiet('生活摘要已隱藏');
    const {d,mode}=o,dress=mode==='outfits',wxs=forecasts(d),wx=wxs.find(x=>x.key===o.city);
    const style=closet(d,wx,o.season,o.rot);
    return h`<div class="outHome">
      <div class="outHead">${icoBtn('outDay:-1','left','前一天')}
       <button data-a="outDate">${ic('cal')}${[today(),T.shift(today(),1)].includes(d)?dayName(d)+' · ':''}${d}</button>
       ${icoBtn('outDay:1','right','後一天')}</div>
      ${enabled('outfits')&&enabled('outdoor')?h`<div class="outMode">
         ${chip('outMode:outdoor','出門物品',!dress)}${chip('outMode:outfits','穿搭提案',dress)}
      </div>`:''}
      ${ok(d,'h_environment')&&!Vault.locked('environment')?h`<button class="outSky" data-a="outWeather">
        ${img(wx?.validRain&&wx.rain>=50?'hf_sunrain':'dy_morning')}
        <span><b>${wx?wx.city+' · '+wx.text:wxs.length?'選擇已存預報':'準備出門了嗎？'}</b>
        <small>${wx?.line||'可選擇城市查看天氣'}</small></span>${ic('right')}</button>`:''}
      ${dress?wardrobe(o,style,wx):carry(o,style,wx)}
    </div>`
 }
 function wardrobe(o,style,wx){
    const {plans,missing,parts,choice}=style;
    return h`${plans.length?h`${head2('已安排的穿搭')}
      <div class="outPreset">${plans.slice(0,5).map(x=>jump('dyView:'+x.id,'shirt',x.n,x.parts.length+' 件'))}</div>
      ${missing.length?h`<div class="outWash">${missing.slice(0,6).map(x=>jump('dyView:'+x.id,'shirt',x.n,x.wash))}</div>`:''}`:''}
       ${head2('從乾淨衣物挑選')}
       <div class="dyTabs">${['','四季','春秋','夏天','冬天'].map((season,i)=>chip('outSeason:'+i,season||'看天氣',o.season===season))}</div>
       ${!o.season?quiet(wx?.known?'依預報搭配'+choice+'衣物':'可手選季節或更新預報'):''}
       ${parts.length?h`<div class="outClothes">${parts.map(x=>h`<button type="button" data-a="dyView:${x.id}">
          <i>${cover(x)}</i><b>${x.n}</b><small>${words([x.color,x.category])}</small>
       </button>`)}</div>${quiet('優先挑選較久沒穿的單品')}`:h`${quiet(style.count?'這個季節沒有合適的衣物':'衣櫃裡還沒有乾淨的衣物')}${btn('dyNew:outfits','放入衣櫃','s wide','plus')}`}
       ${plans.length>5?jump('go:days:outfits','shirt','查看全部穿搭'):''}`
 }
 function carry(o,style,wx){
    const {d,where}=o,{lines,lists,trips}=bag(d,wx,o.ideas,where);
    const rec=where.length?[]:hints(d),places=where.map(i=>kits[i].n);
    const preview=rec.length?'日程建議 · '+rec.slice(0,3).map(i=>kits[i].n).join('、'):'選擇目的地，整理隨身物品';
    o.lines=lines;
    o.selected=new Set(lines.filter(x=>o.selected.has(x.key)).map(x=>x.key));
    const info=style.missing.length?'有 '+style.missing.length+' 件需要整理':style.plans.map(x=>x.n).slice(0,3).join('、');
    return h`${jump('outPlaces','suitcase',places.length?places.slice(0,3).join('、')+(places.length>3?' 等':''):'準備去哪裡？',places.length?'調整目的地':preview)}
      ${d===today()?BluuLiving.shortcuts():''}${lists.length?h`${head2('已經在清單裡')}
       ${lists.slice(0,4).map(x=>jump('dyView:'+x.id+':'+d,'check',x.n,D.done(x,d)?'已完成':BluuAgenda.completedSteps(x,d).length+' / '+x.steps.length))}
       ${lists.length>4?jump('go:days:outdoor','right','查看全部清單'):''}`:''}
      ${lines.length?h`${head2('還可以帶上','outAll',lines.slice(0,o.limit).every(x=>o.selected.has(x.key))?'全不選':'選這一頁')}
        <div class="outChoices">${lines.slice(0,o.limit).map((x,i)=>h`<button data-a="outMark:${i}" aria-pressed="${o.selected.has(x.key)}">
           <span class="outMark">${ic('check')}</span><span>${x.n}<small>${words(x.info)}</small></span></button>`)}</div>
        ${lines.length>o.limit?btn('outMore','再看 20 項','s sm','down'):''}
      `:quiet(lists.length?'目前沒有其他物品':'從行程、行李或預報整理')}
      ${trips.length?h`${head2('旅行行李箱')}
        ${trips.slice(0,3).map(p=>jump(BluuJournal.url('pack',p),'suitcase',p.name,'清單與行李分開勾選'))}`:''}
      ${enabled('outfits')?jump('outMode:outfits','shirt',style.plans.length?'核對穿搭':'搭一套衣服',info):''}
      ${enabled('agenda')?jump('daSchedule:'+d,'cal','查看當日行程'):''}`
 }
 function foot(o){
   if(!fresh(o))return '';
   if(o.mode==='outfits'){
      const a=closet(o.d,weather(o),o.season,o.rot);
      return h`${a.alternatives?btn('outSwap','換一套','wide s','swap'):''}
         ${a.parts.length?btn('outWear','調整穿搭','wide','shirt'):btn('go:days:outfits','我的衣櫃','wide','shirt')}`
   }
   return h`${V.ready()&&enabled('ask')?btn('outIdeas','AI 補充','s fit','spark'):''}
      ${btn('outCreate',o.selected.size?'整理 '+o.selected.size+' 項':'手動新增','wide','plus')}`
 }
 function setDay(o,d){
    if(!T.date(d))return toast('請選擇有效日期');
    const a=forecasts(d);
    o.d=d;o.selected.clear();o.ideas=[];o.where=[];o.limit=20;o.rot=0;
    o.city=a.some(x=>x.key===o.city)?o.city:a.length===1?a[0].key:''
 }
 function open(d,mode='outdoor',route){
    if(!T.date(d))d=today();
    mode=mode==='outfits'?'outfits':'outdoor';
    if(!ok(d,mode))return toast('請開啟應用與生活摘要');
    const o={title:mode==='outdoor'?'出門準備':'搭配衣櫃',mode,outing:true,protected:true,season:'',selected:new Set(),
       body:()=>show(o),foot:()=>foot(o)};
    setDay(o,d);if(mode==='outdoor')o.where=unpack(route);Sheet.open(o)
 }
 ACTS.outPrep=open;
 ACTS.outPlaces=()=>{
    const o=current();
    if(o?.mode!=='outdoor'||!fresh(o))return;
    const rec=hints(o.d),other=kits.map(x=>x.i).filter(i=>!rec.includes(i));
    const tiles=list=>h`<div class="lePlaces">${list.map(i=>h`<label>
       <input type="checkbox" name="kit" value="${i}"${o.where.includes(i)?' checked':''}>
       <span>${img(kits[i].im)}${kits[i].n}${ic('check')}</span></label>`)}</div>`;
    form('準備去哪裡？',()=>h`${rec.length?h`${head2('日程建議')}${tiles(rec)}`:''}
       ${head2(rec.length?'其他地方':'可選多個地點')}${tiles(other)}
       ${quiet('只在本機整理，不使用定位','lock')}`,
       (_v,f)=>{
          assert(o.mode==='outdoor'&&fresh(o),'請重新開啟出門準備');
          o.where=unpack(new FormData(f).getAll('kit').join('.'));
          Sheet.close();Sheet.refresh()
       },{protected:true,button:'整理隨身物品'})
 };
 ACTS.outDate=()=>{
    const o=current();if(!o)return;
    form('準備哪天出門？',()=>input('d','日期',o.d,'date',{req:true}),v=>{
       assert(T.date(v.d));setDay(o,v.d);Sheet.close();Sheet.refresh()
    },{button:'選擇'})
 };
 ACTS.outDay=delta=>{
    const o=current();if(!o||![-1,1].includes(+delta))return;
    setDay(o,T.shift(o.d,+delta));Sheet.refresh()
 };
 ACTS.outMode=k=>{
    const o=current();if(!o||!ok(o.d,k)||!['outfits','outdoor'].includes(k))return;
    o.mode=k;o.title=k==='outdoor'?'出門準備':'搭配衣櫃';Sheet.refresh()
 };
 ACTS.outWeather=()=>{
    const o=current();if(!o||!fresh(o)||!ok(o.d,'h_environment')||Vault.locked('environment'))return;
    const list=forecasts(o.d);
    if(!list.length)return ACTS.trWeather();
    const win={title:'已存的城市',protected:true,weatherFor:o,keys:list.map(x=>x.key),body:()=>h`
      ${list.map((x,i)=>jump('outCity:'+i,x.key===o.city?'check':'sun',x.city,words([x.text,x.line])))}
      ${jump('outCity:-1','globe','不用預報')}
      ${jump('trWeather','globe','查詢其他城市')}`};
    Sheet.open(win)
 };
 ACTS.outCity=i=>{
    const top=Sheet.top(),o=top?.weatherFor;if(!o||!fresh(o))return;
    o.city=top.keys[i]||'';o.rot=0;Sheet.close();Sheet.refresh()
 };
 ACTS.outSwap=()=>{const o=current();if(o){o.rot++;Sheet.refresh()}};
 ACTS.outSeason=i=>{const o=current();if(o){o.season=['','四季','春秋','夏天','冬天'][i]||'';o.rot=0;Sheet.refresh()}};
 ACTS.outWear=()=>{
    const o=current();if(!o||!ok(o.d,'outfits'))return;
    const {parts}=closet(o.d,weather(o),o.season,o.rot);
    if(!parts.length)return;
    D.edit('ensemble','',{d:o.d,parts:parts.map(x=>x.id),n:dayName(o.d)+'的穿搭'},{notice:'穿著紀錄由你另外確認',show:true,closeAll:true})
 };
 const refresh=o=>{
    const y=$('#modal .body')?.scrollTop||0;
    Sheet.refresh();if($('#modal .body'))$('#modal .body').scrollTop=y
 };
 ACTS.outMore=()=>{const o=current();if(o){o.limit+=20;refresh(o)}};
 ACTS.outMark=i=>{
    const o=current(),x=o?.lines?.[i];if(!x||!fresh(o))return;
    if(o.selected.has(x.key))o.selected.delete(x.key);
    else if(o.selected.size<80)o.selected.add(x.key);
    else return toast('最多 80 項');
    refresh(o)
 };
 ACTS.outAll=()=>{
    const o=current();if(!o||!fresh(o))return;
    if(o.lines.slice(0,o.limit).every(x=>o.selected.has(x.key)))o.selected.clear();
    else {for(const x of o.lines.slice(0,o.limit)){if(o.selected.size===80)break;o.selected.add(x.key)}}
    refresh(o)
 };
 ACTS.outCreate=()=>{
    const o=current();if(!o||!ok(o.d,'outdoor'))return;
    const list=bag(o.d,weather(o),o.ideas,o.where).lines.filter(x=>o.selected.has(x.key));
    if(list.length!==o.selected.size){refresh(o);return toast('內容有變化，請重新核對')}
    if(list.map(x=>x.n).join('\n').length>3800)return toast('清單太長，請分開加入');
    D.edit('outdoor','',{d:o.d,n:dayName(o.d)+'出門',steps:list.map(x=>x.n)},
       {notice:'另存清單，不更動原本紀錄',show:true,closeAll:true,ai:list.some(x=>x.origin==='idea')})
 };
 function parse(content){
    const a=V.parse(content).items;
    if(!Array.isArray(a)||a.length<1||a.length>12)throw Error('empty');
    return a.map(s=>{
       if(typeof s!=='string'||!text(s)||s.length>22||/https?:|[:：@<>\\/]|用藥|醫療|服藥|購買|收款|支付|付款|訂購|密碼|轉帳|下單|預約|處方|證號|\d{6,}/.test(s))throw Error('empty');
       return text(s,22)
    })
 }
 ACTS.outIdeas=()=>{
    const o=current();
    const can=()=>o&&ok(o.d,'outdoor')&&enabled('ask');
    if(!can()||!V.ready())return;
    const wx=weather(o),facts=wx&&!wx.stale&&wx.line?wx.line:'';
    V.consent({title:'補充出門物品',limit:360,budget:550,
       prompt:words(['日常短程外出',facts,'可補充哪些隨身物品？'],'\n'),
       before:()=>{if(!can())throw Error('changed')},
       task:' 只回傳 JSON {"items":["物品名稱"]}。依這次輸入列出 1 到 8 個一般隨身物品。每項最多 12 字，不推斷位置、用藥、財務或個人證件，不提供購買連結或操作指令。',
       after:raw=>{
          if(!can())throw Error('changed');
          const a=parse(raw);
          return ()=>{
             if(current()!==o||!can())return;
             o.ideas=a;refresh(o);toast('已更新建議，勾選後再加入')
          }
       }
    })
 };
 return {activeTrips,closet,forecasts,bag,open,parse,places}
})();

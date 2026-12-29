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
 function bag(d,wx,extra=[]){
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
    const {d}=o,{lines,lists,trips}=bag(d,wx,o.ideas);
    o.lines=lines;
    o.selected=new Set(lines.filter(x=>o.selected.has(x.key)).map(x=>x.key));
    const info=style.missing.length?'有 '+style.missing.length+' 件需要整理':style.plans.map(x=>x.n).slice(0,3).join('、');
    return h`${d===today()?BluuLiving.shortcuts():''}${lists.length?h`${head2('已經在清單裡')}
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
    o.d=d;o.selected.clear();o.ideas=[];o.limit=20;o.rot=0;
    o.city=a.some(x=>x.key===o.city)?o.city:a.length===1?a[0].key:''
 }
 function open(d,mode='outdoor'){
    if(!T.date(d))d=today();
    mode=mode==='outfits'?'outfits':'outdoor';
    if(!ok(d,mode))return toast('請開啟應用與生活摘要');
    const o={title:mode==='outdoor'?'出門準備':'搭配衣櫃',mode,outing:true,protected:true,season:'',selected:new Set(),
       body:()=>show(o),foot:()=>foot(o)};
    setDay(o,d);Sheet.open(o)
 }
 ACTS.outPrep=open;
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
    const list=bag(o.d,weather(o),o.ideas).lines.filter(x=>o.selected.has(x.key));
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
 return {activeTrips,closet,forecasts,bag,open,parse}
})();

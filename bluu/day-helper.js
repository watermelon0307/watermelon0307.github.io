'use strict';
/* Only the local interpreter constructs action names. Money, diary and
   agenda previews never travel with a model prompt or write on a match. */
const BluuButler=window.BluuButler=(()=>{
 const K=BluuKit,D=BluuDay,T=BluuTravel,M=BluuMoney,A=BluuApps,H=BluuHome,S=BluuSpace,V=BluuHelp;
 const {enabled,all,app,dayName,assert,text,words}=D;
 const {form,group,area,input,select,check,quiet,tag,row,ensure}=K;
 const emit=(title,line,acts=[],details={},clip='h_think')=>[line,acts.filter(Boolean),clip,{title,...details}];
 const link=(k,label,act)=>enabled(k)&&[label,act||app(k).act];
 const unavailable=(hide=false)=>hide?emit('隱私模式','目前已隱藏生活摘要',[['隱私設定','go:me']]):emit('應用已停用','可在應用中心調整',[['管理應用','dsManage']]);
 const guard=k=>!enabled(k)?unavailable():S.privateView()?unavailable(true):null;
 const view=(x,on='')=>[''+x.n.slice(0,16),'dyView:'+x.id+(on?':'+on:'')];
 const strip=s=>String(s??'').normalize('NFKC').trim().replace(/[。！？!?]+$/g,'').trim();
 const lc=s=>strip(s).toLowerCase().replace(/\s+/g,'');
 const dateOf=(s,base=today())=>{
    const fixed=s.match(/(?:^|[^\d])([12]\d{3})[-年/.](\d{1,2})[-月/.](\d{1,2})日?(?!\d)/);
    if(fixed){const d=fixed[1]+'-'+pad2(+fixed[2])+'-'+pad2(+fixed[3]);return T.date(d)?d:''}
    const wd=s.match(/(下下|這|下|本|上)?(?:星期|週|周|禮拜)([一二三四五六日天])(?!程)/);
    if(wd){
       const day='一二三四五六日'.indexOf(wd[2].replace('天','日')),now=(new Date(base+'T12:00Z').getUTCDay()+6)%7;
       return T.shift(base,day-now+(wd[1]==='上'?-7:wd[1]==='下下'?14:wd[1]==='下'||(!wd[1]&&day<now)?7:0))
    }
    const short=s.match(/(?:^|[^\d])(\d{1,2})[月/](\d{1,2})日?(?!\d)/);
    if(short){
       const suffix='-'+pad2(+short[1])+'-'+pad2(+short[2]),year=+base.slice(0,4);
       const day=(year+Number(year+suffix<base))+suffix;return T.date(day)?day:''
    }
    if(/(?:上|下|本|這)?週末/.test(s)){
       const a=monday(base);return T.shift(a,/上週末/.test(s)?-2:/下週末/.test(s)?12:5)
    }
    if(/大後天/.test(s))return T.shift(base,3);
    if(/後天/.test(s))return T.shift(base,2);
    if(/明[天日早晚晨]/.test(s))return T.shift(base,1);
    if(/昨[天日晚早]/.test(s))return T.shift(base,-1);
    if(/大前天/.test(s))return T.shift(base,-3);
    if(/前天/.test(s))return T.shift(base,-2);
    return base
 };
 // Parse the clock itself, not every number in the sentence. Keep names
 // such as「三年二班」and dates untouched. A range never implies a booking.
 const digits=String.raw`(?:\d{1,2}|[零〇一二兩三四五六七八九十]{1,3})`;
 const parts='早上|上午|中午|下午|晚上|傍晚|凌晨|明早|明晚|今晚|清晨';
 const clockSrc=String.raw`(${parts})?\s*(${digits})\s*(?:[點時](?:\s*(一刻|三刻|半|${digits})\s*分?(?!鐘))?|:\s*(\d{2}))(?!\d)`;
 const timeRE=new RegExp(String.raw`(^|[^\d])((?:${clockSrc}))`);
 const endRE=new RegExp(String.raw`^\s*(?:到|至|~|～|—|–|-)\s*${clockSrc}`);
 function number(s){
   if(!s)return 0;
   if(/^\d+$/.test(s))return Number(s);
   const n=c=>c==='兩'?2:c==='〇'?0:'零一二三四五六七八九'.indexOf(c);
   const parts=s.split('十');
   if(parts.length===2&&parts.every(k=>k.length<=1))return (parts[0]?n(parts[0]):1)*10+(parts[1]?n(parts[1]):0);
   return s.length<=2&&!s.includes('十')?Number([...s].map(n).join('')):NaN
 }
 function minuteOf([period,hour,minute,colon],start=''){
   let h=number(hour),m=colon?Number(colon):({'一刻':15,'三刻':45,'半':30})[minute]??number(minute);
   if(period){
     if(/下午|晚上|傍晚|今晚|明晚/.test(period)&&h<12||period==='中午'&&h>=1&&h<=5)h+=12;
     if(/凌晨|上午/.test(period)&&h===12)h=0
   }else if(start&&h>0&&h<12){
     const a=Number(start.slice(0,2));
     if(a>=12||a>=9&&h<=4&&!colon)h+=12
   }
   const t=pad2(h)+':'+pad2(m);
   return T.time(t)?t:''
 }
 function span(s){
   const a=s.match(timeRE);
   if(!a)return {time:'',end:'',rest:s};
   const time=minuteOf(a.slice(3));
   if(!time)return {time:'',end:'',rest:s};
   const before=s.slice(0,a.index)+a[1],tail=s.slice(a.index+a[0].length),b=tail.match(endRE);
   const end=b?minuteOf(b.slice(1),time):'';
   return {time,end,rest:before+(end?tail.slice(b[0].length):tail),rawEnd:end?b[0]:''}
 }
 const parseTime=s=>span(strip(s)).time;
 // The day drawer accepts a leading date and/or clock only. Never treat
 // numbers in the middle of a title as times. Keep the user's typography.
 const quickDate=/^(?:(?:(?:[12]\d{3}[-/.年]\d{1,2}[-/.月]|\d{1,2}[月/])\d{1,2})(?:[日號]|(?!\d))|(?:下下|上|下|本|這)?(?:星期|週|周|禮拜)[一二三四五六日天]|大?[前後]天|今天|今日|明天|明日|昨天|昨日)/;
 // 一點 2 份便當 names a quantity. Only consume separated numbers
 // when the following 分 makes the minute unambiguous.
 const minuteWord=String.raw`一刻|三刻|半|${digits}(?=\s*分(?!鐘))|(?<!\s)(?:\d{2}|[零〇一二兩三四五六七八九十]{2,3})(?![\d個份本件顆包杯張位人次分])`;
 const quickSource=String.raw`(${parts})?\s*(${digits})\s*(?:[點時](?:\s*(${minuteWord})(?:\s*分(?!鐘))?)?|:\s*(\d{2})(?!\d))`;
 const quickClock=new RegExp(String.raw`^${quickSource}`);
 const quickEnd=new RegExp(String.raw`^\s*(?:到|至|~|～|—|–|-)\s*${quickSource}`);
 function slot(value,selected){
    const original=String(value||'').trim();
    const plain={d:selected,time:'',end:'',n:original};
    if(!original)return plain;
    const line=original.replace(/[０-９：／－．]/g,c=>String.fromCharCode(c.charCodeAt(0)-65248));
    const date=line.match(quickDate)?.[0]||'';
    const when=date||line.match(/^(?:今晚|明早|明晚)/)?.[0]||'';
    const d=when?dateOf(when):selected;
    if(!d)return {...plain,error:'請確認日期'};
    let body=line.slice(date.length).trimStart();
    const m=body.match(quickClock);
    let time='',end='';
    if(m){
       // Ambiguous nouns like 三點水 and 一點心意 are titles.
       const rest=body.slice(m[0].length);
       if(!m[1]&&!m[3]&&!m[4]&&!/^\d/.test(m[2])&&rest&&(!date||/^(水|心意|點)/.test(rest))&&!/^[,，、\s至到~～—–-]/.test(rest))return {...plain,d,n:original.slice(line.length-body.length)};
       time=minuteOf(m.slice(1));
       if(!time)return {...plain,error:'請確認時間'};
       const b=rest.match(quickEnd);
       if(b){
         end=minuteOf(b.slice(1),time);
         if(!end||end<=time)return {...plain,error:'請確認起迄時間'}
       }
       body=rest.slice(b?.[0].length||0).trimStart()
    }
    if(date||time)body=body.replace(/^[,，、]\s*/,'');
    return {d,time,end,n:original.slice(line.length-body.length)}
 }
 function taskDraft(s){
    s=strip(s);
    if(/服藥|吃藥|用藥|藥量|劑量|處方|藥物|訂票|付款|轉帳|匯款|預約掛號/.test(s))return;
    if(/怎麼|如何|什麼|哪些|取消|刪除|改成|忘了|調整|規劃|幾點|旅行|日本行程|吃什麼|嗎$/.test(s))return;
    const clock=span(s);
    if(!/提醒我|請提醒|幫我記得|要記得|幫我安排|(?:新增|安排|記下|建立|加到|記一個|加入|加個).{0,4}(?:日程|課表|行事曆|待辦|家務|任務|清單)|^(?:日程|待辦|家務|課表)[: ]/.test(s)&&
       !(clock.time&&/^(?:新增|安排|建立|加入)/.test(s))&&!(clock.end&&/課|練習|排班|讀書|開會|會議|討論/.test(s)))return;
    let {time,end,rest:n}=clock,d=dateOf(s);
    const remind=/提醒|記得/.test(s);
    const rel=s.match(new RegExp(String.raw`(?:^|[^\d])((${digits})\s*(分鐘|小時|小時半|分)\s*後)`));
    if(rel&&!time&&remind&&d===today()&&!/每|天天|平日|工作日|今天|今日|昨|明天|後天|[週月\/]/.test(s)){
       const shift=number(rel[2])*(rel[3].includes('小時')?60:1)+(rel[3].endsWith('半')?30:0);
       if(shift>0&&shift<=1440){
          const now=new Date(Date.now()+shift*60000);
          d=[now.getFullYear(),pad2(now.getMonth()+1),pad2(now.getDate())].join('-');
          time=pad2(now.getHours())+':'+pad2(now.getMinutes());n=n.replace(rel[1],'')
       }
    }
    const k=/家務|洗衣服|換床單|洗碗|打掃|拖地/.test(s)?'chores':/待辦|清單|任務/.test(s)?'lists':time||/課表|日程|行事曆|排班|安排/.test(s)?'agenda':'lists';
    const repeat=/每[天日]|天天/.test(s)?'day':/每週|每周|每星期|每禮拜/.test(s)?'week':/平日|工作日/.test(s)?'work':'once';
    if(d)n=n.replace(/(?:[12]\d{3}[年/.-])?\d{1,2}[月/.-]\d{1,2}日?|(?:下下|上|下|本|這)?(?:週|周|禮拜|星期)[一二三四五六日天]|(?:今|明|昨)(?:天|日|晚|早|晨)|大?後天|大?前天/g,'');
    n=n.replace(/^(?:布嚕|請|麻煩|幫我|我想|我要|幫忙|提醒我|提醒|要記得|記得|安排|記下|新增|加到|加入|建立|加個|記一個|待辦|清單|任務|日程|課表|行事曆|家務|每天|每日|每|天天|平日|工作日|[：:,，\s])+/,'').trim();
    const category=/課表/.test(s)?'課表':/排班/.test(s)?'排班':remind?'提醒':'日程';
    if(k!=='agenda'&&end){n=words([n,'至 '+end],' ');end=''}
    return {k,values:{n:text(n),d,time,end,category,remind,repeat}}
 }
 const currency=s=>/日[元圓幣]|円|JPY/i.test(s)?'JPY':/美元|美金|USD|US\$/i.test(s)?'USD':/人民幣|CNY|RMB/i.test(s)?'CNY':/港幣|港元|HKD/i.test(s)?'HKD':/韓元|韓圓|KRW|₩/i.test(s)?'KRW':/歐元|EUR|€/i.test(s)?'EUR':'TWD';
 function billDraft(s){
    if(!/記帳|記一筆|花了|花費|支出|收入|賺了|收到了?退款|記下.{1,25}(元|圓)/.test(s)||/多少|幾|查|取消|刪除|不用|這週|上個月|這個月|統計|整理|明天|下週|明日|預算|轉帳|訂閱/.test(s))return;
    const m=s.match(/(?:USD|TWD|JPY|RMB|CNY|EUR|KRW|HKD|NT\$?|US\$|[$₩€]|日[元幣圓]|台幣|臺幣|美金|美元|人民幣|韓元|歐元|港幣)?\s*(\d[\d,]*(?:\.\d+)?)\s*(?:美金|美元|日[圓元幣]|人民幣|韓元|韓圓|台幣|臺幣|歐元|港幣|港元|元|圓|塊錢?|円|USD|TWD|JPY|RMB|CNY|EUR|KRW|HKD)?[。\s]*$/i);
    if(!m||/[-+]\s*$/.test(s.slice(0,m.index)))return;
    const cur=currency(s),flow=/收入|賺了/.test(s)?'收入':/退款/.test(s)?'退款':'支出';
    let amount;
    try{amount=String(M.minor(m[1],cur)/M.factor(cur))}catch{return}
    const n=text(s.slice(0,m.index).replace(/請|幫我|記帳|記一筆|記下|我|記錄|今天|昨天|昨日|花了|花費|支出|收入|賺了|收到了?退款|退款|給|[：:,，]/g,'').trim());
    const category=/早[餐飯]|午[餐飯]|晚[餐飯]|飲料|茶|咖啡|蛋糕|餐廳|麵包/.test(n)?'餐飲':/電車|機票|地鐵|車票|交通|公車/.test(n)?'交通':'日用';
    return {k:'wallet',values:{n,d:dateOf(s),amount,category,flow,cur}}
 }
 const draft=(k,v)=>enabled(k)?emit(D.title(k)+'草稿',words([v.n,dayName(v.d),words([v.time,v.end],' – '),v.amount?words([v.cur,v.amount],' '):''])||'請補充細節',[],{edit:'day',payload:{k,values:v},editLabel:'核對後記錄'}):unavailable();
 function edit(item,data){
   const {k,values}=data;
   if(data.mark){
      if(k!=='progress'||!enabled(k)||S.privateView()||!enabled('ask'))return toast('請先開啟進度與摘要');
      if(data.ref){
         const x=D.get(data.ref);
         if(!x||x.kind!=='progress'||x.updated!==data.stamp)return toast('進度已變更，請再查一次');
         return BluuAgenda.addNote(x.id,values.where,()=>{item.used=true})
      }
      return D.edit(k,'',values,{ai:true,notice:'輸入名稱和接續位置',saved:()=>{item.used=true}})
   }
   if(!['agenda','lists','chores','wallet','outdoor','progress','study','parcels','last'].includes(k)||!enabled(k))return toast('這個應用已停用');
   return D.edit(k,'',values,{ai:true,notice:k==='wallet'?'請核對日期、幣別和金額':'核對名稱、時間及提醒',saved:()=>{item.used=true}})
 }
 function expenses(s){
   const privacy=guard('wallet');if(privacy)return privacy;
   const month=(/上個?月/.test(s)?T.shift(today().slice(0,7)+'-01',-1):today()).slice(0,7);
   const book=/伙食帳|伙食費/.test(s)?'ledger':/旅行帳|旅行費|旅費|旅行支出/.test(s)?'travel':null;
   const cat=M.categories.find(n=>s.includes(n));
   const day=/今天|今日|昨天|昨日/.test(s)?dateOf(s):'';
   if((book||/跨帳本|所有帳本|各帳本/.test(s))&&!/收入|賺/.test(s)){
     if(book&&!enabled(book))return unavailable();
     return emit(book?app(book).n:'跨帳本支出',words([day?dayName(day):month,'核對支出與退款']),[['查看支出','dwOverview:'+(day||month)+(book?':'+book:'')]],{},'h_report')
   }
   const kind=/收入|賺/.test(s)?'income':/退款/.test(s)?'refunds':'expenses';
   const label={income:'收入',expenses:'支出',refunds:'退款'}[kind];
   const rows=M.filtered({month:day?day.slice(0,7):month,filter:label}).filter(x=>(!day||x.d===day)&&(!cat||x.category===cat));
   const stats=M.aggregate(rows).map(b=>[b.cur,M.fmt(b[kind],b.cur)]);
   const name=words([day?dayName(day):month,cat,label]);
   return emit(name,rows.length?rows.length+' 筆 · 按幣別分開計算':'還沒有這段時間的紀錄',[
      ['查看明細','daMoney:'+(day||month)+':'+kind+':'+(cat||'全部')],
      ['記一筆','dyNew:wallet'],
      !cat&&kind!=='income'&&(enabled('ledger')||enabled('travel'))&&['跨帳本','dwOverview:'+(day||month)]
   ],{stats},'h_report')
 }
 ACTS.daMoney=(period,kind,category)=>{
    if(!enabled('wallet')||S.privateView()||!T.date(period)&&!T.date(period+'-01'))return toast('生活摘要已隱藏');
    const filter={income:'收入',expenses:'支出',refunds:'退款'}[kind];if(!filter)return;
    const o={title:period+' · '+filter,protected:true,count:30,body:()=>{
       if(!enabled('wallet')||S.privateView())return quiet('生活摘要已隱藏');
       const list=M.filtered({month:period.slice(0,7),filter}).filter(x=>x.d.startsWith(period)&&(category==='全部'||x.category===category)).sort(D.recent);
       const stats=M.aggregate(list);
       return h`<div class="daMoney">${stats.map(z=>h`<section><strong>${M.money(z[kind],z.cur)}</strong>
         ${[...z.groups.entries()].sort((a,b)=>b[1]-a[1]).map(([n,amount])=>h`<div><span>${n}</span><meter min="0" max="${z.expenses}" value="${amount}"></meter><b>${M.fmt(amount,z.cur)}</b></div>`)}
         </section>`)}</div>
         ${list.slice(0,o.count).map(x=>jump('dyView:'+x.id,'wallet',x.n,words([x.d,x.category,M.moneyOf(x)])))}
         ${list.length>o.count?btn('daNext','再看 30 筆','s wide'):''}
         ${!list.length?quiet('沒有相關紀錄'):''}`
    }};
    Sheet.open(o)
 };
 ACTS.daNext=()=>{const o=Sheet.top();if(o?.count)o.count+=30;Sheet.refresh()};
 function forecast(d=today()){
    if(S.privateView()||!enabled('h_environment')||Vault.locked('environment'))return null;
    const snap=BluuWeather.snapshot().find(x=>x.daily.some(a=>a.d===d));
    const r=snap?.daily.find(a=>a.d===d);if(!r)return null;
    const label=text(snap.city.name,25),old=Date.now()-snap.at>12*3600000;
    return {n:label+' · '+(old?'舊預報':'已存預報'),line:BluuWeather.brief(r),d,old,city:label}
 }
 const entry=(icon,n,hint,act)=>({icon,n,hint,act});
 function bring(d=today()){
    if(S.privateView())return [];
    const a=[];
    const items=BluuHousehold.packing(d);
    if(items.length)a.push(entry('suitcase','行程要帶',items.slice(0,9).join('、')+(items.length>9?'…':''),'daSchedule:'+d));
    if(enabled('outdoor'))for(const x of D.planned(d)){
       if(x.kind!=='outdoor')continue;
       const seen=BluuAgenda.completedSteps(x,d);
       const left=x.steps.filter((s,i)=>!seen.includes(x.stepIds[i]));
       a.push(entry('check',x.n,left.slice(0,7).join('、')+(left.length>7?'…':''),'dyView:'+x.id+':'+d))
    }
    const weather=forecast(d);
    if(weather)a.push(entry('sun',weather.n,weather.line,'trWeather'));
    return a
 }
 const homeSource=k=>({item:'storage',stock:'supplies',date:'expires'})[k];
 function expiring({span=30}={}){
    if(S.privateView())return [];
    const files=[],limit=T.shift(today(),span);
    const add=(d,icon,n,label,act)=>{
       if(!T.date(d)||d>limit)return;
       files.push({...entry(icon,n,words([d,label,H.dueLabel(d)]),act),d,label})
    };
    for(const it of H.dueList(today(),true)){
       if(!enabled(homeSource(it.k))||!T.validId(it.id))continue;
       if(it.k==='stock'){
         const stock=H.get('stock',it.id);
         if((!enabled('vanity')||Vault.locked('skin'))&&stock&&(stock.beauty||stock.cat==='護膚'||BluuSkin.isBeauty(stock)))continue
       }
       add(it.d,'cal',it.n,it.what,'hmView:'+it.k+':'+it.id)
    }
    if(enabled('pantry'))for(const x of fridgeIndex().rows)if(x.exp&&(x.q>0||!measuredStock(x))&&!DB.isDemo('fridge',x.id)&&T.validId(x.id))add(x.exp,'stack',x.n,measuredStock(x)?'食材標示效期':'待核對數量','fitem:'+x.id);
    for(const k of ['subscription','appliances','coupon','returns']){
       if(!enabled(k))continue;
       for(const x of all(k)){
          const d=k==='appliances'?x.warranty:k==='subscription'&&x.repeat!=='once'?M.dueOn(x):x.d;
          if(k!=='appliances'&&D.done(x,d))continue;
          add(d,app(k).icon,x.n,{appliances:'保固期限',coupon:'票券到期',subscription:'訂閱續費',returns:'退換貨期限'}[k],'dyView:'+x.id+(k==='subscription'?':'+d:''))
       }
    }
    return files.sort((a,b)=>a.d.localeCompare(b.d))
 }
 const track=(onlyReady=false)=>{
   if(!enabled('parcels')||S.privateView())return [];
   return all('parcels').filter(x=>!M.complete(x)&&(!onlyReady||x.status==='待取件')).sort(D.dateSort)
       .map(x=>entry('hmBox',x.n,words([x.status,x.d,x.carrier]),'dyView:'+x.id))
 };
 function review(title,read){
    const o={title,protected:true,count:30,body:()=>{
       const a=read();
       return h`${!a.length?quiet('目前沒有要確認的項目'):''}
         ${a.slice(0,o.count).map(x=>jump(x.act,x.icon,x.n,x.hint))}
         ${a.length>o.count?btn('daNext','再看 30 筆','s wide'):''}`
    }};
    Sheet.open(o)
 }
 ACTS.daDue=()=>review('近期到期',expiring);
 ACTS.daSchedule=d=>{if(enabled('agenda')&&T.date(d)){BluuAgenda.set(d);UI.go('days','agenda')}};
 ACTS.daOut=d=>{if(T.date(d))review(dayName(d)+'要帶什麼',()=>bring(d))};
 ACTS.daParcel=()=>review('我的包裹',track);
 const summary=(start=today(),end=today())=>{
   const events=BluuLibrary.read(start,end);
   const cats=new Map();
   for(const x of events){const group=x.pending?'pending':x.g;cats.set(group,(cats.get(group)||0)+1)}
   const labels={pending:'計畫',todo:'日程與清單',home:'居家生活',cash:'消費',life:'手帳',health:'健康',meal:'飲食',trip:'旅行'};
   const totals=[...cats].map(([k,n])=>[labels[k]||'其他',n+' 筆']);
   return {events,totals}
 };
 ACTS.daJournal=()=>{
   if(S.privateView()||!enabled('colors')||!enabled('h_journal')||!enabled('library'))return toast('生活摘要已隱藏');
   const d=today();
   BluuLife.guard(()=>{
      const {events}=summary(d,d);
      // The user chooses each line to copy. No metric or medical text is
      // imported into a diary or shared with another app automatically.
      const entries=events.filter(x=>!x.pending&&x.g!=='health'&&x.g!=='cash'&&x.g!=='trip'&&!x.act.startsWith('lifeItem:')).slice(0,60).reverse();
      const lines=entries.map(x=>words([x.t,x.n],' '));
      form('選擇日記片段',()=>h`${entries.length?entries.map((x,i)=>check('line',lines[i],false,String(i))):quiet('今天就從一句話開始')}
        ${area('own','留給自己的一句話','','',180,2)}`,(v,f)=>{
           if(S.privateView()||!enabled('colors')||!enabled('library')||Vault.locked('journal'))throw Error('請重新開啟');
           const selected=new FormData(f).getAll('line').map(i=>+i);
           const current=summary(d,d).events;
           const notes=selected.map(i=>{const x=entries[i];assert(x&&current.some(m=>!m.pending&&m.act===x.act&&m.n===x.n&&m.t===x.t),'資料已變更，請重新開啟');return lines[i]});
           BluuLife.editColor('',{d,note:words([...notes,clipOwn(v.own)],'\n')})
        },{protected:true,button:'打開日記草稿'})
   })
 };
 const clipOwn=v=>D.clip(v,180);

 // Keep punctuation in the title. A card holds the draft in the current
 // chat only. A match can offer to update an existing progress entry.
 function checkpoint(raw){
    const position=raw.match(/(?:第\s*)?([0-9０-９一二三四五六七八九十百千零〇兩幾?？]+)\s*([集話頁章關課回卷])(?:\s*(?:了|啦|呢|嗎|吧))?$/);
    if(!position||!/(?:看到|追到|讀到|學到|玩到|打到|停在|記住|記下|上次)/.test(raw))return;
    const blocked=guard('progress');if(blocked)return blocked;
    const unit=position[2],num=position[1].normalize('NFKC'),look=/幾|\?/.test(num);
    const prefix=raw.slice(0,position.index);
    // Preserve work names such as 我在、學會玩 and 你看到我.
    const quoted=prefix.match(/[《「『“"]([^》」』”"]+)[》」』”"]/u);
    const title=text(quoted?.[1]||prefix
       .replace(/^(?:布嚕|麻煩|請|幫我|替我|可以|能否|記住|記一下|記得|記下|記錄|我?上次|我?已經|我?剛剛|我?現在|我?剛|查一下|查查|[:：，,\s])+/,'')
       .replace(/^(?:我)(?=看到|讀到|學到|追到|玩到|打到|停在)/,'')
       .replace(/(?:已經|上次|現在|剛剛|剛)?(?:看到|讀到|學到|追到|玩到|打到|停在|的進度(?:是|在|到)?|進度(?:是|在|到)?)[：:,，\s]*$/,'')
       .replace(/[：:,，\s]+$/,''),90);
    const match=title?all('progress').find(x=>lc(x.n)===lc(title)):null;
    const where=look?'':'第'+num+unit;
    if(match&&look)return emit('上次停在',match.where||'還沒有記下位置',[['更新進度','agNote:'+match.id],['查看作品','dyView:'+match.id]]);
    const links=look&&!title?all('progress').slice().sort((a,b)=>b.updated-a.updated).slice(0,3)
        .map(x=>entry('time',x.n,x.where||'填寫進度','agNote:'+x.id)):[];
    const values={n:title,where,d:today()};
    return emit(match?'更新進度':'記住進度',words([title.slice(0,12),where])||'補上名稱和集數就好',
       [link('progress','查看進度')],{links,edit:'day',payload:{k:'progress',mark:true,ref:match?.id,stamp:match?.updated,values},
       editLabel:match?'核對新位置':'填寫進度'})
 }
 // Use the same allowlisted launchers as the Life index. Opening a shortcut
 // still takes a tap and never passes user text as an action or a URL.
 function launcher(s){
    const label=s.replace(/^(?:布嚕|我想|我要|請|幫我|麻煩)*(?:開啟|打開|前往|帶我去|找出)(?:我的)?/,'');
    if(!label||label.length>36)return;
    if(label===s&&!/^(?:(?:nfc|qr)(?:生活)?標籤|快捷標籤|緊急資訊卡|我的範本|清單範本|自訂生活清單|家庭交接|生活資訊解析|物品資料庫|旅行工具箱|文件到期助手|退換貨助手|中斷管理|訂閱管理|空閒時間助手|生活記憶搜尋)$/.test(s))return;
    const results=A.findTools(label);
    if(!results.length)return;
    const chosen=results.find(o=>lc(o.n)===label)||results[0];
    if(chosen.id==='templates')return guard('templates')||emit('清單範本','選一種清單',[
        link('lists','待辦','ltShelf:lists'),link('chores','家務','ltShelf:chores'),link('outdoor','出門','ltShelf:outdoor'),['全部範本','ltAll']]);
    if(chosen.id==='lifeTags')return guard('lifeTags')||emit('快捷標籤','選擇要讀取或製作的標籤',[
        ['製作標籤','hmToolTags'],(BluuLabel.permit('plant')||BluuLabel.permit('room'))&&['植物與房間','leTagList'],
        link('storage','讀取標籤','hmReader')]);
    return emit(chosen.n,A.description(chosen),results.slice(0,4).map(x=>[x.n,x.act]))
 }
 function shortcut(text){
    const s=lc(text);
    if(s.length>48)return '';
    if(/^(?:幫我|請|我|想|打開|繼續|接續|恢復|找|查看|暫放|上次|的)*(?:旅[行遊]|行程)草稿$/.test(s))return 'trResumeHere';
    const one=/^(?:布嚕|請|先|我|幫我|今天|想|只|現在|要|可以|給我|能不能)*(?:一次一件|(?:挑|選|做|看|找|推薦)(?:出)?一件)(?:小事|事情|事|待辦|任務)?(?:來做)?(?:就好)?[吧嗎]?$/.test(s);
    const recap=/今天|回顧|哪些|什麼|哪幾|幾件/.test(s)&&/^(?:我|今天|請|幫我|布嚕|回顧|看看|有|已經|都|剛剛|目前)*(?:做完|做過|完成|做好)(?:了|的|哪些|哪幾|幾件|什麼|事|小事|安排|任務|待辦|呢|嗎)*$/.test(s);
    return one?'dyOne':recap?'dyDone':''
 }
 function intent(raw){
    const q=strip(raw),s=lc(q);
    if(!s)return;
    if(!enabled('ask'))return unavailable();
    const launch=launcher(s);if(launch)return launch;
    // The reply is just a door into the authorized live list. Do not
    // copy titles, task counts, dates or private details into the chat log.
    const quick=shortcut(s);
    if(quick==='trResumeHere'){
      const blocked=guard('travel');if(blocked)return blocked;
      return BluuJournal.hasParkedTrip?.()?emit('旅行草稿','接著填上次的旅行資料。',[['繼續填寫',quick]]):
         emit('旅行草稿','此分頁沒有暫放的旅行。',[link('travel','旅行手帳')])
    }
    if(quick){
      const blocked=guard('agenda');if(blocked)return blocked;
      return quick==='dyOne'?emit('一次一件','從今天的安排裡挑一件。',[['看一件','dyOne'],['全部安排','dyBrief']]):
        emit('今天做過的事','回顧今天勾選的日常事項。',[['看完成項目','dyDone'],['全部安排','dyBrief']])
    }
    if(/^(?:請|幫我|我想|我要|布嚕|麻煩|替我|可以)*(?:(?:安排|規劃|排|整理)(?:一下|好)?(?:這|本|下)(?:週|周|星期|禮拜)(?:的)?(?:生活|作息|日程|日常|家務|休息|待辦)(?:計畫|安排|規劃)?|(?:這|本|下)(?:週|周|星期|禮拜)(?:的)?生活(?:安排|提案|計畫|規劃))(?:好嗎|一下|吧)?$/.test(s)){
       const stop=guard('agenda');if(stop)return stop;
       const from=T.shift(monday(),/下(?:週|周|星期|禮拜)/.test(s)?7:0),plan=BluuWeek.proposal(from);
       const count=plan.days.reduce((n,v)=>n+v.all.length,0),notes=plan.days.reduce((n,v)=>n+v.pending.filter(y=>y.kind==='chores').length,0);
       return emit((from===monday()?'本週':'下週')+'生活安排',plan.items.length?'選擇想留出的時段':'暫時沒有合適的空檔',
         [['核對安排','wkLife:'+from],['一週日曆','wkView:'+from]],
         {stats:[['已排事項',count+' 項'],...(enabled('chores')?[['待辦家務',notes+' 項']]:[]),['建議時段',plan.items.length+' 段']]})
    }
    if(/(?:帳單|賬單|繳費單|對帳單|收費單|明細表).*(?:意思|看不懂|什麼|哪一筆|說什|怎麼看)|(?:讀懂|看懂|解讀|解釋|解析|白話|幫我看|看不懂).{0,12}(?:帳單|賬單|繳費單|收費單|對帳單)/.test(s)){
       const restricted=guard('plain');if(restricted)return restricted;
       return emit('帳單解讀','先遮住帳號與個人資料',[
          link('plain','貼上帳單文字','leBill'),link('plain','讀取圖片或文件','leBillFile'),
          link('dayLens','收據記帳','dyLens:receipt')
       ])
    }
    const mark=checkpoint(String(raw).trim().replace(/[。！？!?]+$/g,'').trim());if(mark)return mark;
    if(/^(?:我|今天|現在|剛剛|有點|好|很|真的|覺得|特別|太|有些|怎麼|突然|有一點|稍微|超)*(?:累|疲倦|疲憊|沒精神|想休息)(?:了|呀|啊|喔|一下|一會|一會兒|想休息|怎麼辦|喔喔)*$/.test(s)){
       const links=[link('relax','自然呼吸'),link('nap','小憩計時'),link('move','今天休息','helpRest')].filter(Boolean);
       return emit('休息一下','找個舒服的位置，先歇一會兒。',links,{},'x_restmode')
    }
    if(/智慧家庭|居家情境|離家檢查|出門前檢查|睡前檢查|家電檢查/.test(s)){
        const lock=guard('appliances');if(lock)return lock;
        const k=/睡前/.test(s)?'睡前':/回家/.test(s)?'回家':/出門|離家/.test(s)?'離家':'';
        const a=all('scenes').filter(x=>!k||k===x.category);
        return emit('居家情境','逐項核對家電與房間',[
          link('appliances','智慧家庭','go:days:scenes'),link('h_environment','室內溫濕度','scSensor')
        ],{links:a.slice(0,4).map(x=>entry('home',x.n,BluuLiving.caption(x),'scRun:'+x.id))})
    }
    if(/家庭餐桌|家庭餐單|備餐分工|(?:分享|匯入|交換|下載).{0,5}餐單/.test(s)){
       const lock=guard('table');if(lock)return lock;
       return emit('家庭餐桌','挑選餐次或安排家務',[link('table','查看餐桌','ftOpen'),link('table','匯入餐單','ftImport')])
    }
    const wk=window.BluuWeek?.query(s);
    if(wk)return emit(wk.name,wk.line,wk.actions,{links:wk.links});
    if(/跨帳本|所有帳本|各帳本|(?:伙食費|旅費).*(?:多少|統計|整理)/.test(s)&&!/記錄|記帳|記一筆/.test(s))return expenses(q);
    if(/(?:這個?月|本月|上個?月|今天|今日|昨天|昨日|查詢|幫我算).*(?:花了|花費|支出|開銷|消費|收入|賺了|退款|花多少)|(?:花了|支出|收入|消費)多少/.test(s)&&!/記一筆|記帳|記錄|幫我記|^記下|支出\d|收入\d/.test(s)){
       if(!billDraft(q))return expenses(q)
    }
    if(/(?:今天|明天|後天|出門|我|幫我).*(?:穿什麼|穿哪套|怎麼穿|穿搭|挑衣服)|^(?:穿搭|挑衣服|穿什麼|怎麼穿)/.test(s)){
       const hidden=guard('outfits');if(hidden)return hidden;
       const d=dateOf(q)||today(),weather=BluuOuting.forecasts(d);
       const a=BluuOuting.closet(d,weather.length===1?weather[0]:null);
       const tips=(a.missing.length?a.missing:a.parts).slice(0,4).map(x=>entry('shirt',x.n,words([x.category,x.wash]),'dyView:'+x.id));
       return emit(dayName(d)+'的穿搭',a.missing.length?'這些衣物需要先整理':tips.length?'從乾淨衣物裡選一套':'先放入可以搭配的衣物',[
          ['穿搭提案','outPrep:'+d+':outfits'],link('outfits','我的衣櫃'),link('outdoor','出門物品','outPrep:'+d)
       ],{links:tips})
    }
    const destinations=/(?:帶什麼|帶哪些|準備什麼|要帶|出門清單|隨身清單|出門檢查)/.test(s)&&enabled('outdoor')?BluuOuting.places(s):[];
    if(destinations.length||/(?:今天|今日|明天|明日|後天|.*出門).*(?:帶什麼|帶哪些|準備什麼|出門準備|要帶|出門清單)|出門要帶|出門檢查|^(?:我|請問|布嚕)*要帶什麼/.test(s)){
       if(S.privateView())return unavailable(true);
       const d=dateOf(q)||today(),links=bring(d),has=BluuHousehold.packing(d).length;
       const weather=BluuOuting.forecasts(d),a=BluuOuting.bag(d,weather.length===1?weather[0]:null,[],destinations);
       const route='outPrep:'+d+(destinations.length?':outdoor:'+destinations.join('.'):'');
       if(a.lines.length)links.unshift(entry('suitcase','出門準備',a.lines.slice(0,5).map(x=>x.n).join('、'),route));
       return emit(dayName(d)+'出門',links.length?'出門前一起核對':'還沒記下要帶的東西',[
          link('outdoor','出門準備',route),has&&link('outdoor','合併成清單','dyBring:'+d),
          link('agenda','看日程','daSchedule:'+d),link('h_environment','查城市天氣','trWeather')
       ],{links:links.slice(0,4)})
    }
    if(/(?:什麼|哪些|什麼東西|快|即將|近期|近|最近|這週|這個?月|需要).*(?:過期|到期|效期|續費|快到期)|到期清單|到期提醒|^快過期/.test(s)){
       if(S.privateView())return unavailable(true);
       const a=expiring();
       return emit('近期到期',a.length?'含已到期及未來 30 天':'近 30 天沒有到期項目',[['全部 '+a.length+' 項','daDue'],link('expires','管理期限'),link('subscription','訂閱')],{links:a.slice(0,4)})
    }
    if(/(?:包裹|快遞|取件|物流).*(?:到了|在哪|有幾|清單|追蹤|沒拿|取件|怎麼|進度|查詢)|(?:有什麼|多少|待取|有沒|我的|查詢|今天).*(?:包裹|快遞|取件|物流)|^包裹$/.test(s)){
       const lock=guard('parcels');if(lock)return lock;
       const only=/待取|沒拿|取件/.test(s),a=track(only);
       return emit(only?'待取件':'包裹進度',a.length?a.length+' 件 · 手動紀錄':'還沒有符合的紀錄',[link('parcels','查看包裹'),link('dayLens','掃描單號','dyLens:parcel')],{links:a.slice(0,4)})
    }
    if(/(?:整理|回顧|總結|看看|記住)(?:一下)?(?:今天|今日)(?:的生活|的紀錄|的日記|生活|日記|紀錄)?$|今日日記|今天的生活回顧|晚間回顧/.test(s)){
       const lock=guard('library');if(lock)return lock;
       const {totals,events}=summary();
       return emit('今日生活',events.length?'共 '+events.length+' 筆生活片段':'想寫點什麼？',[
         link('colors','整理日記草稿','daJournal'),link('library','生活時間軸')
       ],{stats:totals},'h_report')
    }
    if(/(?:繼續|接續|恢復|上次|接著).*(?:作品|專案|學習|功課|東西)/.test(s)){
       if(S.privateView())return unavailable(true);
       const options=['progress','study'].filter(enabled).flatMap(k=>all(k)).filter(x=>!D.done(x)).sort((a,b)=>b.updated-a.updated);
       const links=options.slice(0,3).map(x=>entry('book',x.n,words([x.where,x.next]),'dyView:'+x.id));
       return emit('繼續上次',links.length?'從這裡接著做':'還沒有中斷的進度',[link('resume','所有進度'),link('progress','記住進度','dyNew:progress')],{links})
    }
    if(/(?:冰箱|食材).*(?:整理|辨識|掃描|入庫|拍照)|(?:整理|掃描|拍|辨識|查看).*(?:冰箱|食材)/.test(s)&&!/吃|煮|料理|食譜/.test(s)){
       if(!enabled('pantry'))return unavailable();
       return emit('整理冰箱','先確認食材，再決定是否入庫',[link('dayLens','拍照或貼上','dyLens:fridge'),link('pantry','查看冰箱'),link('pantry','手動新增','fnew')])
    }
    if(/(?:這張|這則|這個|這一份).*(?:公告|通知|單子|文件)|通知.*(?:說什麼|意思)/.test(s)){
       return !enabled('plain')?unavailable():emit('原來','整理重點、日期和待辦',[link('dayLens','照片或文件','dyLens:notice'),link('plain','貼文字'),link('inbox','收件箱')])
    }
    if(/(?:今天|今日|明天|明日|後天|這週|下週).*(?:日程|課表|行事曆|行程|排班|要做什麼|待辦|有什麼事)|我的日程/.test(s)&&!/安排|出遊|旅行|提醒|新增|加入|記下|記得/.test(s)){
       if(S.privateView())return unavailable(true);
       const d=dateOf(q)||today(),rows=D.planned(d),hints=enabled('remind')&&rows.filter(x=>x.remind).length;
       const allRows=D.onDay(d),finished=allRows.length-rows.length;
       const line=rows.length?words([allRows.length+' 項安排',finished?'已完成 '+finished+' 項':'']):finished?'這天的安排都完成了':'這天留有空白';
       const tasks=d===today()&&allRows.filter(x=>['lists','agenda','chores','outdoor'].includes(x.kind));
       const next=tasks&&tasks.some(x=>!D.done(x));
       const glance=tasks?.length&&link('agenda',next?'一次一件':'看完成項目',next?'dyOne':'dyDone');
       return emit(dayName(d)+'的安排',line,[link('agenda','看日曆','daSchedule:'+d),glance,link('agenda','新增日程','dyNew:agenda:'+d),link('lists','待辦清單'),link('remind',hints?hints+' 項提醒':'提醒中心')],
        {links:rows.slice(0,5).map(x=>entry(app(x.kind).icon,x.n,words([x.time,enabled('remind')&&x.remind?'已設提醒':'',x.place]),view(x,d)[1]))})
    }
    if(/^(?:幫我|請|我要|想要|打開|開始)*(?:萬物相機|辨識照片|拍照辨識|拍張收據|掃收據|掃描商品條碼)$/.test(s))return enabled('dayLens')?emit('萬物相機','選擇影像後再辨識',[['開啟相機','dyLens'+(/收據/.test(s)?':receipt':/條碼/.test(s)?':barcode':'')]]):unavailable();
    if(/^(?:請|幫我|我想|我要|布嚕)*(?:建立|新增|設定|編輯|調整|管理|檢查|開啟)?(?:自訂流程|生活流程|生活自動化|自動化流程|補貨之前|出門之前|週末回顧|晚間安靜模式)$/.test(s)){
       const stop=guard('autoLife');if(stop)return stop;
       const action=/補貨/.test(s)?'lpRecipe:shopping':/出門/.test(s)?'lpRecipe:home':/週末/.test(s)?'lpRecipe:weekend':/安靜/.test(s)?'ntPrefs':'lpCreate';
       return emit('生活自動化','選擇時間、條件和內容',[
         [action==='ntPrefs'?'安靜時段':action==='lpCreate'?'新增流程':'試用範本',action],
         ['我的流程','lpMine'],link('autoLife','全部簡報')])
    }
    if(/^(?:早晨簡報|每日簡報|早安簡報|整理本週|每週整理)$/.test(s))return enabled('autoLife')?emit('生活簡報','依目前的本機紀錄整理',[link('autoLife','查看簡報','daRun:'+(/週/.test(s)?'weekly':'morning')),link('autoLife','管理簡報')]):unavailable();
    if(/(?:幫我|我要|請|想要|需要|建立).*生活交接|家務交接|生成交接/.test(s))return enabled('handoff')?emit('生活交接','選擇項目，再編輯交接手冊',[link('handoff','挑選項目','daHandoff'),link('handoff','查看交接')]):unavailable();
    const a=billDraft(q)||taskDraft(q);if(a)return draft(a.k,a.values)
 }
 function pickHandoff(){
   if(S.privateView()||!enabled('handoff'))return toast('請先開啟生活摘要與交接');
   if(Vault.locked('journal'))return BluuLife.guard(pickHandoff);
   const a=['chores','plants','pets','parcels','appliances'].filter(enabled).flatMap(k=>all(k)).filter(x=>x.kind==='parcels'?!M.complete(x):x.kind==='chores'?!D.done(x):true).sort((a,b)=>b.updated-a.updated).slice(0,70);
   if(!a.length)return ACTS.lifeList('handoff');
   form('挑選交接事項',()=>h`${quiet('只帶入勾選的名稱和日期')}
      ${a.map(x=>check('sourceId',words([app(x.kind).short,x.n]),false,x.id))}`,(v,f)=>{
      const ids=new Set(new FormData(f).getAll('sourceId'));
      assert(ids.size,'請勾選要交接的項目');
      assert(enabled('handoff')&&!S.privateView()&&!Vault.locked('journal'),'請重新整理');
      const lines=a.filter(x=>ids.has(x.id)).map(x=>{
         assert(enabled(x.kind)&&D.get(x.id)===x,'資料已變更，請重新確認');
         return words([app(x.kind).short,x.n,x.kind==='parcels'?x.status:x.active||x.kind==='chores'?D.when(x):''])
      });
      const note=lines.join('\n');
      assert(note.length<=1200,'內容太長，請分批交接');
      BluuLife.editPass('',{value:'生活交接',note,book:{group:'其他'}})
   },{protected:true,button:'開啟交接草稿'})
 }
 ACTS.daHandoff=pickHandoff;

 // Each step is a fresh record in the current account. No model-provided
 // identifiers, URLs, payments, confirmations or edits are accepted.
 const tasks={agenda:'日程',lists:'待辦',outdoor:'出門清單',chores:'家務'};
 const taskOpts=()=>Object.entries(tasks).filter(([k])=>enabled(k));
 const safeTask=(x,choices)=>{
    if(!x||typeof x!=='object'||!choices.includes(x.kind)||!text(x.n)||!T.date(x.d)||x.time&&!T.time(x.time))throw Error('empty');
    if(x.end&&(!T.time(x.end)||x.kind!=='agenda'||!T.time(x.time)))throw Error('empty');
    return {kind:x.kind,n:text(x.n,76),d:x.d,time:x.time||'',end:x.end||'',steps:Array.isArray(x.steps)?x.steps.slice(0,18).map(s=>text(s,100)).filter(Boolean):[]}
 };
 // Keep optional end times visible only for calendar items. Show conflicts
 // without exposing a private appointment's title in this form.
 function watchTimes(f,o){
   if(o.watchTimes)return;
   function inspect(){
     const fields=f.elements;
     const list=[...f.querySelectorAll('.daCheck>div')].map((row,i)=>{
       const agenda=fields['k'+i].value==='agenda',end=fields['e'+i];
       end.closest('label').hidden=end.disabled=!agenda;
       return {row,i,agenda,d:fields['d'+i].value,time:fields['t'+i].value,end:end.value,checked:row.querySelector('[name=add]').checked}
     });
     for(const x of list){
       const msg=x.row.querySelector('.agWarn');
       let label='';
       if(x.agenda&&x.end){
         const clash=list.find(y=>x!==y&&y.checked&&y.agenda&&x.d===y.d&&y.time&&y.end&&x.time<y.end&&x.end>y.time);
         if(!x.time||x.time>=x.end)label='請核對開始與結束時間';
         else if(clash)label='和第 '+(clash.i+1)+' 項重疊';
         else if(!S.privateView()&&enabled('agenda')&&BluuAgenda.overlap(x,x.d).length)label='和日曆上的行程重疊'
       }
       msg.textContent=label;msg.hidden=!label
     }
   }
   f.addEventListener('input',e=>{if(e.target.matches('select,[type=time],[type=date],[name=add]'))inspect()});
   f.addEventListener('change',inspect);
   o.watchTimes=true;inspect()
 }
 function compose(proposed,ai=false,slots=null){
    const options=taskOpts().filter(([k])=>!slots||k==='agenda');
    if(!options.length)return toast('請啟用日程或清單');
    const allowed=options.map(x=>x[0]);
    const items=proposed.map(x=>safeTask(x,allowed));
    if(!items.length||items.length>12)throw Error('empty');
    form('核對生活計畫',()=>h`
      ${quiet('只儲存勾選的項目，不會發送通知','lock')}
      <section class="daCheck">${items.map((x,i)=>h`<div>
        ${check('add','加入第 '+(i+1)+' 項',false,String(i))}
        ${input('n'+i,'名稱',x.n,'text',{maxlength:76})}
        ${group(select('k'+i,'應用',options,x.kind),input('d'+i,'預定日期',x.d,'date'))}
        ${group(input('t'+i,'開始時間',x.time,'time'),input('e'+i,'結束時間',x.end,'time'))}
        <p class="agWarn" aria-live="polite" hidden></p>
        ${area('s'+i,'分項或攜帶物品',x.steps.join('\n'),'一行一項',1800,2)}
      </div>`)}</section>`,(v,f)=>{
        const selected=new Set(new FormData(f).getAll('add'));
        assert(selected.size,'請勾選要加入的項目');
        const changes=[],seen=new Set(),related=new Map();
        for(const [i,step]of items.entries()){
           if(!selected.has(String(i)))continue;
           const k=v['k'+i],n=text(v['n'+i],76),d=v['d'+i],time=v['t'+i],steps=v['s'+i].trim();
           assert(allowed.includes(k)&&enabled(k),'這個應用已停用');
           assert(n&&T.date(d)&&(!time||T.time(time)),'請檢查名稱和日期');
           const end=k==='agenda'&&v['e'+i]||'';
           assert(!end||T.time(time)&&T.time(end)&&end>time,'請核對第 '+(i+1)+' 項時間');
           if(slots){
             assert(BluuWeek.enabled()&&k==='agenda'&&T.time(time)&&T.time(end)&&end>time,'請核對開始與結束時間');
             assert(slots.allowed.some(a=>a.d===d&&a.time<=time&&a.end>=end),'時間超出原本的空檔');
             assert(BluuWeek.openings(d,{from:time,to:end,min:1}).some(a=>a.time===time&&a.end===end)&&
                !changes.some(([,a])=>a.d===d&&a.time<end&&time<a.end),'時間重疊，請調整後再試')
           }
           const key=JSON.stringify([k,d,time,n]);
           if(!related.has(k))related.set(k,D.all(k));
           assert(!seen.has(key)&&!related.get(k).some(x=>x.n===n&&x.time===time&&D.occurs(x,d)),'有重複項目，請核對選取');
           seen.add(key);
           const id=uid('dl'),now=Date.now();
           assert(!D.get(id)&&!changes.some(([key])=>key==='lifeEntry/'+id));
           const def=D.types.get(k),extra=k==='agenda'?{category:'日程',end,place:'',bring:steps}:{steps,who:'',place:'',url:''};
           if(k==='agenda')assert(steps.length<=800,'攜帶欄最多 800 字');
           const record={id,kind:k,n,d,time,note:'',photo:'',repeat:'once',until:'',remind:false,created:now,updated:now,
             ...def.read({...extra,d,time},f,{})};
           assert(D.valid('lifeEntry',id,record),'請檢查第 '+(i+1)+' 項');
           changes.push(['lifeEntry/'+id,record])
        }
        assert(changes.length===selected.size);
        assert(DB.commit(changes,{title:'生活計畫',ai,toast:'已加入 '+changes.length+' 項'}),'空間不足，尚未儲存');
        Sheet.closeAll(true);
        if(enabled('agenda')){BluuAgenda.set(changes[0][1].d);UI.go('days','agenda')}
        else UI.go('days',changes[0][1].kind)
      },{protected:true,button:'確認加入',after:watchTimes})
 }
 ACTS.daPlan=(seed='')=>{
   const list=taskOpts();
   if(!list.length)return toast('請先啟用日程或清單');
   const k=list.some(x=>x[0]==='lists')?'lists':list[0][0];
   form('任務規劃',()=>h`${area('lines','想做哪些事？',typeof seed==='string'?seed:'','借圖鑑\n明天下午 3 點去畫室\n週五整理照片',1800,6,true)}
       ${select('kind','預設應用',list,k)}
       ${quiet('一行一項，可填日期和時間') }`,v=>{
         const rows=D.lines(v.lines,13);assert(rows.length&&rows.length<=12,'一次可整理 1 到 12 項');
         const items=rows.map(line=>{
            const x=strip(line),z=taskDraft('提醒我'+x);
            const d=dateOf(x);
            assert(d,'請檢查日期');
            const range=span(x),calendar=v.kind==='agenda';
            const n=z?.values.n||x;
            return {kind:v.kind,n:!calendar&&z?.values.end?words([n,'至 '+range.end],' '):n,d,time:range.time||z?.values.time||'',end:calendar?range.end:''}
         });
         compose(items)
       },{protected:true,button:'整理成清單',extra:()=>V.ready()?btn('daAgent','交給 AI','s sm','spark'):''})
 };
 ACTS.daAgent=b=>planWithAI(b?.form?.elements.lines?.value||'');
 function planWithAI(src='',slots=null){
    if(!enabled('ask'))return toast('布嚕 AI 已停用');
    if(!V.ready())return ACTS.daPlan();
    const allowed=taskOpts().map(x=>x[0]).filter(k=>!slots||k==='agenda');
    if(!allowed.length)return toast('請先啟用日程或清單');
    V.consent({
       title:slots?'依空檔安排':'AI 任務規劃',prompt:src,limit:1800,budget:1800,
       before:value=>{
          if(!enabled('ask')||slots&&!BluuWeek.enabled())throw Error('生活摘要或工具已停用');
          if(slots&&(!value||value.trim()===src.trim()||!value.split('我想安排：').at(-1).trim()))throw Error('請填入想安排的事')
       },
       task:' 依這次文字整理生活分工。僅建議一般日程、行前物品、待辦或家務。今天是 '+today()+'。不安排醫療、藥物、飲食限制、付款、預訂、網址或分享，也不代替確認。只回 JSON {"items":[{"kind":"清單中的英文代號","n":"簡短名稱","d":"YYYY-MM-DD","time":"HH:MM 或空字串","end":"只有日程有明確結束時間才填 HH:MM，其他留空","steps":["子任務，日程則為要帶的物品"]}]}。限 1 到 8 項。不要捏造已預約時間。可用的代號為 '+allowed.map(k=>k+' '+tasks[k]).join('、')+'。outdoor 至少一項物品。只傳送文字，不生成指令。'+(slots?'僅安排使用者指定的空檔內，每項持續 '+slots.duration+' 分鐘。不得重疊或使用空檔外的時間，time 必須填寫 HH:MM。':''),
       after:(raw,value)=>{
         if(!enabled('ask')||slots&&!BluuWeek.enabled())throw Error('changed');
         const a=V.parse(raw).items;
         if(!Array.isArray(a)||!a.length||a.length>8)throw Error('empty');
         const plan=a.map(x=>safeTask(x,allowed.filter(enabled)));
         if(!slots&&plan.some(x=>x.end&&x.time>=x.end))throw Error('empty');
         if(plan.some(x=>/用藥|處方|節食|付款|下單|匯款|轉帳|https?:|javascript:|訂票|吃藥/.test([x.n,...x.steps].join(' '))))throw Error('empty');
         if(slots){
           const chosen=[];
           for(const x of plan){
              const end=T.time(x.time)&&T.hm(T.minutes(x.time)+slots.duration);
              if(!end||!slots.allowed.some(r=>r.d===x.d&&x.time>=r.time&&end<=r.end&&value.includes(r.d+' '+r.time+'–'+r.end))||
                 chosen.some(r=>r.d===x.d&&r.time<end&&r.end>x.time)||
                 !BluuWeek.openings(x.d,{from:x.time,to:end,min:slots.duration}).length)throw Error('busy-slot');
              x.end=end;chosen.push(x)
           }
         }
         return ()=>compose(plan,true,slots)
       }
    })
 };
 ACTS.daThink=()=>{
    if(!V.ready())return ACTS.daPlan();
    V.consent({title:'深入整理',prompt:'',limit:4000,budget:1800,
     task:' 用繁體中文回應使用者輸入的生活需求。分為重點、可行選項和待確認事項。最多 400 字。不宣稱讀過個人資料、上網查詢或進行操作。不要提供診斷或處方。只提供精簡結論，不顯示內部推理。',
     after:value=>()=>{
       Sheet.closeAll(true);
       Ask.say(value.slice(0,1300),[link('later','收進筆記','helpKeep:'+Ask.log.length),['整理成清單','daPlan']].filter(Boolean),{title:'深入整理'});
       Ask.log.at(-1).private=true;
       if(UI.tab==='ask')Ask.draw();else UI.go('ask')
     }})
 };

 // Explicitly submitted public keywords. No history, location, dietary,
 // medical or other context is appended, including on a retry.
 ACTS.daResearch=()=>{
   let active;
   form('網路研究',()=>h`${input('q','公開主題','','search',{maxlength:72,ph:'例如　櫻花、建築、手帳',req:true})}
       ${quiet('查閱中文維基百科，請勿填個資','lock')}
       ${check('send','同意本次送出上方關鍵字')}
       <span role="status" class="daStatus"></span>`,async(v,f,o)=>{
          const q=text(ensure(v.q),72);
          assert(v.send,'請先核對查詢內容');
          assert(!/https?:|@|\d{8,}/i.test(q),'請移除網址和個人資料');
          const url=new URL('https://zh.wikipedia.org/w/api.php');
          const options={origin:'*',action:'query',list:'search',srsearch:q,srprop:'snippet',srlimit:6,format:'json',formatversion:2,variant:'zh-tw'};
          url.search=new URLSearchParams(options);
          const tip=f.querySelector('.daStatus');tip.textContent='正在查詢…';
          const ctl=active=new AbortController();
          let json,timer=setTimeout(()=>ctl.abort(),13000);
          try{
             const resp=await fetch(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:ctl.signal});
             if(!resp.ok)throw Error();
             json=await resp.json()
          }catch{throw Error('查詢未完成，請檢查連線後再試')}
          finally{clearTimeout(timer);active=null;tip.textContent='';f.elements.send.checked=false}
          if(o.closed||Sheet.top()!==o||document.hidden)return;
          const clear=s=>text(s,680).replace(/<[^>]+>/g,'').replace(/&quot;/g,'"').replace(/&amp;/g,'&').replace(/&#39;/g,"'");
          const a=Array.isArray(json?.query?.search)?json.query.search.slice(0,6).filter(x=>x&&Number.isSafeInteger(x.pageid)&&x.pageid>0&&text(x.title)).map(x=>({
             n:clear(x.title),url:'https://zh.wikipedia.org/?curid='+x.pageid,note:clear(x.snippet)
          })):[];
          assert(a.length,'未找到條目，試試其他關鍵字');
          Sheet.open({title:'研究結果',protected:true,web:a,body:()=>h`
           ${quiet('維基百科條目節錄，請開啟來源核對')}
           ${a.map((x,i)=>h`<article class="daSource">${K.link(x.url,x.n)}
            <p>${x.note}</p>${enabled('later')?btn('daWebSave:'+i,'稍後讀','s sm','heart'):''}</article>`)}
           ${K.link('https://creativecommons.org/licenses/by-sa/4.0/','維基百科貢獻者 · CC BY-SA 4.0')}`})
       },{protected:true,button:'查詢公開資料',onClose:()=>active?.abort()})
 };
 ACTS.daWebSave=i=>{
    const x=Sheet.top()?.web?.[i];if(!x||!enabled('later'))return;
    BluuLife.guard(()=>BluuLife.keep('later','',{value:x.n,note:'維基百科',book:{group:'文章',url:x.url}}))
 };
 const speech=()=>window.SpeechRecognition||window.webkitSpeechRecognition;
 const localVoice=()=>!!speech()&&'processLocally'in speech().prototype;
 ACTS.daVoice=()=>{
    const stop=()=>{if(document.hidden||window.BluuShell?.covered)try{o.speech?.abort()}catch{}};
    const o=form('語音助手',()=>h`${area('line','準備交給布嚕的話','','也可以用鍵盤聽寫',400,4,true)}
        ${speech()?h`${localVoice()?quiet('優先在裝置辨識，可檢查語言包'):quiet('語音可能送往瀏覽器的辨識服務','lock')}
          ${localVoice()?'':check('permit','允許本次使用瀏覽器語音服務')}
          ${btn('daListen','開始聽寫','s wide','mic')}<span role="status" class="daStatus"></span>`:
          quiet('此裝置請用鍵盤的麥克風')}
        ${quiet('先核對文字，再交給布嚕')}`,(v,f,o)=>{
           if(o.speech)throw Error('請先結束聽寫');
           const q=ensure(v.line);Sheet.closeAll(true);Ask.run(q)
        },{protected:true,button:'交給布嚕',onClose:o=>{
           try{o.speech?.abort()}catch{}
           document.removeEventListener('visibilitychange',stop);removeEventListener('bluu:covered',stop)
        }});
    document.addEventListener('visibilitychange',stop);addEventListener('bluu:covered',stop)
 };
 ACTS.daListen=el=>{
    const o=Sheet.top(),f=el.form;
    if(!f||!speech()||o?.id!==f.id)return;
    const label=f.querySelector('.daStatus');
    if(o.speech){try{o.speech.stop()}catch{}return}
    if(!localVoice()&&!f.elements.permit?.checked){label.textContent='請確認本次語音使用';return}
    if(f.elements.permit)f.elements.permit.checked=false;
    const Speech=speech(),s=new Speech();
    const active=()=>!o.closed&&o===Sheet.top()&&o.speech===s&&!document.hidden&&!window.BluuShell?.covered;
    const reset=()=>{if(s===o.speech){o.speech=null;el.innerHTML=val(h`${ic('mic')}開始聽寫`)}};
    try{
       s.lang='zh-TW';s.interimResults=false;s.continuous=false;
       if(localVoice())s.processLocally=true;
       s.onresult=e=>{
          if(!active())return;
          const words=Array.from(e.results).map(x=>x[0]?.transcript||'').join('').trim();
          if(words){f.elements.line.value=text(f.elements.line.value+words,400);label.textContent='請核對辨識文字'}
       };
       s.onerror=()=>{if(active())label.textContent='請檢查語音權限或語言包';reset()};
       s.onend=()=>{if(label.textContent==='正在聽寫…')label.textContent='';reset()};
       o.speech=s;s.start();el.textContent='停止聽寫';label.textContent='正在聽寫…'
    }catch{reset();label.textContent='請使用鍵盤聽寫'}
 };
 ACTS.daQuick=()=>{Sheet.closeAll(true);if(UI.tab!=='ask')UI.go('ask');$('#askin')?.focus()};
 const modes=()=>[
   ['ask','快速對話','ask','daQuick'],['ask','語音助手','mic','daVoice'],['dayLens','萬物相機','camera','dyLens'],
   ['find','生活搜尋','search','apGlobal'],['lists','任務規劃','check','daPlan'],['autoLife','自動化','tune','go:rules'],
   ['ask','網路研究','globe','daResearch'],...(V.ready()?[['ask','深度思考','layers','daThink'],['ask','Agent 模式','spark','daAgent']]:[])
 ].filter(([id])=>enabled(id));
 const modeBar=()=>h`<div class="daModes">${modes().map(([,name,icon,a])=>h`<button data-a="${a}">${ic(icon)}<span>${name}</span></button>`)}</div>`;
 const pane=()=>{
   const choices=[
     ['dayLens','dyLens','dy_camera','萬物相機'],
     ['ask','daVoice','hm_headset','語音助手'],
     ['lists','daPlan','dy_tasks','任務規劃'],
     ['tripAI','trAskAI','dy_travel','安排行程'],
     ['find','apGlobal','dy_search','生活搜尋'],
     ['ask','helpTools','dy_more','更多工具']
   ].filter(([id])=>enabled(id)).slice(0,4);
   return h`<section class="daIntro">
      <div><div><strong>今天想做點什麼？</strong>
        <span>${ic(V.ready()?'cloud':'vDevice')}${V.ready()?'可用餘溫 AI，送出前會核對':'使用本機工具'}</span>
      </div></div>
      <nav aria-label="助手模式">
        ${choices.map(([,a,pic,n])=>h`<button data-a="${a}">${img(pic)}<b>${n}</b></button>`)}
      </nav>
   </section>`
 };
 const suggestions=()=>[
    ['agenda','今天有什麼事情'],['agenda','幫我安排這週的生活'],['outdoor','明天要帶什麼'],['wallet','這個月花了多少錢'],['pantry','今天吃什麼'],
    ['free','我現在有 15 分鐘'],['progress','繼續上次的作品'],['library','幫我整理今天'],
    ['memory','上次換床單是什麼時候'],['plain','這個帳單是什麼意思'],['progress','幫我記住看到第幾集'],['nap','我今天好累'],['h_sleep','整理睡眠紀錄'],['h_visit','幫我準備看診資料']
 ].filter(([k])=>enabled(k)).map(x=>x[1]);
 return {dateOf,parseTime,slot,shortcut,billDraft,taskDraft,draft,intent,edit,expenses,forecast,expiring,summary,track,bring,compose,planWithAI,review,modeBar,pane,suggestions}
})();

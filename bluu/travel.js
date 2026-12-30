'use strict';
/* All journeys live under the same BLUU database, with one root and version
   history per trip. Confirming a draft replaces only that root. Nothing in
   this layer books travel, shares a location or creates a health entry. */
const BluuTravel=window.BluuTravel=(()=>{
const A=BluuAtlas;
const str=(v,max=100)=>typeof v==='string'?v.trim().slice(0,max):'';
const split=s=>String(s||'').split(/[、，,;；\n→]+/u).map(x=>x.trim()).filter(Boolean);
const num=(n,a=0,b=1e9)=>Number.isFinite(+n)?Math.min(b,Math.max(a,+n)):a;
const copy=x=>JSON.parse(JSON.stringify(x));
const round=x=>Math.round((x+Number.EPSILON)*100)/100;
// The shared calendar reads many plain YYYY-MM-DD keys. Validate the
// actual Gregorian day without parsing a timezone or allocating Date objects.
const monthDays=[0,31,28,31,30,31,30,31,31,30,31,30,31];
const date=d=>{
 if(typeof d!=='string'||d.length!==10||!/^[12]\d{3}-\d\d-\d\d$/.test(d))return false;
 const m=Number(d.slice(5,7)),n=Number(d.slice(8));
 if(m<1||m>12||n<1)return false;
 if(m!==2||n!==29)return n<=monthDays[m];
 const y=Number(d.slice(0,4));
 return y%4===0&&(y%100!==0||y%400===0)
};
const shift=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const diff=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000);
const days=p=>diff(p.start,p.end)+1;
const dates=p=>Array.from({length:days(p)},(_,i)=>shift(p.start,i));
const time=t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t);
const minutes=t=>time(t)?Number(t.slice(0,2))*60+Number(t.slice(3)):null;
const hm=m=>m<0||m>=1440?'':pad2(Math.floor(m/60))+':'+pad2(Math.floor(m%60));
const validId=x=>typeof x==='string'&&!Object.hasOwn(Object.prototype,x)&&x!=='prototype'&&/^[a-zA-Z0-9_-]{1,52}$/.test(x);
const currencies=['TWD','JPY','USD','CNY','HKD','KRW','EUR','GBP','SGD','THB','AUD','NZD','CAD','MYR','IDR','VND','PHP','CHF','INR','MOP','NOK','SEK','DKK','MXN','BRL','AED','CZK','PLN','TRY','ZAR','ISK'];
const money=(v,c='TWD')=>c+' '+round(Number(v)||0).toLocaleString('zh-TW',{maximumFractionDigits:2});
const expenseTypes=['交通','住宿','餐飲','購物','門票','保險','網路','手續費','其他'];
const paces=['悠閒','經典','深度'];
const transports=['步行','電車','地鐵','公車','鐵路','新幹線','渡輪','自行車','接送','飛機','其他'];
const interests=A.themes;
const kinds=[...interests,'住宿','交通','演唱會','海邊','溫泉','休息','集合','其他'];
const compare=(a,b)=>(a.d||'').localeCompare(b.d||'')||(a.t||'99').localeCompare(b.t||'99');
const cityAt=(p,d)=>{
 const i=num(diff(p.start,d),0,days(p)-1);
 if(p.areas?.[d]!=null)return p.cities[num(p.areas[d],0,p.cities.length-1)]||p.cities[0];
 return p.cities[Math.floor(i*p.cities.length/days(p))]||p.cities[0]
};
const hasPlan=p=>!!p&&validId(p.id)&&p.schema===2&&date(p.start)&&date(p.end)&&days(p)>=1&&days(p)<=730&&
 typeof p.name==='string'&&p.name.length<=100&&currencies.includes(p.base)&&
 ['cities','tags','stops','pack','notes','todo','checks','ledger','files','photos','members','history','bins','wishlist'].every(k=>Array.isArray(p[k]))&&
 p.cities.length>0&&p.cities.every(c=>typeof c?.name==='string')&&p.members.length>0&&p.bins.length>0&&
 ['stops','pack','notes','todo','checks','ledger','files','photos','members','bins','wishlist'].every(k=>p[k].every(x=>x&&validId(x.id)))&&
 p.stops.every(s=>typeof s.n==='string'&&date(s.d)&&(!s.t||time(s.t)));
function root(id){const p=validId(id)&&DB.get('journey',id);return hasPlan(p)?p:null}
// Keep only row offsets between reads. A new table version (including a
// restore or demo switch) requires fresh validation. Drafts never reach it.
let priorVersion,order=[];
function list(){
 const version=DB.version?.('journey'),rows=DB.all('journey');
 if(version==null||version!==priorVersion){
   const keys=[];
   for(let i=0;i<rows.length;i++)if(hasPlan(rows[i]))keys.push(i);
   order=keys.sort((i,j)=>Number(!!rows[i].archived)-Number(!!rows[j].archived)||rows[i].start.localeCompare(rows[j].start));
   priorVersion=version
 }
 return order.map(i=>rows[i])
}
function commit(p,expect=p.rev||0){
 if(!hasPlan(p))return false;
 const rec=DB.m['journey/'+p.id];
 if(DB.outdated?.())return 'conflict';
 if(expect!==null&&(rec?.v?.rev||0)!==expect)return 'conflict';
 const v={...p,rev:Math.max(Date.now(),(rec?.v?.rev||0)+1),changed:Date.now()};
 const ok=Health.save('journey',p.id,v);
 if(ok) p.rev=v.rev;
 return ok
}
const slot=(d,t,n,dur,kind,rest={})=>({id:uid('s'),d,t,n,dur,kind,...rest});
const guide=['行程與交通','機票和住宿','證件與入境','行李打包','旅行須知','旅遊保險','網路與翻譯','離線資料','預算與支付','緊急聯絡'];
const timeline=[
 [60,'確認護照、入境資格及文件辦理時間'],[30,'核對住宿與預約的取消期限'],[14,'確認保險、交通與網路方案'],[7,'核對文件、行李限制和目的地須知'],[3,'查看預報並下載地圖、票券和語言包'],[1,'確認交通異動與明天出門時間'],[0,'證件、票券和隨身包最後確認'],[-1,'檢查房間、寄放行李與回程安排']
];
// The amount is denominated in the trip currency. Keep a stated party
// total intact even when splitting it into cents would leave a remainder.
// Older readers still have the rounded per-person value for display.
const fixedBudget=p=>Number.isFinite(p.totalBudget)&&p.totalBudget>=0&&p.totalBudget<=1e9;
const budgetOf=p=>round(fixedBudget(p)?p.totalBudget:p.per*p.size);
function plan(v){
 if(!date(v.start)||!date(v.end)||days(v)<1||days(v)>730)throw Error('每趟旅行請選 1 至 730 天');
 const cities=(Array.isArray(v.cities)?v.cities:split(v.dest)).map(x=>typeof x==='string'?A.get(x):x).filter(x=>x?.name);
 if(!cities.length)throw Error('先填寫想去的城市。');
 if(cities.length>days(v))throw Error('每天選一個主城市，其他站加到行程');
 if(cities.length>40)throw Error('每本手帳可選 40 個主要城市。');
 if(!date(shift(v.start,-60)))throw Error('出發日期過早。');
 const size=Math.floor(num(v.size||1,1,60)),base=currencies.includes(v.base)?v.base:'TWD';
 const title=cities.map(c=>c.name).join('・');
 const p={id:uid('j'),schema:2,rev:0,created:Date.now(),archived:false,origin:str(v.origin),name:str(v.name,66)||str(title,58)+'小旅行',cities,start:v.start,end:v.end,
   size,per:round(num(v.per)),base,pace:paces.includes(v.pace)?v.pace:'經典',tags:[...new Set((v.tags||[]).filter(t=>interests.includes(t)))],
   ride:transports.includes(v.ride)?v.ride:'電車',must:str(v.must,1500),needs:str(v.needs,360),
   border:['境內','跨境','待核對'].includes(v.border)?v.border:'待核對',climate:str(v.climate)||'依月份參考',areas:{},rates:{},allocation:{},stops:[],pack:[],notes:[],todo:[],checks:[],ledger:[],files:[],photos:[],members:[],history:[],wishlist:[],
   bins:['隨身包','登機箱','托運箱'].map((n,i)=>({id:'b'+i,n,limit:0,empty:0})),mode:v.mode==='manual'?'manual':'local'};
 if(!p.tags.length)p.tags=['自由探索'];
 if(v.totalBudget!=null){
   if(!fixedBudget(v))throw Error('請確認總預算');
   p.totalBudget=round(v.totalBudget);
   p.per=round(p.totalBudget/size)
 }
 p.members=Array.from({length:size},(_,i)=>({id:'m'+i,n:i?'旅伴 '+i:'我'}));
 p.todo=timeline.map(([before,n],i)=>({id:'t'+i,before,d:before===-1?shift(p.end,-1):shift(p.start,-before),n,done:false,auto:true}));
 p.checks=guide.map((n,i)=>({id:'c'+i,n,done:false,auto:true}));
 if(p.mode==='local')p.stops=generate(p);
 const proposed=propose(p);apply(p,proposed);
 return p
}
const interestNote={
 美食:'查附近市場與在地小吃，確認成分和營業日。',購物:'整理想去的店，保留試逛與寄放物品的時間。',
 動漫巡禮:'只去公開場所，請查證場景與拍攝規則',自然風景:'先看天氣和交通，再選合適步道。',
 攝影:'找公開拍攝角度，避開私人空間。',歷史文化:'查一下在地展館與古蹟開放日。',主題樂園:'核對票券、入園時間與集合點。',
 咖啡廳:'挑一間想嘗試的小店，保留排隊時間。',展覽:'查看展覽檔期和入場方式。',自由探索:'留白，按當天精神和天氣決定。'
};
function generate(p,opt={}){
 const pinned=opt.keep||[],extras=(opt.must||split(p.must)).slice(),used=new Set(pinned.map(x=>x.pin||x.n));
 const pace=Math.max(0,paces.indexOf(opt.pace||p.pace)),stops=[];
 // A reviewed landmark is tied to its own city. Reserve its slot even
 // when another language was used. Unrecognised text stays a free stop.
 const bound=new Map(),reserved=new Set(),lastDay=new Map(),allDays=dates(p);
 for(const n of new Set(extras)){
  let place=null;
  for(const c of p.cities){
   const pin=A.matchPin(c,n);if(!pin)continue;
   if(place&&place.pin.id!==pin.id){place=null;break}
   place={city:c.name,pin}
  }
  if(place){bound.set(n,place);reserved.add(place.pin.id)}
 }
 if(bound.size)for(const d of allDays)lastDay.set(cityAt(p,d).name,d);
 let previous='',count=0,prior=null;
 for(const [i,d]of allDays.entries()){
  const c=cityAt(p,d),name=c.name,switched=!!previous&&previous!==name,daysLeft=days(p)-i;
  if(switched)count=0;
  const label=p.tags[(i+(opt.offset||0))%p.tags.length],same=pinned.filter(x=>x.d===d);
  const score=x=>x.interests.reduce((r,k)=>r+(k===label?5:p.tags.includes(k)?2:0),0)+(opt.rain&&/展|購物|茶|館/.test(x.n+x.kind)?4:0);
  const pins=A.pins(c).filter(x=>!used.has(x.id)&&!used.has(x.n)).sort((a,b)=>score(b)-score(a));
  const eligible=n=>!bound.has(n)||bound.get(n).city===name;
  const requested=bound.get(extras.find(eligible))?.pin;
  const area=requested?.area||pins[0]?.area;
  const options=pins.filter(x=>x.area===area&&!reserved.has(x.id)&&!extras.includes(x.n));
  const len=(opt.pace||p.pace)==='深度'?3:pace===0?1:2;
  const sequence=pace===0?['10:00']:pace===1?['09:45','14:15']:['09:30','13:30','16:00'];
  function add(t,n,dur,kind,extra={}){
   const start=minutes(t),end=start+dur;
   if(same.some(x=>time(x.t)&&minutes(x.t)-15<end&&minutes(x.t)+(x.dur||0)+15>start))return false;
   stops.push(slot(d,t,n,dur,kind,{city:name,auto:true,...extra}));return true
  }
  const far=switched&&(prior.cc!==c.cc||(A.distance(prior,c)||0)>650);
  if(switched)add('08:00',previous+' → '+name,far?480:240,'交通',{note:'已預留移動時間，請核對實際班次',ride:p.ride});
  const times=far?[]:switched?(pace===2?['14:00','16:00']:['14:00']):sequence;
  for(let j=0;j<times.length;j++){
   const t=times[j],ride=j?p.ride:'';
   const endHere=lastDay.get(name)===d;
   let pick=endHere?extras.findIndex(n=>bound.get(n)?.city===name):-1;
   if(pick<0&&(j===0||extras.length>=daysLeft))pick=extras.findIndex(eligible);
   if(pick>=0){
    const n=extras[pick],pin=bound.get(n)?.pin;
    if(add(t,n,90,pin?.kind||'自由探索',{ride,keep:true,note:pin?.note||'你指定的停靠點，待核對位置與時間。',...(pin?{area:pin.area,pin:pin.id,lat:pin.lat,lng:pin.lng}:{})})){
     extras.splice(pick,1);if(pin){used.add(pin.id);const ix=options.findIndex(x=>x.id===pin.id);if(ix>=0)options.splice(ix,1)}
    }
    continue
   }
   const pin=options.shift();
   if(pin){
    const {n,kind,id,area,lat,lng,note}=pin;
    if(add(t,n,j?75:100,kind,{area,lat,lng,note,pin:id,ride:j?'步行':ride}))used.add(id)
   }else{
    const cat=j===0?label:j===1?'自由探索':p.tags[(i+1)%p.tags.length];
    add(t,((area&&j)?area:name)+' · '+cat,75,cat,{ride,note:interestNote[cat],flex:true})
   }
  }
  if(!far)add(switched?'12:20':'12:00',area?area+'附近午餐':'找一間在地小店午餐',65,'美食',{flex:true});
  if(pace<2&&!far)add('16:15',count%2?'整理旅途照片':'休息或走走',50,'休息',{flex:true});
  add('18:30',i===days(p)-1&&days(p)>1?'回程前留白':'晚餐與自由時間',75,i===days(p)-1&&days(p)>1?'休息':'美食',{flex:true});
  previous=name;prior=c;count++
 }
 for(const n of extras){
  const match=bound.get(n),day=lastDay.get(match?.city),pin=day&&match.pin;
  stops.push(slot(day||p.end,'',n,60,pin?.kind||'自由探索',{keep:true,auto:true,note:'指定地點，時間待安排。',...(pin?{city:match.city,area:pin.area,pin:pin.id,lat:pin.lat,lng:pin.lng}:{})}))
 }
 return [...pinned,...stops].sort(compare)
}
function prep(p){
 const rows=[...p.checks,...p.pack,...p.notes,...p.todo],n=rows.filter(x=>x.done).length;
 return {n,total:rows.length,pct:rows.length?Math.round(100*n/rows.length):0}
}
const packGroups=['重要文件','電子設備','衣物用品','行程專屬','個人照護','伴手禮','其他'];
const advice=[
 ['coast',/海邊|海水浴場|海岸|沙灘|浮潛|海灘|衝浪|泳池|海濱/,['防曬用品','毛巾','換洗衣物','防水袋'],'海邊活動','出發前核對海況、開放區域和當地安全公告。','weather'],
 ['spring',/溫泉|湯屋/,['換洗衣物','收納濕衣袋'],'溫泉','確認場館使用規定與提供的備品。'],
 ['photo',/攝影|拍照|相機|拍立得/,['相機','記憶卡','相機充電器'],'攝影','確認場地拍攝規定與電池攜帶要求。','bag'],
 ['anime',/動漫|巡禮|周邊商店/,['紀念品收納袋','行動電源'],'作品巡禮','區分官方與推測，尊重居民及私人場所'],
 ['concert',/演唱會|音樂祭|展演|音樂會/,['入場票券','依場館規定的隨身物品'],'展演活動','核對場館、驗票、入場限制與散場交通'],
 ['park',/主題樂園|遊樂園|樂園門票|環球影城|迪士尼/,['入園票券','園區地圖'],'主題樂園','核對入園時段、設施預約與集合地點。'],
 ['shop',/購物|買東西|伴手禮|購買/,['購物袋','收據夾'],'購物','確認退稅、海關規定與行李空間','customs'],
 ['hike',/健行|自然風景|登山|步道|露營/,['合腳步行鞋','防雨外套'],'戶外活動','查步道和天氣，留好折返及休息時間','weather'],
 ['work',/商務|出差|會議/,['工作設備','會議文件'],'商務行程','確認設備轉接、入場與報到時間。'],
 ['pet',/寵物同行|帶寵物|帶狗|帶貓/,['寵物日用品','寵物必要證明'],'寵物同行','確認交通、住宿及當地檢疫要求。','customs'],
 ['access',/無障礙|輪椅|行動不便/,['已確認的輔助用品清單'],'無障礙交通','向場館與業者確認電梯、坡道和預約協助']
];
function climate(p){
 if(p.climate!=='依月份參考')return p.climate;
 const lat=p.cities[0].lat,month=+p.start.slice(5,7);
 if(!Number.isFinite(lat)||Math.abs(lat)<23.5)return '自行確認';
 const m=lat>=0?month:(month+5)%12+1;
 return m<=2||m===12?'偏冷':m<6||m>8?'換季':'偏熱'
}
function propose(p,showAll=false){
 const next={pack:[],notes:[],review:[],todo:[]},seen=new Set(),why=new Set();
 const countries=new Set(p.cities.map(c=>c.cc||c.name)),border=p.border!=='境內'||countries.size>1;
 function add(k,r,ref){
  why.add(k+'/'+ref);if(seen.has(k+'/'+r.n))return;
  seen.add(k+'/'+r.n);
  if(!showAll&&p.declined?.includes(k+'/'+ref))return;
  if(!p[k].some(x=>x.ref===ref||x.n===r.n))next[k].push({id:uid('u'),...r,ref,done:false,auto:true})
 }
 function bag(label,names,kind=3,box=0,q=1){
  for(const n of names)add('pack',{n,why:label,kind:packGroups[kind],q,bin:'b'+box,g:0,back:false,who:'m0'},label+'·'+n)
 }
 function warn(n,body,key='',city=null){
  const topic=city?city.name+' · '+n:n;
  add('notes',{n:topic,body,key,cc:city?.cc||'',city:city?.name||'',reason:n},(city?city.name+'-':'')+n)
 }
 bag('每趟旅行',['身分文件','行程或票券備份','支付工具','緊急聯絡卡'],0);
 bag('每趟旅行',['手機','充電器','充電線'],1);
 bag('每趟旅行',['盥洗用品','個人照護用品','隨身水瓶'],4,1);
 bag('每趟旅行',['換洗衣物'],2,1,Math.max(1,Math.min(7,days(p)-1)));
 bag('過夜',days(p)>1?['睡衣','洗衣袋']:[],2,1);
 if(border){bag('跨境旅行',['護照及必要入境文件','保險聯絡資料'],0);bag('跨境旅行',['相容轉接器'],1,1)}
 if(days(p)>7)bag('長途旅行',['洗衣用品','日常消耗品補充'],4,1);
 const temp=climate(p);
 if(temp==='偏冷')bag('偏冷時備用',['保暖衣物','圍巾','手套'],2,1);
 if(temp==='換季')bag('換季時備用',['薄外套','雨傘'],2,1);
 if(temp==='偏熱')bag('偏熱時備用',['遮陽帽','防曬用品'],4,1);
 warn('交通安排','核對首末班、無障礙路線與轉乘時間','Train',p.cities[0]);
 warn('行李限制','向承運商確認行李、電池和液體限制','bag');
 warn('住宿與預約','確認入住、退房、取消期限及票券。');
 warn('保險與醫療','查旅遊健康資訊，備妥保險和緊急聯絡人','health');
 warn('通訊與離線資料','確認網路效期，離線保存地址、票券和路線');
 warn('回程','核對回程航廈、退房時間、物品與攜帶規定。','customs',p.cities.at(-1));
 const visited=new Set();
 for(const c of p.cities){
  if(visited.has(c.cc||c.name))continue;
  visited.add(c.cc||c.name);
  warn('天氣與衣物','接近出發日再核對天氣、降雨與應變資訊。','weather',c);
  warn('文化與支付','確認當地禮儀、貨幣、支付方式和票券規定。','',c);
  if(border){
   warn('入境與轉機','依護照與轉機地向官方確認簽證及入境文件','visa',c);
   warn('海關申報','核對目的地與轉機地的申報要求及物品限制。','customs',c);
   warn('電壓與插座','核對電器規格和當地供電，另查住宿設備。','plug',c);
   warn('旅行安全','查兩地最新旅遊警示和求助方式','general',c)
  }
 }
 const text=[...p.tags,p.needs,...p.stops.flatMap(x=>[x.n,x.kind]),...p.files.map(x=>x.n)].join(' ');
 for(const [,trigger,items,heading,body,key]of advice)if(trigger.test(text)){
   bag(heading,items);warn(heading,body,key,p.cities[0])
 }
 for(const f of p.files){
  if(f.type==='flight'&&f.d) add('todo',{n:'核對報到時間、航廈與航班 · '+f.n,d:shift(f.d,-1),link:f.id},'flight-'+f.id+'-'+f.d);
  if(f.type==='hotel'&&f.end) add('todo',{n:'退房前清點房內與寄放物品 · '+f.n,d:f.end,link:f.id},'hotel-'+f.id+'-'+f.end)
 }
 for(const k of ['pack','notes','todo'])for(const x of p[k]){
  if(x.auto&&x.ref&&!why.has(k+'/'+x.ref)&&!x.keep&&(showAll||!p.retained?.includes(x.id)))next.review.push({k,id:x.id,n:x.n,reason:'相關行程有變動，保留或自行移除。'});
  if((showAll||!p.retained?.includes(x.id))&&x.ref==='每趟旅行·換洗衣物'&&x.q!==Math.max(1,Math.min(7,days(p)-1))&&!x.keep)next.review.push({k,id:x.id,n:x.n,reason:'天數變更後，再確認衣物件數。'})
 }
 return next
}
function apply(p,s,skip=[]){
 for(const key of ['pack','notes','todo'])for(const row of s[key]||[]){
  const ref=key+'/'+row.ref;p.declined=(p.declined||[]).filter(x=>x!==ref);
  if(skip.includes(row.id))p.declined.push(ref);
  if(!skip.includes(row.id)&&!p[key].some(x=>x.id===row.id||x.ref===row.ref||x.n===row.n))p[key].push(copy(row))
 }
 p.retained=[...new Set([...(p.retained||[]),...(s.review||[]).map(x=>x.id)])].slice(-500);
 return p
}
function update(p,v,move=false){
 const q=plan({...p,...v,mode:'manual'}),old=p.start,by=diff(old,q.start);
 if(p.base!==q.base&&(p.ledger.length||[...p.files,...p.stops].some(x=>+x.cost)||Object.values(p.allocation).some(x=>+x)))throw Error('已有帳目或預算，請保留原幣別');
 if(q.members.length<p.members.length){
  const lost=p.members.slice(q.members.length);
  if(lost.some(m=>[...p.pack,...p.ledger,...p.files,...p.todo,...p.checks,...p.stops,...(p.posts||[]),...(p.ballots||[]),...(p.team||[]),...(p.orders||[])].some(r=>r.who===m.id||r.by===m.id||r.to===m.id||Object.hasOwn(r.split||{},m.id)||r.votes?.includes(m.id)||Object.hasOwn(r.picks||{},m.id))))throw Error('請先交接分工和分帳，再減少旅伴')
 }
 if(q.size<p.size)for(const x of p.notes)if(x.readBy)x.readBy=x.readBy.filter(id=>q.members.some(m=>m.id===id));
 if(q.size!==p.size)p.members=q.members.map((m,i)=>p.members[i]||m);
 for(const k of ['start','end','cities','base','per','ride','size','name','origin','pace','must','tags','needs','border','climate'])p[k]=q[k];
 if(fixedBudget(q))p.totalBudget=q.totalBudget;
 else delete p.totalBudget;
 if(move&&by){
  p.stops=p.stops.map(s=>s.booking||s.file?s:{...s,d:shift(s.d,by)});
  p.areas=Object.fromEntries(Object.entries(p.areas).map(([d,k])=>[shift(d,by),k]))
 }
 for(const t of p.todo)if(t.auto&&Number.isFinite(t.before)){
  const d=t.before===-1?shift(p.end,-1):shift(p.start,-t.before);
  if(d!==t.d){t.done=false;t.d=d}
 }
 // The user's checklist is intentional. Changed dates refresh only
 // date-bound preparation tasks, never verified manual items.
 return p
}
const issues=(p,d)=>{
 const stops=p.stops.filter(x=>x.d===d&&time(x.t)).sort(compare),out=[],moved=row=>row?.ride&&!['步行','其他'].includes(row.ride);
 let prev,lastEnd=-1;
 for(const s of stops){
  const start=minutes(s.t),end=start+(+s.dur||0),name=s.n;
  let msg='';
  if(start<lastEnd)msg='和「'+prev.n+'」重疊';
  else if(prev&&s.kind!=='交通'&&prev.kind!=='交通'&&start-lastEnd<(s.transfer!=null?+s.transfer:moved(s)?15:5))msg='到下一站只留 '+(start-lastEnd)+' 分鐘';
  if(msg)out.push({id:s.id,n:name,msg});
  if(end>1440)out.push({id:s.id,n:name,msg:'跨至次日，請核對下一天的安排'});
  if(time(s.open)&&start<minutes(s.open)||time(s.close)&&end>minutes(s.close))out.push({id:s.id,n:name,msg:'超出自行填寫的開放時段'});
  if(end>lastEnd){prev=s;lastEnd=end}
 }
 for(const b of p.files.filter(f=>f.type==='flight'&&!['已退款','取消'].includes(f.status))){
  if(d===b.d&&time(b.t)&&stops.some(s=>s.file!==b.id&&minutes(s.t)<minutes(b.t)&&minutes(s.t)+(s.dur||0)>minutes(b.t)-+(b.buffer??120)))out.push({id:b.id,n:b.n,msg:'報到預留時間與行程重疊',file:true});
  if((b.end||b.d)===d&&time(b.arrive)&&stops.some(s=>s.file!==b.id&&minutes(s.t)<minutes(b.arrive)+Number(b.exit??45)&&(d!==b.d||minutes(s.t)>=minutes(b.t))))out.push({id:b.id,n:b.n,msg:'抵達前後有其他行程',file:true})
 }
 return out
};
function savePlan(p,n,stops){
 const snap={n,at:Date.now(),stops:p.stops};
 let history=[snap,...p.history].slice(0,10);
 while(history.length&&JSON.stringify(history).length>110000)history.pop();
 p.history=history;p.stops=stops
}
function route(rows){
 const all=rows.filter(x=>A.coord(x.lat,x.lng)),left=new Set(all);
 let here=all[0],out=[];
 while(here){
  out.push(here);left.delete(here);
  here=[...left].sort((a,b)=>A.distance(here,a)-A.distance(here,b))[0]
 }
 return out
}
const stats=p=>{
 const sum=rows=>round(rows.reduce((a,v)=>a+v,0)),budget=budgetOf(p);
 const paid=p.ledger.filter(x=>x.mode!=='exchange'&&x.mode!=='transfer'),spent=sum(paid.map(x=>x.value));
 const planned=sum([...p.stops.filter(x=>!x.viaTicket),...p.files.filter(x=>!['取消','已退款'].includes(x.status))].map(x=>+x.cost||0)),shared={};
 for(const m of p.members)shared[m.id]=0;
 for(const l of paid.filter(x=>x.split)){
  shared[l.by]=round((shared[l.by]||0)+l.value);
  for(const [id,v]of Object.entries(l.split))if(Object.hasOwn(shared,id))shared[id]=round(shared[id]-v)
 }
 for(const l of p.ledger.filter(x=>x.mode==='transfer'&&x.to)){
   shared[l.by]=round(shared[l.by]+l.value);shared[l.to]=round(shared[l.to]-l.value)
 }
 return {budget,spent,planned,left:round(budget-spent),shared,by:expenseTypes.map(k=>sum(paid.filter(x=>x.kind===k).map(x=>x.value)))}
};
function shares(value,weights){
 const cents=Math.round(Math.abs(value)*100),parts=Object.entries(weights).filter(([id,w])=>validId(id)&&+w>0),sum=parts.reduce((u,[,w])=>u+Number(w),0);
 if(!sum||!Number.isFinite(sum))throw Error('至少勾選一位分攤人並填入比例。');
 const out={};let paid=0,total=0;
 for(const [k,w]of parts){
  total+=Number(w);
  const next=Math.round(cents*total/sum);out[k]=Math.sign(value)*(next-paid)/100;paid=next
 }
 return out
}
return {str,num,round,split,copy,days,date,dates,shift,diff,time,minutes,hm,validId,hasPlan,root,list,commit,currencies,money,fixedBudget,budgetOf,expenseTypes,paces,transports,interests,kinds,compare,cityAt,slot,guide,timeline,plan,generate,prep,packGroups,climate,propose,apply,update,issues,savePlan,route,stats,shares}
})();

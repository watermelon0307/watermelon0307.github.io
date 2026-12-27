import { addDays, diffDays, ymd, toDate, startOfWeek } from '../../core/time.mjs';

export const profiles=[
  {id:'leaf',name:'觀葉植物',match:/龜背|蔓綠絨|合果芋|白鶴芋|粗肋草|竹芋|橡皮樹|monstera|philodendron/i,
    light:'明亮散射光，避免突然搬到曝曬處。',care:'先摸表土，再看盆底是否排水。若表土下仍濕潤，先緩一緩。'},
  {id:'vine',name:'藤蔓',match:/黃金葛|常春藤|心葉球蘭|綠蘿|pothos|ivy/i,
    light:'有散射光、能讓枝條攀附或垂掛的位置。',care:'留意葉節與支架，表土略乾再檢查根部濕度。'},
  {id:'succulent',name:'多肉植物',match:/多肉|石蓮|蘆薈|玉樹|十二卷|aloe|echeveria/i,
    light:'循序增加日照並保持通風，極熱時留意曬傷。',care:'先確認介質大致乾透，澆後讓水流出盆底。休眠期依品種調整。'},
  {id:'cactus',name:'仙人掌',match:/仙人掌|仙人球|cactus/i,
    light:'多數喜明亮通風，附生型品種需避開強烈直曬。',care:'先核對品種，盆底別積水，避免只看表土決定。'},
  {id:'fern',name:'蕨類',match:/蕨|鐵線草|fern/i,
    light:'柔和散射光，避開冷氣出風口。',care:'多數偏好均勻微濕、通氣的介質，別讓盆底長時間泡水。'},
  {id:'orchid',name:'蘭花',match:/蝴蝶蘭|石斛蘭|文心蘭|嘉德麗雅蘭|orchid/i,
    light:'明亮通風、沒有強烈直曬的環境。',care:'對照品種檢查根色和介質含水量，樹皮與水苔乾燥的速度不同。'},
  {id:'flower',name:'開花植物',match:/玫瑰|繡球|向日葵|非洲菫|海棠|菊花|薔薇|rose|hydrangea/i,
    light:'依品種的需光量與花期調整，記一下每天日照時數。',care:'盛花期留意介質乾燥的速度，檢查新芽與花苞，勿讓盆底積水。'},
  {id:'tree',name:'木本盆栽',match:/榕樹|發財樹|松樹|楓樹|盆景|盆栽樹|bonsai/i,
    light:'確認品種適合的日照量，換位置時逐步適應。',care:'檢查根團內部濕度、枝葉與盆底排水，換盆時記下使用的介質。'},
  {id:'other',name:'其他植物',match:/$^/,
    light:'先確認植物種類，記錄擺放位置、日照與通風狀況。',care:'觀察葉片與介質含水量再決定是否澆水，照護間隔依環境調整。'}
];
export const types=profiles.map(x=>({v:x.id,label:x.name}));
export function profile(id){return profiles.find(x=>x.id===id)||profiles.at(-1);}
export function suggest(name){return profiles.find(x=>x.match.test(name||''))?.id||'other';}
export const actions=[
  {id:'water',name:'澆水',icon:'drop'},
  {id:'feed',name:'施肥',icon:'flask'},
  {id:'repot',name:'換盆',icon:'plant'},
  {id:'check',name:'檢查土壤',icon:'leaf'},
  {id:'observe',name:'生長觀察',icon:'sprout'},
  {id:'trim',name:'修剪',icon:'scissors'},
  {id:'sensor',name:'感測紀錄',icon:'thermometer'}
];
export const act=id=>actions.find(x=>x.id===id);
export const soilOptions=['未檢查','偏乾','微濕','濕潤','積水'];
export const lightOptions=['尚未確認','明亮散射光','上午直射','午後直射','全日照','半日照','偏暗','植物燈'];
export const clean=(value,len)=>String(value??'').trim().slice(0,len);
function decimal(raw,min,max,label,integer=false){
  if(raw==null||String(raw).trim()==='')return null;
  const n=Number(raw);
  if(!Number.isFinite(n)||n<min||n>max||integer&&!Number.isInteger(n))throw Error(label+'請填 '+min+' 到 '+max+(integer?' 的整數':''));
  return n;
}
export function validDay(d){return /^\d{4}-\d\d-\d\d$/.test(d)&&d>='1000-01-01'&&!!toDate(d)&&ymd(toDate(d))===d;}
function date(value,T){
  if(!validDay(value)||value>T)throw Error('請選今天或更早的日期。');
  return value;
}
function checkParent(id,parentId,plants) {
  const seen=new Set([id]);
  for(let p=parentId;p;){
    if(seen.has(p))throw Error('母株與子株不能互相指向對方。');
    seen.add(p);
    const o=plants.find(x=>x.id===p);
    if(!o&&p===parentId)throw Error('找不到這盆母株。');
    p=o?.parentId;
  }
}
export function plantFields(input,T,plants=[],id=null){
  const title=clean(input.title,60),species=clean(input.species,90);
  if(!title)throw Error('請幫植物取個名字。');
  const parentId=input.parentId||null;
  checkParent(id,parentId,plants);
  const type=input.type||suggest(species||title);
  const interval=decimal(input.interval,1,365,'檢查間隔',true);
  const remind=!!input.remind;
  const time=input.time||'09:00';
  if(remind&&!interval)throw Error('開啟提醒前請先設定檢查間隔。');
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw Error('請填寫有效的提醒時間。');
  return {title,species,type:profile(type).id,parentId,location:clean(input.location,90),note:clean(input.note,2400),
    since:date(input.since||T,T),ageMonths:decimal(input.ageMonths,0,12000,'入手時的月齡',true),
    light:lightOptions.includes(input.light)?input.light:lightOptions[0],
    interval,time,remind,moistureLimit:decimal(input.moistureLimit,0,100,'土壤濕度門檻'),
    cover:input.cover||null,links:parentId?[{to:parentId,rel:'母株'}]:[]};
}
export function logFields(raw,plant,T){
  const action=act(raw.action);
  if(!action)throw Error('請選擇照護項目。');
  const d=date(raw.date||T,T);
  if(plant.since&&d<plant.since)throw Error('紀錄日期早於入手日期，請先調整植物檔案。');
  const moisture=decimal(raw.moisture,0,100,'土壤濕度'), temperature=decimal(raw.temperature,-80,80,'溫度'),humidity=decimal(raw.humidity,0,100,'空氣濕度');
  if(action.id==='sensor'&&moisture==null&&temperature==null&&humidity==null)throw Error('至少填一個讀值。');
  const note=clean(raw.note,2400),cover=raw.cover||null,height=decimal(raw.height,0,20000,'高度');
  if(action.id==='observe'&&!note&&!cover&&height==null&&moisture==null&&temperature==null&&humidity==null)throw Error('請記下觀察、量測或照片。');
  return {title:action.name+' · '+plant.title,plantId:plant.id,action:action.id,date:d,cover,note,height,moisture,temperature,humidity,
    soil:soilOptions.includes(raw.soil)?raw.soil:soilOptions[0],pot:action.id==='repot'?clean(raw.pot,80):'',
    medium:action.id==='repot'?clean(raw.medium,100):'',feed:action.id==='feed'?clean(raw.feed,100):'',
    links:[{to:plant.id,rel:'植物'}]};
}
export const byDay=(a,b)=>b.date.localeCompare(a.date)||String(b.createdAt||b.id).localeCompare(String(a.createdAt||a.id))||String(b.id).localeCompare(String(a.id));
export function care(p,records,T){
  const list=records.filter(x=>x.plantId===p.id&&x.date<=T).sort(byDay);
  const last=list.find(x=>['water','check'].includes(x.action)), water=list.find(x=>x.action==='water');
  const sensor=list.find(x=>x.moisture!=null);
  const due=p.interval?addDays(last?.date||p.since,p.interval):null;
  const low=!!sensor&&p.moistureLimit!=null&&sensor.moisture<=p.moistureLimit&&
    diffDays(sensor.date,T)<=1&&(!last||list.indexOf(sensor)<list.indexOf(last));
  const next=low?(!due||sensor.date<due?sensor.date:due):due;
  return {due:next,water,low,last,sensor,days:next?diffDays(T,next):null,ready:!!next&&T>=next,logs:list};
}
export function week(records,T,first=1) {
  const from=startOfWeek(T,first);
  const list=records.filter(e=>e.date>=from&&e.date<=T);
  return {from,list,plants:new Set(list.map(o=>o.plantId)).size,counts:actions.map(a=>({...a,n:list.filter(e=>e.action===a.id).length})).filter(a=>a.n)};
}
export function guide(p,info){
  const plan=profile(p.type), recent=info.last?.soil;
  const msg=[plan.light,plan.care];
  if(p.light==='偏暗')msg.push('這個位置光線較少，留意新葉顏色與節間變化。');
  if(p.light==='午後直射'&&['leaf','fern','orchid'].includes(p.type))msg.push('午後日照較強，若葉片出現乾斑可先移到有遮蔭的地方。');
  if(recent==='濕潤'||recent==='積水')msg.push('上次檢查仍濕，請先檢查盆底排水再決定是否補水。');
  if(info.low)msg.push('最新土壤讀值低於你設定的門檻，請先核對盆土，不會自動澆水。');
  return msg;
}

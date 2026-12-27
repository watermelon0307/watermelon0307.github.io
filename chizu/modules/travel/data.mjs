import { store } from '../../core/store.mjs';
import { shortId } from '../../core/id.mjs';
import { calTz,occurrences } from '../../core/agenda.mjs';
import { today,addDays } from '../../core/time.mjs';
import { isOn } from '../../core/registry.mjs';
import { visible } from '../living/util.mjs';
import { tripInfo,stopInfo,sorted,revise,packItem,calendarPreview } from './model.mjs';

const fresh=()=>shortId(12);
export function trips(ctx){
  const d=today();
  return store.all('trip',{archived:false}).filter(o=>visible(o,ctx)).sort((a,b)=>
    (a.to<d)-(b.to<d)||(a.to<d?b.to.localeCompare(a.to):a.from.localeCompare(b.from)));
}
export function current(id,version,ctx){
  const t=store.get(id);
  if(t?.kind!=='trip'||!visible(t,ctx))throw Error('目前無法讀取這次旅程。');
  if(version!=null&&t.version!==version)throw Error('這趟旅行的資料有變更，請重新開啟。');
  return t;
}
export function saveTrip(old,v,shift=false){
  const x=old?revise(current(old.id,old.version),v,shift):tripInfo(v);
  if(old){
    store.update(old.id,x,{label:'修改旅程'});return store.peek(old.id);
  }
  return store.create('trip',{...x,stops:[],pack:[]},{label:'新增旅程'});
}
function write(t,field,rows,label,ctx){
  current(t.id,t.version,ctx);
  if(rows.length>1000)throw Error('這趟旅行最多可記 1,000 個項目。');
  store.update(t.id,{[field]:rows},{label});
  return store.peek(t.id);
}
export const drop=(t,field,id)=>write(t,field,t[field].filter(x=>x.id!==id),'移除旅行項目');
export function putStops(t,rows,ctx){
  const saved=rows.map(v=>stopInfo(t,v,v.id||fresh()));
  const rest=t.stops.filter(s=>!saved.some(y=>s.id===y.id));
  const list=sorted(rest.concat(saved));
  if(new Set(list.map(x=>x.id)).size!==list.length)throw Error('這次選取了重複的行程。');
  return write(t,'stops',list,'整理旅程',ctx);
}
export function putPack(t,rows,ctx){
  const list=[...t.pack];
  for(const v of rows){
    const i=v.id?list.findIndex(x=>x.id===v.id):-1;
    const p=packItem(v,i<0?fresh():v.id);
    if(list.some((x,j)=>i!==j&&x.title.toLowerCase()===p.title.toLowerCase()))throw Error('「'+p.title+'」已列入行李。');
    if(i<0)list.push(p);else list[i]=p;
  }
  return write(t,'pack',list,'整理行李',ctx);
}
export const voucherList=t=>store.all('voucher',{archived:false}).filter(x=>x.tripId===t.id&&visible(x));
export function eventRows(t){
  const existing=store.all('event');
  const appointments=occurrences(addDays(t.from,-2),addDays(t.to,2),{all:true});
  return calendarPreview(t,appointments,existing,calTz());
}
export function addEvents(t,selected){
  current(t.id,t.version);
  if(!isOn('calendar'))throw Error('請先開啟日程。');
  const rows=eventRows(t).filter(x=>x.available&&selected.includes(x.s.id));
  if(!rows.length||rows.length!==selected.length)throw Error('日程已變動，請重新核對。');
  store.tx('加入 '+rows.length+' 個旅行日程',()=>rows.forEach(({event})=>store.create('event',event)));
}
export function archiveTrip(t){
  current(t.id,t.version);
  // 票券仍隨原旅程保留，以便垃圾桶還原。錢包和已複製的日程皆獨立。
  store.remove(t.id,{label:'移除旅行'});
}
export const path=(t,p='')=>'#/travel/'+t.id+(p?'?tab='+p:'');

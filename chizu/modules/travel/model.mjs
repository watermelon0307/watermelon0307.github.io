import { isTz, zonedToISO, isoToZoned } from '../../cal/tz.mjs';
import { addDays,diffDays } from '../../core/time.mjs';

export const types=['景點','交通','住宿','用餐','集合','其他'];
export const icons=['map-pin','train','bed','utensils','users','compass'];
export const kit={
  '隨身':['證件','手機','充電線','錢包','票券','雨具'],
  '過夜':['換洗衣物','盥洗用品','睡衣','收納袋'],
  '海外':['護照','入境文件','轉接頭','上網方案','保險資料','外幣'],
  '戶外':['水壺','帽子','防曬用品','輕便雨衣','替換襪子']
};
export const validDay=s=>{
  if(!/^(19|20|21)\d{2}-\d\d-\d\d$/.test(s))return false;
  const date=new Date(s+'T00:00Z');
  return Number.isFinite(+date)&&date.toISOString().slice(0,10)===s;
};
export const clean=(s,n=80)=>String(s??'').trim().slice(0,n);
function zone(tz){
  if(typeof tz!=='string'||!isTz(tz))throw Error('請選擇有效的時區。');
  return tz;
}
export function tripInfo(v){
  const title=clean(v.title);
  if(!title)throw Error('請填入旅行名稱。');
  if(!validDay(v.from)||!validDay(v.to)||v.from>v.to||diffDays(v.from,v.to)>365)throw Error('請選擇正確日期，每趟最多 366 天。');
  return {title,destination:clean(v.destination,120),timezone:zone(v.timezone),from:v.from,to:v.to,note:clean(v.note,2000)};
}
export function span(trip,date){
  if(!validDay(date)||date<trip.from||date>trip.to)throw Error('日期不在這次旅程內。');
}
function stamp(date,time,tz){
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw Error('時間格式為 HH:mm。');
  const iso=zonedToISO(date,time,tz);
  if(!iso||iso.slice(0,16)!==date+'T'+time)throw Error('這個當地時間不存在，請檢查日光節約時間。');
  return iso;
}
export function stopInfo(trip,v,id){
  const title=clean(v.title),date=v.date,endDate=v.endDate||date;
  if(!title)throw Error('請填入行程名稱。');
  span(trip,date);span(trip,endDate);
  const timezone=zone(v.timezone||trip.timezone),endZone=zone(v.endZone||timezone);
  const startAt=stamp(date,v.start,timezone),endAt=stamp(endDate,v.end,endZone);
  if(Date.parse(startAt)>=Date.parse(endAt))throw Error('結束需晚於開始。跨夜或跨時區時請調整抵達日期與時區。');
  return {id,title,date,endDate,start:v.start,end:v.end,startAt,endAt,timezone,endZone,
    type:types.includes(v.type)?v.type:'景點',location:clean(v.location,180),note:clean(v.note,1200)};
}
export function packItem(v,id){
  const title=clean(v.title),qty=Number(v.qty??1);
  if(!title||!Number.isInteger(qty)||qty<1||qty>999)throw Error('請填名稱和 1 到 999 之間的數量。');
  return {id,title,group:clean(v.group,24)||'隨身',qty,done:v.done===true};
}
export const sorted=stops=>[...stops].sort((a,b)=>Date.parse(a.startAt)-Date.parse(b.startAt));
export function gaps(stops){
  // 依絕對時間判斷，處理跨日航班與長時段包含多個小時段的狀況。
  const found=new Set(),rows=sorted(stops);let last;
  for(const x of rows){
    if(last&&Date.parse(x.startAt)<Date.parse(last.endAt)){found.add(last.id);found.add(x.id);}
    if(!last||Date.parse(last.endAt)<Date.parse(x.endAt))last=x;
  }
  return found;
}
export function revise(trip,fields,shift){
  const v=tripInfo({...trip,...fields}),delta=shift?diffDays(trip.from,v.from):0;
  const stops=trip.stops.map(s=>stopInfo(v,{...s,date:addDays(s.date,delta),endDate:addDays(s.endDate,delta)},s.id));
  return {...v,stops:sorted(stops)};
}
export const linkId=(trip,s)=>trip.id+'_'+s.id;
export const forCalendar=(trip,s)=>({
  title:s.title,location:s.location,startAt:s.startAt,endAt:s.endAt,timezone:s.timezone,
  allDay:false,category:'fun',status:'scheduled',busy:'busy',reminders:[],tripKey:linkId(trip,s)
});
export function calendarPreview(trip,appointments,existing,tz){
  const clash=gaps(trip.stops);
  return sorted(trip.stops).map(s=>{
    const event=forCalendar(trip,s);
    const from=isoToZoned(s.startAt,tz).date,to=isoToZoned(Date.parse(s.endAt)-1,tz).date;
    const previous=existing.find(e=>e.tripKey===event.tripKey);
    let state=previous?'copied':'';
    if(previous&&(previous.startAt!==s.startAt||previous.endAt!==s.endAt||previous.title!==s.title||previous.location!==s.location))state='changed';
    let collision=clash.has(s.id);
    for(const o of appointments){
      if(o.event.status==='cancelled')continue;
      if(o.startAt===s.startAt&&o.endAt===s.endAt&&o.event.title===s.title)state=state||'duplicate';
      if(o.event.busy==='free'||o.event.tripKey===event.tripKey)continue;
      if(o.allDay?o.startAt<=to&&o.endAt>=from:Date.parse(o.startAt)<Date.parse(s.endAt)&&Date.parse(o.endAt)>Date.parse(s.startAt))collision=true;
    }
    return {s,event,collision,state,available:!state};
  });
}
export function lists(raw,group){
  const entries=String(raw).split(/[\n，,、]+/).map(t=>t.trim()).filter(Boolean);
  if(!entries.length||entries.length>100)throw Error('一次請輸入 1 至 100 樣物品。');
  return entries.map(line=>{
    const match=line.match(/^(.+?)\s*(?:×|\*|x)\s*(\d+)$/i);
    return packItem({title:match?match[1]:line,qty:match?Number(match[2]):1,group});
  });
}
export function dayLabel(t,day){
  return '第 '+(diffDays(t.from,day)+1)+' 天';
}
export const clock=s=>s.start+'–'+(s.endDate===s.date?'':s.endDate.slice(5)+' ')+s.end;
export const duration=s=>Math.round((Date.parse(s.endAt)-Date.parse(s.startAt))/60000);
export const urlFor=(service,query)=>{
  const key=encodeURIComponent(clean(query,220));
  return service==='weather'?'https://www.google.com/search?q='+key+'%20'+encodeURIComponent('天氣預報'):
    service==='apple'?'https://maps.apple.com/?q='+key:'https://www.google.com/maps/search/?api=1&query='+key;
};

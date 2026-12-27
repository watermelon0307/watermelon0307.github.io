// 只把選定城市的概略座標送往預報服務。旅程日期、行李和住宿留在裝置。
import {isDate,addDays} from '../../cal/day.mjs';
import {isTz} from '../../cal/tz.mjs';
const text=x=>typeof x==='string'?x.replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,100):'';
const between=(n,a,b)=>Number.isFinite(n)&&a<=n&&n<=b;
export const citySearch=v=>text(v).replace(/\s+/g,' ').slice(0,80);
export function places(result){
  const list=[],used=new Set();
  for(const r of (Array.isArray(result?.results)?result.results:[]).slice(0,12)){
    const name=text(r?.name);
    if(!name||!between(r.latitude,-90,90)||!between(r.longitude,-180,180))continue;
    const lat=+r.latitude.toFixed(2),lon=+r.longitude.toFixed(2);
    const key=lat+','+lon;
    if(used.has(key))continue;
    const area=[...new Set([text(r.admin1),text(r.country)||text(r.country_code)].filter(x=>x&&x!==name))].join(' · ');
    list.push({name,area,key,lat,lon});
    used.add(key);
  }
  return list;
}

const sky=[
  [[0],'晴天','sun'],[[1],'晴時多雲','cloud-sun'],[[2],'多雲','cloud-sun'],[[3],'陰天','cloud'],
  [[45,48],'有霧','cloud-fog'],[[51,53,55,56,57],'毛毛雨','cloud-rain'],[[61,63,65,66,67],'下雨','cloud-rain'],
  [[71,73,75,77,85,86],'下雪','cloud-snow'],[[80,81,82],'陣雨','cloud-rain'],[[95,96,99],'雷雨','cloud-lightning']
];
const at=(source,key,i,a,b)=>{
  const x=source[key]?.[i];
  return between(x,a,b)?Math.round(x):null;
};
export const dailyFields=['weather_code','temperature_2m_min','temperature_2m_max','precipitation_probability_max','wind_speed_10m_max','uv_index_max'].join(',');
export function forecast(body){
  const d=body?.daily,zone=text(body?.timezone);
  if(!d||!isTz(zone)||!Array.isArray(d.time)||!d.time.length||d.time.length>16)throw Error('預報格式不完整，請稍後再試。');
  const days=d.time.map((date,i)=>{
    if(!isDate(date)||i&&addDays(d.time[i-1],1)!==date)throw Error('預報日期有缺漏，請稍後再試。');
    const [,label,icon]=sky.find(([codes])=>codes.includes(d.weather_code?.[i]))||[null,'天氣未提供','cloud'];
    const low=at(d,'temperature_2m_min',i,-100,70),high=at(d,'temperature_2m_max',i,-100,70);
    const ok=low!=null&&high!=null&&low<=high;
    return {date,label,icon,low:ok?low:null,high:ok?high:null,rain:at(d,'precipitation_probability_max',i,0,100),
      wind:at(d,'wind_speed_10m_max',i,0,500),uv:at(d,'uv_index_max',i,0,40)};
  });
  if(days.every(x=>x.low==null&&x.rain==null&&x.label==='天氣未提供'))throw Error('這個城市沒有可用的預報。');
  return {days,zone};
}

// 每天的機率是當地當日最高值，不能相加當成整趟的下雨機率。
export function inTrip(days,{from,to}){
  return days.filter(x=>from<=x.date&&x.date<=to);
}
export function suggestionsFor(days,pack=[]){
  const list=[];
  const push=(title,day,why,alternatives=[])=>{
    if(!day)return;
    const exists=pack.some(p=>[title,...alternatives].includes(text(p.title)));
    list.push({title,date:day.date,why,exists});
  };
  push('雨具',days.find(d=>d.rain>=50||['cloud-rain','cloud-lightning'].includes(d.icon)),'可能下雨',['摺疊傘','折疊傘','雨傘','雨衣','輕便雨衣']);
  const low=days.find(d=>d.low!=null&&(d.low<=16||d.high-d.low>=10));
  push(low?.low<=8?'保暖外套':'薄外套',low,low?.low<=16?'早晚偏涼':'日夜溫差較大',['外套']);
  push('防曬用品',days.find(d=>d.uv>=6),'紫外線較強',['防曬乳']);
  push('水壺',days.find(d=>d.high>=30),'白天偏熱',['水瓶']);
  push('防風外套',days.find(d=>d.wind>=40),'風速較高');
  push('防滑鞋',days.find(d=>d.icon==='cloud-snow'),'可能下雪',['雪靴']);
  return list;
}

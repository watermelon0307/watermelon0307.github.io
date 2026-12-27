import {addDays,diffDays,weekday,isDate} from '../../cal/day.mjs';
import {expand,occurrenceDays} from '../../cal/recur.mjs';
import {isoToZoned} from '../../cal/tz.mjs';
import {lessons} from './timetable-rows.mjs';

const normalize=s=>String(s||'').normalize('NFKC').replace(/\s+/g,' ').trim().toLowerCase();
export function validRange(from,to){
  if(!isDate(from)||!isDate(to)||from>to||diffDays(from,to)>366)throw Error('請選擇一年以內的日期範圍。');
}
// visibility: private 是個人日程的預設共享範圍。另有上鎖、隱藏標記的物件才遮住內容。
const secret=e=>e.locked||e.private||e.secret||e.hidden||e.encrypted;
const span=o=>o.allDay?{from:-Infinity,to:Infinity}:{from:Date.parse(o.startAt),to:Date.parse(o.endAt)};
const same=(a,b)=>a.from===b.from&&a.to===b.to&&!secret(b.event)&&
  normalize(a.event.title)===normalize(b.event.title)&&normalize(a.event.location)===normalize(b.event.location);

// 同名、同教室、同一時段的那一次才略過。已存在半學期的課，後半學期仍可加入。
export function makePlan(text,{from,to,tz,existing,eventData,omitted=new Set(),interval=1}){
  validRange(from,to);
  if(![1,2].includes(interval))throw Error('請檢查課表週期。');
  const {rows,errors,grid}=lessons(text);
  const events=[],review=[],collisions=new Set(),index=new Map();
  const overlaps=new Map();
  const put=(o,dates)=>{
    const period={...span(o),event:o.event};
    for(const date of dates){
      if(!index.has(date))index.set(date,[]);
      index.get(date).push(period);
    }
  };
  for(const o of existing){
    if(o.event.busy==='free'||o.event.status==='cancelled')continue;
    put(o,occurrenceDays(o,{from,to,tz}));
  }
  let skipped=0,count=0;
  rows.forEach((row,i)=>{
    const {day,start,end,title,location}=row;
    const reviewRow={...row,i,dates:[],skipped:[],clashes:[],on:!omitted.has(i)};
    review.push(reviewRow);
    const invalid=()=>{reviewRow.invalid=true;if(!errors.includes(row.source))errors.push(row.source);};
    const date=addDays(from,(day-weekday(from)+7)%7);
    if(!reviewRow.on)return;
    if(date>to)return invalid();
    const event=eventData({title,start,end,location,date,timezone:tz,category:'study',
      recurrence:{freq:'weekly',interval,byWeekday:[day],until:to}});
    const slots=expand({...event,id:'preview'+i},{from,to,tz});
    if(!slots.length)return invalid();
    // 日光節約時間切換可能有不存在的時刻。不能把 02:30 默默改到 03:30。
    if(slots.some(s=>isoToZoned(s.startAt,tz)?.time!==start||isoToZoned(s.endAt,tz)?.time!==end))return invalid();
    for(const s of slots){
      const a={...span(s),event},busy=index.get(s.date)||[];
      if(busy.some(b=>same(a,b))){
        reviewRow.skipped.push(s.originalDate||s.date);
        skipped++;
        continue;
      }
      for(const b of busy)if(b.from<a.to&&a.from<b.to){
        if(!overlaps.has(b))overlaps.set(b,[b.event.id,b.event.version,b.from,b.to]);
        const name=secret(b.event)?'已有安排':b.event.title||'已有安排';
        const info=s.date+' · '+title+' / '+name;
        if(collisions.size>=20000)throw Error('重疊的時段太多，請縮小日期範圍或分批匯入。');
        reviewRow.clashes.push(info);
        collisions.add(info);
      }
      reviewRow.dates.push(s.date);
      put(s,[s.date]);
      count++;
    }
    if(reviewRow.dates.length){
      if(reviewRow.skipped.length)event.exceptionDates=reviewRow.skipped;
      events.push(event);
    }
  });
  const signature=JSON.stringify([from,to,tz,interval,[...overlaps.values()],review.map(r=>[r.on,r.title,r.location,r.start,r.end,r.dates,r.skipped,r.clashes])]);
  return {events,review,errors,collisions:[...collisions],grid,count,skipped,signature};
}

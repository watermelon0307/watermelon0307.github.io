// 外部服務把週期事件展開成一次一次的行程。全天的結束日一律從不含最後一天轉為包含。
import { isDate,addDays,diffDays } from '../../cal/day.mjs';
import { isTz,toISO,zonedToISO } from '../../cal/tz.mjs';
export const providers=[
  {provider:'google',name:'Google',scope:['https://www.googleapis.com/auth/calendar.calendarlist.readonly','https://www.googleapis.com/auth/calendar.events.readonly'],
    path:'/calendar/v3/',host:'www.googleapis.com',description:'Google Calendar API 的日曆清單與活動唯讀權限'},
  {provider:'microsoft',name:'Outlook',scope:['https://graph.microsoft.com/Calendars.ReadBasic'],
    path:'/v1.0/me/',host:'graph.microsoft.com',description:'Microsoft Graph 的 Calendars.ReadBasic 權限'}
];
const label=(v,n=160)=>String(v||'').replace(/[\s\u0000-\u001f\u2066-\u2069\u202a-\u202e]+/g,' ').trim().slice(0,n);
export function period(from,to,tz){
  if(!isTz(tz)||!isDate(from)||!isDate(to)||from>to||diffDays(from,to)>=31)throw Error('請選擇 1 到 31 天。');
  return {from,to,tz,start:zonedToISO(from,'00:00',tz),end:zonedToISO(addDays(to,1),'00:00',tz)};
}
export async function calendars(spec,read){
  const google=spec.provider==='google';
  const data=google?await read('users/me/calendarList',{minAccessRole:'reader',fields:'items(id,summary,primary,timeZone),nextPageToken',maxResults:100})
    :await read('calendars',{'$top':100,'$select':'id,name,isDefaultCalendar'});
  const entries=google?data.items:data.value;
  return (entries||[]).slice(0,100).filter(e=>typeof e.id==='string'&&e.id.length<=1024&&e.id&&e.id!=='.'&&e.id!=='..')
    .map(e=>({id:e.id,title:label(google?e.summary:e.name)||'未命名行事曆',caption:e.primary||e.isDefaultCalendar?'預設行事曆':label(e.timeZone)}));
}
export async function entries(spec,read,calendar,range){
  const route='calendars/'+encodeURIComponent(calendar.id)+'/';
  const google=spec.provider==='google';
  const data=google?await read(route+'events',{timeMin:range.start,timeMax:range.end,singleEvents:true,orderBy:'startTime',maxResults:250,
    fields:'items(summary,start,end,location,transparency,status),nextPageToken'}):
    await read(route+'calendarView',{startDateTime:range.start,endDateTime:range.end,'$top':250,
      '$select':'subject,start,end,isAllDay,isCancelled,location,showAs'}, {prefer:'outlook.timezone="UTC"'});
  if(data.nextPageToken||data['@odata.nextLink'])throw Error('還有未讀取的日程，請縮短日期範圍後再試。');
  const list=google?data.items:data.value;
  return (list||[]).filter(x=>x.status!=='cancelled'&&!x.isCancelled).map(e=>{
    const allDay=google?!!e.start?.date:!!e.isAllDay;
    const value=v=>{
      if(google)return v?.date??v?.dateTime;
      const t=v?.dateTime||'';
      if(allDay)return t.slice(0,10);
      return /(?:Z|[+-]\d{2}:\d{2})$/i.test(t)?t:v?.timeZone==='UTC'?t+'Z':'';
    };
    return {title:google?e.summary:e.subject,place:google?e.location:e.location?.displayName,
      from:value(e.start),to:value(e.end),free:google?e.transparency==='transparent':e.showAs==='free',allDay};
  });
}
const instant=s=>typeof s==='string'&&isDate(s.slice(0,10))&&/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d+)?)?(?:[+-]\d\d:\d\d|Z)$/.test(s)?Date.parse(s):NaN;
export function normalize(rows,range){
  const {from,to,tz,start,end}=range,out=[];
  let invalid=0;
  if(!Array.isArray(rows)||rows.length>250)throw Error('一次最多 250 筆，請縮短日期範圍。');
  for(const e of rows){
    const title=label(e?.title);
    if(!title){invalid++;continue;}
    if(e.task){
      if(!isDate(e.due)||e.due<from||e.due>to||e.time&&!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(e.time)){invalid++;continue;}
      out.push({kind:'task',title,due:e.due,dueTime:e.time||null});
      continue;
    }
    let startAt,endAt;
    if(e.allDay){
      if(!isDate(e.from)||!isDate(e.to)||e.from>=e.to||e.from>to||e.to<=from){invalid++;continue;}
      startAt=e.from;endAt=addDays(e.to,-1);
    }else{
      const a=instant(e.from),b=instant(e.to);
      if(!(a<b&&a<Date.parse(end)&&b>Date.parse(start))){invalid++;continue;}
      startAt=toISO(a,tz);endAt=toISO(b,tz);
    }
    out.push({kind:'event',title,startAt,endAt,allDay:!!e.allDay,busy:e.free?'free':'busy',timezone:tz,location:label(e.place,240)});
  }
  out.sort((a,b)=>(a.startAt||a.due).localeCompare(b.startAt||b.due));
  return {rows:out,invalid};
}
export function same(r){
  return JSON.stringify(r.kind==='task'?[r.title,r.due,r.dueTime||'']:[r.title,r.allDay?r.startAt:Date.parse(r.startAt)]);
}
function bounds(r,tz){
  return r.allDay?[Date.parse(zonedToISO(r.startAt,'00:00',tz)),Date.parse(zonedToISO(addDays(r.endAt,1),'00:00',tz))]
    :[Date.parse(r.startAt),Date.parse(r.endAt)];
}
export function preview(rows,prior,selected,tz){
  const seen=new Set(prior.map(same));
  const busy=prior.filter(x=>x.kind!=='task'&&x.busy!=='free').map(x=>bounds(x,tz));
  return rows.map((e,i)=>{
    const id=same(e),duplicate=seen.has(id);
    const on=!duplicate&&selected.has(i);
    let overlap=false;
    if(e.kind==='event'&&e.busy!=='free'){
      const [a,b]=bounds(e,tz);
      overlap=!duplicate&&busy.some(([start,end])=>a<end&&b>start);
      if(on)busy.push([a,b]);
    }
    if(on)seen.add(id);
    return {e,i,on,duplicate,overlap};
  });
}

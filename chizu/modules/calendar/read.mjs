// 對話裡查日程和找空檔共用日期與時段。只讀取查詢的範圍，不改動原本的安排。
import { occurrences, calTz, busyBetween, scheduleOpts } from '../../core/agenda.mjs';
import { addDays, fmtDuration, fmtRelDay, today } from '../../core/time.mjs';
import { titleOf } from '../../core/registry.mjs';
import { isDate } from '../../cal/day.mjs';
import { isoToZoned, toMs, zonedToISO } from '../../cal/tz.mjs';
import { fold } from '../../text/hans.mjs';

function rangeOf(args, draft, free = false) {
  const tz = calTz();
  if (args.current) {
    if (args.from || args.to || args.after || args.before) throw Error('要看現在或指定時段？請選一種時間');
    const date = isoToZoned(Date.now(),tz).date;
    return {tz,from:date,to:date,day:'現在'};
  }
  const from = args.from ? draft.readDate(args.from) : isoToZoned(Date.now(),tz).date;
  if (!isDate(from)) throw Error('請確認開始日期');
  const to = args.to ? draft.readDate(args.to) : free ? addDays(from,6) : from;
  if (!isDate(to) || to < from) throw Error('請確認結束日期和日期順序');
  const after = args.after && draft.readTime(args.after);
  const before = args.before && draft.readTime(args.before);
  if ((args.after && !after) || (args.before && !before) || (after && after === before))
    throw Error('請確認起訖時間，例如 14:00 到 16:00');
  const night = after && before && after > before;
  const label = d => isoToZoned(Date.now(),tz).date === today() ? fmtRelDay(d) : d;
  const days = from === to ? label(from) : label(from)+'到'+label(to);
  const time = after && before ? after+'–'+(night ? '隔天 ' : '')+before : after ? after+' 之後' : before ? before+' 之前' : '';
  return { tz, from, to, after, before, night, day:time ? days+' '+time+' ' : days };
}

// 比較當地每天的 [起點, 終點)，不把 12:00 結束的課列進下午。
// 跨午夜要讀到最後一天的隔日；相鄰兩個晚上的白天不屬於查詢範圍。
function within({from,to,after,before,night,tz}) {
  if (!after && !before) return () => true;
  const windows = new Map();
  return o => {
    if (o.allDay) return false;
    const start = toMs(o.startAt,tz), end = toMs(o.endAt,tz);
    if (!Number.isFinite(start) || !Number.isFinite(end)) return false;
    const first = isoToZoned(start,tz).date, last = isoToZoned(Math.max(start,end-1),tz).date;
    let day = night ? addDays(first,-1) : first;
    for (day = day < from ? from : day; day <= to && day <= last; day = addDays(day,1)) {
      if (!windows.has(day)) {
        const a = zonedToISO(day,after || '00:00',tz);
        const b = zonedToISO(night || !before ? addDays(day,1) : day, before || '00:00',tz);
        windows.set(day,[Date.parse(a),Date.parse(b)]);
      }
      const [lo,hi] = windows.get(day);
      if (lo < hi && start < hi && (end > lo || start === end && start === lo)) return true;
    }
    return false;
  };
}

const queryKey = value => fold(String(value ?? '').normalize('NFKC').toLowerCase()).trim();
export function eventReport(args, draft, {listText, briefOf, slotText, accepts}) {
  const range = rangeOf(args,draft), {from,to,night,day,tz} = range;
  const query = queryKey(args.query), person = queryKey(args.participant), now = Date.now();
  const next = args.limit === 1 && !args.count && !args.current, matchesClock = within(range);
  const matches = occurrences(from, night ? addDays(to,1) : to).filter(o => {
    const e = o.event;
    if (accepts && !accepts(e)) return false;
    if (args.category && e.category !== args.category) return false;
    if (args.status === 'done' && e.status !== 'done' || (args.status === 'todo' || next) && e.status === 'done') return false;
    if (args.current || args.remaining) {
      if (e.status === 'done') return false;
      if (o.allDay) {
        if (args.current || o.endAt < from) return false;
      } else if (toMs(o.endAt,tz) <= now || args.current && toMs(o.startAt,tz) > now) return false;
    }
    if (next && toMs(o.startAt,tz) < now) return false;
    if (query && ![e.title,e.location,e.description].some(s => queryKey(s).includes(query))) return false;
    if (person && !e.participants?.some(p => queryKey(p?.name ?? p).includes(person))) return false;
    return matchesClock(o);
  });
  const total = matches.length;
  if (args.count) return { message:day+'有 '+total+' 個符合條件的日程', ids:[], data:{count:total} };
  if (next) matches.sort((a,b)=>toMs(a.startAt,tz)-toMs(b.startAt,tz));
  const list = matches.slice(0,Math.max(1,Math.floor(args.limit) || 40));
  const more = list.length < total ? '，列出前 '+list.length+' 個' : '';
  const o = list[0];
  const message = !o ? day + (args.current ? '沒有進行中的日程' : args.remaining ? '沒有剩下的日程' : query || person || args.category || args.status || next ? '沒有符合條件的日程' : '沒有排日程')
    : next ? '下一個是' + (o.allDay ? draft.spanText(o) : slotText(o))+'的「'+titleOf(o.event)+'」'+(o.event.location ? '，在'+o.event.location : '')
    : day+(args.remaining ? '還有 ' : '有 ')+total+' 個日程'+more+'\n\n'+listText(list);
  return { message, ids:[...new Set(list.map(o=>o.event.id))], data:list.map(briefOf) };
}

// 「現在」只接受從這一刻就能開始的空檔。預設往後看一小時，
// 不足時顯示還能用多久，不拿下午別的空檔來回答。
async function gapNow(args,slotText,accepts) {
  const duration = Math.round(+args.durationMin || 60);
  if (!Number.isFinite(duration) || duration < 1 || duration > 720)
    throw Error('請選擇 1 分鐘到 12 小時之間的長度');
  const { freeGaps } = await import('../../cal/schedule.mjs');
  const start = Math.floor(Date.now()/60000)*60000, end = start + duration*60000;
  const tz = calTz(), a = isoToZoned(start,tz), b = isoToZoned(end,tz);
  const list = busyBetween(addDays(a.date,-1),addDays(b.date,1),{accepts});
  const gaps = freeGaps(list,scheduleOpts({
    from:new Date(start).toISOString(), to:new Date(end).toISOString(), minMinutes:1,
    workHours:{start:a.time,end:a.time}
  }));
  const slot = gaps.find(s => Date.parse(s.startAt) === start);
  if (!slot) return { message:'現在沒有空檔，已避開日程和保留時間。',data:[] };
  const min = slot.minutes;
  const prefix = min < duration ? '現在有 '+fmtDuration(min)+' 的空檔，不足 '+fmtDuration(duration) : '現在空得出 '+fmtDuration(min);
  return { message:prefix+'\n'+slotText(slot),data:[{startAt:slot.startAt,endAt:slot.endAt,minutes:min}] };
}

export async function freeReport(args, draft, {openings,slotText,accepts}) {
  if (args.current) {
    if (args.from || args.to || args.after || args.before) throw Error('要看現在或指定時段？請選一種時間');
    return gapNow(args,slotText,accepts);
  }
  const {tz,from,to,after,before,night,day} = rangeOf(args,draft,true);
  const duration = Math.round(+args.durationMin || 60);
  if (!Number.isFinite(duration) || duration < 1) throw Error('需要幾分鐘的空檔？');
  const options = { from, to, limit:8, accepts };
  if (after && before) {
    options.workHours = { start:after, end:before };
    if (night) options.stopAt = zonedToISO(addDays(to,1),before,tz);
  } else if (after || before) options.constraints = { notBefore:after, notAfter:before };
  const list = await openings(duration,options), length = fmtDuration(duration);
  const message = list.length ? day+'空得出 '+length+' 的時段\n'+list.map(s=>'- '+slotText(s)).join('\n')
    : day+'沒有連續 '+length+' 的空檔';
  return { message, data:list.map(s=>({startAt:s.startAt,endAt:s.endAt,理由:s.reasons})) };
}

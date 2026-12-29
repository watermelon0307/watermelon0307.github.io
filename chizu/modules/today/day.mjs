// 「今日」只讀可顯示的項目。模型收到的內容另依資料類別過濾，不附上其他應用的資料。
import { store } from '../../core/store.mjs';
import { today, addDays, diffDays, fmtDuration, fmtRelDay } from '../../core/time.mjs';
import { occurrences, tasksOn, sessionsOn, taskSlot, calTz } from '../../core/agenda.mjs';
import { isoToZoned, toMs } from '../../cal/tz.mjs';
import { enabled, visible } from '../../core/plan-access.mjs';
import { titleOf } from '../../core/registry.mjs';

const say = t => {
  const [h,m] = t.split(':').map(Number);
  const part = h === 0 ? '凌晨' : h < 12 ? '上午' : h === 12 ? '中午' : h < 18 ? '下午' : '晚上';
  return part+(h%12 || 12)+' 點'+(m === 30 ? '半' : m ? ' '+m+' 分' : '');
};

// 今天以本機日期計算待辦期限，以日曆時區計算日程和預定時段。
// 同時提供完整的日曆（保留已結束的項目）與只列剩下事項的簡報。
export const calendarDay = (date = today(), now = Date.now()) =>
  addDays(isoToZoned(now,calTz()).date,diffDays(today(),date));
export function shownEvents(from, to = from, ai = false) {
  if (!enabled('event',ai)) return [];
  return occurrences(from,to).filter(o => visible(o.event,ai));
}
export function shownTasks(date = today(), day = calendarDay(date), ai = false) {
  if (!enabled('task',ai)) return {list:[],late:[],due:[],done:[]};
  const show = t => visible(t,ai);
  const tasks = tasksOn(date,{slotDate:day});
  const late = tasks.late.filter(show), due = tasks.due.filter(show);
  return { late,due,done:tasks.done.filter(show),list:[...late,...due,...tasks.plan.filter(show),...tasks.doing.filter(show)] };
}
export function agenda(date = today(), { ai = false, now = Date.now(), day = calendarDay(date,now), tasks:readTasks = true, events:readEvents = true } = {}) {
  const tz = calTz();
  const occ = readEvents ? shownEvents(day,day,ai).filter(o =>
    o.event.status !== 'done' && (o.allDay || toMs(o.endAt,tz) > now)) : [];
  const tasks = readTasks ? shownTasks(date,day,ai) : {list:[],done:[],late:[]};
  const {list,late} = tasks, done = tasks.done.length;
  const timed = occ.filter(o => !o.allDay).sort((a,b)=>toMs(a.startAt,tz)-toMs(b.startAt,tz));
  const active = timed.find(o => toMs(o.startAt,tz) <= now);
  const next = timed.find(o => toMs(o.startAt,tz) > now);
  return { date,day,tz,tasks:list.length,events:occ.length,late:late.length,done,occ,list,active,next };
}


// 小尺寸卡片也要保留正在進行與接下來的日程，還有空位才往前補。
export function timeline(items,max,now = null,tz = calTz()) {
  const all = items.filter(o => o.allDay);
  const timed = items.filter(o => !o.allDay).sort((a,b)=>toMs(a.startAt,tz)-toMs(b.startAt,tz));
  const more = Math.max(0,timed.length-max);
  if (!more) return {all,timed,more};
  const remaining = [], finished = [];
  for (const o of timed) {
    const past = o.event.status === 'done' || now != null && toMs(o.endAt,tz) <= now;
    (past ? finished : remaining).push(o);
  }
  if (remaining.length >= max) return {all,timed:remaining.slice(0,max),more};
  const keep = new Set([...remaining,...finished.slice(remaining.length-max)]);
  return {all,timed:timed.filter(o=>keep.has(o)),more};
}

const localCount = kind => enabled(kind) ?
  store.all(kind,{archived:false}).filter(o => visible(o) && (kind !== 'inbox' || o.state === 'new')).length : 0;
const focusMinutes = (date,ai) => !enabled('session',ai) ? 0 :
  Math.round(sessionsOn(date).reduce((n,s)=>n+(visible(s,ai) ? +s.minutes || 0 : 0),0));
export function counts(date = today(), summary = agenda(date)) {
  return { ...summary,notes:localCount('note'),inbox:localCount('inbox'),focus:focusMinutes(date,false) };
}

const totals = c => [c.tasks && c.tasks+' 項待辦', c.events && c.events+' 個日程'].filter(Boolean).join('、');
function nextLine(c,late,spoken) {
  const occurrence = c.active || c.next;
  if (!occurrence) return '';
  if (c.active) return '正在進行「'+titleOf(c.active.event)+'」。';
  const {date,time} = isoToZoned(occurrence.startAt,c.tz);
  const label = date === c.date ? '' : fmtRelDay(date)+' ';
  return (late ? '第一個' : '接下來')+'是 '+label+(spoken ? say(time)+'的' : time)+'「'+titleOf(occurrence.event)+'」。';
}

export function briefLine(date = today(), summary = agenda(date)) {
  const late = new Date().getHours() >= 21, c = summary;
  const n = late ? agenda(addDays(date,1)) : c, list = totals(n);
  const out = [];
  if (late) {
    if (c.done) out.push('今天完成了 '+c.done+' 件事。');
    if (list) out.push('明天有 '+list+'。');
  } else if (list) out.push('今天還有 '+list+'。');
  else if (c.done) out.push('今天的 '+c.done+' 件事都做完了。');
  if (list) out.push(nextLine(n,late,false));
  if (!late && c.late) out.push('有 '+c.late+' 項過了期限。');
  return out.filter(Boolean).slice(0,2).join('');
}

export function briefText(date = today(), {ai = false} = {}) {
  if (ai && !enabled('task',true) && !enabled('event',true)) return '';
  const c = agenda(date,{ai}), out = [];
  if (new Date().getHours() >= 21) {
    const n = agenda(addDays(date,1),{ai}), list = totals(n), focus = focusMinutes(date,ai);
    if (c.done || focus) {
      const items = [c.done && '完成了 '+c.done+' 件事', focus && '專注了 '+fmtDuration(focus)];
      out.push('今天'+items.filter(Boolean).join('，')+'。');
    }
    out.push(list ? '明天有 '+list+'。'+nextLine(n,true,true) : ai ? '明天沒有已開放的安排。' : '明天還沒有安排。');
  } else {
    const list = totals(c), inbox = !ai && localCount('inbox');
    out.push(list ? '今天還有 '+list+'。' : ai ? '今天沒有已開放的安排。' : '今天還沒有安排。',nextLine(c,false,true));
    if (c.late) out.push('有 '+c.late+' 項過了期限。');
    if (inbox) out.push('還有一些尚未整理的靈感。');
  }
  return out.join('');
}

// 重寫與核對有效性都使用同一份資料，不儲存第二份標題、位置或備註。
export function source(date = today()) {
  const c = agenda(date,{ai:true});
  const tasks = c.list.slice(0,12).map(t=>{
    const slot = taskSlot(t);
    return { 名稱:titleOf(t), 預定:slot && slot.date+' '+slot.time, 期限:t.due && (t.due+(t.dueTime ? ' '+t.dueTime : '')) };
  });
  const events = c.occ.slice(0,12).map(o=>({
    名稱:titleOf(o.event), 開始:o.allDay ? '整天' : isoToZoned(o.startAt,c.tz).time
  }));
  if (!tasks.length && !events.length && !c.done) return null;
  const facts = { 日期:date };
  if (enabled('task',true)) Object.assign(facts,{ 待辦:tasks, 待辦件數:c.tasks, 已完成:c.done });
  if (enabled('event',true)) Object.assign(facts,{ 日程日期:c.day, 日曆時區:c.tz, 日程:events, 日程件數:c.events });
  return { facts, summary:[tasks.length && tasks.length+' 項待辦',events.length && events.length+' 個日程',c.done && '完成件數'].filter(Boolean).join('、') };
}

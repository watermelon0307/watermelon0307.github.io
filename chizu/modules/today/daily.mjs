// 同一天的日曆和待辦使用各自所在時區。只取使用者已開放的內容，不寫入或重排。
import { agenda } from './day.mjs';
import { addDays, today, fmtShort, localTz } from '../../core/time.mjs';
import { permFor, titleOf, tools, isOn } from '../../core/registry.mjs';
import { enabled } from '../../core/plan-access.mjs';
import { calTz, taskSlot } from '../../core/agenda.mjs';
import { isoToZoned, toMs } from '../../cal/tz.mjs';
import { tr } from '../../core/lang.mjs';

const title = o => titleOf(o).replace(/[\r\n]+/g,' ').slice(0,90);
const limit = 6;

function eventLabel(o,day,tz,now) {
  if (o.allDay) return tr('全天');
  const stamp = iso => {
    const t = isoToZoned(iso,tz);
    return (t.date !== day ? fmtShort(t.date)+' ' : '')+t.time;
  };
  return (toMs(o.startAt,tz) <= now ? tr('進行中')+' ' : '')+stamp(o.startAt)+'–'+stamp(o.endAt);
}
function taskLabel(t,date,day) {
  const pieces = [], slot = taskSlot(t);
  if (slot && slot.date <= day && slot.last >= day) {
    pieces.push(tr('預定')+' '+(slot.date === day ? '' : fmtShort(slot.date)+' ')+slot.time);
  }
  if (t.due && t.due <= date) {
    const due = t.due === date ? tr('到期') : tr('已逾期')+' '+fmtShort(t.due);
    pieces.push(due+(t.dueTime ? ' '+t.dueTime : ''));
  }
  return pieces.join(' · ') || tr(t.status === 'doing' ? '進行中' : '待辦');
}
function canRead(kind,name,module,ctx) {
  const t = tools.get(name);
  if (!t || t.module !== module || t.perm !== 'read' || !isOn(module) || !enabled(kind,true)) return false;
  if (ctx?.allowsTool && !ctx.allowsTool(t)) return false;
  // 同時遵守針對單項工具的選擇，不繞過已設為拒絕或單獨詢問的清單。
  return permFor(t,ctx) === 'allow';
}
export function daily({when='today'} = {},ctx) {
  const tasks = canRead('task','list_tasks','tasks',ctx);
  const events = canRead('event','list_events','calendar',ctx);
  if (!tasks && !events) throw Error(tr('沒有開放日程或待辦。請先檢查應用與讀取權限。'));
  const offset = when === 'tomorrow' ? 1 : 0;
  const tz = calTz(), now = Date.now(), date = addDays(today(),offset);
  const day = addDays(isoToZoned(now,tz).date,offset);
  const c = agenda(date,{ ai:true,day,tasks,events,now });
  const lines = [], ids = new Set();
  function section(heading,items,create) {
    if (!items.length) return;
    const rows = items.slice(0,limit).map(create);
    lines.push('**'+tr(heading)+' · '+items.length+'**\n'+rows.join('\n')+
      (items.length > limit ? '\n'+tr('只列出前 6 項。') : ''));
  }
  if (events) {
    const items = [...c.occ].sort((a,b) => Number(a.allDay)-Number(b.allDay) || toMs(a.startAt,tz)-toMs(b.startAt,tz));
    section(offset ? '明天的日程' : '今天剩下的日程',items,o=>{
      ids.add(o.event.id);
      return '- '+eventLabel(o,day,tz,now)+'　'+title(o.event);
    });
  }
  if (tasks) {
    section(offset ? '明天的待辦' : '今天還沒做完的待辦',c.list,t=>{
      ids.add(t.id);
      return '- '+taskLabel(t,date,day)+'　'+title(t);
    });
  }
  if (!lines.length) {
    const empty = offset ? '明天沒有待處理的安排。' : '今天沒有剩下的安排。';
    lines.push(tr(!tasks ? '沒有可列出的日程。' : !events ? '沒有可列出的待辦。' : empty));
  }
  if (day !== date || tz !== localTz()) {
    if (events || c.list.some(t=>taskSlot(t))) lines.push(tr('日程和預定時段依日曆時區顯示')+' · '+day+' '+tz);
    if (tasks && day !== date) lines.push(tr('待辦期限依本機日期顯示')+' · '+date);
  }
  if (!events || !tasks) lines.push(tr(events ? '只列出已開放的日程。' : '只列出已開放的待辦。'));
  return { message:lines.join('\n\n'),ids:[...ids],open:offset ? events ? '#/calendar/'+day : '#/tasks?view=next' : '#/today',undoId:null,data:{
    ...(events && {calendarDay:day,events:c.events}), ...(tasks && {taskDay:date,tasks:c.tasks,late:c.late})
  }};
}

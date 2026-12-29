// 明確日期或時刻需要完整日程解析器。由對話、今日及工具共用，不在啟動時載入。
import { inspectQuery } from '../nl/query.mjs';
import { addDays } from '../nl/env.mjs';
import { zonedToISO } from '../cal/tz.mjs';
import { listQuestion } from './list-question.mjs';

function calendarArgs(q, text, ctx) {
  const free = q.type === 'free';
  const {timeFrom:after,timeTo:before,query,category,status,participant} = q.filters;
  const from = q.range.from, to = q.range.to || addDays(from,free ? 6 : 30);
  const args = { from,to,...(after && {after}),...(before && {before}) };
  if (!free) {
    for (const [key,value] of Object.entries({query,category,status,participant})) if (value) args[key] = value;
    if (q.type === 'count') args.count = true;
    args.limit = q.type === 'next' ? 1 : 40;
    return args;
  }
  let length = q.durationMin;
  if (!length && q.clockRange && after && before && after !== before) {
    const tz = ctx.tz, end = after > before ? addDays(from,1) : from;
    length = (Date.parse(zonedToISO(end,before,tz))-Date.parse(zonedToISO(from,after,tz)))/60000;
  }
  const durationMin = length > 0 ? length : 60;
  if (!after && !before && /^(?:請問|请问)?我?(?:現在|现在|此刻|目前)/.test(text) && q.durationMin && from === to)
    return { current:true,durationMin };
  return { ...args,durationMin };
}

function taskArgs(q, parsed) {
  const {from:when,to} = q.range;
  const {timeFrom:after,timeTo:before,status} = q.filters;
  const args = {when};
  if (to && when !== to) args.until = to;
  if (after) args.after = after;
  if (before) args.before = before;
  if (status === 'done' || parsed?.when === 'done' || parsed?.completed) args.completed = true;
  if (q.type === 'count' || parsed?.count) args.count = true;
  return args;
}

// 只讓純時間和單一清單問題提早執行。人名、講座、金額或第二個要求交回原有流程。
export function timedRequest(text, ctx, { simple = false } = {}) {
  const task = /[待代][辦办]|任[務务]/.test(text);
  const env = task ? ctx : {...ctx,tz:ctx.calendarTz || ctx.tz};
  const result = inspectQuery(text,env,{ clockRange:true });
  if (!result) return;
  const { query:q,terms,invalid } = result;
  const free = q.type === 'free';
  const name = free ? 'find_free_time' : q.filters.kind === 'task' ? 'list_tasks' : 'list_events';
  let parsed;
  if (simple) {
    if (q.filters.query || q.filters.participant || q.type === 'next') return;
    // 時間已解析出來，只檢查剩下的字是否確實是同一種清單問句。
    const body = terms.replace(/的空([档闲])/,'空$1');
    parsed = listQuestion('今天'+body,ctx);
    if (parsed?.name !== name) return;
  }
  if (invalid) return {name,error:'這個日期不存在。請核對年、月、日再查一次。'};
  const args = name === 'list_tasks' ? taskArgs(q,parsed?.args) : calendarArgs(q,text,env);
  if (parsed?.args.remaining) args.remaining = true;
  return {name,args};
}

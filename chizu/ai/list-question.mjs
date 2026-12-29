// 只辨識整句都在問清單的情形。留下任何其他主題（如「閱讀習慣講座」），
// 就交還一般規則。這樣不必靠習慣、待辦與日程三個模組的註冊順序決定。
import { fold } from '../text/hans.mjs';
import { addDays, makeEnv, monthLast, shiftMonth, ymd, PART_HOURS } from '../nl/env.mjs';

const SUBJECT = /习惯|待办(?:事项)?|代办(?:事项)?|任务/;
const DAY = /大前天|大后天|今天|今日|现在|明天|明日|后天|昨天|昨日|前天/;
const NAMED = /(上上|下下|这|本|上|下)?(?:周|星期|礼拜)([一二三四五六日天1-7末])(?:[到至](?:周|星期|礼拜)?([一二三四五六日天1-7]))?/;
const MONTH = /(?:上|下|这|本)(?:个)?月/;
const EXPLICIT = /\d{4}[-./年]\d{1,2}[-./月]\d{1,2}[日号]?/;
const WEEK = /(?:上上|下下|这|本|上|下)(?:周|星期|礼拜)|(?:未来|接下来)(?:七|7)天/;
const periodOf = s => s.match(NAMED)?.[0] || s.match(WEEK)?.[0] || s.match(MONTH)?.[0] || s.match(EXPLICIT)?.[0];
const STATUS = /还?没(?:有)?(?:打卡|完成|做完|做)|(?:尚?未|待)(?:打卡|完成|做完|做)|(?:还?需|还)?要(?:做|完成|打卡|处理)|已经?(?:打卡|完成|做完)了?|做(?:了|过)(?=哪些|什么|多少|几|的)|(?:打卡|做完|完成)(?:了|的|(?=哪些|什么|多少))|过期|逾期|未排期|没排期/;
const REQUEST = /^(?:请问|请|麻烦|可以|能否|能)?(?:帮我|替我)?(?:列出|显示|查看|看看|看一下|看|查询|查一下|查查|查|找一下|找找|找|告诉我|列一下)/;
const ASK = /哪些|什么|多少|几[个项件]|还剩|有没有|如何|怎么样|清单|列表|进度|状况|情况|呢|吗|\?/;
const OFFSET = { 大前天:-3, 大后天:3, 前天:-2, 昨日:-1, 昨天:-1, 明天:1, 明日:1, 后天:2 };

// 只換問法及範圍詞，最後仍要通過整句檢查。多出的名字、地點和金額不會被丟棄。
function wording(text) {
  const s = text.normalize('NFKC').toLowerCase().replace(/[。!.]+$/, '');
  if (/\b(?:tasks?|habits?|to-?dos?)\b/.test(s)) {
    if (!/^(?:please |can you |could you )?(?:what|which|show|list|tell me|how many|are there)\b|\?$/.test(s)) return '';
    return s.replace(/\b(?:what|which|show|list|tell me|how many|are there)\b/g, '哪些')
      .replace(/\b(?:today|tomorrow|yesterday)(?:['’]s)?\b/g, word => word.startsWith('today') ? '今天' : word.startsWith('tomorrow') ? '明天' : '昨天')
      .replace(/\b(?:this )?(morning|afternoon|evening)\b/g, (_,period) => ({morning:'上午',afternoon:'下午',evening:'晚上'})[period])
      .replace(/\bthis week\b/g, '本周').replace(/\bnext week\b/g, '下周').replace(/\bnext (?:7|seven) days\b/g, '未来七天')
      .replace(/\b(?:haven['’]t (?:i )?(?:done|finished|completed)|not (?:done|finished|completed)|incomplete|still to do|remaining|left|pending|undone)\b/g, '没做')
      .replace(/\b(?:done|finished|completed|did i (?:finish|complete|do))\b/g, '已完成')
      .replace(/\boverdue\b/g, '过期').replace(/\bunscheduled\b/g, '未排期')
      .replace(/\bhabits?\b/g, '习惯').replace(/\b(?:tasks?|to-?dos?)\b/g, '任务')
      .replace(/\b(?:please|can|could|you|i|my|me|the|any|do|are|is|have|still|due|for|in|on|to)\b|\s/g, '');
  }
  const compact = s.replace(/\s/g, '');
  if (/[ぁ-ヿ]/.test(compact)) return compact
    .replace(/明日/g,'明天').replace(/今日/g,'今天').replace(/昨日/g,'昨天').replace(/今週/g,'本周').replace(/来週/g,'下周')
    .replace(/(?:まだ)?(?:やっていない|終わっていない|未完了|残っている|残り)/g,'没做').replace(/完了した|完了済み|終わった/g,'已完成')
    .replace(/午前/g,'上午').replace(/午後/g,'下午').replace(/夜/g,'晚上')
    .replace(/習慣/g,'习惯').replace(/タスク|やること/g,'任务').replace(/一覧/g,'清单')
    .replace(/教えて|見せて|表示|何|どれ/g,'哪些').replace(/ください|ですか|ますか|[のはがをに]/g,'');
  if (/[가-힣]/.test(compact)) return compact
    .replace(/내일/g,'明天').replace(/오늘/g,'今天').replace(/어제/g,'昨天').replace(/이번주/g,'本周').replace(/다음주/g,'下周')
    .replace(/(?:아직)?(?:안한|하지않은|미완료|남은)/g,'没做').replace(/완료한|끝낸/g,'已完成')
    .replace(/오전/g,'上午').replace(/오후/g,'下午').replace(/저녁/g,'晚上')
    .replace(/습관/g,'习惯').replace(/할일|작업/g,'任务').replace(/목록/g,'清单')
    .replace(/보여줘|보여주세요|알려줘|알려주세요|뭐야|뭔가요|뭐가있어/g,'哪些').replace(/[은는이가을를에요]/g,'');
  return expandDay(fold(compact));
}

// 限定完整、單純的日程問句。人名、標題、指定時刻和多重條件仍由完整日程解析器處理。
export function dayRange(ctx, day, week) {
  const { today, wd, y, m } = makeEnv(ctx);
  if (!week) {
    const d = addDays(today,OFFSET[day] || 0);
    return { from:d,to:d };
  }
  if (EXPLICIT.test(week)) {
    const date = ymd(...week.match(/\d+/g).map(Number));
    if (date) return {from:date,to:date};
    return null;
  }
  if (MONTH.test(week)) {
    const {y:year,m:month} = shiftMonth(y,m,week[0]==='上' ? -1 : week[0]==='下' ? 1 : 0);
    return {from:ymd(year,month,1),to:monthLast(year,month)};
  }
  const first = Number.isInteger(ctx.weekStart) && ctx.weekStart >= 0 && ctx.weekStart <= 7 ? ctx.weekStart : 1;
  const shift = week.startsWith('上上') ? -14 : week.startsWith('下下') ? 14 :
    week.startsWith('上') ? -7 : week.startsWith('下') ? 7 : 0;
  const delta = /^(未来|接下来)/.test(week) ? 0 : shift - (wd - first + 7) % 7;
  const named = week.match(NAMED);
  if (named) {
    const digit = d => d === '天' ? 7 : Number(d) || ' 一二三四五六日'.indexOf(d);
    const weekend = named[2] === '末', start = weekend ? 6 : digit(named[2]);
    const last = weekend ? 7 : named[3] ? digit(named[3]) : start;
    const days = (last - start + 7) % 7;
    // 沒有「本週／下週」的星期取最近一次，週末已經開始時保留今天。
    const ahead = (start - wd + 7) % 7;
    const offset = named[1] ? delta + (start - first + 7) % 7 : ahead && ahead + days >= 7 ? ahead - 7 : ahead;
    const from = addDays(today,offset);
    return { from:offset < 0 && !named[1] ? today : from, to:addDays(from,days) };
  }
  const from = addDays(today,delta);
  return { from,to:addDays(from,6) };
}

const expandDay = s => s.replace(/^(我)?(?:目前|此刻)/,(_,me)=>(me || '')+'现在').replace(/([今明昨])([早晚])/,(m,d,t)=>d+'天'+(t==='早'?'早上':'晚上'));
const PART = /凌晨|上午|早上|中午|下午|晚上/;
const partOfDay = { 凌晨:'dawn', 早上:'am', 上午:'am', 中午:'noon', 下午:'pm', 晚上:'night' };
function calendarQuestion(input, ctx) {
  if (!/行程|日程|安排|有.{0,4}事|空[檔档閒闲]|有空|空不空|calendar|schedule|events?|free|予定|일정/i.test(input)) return;
  let raw = input.normalize('NFKC').trim().toLowerCase().replace(/[。.!?]+$/,'');
  if (/[a-z]/.test(raw)) {
    // 只接受完整的查詢形式，保留「schedule a meeting」這樣的新增要求。
    const m = raw.match(/^(?:what(?:['’]s| is) (?:on )?(?:my )?(?:calendar|schedule)|what events do i have|show (?:me )?(?:my )?(?:calendar|schedule)|am i free|when am i free) (today|tomorrow|yesterday|this week|next week|(?:right )?now)(?: (morning|afternoon|evening))?$/);
    if (!m) return;
    raw = ({today:'今天',tomorrow:'明天',yesterday:'昨天','this week':'本周','next week':'下周',now:'现在','right now':'现在'})[m[1]] +
      ({morning:'上午',afternoon:'下午',evening:'晚上'}[m[2]] || '') + (/free/.test(raw) ? '有空吗' : '有什么行程');
  } else if (raw.includes('予定')) {
    raw = raw.replace(/\s/g,'').replace(/^(今日|明日|昨日|今週|来週)の?(午前|午後)?の?予定(?:は|を見せて|を教えて)?(?:ください)?$/,(s,d,p)=>
      ({今日:'今天',明日:'明天',昨日:'昨天',今週:'本周',来週:'下周'})[d]+(p === '午前' ? '上午' : p ? '下午' : '')+'有什么行程');
  } else if (raw.includes('일정')) {
    raw = raw.replace(/\s/g,'').replace(/^(오늘|내일|어제|이번주|다음주)(오전|오후)?일정(?:은|이뭐야|을?알려줘|을?보여줘)?$/,(s,d,p)=>
      ({오늘:'今天',내일:'明天',어제:'昨天',이번주:'本周',다음주:'下周'})[d]+(p==='오전' ? '上午' : p ? '下午' : '')+'有什么行程');
  }
  const s = expandDay(fold(raw.replace(/\s/g,''))).replace(/^请问/,'').replace(REQUEST,'').replace(/^(?:我的?)/,'');
  const day = s.match(DAY)?.[0], week = periodOf(s);
  if ((!day && !week) || (week && day)) return;
  const body = s.replace(DAY,'').replace(week || '','');
  const part = body.match(PART)?.[0];
  const tail = body.replace(part || '', '').replace(/^(?:的|我的?)/,'');
  const free = /^(?:有没有空(?:档|闲)?|有空|空不空|(?:有|还有)?(?:什么|哪些|多少)?(?:空档|空闲时间))(?:吗|呢)?$/.test(tail);
  if (!free && !/^(?:(?:还?有)?(?:什么|哪些|哪?几项|哪?几个)|有没有)?(?:行程|日程|安排|事情?)(?:有(?:什么|哪些)|吗|呢)?$/.test(tail)) return;
  const current = day === '现在';
  if (current && part) return;
  const args = current ? {current:true} : dayRange({ ...ctx, tz:ctx.calendarTz || ctx.tz },day,week);
  if (!args) return;
  if (part) [args.after,args.before] = PART_HOURS[partOfDay[part]];
  if (free) return { name:'find_free_time',args:{ ...args,durationMin:60 } };
  if (!tail.includes('哪') && /几项|几个/.test(tail)) args.count = true;
  if (/^(今天|今日)$/.test(day) && /还有/.test(tail)) args.remaining = true;
  return { name:'list_events',args:{ ...args,limit:40 } };
}

// 簡報只接受明確的整句查詢。保留「明天做簡報」或「簡報 80 元」給建立流程。
function dailyQuestion(text) {
  if (!/簡報|简报|安排|(?:日程|行程).*[待代][辦办]|[待代][辦办].*(?:日程|行程)|briefing|(?:events|calendar|schedule).*tasks|tasks.*(?:events|calendar|schedule)|予定と|일정과/i.test(text)) return;
  const raw = text.normalize('NFKC').trim().toLowerCase().replace(/[。.!?]+$/,'');
  let tomorrow = false;
  if (/[a-z]/.test(raw)) {
    const m = raw.match(/^(?:please )?(?:(?:show|give) me |list |what are )?(?:my )?(today|tomorrow)['’]s (?:briefing|(?:events|calendar|schedule) and tasks|tasks and (?:events|calendar|schedule))$/)
      || raw.match(/^(?:please )?(?:(?:show|give) me |list |what are )?(?:my )?(?:briefing|(?:events|calendar|schedule) and tasks|tasks and (?:events|calendar|schedule)) (?:for )?(today|tomorrow)$/)
      || raw.match(/^(?:please )?(?:(?:show|give) me )?(?:my )?(?:daily|morning) briefing(?: for (today|tomorrow))?$/);
    if (!m) return;
    tomorrow = m[1] === 'tomorrow';
  } else if (/予定と|일정과/.test(raw)) {
    const s = raw.replace(/\s/g,'');
    if (!/^(?:(?:今日|明日)の予定と(?:タスク|やること)(?:を教えて)?|(?:오늘|내일)(?:의)?일정과할일(?:을?알려줘)?)$/.test(s)) return;
    tomorrow = /明日|내일/.test(s);
  } else {
    const s = fold(raw).replace(/\s/g,'').replace(/^(?:请问|麻烦|请)?(?:帮我|替我)?(?:显示|查看|看一下|看看|看|列出|告诉我|给我)?(?:我的?)?/,'');
    const m = s.match(/^(今天|今日|明天|明日|晨间|每日)(?:的)?(简报|(?:有哪些|有什么|还有什么|还有哪些)?安排(?:有哪些|有什么)?|(?:有什么事\?列出|有哪些|有什么)?(?:(?:日程|行程)(?:和|与|及|、)待办|待办(?:和|与|及|、)(?:日程|行程))(?:有哪些|有什么)?)(?:吗|呢)?$/);
    if (!m || /晨间|每日/.test(m[1]) && m[2] !== '简报') return;
    tomorrow = /明/.test(m[1]);
  }
  return {name:'daily_brief',args:tomorrow ? {when:'tomorrow'} : {}};
}

export function listQuestion(text, ctx) {
  if (text.length > 80 || /[\n\r\u2028\u2029]/.test(text)) return;
  const combined = dailyQuestion(text);
  if (combined) return combined;
  if (!/習慣|习惯|任務|任务|[待代][办辦]|task|habit|to-?do|タスク|やること|할\s*일|습관|작업/i.test(text)) return calendarQuestion(text,ctx);
  const s = wording(text);
  const topic = s.match(SUBJECT)?.[0];
  if (!topic) return;
  const habit = topic === '习惯';
  const day = s.match(DAY)?.[0], week = periodOf(s);
  const part = s.match(PART)?.[0];
  if (week && (habit || day) || habit && part) return;
  // 先去掉主題，「待辦」的「待」本身不是進度。拒絕多個日期、狀態或工具。
  const body = s.replace(SUBJECT, '').replace(REQUEST, '').replace(DAY, '').replace(week || '', '').replace(PART, '');
  const status = body.match(STATUS)?.[0] || body.match(/还?剩下?/)?.[0];
  if (!REQUEST.test(s) && !ASK.test(s) && (status || habit || !day && !week)) return;
  if (body.replace(STATUS, '').replace(/还?剩下?/, '').replace(/请问|哪些|什么|多少|哪?几[个项件]|如何|怎么样|清单|列表|进度|状况|情况|有没有|我|的|还有|有|呢|吗|\?/g, '')) return;

  const completed = !!status && /^(?:已|打卡|做完|做了|做过|完成)/.test(status);
  const offset = OFFSET[day];
  const date = offset ? addDays(makeEnv(ctx).today, offset) : null;
  if (habit) {
    if (status && /期/.test(status)) return;
    const args = date ? { date } : {};
    if (completed) args.completed = true;
    else if (status) args.left = true;
    return { name: 'list_habits', args };
  }
  if (status && /期/.test(status)) {
    if (week || date || part) return;
    return { name:'list_tasks', args:{ when:/排/.test(status) ? 'someday' : 'late' } };
  }
  const args = { when:date || 'today' };
  if (week) {
    const dates = dayRange(ctx,day,week);
    if (!dates) return;
    const {from,to} = dates;
    args.when = from;
    if (to !== from) args.until = to;
  }
  if (!body.includes('哪') && /多少|几[个项件]/.test(body)) args.count = true;
  if (part) [args.after,args.before] = PART_HOURS[partOfDay[part]];
  if (completed) {
    if (args.when === 'today') args.when = 'done';
    else args.completed = true;
  }
  return { name:'list_tasks', args };
}

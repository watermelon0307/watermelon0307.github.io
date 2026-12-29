// 只辨識整句都在問清單的情形。留下任何其他主題（如「閱讀習慣講座」），
// 就交還一般規則。這樣不必靠習慣、待辦與日程三個模組的註冊順序決定。
import { fold } from '../text/hans.mjs';
import { addDays, makeEnv } from '../nl/env.mjs';

const SUBJECT = /习惯|待办(?:事项)?|代办(?:事项)?|任务/;
const DAY = /今天|今日|现在|明天|明日|后天|昨天|昨日|前天/;
const WEEK = /(?:这|本|下)(?:周|星期|礼拜)|(?:未来|接下来)(?:七|7)天/;
const STATUS = /还?没(?:有)?(?:打卡|完成|做完|做)|(?:尚?未|待)(?:打卡|完成|做完|做)|(?:还?需|还)?要(?:做|完成|打卡|处理)|已经?(?:打卡|完成|做完)了?|(?:打卡|做完|完成)(?:了|的|(?=哪些|什么|多少))|过期|逾期|未排期|没排期/;
const REQUEST = /^(?:请问|请|麻烦|可以)?(?:帮我|替我)?(?:列出|显示|查看|看看|看一下|看|查询|查一下|查查|查|告诉我|列一下)/;
const ASK = /哪些|什么|多少|几[个项件]|还剩|有没有|如何|怎么样|清单|列表|进度|状况|情况|呢|吗|\?/;
const OFFSET = { 前天:-2, 昨日:-1, 昨天:-1, 明天:1, 明日:1, 后天:2 };

// 只換問法及範圍詞，最後仍要通過整句檢查。多出的名字、地點和金額不會被丟棄。
function wording(text) {
  const s = text.normalize('NFKC').toLowerCase().replace(/[。!.]+$/, '');
  if (/\b(?:tasks?|habits?|to-?dos?)\b/.test(s)) {
    if (!/^(?:please |can you |could you )?(?:what|which|show|list|tell me|how many|are there)\b|\?$/.test(s)) return '';
    return s.replace(/\b(?:what|which|show|list|tell me|how many|are there)\b/g, '哪些')
      .replace(/\b(?:today|tomorrow|yesterday)(?:['’]s)?\b/g, word => word.startsWith('today') ? '今天' : word.startsWith('tomorrow') ? '明天' : '昨天')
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
    .replace(/習慣/g,'习惯').replace(/タスク|やること/g,'任务').replace(/一覧/g,'清单')
    .replace(/教えて|見せて|表示|何|どれ/g,'哪些').replace(/ください|ですか|ますか|[のはがをに]/g,'');
  if (/[가-힣]/.test(compact)) return compact
    .replace(/내일/g,'明天').replace(/오늘/g,'今天').replace(/어제/g,'昨天').replace(/이번주/g,'本周').replace(/다음주/g,'下周')
    .replace(/(?:아직)?(?:안한|하지않은|미완료|남은)/g,'没做').replace(/완료한|끝낸/g,'已完成')
    .replace(/습관/g,'习惯').replace(/할일|작업/g,'任务').replace(/목록/g,'清单')
    .replace(/보여줘|보여주세요|알려줘|알려주세요|뭐야|뭔가요|뭐가있어/g,'哪些').replace(/[은는이가을를에요]/g,'');
  return fold(compact);
}

export function listQuestion(text, ctx) {
  if (text.length > 80 || /[\n\r]/.test(text) || !/習慣|习惯|任務|任务|[待代][办辦]|task|habit|to-?do|タスク|やること|할\s*일|습관|작업/i.test(text)) return;
  const s = wording(text);
  const topic = s.match(SUBJECT)?.[0];
  if (!topic) return;
  const habit = topic === '习惯';
  const day = s.match(DAY)?.[0], week = s.match(WEEK)?.[0];
  if (week && (habit || day)) return;
  // 先去掉主題，「待辦」的「待」本身不是進度。拒絕多個日期、狀態或工具。
  const body = s.replace(SUBJECT, '').replace(REQUEST, '').replace(DAY, '').replace(WEEK, '');
  const status = body.match(STATUS)?.[0] || body.match(/还?剩下?/)?.[0];
  if (!REQUEST.test(s) && !ASK.test(s) && (status || habit || !day && !week)) return;
  if (body.replace(STATUS, '').replace(/还?剩下?/, '').replace(/请问|哪些|什么|多少|几[个项件]|如何|怎么样|清单|列表|进度|状况|情况|有没有|我|的|还有|有|呢|吗|\?/g, '')) return;

  const completed = !!status && /^(?:已|打卡|做完|完成)/.test(status);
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
    if (week || date) return;
    return { name:'list_tasks', args:{ when:/排/.test(status) ? 'someday' : 'late' } };
  }
  const args = { when:date || 'today' };
  if (week) {
    const { today, wd } = makeEnv(ctx);
    const first = Number.isInteger(ctx.weekStart) && ctx.weekStart >= 0 && ctx.weekStart <= 7 ? ctx.weekStart : 1;
    const delta = /天$/.test(week) ? 0 : (week.startsWith('下') ? 7 : 0) - (wd - first + 7) % 7;
    args.when = addDays(today, delta);
    args.until = addDays(args.when, 6);
  }
  if (completed) {
    if (args.when === 'today') args.when = 'done';
    else args.completed = true;
  }
  return { name:'list_tasks', args };
}

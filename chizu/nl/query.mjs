// parseQuery：「明天有什麼行程」「這週哪天有空」「下個月有幾個會議」→ 要查什麼、哪段時間。不是在問行程就回 null。
// parseWhen：只要時間的地方用（日期欄位打字、快速改期）。
import { fold, R, G } from './fold.mjs';
import { tighten } from './space.mjs';
import { makeEnv, addDays } from './env.mjs';
import { analyse } from './schedule.mjs';
import { resolve } from './resolve.mjs';
import { mergeWhen, cover, USED, asksSomeone } from './when.mjs';
import { dayKind } from './clock.mjs';
import { findPeople } from './who.mjs';
import { cleanTitle, piece, guessKind } from './title.mjs';
import { startsAction, EVENT_WORD } from './lexicon.mjs';

const whenOf = (input) => input.groups.reduce((a, g) => (g.except ? a : a ? mergeWhen(a, g, input.key) ?? a : g), null);

// ---- 時間範圍 ----
const PART_HOURS = { dawn: ['00:00', '06:00'], am: ['06:00', '12:00'], noon: ['11:00', '14:00'], pm: ['12:00', '18:00'], night: ['18:00', '23:59'], late: ['21:00', '23:59'] };
function rangeOf(w, env, type) {
  const open = { from: env.today, to: type === 'free' ? addDays(env.today, 6) : type === 'list' ? env.today : null };
  if (!w) return open;
  if (w.period?.ahead) return { from: env.today, to: addDays(env.today, daysOf(w.period) - 1) };
  if (w.weekdays) return weekdayRange(w.weekdays, env) ?? open;
  const r = resolve(w, env, { kind: 'reminder', title: '', phrase: '', prev: null }), span = w.span;
  if (span) return { from: type === 'free' && span.a < env.today ? env.today : span.a, to: w.endDate?.b ?? w.endDate?.date ?? span.b };
  // 「晚上七點之後有事嗎」：只說時段就是在問今天；「哪天晚上有空」才往後看
  if (!r.date) return (w.clock || w.part) && !w.someday && type !== 'next' ? { from: env.today, to: env.today } : open;
  // 「聖誕節前還有幾個會」：從今天數到那天；節日當天不算
  if (w.deadline) return { from: env.today < r.date ? env.today : r.date, to: w.date?.say === 'fest' && r.date > env.today ? addDays(r.date, -1) : r.date };
  const last = w.endDate?.b ?? w.endDate?.date ?? w.date?.endDate ?? (w.days ? addDays(r.date, w.days - 1) : r.date);
  return { from: r.date, to: last < r.date ? r.date : last };
}
const daysOf = ({ n, unit }) => n * ({ day: 1, week: 7, month: 30, year: 365 }[unit] ?? 1);
const WEEK_SHIFT = { 下: 7, 下下: 14, 上: -7 };
function weekdayRange({ days, prefix }, env) {
  const monday = addDays(env.today, 1 - env.wd + (WEEK_SHIFT[prefix] ?? 0)), from = addDays(monday, days[0] - 1), to = addDays(monday, days[days.length - 1] - 1);
  // 沒說哪一週而這週已經過完：指下一週
  return !prefix && to < env.today ? { from: addDays(from, 7), to: addDays(to, 7) } : { from: prefix || from >= env.today ? from : env.today, to };
}
function hoursOf(w, env) {
  if (!w) return {};
  if (w.clock) { const r = resolve(w, env, { kind: 'event', title: '', phrase: '', prev: null }); return r.start ? { timeFrom: r.start, timeTo: r.end } : { ...(r.notBefore ? { timeFrom: r.notBefore } : null), ...(r.notAfter ? { timeTo: r.notAfter } : null) }; }
  const hours = w.part && PART_HOURS[dayKind(w.part)];
  return hours ? { timeFrom: hours[0], timeTo: hours[1] } : {};
}

// ---- 問的是哪一種 ----
const ASK_END = '(?:嗎|呢|啊|呀|咧|\\?|\\s|[,。!~])*$', FREE = [
  R`(?:有沒有|有|是不是|會不會)?(?:空檔|空閒(?:時間)?|空的時間|有空|沒事|沒空|空著|閒著)(?:的?(?:時間|時段|日子|地方))?\s*(?:可以)?.{0,8}?${ASK_END}`, R`(?:哪|那|什麼)(?:一?天(?![空氣])|幾天|個?時[候段間]|時|些時間)(?:[\s\ue001的]|比較|還|會|是|我|都)*(?:有空|沒事|空著|空|閒|可以|方便)`, /\b(?:am i|are we) (?:free|available|busy)\b|\bfree (?:time|slots?)\b|\bwhen (?:am|are) (?:i|we) (?:free|available)\b|\bany (?:free|open) (?:time|slots?)\b/
], NOT_FREE = R`有空(?:再|的話|時|的時候|就|來|可以|記得|幫|去)|(?:如果|要是|等).{0,4}有空|找空|空檔時`;
const COUNT = R`(?:還)?(?:有|剩|剩下|共|要(?:開|上|做)?)?(?:幾(?![點號月時歲])|多少)(?:個|場|堂|件|次|項|則|筆|節|天)?(.{0,12}?)(?:(?:還)?(沒做完?|沒完成|未完成|要做|要處理)|(?:已經)?(做完|完成)(?:了)?)?${ASK_END}`, COUNT_EN = /\bhow many ([a-z ]+?)(?: do i have| are there| left)?(?=\s*(?:\ue001|\?|$))/;
const NEXT = [R`(?:下一?[個場堂件項]|接下來|再來|等一下|待會)(?:的)?(行程|日程|會議|事情?|活動|課|約|待辦|安排)?(?:是|要|有|會|在|做|幹)*(?:什麼(?:時候|事|行程)?|啥|哪|幾點|幹嘛|呢)?${ASK_END}`, /^\s*(?:what'?s|what is) (?:next|up next|coming up)\b|\bnext (?:event|meeting|appointment|thing)\b/];
// 「明天第一個行程是什麼」：那段時間裡最早的一件；「今天最後一個會幾點結束」要整天列出來才知道
const EDGE_ONE = R`(第|最後)一[個場堂件](行程|日程|會議?|事情?|活動|課|約|待辦|安排)(?:是|要|在|會)*(?:什麼(?:時候)?|哪[個裡]|幾點|啥)?(?:開始|結束|下課)?${ASK_END}`;
const BUSY = R`^[\s\ue001的]*(?:我們?)?(?:[那這]一?[天日週個月]*)?(?:會不會很?)?忙(?:不忙)?${ASK_END}`, WHERE_IS = R`^(.{1,20}?)(?:是|要|約|辦|會)*(?:在|去)(?:哪裡?|哪兒|什麼地方|幾樓|哪一?[間個家棟])[^,。]{0,6}?${ASK_END}`;
// 「上次看牙醫是什麼時候」：往回找一年
const LAST_TIME = R`^(?:我們?)?(?:上一?次|最近一次|前一次)(.{1,16}?)(?:是|在)*(?:什麼時候|幾[月號]|哪一?天|何時|多久以?前|多久了)${ASK_END}`;
const WHEN_IS = R`^(.{1,20}?)(?:是|在|的時間是?)*(?:什麼時候|幾月幾[號日]|哪一?天|幾[號點]|何時|星期幾|週幾|禮拜幾)(?:開始|要去|要開|舉行)?${ASK_END}`, WHEN_IS_EN = /^\s*when(?:'s| is| are)\s+(?:my |the |our )?(?:next )?([a-z][a-z0-9 ]+?)\s*\??$/;
const LIST = [
  R`(?:有|還有|有沒有|還?剩下?|要|得|該)(?:哪些|什麼|啥|哪幾[個件項場堂])(?:行程|日程|安排|活動|事情?|計[畫劃]|約|要做|要做的事|要忙)?`, R`(?:要|會)(?:幹嘛|幹麻|做什麼|做啥|忙什麼|忙啥)`, R`(?:做|完成|忙|安排|參加)(?:了|過)(?:些)?(?:哪些|哪幾[個件項場堂]|什麼|啥|事)(?:事情?)?`, R`^(?:.{0,3}?(?:看|查|列|告訴|給|顯示|秀|說)(?:一下|看看?|出|我|詢)*)?\s*(?:我|我們)?\s*[\ue001\s的]*(?:還有|剩下)?(?:所有|全部)?(?:的)?(行程表?|日程表?|安排|待辦(?:事項|清單)?|會議|活動|行事曆|課表|課|計[畫劃])(?:有哪些|是什麼|呢|吧)?${ASK_END}`,
  /\bwhat(?:'s| is| do i have| are| have i got)\b.*(?:\ue001|schedule|calendar|agenda|plans?|to do|todo)|\b(?:show|list|see)\b.*\b(?:schedule|calendar|agenda|events?|meetings?|tasks?)\b|\bdo i have (?:any(?:thing)?|a)\b/
], ANY_OF = R`(?:有沒有|是不是有|有無)(.{1,16}?)${ASK_END}`, YES_NO = R`^[\s\ue001]*(?:我|我們)?(?:是不是|是否|要不要|有)?(?:要|得|會(?![議談計面]))?(.{1,12}?)(?:嗎|\?)[\s?]*$`;
// 「這個月要繳哪些費用」找「繳」；「下週要見哪些客戶」找「客戶」
const DO_WHAT = R`^[\s\ue001的]*(?:我們?)?(?:還|都)?(?:有|要|得|該|需要|必須)+([^\s\ue001,。有要做忙幹]{1,3}?)(?:哪些|什麼|哪幾[個件項場堂筆])(.{0,8}?)${ASK_END}`, VAGUE_THING = R`^(?:的)?(?:費用|東西|事情?|錢|人|地方|項目|帳單|資料|物品)$`;
const TASKS = R`^(?:的)?(?:待辦(?:事項|清單)?|代辦(?:事項)?|任務|todo|to-do|tasks?|事項)`, REMINDERS = R`^(?:的)?提醒`, ANYTHING = R`^(?:的|其他|別的|重要的?|什麼|哪些|任何)*(?:行程表?|日程表?|安排|事情?|活動|約|計[畫劃]|行事曆|要做的事?|要忙|things?|events?|plans?|appointments?|to do|日子|[那這]?一?天|很?忙)*$`, UNDONE = R`沒做|沒完成|未完成|還沒`, IS_DONE = R`做完|已完成|完成了`;

/** 問的東西：待辦、跟誰、關鍵字。 */
const WHOSE = R`^(?:[\s\ue001]|我們?的?|下一?次|下一?[堂個場](?!月|禮拜|星期|週)|這次|最近的?一?[次個場堂]|最近的|[那這]一?[場個次堂件]|的)+`;
const LOOK_AT = R`^\s*(?:(?:給|讓|幫)我)?(?:看一?下|看看?|查一?下|查|列出)(?=我|[\s\ue001]|$)`;                         // 「看我上週三做了什麼」：看我不是要找的名稱
function subject(text, key, from, to) {
  const look = LOOK_AT.exec(key.slice(from, to)); if (look) from += look[0].length;
  // 「我的下一堂課」「那場面試」問的是課、面試
  const whose = WHOSE.exec(key.slice(from, to));
  if (whose && (whose[0].length < to - from || /^[\s\ue001]*(?:我們?|的|[\s\ue001])+$/.test(whose[0]))) from += whose[0].length;   // 只剩「我」：什麼都沒指定
  const s = key.slice(from, to), out = {};
  if (UNDONE.test(s)) out.status = 'todo'; else if (IS_DONE.test(s)) out.status = 'done';
  const people = findPeople(key, from, to, text);
  if (people.length) { out.participant = text.slice(people[0].from, people[0].to); if (/^(?:的)?(?:约|行程|会议|活动|饭局|事|会|聚会)?[\s?吗]*$/.test(key.slice(people[people.length - 1].to, to))) return out; }
  const t = cleanTitle([piece(text, key.replaceAll(USED, ' '), from, to)]);
  if (TASKS.test(t.key)) out.kind = 'task'; else if (REMINDERS.test(t.key)) out.kind = 'reminder'; else if (!ANYTHING.test(t.key) && !out.participant) out.query = t.raw;
  return out;
}
const at = (m, group) => { const i = m.index + m[0].indexOf(m[group]); return [i, i + m[group].length]; };

// 「哪天」「有空」平常是「還沒決定哪天」的意思，在問句裡卻正是要問的東西，所以放回來
function askable({ plain, key, groups }) {
  let out = plain;
  // 「列出這個月的行程」：問句裡的日期都是在說哪段時間
  for (const g of groups) if (g.soft && (g.span || g.date?.say !== 'fest')) out = cover(out, g.from, g.to);
  for (const [tok] of groups.flatMap((g) => g.toks)) if (tok.t === 'someday') out = out.slice(0, tok.from) + key.slice(tok.from, tok.to) + out.slice(tok.to);
  return out;
}
// 「還沒完成的待辦」「已經做完的事」
const BY_STATUS = R`^(?:幫我)?(?:看|列出?|查|找|顯示|有哪些|還有|有)*[\s\ue001的]*(?:我們?)?(?:所有|全部|還有)?(?:(還沒(?:有)?(?:做完?|完成|弄完?|處理)的|沒(?:有)?(?:做完?|完成|處理)的|未完成的?)|(?:已經?)?(?:做完|完成)(?:了)?的)(?:待辦(?:事項)?|代辦|任務|事項|事情?|工作|作業)(?:有哪些|有什麼|是什麼|呢)?${ASK_END}`;
// 「明天我要跟誰開會」
// 「找出所有跟日文有關的行程」
const ABOUT = R`^(?:幫我|請|\s)*(?:找出?|搜尋|查詢?|查一下|列出?|看看?|顯示|有沒有|有哪些|我要找|\s)*(?:所有|全部)?(?:的)?(?:(?:跟|和|與)(.{1,12}?)(?:有關|相關)|(?:關於|有關)(.{1,12}?)|(.{1,12}?)(?:相關))(?:的)?(?:行程|日程|會議|活動|事情?|待辦(?:事項)?|安排)(?:有哪些|有什麼|嗎)?${ASK_END}`;
const WITH_WHO = R`(?:跟|和|與|約了?|見)誰(.{0,8}?)${ASK_END}`;
// 「我週末可以出門嗎」問的是有沒有空；「明天可以幫我買牛奶嗎」是拜託
const CAN_I = R`^[\s\ue001的]*(?:我們?)[\s\ue001]*(?:可以|可不可以|能不能|能|有辦法|方便)(?!幫|替|請|麻煩|提醒|安排|加|取消|改)[^,。]{1,10}?(?:嗎|\?)[\s?]*$`;
// 「幾點睡覺比較健康」是一般常識，不是在問自己的行程
const GENERAL = R`為什麼|為何|怎麼(?!安排|排)|如何|比較(?:好|健康|適合|划算|便宜|快)|最(?:適合|好|健康)|才(?:對|健康|正常|好)`;
// 「今天星期幾」問的是日曆
const WHICH_DAY = R`^[\s\ue001]*(?:是)?(?:(?:星期|禮拜|週)幾|幾月?幾?號)${ASK_END}`;
const FREE_AT = R`^[\s\ue001的]*(?:我)?(?:可以|方便|行|ok|有事|沒事|空)(?:嗎|\?)[\s?]*$`, WHEN_DO = R`^[\s\ue001]*(?:我們?)?[\s\ue001]*(?:是)?(?:幾點|什麼時候|何時|哪天|哪一天|幾號)(?:要|有|去|開始|會|得)*(.{2,12}?)${ASK_END}`, DID_COUNT = R`([^\s\ue001,。我們總共已經]{1,4})了(?:幾|多少)[次個場堂件回](.{0,6}?)${ASK_END}`;
function readType(input) {
  const s = askable(input), bare = s.replaceAll(USED, ' ').trim(), { text } = input;
  if (!NOT_FREE.test(s) && FREE.some((re) => re.test(s))) return { type: 'free', filters: {} };
  if (OVERDUE.test(s)) return { type: 'list', late: true, filters: { kind: 'task', status: 'todo' } };
  if ((!input.groups.length && GENERAL.test(s)) || WHICH_DAY.test(s)) return null;
  let m = BY_STATUS.exec(s);
  if (m) return { type: 'list', wide: true, filters: { kind: 'task', status: m[1] ? 'todo' : 'done' } };
  m = ABOUT.exec(s);
  if (m) { const k = [1, 2, 3].find((n) => m[n]); return { type: 'list', wide: true, filters: { query: text.slice(...at(m, k)).trim(), ...(/待办/.test(s) ? { kind: 'task' } : null) } }; }
  m = WITH_WHO.exec(s);
  if (m) { const what = text.slice(...at(m, 1)).trim(); return { type: 'list', filters: what ? { query: what } : {} }; }
  if (input.groups.length && CAN_I.test(s)) return { type: 'free', filters: {} };
  m = EDGE_ONE.exec(s);
  if (m) return { type: m[1] === '第' ? 'next' : 'list', filters: subject(text, s, ...at(m, 2)) };
  if (input.groups.length && BUSY.test(s)) return { type: 'list', filters: {} };
  m = LAST_TIME.exec(s);
  if (m) return { type: 'list', past: true, filters: subject(text, s, ...at(m, 1)) };
  m = WHERE_IS.exec(s);
  if (m && (input.groups.length || EVENT_WORD.test(m[1]) || KNOWN_COUNT.test(m[1]))) return { type: 'next', filters: subject(text, s, ...at(m, 1)) };
  m = WHEN_IS_EN.exec(s) ?? WHEN_IS.exec(s);
  if (m && !/^(?:现在|今天|\s|\ue001)*$/.test(m[1])) return { type: 'next', filters: subject(text, s, ...at(m, 1)) };
  if (input.groups.length && FREE_AT.test(s)) return { type: 'free', filters: {} };
  m = WHEN_DO.exec(s);
  if (m && (startsAction(m[1]) || EVENT_WORD.test(m[1]))) return { type: 'next', filters: subject(text, s, ...at(m, 1)) };
  m = DID_COUNT.exec(s);
  if (m && input.groups.length) { const did = text.slice(m.index, m.index + m[1].length), what = text.slice(...at(m, 2)).trim(); return { type: 'count', filters: { query: what.length > 1 ? what : did + what } }; }
  m = COUNT.exec(s) ?? COUNT_EN.exec(s);
  // 「今年還剩幾天」數的是日子，不是行程
  if (m && !m[1] && /[几少]天/.test(m[0])) return null;
  // 「爸爸今天血壓多少」「還剩多少」：數的東西說在前面、又不是行程（會議有幾個才是），或根本沒說數什麼、也沒說哪天，都不是在問行程
  if (m && !m[1]) { const before = s.slice(0, m.index).replace(COUNT_LEAD, ''); if (before ? !(KNOWN_COUNT.test(before) || EVENT_WORD.test(before)) : !input.groups.length) m = null; }
  if (m && (input.groups.length || !m[1] || KNOWN_COUNT.test(m[1])) && !HAS_CLAUSE.test(m[1])) { const filters = subject(text, s, ...at(m, 1)); if (m[2]) filters.status = 'todo'; if (m[3]) filters.status = 'done'; return { type: 'count', filters }; }
  m = NEXT.map((re) => re.exec(s)).find(Boolean);
  if (m && !input.groups.some((g) => g.date) && bare.length <= 24) return { type: 'next', filters: m[1] ? subject(text, s, ...at(m, 1)) : {} };
  m = ANY_OF.exec(s);
  if (m && !input.groups.length && !EVENT_WORD.test(m[1]) && !KNOWN_COUNT.test(m[1])) return null;
  if (m) return { type: 'list', filters: subject(text, s, ...at(m, 1)) };
  m = DO_WHAT.exec(s);
  if (m && (input.groups.length || /要|该|得/.test(m[0])) && startsAction(m[1])) { const what = m[2].trim(); return { type: 'list', filters: { query: !what || VAGUE_THING.test(what) ? text.slice(...at(m, 1)) : text.slice(...at(m, 2)).trim() } }; }
  m = LIST.map((re) => re.exec(s)).find(Boolean);
  if (m && (m[1] || input.groups.length || (ASKING.test(s) && ABOUT_ME.test(s.slice(m.index))))) { const filters = subject(text, s, ...(m[1] ? at(m, 1) : aboutWhat(s, m))); if (FINISHED.test(m[0])) filters.status = 'done'; return { type: 'list', filters }; }
  m = input.groups.length ? YES_NO.exec(s) : null;
  return m && !NOT_YES_NO.test(s) && MINE.test(m[0]) ? { type: 'list', filters: subject(text, s, ...at(m, 1)) } : null;
}
// 「明天會下雨嗎」「明天股市會漲嗎」不是在問行程
const MINE = R`^[\s\ue001的]*(?:我們?)?[\s\ue001]*(?:[那這]一?[天日週個月]*)?(?:是不是|是否|要不要|很|會|還)*(?:有|要|得|需要|忙)|(?:行程|會議|活動|約|課|班|安排|待辦)(?:嗎|\?)`;
// 沒說時間時，要真的在問自己的事：「有什麼好看的電影」不算
const ABOUT_ME = R`^(?:有|還有|有沒有|還?剩下?|要|得|該)?(?:哪些|什麼|啥|哪幾[個件項場堂])(?:的|重要|緊急|其他|別的)*(?:行程|日程|安排|活動|事情?|計[畫劃]|約|會議?|待辦|任務|提醒|要[做忙]|沒[做完]|還沒|課|$|[\s?嗎呢])|幹嘛|做什麼|忙什麼|calendar|schedule|agenda|do i have|to do`;
const FINISHED = R`^完成[了過]`, COUNT_LEAD = G`[\s\ue001的]|我們?|一共|總共|全部|總計|到底|現在|目前|還|都|是`;
const OVERDUE = R`(?:過期|逾期|遲交|超過期限|拖延|overdue)(?:了)?(?:的)?\s?(?:待辦(?:事項)?|代辦|任務|事項|事情?|作業|tasks?)`;
// 「有哪些會議」問的在後面，「明天的會議有哪些」在前面
function aboutWhat(s, m) {
  const from = m.index + m[0].length, to = tail(s), before = s.slice(0, m.index).replace(R`^[\s\ue001的]*(?:我們?)?(?:的)?`, '');
  return to > from || !/[^\s\ue001]/.test(before) ? [from, to] : [m.index - before.length, m.index];
}
const tail = (s) => s.replace(R`(?:嗎|呢|啊|呀|沒做|還沒做|要做|[\s?。!~])+$`, '').length, ASKING = R`什麼|哪些|啥|嗎|呢|\?`, HAS_CLAUSE = R`[要想得]|會(?!議|$|[\s?嗎])|可以`, KNOWN_COUNT = R`會議?|行程|待辦|任務|課|約|活動|日程|事|提醒|meeting|event|task`, NOT_YES_NO = R`好嗎|可以嗎|行嗎|幫我|提醒我|安排(?!嗎|\?)`;

const FIND_ON = /^(?:(?:請|麻煩|幫我|替我|芝芝)[，,\s]*)*(?:我(?:想要?|要))?(?:找找看?|找一?下|找出來?|找|搜尋一?下?|搜一下)(?=.{2,14}的.{0,8}(?:會議?|日程|行程|活動|課|約會|聚餐)$)/;

export function parseQuery(text, ctx) {
  // 「請問明天幾點開會」的「請問」是客氣話，不是要找的東西
  const env = makeEnv(ctx), src = String(text ?? '').trim().replace(/[\s。.!！~～]+$/, '').replace(/^(?:請問|想請問|想問|問)(?:你|您|一下)*[，,\s]*(?=.{2})/, '');
  if (!src || src.length > 80) return null;
  // 「問阿哲星期六有沒有空」是要去問阿哲（一件待辦），「問一下明天有什麼行程」才是在問日曆
  if (asksSomeone(fold(String(text ?? '').trim()))) return null;
  // 「找上週三的會議」：找的是行事曆上已經有的。沒說時間的不算（「找有趣的活動」是要去做的事）
  const found = src.replace(FIND_ON, ''); if (found !== src && analyse(tighten(found).text, env).groups.length) return parseQuery(found, ctx);
  const tight = tighten(src), input = analyse(tight.text, env), asked = readType(input);
  if (!asked) return null;
  for (const k of ['query', 'participant']) if (asked.filters[k]) asked.filters[k] = tight.restore(asked.filters[k]);
  // 過期的待辦＝期限在今天以前、還沒做完的
  if (asked.late) return { type: asked.type, range: { from: addDays(env.today, -365), to: addDays(env.today, -1) }, filters: asked.filters };
  // 沒說時間的「還沒做完的事」：前後一年都算
  if (asked.wide && !input.groups.length) return { type: asked.type, range: { from: addDays(env.today, -365), to: addDays(env.today, 365) }, filters: asked.filters };
  if (asked.past) return { type: asked.type, range: { from: addDays(env.today, -365), to: env.today }, filters: asked.filters };
  const w = whenOf(input), hours = hoursOf(w, env), filters = { ...hours, ...asked.filters };
  const out = { type: asked.type, range: asked.type === 'next' && !w ? { from: env.today, to: null } : rangeOf(w, env, asked.type), filters };
  if (w?.length) { out.durationMin = w.length; if (!w.clock) return out; }
  return out;
}

export function parseWhen(text, ctx) {
  const env = makeEnv(ctx), src = String(text ?? '');
  if (!src.trim()) return null;
  const tight = tighten(src), input = analyse(tight.text, env), groups = input.groups.filter((g) => !g.except), first = groups[0];
  if (!first) return null;
  const w = groups.slice(1).reduce((a, g) => mergeWhen(a, g, input.key) ?? a, first), title = input.plain.replaceAll(USED, ' ');
  const kind = w.deadline ? 'task' : guessKind(title, w) === 'task' && !w.clock ? 'task' : 'event', r = resolve(w, env, { kind: w.span ? 'event' : kind, title, phrase: w.phrase ? tight.raw(...w.phrase).trim() : '', prev: null });
  const out = { span: trimSpan(src, tight.at(w.from), tight.at(w.to - 1) + 1) };
  if (r.date) out.date = r.date;
  const time = r.start ?? r.dueTime;
  if (time) out.time = time;
  if (r.end && (w.endClock || w.length)) { out.end = r.end; out.durationMin = r.durationMin; }
  if (r.endDate && r.endDate !== r.date) out.endDate = r.endDate;
  if (w.span) out.range = { from: w.span.a, to: w.endDate?.b ?? w.endDate?.date ?? w.span.b }; else if (out.endDate && !time) out.range = { from: r.date, to: r.endDate };
  if (r.recurrence) out.recurrence = r.recurrence;
  if (r.fuzzy.length) out.fuzzy = r.fuzzy[0];
  if (w.length && !out.durationMin) out.durationMin = w.length;
  if (w.deadline) out.deadline = true;
  if (r.asks.length) out.questions = r.asks;
  return Object.keys(out).length > 1 ? out : null;
}
function trimSpan(src, from, to) {
  while (from < to && /\s/.test(src[from])) from++;
  while (to > from && /\s/.test(src[to - 1])) to--;
  return [from, to];
}

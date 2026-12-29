// 對話才需要判斷「只是問問題」和「真的要新增」；快速建立和日曆仍可以只打標題。
// fold 保持原文字數，判斷用折疊字串，實際搜尋保留大小寫、標點和原來的繁簡。
import { dayRange } from './list-question.mjs';
import { fold } from '../text/hans.mjs';

// 只在辨認問句與搜尋詞時取下稱呼。「芝芝的筆記」「筆記：芝芝，…」仍保留全文。
export function questionBody(text) {
  return text.trim().replace(/^(?:(?:嗨|你好)[，,！!\s]*)?(?:請|请)?芝芝(?:[，,、：:！!\s]+|(?=在[嗎吗]|你[能會会是可]|請問|请问|今天|今日|現在|现在|最近|幫我|帮我))/, '');
}

// 線上對話仍由選用的模型回答。離線時先回應簡單招呼，避免搜尋私人資料。
export function localGreeting(text) {
  if (!text || text.length > 40 || /[\r\n\u2028\u2029]/.test(text)) return;
  const clean = questionBody(text) || text.trim();
  const s = fold(clean).replace(/[?.!！？。～~，,\s]+$/,'').replace(/^(.+?)[，,\s]*芝芝$/, '$1').trim().toLowerCase();
  if (/^(?:芝芝|你好[呀啊]?|哈啰|哈囉|哈喽|嗨嗨?|hi|hello|hey|在吗|早安|早上好|午安|晚上好|晚安)$/.test(s))
    return { help:true, text:/^(?:hi|hello|hey)$/.test(s) ? 'Hi! I can help you check your schedule, tasks, and notes offline.' : '你好，我是芝芝。想看今天的安排，還是找一篇筆記？' };
  if (/^(?:谢谢你?|谢啦|感谢你?|多谢|thanks|thank you)$/.test(s)) return { text:/[a-z]/.test(s) ? 'You’re welcome!' : '不客氣！' };
  if (/^(?:你是谁|你叫什么(?:名字)?|你[能会]做什么|你[能会]做些什么|你可以做些什么|你可以做什么|怎么用|怎么使用|有什么功能|使用说明|帮帮我)$/.test(s))
    return { help:true, text:'我是芝芝。離線時可以查行程、待辦和筆記。想記一件事，可以打「待辦：買牛奶」，或用「筆記：」開頭保存原文。' };
}

const polite = /^(?:请)?(?:帮我|替我|麻烦你?|请你)?\s*/;
const find = /^(?:搜寻|搜索|查找|找一下|找找|找出|查一下|查询|查看|看看|有没有)\s*/;

export function lookupText(text) {
  const raw = questionBody(String(text)), folded = fold(raw);
  const s = folded.replace(polite, '');
  const rest = s.replace(find.test(s) ? find : /^(?:找|查)(?=.)/, '');
  const query = rest.replace(/(?:在哪里?|是什么|的笔记|吗)?[？?。]*$/, '').trimEnd();
  return raw.slice(folded.length - rest.length, folded.length - rest.length + query.length).trim() || raw;
}

const instructions = /^(?:(?:新增|建立|添加|加一个|记一个)\s*(?:一[个笔件]\s*)?(?:待办|任务|日程|行程|活动)|提醒我|记得|别忘)/;
const question = /[？?]|(?:吗|呢|在哪里?|在哪儿|几点(?:开始|结束)?|几时|什么(?:时候)?|怎么[办做样]?|如何|哪[些天]|多久|多少|是不是|好不好)[啊呀啦吧哦！!。.… ]*$/;
const past = /^(?:我|我们)?(?:昨[天日早晚夜]|前天|刚刚|刚才|方才|上(?:周|星期|礼拜|个?月)|去年|[一二三四五六七八九十两\d]+\s*(?:分钟|小时|天)前)/;
function personalUpdate(s) {
  return /^(?:我|我们)?(?:今天|下午|上午|早上|中午|傍晚|晚上)?(?:喜欢|习惯|已经|刚|觉得|心情|好累|好冷|好热|好开心|好难过|好高兴|在想|想知道|想问)/.test(s)
    || /(?:了[。!！]*$|吃了|去了|看了|买了|完成了|写了|做了|喝了|看完|读完|去过)/.test(s) && !/明[天日早晚]|后天|下[周个]|之后|以后|再|记得|提醒/.test(s);
}

// 只在離線規則沒有動作時使用。近況和一般提問不應拿「今天」「看」等詞查個人資料。
export function offlineReply(text, canNote = false) {
  const greeting = localGreeting(text);
  if (greeting) return greeting;
  const raw = questionBody(text || '');
  const s = fold(raw).replace(/^请问[，,\s]*/, '').replace(polite, '');
  if (!s) return;
  // 明確搜尋、標題和篩選語法仍走原本的搜尋。
  if (/^(?:我?想)?(?:找|搜|查)|^(?:[「『“"#]|(?:title|tag|type):)|(?:在哪里?|的笔记)[？?。]*$/i.test(s)) return;
  const plain = s.replace(/[？?。!！]+$/, '');
  const live = /天气|气温|下雨|有雨|新闻|带伞/.test(plain)
    && (/^(?:今天|今日|明天|明日|今晚|早上|下午|晚上|周末|现在|这[几两]天|当地|外面)/.test(plain)
      || /^(?:天气(?:预报)?|气温|新闻)$|(?:如何|怎样|怎么样|会不会|多少|几度|吗|呢)$/.test(plain));
  if (live || /^(?:今天|明天|现在)几度$/.test(plain))
    return { text:'現在是離線模式，查不到即時天氣和新聞。', help:true };
  if (find.test(s)) return;
  if (question.test(s) || /^(?:你能|你会|你可以|我们聊|聊聊|什么是|为什么|如何|怎么|谁是|请解释)|是什么|要不要|好不好|多少|什么颜色/.test(s))
    return { text:'自由問答需要可用的 AI 模型。離線時可以查本機資料，例如「最近有哪些筆記？」', help:true };
  if (personalUpdate(s) || past.test(s) && /了|过|到家|今天|心情|好吃/.test(s))
    return canNote
      ? { text:'想記下來，點上方訊息的筆記圖示就能編輯。' }
      : { text:'這段話沒有新增待辦或行程。', help:true };
}

export function chatSchedule(text, score) {
  const original = fold(questionBody(text)), s = original.replace(polite, '');
  if (localGreeting(text)) return false;
  if (instructions.test(s)) return true;
  if (find.test(s) || /^请问|^(?:请)?(?:帮我|替我|麻烦你?)(?:找|查|搜)/.test(original) || /^(?:想问|我想[找查]|[找查]笔记)/.test(s) || question.test(s)) return false;
  // 單獨的「測試」、近況或敘述過去發生的事，通常不需要建立新安排。
  if (/^(?:测试\s*\d*|报告|整理|学习|查询|提醒|记录|今天|明天)[。！!]*$/.test(s)
    || past.test(s) || personalUpdate(s)) return false;
  // 純標題通常只有 0.5。「明天下午三點開會」「買牛奶」有明確時間或動作。
  if (s !== original && /^(?:买|交|缴|寄|拿|带|预约|打电话|收拾|整理|安排)/.test(s)) return true;
  return score >= 0.7;
}

// 日曆頁可以用任意字詞搜尋。聊天只有在明確的時間安排問題才把它交給日曆。
export function chatCalendar(text) {
  const s = fold(questionBody(text).toLowerCase());
  if (/天气|气温|新闻|笔记|小金库|薪[资水]|存款|收入|支出|等于|为什么|谁是|是什么颜色|你能做|你会做/.test(s)
    && !/行程|日程|待办|活动|会议/.test(s)) return false;
  return /日程|行程|待办|任务|安排|会议|开会|聚会|活动|约会|(?:有|没)约|约了|预约|聚餐|课程|上课|下课|哪堂课|放假|提醒|截止|出发|到达|班机|航班|几时开始|几点(?:开始|结束)|有空|空不空|空[闲档]|忙不忙|事情|有哪些事|做了什么|哪些事|需要做|要做|几件事|日历|行事历|计划|\b(?:schedule|calendar|plans?|appointments?|agenda|meetings?|events?|tasks?|free|busy)\b|予定|会議|日程|일정|회의/.test(s);
}

// 不把「現在幾點」當成要查所有日程的條件。只接受整句，保留「十點的會議在哪」等日曆查詢。
export function clockQuestion(text) {
  if (text.length > 60 || /[\r\n\u2028\u2029]/.test(text)) return;
  const s = fold(questionBody(text).toLowerCase().replace(/[？?。.!！]+$/,'')).trim();
  const zh = s.replace(/\s/g,'').replace(/^(?:请问|想问一下|告诉我|请告诉我)/,'');
  const result = (locale,part) => ({ name:'device_time', args:{ locale, part } });
  if (/^(?:现在|目前|此刻)(?:是)?(?:几点(?:钟)?|什么时间|什么时刻)(?:了|呢)?$|^几点了$/.test(zh)) return result('zh-TW','time');
  if (/^(?:今天|今日)(?:是)?(?:几月几[号日]|几号|星期几|周几|礼拜几|什么日期)$/.test(zh)) return result('zh-TW','date');
  if (/^what(?:'s| is) the time(?: now)?$|^what time is it(?: now)?$/.test(s)) return result('en','time');
  if (/^what(?:'s| is) (?:today's date|the date today)$|^what day is (?:it|today)$/.test(s)) return result('en','date');
  if (/^今(?:は)?何时(?:ですか)?$/.test(zh)) return result('ja','time');
  if (/^今日(?:は)?何(?:曜日|日)(?:ですか)?$/.test(zh)) return result('ja','date');
  if (/^지금몇시(?:야|예요|인가요)?$/.test(zh)) return result('ko','time');
  if (/^오늘(?:은)?무슨요일(?:이야|이에요|인가요)?$/.test(zh)) return result('ko','date');
}

export function noteQuestion(text, ctx) {
  const input = text.trim();
  if (input.length > 80 || /[\r\n\u2028\u2029]/.test(input)) return;
  const raw = questionBody(input).replace(/[？?。.!！]+$/, '').trim();
  const s = fold(raw).replace(/^请问[，,\s]*/, '').replace(polite, '').replace(/^(?:我)?想(?:看|找)(?=(?:一下)?(?:我|今|昨|前|本|这|上|最|近))/, '').replace(/^一下/, '');
  const all = () => ({ name:'list_notes', args:{} });
  const recent = () => ({ name:'list_notes', args:{days:7} });
  if (/^(?:show |list |find )?(?:my )?recent notes$/i.test(s) || /^(?:最近のノート|최근 노트)$/.test(s)) return recent();
  if (!s.includes('笔记')) return;
  const compact = s.replace(/\s/g,'').replace(/笔记清单$/, '笔记').replace(/^有哪些最近的笔记$/,'最近有哪些笔记');
  const period = /^(?:看看|列出|查看|找找)?(?:我|我的)?(今天|今日|昨天|昨日|前天|(?:本|这|上)(?:周|星期|礼拜|个?月))(?:我)?(?:写了|有|写过|写的|更新的|更新了|修改了|改过的)?(?:哪些|什么|全部|所有)?的?笔记(?:有哪些|有什么)?$/.exec(compact);
  if (period && ctx?.now) {
    const d = period[1], day = /[天日]$/.test(d);
    return { name:'list_notes', args:dayRange(ctx,day ? d : null, day ? null : d) };
  }
  const m = /^(?:看看|列出|查看|找找)?(?:我|我的)?(最近|这几天|近七天|近7天|最近七天|最近7天)?(?:我)?(?:写了|有|写过|写的|更新的|更新了|修改了|改过的)?(?:哪些|什么|全部|所有)?(?:的)?笔记(?:有哪些|有什么)?$/.exec(compact);
  if (m && compact.length > 2) return m[1] ? recent() : all();
  // 題目只擷取在明確的找筆記指令裡，保留「筆記：…」「待辦：…」等原有寫入語法。
  const key = /^((?:找|搜寻|搜索|查)(?:一下)?笔记(?:\s*[:：]\s*|\s+))(.+)$/.exec(s)
    || /^((?:找|搜寻|搜索|查)(?:一下)?\s*(?:关于|有关)?\s*)(.+?)\s*的?笔记$/.exec(s);
  if (!key) return;
  const start = raw.length - s.length + key[1].length;
  const query = raw.slice(start, start + key[2].length).trim();
  if (query) return { name:'list_notes', args:{ query } };
}

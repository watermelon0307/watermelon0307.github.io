// 「什麼時候」：把掃到的詞塊組成一段一段的時間（W）。一段 W 可以有日期、重複、時段、時刻、長度，以及「從／到／前／後／開始／結束」這些關係。
import { Y, R, G, at, behind } from './fold.mjs';
import { readDate, nextWeekday, weekdayNo, WK } from './dates.mjs';
import { readTime, dayKind } from './clock.mjs';
import { readRepeat, readTimes, makeRule, festivalRule } from './repeat.mjs';
import { N, num } from './number.mjs';
import { addDays, weekday, ymd } from './env.mjs';
import { GUARD, SPEAKER, startsAction, EVENT_WORD } from './lexicon.mjs';

// 掃描用的記號：HIDE＝看起來像時間其實是內容，USED＝已經被別的規則認走
export const HIDE = '\ue000', USED = '\ue001';
export const cover = (s, from, to, mark = USED) => s.slice(0, from) + mark.repeat(to - from) + s.slice(to);

// 書名、引號裡的字是內容；電話、訂單編號、IP 不是時間
const QUOTED = /《[^》\n]*》|〈[^〉\n]*〉|「[^」\n]*」|『[^』\n]*』|"[^"\n]{2,}"/g, CODE = /\d{4}-\d{3}-\d{3}|\(?0\d{1,3}\)?-\d{3,4}-?\d{3,4}|\d{9,}|\d{1,3}(?:\.\d{1,3}){3}|v\d+(?:\.\d+)+|#\d+/g;
export function hideContent(s) {
  let out = s;
  for (const re of [QUOTED, CODE, GUARD]) {
    re.lastIndex = 0;
    // 2025-07-11 裡的「7-11」不是便利商店
    for (let m; (m = re.exec(out)); ) if (/^\d/.test(m[0]) && /[\d/.-]/.test(out[m.index - 1] ?? '')) re.lastIndex = m.index + 1; else if (m[0].length < s.trim().length || re === GUARD) out = cover(out, m.index, m.index + m[0].length, HIDE); else if (!m[0].length) re.lastIndex++;
  }
  return out;
}

// ---- 說給別人聽的話 ----
// 「跟媽媽說我晚上不回家」「問老師下週考試範圍」「叫弟弟晚上倒垃圾」：後面那一段是要講的內容，裡面的時間、地點不是這件事的，一個字都不能少
const TELL_WORD = '(?:說(?!明(?![天年早晚日])|話|法|故事|笑|謊|書|唱|服|不定|不準)|講(?!話|法|故事|課|座|稿|義|笑|廳|堂|師|者|題|習|評|價|解|究|[台臺]))(?!好|定|妥|清楚|完|到)(?:一下|一聲)?', SOME_TIME = '(?:今|明[天早晚日年]|後天|大後天|早上|晚上|[上中下]午|晚點|等一下|[這下本][週個星禮]|週[一二三四五六日末]|星期|禮拜|\\d{1,2}[/月:點]|[一二三四五六七八九十]{1,3}[點月])';
const WHOM = `(?:${SPEAKER}|大家|各位|全[班家]|他們?|她們?|對方|同學們?|家長|客戶|住戶|孩子們?|小孩|[小阿老](?!心|聲|時|實)[\\u4e00-\\u9fff])`;
const TELLS = [
  G`(跟|和|對|向|同|給|回)(?!我(?:說|講))[^\s,。;、!?\ue000\ue001]{0,9}?[^\s,。;、!?\ue000\ue001小傳據演解遊聽勸胡難別沒不播主宣開]${TELL_WORD}`, G`(?:訊息|簡訊|信|電話|留言|字條|line|email)${TELL_WORD}`,
  G`(?:告訴|轉告|轉達|告知|知會|詢問|請教|問(?!題|卷|候|答|世|號|路|診|津))(?:一下|一聲|看看)?(?!我(?!媽|爸|哥|姊|姐|弟|妹|老|家|們的|朋|同|的)|自己|[\s,。;、!?]|$)`,
  G`(?:提醒|通知|叫|吩咐|交代|叮嚀|催)(?=${WHOM}.)`, G`(?:提醒|通知)(?=(?!我|你|妳|自己|${SOME_TIME})([\u4e00-\u9fff]{2,3}?)${SOME_TIME})`
];
const ASKING_WORD = R`[學訪疑請顧反慰提發審追質拷]$`, TELL_END = /[,。;!?\n]|$/, AT_HEAD = R`(?:^|[\s,。;、!?:\ue001]|[我們要得去再先來並也還]|記得|(?:別|不要|不能)忘(?:了|記)?|順便|[請幫]我|天|[早晚]上|[上中下]午|[點分半後前])$`;
// 「問阿哲星期六有沒有空」「問一下媽媽明天有沒有事」：開頭就是去問某個人，後面是要問他的話，不是在問自己的行程
const ASK_WHOM = R`^問(?:一下|一聲|看看)?${WHOM}`;
export const asksSomeone = (s) => ASK_WHOM.test(s);
/** 要講的那些內容從哪裡到哪裡：[[from, to]]，不含「跟誰說」。 */
export function tellings(s) {
  const out = [];
  TELLS.forEach((re, k) => { for (const m of s.matchAll(re)) {
    const from = m.index + m[0].length, to = from + s.slice(from).search(TELL_END), head = behind(s, m.index, 4);
    if (to - from < 2 || (k === 2 && ASKING_WORD.test(head)) || ((k >= 2 || (k === 0 && !/[跟给]/.test(m[1]))) && !AT_HEAD.test(head)) || (k === 4 && (startsAction(m[1]) || EVENT_WORD.test(m[1])))) continue;
    if (!out.some(([a, b]) => from < b && to > a)) out.push([from, to]);
  } });
  return out;
}

// ---- 掃描 ----
const STARTS = new Set([...'0123456789一二兩三四五六七八九十廿半數幾零〇壹今明後前昨大隔翌次第當同上這本下週星禮月年民農陰舊正臘冬閏初除小春元清端中重白西情婦植兒愚勞母父爸教國雙光萬感平聖耶跨復佛浴過再改哪找有近最每天工單共連接未往總滿持為早晚凌午傍黃夜深入放吃飯睡差等待稍現整全逢做abcdefghijlmnopqrstuwy@'].map((c) => Y`${c}`.source));
const LATIN = /[a-z]/, HAN_NUM = /[一二两三四五六七八九十廿]/, GLUE = R`^[\s的()\ue001]*(?:各(?:自)?)?\s*$`;
const longest = (list) => list.reduce((best, tok) => (tok && (!best || tok.to > best.to) ? tok : best), null);

function readAt(s, i, env, near) {
  return longest([readRepeat(s, i, env), readTimes(s, i), readDate(s, i, env), readTime(s, i, env, near)]);
}
// 「討論明年預算」「準備明天的簡報」：日期是內容的一部分，留在標題裡，只當作參考的期限
const ABOUT = R`(?:準備|整理|討論|檢討|確認|檢查|回顧|複習|預習|寫|看|讀|聽|買|改|規劃|計畫|計劃|研究|分析|更新|填|處理|完成|做|談|聊|想|查|印|畫|拍|剪|關於|有關|對於|參加|預算|公布|宣布|報告|介紹|回覆)$`, OF_NOUN = Y`的(?=[\u4e00-\u9fff])`, NOUN_NEXT = Y`(?:的)?(?=[\u4e00-\u9fff])(?!去|要|會|再|開始|底|初|中|前|後|跟|和|在|與|前往|搬|換|辦|結婚|出國|旅|畢業)`, FREE_LEFT = R`(?:^|[\s,。;、!?:(\ue001]|我|們|想|要|會|打算|預計|在|到|從|於|是|等|約|排)$`;
// 「端午節包粽子」「聖誕節交換禮物」：節日後面直接接內容，名字留在標題裡；「除夕晚上六點圍爐」的除夕只是日期
const NAMED_DAY = Y`(?=[\u4e00-\u9fff])(?!的|當天|那天|前|後|到|開始|起|要|去(?!年)|我|跟|和|在)`;
const TIME_NEXT = Y`\s*(?:[早晚]上|[上中下]午|傍晚|凌晨|半夜|清晨|[\d一二兩三四五六七八九十]+[點:]|每)`;
// 「把上週的紀錄整理好」
const HANDLE = R`(?:^|[\s,。;、幫我])(?:把|將)$`;
// 「準備下週行程」「準備明天會議資料」：沒有「的」也是內容
const OWN_NOUN = Y`(?:的)?(?:行程|計[畫劃]|進度|工作|會議|課程|菜單|作業|報告|簡報|資料|事情|安排|功課|內容|議程|清單|預算|考試|便當|衣服|食材|教材|旅[行遊]|排程|目標|待辦|任務)`;
const isNamedDay = (w, s) => w.toks.length === 1 && w.date?.say === 'fest' && !w.date.shifted && !w.deadline && (!!at(NAMED_DAY, s, w.to) || s.startsWith('去', w.to));
// 「回老家過年」「12/31 跟同學跨年」：節日緊跟在內容後面，也是內容
const PREPOSED = R`[在於到從至是約為等訂定選\s,。;、!?:()\ue000\ue001]$`, STOP_NEXT = Y`\s*(?:$|[,。;、!?)\n])`;
const isTrailingName = (w, s) => w.toks.length === 1 && w.date?.say === 'fest' && !w.date.shifted && !w.deadline && !w.only && w.from > 0 && !PREPOSED.test(behind(s, w.from)) && !!at(STOP_NEXT, s, w.to);
// 「三天行李清單」「一週大事回顧」：只說了幾天，又不像要去哪裡，是內容
const DAYS_FIT = R`行(?![李程事銷動為業])|休|假|出差|旅|遊|玩|露營|住|出國|去|回(?!顧|憶|饋|覆|想)|到|訓|研習|營|活動|比賽|展|考|工作坊|研討|不在|課|會議|大會|年會|節(?!目)|祭|搬|訪|連|trip|camp|leave|vacation`;
function isDaysOnly(w, s) {
  if (w.toks.length !== 1 || !w.days || w.whole || w.deadline || w.approx) return false;
  const rest = s.slice(s.slice(0, w.from).search(/[^,。;\n]*$/), w.from) + (/^[^,。;\n]*/.exec(s.slice(w.to))?.[0] ?? '');
  return !!rest.trim() && !DAYS_FIT.test(rest);
}
// 「三分鐘熱度」「兩分鐘法則筆記」：只說了多久、後面又不是要做的事，是內容
const DOING = R`^\s*(?:的)?(?:就|左右|以?內|之內|吧|了|而已|喔|哦|[\u4e00-\u9fff]{0,4}(?:複習|練習|時間|訓練|課程?|運動|作業|討論|會議?|測驗|考試))`;
const DONE_WITH = R`[上讀看聽寫做開跑走補考打忙練修](?:完|過|了)$`;
function isLengthName(w, s) {
  if (w.toks.length !== 1 || !w.length || w.half || w.deadline || w.approx || !/^[\u4e00-\u9fff]/.test(s[w.to] ?? '')) return false;
  const rest = s.slice(w.to, w.to + 10); if (DONE_WITH.test(s.slice(Math.max(0, w.from - 4), w.from)) && /^的[^\s,。]/.test(rest)) return true;
  return !startsAction(rest) && EVENT_WORD.exec(rest)?.index !== 0 && !DOING.test(rest);
}
// 「完成每日筆記」「整理每週報告」：前面是在做、後面是東西，說的是哪一種筆記，不是每天都要做一次
const PERIOD_WORD = R`^每個?(?:日|${WK}|月|季|年|天)$`, MAKING = R`(?:完成|寫完?|做完?|看完?|讀完?|交出?|繳交?|付|填寫?|更新|整理|彙整|製作|準備|檢查|確認|回顧|檢討|規劃|擬定?|列出?|列?印|建立|產生|設計|編輯|修改|補[上寫交]?|寄出?|發送?|統計|計算|核對|分析|下載|上傳|備份|收集|查看|打開|翻譯|設定|記錄|紀錄|追蹤|總結|練習|複習|背|畫|訂)$`;
const A_THING = R`^的?(?:筆記|報[告表]|總結|計[畫劃]|目標|作業|功課|任務|待辦|清單|進度|行程|菜單|帳[單目]|[週日月年]報|[紀記]錄|回顧|檢討|統計|練習|運動|複習|課表|預算|簡報|一[句題字詞畫]|[晨晚]間)`, NOT_A_THING = R`^(?:$|[\s,。;、!?)]|[\d一二兩三四五六七八九十幾]|早|晚|[上中下]午|凌晨|都|要|會(?!議)|各|固定|定期|還|也|再|和|跟)`;
function isKindName(w, s) {
  const tok = w.toks[0]?.[0]; if (!w.repeat || w.toks.length !== 1 || !PERIOD_WORD.test(s.slice(tok.from, tok.to)) || !MAKING.test(s.slice(0, tok.from))) return false;
  const rest = s.slice(tok.to); if (s[tok.to - 1] === '天' && !rest.startsWith('的')) return false;      // 「完成每天的筆記」才是；「寫日記每天」不是
  return A_THING.test(rest) || (!NOT_A_THING.test(rest.replace(/^的/, '')) && !startsAction(rest.replace(/^的/, '')));
}
// 「整理昨天拍的照片」「回覆早上收到的信」「準備明天要用的投影片」：時間是在說哪一樣東西，字留在標題裡；
// 只有還沒到、而且說了「要」的（要交、要用）才順便當作期限
const TAKES = R`(?:${MAKING.source.slice(0, -1)}|討論|預習|聽|買|改|研究|處理|[談聊想查拍剪吃喝洗丟拿帶退換修存刪收用試找搬送熱倒領挑選貼掛曬燙摺折裝拆賣租借抄校審批接講還回把將]|[吃喝用]完|回覆|歸還|打掃|清理?|佈置|布置|分享)$`;
const WHICH = Y`(?!的)[^\s,。;、!?\ue000\ue001的]{1,10}的(?=[\u4e00-\u9fffa-z0-9《「])(?!時候|時間|那)`, WHICH_SHORT = Y`(?:(?:要|得|該|需要|必須)[^\s,。;、的]{1,5}|[穿買拍收寫做借學教吃喝點訂拿看聽錄畫說講談給寄送領撿貼印改存載](?:[到過好完了]|下來)?|沒[^\s,。;、的]{1,4})的(?=[\u4e00-\u9fffa-z0-9《「])(?!時候|時間|那)`;
const NEEDED = R`^(?:就?要|得|該|必須|需要|會)`, HAND_IN = R`^(?:就?要|得|該|必須|需要)?(?:交(?!通|流|友|換)|繳|付|還(?!沒|有|要)|截止|到期|送出|寄出)`;
function whichOne(w, s) {
  if (w.repeat || w.except || w.deadline || w.only || w.length || w.endClock || w.days || w.date?.endDate) return null;
  const before = s.slice(s.slice(0, w.from).search(/[^,。;\n]*$/), w.from).trim(), m = before ? TAKES.test(before) && at(WHICH, s, w.to) : !w.clock && at(WHICH_SHORT, s, w.to);
  return m ? (HAND_IN.test(m[0]) ? 'due' : NEEDED.test(m[0]) ? 'need' : 'said') : null;
}
function inContent(w, s) {
  if ((w.which = whichOne(w, s))) return true;
  if (isDaysOnly(w, s) || isLengthName(w, s) || isKindName(w, s)) return true;
  if (w.clock || w.repeat || w.moment || w.except || w.length || w.deadline || !(w.date || w.span)) return false;
  const before = s.slice(Math.max(0, w.from - 4), w.from), about = ABOUT.test(before) || HANDLE.test(before), unit = w.span?.unit;
  if (unit === 'year' || unit === 'month') return (about || !FREE_LEFT.test(before)) && !!at(NOUN_NEXT, s, w.to);
  return about && !!(at(OF_NOUN, s, w.to) ?? at(OWN_NOUN, s, w.to));
}
/** 由左到右掃出所有詞塊，彼此不重疊。 */
export function scanTokens(s, env) {
  const out = [];
  for (let i = 0, last = null; i < s.length; ) {
    const c = s[i];
    if (!STARTS.has(c) || (LATIN.test(c) && LATIN.test(s[i - 1] ?? ''))) { i++; continue; }
    // 「中山路十二號」的「二號」是半截數字，不能從中間開始讀
    if (HAN_NUM.test(c) && HAN_NUM.test(s[i - 1] ?? '') && last?.to !== i) { i++; continue; }
    const near = !!last && last.t !== 'length' && last.t !== 'days' && (GLUE.test(s.slice(last.to, i)) || TO_GAP.test(s.slice(last.to, i))), tok = readAt(s, i, env, near);
    if (!tok || tok.to <= i) { i++; continue; }
    if (s.startsWith('tonight', i)) out.push({ t: 'date', from: i, to: i, say: 'rel', date: env.today });
    out.push(tok); last = tok; i = tok.to;
  }
  return dropStrays(addTrailing(joinDayRanges(out, s), s));
}
const TO_GAP = R`^\s*(?:到|至|~|-|直到)\s*$`;

// 「5 到 7 號」「12/28-30」「1 月 5 日到 7 日」：後面的數字跟著前面的月份
const DAY_RANGE_HEAD = Y`(\d{1,2}|[一二三]?十?[一二三四五六七八九十])\s?(?:到|至|~|-)\s?(?=\d{1,2}[號日]|[一二三]?十?[一二三四五六七八九十][號日])`, DAY_TAIL = Y`\s?(?:到|至|~|-)\s?(\d{1,2})(?:號|日)?(?![\d:/.月點時])`;
function joinDayRanges(toks, s) {
  for (const [k, tok] of toks.entries()) {
    if (tok.t !== 'date' || tok.endDate) continue;
    const m = tok.say === 'md' && tok.date && at(DAY_TAIL, s, tok.to), next = toks[k + 1];
    if (m && (!next || next.from > tok.to + m[0].length || next.say === 'day')) {
      const end = ymd(+tok.date.slice(0, 4), +tok.date.slice(5, 7), +m[1]);
      if (end && end > tok.date) { tok.endDate = end; tok.to += m[0].length; if (next && next.from < tok.to) toks.splice(k + 1, 1); }
    }
  }
  return toks.map((tok) => checkWeekday(headOfRange(tok, s), s));
}
// 12/30（四）：括號裡的星期用來核對，寫錯了要問
const PAREN_DAY = Y`\s?\(\s?(?:${WK})?([一二三四五六日天])\s?\)`;
function checkWeekday(tok, s) {
  const m = tok.t === 'date' && tok.date && at(PAREN_DAY, s, tok.to);
  return m ? { ...tok, to: tok.to + m[0].length, ...(weekday(tok.date) === weekdayNo(m[1]) ? null : { mismatch: weekdayNo(m[1]) }) } : tok;
}
function headOfRange(tok, s) {
  if (tok.t !== 'date' || tok.say !== 'day') return tok;
  for (let i = Math.max(0, tok.from - 5); i < tok.from; i++) {
    const m = at(DAY_RANGE_HEAD, s, i), n = m && i + m[0].length === tok.from ? num(m[1]) : 0;
    if (n >= 1 && n < tok.day && !/[\d月/第]/.test(s[i - 1] ?? '')) return { ...tok, from: i, day: n, date: tok.date.slice(0, 8) + String(n).padStart(2, '0'), endDate: tok.date };
  }
  return tok;
}
// 「隔週週四瑜伽 三個月」「每週二讀書會 十次」：前面說了重複，句尾單獨的一段就是到什麼時候為止。
// 比一輪還短的不是（每月出差兩天、每天刷牙兩次）
const TRAILING = G`(^|[\s,、\u4e00-\u9fff])(${N}|\d{3}|半)\s?(?:個?(天|週|星期|禮拜|月|年)|([次堂回場節]))(?=\s*(?:$|[,。;]))`, DAYS_IN = { 天: 1, 月: 30, 年: 365 }, CYCLE = { daily: 1, weekly: 7, monthly: 30, yearly: 365, 'lunar-yearly': 365 };
function addTrailing(toks, s) {
  const rep = toks.find((x) => x.t === 'repeat' && x.rule) ?? toks.find((x) => x.t === 'weekdays'); if (!rep || toks.some((x) => x.t === 'period' || x.t === 'count')) return toks;
  const rule = rep.rule ?? { freq: 'weekly', interval: 1, byWeekday: rep.days }, cycle = CYCLE[rule.freq] * (rule.interval || 1), more = [];
  TRAILING.lastIndex = 0;
  for (let m; (m = TRAILING.exec(s)); ) {
    const from = m.index + m[1].length, to = m.index + m[0].length, n = num(m[2]), apart = !/[\u4e00-\u9fff]/.test(m[1]); if (from < rep.to || !n || toks.some((x) => x.t !== 'days' && x.from < to && x.to > from)) continue;
    if (m[3] && n * (DAYS_IN[m[3]] ?? 7) > cycle * 1.5) more.push({ t: 'period', from, to, n, unit: m[3] === '天' ? 'day' : m[3] === '月' ? 'month' : m[3] === '年' ? 'year' : 'week' });
    else if (m[4] && apart && (rule.byWeekday || rule.byMonthDay) && n > 2) more.push({ t: 'count', from, to, n });
  }
  const add = more.at(-1); return add ? [...toks.filter((x) => x.to <= add.from || x.from >= add.to), add].sort((a, b) => a.from - b.from) : toks;
}
// 沒有重複時，「做一次」「上兩堂」是內容，不是次數
function dropStrays(toks) {
  return toks.some((x) => x.t === 'repeat' || x.t === 'weekdays' || x.t === 'streak') ? toks : toks.filter((x) => x.t !== 'count');
}

// ---- 前後的關係詞 ----
const LEADS = [
  ['except', R`(?:除了|扣掉|排除|避開|避免|(?:不要|別|不想|不能|不可以)(?:再)?(?:安排|排|約|選)?在?|except(?: for)?)\s*$`],
  ['from', R`(?:自從|打從|從|自|starting(?: on| from)?|beginning|from|since)\s*$`], ['to', R`(?:一直到|直到|到|至|until|till|through|thru|to)\s*$`], ['dash', R`\s*[~-]\s*$`],
  ['before', R`(?:最晚|最遲|最慢|趕在|搶在|截止(?:日期?|時間)?(?:是|為|:)?|期限(?:是|為|:)?|no later than|before|due(?: on| by)?|by)\s*$`], ['after', R`(?:最早|after)\s*$`],
  ['approx', R`(?:大概|大約|差不多|預計|around|about)(?:在|是)?\s*$`], ['about', R`約\s*$`], ['at', R`(?:時間(?:是|在|:)?|日期(?:是|在|:)?|就在|是在|改?在|於|on|at|@)\s*$`]
];
const NOT_BEFORE_WORD = '往|天|男|女|輩|台|面|後|端|置|言|線|鎮|妻|夫|任|提(?!交|出|供|醒|報|送)|途|方|進|[一二兩三四五六七八九十\\d]+(?:天|晚|週|小時|分)|半';
const TAILS = [
  ['except', Y`\s*(?:(?:都|就)?(?:不要(?=$|[\s,。;、]|安排|排|約|有|上|去)(?:安排|排|約|有)?|不行|不能|不可以|不安排|不排|沒空|沒辦法|例外|除外|(?:以|之)外|外(?=$|[,。;、都每])))`],
  ['beforeEnd', Y`\s*(?:以|之)?前(?:要|就)?(?:結束|收工|做完|弄完)`], ['before', Y`\s*(?:(?:以|之)?前(?!${NOT_BEFORE_WORD})|截止|到期|deadline\b)`], ['after', Y`\s*(?:(?:以|之)後|過後|後)(?!天|悔|續|面|台|輩|端|勤|製|製|記)`],
  ['before', Y`\s*(?:之|以)?內(?=$|[\s,。;、]|[要得交寄回給把將完做寫付繳還退買辦訂報處解弄搞看讀讓找換修先就都])`], ['between', Y`\s*(?:之間|間(?=$|[\s,。]|會|有|要|都|可以))`], ['start', Y`\s*(?:開始|起(?=$|[\s,每連]))`], ['end', Y`\s*(?:結束|為止|收工|散場)`], ['approx', Y`\s*(?:左右|前後|上下)`]
];
// 「約三點」「約 30 分鐘」的約是大概；「約明天」的約是約人
const ABOUT_FITS = new Set(['clock', 'clocks', 'length', 'days']);
const TIMELIKE = new Set(['date', 'span', 'clock', 'clocks', 'part', 'weekdays', 'moment']);

function annotate(tok, s, prevStop) {
  const before = s.slice(prevStop, tok.from), out = { ...tok, start: tok.from, stop: tok.to, lead: null, tail: null };
  for (const [name, re] of LEADS) {
    const m = re.exec(before);
    if (!m || (name === 'about' && !ABOUT_FITS.has(tok.t)) || (/[a-z]$/.test(before.slice(0, m.index)) && /^[a-z]/.test(m[0]))) continue;
    out.lead = name; out.start = prevStop + m.index;
    break;
  }
  if (out.lead === 'about') out.lead = 'approx';
  if (!TIMELIKE.has(tok.t)) return out;
  for (const [name, re] of TAILS) {
    const m = at(re, s, tok.to);
    if (!m) continue;
    out.tail = name; out.stop = tok.to + m[0].length; if (name === 'before' && /前$/.test(m[0])) out.ahead = true;
    break;
  }
  return out;
}

const AND = R`^\s*(?:、|,|和|跟|與|及|以及|還有|and|&)\s*$`, OR = R`^\s*(?:或|或是|或者|還是|or)\s*$`;
function linkOf(gap, tok, w) {
  // 「週二 週四 19:00 重訓」：中間空一格的兩個星期幾，是兩天
  if (tok.say === 'weekday' && w.date?.say === 'weekday' && w.date.date !== tok.date && /^\s+$/.test(gap)) return 'and';
  if ((tok.lead === 'to' || tok.lead === 'dash') && GLUE.test(gap)) return 'to';
  return GLUE.test(gap) ? 'near' : AND.test(gap) ? 'and' : OR.test(gap) ? 'or' : null;
}

// ---- 組成 W ----
const SLOTS = ['date', 'endDate', 'span', 'part', 'clock', 'endClock', 'endPart', 'endDateTok', 'length', 'side', 'phrase'];
const newWhen = (tok) => ({ from: tok.start, to: tok.stop, phrase: null, marks: [], alts: [], toks: [] });
const mark = (w, field, tok) => { if (tok.to > tok.from) w.marks.push({ field, from: tok.from, to: tok.to }); };

function addEndSide(w, tok) {
  const isDate = tok.t === 'date' || tok.t === 'span';
  // 「…讀書到四點」「…日文課，到三月底」：整段都是結束，前半段在別的地方
  if (w.only === 'end') {
    if (isDate) { if (w.endDateTok) return false; w.endDateTok = tok; } else if (tok.t === 'part') w.endPart = tok.part;
    else if (tok.t === 'clock' && !w.endClock) w.endClock = { ...tok, part: tok.part ?? w.endPart ?? null };
    else return false;
    mark(w, 'end', tok);
    return true;
  }
  if (isDate) {
    if (w.repeat || w.streak || w.weekdays) { if (w.until) return false; w.until = tok; mark(w, 'recurrence', tok); return true; }
    if (w.clock && !w.endClock) { w.endDateTok = tok; w.side = 'end'; mark(w, 'endDate', tok); return true; }
    if ((w.date || w.span) && !w.endDate) { w.endDate = tok; mark(w, 'endDate', tok); return true; }
    return false;
  }
  if (tok.t === 'part') { if (!w.clock) return false; w.side = 'end'; w.endPart = tok.part; return true; }
  // 「今晚加班到九點」只說了結束：先記下來，開始再問
  if (tok.t !== 'clock' || w.endClock || !(w.clock || w.part || w.date || w.span || w.repeat || w.weekdays)) return false;
  w.endClock = { ...tok, part: tok.part ?? w.endPart ?? (w.clock ? null : w.part) ?? null }; mark(w, 'end', tok);
  return true;
}
// 同一天說兩次（12/30 週三、明天 12/24）：對得上就好，對不上留給上層問
function confirmDate(w, tok) {
  const a = w.date;
  // 「聖誕節當天」「婚禮隔天」
  if (tok.say === 'base' && a.date) { w.date = { ...a, date: addDays(a.date, tok.shift) }; mark(w, 'date', tok); return true; }
  if (!a.date || !tok.date || a.endDate) return false;
  if (tok.say === 'weekday' && a.say !== 'weekday') { if (weekday(a.date) !== tok.wd) a.mismatch = tok.wd; mark(w, 'date', tok); return true; }
  if (a.say === 'weekday' && tok.say === 'md') { if (weekday(tok.date) !== a.wd) tok.mismatch = a.wd; w.date = tok; mark(w, 'date', tok); return true; }
  if (a.date === tok.date) { if (tok.say === 'fest') w.named = tok; mark(w, 'date', tok); return true; }
  if ((a.say === 'rel') !== (tok.say === 'rel')) { const md = a.say === 'rel' ? tok : a, rel = a.say === 'rel' ? a : tok; w.date = { ...md, other: rel.date }; mark(w, 'date', tok); return true; }
  return false;
}
// 「結婚紀念日 5/20，每年提醒我」「兩週一次，下次是 12/30」：規則沒說的部分由那一天補上
export function fitRule(repeat, day) {
  const { rule } = repeat, date = day?.date, fill = (more) => ({ ...repeat, need: null, rule: { ...rule, ...more } });
  if (!date || !rule || repeat.times || rule.byWeekday || rule.byMonthDay) return repeat;
  if (rule.freq === 'weekly') return fill({ byWeekday: [weekday(date)] });
  if (rule.freq === 'monthly') return fill({ byMonthDay: [+date.slice(8)] });
  if (rule.freq !== 'yearly' || rule.byMonth) return repeat;
  if (day.say === 'lunar') return fill({ freq: 'lunar-yearly', lunar: day.lunar });
  const named = day.say === 'fest' && !day.shifted ? festivalRule(day.name, { y: +date.slice(0, 4) }) : null;
  return named ? fill({ ...named, interval: rule.interval }) : fill({ byMonth: [+date.slice(5, 7)], byMonthDay: [+date.slice(8)] });
}
function pickInSpan(span, tok) {
  if (tok.say === 'weekday' && !tok.prefix) { const d = nextWeekday(addDays(span.a, -1), tok.wd); return d <= span.b ? { ...tok, date: d } : null; }
  if (tok.say === 'day') { const d = ymd(+span.a.slice(0, 4), +span.a.slice(5, 7), tok.day); return span.unit === 'month' ? (d ? { ...tok, date: d } : { ...tok, date: null, bad: `${tok.day}` }) : null; }
  return tok.date && tok.date >= span.a && tok.date <= span.b ? tok : null;
}
const PART_HINT = { beforeWork: 'morning', afterWork: 'afternoon', afterSchool: 'afternoon', afterBreakfast: 'morning', afterLunch: 'afternoon', afterDinner: 'evening', bedtime: 'evening' };
const ADD = {
  date(w, tok) {
    if (w.side === 'end') return false;
    if (w.repeat || w.streak) {
      if (w.streak?.unit === 'week' && tok.say === 'weekday') { w.weekday = tok.wd; mark(w, 'recurrence', tok); return true; }
      if (w.repeat?.rule?.freq === 'weekly' && !w.repeat.rule.byWeekday && tok.say === 'weekday' && !w.since) { w.repeat = { ...w.repeat, need: null, rule: { ...w.repeat.rule, byWeekday: [tok.wd] } }; mark(w, 'recurrence', tok); return true; }
      if (w.since) return false;
      w.since = tok; if (w.repeat) w.repeat = fitRule(w.repeat, tok); mark(w, 'date', tok); return true;
    }
    if (w.date) return confirmDate(w, tok);
    if (w.weekdays || (w.clock && tok.t !== 'date')) return false;
    if (w.span) { const inside = pickInSpan(w.span, tok); if (!inside) return false; w.date = inside; w.span = null; } else w.date = tok;
    mark(w, 'date', tok);
    return true;
  },
  span(w, tok) {
    if (w.side === 'end' || w.span || w.date) return false;
    if (w.repeat) { if (w.since) return false; w.since = tok; } else w.span = tok;
    mark(w, 'date', tok);
    return true;
  },
  weekdays(w, tok) {
    if (w.date || w.span || w.weekdays) return false;
    if (w.repeat) { if (w.repeat.rule?.freq !== 'weekly' || w.repeat.rule.byWeekday) return false; w.repeat = { ...w.repeat, need: null, rule: { ...w.repeat.rule, byWeekday: tok.days } }; } else w.weekdays = tok;
    mark(w, 'recurrence', tok);
    return true;
  },
  repeat(w, tok, link) {
    if (w.repeat) {
      const a = w.repeat.rule, b = tok.rule;
      if (link !== 'and' || a?.freq !== 'weekly' || b?.freq !== 'weekly' || !a.byWeekday || !b.byWeekday) return false;
      w.repeat = { ...w.repeat, rule: { ...a, byWeekday: [...new Set([...a.byWeekday, ...b.byWeekday])].sort() } };
    } else {
      if (w.date) { w.since = w.date; w.date = null; if (w.endDate) { w.until = w.endDate; w.endDate = null; } else if (w.since.endDate) w.until = { t: 'date', date: w.since.endDate }; }
      if (w.span) { w.since = w.span; w.span = null; }
      tok = fitRule(tok, w.since);
      w.repeat = w.weekdays && tok.rule?.freq === 'daily' ? { ...tok, rule: makeRule('weekly', 1, { byWeekday: w.weekdays.days }), prefix: w.weekdays.prefix } : tok;
      w.weekdays = null;
    }
    mark(w, 'recurrence', tok);
    return true;
  },
  part(w, tok, link, s) {
    if (w.side === 'end') { w.endPart = tok.part; return true; }
    // at 10 tomorrow morning：時段在時刻後面
    // 「五點下班後」：下班後只是說明五點是下午
    const hint = PART_HINT[tok.part];
    if (w.clock) { if (w.clock.part || !(hint || /[a-z]/.test(s[tok.from]))) return false; w.clock = { ...w.clock, part: hint ?? tok.part }; mark(w, 'start', tok); return true; }
    // 「每天晚上睡前」「晚上下班後」：後面那個說得更清楚
    if (w.part && !(hint && (dayKind(w.part) === dayKind(tok.part) || dayKind(w.part) === 'night'))) return false;
    w.part = tok.part; w.partTok = tok; w.phrase = [w.from, tok.to]; mark(w, 'start', tok);
    return true;
  },
  clock(w, tok) {
    if (tok.tail === 'end' || w.side === 'end' || (tok.tail === 'beforeEnd' && w.clock)) {
      if (w.endClock) return false;
      w.endClock = { ...tok, part: tok.part ?? w.endPart ?? (w.clock ? null : w.part) ?? null }; mark(w, 'end', tok);
      return true;
    }
    // 「等一下六點」：說了幾點就以幾點為準
    if (w.soon) w.soon = null;
    if (w.clock || w.moment || (w.part && tok.part && dayKind(w.part) !== dayKind(tok.part))) return false;
    w.clock = { ...tok, part: tok.part ?? w.part ?? null }; w.part = null; mark(w, 'start', tok);
    if (tok.approx) w.approx = true;
    return true;
  },
  clocks(w, tok) {
    if (w.clock || w.moment) return false;
    const part = w.part ?? null;
    w.clock = { ...tok.a, part: tok.a.part ?? part }; w.endClock = { ...tok.b, part: tok.b.part ?? part }; w.part = null; mark(w, 'start', tok);
    return true;
  },
  length(w, tok) { if (w.length) return false; w.length = tok.min; w.half = tok.half; mark(w, 'durationMin', tok); return true; },
  days(w, tok) { if (w.days) return false; w.days = tok.n; w.whole = tok.whole; mark(w, 'endDate', tok); return true; },
  moment(w, tok) { if (w.clock || w.moment || w.part) return false; w.moment = tok; mark(w, 'start', tok); return true; },
  soon(w, tok) { if (w.clock || w.part || w.soon) return false; w.soon = tok; w.phrase = [tok.from, tok.to]; mark(w, 'start', tok); return true; },
  someday(w, tok) { w.someday = tok; mark(w, 'date', tok); return true; },
  count(w, tok) { if (w.count) return false; w.count = tok.n; mark(w, 'recurrence', tok); return true; },
  streak(w, tok) {
    // 「每天吃藥，連續七天」
    if (w.repeat && !w.count && !w.period) { if (tok.unit === 'day' && w.repeat.rule?.freq === 'daily') w.count = tok.n; else w.period = tok; mark(w, 'recurrence', tok); return true; }
    if (w.repeat || w.streak) return false; w.streak = tok; if (w.date || w.span) { w.since = w.date ?? w.span; w.date = w.span = null; }
    mark(w, 'recurrence', tok);
    return true;
  },
  period(w, tok) { if (w.period) return false; w.period = tok; mark(w, 'recurrence', tok); return true; }
};

function noteRelation(w, tok) {
  if (tok.lead === 'before' || tok.tail === 'before' || tok.within) w.deadline = true;
  if (tok.ahead && tok.t === 'span') w.ahead = true;
  if (tok.lead === 'after' || tok.tail === 'after') w.after = tok.t === 'date' || tok.t === 'span' ? 'date' : 'clock';
  if (tok.tail === 'beforeEnd') w.endBy = true;
  if (tok.lead === 'approx' || tok.tail === 'approx') w.approx = true;
  if (tok.lead === 'to') w.leadTo = true;
}
function join(w, tok, link, s) {
  const ok = link === 'to' || w.only === 'end' ? addEndSide(w, tok) : ADD[tok.t](w, tok, link, s);
  if (!ok) return false;
  noteRelation(w, tok);
  w.to = Math.max(w.to, tok.stop); w.toks.push([tok, link]);
  return true;
}
// 「週二和週四下午三點」「早上八點和晚上八點」：一件事有兩個時間，先存起來，沒說到的欄位互相補
function alternate(w, tok, link, s) {
  const dateLike = tok.t === 'date', timeLike = tok.t === 'clock' || tok.t === 'part' || tok.t === 'clocks';
  if (!(dateLike && w.date) && !(timeLike && (w.clock || w.part))) return false;
  const saved = Object.fromEntries(SLOTS.map((k) => [k, w[k] ?? null]));
  for (const k of SLOTS) w[k] = null;
  if (!ADD[tok.t](w, tok, 'near', s)) { Object.assign(w, saved); return false; }
  w.alts.push(saved); w.either = link === 'or';
  noteRelation(w, tok); w.to = tok.stop; w.toks.push([tok, link]);
  return true;
}

// 「每天下班後運動，週末休息」：前面有固定的事，這裡說的是哪幾天不用
const REST = Y`(?:那[次天週堂場]|當天|這次|的)?(?:就|則|都|先|會|也)*(?:休息|放假|休假|暫停|免|不用|不要|不必|不去|不上|不跑|不排|跳過|略過|取消|停(?:課|一次)?)(?:了|一次)?(?=$|[\s,。;、])`;
const ALSO = R`^\s*(?:、|和|跟|與|及|以及|還有|and|&)\s*$`, NAMES_DAY = new Set(['date', 'span', 'weekdays', 'part']);
// 「除了週一和週三」往後接、「週一跟週三不行」往前接
function exceptGroup(groups, w, tok, s) {
  const gap = w ? s.slice(w.to, tok.start) : '', bare = w && !w.except && !w.repeat && !w.clock && !w.length && (GLUE.test(gap) || AND.test(gap)) && tok.tail === 'except';
  if (w?.except && w.open && ALSO.test(gap) && NAMES_DAY.has(tok.t)) { w.except.push(tok); w.to = tok.stop; mark(w, 'constraints', tok); return w; }
  const out = { ...newWhen(tok), except: [tok], open: tok.lead === 'except' };
  if (bare) { groups.pop(); out.from = w.from; out.except.unshift(...w.toks.map(([x]) => x)); }
  out.marks = [{ field: 'constraints', from: out.from, to: out.to }];
  groups.push(out);
  return out;
}
// 「本週五（12/25）」「開會（下午三點）」：括號跟著時間一起拿掉
function closeParens(w, s) {
  const inside = s.slice(w.from, w.to), open = [...inside].filter((c) => c === '(').length - [...inside].filter((c) => c === ')').length;
  if (open > 0 && s[w.to] === ')') w.to++; else if (!open && s[w.from - 1] === '(' && s[w.to] === ')') { w.from--; w.to++; }
}
// 「下週一開始上班」：只有一天，「開始」是在說這件事
const isFirstDay = (w, s) => w.toks.length === 1 && w.toks[0][0].t === 'date' && w.toks[0][0].tail === 'start' && w.toks[0][0].lead !== 'from' && /[\u4e00-\u9fff]/.test(s[w.to] ?? '');
// 換行多半是另一件事；只有整行都是時間（「12/24」自己一行）才往下一行接
const aloneInLine = (s, w) => !s.slice(s.lastIndexOf('\n', w.from) + 1, w.from).trim();

/** 把詞塊組成一段一段的 W。 */
export function groupTokens(tokens, s) {
  const groups = [];
  let w = null;
  for (const raw of tokens) {
    // 「每年母親節訂花」：節日已經寫進規則，名字留在標題裡
    if (w?.repeat?.fest && raw.say === 'fest' && raw.from === w.to) continue;
    // 「12/31 跨年倒數活動」：日期說過了，接著內容的節日是名稱
    if (raw.say === 'fest' && w?.date?.date === raw.date && w.date.say !== 'fest' && at(NAMED_DAY, s, raw.to) && !at(TIME_NEXT, s, raw.to)) continue;
    let tok = annotate(raw, s, w ? w.to : 0);
    if (!tok.tail && NAMES_DAY.has(tok.t) && groups.some((g) => g.repeat)) { const m = at(REST, s, tok.to); if (m) tok = { ...tok, tail: 'except', stop: tok.to + m[0].length }; }
    if (tok.lead === 'except' || tok.tail === 'except' || (w?.except && w.open && ALSO.test(s.slice(w.to, tok.start)) && NAMES_DAY.has(tok.t))) { w = exceptGroup(groups, w, tok, s); continue; }
    const gap = w ? s.slice(w.to, tok.start) : null, link = w && !w.except && (!gap.includes('\n') || aloneInLine(s, w)) && linkOf(gap, tok, w);
    if (link && (join(w, tok, link, s) || ((link === 'and' || link === 'or') && alternate(w, tok, link, s)))) continue;
    // 沒有接在前一段後面的「-」是條列符號，不是「到」
    if (tok.lead === 'dash') tok = { ...tok, lead: null, start: tok.from };
    w = newWhen(tok);
    if (['date', 'span', 'part', 'clock'].includes(tok.t) && (tok.lead === 'to' || tok.tail === 'end')) w.only = 'end';
    if (w.only === 'end') addEndSide(w, tok); else ADD[tok.t](w, tok, 'near', s);
    noteRelation(w, tok); w.toks.push([tok, 'near']);
    groups.push(w);
  }
  for (const g of groups) closeParens(g, s);
  if (!groups.some((g) => g.repeat || g.streak || g.weekdays || g.count)) for (const g of groups) if (isFirstDay(g, s)) g.to = g.toks[0][0].to;
  for (const g of groups) if (isNamedDay(g, s) || isTrailingName(g, s) || inContent(g, s)) g.soft = true;
  return groups;
}

/** 把後面那段時間補進前面那段（「明天開會」「下午三點」）；兩段說的是不同時間就回 null。 */
export function mergeWhen(a, b, s) {
  if (a.alts.length || b.alts.length) return null;
  const w = { ...a, marks: [...a.marks], toks: [...a.toks], alts: [], from: b.from };
  for (const [tok, link] of b.toks) if (!join(w, tok, link === 'near' && b.only === 'end' ? 'to' : link, s)) return null;
  return { ...w, from: Math.min(a.from, b.from), to: Math.max(a.to, b.to) };
}

/** 把「一件事好幾個時間」攤開；沒說到的日期跟前一個，沒說到的時刻跟後一個。 */
export function expandAlts(w) {
  if (!w.alts.length) return [w];
  const last = Object.fromEntries(SLOTS.map((k) => [k, w[k] ?? null])), list = [...w.alts, last].map((x) => ({ ...x }));
  const time = ['part', 'clock', 'endClock', 'endPart', 'endDateTok', 'length', 'phrase'], date = ['date', 'endDate', 'span'];
  const copy = (to, from, keys) => { for (const k of keys) to[k] = from[k]; };
  for (let k = 1; k < list.length; k++) if (!list[k].date && !list[k].span) copy(list[k], list[k - 1], date);
  for (let k = list.length - 2; k >= 0; k--) if (!list[k].clock && !list[k].part) copy(list[k], list[k + 1], time);
  return list.map((x) => ({ ...w, ...x, alts: [] }));
}

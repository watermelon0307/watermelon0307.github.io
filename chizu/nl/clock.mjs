// 「幾點」與「多久」：時刻、時段（下午、睡前）、長度（一個半小時、三天）、從現在算起（半小時後）。
// 詞塊：{ t:'clock', h, m, part } 時刻（part＝早上／下午…，null 表示沒說）；{ t:'part', part } 時段；{ t:'length', min }；{ t:'days', n }；{ t:'moment', min } 從現在起幾分鐘；{ t:'soon' } 晚點、等一下
import { Y, R, at, dict, behind } from './fold.mjs';
import { N, QTY, num, inNumber } from './number.mjs';
import { clockText, toMin } from './env.mjs';
import { startsAction } from './lexicon.mjs';

const token = (t, i, to, more) => ({ t, from: i, to, ...more });

// ---- 時段 ----
// day：怎麼把「8 點」換成 24 小時制；times：只說時段時建議哪幾個時刻（pref 的那個排最前面，跟著偏好設定走）
const PARTS = {
  dawn: { day: 'dawn', times: ['01:00', '03:00', '05:00'] }, early: { day: 'am', times: ['05:30', '06:00', '06:30'] }, morning: { day: 'am', pref: 'morning', times: ['10:00', '11:00', '11:30'] },
  noon: { day: 'noon', pref: 'noon', times: ['12:30', '13:00', '13:30'] }, afternoon: { day: 'pm', pref: 'afternoon', times: ['15:30', '16:00', '17:00'] }, dusk: { day: 'pm', times: ['17:00', '17:30', '18:00'] },
  evening: { day: 'night', pref: 'evening', times: ['20:00', '21:00', '22:00'] }, late: { day: 'late', times: ['22:00', '23:00', '23:30'] },
  beforeWork: { day: 'am', times: ['07:30', '08:00', '08:30'] }, afterWork: { day: 'night', times: ['18:30', '19:00', '19:30'] }, afterSchool: { day: 'pm', times: ['16:30', '17:00', '17:30'] },
  afterBreakfast: { day: 'am', times: ['08:30', '09:00', '09:30'] }, afterLunch: { day: 'pm', times: ['13:00', '13:30', '14:00'] }, afterDinner: { day: 'night', times: ['19:30', '20:00', '20:30'] }, bedtime: { day: 'night', times: ['22:00', '22:30', '23:00'] }
};
const PART_OF = dict({
  凌晨: 'dawn', 清晨: 'early', 清早: 'early', 大清早: 'early', 一大早: 'early', 大早: 'early', 晨間: 'early', 早晨: 'morning', 早上: 'morning', 上午: 'morning', 一早: 'morning', 早: 'morning',
  中午: 'noon', 正午: 'noon', 午間: 'noon', 午休: 'noon', 午休時間: 'noon', 下午: 'afternoon', 午後: 'afternoon', 傍晚: 'dusk', 黃昏: 'dusk', 晚上: 'evening', 晚間: 'evening', 夜晚: 'evening', 夜間: 'evening', 入夜: 'evening', 晚: 'evening',
  深夜: 'late', 半夜: 'late', 大半夜: 'late', 午夜: 'late', 夜裡: 'late', 睡前: 'bedtime', 睡覺前: 'bedtime', 上班前: 'beforeWork', 下班: 'afterWork', 下課: 'afterSchool', 放學: 'afterSchool', 早餐: 'afterBreakfast', 午餐: 'afterLunch', 午飯: 'afterLunch',
  晚餐: 'afterDinner', 晚飯: 'afterDinner', 飯: 'afterDinner', 吃飽: 'afterDinner', 吃飽飯: 'afterDinner', 吃飯: 'afterDinner', 吃完飯: 'afterDinner', 吃過飯: 'afterDinner',
  morning: 'morning', afternoon: 'afternoon', evening: 'evening', night: 'evening', tonight: 'evening', noon: 'noon', lunchtime: 'noon', midnight: 'late', am: 'morning', pm: 'afternoon'
});
// 單一個「早」「晚」很容易是別的詞（早退、晚餐），前面是日子、或後面緊接幾點才算
// 早班、晚班是班別，字留在名稱裡；「明晚班親會」「明早班會」「今晚班機延誤」的班是後面那個詞的，前面照樣是時段
const SHIFT = '班(?!會(?!議)|親|級|機|車|上(?!班)|導|聚|長|代|遊|費|服|際)';
const PART = Y`凌晨|大清早|清早|清晨|一大早|大早|一早(?!就)|晨間|早晨|早上|上午|中午|正午|午間|午休(?:時間)?|下午(?!茶)|午後|傍晚|黃昏|晚上|晚間|夜晚|夜間|深夜|大半夜|半夜|午夜(?=\s|$|[,。、\d一二三四五六七八九十前後到要去])|夜裡|入夜|(下班|下課|放學|晚餐|晚飯|午餐|午飯|早餐|吃飽飯?|吃[完過]?飯|飯)(?:以|之)?後(?!天)|(下班|放學)(?=順路|順便|[去買接])|睡覺?前|上班前|早(?![睡起退到點餐會操教療安日就]|${SHIFT})|晚(?![睡點餐會宴安霞報婚回到飯]|${SHIFT})`;
const CLAUSE_START = R`(?:^|[\s,。;、我們\ue001]|今天|明天|後天)$`, PART_EN = /(?:in the |at )?(morning|afternoon|evening|tonight|night|noon|midnight|lunchtime)\b/y;
// movie night、date night 的 night 是內容；前面是日子、時刻或停頓才是時段
const EN_PART_OK = /(?:^|[^a-z\s])\s*$|\b(?:[a-z]*day|tomorrow|tmr|tonight|this|every|each|on|late|early|or|and|am|pm|mon|tue|wed|thu|fri|sat|sun)\s+$/;
const NOT_EARLY = R`[提最及趁還愈越]`, DAY_BEFORE = R`[今明昨每天日號一二三四五六]\s?$`, CLOCK_AFTER = Y`\s?(?:\d|[一二兩三四五六七八九十]+(?:點|:|時))`, EIGHT = Y`(七|八|九|十)(?![點時:個人天號月分]|[一二三四五六七八九十])`;

// 「下班前」「晚餐前」是有點鐘的：算成那個時刻，後面的「前」由關係詞處理
const DAILY_POINT = Y`(下班|放學|午休|午餐|午飯|晚餐|晚飯)(?=(?:以|之)?前(?!菜))|(正午)|(?:at )?(noon|midnight)\b`, EARLY_CLASS = Y`早([七八九十])(?![\d點時:個人天號月分一二三四五六七八九十])`, POINT_HOUR = dict({ 下班: 18, 放學: 16, 午休: 12, 午餐: 12, 午飯: 12, 晚餐: 18, 晚飯: 18, 正午: 12, noon: 12, midnight: 24 });

const TOLD_WHEN = R`(?:早上|上午|中午|下午|傍晚|晚上|今晚|明晚|[\d一二兩三四五六七八九十][點:])`;
function readPart(s, i) {
  const point = at(DAILY_POINT, s, i);
  if (point && !/[a-z]/.test(s[i - 1] ?? '')) return token('clock', i, i + point[0].length, { h: POINT_HOUR[point[1] ?? point[2] ?? point[3]], m: 0, part: null, exact: true });
  // 「明天第一節早八微積分」＝早上八點的課
  const early = at(EARLY_CLASS, s, i);
  if (early && !NOT_EARLY.test(s[i - 1] ?? '')) return token('clock', i, i + 2, { h: num(early[1]), m: 0, part: 'morning' });
  let m = at(PART_EN, s, i);
  if (m) return (m[1] === 'tonight' && !/[a-z]/.test(s[i - 1] ?? '')) || EN_PART_OK.test(behind(s, i)) ? token('part', i, i + m[0].length, { part: PART_OF[m[1]] }) : null;
  m = at(PART, s, i);
  if (!m) return null;
  // 「明天晚上在餐廳吃飯後集合」：已經說了什麼時候，「吃飯後」是內容
  if ((/^吃[完过]?饭/.test(m[0]) || (/^饭/.test(m[0]) && /吃[完过]?$/.test(behind(s, i, 2)))) && TOLD_WHEN.test(s.slice(0, i).split(/[,。;\n]/).pop())) return null;
  // 「加入夜曲」「放入夜燈」：入是前面那個字的
  if (m[0] === '入夜' && /[加放列纳投进输收陷混带纳并编归汇]$/.test(behind(s, i, 1))) return null;
  // 「下班去買菜」是下班後；「接小孩放學順便買晚餐」的放學是內容
  if (m[2] && !CLAUSE_START.test(behind(s, i))) return null;
  const end = i + m[0].length;
  if (m[0].length === 1) {
    if (!DAY_BEFORE.test(behind(s, i)) && !at(CLOCK_AFTER, s, end)) return null;
    const short = m[0] === '早' && at(EIGHT, s, end); // 「明天早八」＝早上八點的課
    if (short) return token('clock', i, end + 1, { h: num(short[1]), m: 0, part: 'morning' });
  }
  return token('part', i, end, { part: PART_OF[m[1] ?? m[2] ?? m[0]] });
}

/** 只說時段時的 2–3 個建議；after＝今天已經過了的時間不再建議。 */
export function suggestTimes(part, env, after = -1) {
  const p = PARTS[part], first = p.pref ? toMin(env.prefs[p.pref]) : -1;
  const list = [...(p.pref ? [first] : []), ...p.times.map(toMin).filter((t) => t > first)].filter((t) => t > after);
  // 這個時段快過完了：從下一個整點或半點開始給
  for (let t = Math.floor(after / 30) * 30 + 30; list.length < 2 && t < 1440; t += 30) if (!list.includes(t)) list.push(t);
  return list.sort((a, b) => a - b).slice(0, 3).map(clockText);
}
export const dayKind = (part) => PARTS[part]?.day ?? null;

/** 12 小時制 → 當天第幾分鐘（超過 1440 表示隔天，例如晚上十二點）。part 為 null 且說不準時回 null。 */
export function toMinutes({ h, m, part, exact }) {
  const kind = dayKind(part);
  if (exact || h > 12 || (h === 0 && !kind)) return h * 60 + m;
  if (kind === 'dawn') return (h % 12) * 60 + m;
  if (kind === 'am') return h * 60 + m;
  if (kind === 'noon') return (h < 6 ? h + 12 : h) * 60 + m;
  if (kind === 'pm') return (h % 12 + 12) * 60 + m;
  if (kind === 'night' || kind === 'late') return (h === 12 || h === 0 ? 24 : h < 5 ? h + 24 : h + 12) * 60 + m;
  return h === 12 ? 720 + m : null;
}

// ---- 時刻 ----
const MINUTE = Y`半(?![個天年月價糖熟]|小時|鐘頭)|([一二兩三1-3])刻(?!鐘)|整(?![理修合頓])|鐘(?![頭聲錶擺])|過?([零〇]?${N})分(?![鐘之店館部享析鏡])|[零〇]([一二三四五六七八九])|([0-5]\d|[二三四五]?十[一二三四五六七八九]?)(?!\d|[個小天點人位樓號份件杯次塊元歲年月公度%分頁場題支台張間坪種組家])`;
function readMinute(s, i) {
  const m = at(MINUTE, s, i);
  if (!m) return { m: 0, to: i };
  const v = m[0][0] === '半' ? 30 : m[1] ? num(m[1]) * 15 : m[2] ? num(m[2].replace(/^[零〇]/, '') || '0') : m[3] ? num(m[3]) : m[4] ? num(m[4]) : 0;
  return v < 60 ? { m: v, to: i + m[0].length, said: true } : { m: 0, to: i };
}

const COLON = Y`([01]?\d|2[0-4])\s?:\s?([0-5]\d)(?::[0-5]\d)?(?!\d)(?:\s?(am|pm|a\.m\.|p\.m\.)(?![a-z]))?`, DOT = Y`(${N})\s?點\s?`, SHI = Y`(${N})時(?:(${N})分)?(?![間候段期代尚差區刻常])`;
const TO_GO = Y`差\s?(${N})分鐘?(?:就|到)?\s?(${N})點`, SHORT_OF = Y`(${N})點\s?差\s?(${N})分鐘?`, PACKED = Y`([01]\d|2[0-3])([0-5][05])(?!\d|\s?[字元塊個人年月日號公頁篇首張%.\-/:步卡])`;
const EN_CLOCK = /(?:at\s+|@\s*)?(\d{1,2})(?:[:.]([0-5]\d))?\s?(am|pm|a\.m\.|p\.m\.)(?![a-z])/y, EN_FRONT = /(am|pm)\s?(\d{1,2})(?::([0-5]\d))?(?!\d)/y, EN_AT = /at\s+(\d{1,2})(?::([0-5]\d))?(?!\d|\s?(?:am|pm|st|nd|rd|th|%|people|percent))/y;
const EN_PAST = /(?:at\s+)?(half|quarter|\d{1,2})\s+(past|to)\s+(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/y;
const COUNT_NOUN = Y`(?:的)?(?:建議|意見|結論|原因|注意|理由|重點|要求|說明|心得|感想|問題|好處|壞處|優點|缺點|差異|不同|改進|方向|策略|方案|共識|事項|聲明|想法|要點|提議|請求|疑問|觀察|發現|分析|摘要|總結|評論|補充|條件|原則|水|式|心|點|都)`, COUNT_VERB = R`[第幾這那共列有前]$`;
const DECIMAL = Y`[零〇一二三四五六七八九](?![十分點刻半整鐘])`, ONE_OK = Y`\s*(?:$|[,。、;!?)]|到|至|~|-|開|集合|出發|報到|準時|左右|以?前|以?後|之前|之後)`;
const APPROX = Y`\s?(?:左右|上下|前後|初頭|出頭|許|多)`;

// 「整理三點建議」「有一點累」：點不一定是時刻。near＝前面剛讀過日期或時段，那就一定是時刻
function isCount(s, i, end, h, minute, near) {
  if (near) return false;
  if (at(DECIMAL, s, end) && !minute.said) return true;
  if (minute.said) return false;
  if (at(COUNT_NOUN, s, end) || COUNT_VERB.test(behind(s, i))) return true;
  if (h !== 1 || /\d/.test(s[i])) return false;
  const reads = at(ONE_OK, s, end) || startsAction(s, end), alone = !/[\u4e00-\u9fff]/.test(s[i - 1] ?? '') || ONE_BEFORE.test(behind(s, i));
  return !(reads && alone);
}
const ONE_BEFORE = R`(?:到|從|在|至|約|我|要|是|於|就)$`;

function finishClock(tok, s) {
  const m = at(APPROX, s, tok.to);
  return m ? { ...tok, to: tok.to + m[0].length, approx: true } : tok;
}
const clock = (s, i, to, h, m, more) => (h <= 24 && m < 60 ? finishClock(token('clock', i, to, { h, m, part: null, ...more }), s) : null);
const EN_PART = (w) => PART_OF[w[0] === 'a' ? 'am' : 'pm'];

function readEnglishClock(s, i, near) {
  let m = at(EN_CLOCK, s, i);
  if (m && !/[\d:.]/.test(s[i - 1] ?? '')) return clock(s, i, i + m[0].length, +m[1], +(m[2] ?? 0), { part: EN_PART(m[3]) });
  if (/[a-z0-9]/.test(s[i - 1] ?? '')) return null;
  m = at(EN_FRONT, s, i);
  if (m) return clock(s, i, i + m[0].length, +m[2], +(m[3] ?? 0), { part: EN_PART(m[1]) });
  m = at(EN_AT, s, i);
  if (m) return clock(s, i, i + m[0].length, +m[1], +(m[2] ?? 0));
  m = at(EN_PAST, s, i);
  if (!m) return null;
  const words = 'one two three four five six seven eight nine ten eleven twelve'.split(' '), h = +m[3] || words.indexOf(m[3]) + 1, min = m[1] === 'half' ? 30 : m[1] === 'quarter' ? 15 : +m[1];
  return m[2] === 'past' ? clock(s, i, i + m[0].length, h, min) : clock(s, i, i + m[0].length, h === 1 ? 12 : h - 1, 60 - min);
}

function readClock(s, i, env, near) {
  const before = s[i - 1] ?? '';
  let m = readEnglishClock(s, i, near);
  if (m) return m;
  m = at(COLON, s, i);
  if (m && !/[\d:./a-z]/.test(before)) return clock(s, i, i + m[0].length, +m[1], +m[2], m[3] ? { part: EN_PART(m[3]) } : { exact: /^0\d/.test(m[1]) });
  m = at(TO_GO, s, i);
  if (m) { const h = num(m[2]), short = num(m[1]); return clock(s, i, i + m[0].length, h === 1 ? 12 : h - 1, 60 - short); }
  if (/[第每]/.test(before) || inNumber(s, i)) return null;
  m = at(SHORT_OF, s, i);
  if (m) { const h = num(m[1]); return clock(s, i, i + m[0].length, h === 1 ? 12 : h - 1, 60 - num(m[2])); }
  m = at(DOT, s, i);
  if (m) {
    const h = num(m[1]), end = i + m[0].length, minute = readMinute(s, end);
    return isCount(s, i, end, h, minute, near) ? null : clock(s, i, minute.said ? minute.to : i + m[0].trimEnd().length, h, minute.m);
  }
  m = at(SHI, s, i);
  if (m && (near || (/\d/.test(m[1]) && m[2]))) return clock(s, i, i + m[0].length, num(m[1]), m[2] ? num(m[2]) : 0);
  m = near && at(PACKED, s, i);
  return m ? clock(s, i, i + m[0].length, +m[1], +m[2], { exact: true }) : null;
}

// 「3–5 點」「兩三點」：第一個數字沒有「點」
const BARE_RANGE = Y`(${N})\s?(?:到|至|~|-)\s?(${N})\s?(點|時|am|pm)(半|整(?![理修合頓])|鐘(?!頭))?`, PAIR = Y`(一兩|一二|兩三|二三|三四|四五|五六|六七|七八|八九|九十)點(半)?`;
function readBareRange(s, i, env, near) {
  if (/[/第]/.test(s[i - 1] ?? '') || inNumber(s, i)) return null;
  let m = at(PAIR, s, i);
  if (m && (near || !at(COUNT_NOUN, s, i + m[0].length))) return finishClock(token('clock', i, i + m[0].length, { h: num(m[1][0]), m: m[2] ? 30 : 0, part: null, approx: true }), s);
  m = at(BARE_RANGE, s, i);
  if (!m || num(m[1]) > 24 || num(m[2]) > 24) return null;
  const part = /[ap]m/.test(m[3]) ? EN_PART(m[3]) : null, to = i + m[0].length;
  return token('clocks', i, to, { a: token('clock', i, i + m[1].length, { h: num(m[1]), m: 0, part }), b: token('clock', to - 1, to, { h: num(m[2]), m: m[4] === '半' ? 30 : 0, part }) });
}

// ---- 多久 ----
const HOURS = Y`(${QTY})\s?(個半|個)?\s?(?:小時|鐘頭|hours?|hrs?|h(?![a-z]))(半(?!夜))?(?:又|零|\s)*(?:(${N})\s?(?:分鐘?|mins?|minutes?|m(?![a-z])))?`, MINUTES = Y`(${QTY}|\d{3})\s?(?:分鐘|minutes?\b|mins?\b)`, KE = Y`([一兩二三1-3])刻鐘`;
const EN_LENGTH = /(?:for\s+)?(?:half an hour|half hour|an hour and a half|an hour|one hour|two hours|three hours)\b/y, EN_LENGTHS = { 'half an hour': 30, 'half hour': 30, 'an hour and a half': 90, 'an hour': 60, 'one hour': 60, 'two hours': 120, 'three hours': 180 }, EN_FOR = /for\s+(?=\d|an?\b|half)/y;
const LATER = Y`(?:(?:之|以)?(後|內)|過後)(?!悔|天)|\s?(?:later|from now)\b`, IN_LEAD = /(?:^|[^a-z])in\s$/;
const DAYS_NIGHTS = Y`(${N})天(${N})[夜晚]`, WHOLE_DAY = Y`一?整天|全天|全日(?!空|制)|整日|all[- ]day`, DAYS = Y`(${N})(?:天|days?\b)(?!後|內|前|之|以|一次|兩頭|打魚|工作制|份|數)`, HALF_DAY = Y`(?:一個)?(?:半天|整個?(?:早上|上午|下午|晚上)|一?(?:早上|上午|下午|晚上)都)(?!後|內|前)`, WEEKS = Y`(${N})個?(?:週|星期|禮拜)(?![一二三四五六日天末年歲後內前之以]|一次)`;
const NOT_LENGTH_BEFORE = R`[第每前隔這那]`;

/** 一個半小時、90 分鐘、1 小時 30 分 → { min, to } */
function minutesAt(s, i) {
  let m = at(HOURS, s, i);
  if (m) return { min: Math.round((num(m[1]) + (m[2]?.length === 2 || m[3] ? 0.5 : 0)) * 60) + (m[4] ? num(m[4]) : 0), to: i + m[0].trimEnd().length };
  m = at(MINUTES, s, i);
  if (m) return { min: Math.round(num(m[1])), to: i + m[0].length };
  m = at(KE, s, i);
  if (m) return { min: num(m[1]) * 15, to: i + m[0].length };
  m = at(EN_LENGTH, s, i);
  return m ? { min: EN_LENGTHS[m[0].replace(/^for\s+/, '')], to: i + m[0].length } : null;
}

function readLength(s, i) {
  if (NOT_LENGTH_BEFORE.test(s[i - 1] ?? '') || inNumber(s, i) || (/[a-z]/.test(s[i]) && /[a-z0-9]/.test(s[i - 1] ?? ''))) return null;
  const lead = at(EN_FOR, s, i), start = lead ? i + lead[0].length : i, r = minutesAt(s, start);
  if (r && r.min > 0) {
    const later = at(LATER, s, r.to);
    if (later) return token('moment', i, r.to + later[0].length, { min: r.min, within: later[1] === '内' });
    return IN_LEAD.test(behind(s, i)) ? token('moment', i - 3, r.to, { min: r.min }) : token('length', i, r.to, { min: r.min });
  }
  // 「有兩天沒睡」「有一天」：天數前面是「有」，多半在說事情
  if (s[i - 1] === '有') return null;
  let m = at(DAYS_NIGHTS, s, i);
  if (m) return token('days', i, i + m[0].length, { n: num(m[1]) });
  m = at(WHOLE_DAY, s, i);
  if (m) return token('days', i, i + m[0].length, { n: 1, whole: true });
  m = at(HALF_DAY, s, i);
  if (m) return token('length', i, i + m[0].length, { min: 240, half: true });
  m = at(DAYS, s, start);
  if (m && num(m[1]) >= 1) return token('days', i, start + m[0].length, { n: num(m[1]) });
  m = at(WEEKS, s, i);
  return m ? token('days', i, i + m[0].length, { n: num(m[1]) * 7 }) : null;
}

const SOON = Y`等一下|等下|等會兒?|等等(?=[,\s]|提醒|叫|要|去)|待會兒?|晚一?點(?!名|心)|稍後|稍晚|一會兒?後?|現在(?![的進是])|right now|later today|later(?=\s|$)`, IS_NOW = R`現在|now`;
function readSoon(s, i) {
  const m = at(SOON, s, i);
  return m && !/[a-z]/.test(s[i - 1] ?? '') ? token('soon', i, i + m[0].length, { now: IS_NOW.test(m[0]) }) : null;
}

/** 從 s[i] 讀一個時刻、時段或長度詞塊。near＝前一個詞塊緊接在前面而且是日期或時段。 */
export const readTime = (s, i, env, near) => readSoon(s, i) ?? readPart(s, i) ?? readBareRange(s, i, env, near) ?? readClock(s, i, env, near) ?? readLength(s, i);

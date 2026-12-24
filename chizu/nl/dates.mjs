// 「哪一天」：把日期的說法讀成日期。每個 read 函式從 s[i] 開始讀，讀不到回 null。
// 詞塊：{ t:'date', date, say } 一天；{ t:'span', a, b, unit, date } 一段（下週、週末、這個月）；{ t:'weekdays', days } 好幾個星期幾；{ t:'someday' } 改天
import { fromLunar, festivalDate } from '../cal/lunar.mjs';
import { Y, R, at, dict, behind } from './fold.mjs';
import { N, QTY, num, inNumber } from './number.mjs';
import { longHoliday } from './holiday.mjs';
import { addDays, addMonths, weekday, ymd, shiftMonth, monthLast, mondayOf, nthWeekday, diffDays } from './env.mjs';

const token = (t, i, to, more) => ({ t, from: i, to, ...more });
export const WK = '(?:週|星期|禮拜)';
const WD = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 7, 天: 7, 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7 };
export const weekdayNo = (c) => WD[c];
const NTH_NO = dict({ 今: 0, 明: 1, 後: 2, 去: -1, 前: -2 });

// ---- 星期 ----
// 「下週一起吃飯」的「一」屬於後面的詞。只有前面自己就說得通（下週、每週）時才需要判斷
const CLASH = Y`一(?:起(?!床|飛|跑|訖|點)|些|直(?!播|升|達|排)|定(?!期|時|位|存|價|案|稿)|個|下(?!午|班|課)|樣(?!品|張|本)|般|同(?!事|學|步)|併|律(?!師)|[次場趟堂頓天家群口共部本份篇集章道邊票切向年]|整[天個週]|早(?!上|晨|會|餐|班|課|點|操|自|[\d七八九十])|大早|人(?!事|資)|對一|小時|日[遊本文語]|月(?![會考報底初]))|二(?:手(?:書|車|衣|貨|店|市集|商品|家具|拍賣|包)|胡|[次樓館廠林姊哥弟]|重奏|十[天日個人分位]|房東)|三(?:[天日個次場位堂國芝義峽杯菜餐鐵亞總樓館]|人(?!事|資)|小時|溫暖|十[天日個人分位]|重[區埔])|[四五六](?:[天個次場位堂樓館]|人(?!事|資|員)|小時|十[天日個人分位])|四(?:川|物|季|四南村)|五(?:金[行百]|分埔|股[區工]|福)|六(?:福村|龜|合夜市)|[日天](?:本|文(?![化創藝具件學旦山湖章])|語|韓|劇|記|常|系|式|圓|幣|誌|曆|出|落|照|光|月潭|子|期|程|用品|母|氣|數|后|使|然|堂)`;
export const digitBelongsNext = (s, i) => at(CLASH, s, i) !== null;

const WEEK = Y`(上上|上|這|本|當|下下下|下下|下)?(?:一?個|一)?${WK}([一二三四五六日天末]|[1-7](?![\d天次個堂點:.%]|/\d{1,2}(?![/\d])))`;
const WEEK_ONLY = Y`(上上|上|這|本|下下下|下下|下)(?:一?個|一)?${WK}`;
const WEEKS = dict({ 上上: -2, 上: -1, 這: 0, 本: 0, 當: 0, 下: 1, 下下: 2, 下下下: 3 });
export const weekShift = (prefix) => WEEKS[prefix] ?? 0;
const wholeWeek = (monday) => ({ a: monday, b: addDays(monday, 6) }), weekend = (monday) => ({ a: addDays(monday, 5), b: addDays(monday, 6) });
/** 沒加「這／下」的週三＝今天之後最近的那個週三。 */
export const nextWeekday = (from, wd) => addDays(from, ((wd - weekday(from) + 6) % 7) + 1);

function readWeek(s, i, env) {
  const monday = mondayOf(env.today), m = at(WEEK, s, i), end = m && i + m[0].length;
  if (m && !(m[1] && digitBelongsNext(s, end - 1))) {
    const weeks = WEEKS[m[1]], wd = WD[m[2]];
    if (wd) return token('date', i, end, { say: 'weekday', wd, prefix: m[1], date: weeks === undefined ? nextWeekday(env.today, wd) : addDays(monday, weeks * 7 + wd - 1) });
    const r = weekend(addDays(monday, (weeks ?? 0) * 7));
    return token('span', i, end, { ...r, unit: 'weekend', date: r.a < env.today && r.b >= env.today ? env.today : r.a });
  }
  const w = at(WEEK_ONLY, s, i);
  return w && token('span', i, i + w[0].length, { ...wholeWeek(addDays(monday, WEEKS[w[1]] * 7)), unit: 'week', date: null });
}

const LIST_HEAD = Y`(上|這|本|下下|下)?(?:個)?${WK}(?=[一二三四五六日天])`, LIST_RANGE = Y`([一二三四五六日天])\s?(?:到|至|~|-)\s?${WK}?([一二三四五六日天])(?![點時月])`;
const LIST_NEXT = Y`\s?[、,和跟與及/]\s?(${WK})?([一二三四五六日天])(?![點時月個])`, CLOCK_NEXT = R`^[點時月號]`;

function compactDays(s, start) {
  const days = [];
  for (let j = start; WD[s[j]] && !/\d/.test(s[j]); j++) {
    const wd = WD[s[j]];
    // 要越來越大（一三五），而且不能是後面詞的開頭（週三四點、週六日本行）
    if (days.length && (wd <= days[days.length - 1] || CLOCK_NEXT.test(s[j + 1] ?? '') || digitBelongsNext(s, j))) break;
    days.push(wd);
  }
  return days;
}
/** 週一三五、週一、三、五、週一到週五。bare＝「週」已經讀過了（每週…）。 */
export function readWeekdays(s, i, { bare = false } = {}) {
  const h = bare ? [''] : at(LIST_HEAD, s, i);
  if (!h) return null;
  const start = i + h[0].length, r = at(LIST_RANGE, s, start);
  if (r && WD[r[1]] !== WD[r[2]] && !digitBelongsNext(s, start + r[0].length - 1)) {
    const a = WD[r[1]], b = WD[r[2]];
    return token('weekdays', i, start + r[0].length, { days: span7(a, b), ranged: true, prefix: h[1] });
  }
  const days = compactDays(s, start);
  if (!days.length) return null;
  let j = start + days.length, joined = days.length > 1;
  for (let m; (m = at(LIST_NEXT, s, j)); j += m[0].length) {
    // 「週二和週四下午」沒說每週，是兩天各一次；「週一、三、五」才是固定的星期幾
    if ((m[1] && !bare) || days.includes(WD[m[2]]) || digitBelongsNext(s, j + m[0].length - 1)) break;
    days.push(WD[m[2]]); joined = true;
  }
  return joined || bare ? token('weekdays', i, j, { days: days.sort((a, b) => a - b), ranged: false, prefix: h[1] }) : null;
}

// ---- 相對的日子 ----
const REL = Y`大大後天|大後天|大前天|後天|前天|明天|明日|今天|今日|昨天|昨日|[今明昨](?=早|晚)|隔天|隔日|翌日|次日|第二天|當天|當日|同一天|同日`;
const REL_DAYS = dict({ 大大後天: 4, 大後天: 3, 後天: 2, 明天: 1, 明日: 1, 明: 1, 今天: 0, 今日: 0, 今: 0, 昨天: -1, 昨日: -1, 昨: -1, 前天: -2, 大前天: -3 });
const REL_BASE = dict({ 隔天: 1, 隔日: 1, 翌日: 1, 次日: 1, 第二天: 1, 當天: 0, 當日: 0, 同一天: 0, 同日: 0 });
// 「以後天天運動」「然後天黑」「目前天氣」：字湊巧相鄰，不是日期
const NOT_HOUTIAN = R`^(?:[以之然今往此最日會課飯午隨事病]後天|.?後天[天氣黑])`, NOT_QIANTIAN = R`^(?:[目提以之日午會飯睡]前天|.?前天氣)`;
function readRelative(s, i, env) {
  const m = at(REL, s, i);
  if (!m) return null;
  const w = m[0], end = i + w.length, around = (s[i - 1] ?? ' ') + s.slice(i, end + 1);
  if ((REL_DAYS[w] === 2 && NOT_HOUTIAN.test(around)) || (REL_DAYS[w] === -2 && NOT_QIANTIAN.test(around))) return null;
  return w in REL_DAYS ? token('date', i, end, { say: 'rel', date: addDays(env.today, REL_DAYS[w]) }) : token('date', i, end, { say: 'base', shift: REL_BASE[w], date: null });
}

const AFTER = Y`(再過|過)?(${QTY}|數|幾)(個半|個)?(天|日|週|星期|禮拜|月|年)(半)?(?:(?:之|以)?(後|內|前)(?!悔|期(?![中末])|往|進|面)|過後)?`, OF_WEEK = Y`的?${WK}([一二三四五六日天])`;
const IS_WEEK = R`週|星期|禮拜`, IS_AGO = R`前$`, IS_WITHIN = R`內$`, ORDINAL = R`[第每前隔個]`, OVER = R`^再過`;
function plusUnits(date, n, unit) {
  if (IS_WEEK.test(unit)) return addDays(date, Math.round(n * 7));
  if (!/[月年]/.test(unit)) return addDays(date, Math.round(n));
  const months = unit === '年' ? n * 12 : n, whole = Math.trunc(months);
  return addDays(addMonths(date, whole), Math.round((months - whole) * 30));
}
function readAfter(s, i, env) {
  const m = at(AFTER, s, i);
  if (!m || ORDINAL.test(s[i - 1] ?? '') || inNumber(s, i) || !(m[6] || OVER.test(m[0]) || R_PASSED.test(m[0]))) return null;
  let end = i + m[0].length;
  const n = num(m[2]);
  if (m[4] === '月' && !m[1] && !m[3] && !m[5] && m[6] && n >= 1 && n <= 12 && !/兩|两/.test(m[2])) return null;      // 「六月以前」「三月後」說的是月份；幾個月會說「三個月後」
  if (n === null) return token('someday', i, end, {});
  if (n > 400) return null;
  const amount = n + (m[3]?.length === 2 || m[5] ? 0.5 : 0);
  let date = plusUnits(env.today, IS_AGO.test(m[0]) ? -amount : amount, m[4]);
  const w = /[天日]/.test(m[4]) ? null : at(OF_WEEK, s, end);
  if (w) { end += w[0].length; date = IS_WEEK.test(m[4]) ? addDays(mondayOf(date), WD[w[1]] - 1) : weekday(date) === WD[w[1]] ? date : nextWeekday(date, WD[w[1]]); }
  return token('date', i, end, { say: 'after', date, within: IS_WITHIN.test(m[0]) });
}
const R_PASSED = R`過後$`;

const SOMEDAY = Y`改天(?:再[約說看喬議聊](?=$|[\s,。!]))?|哪天|哪一天|過幾天|過陣子|[找挑抓排]${N}天|找一?天|找個?(?:時間|空檔|空)|找空閒時間|有空的?時候?|有空再?|近期|這幾天|最近`, IS_FIND = R`找`;
const readSomeday = (s, i) => { const m = at(SOMEDAY, s, i); if (!m || (/^有空/.test(m[0]) && /[沒没]/.test(s[i - 1] || ''))) return null; return token('someday', i, i + m[0].length, { find: IS_FIND.test(m[0]) }); };          // 「問他有沒有空」不是說改天

// ---- 幾月幾號 ----
const FULL = Y`(\d{4})\s?[-/.年]\s?(${N})\s?[-/.月]\s?(${N})[日號]?(?!\d)`, FULL_HAN = Y`([一二][〇零一二三四五六七八九]{3})年(${N})月(${N})[日號]?`;
const ROC = Y`(?:民國\s?(\d{2,3})\s?年|(1[0-4]\d)年)(${N})月(${N})[日號]?|(1[0-4]\d)[/.](\d{1,2})[/.](\d{1,2})(?!\d)`, PACKED = Y`(20\d\d)(0[1-9]|1[0-2])([0-3]\d)(?!\d)`;
const MONTH_DAY = Y`(?:([今明後去前])年的?\s?)?(${N})\s?月\s?(${N})(?:\s?([日號]))?`;
const SLASH = Y`(?:([今明後去前])年的?\s?)?(\d{1,2})/(\d{1,2})(?![\d/]|\.\d|\s?(?:杯|匙|茶匙|大匙|小匙|碗|份|量|磅|匹|拍|顆|條|片|塊|圈|頁|冊|章|瓶|罐|包|盒|桶|盤|鍋|個(?!人)|本(?![人週周月季日校公店部班系院地台])|決賽|強))`, HALF_OF = R`(?:[讀看寫吃喝用做念背跑走剩聽畫塗刷倒花](?:完|掉|了|到)|[只還](?:剩下?|有)|剩下?|佔了?|超過|不到|少了|多了)\s?$`;
const DASHED = Y`(0[1-9]|1[0-2])[-.](0[1-9]|[12]\d|3[01])(?=\s|$|\(|[上下早晚中一二三四五六七八九十])`;
const SEPARATED = /[\s,(【:]/, MONTH_BAD_BEFORE = R`[\d第每]`;

// 沒寫年份：過了就是明年。才過兩個月內的，也可能是要補記，留給上層問
function thisOrNextYear(m, d, env, yearWord) {
  if (yearWord) return { date: ymd(env.y + NTH_NO[yearWord], m, d), sure: true };
  const now = ymd(env.y, m, d);
  return now && now >= env.today ? { date: now } : { date: ymd(env.y + 1, m, d), passed: now && diffDays(now, env.today) <= 60 ? now : null };
}
const dated = (i, m, r) => token('date', i, i + m[0].length, { say: 'md', ...r, ...(r.date ? null : { bad: m[0].trim() }) });
const fixed = (i, m, y, mo, d) => dated(i, m, { date: ymd(y, mo, d), sure: true });

function readFullDate(s, i) {
  const before = s[i - 1] ?? ' ';
  let m = at(FULL, s, i);
  if (m && !/\d/.test(before)) return fixed(i, m, +m[1], num(m[2]), num(m[3]));
  m = at(FULL_HAN, s, i);
  if (m) return fixed(i, m, num(m[1]), num(m[2]), num(m[3]));
  m = at(ROC, s, i);
  if (m && !/[\d/.]/.test(before)) return fixed(i, m, +(m[1] ?? m[2] ?? m[5]) + 1911, num(m[3] ?? m[6]), num(m[4] ?? m[7]));
  m = at(PACKED, s, i);
  return m && SEPARATED.test(before) && ymd(+m[1], +m[2], +m[3]) ? fixed(i, m, +m[1], +m[2], +m[3]) : null;
}
function readMonthDay(s, i, env) {
  const full = readFullDate(s, i), before = s[i - 1] ?? '';
  if (full) return full;
  let m = at(MONTH_DAY, s, i);
  // 「三月一起去」：沒有「號」的單一個中文字不當日期
  if (m && (m[4] || /\d|../.test(m[3])) && !MONTH_BAD_BEFORE.test(before) && num(m[2]) <= 12 && num(m[2]) >= 1) return dated(i, m, thisOrNextYear(num(m[2]), num(m[3]), env, m[1]));
  m = at(SLASH, s, i);
  // 「訂位：12/26」的冒號是標籤，「10:12/26」的不是
  const free = before === ':' ? !/\d/.test(s[i - 2] ?? '') : !/[\d/.$a-z]/.test(before);
  if (m && !m[1] && +m[2] < +m[3] && +m[3] <= 10 && HALF_OF.test(behind(s, i, 4))) return null;                       // 「讀完 1/2」「吃掉 1/3 了」是幾分之幾
  if (m && free && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31) return dated(i, m, thisOrNextYear(+m[2], +m[3], env, m[1]));
  m = at(DASHED, s, i);
  // 12-24 也可能是範圍或編號：只在一句話的開頭才當日期
  return m && !before.trim() ? dated(i, m, thisOrNextYear(+m[1], +m[2], env)) : null;
}

const REL_MONTH = dict({ 這個: 0, 這: 0, 本: 0, 當: 0, 下個: 1, 下: 1, 次: 1, 下下個: 2, 下下: 2, 上個: -1, 上: -1, 上上個: -2 });
const RM = '(這個|本|這|當|下下個|下下|下個|下|次|上上個|上個|上)', NOT_ZH = '(?![一二三四五六七八九十])';
const REL_MONTH_DAY = Y`${RM}月\s?(?:的)?\s?(${N})\s?[號日]`, MONTH_PART = Y`(?:${RM}|(?:([今明後去])年的?)?(${N}))月份?(?:的)?月?(底|初${NOT_ZH}|中旬|上旬|下旬|中(?![午國文秋元心獎])|尾|末|最後一[天日]|第一[天日])`;
const BARE_PART = Y`月(底|初${NOT_ZH}|中旬|上旬|下旬|中(?![午國文秋元心獎天])|尾|末)`, YEAR_PART = Y`([今明去後])?年(?:的)?年?(底|末|尾|初${NOT_ZH}|中(?![國文秋元心])|最後一[天日]|第一[天日])`;
const NTH = Y`(?:${RM}|(?:([今明後去])年的?)?(${N}))月份?(?:的)?(?:第([一二三四五1-5])個?|(最後一|倒數第一)個?)(?:${WK}([一二三四五六日天])|週末)`;
const BILL = '份?的?(?:帳單|薪|電費|水費|瓦斯|房租|報表|發票|業績|目標|計[畫劃])';
const MONTH_ONLY = Y`${RM}月(?!${BILL})|(?:([今明後去])年)?(${N})月份?(?![的號刊天會考報]|${BILL})`, YEAR_ONLY = Y`([今明後去])年(?![度級輕的])`;
const OWNED = R`[\d第每個半幾]`, AFTER_NUMBER = R`[一二三四五六七八九十歲年日幾多少過新每\d]`, STARTS_CLAUSE = R`[\s,。、(在到從等]`;

function monthOf(env, rel, yearWord, monthNo) {
  if (rel) return shiftMonth(env.y, env.m, REL_MONTH[rel]);
  const m = num(monthNo);
  return m >= 1 && m <= 12 ? { y: env.y + (yearWord ? NTH_NO[yearWord] : m < env.m ? 1 : 0), m } : null;
}
const PART_DAYS = dict({ 最後一天: [-1, -1], 最後一日: [-1, -1], 第一天: [1, 1], 第一日: [1, 1], 底: [-1, -1], 尾: [-1, -1], 末: [-1, -1], 初: [1, 1], 中: [15, 15], 中旬: [11, 20], 上旬: [1, 10], 下旬: [21, -1] });
function partToken(i, to, { y, m }, part) {
  const [a, b] = PART_DAYS[part].map((n) => (n < 0 ? monthLast(y, m) : ymd(y, m, n)));
  return a === b ? token('date', i, to, { say: 'part', date: a }) : token('span', i, to, { a, b, unit: 'days', date: null });
}
function readNth(s, i, env) {
  const m = at(NTH, s, i);
  let mo = m && monthOf(env, m[1], m[2], m[3]);
  if (!mo) return null;
  // 第二個週末＝第二個週六開始的那兩天
  const pick = () => nthWeekday(mo.y, mo.m, WD[m[6]] ?? 6, m[4] ? num(m[4]) : -1);
  let date = pick();
  if (date && date < env.today && m[3] && !m[2]) { mo = { y: mo.y + 1, m: mo.m }; date = pick(); }
  return m[6] || !date ? dated(i, m, { date, sure: true }) : token('span', i, i + m[0].length, { a: date, b: addDays(date, 1), unit: 'weekend', date, fixed: true });
}
function readBarePart(s, i, env) {
  const m = at(BARE_PART, s, i);
  if (!m || AFTER_NUMBER.test(s[i - 1] ?? '')) return null;
  const now = partToken(i, i + m[0].length, env, m[1]);
  return (now.b ?? now.date) >= env.today ? now : partToken(i, i + m[0].length, shiftMonth(env.y, env.m, 1), m[1]);
}
const YEAR_DAYS = dict({ 最後一天: '-12-31', 最後一日: '-12-31', 第一天: '-01-01', 第一日: '-01-01', 底: '-12-31', 末: '-12-31', 尾: '-12-31', 初: '-01-01', 中: '-06-30' });
function readYearPart(s, i, env) {
  const m = at(YEAR_PART, s, i);
  if (!m || (!m[1] && AFTER_NUMBER.test(s[i - 1] ?? ''))) return null;
  const y = env.y + (m[1] ? NTH_NO[m[1]] : 0), day = YEAR_DAYS[m[2]];
  return token('date', i, i + m[0].length, { say: 'part', date: !m[1] && y + day < env.today ? y + 1 + day : y + day });
}
function readMonthForms(s, i, env) {
  if (OWNED.test(s[i - 1] ?? '')) return null;
  let m = at(REL_MONTH_DAY, s, i);
  if (m) { const mo = monthOf(env, m[1]); return dated(i, m, { date: ymd(mo.y, mo.m, num(m[2])), sure: true }); }
  const nth = readNth(s, i, env);
  if (nth) return nth;
  m = at(MONTH_PART, s, i);
  const mo = m && monthOf(env, m[1], m[2], m[3]);
  return mo ? partToken(i, i + m[0].length, mo, m[4]) : readBarePart(s, i, env) ?? readYearPart(s, i, env);
}
// 只說月份：「三月去日本」是一段時間；「整理 12 月帳單」的月份是內容
function readMonthOnly(s, i, env) {
  const before = s[i - 1] ?? ' ';
  let m = OWNED.test(before) ? null : at(MONTH_ONLY, s, i);
  const mo = m && (m[1] || m[2] || STARTS_CLAUSE.test(before)) && monthOf(env, m[1], m[2], m[3]);
  if (mo) return token('span', i, i + m[0].length, { a: ymd(mo.y, mo.m, 1), b: monthLast(mo.y, mo.m), unit: 'month', date: null });
  m = at(YEAR_ONLY, s, i);
  if (!m) return null;
  const y = env.y + NTH_NO[m[1]];
  return token('span', i, i + m[0].length, { a: `${y}-01-01`, b: `${y}-12-31`, unit: 'year', date: null });
}

const DAY_NO = Y`(${N})(?:號(?!出口|線|桌|門(?!診)|機(?![票場車])|車[廂站]|房(?![租貸東屋])|樓|館|艙|倉|登機|月台|電池|球[員衣道場]|選手|會議室|候選|風球|店|碼|窗|櫃|座|隊|公園|字|病[床房]|床|攤|包廂|教室|公路|省道|國道|作品)|日(?![遊內份後間票券子常記本文語期程]))`;
const DAY_BAD_BEFORE = R`[第路街巷弄段每\d.號月個]`;
function readDayNo(s, i, env) {
  const m = at(DAY_NO, s, i);
  if (!m || DAY_BAD_BEFORE.test(s[i - 1] ?? '') || (m[0].endsWith('日') && !/\d|../.test(m[1]))) return null;
  const n = num(m[1]);
  if (n < 1 || n > 31) return null;
  let mo = { y: env.y, m: env.m }, date = ymd(mo.y, mo.m, n);
  for (let k = 0; k < 3 && (!date || date < env.today); k++) { mo = shiftMonth(mo.y, mo.m, 1); date = ymd(mo.y, mo.m, n); }
  return token('date', i, i + m[0].length, { say: 'day', day: n, date });
}

// ---- 農曆與節日 ----
const LUNAR_MONTHS = dict({ 正: 1, 元: 1, 冬: 11, 臘: 12 }), CHU = '初([一二三四五六七八九十])';
const LUNAR = Y`(?:農曆|陰曆|舊曆)\s?(?:的)?(?:([今明後去])年)?(閏)?(正|元|冬|臘|${N})月\s?(?:${CHU}|(${N}))[日號]?|(正|臘|冬)月(?:${CHU}|(${N}))[日號]?|(?:大年|年|春節|過年|新年)${CHU}`;
/** 農曆月日 → 某天或以後最近的那一次；那年沒有（小月三十、閏月）就再往後找。 */
export function nextLunar({ month, day, leap = false }, env, from = env.today) {
  for (let y = +from.slice(0, 4) - 1; y <= +from.slice(0, 4) + 20; y++) { const d = fromLunar({ year: y, month, day, leap }); if (d && d >= from) return d; }
  return null;
}
// 「初二回娘家」：沒說農曆，但這些事都在過年做；「初二數學」說的是年級
const NEW_YEAR_DAY = Y`${CHU}(?=(?:要|就|晚上|早上|中午|下午|當天|那天)*(?:回(?:娘家|老家|婆家|外婆家|阿嬤家|家|去)|拜年|走春|團圓|家族|開工|開市|開張|迎神|迎財神|接財神|上班|圍爐|跟|和|全家|去|到|在|出[國遊發]|聚餐|吃飯|放假))`;
export function readLunar(s, i, env) {
  const bare = /[\u4e00-\u9fff\d]/.test(s[i - 1] ?? '') && !R`[從到在是要]`.test(s[i - 1]) ? null : at(NEW_YEAR_DAY, s, i);
  if (bare) { const lunar = { month: 1, day: num(bare[1]), leap: false }; return token('date', i, i + 2, { say: 'lunar', lunar, date: nextLunar(lunar, env) }); }
  const m = at(LUNAR, s, i);
  if (!m) return null;
  const named = m[3] ?? m[6], month = named ? LUNAR_MONTHS[named] ?? num(named) : 1, day = num(m[4] ?? m[5] ?? m[7] ?? m[8] ?? m[9]);
  const lunar = { month, day, leap: !!m[2] }, ok = month >= 1 && month <= 12 && day >= 1 && day <= 30;
  const date = ok ? (m[1] && fromLunar({ year: env.y + NTH_NO[m[1]], ...lunar })) || nextLunar(lunar, env) : null;
  return token('date', i, i + m[0].length, { say: 'lunar', lunar, date, ...(date ? null : { bad: m[0] }) });
}

const FESTIVALS = '除夕夜|除夕|小年夜|大年夜|春節|農曆新年|農曆過年|農曆年|過年|元宵節|元宵(?!圓)|清明節|清明(?!上河)|端午節|端午|七夕情人節|七夕|中元節|中元普渡|中元|中秋節|中秋|重陽節|重陽|冬至|元旦|白色情人節|西洋情人節|情人節|三八婦女節|婦女節|植樹節|兒童節|愚人節|五一勞動節|勞動節|母親節|父親節|爸爸節|教師節|國慶日|國慶|雙十節|光復節|萬聖節|萬聖夜|感恩節|平安夜|聖誕節|聖誕夜|聖誕|耶誕節|耶誕夜|耶誕|跨年夜|跨年|復活節|佛誕日|浴佛節';
const FEST_EN = "chinese new year's eve|chinese new year|lunar new year|new year's eve|new year's day|valentine's day|mother's day|father's day|halloween|thanksgiving|christmas eve|christmas";
const FEST = Y`(?:([今明後去])年的?)?(${FESTIVALS}|${FEST_EN})`;
// 「買中秋禮盒」「聖誕派對」：節日在這裡是形容詞，不是日期
const FEST_NOUN = Y`(?:的)?(?:禮盒|禮物|禮品|卡片|蛋糕|派對|趴|大餐|樹|晚會|特賣|優惠|檔期|企劃|活動|文案|佈置|布置|裝飾|音樂|歌|電影|節目|菜單|食譜|購物|採購|年貨|紅包|春聯|煙火|月餅|粽|湯圓|燈會|市集|限定|快樂|套餐|訂位|餐廳|行程|計[畫劃]|旅[行遊]|老人|襪|帽|裝|\ue000)`, FEST_VERB = R`[買訂挑送備寫做辦選畫寄]$`;
/** 節日在某天或以後最近的日期。 */
function nextFestival(name, env, from = env.today) {
  for (let y = +from.slice(0, 4), k = 0; k < 4; k++) { const d = festivalDate(name, y + k); if (d && d >= from) return d; }
  return null;
}
// 「元旦連假」是一段日子；人已經在連假裡，說的就是這一次
const LONG = Y`(?:的)?(?:連續?假期?|連休)`;
function readLongHoliday(i, to, name, env) {
  const range = [addDays(env.today, -10), env.today].map((from) => nextFestival(name, env, from)).filter(Boolean).map(longHoliday).find((r) => r.to >= env.today);
  return range ? token('date', i, to, { say: 'fest', name, date: range.from, endDate: range.to, long: true }) : null;
}
function readFestival(s, i, env) {
  const m = at(FEST, s, i), end = m && i + m[0].length;
  if (!m || at(FEST_NOUN, s, end) || FEST_VERB.test(behind(s, i))) return null;
  const long = !m[1] && at(LONG, s, end);
  if (long) return readLongHoliday(i, end + long[0].length, m[2], env);
  const date = m[1] ? festivalDate(m[2], env.y + NTH_NO[m[1]]) : nextFestival(m[2], env);
  return date ? token('date', i, end, { say: 'fest', name: m[2], date }) : null;
}

// ---- 英文 ----
const EN_WD = { mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6, sun: 7 }, EN_MO = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const WDAY_EN = '(mon|tue|wed|thu|fri|sat|sun)(day|sday|nesday|rsday|urday|days|sdays|nesdays|rsdays|urdays|s|r|rs)?', MONTH_EN = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)(?:uary|ruary|ch|il|e|y|ust|tember|ober|ember|t)?';
const EN_NUM = '(\\d{1,3}|an?|one|two|three|four|five|six|seven|eight|nine|ten)', EN_VALUES = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
export const enNumber = (w) => EN_VALUES[w] ?? +w;
export const enWeekday = (w) => EN_WD[w.slice(0, 3)];
export const enMonth = (w) => EN_MO[w.slice(0, 3)];
const EN_REL = /(?:on )?(the day after tomorrow|day after tomorrow|today|tomorrow|tmr|yesterday|(?=tonight\b))/y, EN_REL_DAYS = { '': 0, today: 0, tomorrow: 1, tmr: 1, yesterday: -1 };
const EN_WEEKDAY = new RegExp(`(?:on\\s+)?(?:(this|next|coming|last)\\s+)?${WDAY_EN}\\b\\.?`, 'y'), EN_AFTER_DAY = /^\s*(?:$|[\d,.()。、;!?\n\ue001-]|at\b|morning|afternoon|evening|night|noon)/;
const EN_MD = new RegExp(`(?:on\\s+)?(?:the\\s+)?(?:${MONTH_EN}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?|(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH_EN})\\b(?:,?\\s*(\\d{4}))?`, 'y'), EN_DAY = /(?:on\s+)?the\s+(\d{1,2})(?:st|nd|rd|th)\b/y;
const EN_SPAN = /(this|next)\s+(week|weekend|month)\b/y, EN_AFTER = new RegExp(`in\\s+${EN_NUM}\\s+(day|week|month)s?\\b|${EN_NUM}\\s+(day|week|month)s?\\s+(?:later|from now)\\b`, 'y'), EN_END = /(?:at\s+)?(?:the\s+)?end of (?:the\s+)?(month|year)\b/y;

// mon wed fri、Mon/Wed/Fri、Tuesdays and Thursdays、Mon-Fri：固定的星期幾；「Monday and Wednesday」是兩天
const EN_DAYS = new RegExp(`(?:on\\s+)?${WDAY_EN}(?:(?:\\s*[,/&]\\s*|\\s+and\\s+|\\s+)${WDAY_EN})+\\b`, 'y'), EN_DAY_RANGE = new RegExp(`(?:on\\s+|from\\s+)?${WDAY_EN}\\s*(?:-|~|to|through|thru)\\s*${WDAY_EN}\\b`, 'y'), EN_DAY_NAME = new RegExp(`\\b${WDAY_EN}\\b`, 'g');
const span7 = (a, b) => Array.from({ length: ((b - a + 7) % 7) + 1 }, (_, k) => ((a - 1 + k) % 7) + 1);
function readEnglishDays(s, i) {
  const r = at(EN_DAY_RANGE, s, i);
  if (r) return token('weekdays', i, i + r[0].length, { days: span7(EN_WD[r[1]], EN_WD[r[3]]), ranged: true });
  const m = at(EN_DAYS, s, i), names = m ? m[0].match(EN_DAY_NAME) : [];
  if (names.length < 2 || !(names.length > 2 || /\//.test(m[0]) || names.every((x) => x.endsWith('s')))) return null;
  return token('weekdays', i, i + m[0].length, { days: [...new Set(names.map((x) => EN_WD[x.slice(0, 3)]))].sort(), ranged: false });
}
function readEnglishWeekday(s, i, env) {
  const m = at(EN_WEEKDAY, s, i), end = m && i + m[0].length;
  // 縮寫（sat、sun）也是普通單字，後面要像時間才算
  if (!m || (!m[1] && !/^on\s/.test(m[0]) && !/day/.test(m[3] ?? '') && !EN_AFTER_DAY.test(s.slice(end)))) return null;
  const wd = EN_WD[m[2]], monday = mondayOf(env.today), week = { this: 0, next: 1, last: -1 }[m[1]];
  return token('date', i, end, { say: 'weekday', wd, prefix: m[1], date: week === undefined ? nextWeekday(env.today, wd) : addDays(monday, week * 7 + wd - 1) });
}
function readEnglishSpan(s, i, env) {
  const m = at(EN_SPAN, s, i);
  if (!m) return null;
  const n = m[1] === 'next' ? 1 : 0, to = i + m[0].length;
  if (m[2] === 'month') { const mo = shiftMonth(env.y, env.m, n); return token('span', i, to, { a: ymd(mo.y, mo.m, 1), b: monthLast(mo.y, mo.m), unit: 'month', date: null }); }
  const monday = addDays(mondayOf(env.today), n * 7), r = m[2] === 'week' ? wholeWeek(monday) : weekend(monday);
  return token('span', i, to, { ...r, unit: m[2], date: m[2] === 'week' ? null : r.a });
}
function readEnglish(s, i, env) {
  if (/[a-z0-9]/.test(s[i - 1] ?? '')) return null;
  let m = at(EN_REL, s, i);
  // tonight 同時是「今天」和「晚上」：這裡給今天、不吃掉字，時段那邊再讀同一個字
  if (m) return token('date', i, i + m[0].length, { say: 'rel', date: addDays(env.today, EN_REL_DAYS[m[1]] ?? 2), tonight: !m[1] });
  m = at(EN_MD, s, i);
  if (m) { const mo = EN_MO[m[1] ?? m[4]], d = +(m[2] ?? m[3]); return m[5] ? fixed(i, m, +m[5], mo, d) : dated(i, m, thisOrNextYear(mo, d, env)); }
  const day = readEnglishDays(s, i) ?? readEnglishWeekday(s, i, env) ?? readEnglishSpan(s, i, env);
  if (day) return day;
  m = at(EN_DAY, s, i);
  if (m) { const r = readDayNo(m[1] + '号', 0, env); return r && { ...r, from: i, to: i + m[0].length }; }
  m = at(EN_AFTER, s, i);
  if (m) return token('date', i, i + m[0].length, { say: 'after', date: plusUnits(env.today, enNumber(m[1] ?? m[3]), { day: '日', week: '周', month: '月' }[m[2] ?? m[4]]) });
  m = at(EN_END, s, i);
  return m && token('date', i, i + m[0].length, { say: 'part', date: m[1] === 'year' ? `${env.y}-12-31` : monthLast(env.y, env.m) });
}

// ---- 前後挪 ----
const SHIFT = Y`(?:的)?(前|後)(${N}|半)?個?(天|日|晚|週|星期|禮拜|月)(?!休|年|報|會)|(?:的)?(前夕)`;
/** 「春節前一天」「父親節前一週」：接在日期後面，把日期往前或往後挪。 */
function shiftDate(tok, s) {
  const m = tok.date && at(SHIFT, s, tok.to);
  if (!m || (!m[4] && !m[2] && m[3] !== '晚')) return tok;
  const n = (NTH_NO[m[1]] > 0 ? 1 : -1) * (m[2] ? num(m[2]) : 1);
  return { ...tok, to: tok.to + m[0].length, date: plusUnits(tok.date, n, m[3] ?? '日'), shifted: true, ...(m[3] === '晚' ? { night: true } : null) };
}

const READERS = [readWeekdays, readWeek, readRelative, readMonthDay, readMonthForms, readAfter, readSomeday, readLunar, readFestival, readDayNo, readMonthOnly];
/** 從 s[i] 讀一個日期詞塊。 */
export function readDate(s, i, env) {
  // 「看一下下週的課表」「記一下星期五…」是「一下」加後面的日子
  if (s[i] === '下' && s[i - 1] === '一') return null;
  if (/[a-z]/.test(s[i])) return readFestival(s, i, env) ?? readEnglish(s, i, env);
  for (const read of READERS) { const tok = read(s, i, env); if (tok) return tok.t === 'date' ? shiftDate(tok, s) : tok; }
  return null;
}

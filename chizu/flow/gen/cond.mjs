// 讀「如果…」：把一句條件變成規則，並說出需要先讀什麼資料。看不懂就回 null，由呼叫的人告訴使用者，不亂猜。
//   readCondition('明天會下雨', { subject, main }) → { need:{ kind:'weather', range:'tomorrow' }, op:'and', rules:(ref) => [{ left, op, right }], broken? }
//   ref 是那份資料的材料（steps.mjs 的 partOf）；need 是 null 時用觸發器或日期就能判斷
import { G, R, NUM, NAME, num, sheet, find } from './words.mjs';

const NOT = R`不會|沒有?|不是|不用|不需|無|不`, MORE = R`超過|多於|大於|高於|至少|以上|滿`;
const COUNT = G`(超過|多於|大於|高於|至少有?|少於|不到|低於|小於|不足|滿|有|只剩)\s*(${NUM})\s*(個|件|則|筆|張|篇|項|元|塊|次|小時|分鐘|分|%|趴|成|mb|gb)?\s*(以上|以下)?`;
const TEMP = G`(低於|不到|少於|小於|高於|超過|大於)\s*(-?\d{1,2}|${NUM})\s*(?:度|°c?)`;
// 條件裡提到的資料；標題要有哪些字，用 query 先篩
const THINGS = [
  ['overdue', R`逾期|過期`], ['calendar', R`考試`, { query: '考' }], ['calendar', R`會議|開會`, { query: '會' }], ['calendar', R`上課|有課|沒課|課程`, { category: 'study' }], ['calendar', R`行程|日程|活動|安排`],
  ['tasks', R`到期|待辦|任務|作業|功課|工作`], ['birthdays', R`生日`], ['subs', R`訂閱|扣款|續費`], ['cards', R`單字|卡片|複習`], ['ledger', R`花費|支出|花了|開銷`], ['focus', R`專注|番茄`], ['storage', R`空間|容量`],
  ['rss', R`文章|更新`], ['slots', R`空檔|有空`], ['habits', R`習慣|打卡`], ['orphans', R`孤立`], ['notes', R`筆記`], ['github', R`提交|commit|issue|pr`]
];
const RANGES = [['tomorrow', R`明天|明日|隔天`], ['next7', R`下週|接下來`], ['week', R`這週|本週`], ['today', R`今天|今日`]];
const rangeIn = (s) => RANGES.find(([, re]) => re.test(s))?.[0] || null;
const thingIn = (s) => { const hit = THINGS.find(([, re]) => re.test(s)); return hit ? { kind: hit[0], ...hit[2] } : null; };

function weather(s, range) {
  const day = range === 'tomorrow' ? 'forecast[1].' : '', need = { kind: 'weather', range: range === 'tomorrow' ? 'tomorrow' : 'today' }, of = (f) => (ref) => `{{${ref.from}.${day}${f}}}`;
  if (R`下雨|降雨|有雨|雨天|下大雨`.test(s)) {
    const pct = find(sheet(s), G`(超過|高於|大於|低於|不到)\s*(\d{1,3})\s*(?:%|趴)`), dry = NOT.test(s);
    return { need, rules: (ref) => [{ left: of('rain')(ref), op: pct ? (MORE.test(pct.m[1]) ? 'gt' : 'lt') : dry ? 'lt' : 'gte', right: pct ? +pct.m[2] : 50 }] };
  }
  const t = find(sheet(s), TEMP); if (t) { const up = MORE.test(t.m[1]); return { need, rules: (ref) => [{ left: of(up ? 'high' : 'low')(ref), op: up ? 'gt' : 'lt', right: num(t.m[2]) }] }; }
  if (R`很?冷|寒流|變冷|降溫`.test(s)) return { need, rules: (ref) => [{ left: of('low')(ref), op: 'lt', right: 15 }] };
  if (R`很?熱|高溫`.test(s)) return { need, rules: (ref) => [{ left: of('high')(ref), op: 'gt', right: 33 }] };
  return null;
}
// broken：連線本身就失敗（沒有狀態碼）也要算成立，組流程時會把錯誤線接過去
function site(s) {
  const code = /(\d{3})/.exec(s)?.[1];
  if (code) return { need: { kind: 'web' }, broken: NOT.test(s), rules: (ref) => [{ left: ref.count, op: NOT.test(s) ? 'ne' : 'eq', right: +code }] };
  if (R`連不上|打不開|掛了|掛掉|壞了|壞掉|不正常|異常|沒有回應|沒回應|失敗|不能用`.test(s)) return { need: { kind: 'web' }, broken: true, rules: (ref) => [{ left: ref.count, op: 'gte', right: 400 }] };
  return R`正常|連得上|恢復`.test(s) ? { need: { kind: 'web' }, rules: (ref) => [{ left: ref.count, op: 'lt', right: 400 }] } : null;
}
// 「標題有「發票」」「主旨包含帳單」：看觸發器帶來的那一則
const FIELDS = [['title', R`標題|名稱|檔名|主旨`], ['from', R`寄件人|寄信人`], ['note.tags', R`標籤`], ['text', R`內容|內文|裡面|信`]];
function words(s, raw, subject) {
  if (!subject) return null; const sh = sheet(raw), h = find(sh, G`(?:沒有|不包含|有|包含|提到|寫到|是)\s*(?:${NAME}|([^\s，,的]{1,12})(?:這個字|的字|字樣)?)\s*$`); if (!h) return null;
  const key = FIELDS.find(([, re]) => re.test(s))?.[0]; if (!key) return null; const word = h.raw(1) || h.raw(2), path = subject.kind === 'mail' && key === 'title' ? 'subject' : key;
  return { need: null, rules: () => [{ left: `{{trigger.${path}}}`, op: R`沒有|不包含`.test(h.m[0]) ? 'lacks' : 'has', right: word }] };
}
function calendarDay(s) {
  const day = '{{current_date | date:"dddd"}}';
  if (R`^(?:今天)?(?:是|遇到|碰到)?(?:週末|假日)$`.test(s)) return { need: null, rules: () => [{ left: day, op: 'matches', right: '星期[六日]' }] };
  if (R`^(?:今天)?(?:是|遇到)?(?:平日|上班日|工作日)$`.test(s)) return { need: null, rules: () => [{ left: day, op: 'matches', right: '星期[一二三四五]' }] };
  const w = find(sheet(s), G`^(?:今天)?是(?:星期|週|禮拜)([一二三四五六日天])$`); return w ? { need: null, rules: () => [{ left: day, op: 'eq', right: '星期' + w.m[1].replace('天', '日') }] } : null;
}
const UNIT = { 小時: 60, mb: 1048576, gb: 1073741824 };
function amount(s, subject, main) {
  const h = find(sheet(s), COUNT); if (!h) return null; const [, verb, n, unit = '', tail = ''] = h.m, value = num(n); if (value === null) return null;
  const up = MORE.test(verb) || tail === '以上' || (verb === '有' && tail !== '以下'), op = verb === '有' ? (tail === '以下' ? 'lte' : 'gte') : /至少|滿/.test(verb) || tail === '以上' ? 'gte' : up ? 'gt' : tail === '以下' ? 'lte' : 'lt';
  if (subject?.kind === 'file' && UNIT[unit]) return { need: null, rules: () => [{ left: '{{trigger.size}}', op, right: value * UNIT[unit] }] };
  const need = thingIn(s) || main; if (!need) return null;
  return { need, rules: (ref) => [{ left: ref.count, op, right: need.kind === 'focus' ? value * (UNIT[unit] || 1) : value }] };
}
function exists(s, main) {
  const need = thingIn(s) || (R`^(?:沒有?|有)(?:東西|內容|結果|資料|新的?|任何)?$|^(?:沒有?|有)$`.test(s) ? main : null); if (!need) return null;
  return { need, rules: (ref) => [{ left: ref.count, op: NOT.test(s) ? 'eq' : 'gt', right: 0 }] };
}
/** subject：觸發器帶來的東西；main：這句話主要在講的資料（{ kind }），條件只說「超過三個」時就是指它 */
export function readCondition(text, { subject = null, main = null, range = null } = {}) {
  const raw = String(text).trim(), s = sheet(raw).s, when = rangeIn(s) || range;
  if (subject?.kind === 'task' && R`重要|緊急|優先|急`.test(s)) return { need: null, op: 'and', rules: () => [{ left: '{{trigger.task.priority}}', op: 'matches', right: '^(high|critical)$' }] };
  const got = weather(s, when) || words(s, raw, subject) || calendarDay(s) || (main?.kind === 'web' ? site(s) : null) || amount(s, subject, main) || exists(s, main) || site(s);
  if (!got) return null; if (got.need && when && !got.need.range) got.need = { ...got.need, range: when };
  return { op: 'and', ...got };
}
const FLIP = { eq: 'ne', ne: 'eq', gt: 'lte', lte: 'gt', gte: 'lt', lt: 'gte', has: 'lacks', lacks: 'has', empty: 'filled', filled: 'empty' };
/** 「沒有行程就不用通知」＝有行程才通知 */
export const flip = (rules) => (rules.length === 1 && FLIP[rules[0].op] ? [{ ...rules[0], op: FLIP[rules[0].op] }] : null);

// 把一句話變成做得到的目標：要做到什麼、怎麼知道做到了、什麼時候前。
// 有模型可用時請芝芝先寫一版；沒有就照這裡的常見作法寫，兩種都只是草稿，使用者改過才存。
import { today, addDays, addMonths, endOfMonth, diffDays, isDate, fmtShort } from '../../core/time.mjs';
import { nlContext } from '../../ai/rules.mjs';
import { parseWhen } from '../../nl/index.mjs';
import { rangeOf, periodOf } from './periods.mjs';

// ---------- 句子裡的數字 ----------
const DIGIT = { 零: 0, 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
/** 「三」「十二」「二十」「一百」→ 數字；阿拉伯數字原樣 */
export function readNumber(s) {
  if (/^[\d,.]+$/.test(s)) return +s.replace(/,/g, '');
  let sum = 0, n = 0;
  for (const c of s) { if (c in DIGIT) n = DIGIT[c]; else { const u = { 十: 10, 百: 100, 千: 1000 }[c]; if (!u) return NaN; sum += (n || 1) * u; n = 0; } }
  return sum + n;
}
const NUM = '[\\d,.]+|[一二兩三四五六七八九十百千]+', UNITS = '公斤|kg|公里|km|萬元|萬|元|塊|本|篇|部|支|張|首|集|堂|回|次|小時|頁|章|幅|件|個人|個|分|%';
export function amountIn(text) {
  for (const m of text.matchAll(new RegExp(`(${NUM})\\s*(${UNITS})`, 'g'))) {
    if (/每[天日週月年]\s*$/.test(text.slice(0, m.index)) || /^個?(?:月|週|禮拜|星期|天)/.test(text.slice(m.index + m[1].length))) continue;
    const n = readNumber(m[1]); if (!(n > 0)) continue;
    return m[2] === '萬' || m[2] === '萬元' ? { n: n * 10000, unit: '元' } : { n, unit: { kg: '公斤', km: '公里', 塊: '元', 個人: '人' }[m[2]] || m[2] };
  }
  return null;
}
/** 「每週三次」「每天」→ 一週幾次 */
export function timesIn(text) {
  const m = new RegExp(`(?:每|一)(?:週|周|星期|禮拜)[^，。,；\\d]{0,6}?(${NUM})\\s*[次天回]`).exec(text); if (m) return Math.min(7, Math.max(1, Math.round(readNumber(m[1]))));
  return /每天|天天|每日/.test(text) ? 7 : null;
}

// ---------- 什麼時候前 ----------
export function dueIn(text, now = today()) {
  const m = new RegExp(`(${NUM}|半)\\s*個?(年|月|週|周|星期|禮拜|天|日)(?:以?內|後|之後|的時間)`).exec(text);
  if (m) { const n = m[1] === '半' ? 0.5 : readNumber(m[1]), u = m[2]; if (n > 0 && n < 100) return u === '年' ? addMonths(now, Math.round(n * 12)) : u === '月' ? (n === 0.5 ? addDays(now, 15) : addMonths(now, Math.round(n))) : addDays(now, Math.round(n * (/[天日]/.test(u) ? 1 : 7))); }
  if (/明年底|明年/.test(text)) return +now.slice(0, 4) + 1 + '-12-31';
  if (/年底|今年/.test(text)) return now.slice(0, 4) + '-12-31';
  if (/這(?:一)?季/.test(text)) return rangeOf('quarter', periodOf('quarter', now)).to;
  if (/月底|這個月/.test(text)) return endOfMonth(now);
  try { const w = parseWhen(text, nlContext()); if (w?.date && w.date > now) return w.date; } catch { /* 讀不出日期就用期間的最後一天 */ }
  return null;
}

// ---------- 常見的幾種目標 ----------
const num = (target, unit) => ({ by: 'number', start: 0, current: 0, target, unit, log: [] }), byTasks = { by: 'tasks' };
const weekly = (n) => ({ by: 'habit', perWeek: n, unit: '次' });
// [代號, 看到哪些字, 做到的樣子（t 是主題）, 可以怎麼量（weeks 是還有幾週）]
export const TYPES = [
  ['exam', /考|檢定|證照|多益|托福|雅思|日檢|英檢|學測|分科|期中|期末|TOEIC|TOEFL|IELTS|JLPT/i, (t) => [`${t}通過`, `${t}考到自己滿意的分數`], (w) => [['做完 10 回考古題', num(10, '回')], ['範圍讀完兩輪', byTasks], ['每週練 4 次', weekly(4)]]],
  ['read', /(?:讀|看)(?:完)?.{0,6}(?:書|小說|論文)|閱讀/, () => ['讀完，而且每一本留下一頁筆記', '讀完想讀很久的那幾本'], (w) => [[`讀完 ${Math.max(1, Math.round(w / 4))} 本`, num(Math.max(1, Math.round(w / 4)), '本')], ['每週讀 5 次', weekly(5)]]],
  ['money', /存(?!檔)|省錢|還款|還清|貸款|預算|緊急預備金/, () => ['帳戶裡真的有這筆錢', '不用動到原本的存款'], () => [['存到 30,000 元', num(30000, '元')], ['每週記一次帳', weekly(1)]]],
  ['move', /跑步|慢跑|路跑|馬拉松|運動|健身|游泳|瑜珈|重訓|騎車|走路|爬山|瘦|減重|減脂|體力/, () => ['固定動起來，不用每次都掙扎', '爬樓梯不會喘'], () => [['每週動 3 次', weekly(3)], ['一共動 30 次', num(30, '次')]]],
  ['learn', /學|練習|練好|練到|課程|樂器|吉他|鋼琴|日文|英文|韓文|程式/, (t) => [`能用${t}完成一件小事`, `${t}的基礎都弄懂了`], (w) => [['每週練 3 次', weekly(3)], ['上完 12 堂課', num(12, '堂')], ['做完一個小作品', byTasks]]],
  ['make', /畫|寫|作品|小說|漫畫|影片|剪|遊戲|網站|App|專題|專案|上架|發表|出版|展|投稿|企劃/i, (t) => [`${t}完成，而且給別人看過`, `${t}發表出去`], () => [['拆成幾步，一步一步做完', byTasks], ['做出 3 個版本', num(3, '個')]]],
  ['tidy', /整理|搬家|收納|打掃|清空|斷捨離|裝潢/, () => ['每樣東西都有固定的位置', '不用的都處理掉了'], () => [['拆成幾步，一步一步做完', byTasks], ['整理好 5 區', num(5, '區')]]],
  ['habit', /早睡|早起|喝水|日記|冥想|戒|習慣/, () => ['不用想就會去做', '大部分的日子都做到'], () => [['每週 5 次', weekly(5)], ['每天一次', weekly(7)]]]
];
const OTHER = ['other', null, (t) => [`${t}做完，而且自己滿意`, '別人看得出來已經完成'], () => [['拆成幾步，一步一步做完', byTasks], ['每週做 2 次', weekly(2)]]];
export const typeOfGoal = (text) => TYPES.find(([, re]) => re.test(text)) || OTHER;

const LEAD = /^(?:我)?(?:想要|想|要|希望(?:能|可以)?|打算|計畫|目標是|決定)+/, WHEN = new RegExp(`^(?:在)?(?:今年|明年|年底|月底|這一?季|這個月|這學期|(?:${NUM}|半)\\s*個?(?:年|月|週|周|星期|天)(?:以?內|後|之後))(?:底|內|以內|之?前)?[，,、\\s]*`);
/** 「我今年想學好日文」→「學好日文」 */
export function cleanTitle(text) {
  let s = String(text).trim().replace(/[。.！!]+$/, '');
  for (let i = 0; i < 4; i++) { const n = s.replace(/^我/, '').replace(WHEN, '').replace(LEAD, '').trim(); if (n === s || !n) break; s = n; }
  return s || String(text).trim();
}
/** 主題：拿掉動詞和數量，用在「能用日文完成一件小事」這種句子裡 */
export const topicOf = (title) => title.replace(new RegExp(`(?:${NUM})\\s*(?:${UNITS})`, 'g'), '').replace(/^(?:好好)?(?:學會|學好|學習|學|練好|練習|練|完成|做完|做出|做好|做|寫完|寫|畫完|畫|考過|考到|通過|準備|把)/, '').replace(/(?:學好|練好|考過|做完|寫完|整理好|弄好)$/, '').trim() || title;

const weeksTo = (due, now) => Math.max(1, Math.round((diffDays(now, due) + 1) / 7));
const wayText = (a) => `做到 ${a.n.toLocaleString('en-US')} ${a.unit}`;
export function dueChoices(due, now = today()) {
  const list = [due, endOfMonth(now), endOfMonth(addMonths(now, 1)), endOfMonth(addMonths(now, 3)), now.slice(0, 4) + '-12-31'].filter((d) => d && d > now);
  return [...new Set(list)].sort().slice(0, 4);
}
/** 離線的第一版 → { title, pictures:[], ways:[{ label, measure }], due, dues:[], by:'rule' } */
export function draftLocal(text, { level = 'quarter', period, now = today() } = {}) {
  const title = cleanTitle(text), range = rangeOf(level, period || periodOf(level, now)), found = dueIn(text, now), due = found || (range.to > now ? range.to : addMonths(now, 1)), weeks = weeksTo(due, now);
  const [, , pictures, ways] = typeOfGoal(text), topic = topicOf(title), a = amountIn(text), often = timesIn(text), list = ways(weeks).map(([label, measure]) => ({ label, measure })).filter((w) => !often || w.measure.by !== 'habit');
  if (often) list.unshift({ label: often === 7 ? '每天做' : `每週 ${often} 次`, measure: weekly(often) });
  if (a && !(often && ['次', '天', '回'].includes(a.unit))) list.unshift({ label: wayText(a), measure: num(a.n, a.unit) });
  const seen = new Set();
  return { title, pictures: pictures(topic), ways: list.filter((w) => !seen.has(w.label) && seen.add(w.label)).slice(0, 4), due, dues: dueChoices(due, now), by: 'rule' };
}

// ---------- 請芝芝寫 ----------
const SYSTEM = '你幫人把一句願望改寫成具體、做得到的目標。用台灣的繁體中文，白話、簡短、溫和，不說教。';
const ASK = (text, now, end) => `今天是 ${now}。這是使用者的一句話：
<資料 來源="目標">${text.replace(/<\/?資料/g, '＜資料')}</資料>
請寫出 JSON：{"title":"要做到什麼，15 字以內","pictures":["做到的時候會是什麼樣子，20 字以內",…2～3 個],"ways":[{"label":"怎麼知道做到了，12 字以內","kind":"number|weekly|steps","target":數字,"unit":"單位"},…2～3 個，最合適的放第一個],"due":"YYYY-MM-DD，沒說就用 ${end}"}
kind 是 number 時 target 是總量；weekly 時 target 是一週幾次；steps 表示拆成幾步做完。不要編造使用者沒說的數字當成他的承諾，數字只是建議。`;
const toWay = (w) => {
  const label = String(w?.label || '').trim().slice(0, 24), n = Number(w?.target); if (!label) return null;
  return { label, measure: w.kind === 'number' && n > 0 ? num(n, String(w.unit || '').slice(0, 6)) : w.kind === 'weekly' && n > 0 ? weekly(Math.min(7, Math.round(n))) : byTasks };
};
/** 先請芝芝寫；沒有模型、連不上或寫壞了就用離線的，並標明是哪一種 */
export async function draftGoal(text, o = {}) {
  const local = draftLocal(text, o), now = o.now || today();
  try {
    const { complete } = await import('../../ai/agent.mjs'), r = await complete({ use: 'write', system: SYSTEM, prompt: ASK(text, now, local.due), json: true, signal: o.signal });
    const ways = (r.ways || []).map(toWay).filter(Boolean).slice(0, 3), title = String(r.title || '').trim().slice(0, 40); if (!title || !ways.length) return local;
    const due = isDate(r.due) && r.due > now ? r.due : local.due;
    return { title, pictures: (r.pictures || []).map((p) => String(p).trim().slice(0, 40)).filter(Boolean).slice(0, 3), ways, due, dues: dueChoices(due, now), by: 'ai' };
  } catch (e) { if (e?.name === 'AbortError') throw e; return { ...local, why: e?.code === 'none' ? '' : e?.message || '' }; }
}
export const weeksUntil = (due, now = today()) => weeksTo(due, now);
/** 選好的衡量方式變成可以存的 measure。weekly 的總次數照剩幾週算 */
export const measureFor = (way, due, now = today()) => (way.measure.by === 'habit' ? { by: 'habit', start: 0, target: way.measure.perWeek * weeksTo(due, now), unit: '次', perWeek: way.measure.perWeek } : way.measure);
export const saySmart = (d) => `${d.title}・${fmtShort(d.due)} 前`;

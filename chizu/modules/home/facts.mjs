// 家務的節奏與常識。純函式：不碰資料庫，Node 也能跑。
//   每一件事有兩種節奏：隔幾天一次（every），或固定星期幾（days，1＝週一）。做完就從那天重新算，輪到下一個人。
import { addDays, diffDays, weekday } from '../../core/time.mjs';

const ICONS = [[/垃圾|回收|廚餘/, 'trash-2'], [/洗衣|曬衣|摺衣|收衣/, 'washing-machine'], [/拖地/, 'droplets'], [/吸地|吸塵|掃地/, 'wind'], [/廁所|馬桶|浴室/, 'bath'], [/床單|被套|枕頭/, 'bed-double'], [/洗碗|碗盤/, 'utensils'], [/煮飯|做飯|爐|抽油煙機|廚房/, 'cooking-pot'], [/冰箱/, 'refrigerator'], [/窗/, 'app-window'], [/買菜|採買/, 'shopping-basket'], [/澆/, 'droplet'], [/貓砂|餵|遛/, 'paw-print'], [/桌|灰塵|擦/, 'sparkles'], [/車/, 'car'], [/濾網|濾芯|濾心/, 'fan']];
export const choreIcon = (title) => ICONS.find(([re]) => re.test(title || ''))?.[1] || 'house';
/** 一般家裡多久做一次，第一次打開時勾一勾就好 */
export const COMMON = [['倒垃圾', 2], ['洗碗', 1], ['洗衣服', 4], ['吸地', 3], ['拖地', 7], ['洗廁所', 14], ['換床單', 14], ['擦桌子灰塵', 7], ['清冰箱', 30], ['刷爐台', 7], ['擦窗戶', 90], ['洗冷氣濾網', 30]].map(([title, every]) => ({ title, every }));

const WEEK = '一二三四五六日';
/** 「3 天一次」「每週一、四」 */
export function everyText(c) { if (c.days?.length) return c.days.length === 7 ? '每天' : `每週${[...c.days].sort().map((d) => WEEK[d - 1]).join('、')}`; const n = c.every || 7; return n === 1 ? '每天' : n % 365 === 0 ? `每 ${n / 365 === 1 ? '' : n / 365 + ' '}年`.replace('每 年', '每年') : n >= 30 && n % 30 === 0 ? (n === 30 ? '每個月' : `每 ${n / 30} 個月`) : n % 7 === 0 ? (n === 7 ? '每週' : `每 ${n / 7} 週`) : `每 ${n} 天`; }
/** 出門的那幾天不算 */
function skipAway(date, away) { return away?.from && away?.to && date >= away.from && date <= away.to ? addDays(away.to, 1) : date; }
/** 下一次是哪天。從沒做過的，今天就可以做 */
export function nextOf(c, day, away) {
  const from = c.last || null; let date;
  if (c.days?.length) { date = from ? addDays(from, 1) : day; for (let i = 0; i < 8 && !c.days.includes(weekday(date)); i++) date = addDays(date, 1); }
  else date = from ? addDays(from, c.every || 7) : c.start && c.start > day ? c.start : day;
  return skipAway(date, away);
}
/** 過了多少：0 剛做完、1 該做了 */
export function dial(c, day, away) { const next = nextOf(c, day, away); if (next <= day) return 1; if (!c.last) return 0; const all = Math.max(1, diffDays(c.last, next)); return Math.max(0, Math.min(1, diffDays(c.last, day) / all)); }
export const turnOf = (c) => (c.who?.length ? c.who[(c.turn || 0) % c.who.length] : null);
/** 做好了：從那天重新算，換下一個人。不是輪到的人做的，就從做的人往下輪 */
export function finished(c, who, day) {
  const doer = who || turnOf(c), at = c.who?.indexOf(doer) ?? -1, log = [...(c.log || []), { at: day, who: doer || '', was: c.last || null, turn: c.turn || 0 }].slice(-120);
  return { last: c.last && c.last > day ? c.last : day, log, ...(c.who?.length && { turn: ((at >= 0 ? at : c.turn || 0) + 1) % c.who.length }) };
}
/** 這 30 天每個人做了幾次 */
export function shares(chores, day) { const from = addDays(day, -29), m = new Map(); for (const c of chores) for (const x of c.log || []) if (x.at >= from && x.at <= day && x.who) m.set(x.who, (m.get(x.who) || 0) + 1); return [...m].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n); }

const NUM = { 一: 1, 兩: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 十: 10 }, count = (s) => (s ? +s || NUM[s] || 1 : 1);
/** 「每兩週拖地」「洗廁所 每個月一次」「每週一四倒垃圾」→ { title, every, days } */
export function readChore(text) {
  let s = String(text || '').trim().replace(/[。．！!]$/, ''), every = null, days = null; const cut = (m) => { s = (s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length)).replace(/一次|做|要|\s+/g, ' ').trim(); };
  const week = /每(?:個)?(?:週|周|星期|禮拜)([一二三四五六日天](?:[、,和跟及\s]*[一二三四五六日天])*)(?![天個])/.exec(s); if (week) { days = [...new Set([...week[1]].map((c) => WEEK.indexOf(c === '天' ? '日' : c) + 1).filter((n) => n > 0))].sort(); cut(week); }
  else { const m = /每(?:隔)?\s*(\d+|[一兩二三四五六十])?\s*(?:個)?\s*(天|日|週|周|星期|禮拜|月|季|年)|半年一次|每半年/.exec(s); if (m) { every = !m[2] ? 182 : count(m[1]) * { 天: 1, 日: 1, 週: 7, 周: 7, 星期: 7, 禮拜: 7, 月: 30, 季: 91, 年: 365 }[m[2]]; cut(m); } }
  s = s.replace(/^(?:新增|加|家事|家務|提醒我?|要)+[:：\s]*/, '').trim(); return { title: s, every: every || COMMON.find((c) => c.title === s)?.every || null, days };
}

// ---------- 設備 ----------
const GEAR = [[/冷氣|空調/, 'air-vent', [['洗濾網', 30], ['請人清洗', 365]]], [/除濕機/, 'droplets', [['洗濾網', 14]]], [/清淨機/, 'wind', [['換濾網', 180]]], [/濾水|淨水/, 'glass-water', [['換濾心', 180]]], [/洗衣機/, 'washing-machine', [['清洗衣槽', 90]]], [/冰箱/, 'refrigerator', [['清後面的灰塵', 180]]], [/抽油煙機/, 'fan', [['洗油網', 30]]], [/掃地機|吸塵器/, 'brush-cleaning', [['清濾網', 14], ['換邊刷', 120]]], [/熱水器/, 'flame', [['檢查', 365]]], [/飲水機|開飲機/, 'glass-water', [['除水垢', 60], ['換濾心', 180]]], [/咖啡機/, 'coffee', [['除垢', 60]]], [/電視/, 'tv', []], [/電鍋|烤箱|微波爐|氣炸/, 'microwave', []], [/車/, 'car', [['保養', 180]]]];
export const gearIcon = (title) => GEAR.find(([re]) => re.test(title || ''))?.[1] || 'plug';
export const gearParts = (title) => (GEAR.find(([re]) => re.test(title || ''))?.[2] || []).map(([name, every]) => ({ name, every }));
/** 耗材還剩多少：{ next, left 天, part 0～1 } */
export function partState(p, day) { const next = p.last ? addDays(p.last, p.every || 30) : day, left = diffDays(day, next); return { next, left, part: Math.max(0, Math.min(1, left / Math.max(1, p.every || 30))) }; }

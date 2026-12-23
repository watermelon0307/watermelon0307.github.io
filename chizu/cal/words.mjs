// 日期、時段、時長的中文寫法：排程理由、提醒、分享文字共用，讀起來才會是同一個人說的話。
import { dayNum, fromDay, weekdayOf, WEEKDAY_NAMES } from './day.mjs';

/** '2026-12-24' → '12/24（四）'；{ year: true } → '2026/12/24（四）' */
export function shortDay(date, { year = false } = {}) {
  const n = dayNum(date), { y, m, d } = fromDay(n);
  return `${year ? y + '/' : ''}${m}/${d}（${WEEKDAY_NAMES[weekdayOf(n) - 1]}）`;
}

/** '2026-12-24' → '12 月 24 日（四）'；{ year: true } → '2026 年 12 月 24 日（四）' */
export function longDay(date, { year = false } = {}) {
  const n = dayNum(date), { y, m, d } = fromDay(n);
  return `${year ? y + ' 年 ' : ''}${m} 月 ${d} 日（${WEEKDAY_NAMES[weekdayOf(n) - 1]}）`;
}

/** 使用者填的文字：數字也算（試算表匯入的標題可能就是 2026），其他型別當作沒填。 */
export const textOf = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');

/** 90 → '1 小時 30 分鐘'；2880 → '2 天' */
export function minutesText(min) {
  const n = Math.max(0, Math.round(min)), d = Math.floor(n / 1440), h = Math.floor((n % 1440) / 60), m = n % 60;
  return [d && `${d} 天`, h && `${h} 小時`, (m || !n) && `${m} 分鐘`].filter(Boolean).join(' ');
}

/** 今天、明天、後天、昨天，其他寫日期；today 是今天的日期。半年內跨年的不寫年份：年底說「1/7」不會有人誤會。 */
export function dayName(date, today) {
  const n = dayNum(date) - dayNum(today);
  return { '-1': '昨天', 0: '今天', 1: '明天', 2: '後天' }[n] ?? shortDay(date, { year: Math.abs(n) > 180 && date.slice(0, 4) !== String(today).slice(0, 4) });
}

/** 日期接時刻：'明天 16:00'、'1/7（四）16:00'（全形括號後面不再空一格）。 */
export const dayClock = (date, today, clock) => { const name = dayName(date, today); return name + (name.endsWith('）') ? '' : ' ') + clock; };

/** 標題加引號；沒有標題就說「沒有名稱的行程」，句子才讀得通。太長的截短。 */
export function quote(title, max = 24) {
  const chars = [...textOf(title)];
  if (!chars.length) return '沒有名稱的行程';
  return '「' + (chars.length > max ? chars.slice(0, max).join('') + '…' : chars.join('')) + '」';
}

/** ['甲','乙','丙'] → '甲、乙和丙'；太多時 '甲、乙等 5 件' */
export function listText(items, { max = 3, unit = '件' } = {}) {
  if (items.length > max) return `${items.slice(0, max - 1).join('、')}等 ${items.length} ${unit}`;
  return items.length < 2 ? items[0] ?? '' : items.slice(0, -1).join('、') + '和' + items[items.length - 1];
}

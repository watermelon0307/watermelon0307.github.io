// 「紐約現在幾點」「台北下午三點是倫敦幾點」→ { from, to, time }。純函式。
import { readChinese } from '../../calc/chinese.mjs';
import { findCity, CITIES } from './cities.mjs';

const CLOCK = /(凌晨|清晨|早上|上午|中午|下午|傍晚|晚上|半夜)?\s*(?:(\d{1,2})[:：](\d{2})|(\d{1,2}|[一二兩三四五六七八九十]{1,3})\s*點\s*(半|\d{1,2}|[一二三四五六七八九十]{1,3})?\s*分?)/;
export function readClock(text) {
  const m = CLOCK.exec(text); if (!m || (m[4] && !/^\d/.test(m[4]) && readChinese(m[4]) === null)) return null;
  let h = Number(m[2] ?? (/^\d/.test(m[4]) ? m[4] : readChinese(m[4]))), min = m[3] ? Number(m[3]) : !m[5] ? 0 : m[5] === '半' ? 30 : /^\d/.test(m[5]) ? Number(m[5]) : readChinese(m[5]) || 0;
  if (/下午|傍晚|晚上/.test(m[1] || '') && h < 12) h += 12; if (m[1] === '中午' && h < 3) h += 12; if (/凌晨|半夜/.test(m[1] || '') && h === 12) h = 0;
  return h < 24 && min < 60 ? `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}` : null;
}
const inside = (text) => CITIES.flatMap((c) => [c.name, ...c.also.split(' ')].filter((n) => n.length > 1).map((n) => ({ c, at: text.indexOf(n) }))).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at).map((x) => x.c).filter((c, i, l) => l.indexOf(c) === i);
export function readZoneText(text) {
  if (!/幾點|時間|時差|點.*[是換=].*/.test(text)) return null;
  const cities = inside(text), time = readClock(text.replace(/幾點/g, '')); if (!cities.length) return null;
  if (/時差/.test(text)) return cities.length > 1 ? { from: cities[0].tz, to: cities[1].tz, time: null } : { from: null, to: cities[0].tz, time: null };
  if (!/幾點|時間/.test(text)) return null;
  return cities.length > 1 && time ? { from: cities[0].tz, to: cities[1].tz, time } : { from: null, to: cities.at(-1).tz, time: cities.length > 1 ? null : time };
}
export { findCity };

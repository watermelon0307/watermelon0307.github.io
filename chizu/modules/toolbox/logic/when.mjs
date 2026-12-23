// 「每週一早上 9 點」→ cron 編輯器的格子。只認重複的說法，認不出來就回 null，不要猜。
import { readChinese } from '../../../calc/chinese.mjs';
const DAY = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 7, 天: 7 }, num = (s) => (/^\d+$/.test(s) ? Number(s) : readChinese(s)), N = '(\\d{1,2}|[一二兩三四五六七八九十廿]+)';
export function readClockText(t) {
  const plain = /(\d{1,2})[:：](\d{2})/.exec(t), part = /(凌晨|清晨|早上|上午|中午|下午|傍晚|晚上|半夜)/.exec(t)?.[1] || ''; let h, m = 0;
  if (plain) { h = +plain[1]; m = +plain[2]; } else { const w = new RegExp(`${N}\\s*[點点時](?:\\s*(半|一刻|三刻)|\\s*${N}\\s*分?)?`).exec(t); if (w) { h = num(w[1]); m = w[2] === '半' ? 30 : w[2] === '一刻' ? 15 : w[2] === '三刻' ? 45 : w[3] ? num(w[3]) : 0; } else if (part === '中午') h = 12; else if (/半夜|午夜/.test(t)) h = 0; else return null; }
  if (/下午|傍晚|晚上/.test(part) && h < 12) h += 12; if (part === '中午' && h < 4) h += 12; if (/凌晨|半夜/.test(part) && h === 12) h = 0;
  return h >= 0 && h < 24 && m >= 0 && m < 60 ? `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}` : null;
}
export function readSchedule(text) {
  const t = String(text).replace(/\s+/g, ' ').replace(/星期|禮拜|礼拜/g, '週').replace(/周/g, '週'), time = readClockText(t) || '09:00'; let m;
  if ((m = new RegExp(`每(?:隔)?\\s*${N}?\\s*分鐘?`).exec(t)) && !/[點点時:：]/.test(t.slice(0, m.index))) { const every = m[1] ? num(m[1]) : 1; return every > 0 && every < 60 ? { kind: 'minutes', every } : null; }
  if ((m = new RegExp(`每(?:隔)?\\s*${N}?\\s*個?(?:小時|鐘頭)`).exec(t))) { const every = m[1] ? num(m[1]) : 1, at = new RegExp(`${N}\\s*分`).exec(t.slice(m.index + m[0].length)); return every > 0 && every < 24 ? { kind: 'hourly', every, minute: at ? num(at[1]) : 0 } : null; }
  if (/平日|工作日|上班日|週一到週?五|週一至週?五/.test(t)) return { kind: 'weekly', days: [1, 2, 3, 4, 5], time }; if (/每(?:個)?週末|週六日|週六週日/.test(t)) return { kind: 'weekly', days: [6, 7], time };
  if ((m = /每(?:個|隔)?週\s*((?:[一二三四五六日天](?:[、,和跟及 ]*(?:週)?)?)+)/.exec(t))) return { kind: 'weekly', days: [...new Set([...m[1]].map((c) => DAY[c]).filter(Boolean))].sort(), time };
  if (/每(?:個)?月/.test(t)) { if (/最後一天|月底/.test(t)) return { kind: 'monthly', day: 'last', time }; m = new RegExp(`${N}\\s*[號日号]`).exec(t); const day = m ? num(m[1]) : 1; return day >= 1 && day <= 31 ? { kind: 'monthly', day, time } : null; }
  return /每天|每日|天天/.test(t) ? { kind: 'daily', time } : null;
}

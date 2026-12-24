// 「先不要吵我」要安靜到什麼時候：把話裡的時間換成一段 { from, until }（毫秒）。沒說就到明天早上。
import { HOUR, addDays, at, localTz, mins, toISO, today, weekday, ymd } from '../../core/time.mjs';
import { settings } from '../../core/settings.mjs';
import { parseWhen } from '../../nl/index.mjs';

const when = (s, now) => parseWhen(s, { now: toISO(now), tz: localTz() });
const N = { 半: 0.5, 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 }, num = (s) => (s in N ? N[s] : parseFloat(s)), W = '(?:週|周|星期|禮拜)';
/** 早上幾點算開始：安靜時段結束的時候；沒開安靜時段（或設成整天）就八點 */
export function morning() { const q = settings.peek('remind.quiet', { on: true, to: '07:30' }), m = q.on !== false && q.to ? mins(q.to) : 0; return m >= 300 && m <= 660 ? q.to : '08:00'; }

/** text：使用者的話；now：Date。回 { from（之後才開始的才有）, until } */
export function spanOf(text, now = new Date()) {
  const s = String(text || ''), wake = morning(), day = now.getHours() < 5 ? addDays(ymd(now), -1) : ymd(now), till = (n) => +at(addDays(day, n), wake), ahead = (d) => +at(d, '00:00');
  const hours = /(\d+(?:\.\d+)?|[半一二兩三四五六七八九十])\s*(?:個)?(半)?(?:小時|鐘頭)(半)?/.exec(s); if (hours) return { until: +now + (num(hours[1]) + (hours[2] || hours[3] ? 0.5 : 0)) * HOUR };
  const least = /(\d+)\s*分鐘?/.exec(s) || /([一二兩三四五]?十)[一二三四五六七八九]?分鐘/.exec(s); if (least) { const m = when(least[0], now)?.durationMin || num(least[1]); if (m > 0) return { until: +now + m * 60000 }; }
  const to = /(?:直?到|至)(.{1,12}?)(?:為止|之前|以前|都|再|先|才|前|不要|別|$)/.exec(s), end = to && moment(to[1], now, wake, /都$/.test(to[0])); if (end) return { until: end };
  const days = new RegExp(`(?:這|接下來|接著|未來|之後)(?:的)?\\s*(\\d+|[一二兩三四五六七])\\s*(?:天|日)`).exec(s); if (days) return { until: till(num(days[1])) };
  if (/明天|明日/.test(s)) return { from: ahead(addDays(day, 1)), until: till(2) };
  if (new RegExp(`(?:這|本)?(?:個)?${W}末|假日`).test(s)) { const w = weekday(day), sat = w > 5 ? day : addDays(day, 6 - w); return { ...(w < 6 && { from: ahead(sat) }), until: +at(addDays(day, 8 - w), wake) }; }
  if (new RegExp(`(?:這|本)(?:個)?${W}|整個?${W}`).test(s)) return { until: till(8 - weekday(day)) };
  if (/上午|早上/.test(s) && now.getHours() < 12) return { until: +at(day, '12:00') };
  if (/下午/.test(s) && now.getHours() < 18) return { until: +at(day, '18:00') };
  return { until: till(1) };
}
// 「到下午三點」「到明天」「到週日中午」：有說幾點就那個時刻，只說哪一天就那天早上；「到週日都不要」那一天也算在內
function moment(s, now, wake, whole) {
  const noon = /中午/.test(s) && !/[點:：]/.test(s), w = when(noon ? s.replace('中午', '中午十二點') : s, now); if (!w) return 0;
  const named = w.time || (typeof w.end === 'string' && /^\d\d:\d\d$/.test(w.end) ? w.end : '') || (/晚上|今晚/.test(s) ? '22:00' : /下午/.test(s) ? '18:00' : ''), t = +at(addDays(w.date || today(), whole && !named ? 1 : 0), named || wake); return t > +now ? t : 0;
}
/** 「先安靜」選單裡的幾種 */
export const CHOICES = [['一小時', '一小時'], ['今天', '今天'], ['這兩天', '這兩天'], ['這個週末', '週末']].map(([label, say]) => ({ label, say }));

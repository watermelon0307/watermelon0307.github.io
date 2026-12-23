// 故事裡的時間。寫的人用自己的話寫（第三天傍晚、1987 年夏天、星曆 412 年），這裡只負責排得出先後，看不懂的就照原來的順序。
import { chineseNumber } from '../../nl/number.mjs';

const D = '[0-9零〇一二兩三四五六七八九十百千]+';
const HOURS = [['凌晨', 3], ['清晨', 5], ['黎明', 5], ['天亮', 6], ['早晨', 7], ['早上', 8], ['上午', 10], ['中午', 12], ['正午', 12], ['午後', 14], ['下午', 15], ['黃昏', 17], ['傍晚', 18], ['晚上', 20], ['入夜', 20], ['深夜', 23], ['半夜', 23.5], ['夜', 21], ['早', 8], ['晚', 20]];
const SEASONS = [['初春', 2], ['春', 3], ['初夏', 5], ['夏', 6], ['初秋', 8], ['秋', 9], ['初冬', 11], ['冬', 12]];
const half = (s) => String(s || '').replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
export const numOf = (s) => {
  const t = half(s); if (/^\d+$/.test(t)) return +t;
  if (/^[零〇一二三四五六七八九]{2,4}$/.test(t)) return +[...t].map((c) => '零一二三四五六七八九'.indexOf(c === '〇' ? '零' : c)).join('');          // 一九八七
  const n = chineseNumber(t); return Number.isFinite(n) ? n : null;
};
const hourOf = (t) => {
  const clock = /(\d{1,2})[:：](\d{2})/.exec(t) || new RegExp(`(${D})\\s*[點点時时](半)?`).exec(t), word = HOURS.find(([w]) => t.includes(w));
  if (!clock) return word ? word[1] : null;
  let h = numOf(clock[1]); if (h == null || h > 24) return word ? word[1] : null;
  if (h < 12 && word && word[1] >= 13) h += 12;
  return h + (clock[2] === '半' ? 0.5 : (+clock[2] || 0) / 60);
};
/** → { line:'date'|'day', at }｜null。同一種 line 的才能比先後：「第三天」和「1987 年」不知道誰先 */
export function whenKey(text) {
  const t = half(text).replace(/\s+/g, ''); if (!t) return null;
  const day = new RegExp(`第(${D})[天日夜]`).exec(t), hour = hourOf(t.replace(/第[^天日夜]+[天日夜]/, ''));
  if (day) return { line: 'day', at: numOf(day[1]) * 24 + (hour ?? 0) };
  const iso = /(-?\d{1,6})[-/.](\d{1,2})(?:[-/.](\d{1,2}))?/.exec(t), y = new RegExp(`(前|公元前|西元前)?(${D})年`).exec(t), m = new RegExp(`(${D})月`).exec(t), d = new RegExp(`月(${D})[日號]?`).exec(t), s = SEASONS.find(([w]) => t.includes(w));
  if (!iso && !y && !m) return hour == null ? null : { line: 'hour', at: hour };
  const year = iso ? +iso[1] : y ? (y[1] ? -1 : 1) * numOf(y[2]) : 0, month = iso ? +iso[2] : m ? numOf(m[1]) : s ? s[1] : 0, date = iso ? +(iso[3] || 0) : d ? numOf(d[1]) : 0;
  return { line: iso || y ? 'date' : 'month', at: ((year * 12.5 + (month || 0)) * 32 + (date || 0)) * 24 + (hour ?? 0) };
}
/** 照故事時間排：看得懂的依時間，看不懂或沒寫的跟在書裡的前一個後面。items 是 [{ when }]，照書的順序 */
export function byStory(items) {
  const keys = items.map((x) => whenKey(x.when)), count = {}; for (const k of keys) if (k) count[k.line] = (count[k.line] || 0) + 1;
  const main = Object.keys(count).sort((a, b) => count[b] - count[a])[0]; if (!main) return items.map((x) => ({ item: x, key: null }));
  const known = [], loose = new Map(); let last = null;
  items.forEach((x, i) => { const k = keys[i]; if (k?.line === main) { known.push({ i, item: x, key: k.at }); last = i; } else { if (!loose.has(last)) loose.set(last, []); loose.get(last).push({ i, item: x, key: null }); } });
  known.sort((a, b) => a.key - b.key || a.i - b.i);
  return [...(loose.get(null) || []), ...known.flatMap((k) => [k, ...(loose.get(k.i) || [])])];
}
/** 書裡往回跳的地方：這一章的故事時間比前面最晚的還早 */
export function backSteps(items) {
  const out = new Set(), top = {};
  for (const x of items) { const k = whenKey(x.when); if (!k) continue; if (k.at < (top[k.line] ?? -Infinity)) out.add(x.id); top[k.line] = Math.max(top[k.line] ?? -Infinity, k.at); }
  return out;
}

// 芝芝現在穿什麼：使用者在桌寵工坊選的那一套，節日當天自動換上應景的帽子（可以關）。
import { signal } from '../core/lib.mjs';
import { settings } from '../core/settings.mjs';
import { HATS } from './hats.mjs';
import { OUTFITS } from './outfits.mjs';
import { COATS } from './coats.mjs';

const day = (y, m, d) => Date.UTC(y, m - 1, d) / 86400000, num = (s) => { const [y, m, d] = s.split('-').map(Number); return day(y, m, d); };
// date＝'YYYY-MM-DD'；lunar(名稱, 年)→農曆節日的日期（cal/lunar.mjs 的 festivalDate）
export function holidayOn(date, lunar) {
  const t = num(date), y = +date.slice(0, 4), md = date.slice(5), near = (name, before, after) => { const d = lunar?.(name, y); return !!d && t >= num(d) - before && t <= num(d) + after; };
  if (md >= '12-20' && md <= '12-26') return { name: '聖誕節', hat: 'santa' };
  if (md >= '12-31' || md <= '01-02') return { name: '新年', hat: 'newyear' };
  if (near('春節', 1, 14)) return { name: '過年', hat: 'newyear' };
  if (near('中秋節', 3, 1)) return { name: '中秋節', hat: 'pomelo' };
  if (md === '02-14') return { name: '情人節', hat: 'berry' };
  return null;
}
export const holiday = signal(null);
let asked = '';
export async function checkHoliday(now = new Date()) {
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`; if (date === asked) return holiday.peek(); asked = date;
  holiday.value = holidayOn(date); if (!holiday.peek()) { try { const m = await import('../cal/lunar.mjs'); holiday.value = holidayOn(date, m.festivalDate); } catch { /* 農曆資料還沒下載到：這次先不換 */ } }
  return holiday.peek();
}
// 使用者在節日期間自己選了帽子：這一次節日就不要再換，下一個節日照常
const thisOne = () => holiday.value && `${holiday.value.name}${new Date().getFullYear()}`;
export const skipHoliday = () => { if (holiday.peek()) settings.set('mascot.skip', thisOne()); };
export const festiveNow = () => (settings.get('mascot.holiday', true) && holiday.value && settings.get('mascot.skip') !== thisOne() ? holiday.value : null);
const pick = (set, v, def) => (v && set[v] ? v : def);
// 使用者選的那一套；festive＝要不要套節日的帽子
export function lookNow(festive = true) {
  const l = settings.get('mascot.look', {}), h = festive ? festiveNow() : null;
  return { hat: h?.hat || pick(HATS, l.hat, 'plain'), outfit: pick(OUTFITS, l.outfit, 'none'), coat: pick(COATS, l.coat, 'cream') };
}

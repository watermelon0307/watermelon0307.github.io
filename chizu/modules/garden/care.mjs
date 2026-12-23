// 照顧的節奏。純函式：不碰資料庫，Node 也能跑。
//   幾天澆一次＝這種植物在這個季節的天數 × 你實際澆水的習慣（中位數）。澆過三次開始學，六次以後完全照你的。
import { addDays, diffDays } from '../../core/time.mjs';
import { careOf } from './species.mjs';

const median = (l) => { const s = [...l].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
// 每個月有多「夏天」：1 是盛夏、0 是最冷的時候
const WARM = [0, 0.1, 0.3, 0.55, 0.8, 1, 1, 1, 0.85, 0.6, 0.35, 0.1];
export const warmth = (date, south) => WARM[(Number(date.slice(5, 7)) - 1 + (south ? 6 : 0)) % 12];
export const seasonName = (date, south) => { const w = warmth(date, south); return w >= 0.8 ? '夏天' : w <= 0.15 ? '冬天' : [2, 3, 4].includes((Number(date.slice(5, 7)) - 1 + (south ? 6 : 0)) % 12) ? '春天' : '秋天'; };
/** 書上說的：這種植物在這一天的季節大約幾天澆一次 */
export function bookDays(plant, date, south) { const s = careOf(plant), w = warmth(date, south); return s.winter + (s.summer - s.winter) * w; }

const kindsOf = (plant, kind) => (plant.log || []).filter((x) => x.kind === kind).map((x) => x.at).sort();
export const lastOf = (plant, kind) => kindsOf(plant, kind).at(-1) || null;
/** 你的習慣跟書上差多少倍，與用了幾次紀錄 */
export function habit(plant, south) {
  const days = [...new Set(kindsOf(plant, 'water'))].slice(-9), gaps = days.slice(1).map((d, i) => ({ n: diffDays(days[i], d), book: bookDays(plant, d, south) })).filter((g) => g.n > 0 && g.n < g.book * 5).slice(-6);
  if (gaps.length < 3) return { times: gaps.length, ratio: 1 };
  const trust = clamp((gaps.length - 1) / 5, 0.4, 1); return { times: gaps.length, ratio: clamp(1 + (median(gaps.map((g) => g.n / g.book)) - 1) * trust, 0.4, 2.5) };
}
/** 現在幾天澆一次。自己指定天數的就照指定的 */
export function every(plant, date, south) { return plant.fixed > 0 ? plant.fixed : Math.max(1, Math.round(bookDays(plant, date, south) * habit(plant, south).ratio)); }
/** 下一次澆水是哪天。剛帶回家還沒澆過的，今天先看一次土 */
export function nextWater(plant, date, south) {
  const last = lastOf(plant, 'water'), due = last ? addDays(last, every(plant, last > date ? date : last, south)) : plant.since && plant.since > date ? plant.since : date;
  return plant.hold && plant.hold > due ? plant.hold : due;
}
export const thirsty = (plant, date, south) => nextWater(plant, date, south) <= date;
/** 為什麼是這個天數：一句話說清楚 */
export function whyEvery(plant, date, south) {
  const n = every(plant, date, south), h = habit(plant, south);
  if (plant.fixed > 0) return `照你指定的，每 ${n} 天一次`;
  return h.times < 3 ? `${careOf(plant).name}在${seasonName(date, south)}大約 ${n} 天一次。多澆幾次，就會照你家的狀況調整` : `${seasonName(date, south)}大約 ${n} 天一次，照你最近 ${h.times + 1} 次澆水的時間算的`;
}
/** 施肥與換盆：生長季才施肥，換盆挑春天。回傳 [{ kind, label, date }]，過了也只是「可以了」 */
export function alsoDue(plant, date, south) {
  const s = careOf(plant), out = [], start = plant.since || (plant.createdAt || date).slice(0, 10), fed = lastOf(plant, 'feed') || start, pot = lastOf(plant, 'repot') || start;
  if (warmth(date, south) >= 0.5 && diffDays(fed, date) >= s.feedWeeks * 7) out.push({ kind: 'feed', label: '可以施肥了', date: addDays(fed, s.feedWeeks * 7) });
  if (warmth(date, south) >= 0.25 && warmth(date, south) < 1 && diffDays(pot, date) >= s.potYears * 365) out.push({ kind: 'repot', label: '可以換大一點的盆了', date: addDays(pot, s.potYears * 365) });
  return out;
}
/** 畫出來多大：剛種的小、養越久越大，換過盆再大一點。只會長大，不會變小 */
export function growth(plant, date) { const months = Math.max(0, diffDays(plant.since || (plant.createdAt || date).slice(0, 10), date) / 30.4); return clamp(0.66 + Math.min(24, months) * 0.0125 + kindsOf(plant, 'repot').length * 0.03, 0.66, 1); }
export const togetherText = (since, date) => { const n = diffDays(since, date); return n <= 0 ? '今天來的' : n < 60 ? `陪你 ${n} 天了` : n < 730 ? `陪你 ${Math.floor(n / 30.4)} 個月了` : `陪你 ${Math.floor(n / 365)} 年了`; };

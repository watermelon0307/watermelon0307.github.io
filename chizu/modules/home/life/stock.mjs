// 會用完的東西還剩多少：純計算，Node 也能跑。兩種算法：
//   pack  一包用好幾天（飼料、貓砂）：開封那天＋一包大約幾天，加上還沒開的 stock 包
//   count 一天用幾個（罐頭、尿墊）：countedAt 那天數到 stock 個，照 perDay 往下扣
import { addDays, diffDays } from '../../../core/time.mjs';

const since = (date, day) => Math.max(0, diffDays(date || day, day) || 0);
/** { have 手邊幾個、open 開著的那包還能用幾天、days 全部還能用幾天（不知道就 null）、share 0–1 畫線用 } */
export function stockLeft(s, day) {
  if (s.by === 'count') { const n = Math.max(0, (s.stock || 0) - (s.perDay || 0) * since(s.countedAt, day)), days = s.perDay > 0 ? Math.floor(n / s.perDay + 1e-6) : null; return { have: Math.ceil(n - 1e-6), open: 0, days, share: s.stock > 0 ? n / s.stock : 0 }; }
  const open = s.opened && s.lasts > 0 ? Math.max(0, s.lasts - since(s.opened, day)) : 0, have = s.stock || 0;
  return { have, open, days: s.lasts > 0 ? open + have * s.lasts : null, share: s.lasts > 0 ? open / s.lasts : 0 };
}
/** 大約哪天用完。跟今天是哪天無關，提醒才不會每天換 */
export function runsOut(s) { const count = s.by === 'count', from = count ? s.countedAt : s.opened, days = count ? (s.perDay > 0 ? Math.floor((s.stock || 0) / s.perDay + 1e-6) : null) : s.lasts > 0 ? s.lasts * (1 + (s.stock || 0)) : null; return from && days !== null ? addDays(from, days) : null; }
export const isLow = (s, day) => { const { days } = stockLeft(s, day); return days !== null && days <= (s.lead ?? 7); };
/** 買了 n 個 */
export const restock = (s, n, day) => (s.by === 'count' ? { stock: stockLeft(s, day).have + n, countedAt: day } : { stock: (s.stock || 0) + n });
/** 開了新的一包。上一包真的用了幾天，拿來把「一包大約幾天」修準（只看最近五包，太離譜的不算） */
export function openNew(s, day) {
  const real = s.opened ? since(s.opened, day) : 0, fair = real >= 2 && (!s.lasts || (real >= s.lasts * 0.3 && real <= s.lasts * 3)), spans = fair ? [...(s.spans || []), real].slice(-5) : s.spans || [];
  return { opened: day, stock: Math.max(0, (s.stock || 0) - 1), spans, ...(fair && { lasts: Math.round(spans.reduce((a, b) => a + b, 0) / spans.length) }) };
}
const span = (n) => (n >= 60 ? `大約還可以用 ${Math.round(n / 30)} 個月` : `大約還可以用 ${n} 天`);
export function stockText(s, day) {
  const { days, have, open } = stockLeft(s, day), unit = s.unit || '包';
  if (s.by === 'count') return !have ? '用完了' : `剩 ${have} ${unit}${days === null ? '' : `，${days ? span(days) : '今天就會用完'}`}`;
  return [days === null ? '' : days ? span(days) : '差不多用完了', have ? `還有 ${have} ${unit}沒開` : open || days === null ? '沒有備用的' : ''].filter(Boolean).join('，');
}

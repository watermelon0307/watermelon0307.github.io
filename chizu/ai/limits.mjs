// 用量與上限。每次呼叫都記在這台裝置；超過自己訂的上限就先停，不會繼續花。
//   ai.usage：{ 'YYYY-MM-DD': { <連線 id>: { calls, in, out, chars, coins, ms } } }，留 120 天
//   ai.limits：{ day:{ calls, tokens, coins }, month:{ … } }，沒寫或 0 就是不限。只算連到外面的連線，本機模型不算
import { settings } from '../core/settings.mjs';

export const UNITS = [{ id: 'calls', name: '次數', unit: '次' }, { id: 'tokens', name: 'Token', unit: 'token' }, { id: 'coins', name: '虹幣', unit: '虹幣' }];
export const SPANS = [{ id: 'day', name: '每日' }, { id: 'month', name: '每月' }];
const two = (n) => String(n).padStart(2, '0');
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const zero = () => ({ calls: 0, in: 0, out: 0, chars: 0, coins: 0, ms: 0 });
const plus = (a, b) => { for (const k of Object.keys(a)) a[k] += b?.[k] || 0; return a; };

export function addUse(id, use) {
  settings.set('ai.usage', (all = {}) => {
    const next = { ...all }, day = dayKey(); next[day] = { ...next[day], [id]: plus(plus(zero(), next[day]?.[id]), use) };
    for (const k of Object.keys(next).sort().slice(0, -120)) delete next[k];
    return next;
  });
}
// 某段時間的合計；skip(id) 為真的連線不算；get 可以換成 peek（不想讓畫面跟著更新時）
export function usedIn(span, { skip = () => false, only, get = settings.get } = {}) {
  const head = span === 'day' ? dayKey() : span === 'month' ? dayKey().slice(0, 7) : '', out = zero();
  for (const [day, byId] of Object.entries(get('ai.usage', {}))) if (day.startsWith(head)) for (const [id, u] of Object.entries(byId)) if (!skip(id) && (!only || id === only)) plus(out, u);
  return { ...out, tokens: out.in + out.out };
}
// 最近 n 天，每天一筆：[{ day, <連線 id>: 數量 }]
export function byDay(n, unit = 'calls') {
  const all = settings.get('ai.usage', {}), out = [];
  for (let i = n - 1; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); const day = dayKey(d), row = { day }; for (const [id, u] of Object.entries(all[day] || {})) row[id] = unit === 'tokens' ? (u.in || 0) + (u.out || 0) : u[unit] || 0; out.push(row); }
  return out;
}
// 到上限了沒有；到了就回哪一條和白話說明
export function overLimit(skip) {
  const L = settings.peek('ai.limits', {});
  for (const s of SPANS) for (const u of UNITS) {
    const max = +L[s.id]?.[u.id] || 0; if (!max) continue;
    const used = usedIn(s.id, { skip, get: settings.peek })[u.id];
    if (used >= max) return { span: s.id, unit: u.id, used, max, text: `${s.id === 'day' ? '今天' : '這個月'}已經用了 ${used.toLocaleString('en-US')} ${u.unit}，到了你訂的${s.name}上限。可以到模型頁調高，或改用本機模型。` };
  }
  return null;
}

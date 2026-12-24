// 一筆資料能不能存：不能重複、一定要填、最小與最大。表格、表單、匯入、助手、自動化、造物的應用都用這一份，標準和說法才會一樣。
//   problemsOf(source, values, { id, whole }) → [{ field, text, hit? }]　values 是 { title, 欄位id: 存的樣子 }；id：在改哪一筆；whole：整筆送出，沒給的必填欄也算
//   takenBy(source, f, v, id) → 已經是這個值的那一筆或 null　dupesOf(source, f) → 現在就重複的 [{ text, items }]　outside(source, f) → 超出範圍的幾筆
//   source 只要有 { fields, items, get(item, 欄位id) }；欄位上的設定是 unique、required、min、max
import { isEmpty, isReadonly, toText } from './fields.mjs';

const RANGED = ['number', 'currency', 'percent', 'duration'], KEYED = ['text', 'number', 'url', 'email', 'phone', 'currency', 'date', 'location'];
export const canRange = (f) => RANGED.includes(f.type), canUnique = (f) => KEYED.includes(f.type);
export const canAsk = (f) => !f.main && !f.hidden && !isReadonly(f) && !['vote', 'json'].includes(f.type);      // 人填得了的：票數從零開始，JSON 不是給人用手填的
const bound = (v) => (v === '' || v === null || v === undefined || Number.isNaN(+v) ? null : +v);
export const hasRange = (f) => canRange(f) && (bound(f.min) !== null || bound(f.max) !== null);
export const inRange = (f, v) => !canRange(f) || typeof v !== 'number' || ((bound(f.min) === null || v >= bound(f.min)) && (bound(f.max) === null || v <= bound(f.max)));
/** 「1 到 10 本」「0 以上」 */
export function rangeText(f) { const a = bound(f.min), b = bound(f.max); return a !== null && b !== null ? `${a} 到 ${toText(f, b)}` : a !== null ? `${toText(f, a)}以上` : `${toText(f, b)}以下`; }
/** 比對用的樣子：不分大小寫，前後空白不算 */
export const sameKey = (f, v, source) => toText(f, v, source).trim().toLowerCase();
export const say = {
  taken: (f, v, hit, source) => (f.main ? `「${f.name}」不能重複，已經有一筆「${toText(f, v, source)}」了。` : `「${f.name}」不能重複，「${hit.title || '沒有名稱的那一筆'}」已經是 ${toText(f, v, source)} 了。`),
  lack: (f) => `「${f.name}」一定要填。`,
  range: (f) => `「${f.name}」要${/到/.test(rangeText(f)) ? `在 ${rangeText(f)} 之間` : `是 ${rangeText(f)}`}。`
};
const fills = (f) => f.type === 'autonumber' || (f.def !== undefined && f.def !== null) || (f.type === 'status' && !!f.options?.[0]);      // 新增時自己會有值
export function takenBy(source, f, v, id) { if (isEmpty(v)) return null; const k = sameKey(f, v, source); return source.items.find((o) => o.id !== id && sameKey(f, source.get(o, f.id), source) === k) || null; }
export function problemsOf(source, values, { id = null, whole = false } = {}) {
  const out = [], add = (f, text, hit) => out.push({ field: f.main ? 'title' : f.id, text, ...(hit ? { hit } : null) });
  for (const f of source.fields) {
    const k = f.main ? 'title' : f.id, given = k in values, v = values[k]; if (isReadonly(f) || (!given && (!whole || fills(f)))) continue;
    if (isEmpty(v)) { if (f.required && f.type !== 'check') add(f, say.lack(f)); continue; }
    if (!inRange(f, v)) add(f, say.range(f)); else if (f.unique) { const hit = takenBy(source, f, v, id); if (hit) add(f, say.taken(f, v, hit, source), hit); }
  }
  return out;
}
export function dupesOf(source, f) {
  const by = new Map(); for (const o of source.items) { const v = source.get(o, f.id); if (isEmpty(v)) continue; const k = sameKey(f, v, source); if (!by.has(k)) by.set(k, { text: toText(f, v, source), items: [] }); by.get(k).items.push(o); }
  return [...by.values()].filter((g) => g.items.length > 1);
}
export const outside = (source, f) => (hasRange(f) ? source.items.filter((o) => { const v = source.get(o, f.id); return !isEmpty(v) && !inRange(f, v); }) : []);

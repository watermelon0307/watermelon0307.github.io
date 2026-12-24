// 表單視圖要填什麼：哪些欄位、順序、說明、必填。純函式，畫面、工具和「開成可以分享的表單」都看這一份。
//   view.show 欄位與順序　view.opts.title／desc 表單的標題與說明　view.opts.ask[欄位id 或 'title'] = { desc, need }
import { isEmpty, fromText } from './fields.mjs';
import { problemsOf, canAsk } from './rules.mjs';
import { whyBad } from './edit.mjs';

export const TYPED = new Set(['text', 'number', 'currency', 'percent', 'url', 'email', 'phone']);   // 直接打字的，送出時才轉成值
export const askable = (source) => source.fields.filter(canAsk);

/** → [{ id, field, desc, need }]，標題一定在最前面。資料庫本來就設成必填的，這裡關不掉 */
export function asksOf(source, view) {
  const said = view?.opts?.ask || {}, [main, ...rest] = source.fields, picked = view?.show ? view.show.map((id) => rest.find((f) => f.id === id)).filter((f) => f && canAsk(f)) : rest.filter(canAsk);
  return [main, ...picked].map((field) => { const id = field.main ? 'title' : field.id, own = said[id] || {}; return { id, field, desc: own.desc ?? field.desc ?? '', need: !!field.required || (own.need ?? !!field.main) }; });
}
/** 一打開就先填好的：欄位自己的預設值。和真的新增時用同一套規則，畫面上看到的就是會存進去的 */
export function startOf(asks, today, preset = {}) {
  const out = {}; for (const { id, field: f } of asks) { const v = f.def !== undefined && f.def !== null ? (f.def === 'today' ? today : f.def) : f.type === 'status' ? f.options?.[0]?.id : undefined; if (v !== undefined) out[id] = v; }
  return { ...out, ...Object.fromEntries(Object.entries(preset).filter(([k]) => asks.some((a) => a.id === k))) };
}
/** 填的東西 → { values 可以直接新增, bad: { 欄位id: 白話的原因 } }。清掉的欄位存成空的，不會又跑回預設值 */
export function readAnswers(source, asks, draft) {
  const values = {}, bad = {};
  for (const { id, field: f, need } of asks) {
    let v = draft[id]; if (typeof v === 'string') v = f.main || f.type === 'longtext' ? v.trim() : v;
    if (TYPED.has(f.type) && !f.main && typeof v === 'string') { const r = v.trim() ? fromText(f, v.trim(), source) : { value: null }; if (r.bad) { bad[id] = whyBad(f); continue; } v = r.value; }
    if (isEmpty(v)) { if (need && f.type !== 'check') bad[id] = '這一欄要填'; else if (id in draft) values[id] = f.type === 'check' ? false : f.main ? '' : null; continue; } values[id] = v;
  }
  for (const p of problemsOf(source, values)) bad[p.field] ||= p.text; return { values, bad };
}

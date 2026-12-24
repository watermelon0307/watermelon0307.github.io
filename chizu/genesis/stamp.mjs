// 「看完」的那一刻，把完成日期補上。範例、骨架、產生器和工具共用這一份，才不會有的會補、有的不會。
// 只在日期空著、而且狀態剛變成完成的時候補：自己填的不動；很久以前看完、只是來補一句心得的也不動；
// 改回「想看」不清掉（那天是真的看完過）。
import { list } from './spec.mjs';

const VERB = '看完|讀完|聽完|玩完|做完|寫完|用完|吃完|練完|學完|完成|完工|結束|結案|修好|解決|通關|破關|達成|畢業|交件|付清|繳清|歸還';
const WHEN = new RegExp(`(?:${VERB}).{0,2}(?:天|日|日期|時間|時候)$|^(?:哪天|哪一天|何時|什麼時候)(?:${VERB})`), PLAN = /預計|預定|希望|打算|最晚|期限|截止|之前/, SAID = new RegExp(`^(?:已經?|都)?(?:${VERB})了?$`);
const names = (f) => { const all = list(f.options).map((o) => (typeof o === 'string' ? { name: o } : o)), flagged = all.filter((o) => o.done); return (flagged.length ? flagged : all.filter((o) => SAID.test(o.name))).map((o) => o.name); };
/** 這張表的「狀態＋完成日」→ { state, done:[算完成的選項], date }；沒有就是 null。打勾的欄位 done 是 null */
export function finishOf(t) {
  const date = list(t?.fields).find((f) => f.type === 'date' && WHEN.test(f.name || '') && !PLAN.test(f.name)); if (!date) return null;
  for (const f of t.fields) { if (['select', 'status'].includes(f.type)) { const done = names(f); if (done.length) return { state: f, done, date }; } if (f.type === 'check' && SAID.test(f.name || '')) return { state: f, done: null, date }; }
  return null;
}
const text = (s) => `"${String(s).replace(/"/g, '""')}"`;
/** 補日期的那一步。on 是 updated 時多看一件事：這次改的是不是狀態 */
export function stampStep(t, { state, done, date } = finishOf(t), on = 'created') {
  const is = done ? `or(${done.map((n) => `item.${state.id} = ${text(n)}`).join(', ')})` : `item.${state.id}`;
  return { do: 'if', if: `{{and(${is}, item.${date.id} = ""${on === 'updated' ? `, event.was.${state.id} != item.${state.id}` : ''})}}`, then: [{ do: 'update', table: t.id, id: '{{item.id}}', values: { [date.id]: '{{today}}' } }] };
}
const has = (t, date) => JSON.stringify(t.on || {}).includes(`"${date.id}":"{{today}}"`);
/** 有「狀態＋完成日」的表加上這一步；沒有的、已經有的原樣還回去 */
export function withStamp(t) {
  const p = t.kind ? null : finishOf(t); if (!p || has(t, p.date)) return t;
  return { ...t, on: { ...t.on, created: [...list(t.on?.created), stampStep(t, p)], updated: [...list(t.on?.updated), stampStep(t, p, 'updated')] } };
}
export const stampAll = (spec) => ({ ...spec, tables: list(spec.tables).map(withStamp) });
/** 應用沒開著、由工具寫進去的時候：(欄位, 寫完的整筆, 今天, 原本的整筆) → 要多填的值 */
export function finishPatch(fields, values, today, was = null) {
  const p = finishOf({ fields }); if (!p || values[p.date.id]) return {}; const now = values[p.state.id], hit = p.done ? list(p.state.options).filter((o) => p.done.includes(o.name)).flatMap((o) => [o.id, o.name]) : null;
  return (hit ? hit.includes(now) : now === true) && (!was || was[p.state.id] !== now) ? { [p.date.id]: today } : {};
}

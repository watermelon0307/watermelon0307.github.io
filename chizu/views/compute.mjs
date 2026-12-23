// 算出來的欄位：公式與彙總。每個來源各有一份暫存；資料一變來源就重做，不會留到舊的結果。
import { compile, evaluate, toPlain, isError, CalcError, FormulaError } from '../calc/formula.mjs';
import { calc } from './filter.mjs';
import { optionOf, textOf, kindOf, isEmpty } from './fields.mjs';

const programs = new Map();
export function program(src) {
  const s = String(src || '').trim(); if (!s) return { error: '還沒寫公式' }; if (programs.has(s)) return programs.get(s);
  let p; try { p = compile(s, { mode: 'field' }); } catch (e) { if (!(e instanceof FormulaError)) throw e; p = { error: e.message, pos: e.pos, end: e.end }; }
  if (programs.size > 400) programs.clear(); programs.set(s, p); return p;
}
export const ROLLUPS = [['count', '有幾筆'], ['sum', '加總'], ['avg', '平均'], ['min', '最小'], ['max', '最大'], ['earliest', '最早'], ['latest', '最晚'], ['checkedPct', '完成的比例'], ['filled', '有填的'], ['unique', '不重複的'], ['show', '全部列出來']];

// 欄位的值交給公式之前：選項換成名稱、關聯換成標題、區間拿開始那天
function plain(f, v, name) {
  if (v?.error) return new CalcError('#VALUE!', v.error); if (v == null || v === '') return f.type === 'check' ? false : null; const k = kindOf(f);
  if (f.type === 'daterange') return v.start || null; if (k === 'option') return optionOf(f, v)?.name ?? v; if (f.type === 'multi') return [].concat(v).map((x) => optionOf(f, x)?.name ?? x); if (k === 'link') { const l = [].concat(v).map(name); return Array.isArray(v) ? l : l[0]; }
  return typeof v === 'object' && !Array.isArray(v) ? textOf(f, v, name) : k === 'file' ? [].concat(v).map((x) => x?.name || '檔案') : v;
}

/** read(item, field) 拿原始的值；follow(field) → 關聯到的那個來源（要用到彙總才會去拿）；name(id) → 標題 */
export function computed({ fields, read, follow, name, now }) {
  const byId = new Map(fields.map((f) => [f.id, f])), byName = new Map(fields.map((f) => [f.name, f])), memo = new Map(), busy = new Set(), at = now || new Date();
  const field = (o) => (n) => { let g = byName.get(n) || byId.get(n), part; if (!g) { const m = /^(.+)[.．](開始|結束|天數)$/.exec(n); g = m && byName.get(m[1]); part = m?.[2]; } if (!g) return undefined; const v = get(o, g.id); if (!part) return plain(g, v, name); if (part === '天數') return v?.start && v?.end ? Math.round((new Date(v.end) - new Date(v.start)) / 864e5) + 1 : v?.start ? 1 : null; return (part === '結束' ? v?.end || v?.start : v?.start) || null; };
  function formula(o, f) { const p = program(f.formula); if (p.error) return { error: p.error }; const v = evaluate(p, { field: field(o), now: at }); return isError(v) ? { error: v.message || v.code } : toPlain(v); }
  function rollup(o, f) {
    const r = f.rollup || {}, rel = byId.get(r.relation); if (!rel) return { error: '先選要看哪個關聯' }; const ids = [].concat(get(o, rel.id) ?? []); if (r.fn === 'count' || !r.fn) return ids.length;
    const src = follow(rel); if (!src) return { error: '找不到關聯到的資料' }; const g = src.fields.find((x) => x.id === r.field); if (!g) return { error: '先選要彙總的欄位' }; const items = ids.map((id) => src.item(id)).filter(Boolean);
    if (r.fn === 'show') return items.map((x) => textOf(g, src.get(x, g.id), src.label)).filter(Boolean).join('、') || null; if (r.fn === 'checkedPct' && g.type === 'status') { const done = new Set((g.options || []).filter((x) => x.done).map((x) => x.id)); return items.length ? Math.round((items.filter((x) => done.has(src.get(x, g.id))).length / items.length) * 1000) / 10 : null; } return calc(src, g, items, r.fn);
  }
  function get(o, id) {
    const f = byId.get(id); if (!f) return undefined; if (f.type !== 'formula' && f.type !== 'rollup') return read(o, f); const key = o.id + '/' + id; if (memo.has(key)) return memo.get(key);
    if (busy.has(key) || busy.size > 60) return { error: '公式繞回自己了' }; busy.add(key); let v; try { v = f.type === 'formula' ? formula(o, f) : rollup(o, f); } finally { busy.delete(key); } memo.set(key, v); return v;
  }
  return get;
}
// 公式算出來的是哪一種：看前幾筆有值的，排序和對齊才會對
export function resultType(get, items, f) { for (const o of items.slice(0, 40)) { const v = get(o, f.id); if (isEmpty(v) && v !== 0 && v !== false) continue; if (v?.error) continue; if (typeof v === 'number') return 'number'; if (typeof v === 'boolean') return 'check'; return /^\d{4}-\d\d-\d\d(T|$)/.test(v) ? 'date' : 'text'; } return 'text'; }

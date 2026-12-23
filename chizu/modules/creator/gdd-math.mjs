// 企劃書裡的算式（純函式）：數值表一欄一條公式，經濟算一天賺多少、買一樣東西要幾天。
//   tableRows({ axis:'等級', start:1, count:20, cols:[{ id, name, formula, round }] }) → { rows:[{ at, cells:{ 欄 id: 數字 } }], errors:{ 欄 id: 白話原因 } }
//   公式裡 {等級} 是第幾列、{欄名} 是同一列的別欄、{上一列 欄名} 是前一列；第一列沒有前一列，當 0 算
import { calculate } from '../../calc/formula.mjs';

const PREV = '上一列 ';
const tidy = (v, round) => (typeof v !== 'number' ? v : Number.isInteger(round) ? Number(v.toFixed(round)) : Number(v.toPrecision(10)));
export function tableRows({ axis = '等級', start = 1, count = 10, cols = [] } = {}) {
  const rows = [], errors = {}, byName = new Map(cols.map((c) => [c.name, c])), n = Math.max(0, Math.min(200, Math.round(count)));
  for (let i = 0; i < n; i++) {
    const at = start + i, before = rows[i - 1], cells = {}, busy = new Set();
    const read = (c) => {
      if (c.id in cells) return cells[c.id]; if (busy.has(c.id)) throw new Error(`「${c.name}」繞回來算自己了`); busy.add(c.id);
      let loop = null; const field = (name) => { if (name === axis) return at; const old = name.startsWith(PREV), hit = byName.get(old ? name.slice(PREV.length).trim() : name); if (!hit) return undefined; if (old) return before?.cells[hit.id] ?? 0; try { return read(hit); } catch (e) { loop = e; return 0; } };
      const r = calculate(String(c.formula || '').trim() || '0', { field }, { mode: 'field' }); busy.delete(c.id); if (loop) throw loop; if (!r.ok) throw new Error(r.error.message); return (cells[c.id] = tidy(r.value, c.round));
    };
    for (const c of cols) { try { read(c); } catch (e) { errors[c.id] ||= e.message; cells[c.id] = null; } }
    rows.push({ at, cells });
  }
  return { rows, errors };
}
const num = (v) => (Number.isFinite(+v) ? +v : 0);
/** 一天的收支，和每一樣東西要存幾天。收支打平或倒貼時 days 是 null（永遠買不起） */
export function balance({ sources = [], sinks = [], goods = [] } = {}) {
  const sum = (list) => list.reduce((n, x) => n + num(x.per) * num(x.times ?? 1), 0), income = sum(sources), spend = sum(sinks), net = income - spend;
  return { income, spend, net, goods: goods.map((g) => ({ ...g, days: net > 0 ? Math.ceil(num(g.price) / net) : num(g.price) <= 0 ? 0 : null })) };
}
/** 進度：里程碑做完幾項 */
export const planDone = (marks = []) => { const all = marks.flatMap((m) => m.items || []), done = all.filter((x) => x.done).length; return { done, all: all.length, next: marks.find((m) => (m.items || []).some((x) => !x.done)) || null }; };

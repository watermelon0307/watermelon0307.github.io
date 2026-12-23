// 把匯入的紀錄放進來。自己記過的不會被蓋掉；同一個來源再匯入一次是更新，不會多一份。
import { store } from '../../core/store.mjs';
import { addDays, diffDays, today } from '../../core/time.mjs';
import { listOf, savePrefs } from './data.mjs';
import { MEASURES } from './measures.mjs';

const ONE = new Set(['sleep', 'steps', 'cycle']), SAME = (a, b) => ['value', 'value2', 'start', 'end', 'flow', 'awake', 'note'].every((k) => (a[k] || null) === (b[k] || null)), SWITCH = { period: 'cycle', nap: 'sleep' };
export const within = (g, since) => (since ? g.list.filter((x) => x.date >= since) : g.list);
export function sizeOf(plan, { on, since }) { return plan.groups.filter((g) => on.has(g.id)).reduce((s, g) => s + within(g, since).length, 0); }
export function applyPlan(plan, { on, since }) {
  const src = plan.source, out = { added: 0, updated: 0, kept: 0 }, types = new Set(); const books = new Map(), book = (t) => { if (!books.has(t)) books.set(t, new Map(listOf(t).map((o) => [ONE.has(t) ? o.date : o.at || o.start || o.date, o]))); return books.get(t); };
  // 兩次經期不會只差幾天：前後五天內的就是同一次，只是兩邊記的日子差一點
  const had = [...listOf('period')], same = (r) => had.find((p) => p.date <= addDays(r.end || r.date, 5) && (p.end || p.date) >= addDays(r.date, -5));
  store.tx(`從${plan.title}帶進來`, () => {
    for (const g of plan.groups) { if (!on.has(g.id)) continue; for (const r of within(g, since)) {
      const old = r.type === 'period' ? same(r) : book(r.type).get(ONE.has(r.type) ? r.date : r.at || r.start || r.date); types.add(SWITCH[r.type] || r.type);
      if (!old) { const o = store.create('health', { title: '', ...r, src }); if (r.type !== 'period') book(r.type).set(ONE.has(r.type) ? r.date : r.at || r.start || r.date, o); out.added++; } else if (old.src === src && !SAME(old, r)) { const { type, date, ...p } = r; store.update(old.id, r.type === 'period' ? r : p); out.updated++; } else out.kept++;
    } }
  });
  savePrefs((p) => ({ on: [...new Set([...p.on, ...[...types].filter((t) => MEASURES[t] || ['water', 'sleep', 'cycle'].includes(t))])] })); return out;
}
export const reach = (plan) => { const d = plan.groups.flatMap((g) => [g.list[0]?.date, g.list.at(-1)?.date]).filter(Boolean).sort(); return d.length ? [d[0], d.at(-1), diffDays(d[0], today())] : null; };

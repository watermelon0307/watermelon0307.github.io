// 核對來源的日別數字。只有實際異動時才寫入習慣。
import { store } from '../../core/store.mjs';
import { today, addDays, dateOf } from '../../core/time.mjs';
import { LINKS, totals } from './link-options.mjs';
export { LINKS, linksOn } from './link-options.mjs';

const linked = () => store.where('habit', (h) => h.link && Object.hasOwn(LINKS, h.link) && !h.paused && !h.archived);
export async function update(queue) {
  const habits = linked().filter(h => queue.has(h.link));
  if (!habits.length) return;
  const m = await import('./data.mjs'), now = today();
  for (const key of new Set(habits.map(h => h.link))) {
    const group = habits.filter(h => h.link === key);
    const days = new Set([...queue.get(key)].filter(d => d <= now && group.some(h => dateOf(h.createdAt) <= d)));
    if (!days.size) continue;
    const link = LINKS[key], values = link.async ? new Map() : totals(key, days);
    if (link.async) for (const d of days) values.set(d, await link.read(d));
    const write = () => {
      for (const h of group) {
        const current = store.peek(h.id);
        if (!current || current.deletedAt || current.paused || current.archived || current.link !== key) continue;
        m.setLinkedDays(current, days, values);
      }
    };
    // 補登多日只佔一個復原步驟，個別紀錄仍沿用原來的合併規則。
    if (days.size > 1) store.tx('更新習慣「' + link.name + '」', write);
    else write();
  }
}

export async function sync(days = [addDays(today(), -1), today()], only) {
  const queue = new Map();
  for (const [key, link] of Object.entries(LINKS)) {
    if (!only || only.has(link.from)) queue.set(key, days);
  }
  return update(queue);
}

// 自動記錄：別的功能已經有的數字，習慣不用再記一次。喝水、睡眠、步數、運動、專注、待辦、手帳、寵物照護。
// 來源一有變就重算那幾天，結果一樣寫進習慣的 logs，所以連續天數、植物、報告都照原本的規則。
import { store } from '../../core/store.mjs';
import { isOn } from '../../core/registry.mjs';
import { today, addDays, dateOf } from '../../core/time.mjs';

const health = (type, d) => { const l = store.where('health', (o) => o.type === type && o.date === d); return type === 'move' ? l.reduce((n, o) => n + (+o.value || 0), 0) : +l[l.length - 1]?.value || 0; };
/** read(d) 那天的數字；from 是要盯著哪些物件；at 從物件看出是哪天 */
export const LINKS = {
  water: { name: '喝水', app: '健康', mod: 'health', icon: 'glass-water', unit: 'ml', target: 2000, go: '#/health', from: 'health', read: (d) => health('water', d) },
  sleep: { name: '睡眠', app: '健康', mod: 'health', icon: 'moon', unit: '分鐘', target: 420, go: '#/health', from: 'health', read: (d) => health('sleep', d) },
  steps: { name: '步數', app: '健康', mod: 'health', icon: 'footprints', unit: '步', target: 6000, go: '#/health', from: 'health', read: (d) => health('steps', d) },
  move: { name: '運動', app: '健康', mod: 'health', icon: 'person-standing', unit: '分鐘', target: 30, go: '#/health', from: 'health', read: (d) => health('move', d) },
  focus: { name: '專注時間', app: '專注小島', mod: 'focus', icon: 'timer', unit: '分鐘', target: 50, go: '#/focus', from: 'session', read: (d) => Math.round(store.where('session', (s) => dateOf(s.startAt) === d && s.type !== 'break').reduce((n, s) => n + (s.minutes || 0), 0)) },
  tasks: { name: '完成待辦', app: '待辦', mod: 'tasks', icon: 'list-checks', unit: '件', target: 3, go: '#/tasks', from: 'task', read: (d) => store.where('task', (t) => (t.doneAt && dateOf(t.doneAt) === d) || t.doneLog?.some?.((x) => dateOf(typeof x === 'string' ? x : x.at || x.date || '1970-01-01') === d)).length },
  journal: { name: '寫手帳', app: '手帳', mod: 'journal', icon: 'notebook-pen', unit: '次', target: 1, go: '#/journal', from: 'journal', read: (d) => (store.where('journal', (j) => j.date === d && (j.mood || j.elements?.length)).length ? 1 : 0) },
  pet: { name: '寵物照護全部完成', app: 'Mofutopia', mod: 'pets', icon: 'paw-print', unit: '次', target: 1, go: '#/pets', from: 'petlog', async: true, read: async (d) => { const D = await import('../pets/data.mjs'), l = D.pets().filter((p) => !p.passed).flatMap((p) => D.dueOn(p.id, d)); return l.length && l.every((x) => x.state !== 'check' && x.state !== 'wait') ? 1 : 0; } }
};
export const linksOn = () => Object.entries(LINKS).filter(([, l]) => isOn(l.mod)).map(([id, l]) => ({ id, ...l }));
const linked = () => store.where('habit', (h) => h.link && LINKS[h.link] && !h.paused && !h.archived);
export async function sync(days = [addDays(today(), -1), today()], only) {
  const l = linked().filter((h) => !only || only.has(LINKS[h.link].from)); if (!l.length) return; const m = await import('./data.mjs');
  for (const h of l) for (const d of days) { if (d < dateOf(h.createdAt) || d > today()) continue; const v = await LINKS[h.link].read(d), now = store.peek(h.id); if (now && v !== m.valOn(now, d) && (v > 0 || m.valOn(now, d) > 0)) m.setOn(h.id, d, v); }
}
/** 開機時掛上去：來源變了，等一下再算（連續按好幾杯只算一次） */
export function watch() {
  let t = 0, days = new Set(), kinds = new Set(); const KINDS = new Set(Object.values(LINKS).map((l) => l.from)); KINDS.add('petplan');
  store.on((e) => { if (!e.changes) return; let hit = false; for (const c of e.changes) { const o = c.after || c.before; if (!o || !KINDS.has(o.kind)) continue; hit = true; kinds.add(o.kind === 'petplan' ? 'petlog' : o.kind); for (const x of [c.before, c.after]) if (x) { const d = x.date || (x.startAt && dateOf(x.startAt)) || (x.doneAt && dateOf(x.doneAt)); if (d) days.add(d); } } if (!hit || !linked().length) return; clearTimeout(t); t = setTimeout(() => { const d = [...new Set([...days, today()])].filter((x) => x <= today()).slice(-14), k = kinds; days = new Set(); kinds = new Set(); sync(d, k).catch(() => {}); }, 350); });
  setTimeout(() => sync().catch(() => {}), 2500);
}

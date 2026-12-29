// 自動記錄：別的功能已經有的數字，習慣不用再記一次。喝水、睡眠、步數、運動、專注、待辦、手帳、寵物照護。
// 來源一有變就重算那幾天，結果一樣寫進習慣的 logs，所以連續天數、植物、報告都照原本的規則。
import { store } from '../../core/store.mjs';
import { isOn } from '../../core/registry.mjs';
import { sourceOf, completedDays, activityDate } from '../../core/activity-days.mjs';
import { loadLinks } from './source-days.mjs';

// 批次補登時，同一來源只掃一次。相同日期的喝水、睡眠與步數取最後一筆，運動與專注累加。
export function totals(key, days) {
  const values = new Map(), kind = LINKS[key].from;
  const add = (d, value) => values.set(d, (values.get(d) || 0) + value);
  for (const o of store.all(kind)) {
    if (kind === 'task') {
      for (const d of completedDays(o)) if (days.has(d)) add(d, 1);
    } else if (kind === 'session') {
      const d = activityDate(o.startAt);
      if (days.has(d) && o.type !== 'break') add(d, +o.minutes || 0);
    } else if (days.has(o.date) && sourceOf(o) === key) {
      if (kind === 'journal') {
        if (o.mood || o.elements?.length) values.set(o.date, 1);
      } else if (key === 'move') add(o.date, +o.value || 0);
      else values.set(o.date, +o.value || 0);
    }
  }
  if (key === 'focus') for (const [d, v] of values) values.set(d, Math.round(v));
  return values;
}
const byDay = key => d => totals(key, new Set([d])).get(d) || 0;

/** read(d) 那天的數字；from 是要盯著哪些物件；at 從物件看出是哪天 */
export const LINKS = {
  water: { name: '喝水', app: '健康', mod: 'health', icon: 'glass-water', unit: 'ml', target: 2000, go: '#/health', from: 'health', read: byDay('water') },
  sleep: { name: '睡眠', app: '健康', mod: 'health', icon: 'moon', unit: '分鐘', target: 420, go: '#/health', from: 'health', read: byDay('sleep') },
  steps: { name: '步數', app: '健康', mod: 'health', icon: 'footprints', unit: '步', target: 6000, go: '#/health', from: 'health', read: byDay('steps') },
  move: { name: '運動', app: '健康', mod: 'health', icon: 'person-standing', unit: '分鐘', target: 30, go: '#/health', from: 'health', read: byDay('move') },
  focus: { name: '專注時間', app: '專注小島', mod: 'focus', icon: 'timer', unit: '分鐘', target: 50, go: '#/focus', from: 'session', read: byDay('focus') },
  tasks: { name: '完成待辦', app: '待辦', mod: 'tasks', icon: 'list-checks', unit: '件', target: 3, go: '#/tasks', from: 'task', read: byDay('tasks') },
  journal: { name: '寫手帳', app: '手帳', mod: 'journal', icon: 'notebook-pen', unit: '次', target: 1, go: '#/journal', from: 'journal', read: byDay('journal') },
  pet: { name: '寵物照護全部完成', app: 'Mofutopia', mod: 'pets', icon: 'paw-print', unit: '次', target: 1, go: '#/pets', from: 'petlog', async: true, read: async (d) => { const D = await import('../pets/data.mjs'), l = D.pets().filter((p) => !p.passed).flatMap((p) => D.dueOn(p.id, d)); return l.length && l.every((x) => x.state !== 'check' && x.state !== 'wait') ? 1 : 0; } }
};
export const linksOn = () => Object.entries(LINKS).filter(([, l]) => isOn(l.mod)).map(([id, l]) => ({ id, ...l }));

// 自動核對曾因斷線而載入失敗時，島嶼和設定仍能開啟。手動連結沿用已恢復的模組。
export async function sync(...args) {
  return (await loadLinks()).sync(...args);
}

// 首頁的佈局：放了哪些小工具、各佔多寬、依時段換哪一套。畫面在 board.mjs，編輯在 edit.mjs。
//   一套  { id, name, icon, items:[{ id:'模組.小工具', size, w?, cfg? }] }
//   size  內容多寡：x 一行｜s｜m｜l。w 寬度，以一列六格算：2 3 4 6（沒寫就照 size）
import { settings } from '../../core/settings.mjs';
import { shortId } from '../../core/id.mjs';

const L = (...l) => l.map((x) => { const [id, size, w] = x.split(' '); return { id: id.includes('.') ? id : 'today.' + id, size, ...(w && { w: +w }) }; });
export const PRESETS = [
  { id: 'day', name: '平日', icon: 'sun', items: L('schedule m', 'tasks m', 'health.day s', 'focus s', 'health.mood s', 'week l', 'habits m', 'notes m') },
  { id: 'morning', name: '晨間', icon: 'sun-horizon', items: L('schedule m', 'tasks m', 'health.sleep m', 'habits m', 'week l') },
  { id: 'work', name: '工作', icon: 'briefcase', items: L('tasks m', 'schedule m', 'projects m', 'inbox m', 'focus m', 'notes m') },
  { id: 'study', name: '學生', icon: 'graduation-cap', items: L('timetable m 4', 'exam s', 'homework m', 'notes m', 'tasks m', 'focus m') },
  { id: 'health', name: '健康', icon: 'heart-pulse', items: L('health.med m', 'health.sleep m', 'health.water m', 'health.mood m', 'health.cycle m', 'habits m') },
  { id: 'life', name: '生活', icon: 'home', items: L('journal.page m', 'habits m', 'ledger.month m', 'eat.pick m', 'health.mood m', 'tasks m', 'week l') },
  { id: 'make', name: '創作', icon: 'palette', items: L('sticky.wall m', 'board.recent m', 'notes l 6', 'board.assets m', 'projects m', 'focus m') },
  { id: 'min', name: '極簡', icon: 'minus', items: L('schedule x', 'tasks x', 'life x') },
  { id: 'night', name: '睡前', icon: 'moon', items: L('done m', 'tomorrow m', 'health.mood m', 'habits m') }
];
export const layouts = () => settings.get('today.layouts', PRESETS);
const keep = (l) => settings.set('today.layouts', l);
export const saveLayout = (id, patch) => keep(layouts().map((l) => (l.id === id ? { ...l, ...(typeof patch === 'function' ? patch(l) : patch) } : l)));
export const useLayout = (id) => { settings.set('today.auto', undefined); settings.set('today.layout', id); };
export function newLayout(name, from = currentLayout()) { const id = shortId(6); keep([...layouts(), { id, name, icon: 'squares-four', items: from.items.map((i) => ({ ...i })) }]); useLayout(id); return id; }
export function dropLayout(id) { const was = { l: layouts(), at: settings.peek('today.layout', 'day'), clock: settings.peek('today.clock') }, n = was.l.filter((l) => l.id !== id); if (!n.length) return null; keep(n); if (was.at === id) settings.set('today.layout', n[0].id); if (was.clock) settings.set('today.clock', was.clock.filter((c) => c.id !== id)); return () => { keep(was.l); settings.set('today.layout', was.at); settings.set('today.clock', was.clock); }; }

// 依時段切換：從哪個時間開始換成哪一套；days 不寫是每天，wk 平日，we 週末
export const CLOCK = [{ at: '05:00', id: 'morning' }, { at: '09:00', id: 'work', days: 'wk' }, { at: '18:00', id: 'day' }, { at: '21:30', id: 'night' }];
export const clockPlan = () => settings.get('today.clock', CLOCK);
export function byClock(d = new Date(), plan = clockPlan(), have = layouts()) {
  const fits = (day) => plan.filter((c) => have.some((l) => l.id === c.id) && (!c.days || (c.days === 'we') === (day % 6 === 0))).sort((a, b) => a.at.localeCompare(b.at)), now = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return (fits(d.getDay()).filter((c) => c.at <= now).pop() || fits((d.getDay() + 6) % 7).pop())?.id;   // 還沒到今天的第一段：沿用昨晚最後一段
}
export const currentLayout = () => { const l = layouts(), id = (settings.get('today.auto', false) && byClock()) || settings.get('today.layout', 'day'); return l.find((x) => x.id === id) || l[0]; };

export const miniLayout = () => layouts().find((l) => l.id === 'min') || PRESETS.find((l) => l.id === 'min');   // 小視窗只放得下這一套

// ── 排格子 ── 每一列一定排滿：剩下的寬度大家分，不留洞
export const WIDTHS = [{ v: 2, label: '三分之一' }, { v: 3, label: '一半' }, { v: 4, label: '三分之二' }, { v: 6, label: '整列' }], NAMES = { x: '一行', s: '少', m: '中', l: '多' };
export const widthOf = (it) => (it.size === 'x' ? 6 : it.w || { s: 2, m: 3, l: 6 }[it.size] || 3);
export const colsOf = (px) => (px >= 700 ? 6 : px >= 600 ? 4 : 2);
export const spanOf = (it, cols) => { const w = widthOf(it); return cols === 6 ? w : cols === 4 ? (w <= 3 ? 2 : 4) : w <= 2 ? 1 : 2; };
export function arrange(items, cols) {
  const out = []; let row = [], sum = 0;
  const close = () => { for (let i = 0, left = cols - sum; left > 0 && row.length; i = (i + 1) % row.length, left--) row[i].span++; out.push(...row); row = []; sum = 0; };
  for (const it of items) { const w = spanOf(it, cols); if (sum + w > cols) close(); row.push({ ...it, span: w }); sum += w; if (sum === cols) close(); }
  close(); return out;
}

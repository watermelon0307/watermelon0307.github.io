// 十二種檢視的清單。常用四個直接切換，其餘收在「更多」。
//   side 旁邊放什麼（'day' 那天的清單、'mini' 小月曆）　step 前後按鈕一次走多遠　unit 按鈕怎麼唸　title 頁首寫什麼（沒寫就是年月）
import { settings } from '../../../core/settings.mjs';
import { addDays, addMonths, startOfWeek } from '../../../core/time.mjs';
import { landing, monthOf, shiftMonth } from '../mini.mjs';

const days = (n) => (d, k) => addDays(d, n * k);
const month = (d, k) => landing(shiftMonth(monthOf(d), k));
const year = (d, k) => addMonths(d, 12 * k);

const yearTitle = (d) => `${+d.slice(0, 4)}年`;
const monthTitle = (d) => `${yearTitle(d)}${+d.slice(5, 7)}月`;
const short = (d) => `${+d.slice(5, 7)}/${+d.slice(8)}`;
function weekTitle(d) { const a = startOfWeek(d, 1), z = addDays(a, 6); return `${short(a)}–${monthOf(a) === monthOf(z) ? +z.slice(8) : short(z)}`; }

const grid = () => import('./time.mjs').then((m) => m.TimeView);
export const VIEWS = [
  { id: 'day', name: '日', icon: 'calendar-1', main: true, side: 'mini', step: days(1), unit: '天', load: grid },
  { id: 'week', name: '週', icon: 'calendar-range', main: true, side: 'mini', step: days(7), unit: '週', load: grid },
  { id: 'month', name: '月', icon: 'calendar-days', main: true, side: 'day', step: month, unit: '個月', load: () => import('./month.mjs').then((m) => m.MonthView) },
  { id: 'list', name: '清單', icon: 'list', main: true, side: 'mini', step: month, unit: '個月', load: () => import('./agenda.mjs').then((m) => m.AgendaView) },
  { id: 'three', name: '三日', icon: 'columns-3', side: 'mini', step: days(3), unit: '三天', load: grid },
  { id: 'year', name: '年', icon: 'grid-3x3', step: year, unit: '年', title: yearTitle, load: () => import('./year.mjs').then((m) => m.YearView) },
  { id: 'timeline', name: '時間軸', icon: 'align-start-vertical', step: days(1), unit: '天', load: () => import('./timeline.mjs').then((m) => m.TimelineView) },
  { id: 'gantt', name: '甘特圖', icon: 'chart-gantt', step: month, unit: '個月', load: () => import('./gantt.mjs').then((m) => m.GanttView) },
  { id: 'heat', name: '熱力圖', icon: 'flame', step: year, unit: '年', title: yearTitle, load: () => import('./heat.mjs').then((m) => m.HeatView) },
  { id: 'classes', name: '課程表', icon: 'table-2', step: days(7), unit: '週', title: weekTitle, load: () => import('./classes.mjs').then((m) => m.ClassesView) },
  { id: 'shifts', name: '輪班表', icon: 'users', step: month, unit: '個月', load: () => import('./shifts.mjs').then((m) => m.ShiftsView) },
  { id: 'wall', name: '日曆牆', icon: 'gallery-vertical', step: month, unit: '個月', load: () => import('./wall.mjs').then((m) => m.WallView) }
];

// 可以縮放的檢視：看得越廣，前後按鈕一次就走越遠
const ZOOMED = {
  wall: () => (settings.get('cal.wallZoom', 'two') === 'year' ? { step: year, unit: '年', title: yearTitle } : null),
  timeline: () => ({ 3: { step: days(3), unit: '三天' }, 7: { step: days(7), unit: '週' } })[settings.get('cal.tlSpan', 1)]
};
export const isView = (id) => VIEWS.some((v) => v.id === id);
export function viewOf(id) { const v = VIEWS.find((x) => x.id === id) || VIEWS[2]; return { ...v, ...ZOOMED[v.id]?.() }; }
export const titleFor = (v, d) => (v.title || monthTitle)(d);
/** 前後按鈕給報讀軟體唸的字 */
export const stepName = (v, n) => (n < 0 ? '前' : '後') + (v.unit === '三天' ? '' : '一') + v.unit;

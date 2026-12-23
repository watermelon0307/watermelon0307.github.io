// 一天是平常、少做一點還是休息。只讀設定，很輕：情境的自動切換每分鐘也會看這裡。
import { settings } from '../../core/settings.mjs';
import { today, addDays, weekday } from '../../core/time.mjs';

export const KINDS = { normal: { name: '平常', icon: 'sun' }, light: { name: '少做一點', icon: 'feather' }, rest: { name: '休息', icon: 'coffee' } };
const DEFAULTS = { rest: [], light: [], lightMax: 90, dayMax: 300, peak: { start: '09:00', end: '12:00' }, low: { start: '13:30', end: '15:30' } };
export const prefs = () => ({ ...DEFAULTS, ...settings.get('plan.prefs', {}) });
export const setPrefs = (patch) => settings.set('plan.prefs', (v = {}) => ({ ...v, ...patch }));

const weekly = (date, p = prefs()) => (p.rest.includes(weekday(date)) ? 'rest' : p.light.includes(weekday(date)) ? 'light' : 'normal');
/** 單獨設過的優先，不然看每週固定的 */
export const kindOf = (date) => settings.get('plan.days', {})[date] || weekly(date);
/** 單獨改一天。和每週固定的一樣就不用另外記；太久以前的順手清掉。回傳復原 */
export function setKind(date, kind) {
  const before = settings.peek('plan.days', {}), keep = Object.fromEntries(Object.entries(before).filter(([d]) => d >= addDays(today(), -60) && d !== date));
  settings.set('plan.days', kind === weekly(date) ? keep : { ...keep, [date]: kind });
  return () => settings.set('plan.days', before);
}

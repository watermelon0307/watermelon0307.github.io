// 輪班的資料：每一班就是一筆日程（event.shift = { type, who }）。自己的班會出現在日曆上；別人的放在「輪班」行事曆，平常不顯示。
import { store } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { occurrences, calTz } from '../../../core/agenda.mjs';
import { addDays, daysOf, mins } from '../../../core/time.mjs';
import { zonedToISO } from '../../../cal/tz.mjs';

const TYPES = [
  { id: 'early', name: '早', full: '早班', start: '08:00', end: '16:00', color: '#FFD66B' }, { id: 'late', name: '晚', full: '晚班', start: '16:00', end: '00:00', color: '#A9CBE0' },
  { id: 'night', name: '夜', full: '大夜班', start: '00:00', end: '08:00', color: '#B8B0DF' }, { id: 'off', name: '休', full: '休假', start: null, end: null, color: '#B5CC95' }
];
const ME = { id: 'me', name: '我' }, OTHERS = 'calendar_shifts';
export function shiftSetup() { const s = settings.get('cal.shifts', null); return { types: s?.types?.length ? s.types : TYPES, people: s?.people?.length ? s.people : [ME] }; }
export const saveSetup = (patch) => settings.set('cal.shifts', { ...shiftSetup(), ...patch });
export const newId = () => Math.random().toString(36).slice(2, 8);

/** { 'who|日期': 那一班 } */
export function shiftMap(from, to) {
  const m = new Map();
  for (const o of occurrences(from, to, { all: true })) if (o.event.shift && o.event.status !== 'cancelled') m.set(`${o.event.shift.who}|${o.startAt.slice(0, 10)}`, o);
  return m;
}
/** 一班有幾分鐘；跨過午夜也算得對 */
export const minutesOf = (t) => (t.start ? (mins(t.end) - mins(t.start) + 1440) % 1440 || 1440 : 0);
/** 這一班寫成日程的樣子。結束比開始早就是隔天 */
export function shiftEvent(type, who, date, name) {
  const tz = calTz(), mine = who === 'me', next = type.start && mins(type.end) <= mins(type.start) ? addDays(date, 1) : date;
  return {
    title: mine ? type.full : `${name}・${type.full}`, allDay: !type.start, startAt: type.start ? zonedToISO(date, type.start, tz) : date, endAt: type.start ? zonedToISO(next, type.end, tz) : date, timezone: tz,
    category: 'work', color: type.color, busy: mine && type.start ? 'busy' : 'free', calendarId: mine ? settings.peek('cal.main', 'main') : OTHERS, shift: { type: type.id, who }, reminders: []
  };
}
/** 排一班；typeId 是 null 就清掉 */
export function setShift(who, date, typeId, { map = shiftMap(date, date), label = '排班' } = {}) {
  const { types, people } = shiftSetup(), old = map.get(`${who}|${date}`)?.event, type = types.find((t) => t.id === typeId), person = people.find((p) => p.id === who) || ME;
  if (!type) return old ? store.remove(old.id, { label: '清掉這一班' }) : null;
  if (who !== 'me' && !store.peek(OTHERS)) store.create('calendar', { id: OTHERS, title: '輪班（其他人）', color: '#B8B0DF', hidden: true }, { undo: false });
  const data = shiftEvent(type, who, date, person.name); return old ? store.update(old.id, data, { label, merge: 'shift' + who + date }) : store.create('event', data, { label });
}
/** 照固定的順序一直排下去，例如 早早晚晚休休。over：排過的也換掉。回傳排了幾天 */
export function fillShifts(who, pattern, from, to, over) {
  const days = daysOf(from, to), map = shiftMap(from, to); let n = 0;
  store.tx(`排 ${days.length} 天的班`, () => days.forEach((d, i) => { if (!over && map.has(`${who}|${d}`)) return; setShift(who, d, pattern[i % pattern.length], { map }); n++; })); return n;
}

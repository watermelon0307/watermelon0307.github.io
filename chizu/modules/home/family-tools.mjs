// 「我們家」的工具：看這七天、加家裡的日程、打開分享的畫面。和 #/home/us 用同一份資料。
import { familyCalendar, familyWeek, isBlank, sheetOf, weekText } from './family.mjs';

export function week() {
  const w = familyWeek(), s = sheetOf(w, { open: true }); if (isBlank(s)) return { message: '這七天家裡沒有排事情，也沒有輪到的家事和要買的。', data: s, open: '#/home/us' };
  return { message: weekText(s), data: s, ids: [...w.days.flatMap((d) => d.events.map((o) => o.event.id)), ...w.turns.map((t) => t.c.id)], open: '#/home/us' };
}
export async function addFamilyEvent({ text, ...said }, ctx) {
  const { run } = await import('../calendar/tools.mjs'); if (!String(text || '').trim()) throw new Error('要說是什麼事、什麼時候。');
  const r = await run.create_event({ ...said, text, calendarId: familyCalendar(), visibility: 'shared' }, ctx); return r?.data?.length ? { ...r, message: `${r.message}，放在家庭行事曆`, open: '#/home/us' } : r;
}
/** 只打開畫面，按了才會傳出去 */
export async function share() { (await import('./us.mjs')).openShare(); return { message: '選一種方式傳給家人。', open: '#/home/us' }; }

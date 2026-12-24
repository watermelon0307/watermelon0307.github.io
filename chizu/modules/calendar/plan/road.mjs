// 路上的時間：前後兩件在不同地點時，中間要留多久。怎麼算在 cal/adjust.mjs 的 travelBuffer，這裡補上設定的預設和日程自己寫的分鐘數。
// 線上會議、同一個地點、沒寫地點、暫定的都不算。
//
// roadDefault() 設定裡的預設分鐘，0＝不算　roadWord(分鐘｜null) 按鈕上的字　pickRoad(anchor, 分鐘｜null, onChange) 這一件要幾分
// tightRoads(很多次) → [{ a, b, fromPlace, toPlace, need, gap, short, text }]　來不及的那幾段，a 在前、b 在後
// roadsOf(日程, 很多次) → 這件和前後那件之間來不及的每一段，多了 side（'before' 從前一件過來｜'after' 去下一件）、say（一句話）和 move（剛好來得及的時間）；roadOf 只要第一段，沒有就是 null
// openRoad(anchor, 那一段) 日曆上按一下：往後挪、提早出發提醒、改分鐘數
import { settings } from '../../../core/settings.mjs';
import { store } from '../../../core/store.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { calTz, editEvent } from '../../../core/agenda.mjs';
import { addMinutes, diffMinutes, fmtDuration } from '../../../core/time.mjs';
import { travelBuffer } from '../../../cal/adjust.mjs';
import { isTentative } from '../../../cal/busy.mjs';
import { menu, toast } from '../../../core/ui.mjs';
import { moveEvent } from '../open.mjs';
import { localTime } from '../create/words.mjs';

const MINUTES = [5, 10, 15, 20, 30, 40, 50, 60, 90, 120], five = (n) => Math.ceil(n / 5) * 5, long = (n) => (n < 60 ? `${n} 分` : fmtDuration(n));
export const roadDefault = () => settings.get('cal.road', 30);
export const roadWord = (v) => { const n = v ?? roadDefault(); return n ? `路上 ${long(n)}` : '不算路上的時間'; };
export const pickRoad = (anchor, value, onChange) => menu(anchor, roadItems(value, onChange), { title: '去那裡路上要多久' });
const roadItems = (value, onChange) => [{ label: roadDefault() ? `照設定（${long(roadDefault())}）` : '照設定（不算）', checked: value == null, run: () => onChange(null) }, { label: '這一件不用算', checked: value === 0, run: () => onChange(0) }, '-', ...MINUTES.map((n) => ({ label: long(n), checked: value === n, run: () => onChange(n) }))];

// 課表上連著的兩堂課，學校排課時就留好了換教室的時間；自己寫了分鐘數才算
const sameTimetable = (a, b) => !!(a.courseId && b.courseId);
const minutesOf = (a, b) => b.travelMinutes ?? (sameTimetable(a, b) ? 0 : null);
export const tightRoads = (list) => travelBuffer(list, { tz: calTz(), tentative: 'free', defaultMinutes: roadDefault(), travel: (from, to, a, b) => minutesOf(a.event ?? a, b.event ?? b) }).filter((r) => !r.enough)
  .map(({ a, b, from, to, needMinutes: need, gapMinutes: gap, shortBy: short }) => ({ a, b, fromPlace: from, toPlace: to, need, gap, short, text: `路上要 ${long(need)}，${gap ? `只有 ${long(gap)}` : '中間沒有空檔'}` }));

export function roadsOf(ev, list) {
  if (!ev.location || ev.allDay || ev.busy === 'free' || isTentative(ev)) return [];
  const own = { key: 'own', event: ev, startAt: ev.startAt, endAt: ev.endAt, allDay: false };
  return tightRoads([...list, own]).filter((r) => r.a === own || r.b === own).map((r) => {
    const side = r.b === own ? 'before' : 'after', startAt = addMinutes(ev.startAt, (side === 'before' ? 1 : -1) * five(r.short)), other = titleOf((side === 'before' ? r.a : r.b).event);
    return { ...r, side, other, move: { startAt, endAt: addMinutes(startAt, diffMinutes(ev.startAt, ev.endAt)) }, say: `${side === 'before' ? `從「${other}」過來` : `接著要去「${other}」`}，${r.text}` };
  });
}
export const roadOf = (ev, list) => roadsOf(ev, list)[0] || null;

/** 提前這麼多分鐘提醒出發；同一個時間已經有提醒就換掉那句話 */
export const leaveBell = (reminders, { need, toPlace }) => [...(reminders || []).filter((x) => x.offsetMinutes !== need), { offsetMinutes: need, channel: 'notification', text: `該出發去${toPlace}了` }].sort((x, y) => y.offsetMinutes - x.offsetMinutes);
export function openRoad(anchor, r) {
  const { a, b } = r, ev = b.event, later = five(r.short), leave = localTime(addMinutes(b.startAt, -r.need)), put = (changes, label) => editEvent(b, changes, { scope: 'one', label });
  if (ev.readonly || store.peek(ev.calendarId || 'main')?.readonly) { toast(`${r.text}。「${titleOf(ev)}」是訂閱來的，不能在這裡改。`); return; }
  menu(anchor, [
    { label: `往後挪到 ${localTime(addMinutes(b.startAt, later))}`, icon: 'calendar-arrow-down', hint: titleOf(ev), run: () => moveEvent(b, { startAt: addMinutes(b.startAt, later), endAt: addMinutes(b.endAt, later) }) },
    { label: `${leave} 提醒我出發`, icon: 'bell', hint: `「${titleOf(a.event)}」要提早 ${long(r.short)}離開`, run: () => { put({ reminders: leaveBell(ev.reminders, r) }, '加出發提醒'); toast(`${leave} 會提醒你出發`, { undo: true, icon: 'bell' }); } },
    { label: '改路上的時間', icon: 'route', hint: `現在算 ${long(r.need)}`, sub: roadItems(ev.travelMinutes ?? null, (travelMinutes) => { put({ travelMinutes }, '改路上的時間'); toast('改好了', { undo: true }); }) }
  ], { title: `${r.fromPlace} → ${r.toPlace}` });
}

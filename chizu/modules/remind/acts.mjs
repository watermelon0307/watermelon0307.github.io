// 提醒中心做得到的事。畫面、指令、工具都呼叫這一份，說的話也一樣。
import { store } from '../../core/store.mjs';
import { at, hm, nowISO, toISO, ymd } from '../../core/time.mjs';
import { sheet, toast } from '../../core/ui.mjs';
import { coming, isSkipped, laterAt, pause, resume, skip, unskip } from '../../core/remind.mjs';
import { byTime, dayOf, keyOf, leftText, nameOf, nextDay, nextRing, sayTime, tidyDays, tillText } from './logic.mjs';

const undo = (label, back) => store.addUndo(label, back);
export const alarms = () => store.all('alarm', { archived: false }).sort(byTime);
/** 下一次真的會響的時候（這次不要的跳過去） */
export const nextOf = (a, now = Date.now()) => nextRing(a, now, isSkipped);
/** 最快要響的那一個 → { a, date, t }｜null */
export const nextAlarm = (now = Date.now()) => alarms().map((a) => ({ a, ...nextOf(a, now) })).filter((x) => x.t).sort((x, y) => x.t - y.t)[0] || null;

/** 只響一次的，日子沒給或已經過了，就排到這個時刻的下一次 */
function settle(d) { const days = tidyDays(d.days); return { ...d, days, date: days.length ? null : d.date && +at(d.date, d.time) > Date.now() ? d.date : nextDay(d.time) }; }
export function saveAlarm(data, id) {
  const old = id ? store.peek(id) : null, d = settle({ time: old?.time || '07:00', days: old?.days || [], date: old?.date || null, on: true, ...data }), title = String(d.title ?? old?.title ?? '').trim().slice(0, 60);
  return old ? store.update(id, { ...d, title }, { label: '修改鬧鐘' }) : store.create('alarm', { ...d, title, createdAt: nowISO() }, { label: `新增 ${sayTime(d.time)}的鬧鐘` });
}
export function turn(id, on) {
  const a = store.peek(id); if (on) unskip([...[a.date].filter(Boolean), ...comingDays()].map((d) => keyOf(a, d)));
  return store.update(id, on ? { ...pick(settle(a)), on: true } : { on: false }, { label: `${on ? '打開' : '關掉'} ${sayTime(a.time)}的鬧鐘` });
}
const pick = ({ days, date }) => ({ days, date }), comingDays = () => Array.from({ length: 15 }, (_, i) => ymd(new Date(Date.now() + i * 86400000)));
/** 只有下一次不響；只響一次的就等於關掉 */
export function skipNext(a) { const n = nextOf(a); if (!n) return null; if (!a.days.length) turn(a.id, false); else skip({ key: keyOf(a, n.date), t: n.t }); return n; }
/** 設好以後說的話：還有多久、芝芝要開著 */
export const setSaid = (a) => { const n = nextOf(a); return n ? `${dayOf(n.t)}${sayTime(a.time)}會響，還有 ${leftText(n.t)}` : `${sayTime(a.time)}的鬧鐘關著`; };
export const ONLY_OPEN = '芝芝開著才會響';

// ---------- 接下來的提醒 ----------
export function skipReminder(r, all) { const list = all ? [r, ...(r.rest || [])] : [r], back = skip(list), text = list.length > 1 ? `「${r.title}」這 ${list.length} 次不提醒` : `「${r.title}」這次不提醒`; return { text, back }; }
export function delayReminder(r, t) { const back = laterAt(r, t); return { text: `「${r.title}」改到${dayOf(t)} ${hm(new Date(t))}提醒`, back }; }
export const say = ({ text, back }) => toast(text, { undo: undo(text, back), icon: 'bell' });
export const nextReminders = async (days = 7) => (await coming(days)).filter((r) => r.source !== 'remind' && r.again?.from !== 'remind');

// ---------- 先安靜 ----------
/** 安靜一段時間 → { text, back }；from 沒給就是從現在 */
export function quiet({ until, from }) { const back = pause(until, from), text = `${from ? `${dayOf(from)}起` : ''}安靜${tillText(until)}`; return { text, back }; }
export function wake() { return { text: '提醒恢復了', back: resume() }; }
export async function askQuiet() { const { Quiet } = await import('./quiet-view.mjs'); return sheet(Quiet, { title: '先安靜到什麼時候', sub: '急的、標成重要的和鬧鐘還是會響', size: 's' }).done; }
/** 改或新增一個鬧鐘 */
export async function openAlarm(id) { const { AlarmForm } = await import('./edit.mjs'); return sheet((p) => AlarmForm({ ...p, id }), { title: id ? '鬧鐘' : '新的鬧鐘', size: 's' }).done; }
export async function openExport() { const { Export } = await import('./export-view.mjs'); return sheet(Export, { title: '加進手機行事曆', sub: '時間到由手機提醒，芝芝關著也會響', size: 's' }).done; }
export const isoAt = (day, time) => toISO(at(day, time));

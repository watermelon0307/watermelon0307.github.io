// 共同待辦的規則：排序、子項、出處、重複、提醒。畫面（todo.mjs）、聊天裡的卡片（todo-card.mjs）和「轉成待辦」共用。
//   task.duty 負責的人 · task.due 期限 · task.state 'done' 做好了 · task.parent 清單的編號，或另一件待辦（＝子項）
//   data.remind 提前幾分鐘提醒 · data.repeat day|week|month · data.msg/from/chan 出處（伺服器核對過）· data.by/at 誰什麼時候做好的
import { time } from '../social/kit.mjs';

export const REMIND = [[null, '不提醒'], [0, '準時'], [10, '10 分鐘前'], [60, '1 小時前'], [1440, '前一天']];
export const REPEAT = [[null, '不重複'], ['day', '每天'], ['week', '每週'], ['month', '每月']];
export const zone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; } };
export const isDone = (x) => x.state === 'done';
export const isSub = (s, x) => !!x.parent && s.get(x.parent)?.kind === 'task';
export const subs = (s, id) => s.list('task', { parent: id });
export const tops = (s) => s.list('task').filter((x) => !isSub(s, x));
export const order = (a, b) => (a.due ?? Infinity) - (b.due ?? Infinity) || a.pos - b.pos || a.made - b.made;
export const doneAt = (x) => Date.parse(x.data.at || '') || x.changed;
/** 還沒做好的重複待辦打勾之後，下一次由伺服器排，這裡只要把新的拿回來 */
export async function tick(s, x) { const on = !isDone(x); await s.save(x.id, { state: on ? 'done' : '' }); if (x.data.repeat) s.sync(); return on; }
/** 期限的一句話 */
export const dueText = (x, now) => (x.due < now ? '過期 ' + time.span(now - x.due) : time.at(x.due));

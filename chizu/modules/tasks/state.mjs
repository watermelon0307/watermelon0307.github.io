// 行動模式做到哪裡：哪件事、從什麼時候開始、倒數剩多久。關掉再打開要接得上，所以記在設定裡，不放在畫面的狀態。
//   currentGo() → { taskId, mode, since, at, five } 或 null（那件事做完了、刪掉了就是 null）
//   startGo(id, { mode })　touch()　patchGo({…})　endGo()　paused(g) 離開超過十五分鐘
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { nowISO, toDate, addMinutes, diffMinutes } from '../../core/time.mjs';
import { isTaskOpen } from '../../core/agenda.mjs';
import { logTime } from './logic.mjs';

const KEY = 'tasks.go';
export const FIVE = 5 * 60;
export function currentGo({ peek } = {}) { const g = peek ? settings.peek(KEY, null) : settings.get(KEY, null); if (!g?.taskId) return null; const t = peek ? store.peek(g.taskId) : store.get(g.taskId); return t && !t.deletedAt && isTaskOpen(t) ? g : null; }
export const paused = (g) => !!g && diffMinutes(g.at, nowISO()) >= 15;
export const patchGo = (p) => { const g = settings.peek(KEY, null); settings.set(KEY, g ? { ...g, ...p } : p); };
// 隔了一小時以上才又有動作：中間那段不算在做，另外開始一段
export const touch = (p) => { const g = settings.peek(KEY, null); if (!g) return; const long = g.since && diffMinutes(g.at, nowISO()) > 60; if (long) closeStretch(); patchGo({ at: nowISO(), ...(long && { since: nowISO() }), ...p }); };
// 這一段真的在做的時間。人走開了、隔天才回來的不算進去：最多算到最後一次有動作之後十分鐘
function stretch(g) { if (!g?.since) return 0; const end = Math.min(Date.now(), toDate(addMinutes(g.at, 10)).getTime()); return Math.max(0, Math.round((end - toDate(g.since).getTime()) / 60000)); }
export function closeStretch() { const g = settings.peek(KEY, null), m = stretch(g); if (!g) return 0; if (m >= 1 && store.peek(g.taskId)) logTime(g.taskId, Math.min(m, 240), { startAt: g.since, note: '行動模式' }); patchGo({ since: null }); return m; }
export function startGo(taskId, { mode } = {}) { const g = settings.peek(KEY, null); if (g?.since) closeStretch(); const same = g?.taskId === taskId; settings.set(KEY, { ...(same ? g : null), taskId, mode: mode || g?.mode || 'steps', since: nowISO(), at: nowISO(), started: same ? g.started : nowISO(), ...(!same && { five: null }) }); }
export function endGo() { const m = closeStretch(); settings.set(KEY, undefined); return m; }
// 五分鐘倒數：記「幾點到」，關掉畫面也不會停；暫停時記還剩幾秒
export const fiveLeft = (g) => (!g?.five ? null : g.five.left != null ? g.five.left : Math.max(0, Math.round((toDate(g.five.endAt) - Date.now()) / 1000)));
export const startFive = (sec = FIVE) => touch({ five: { endAt: new Date(Date.now() + sec * 1000).toISOString(), total: sec, rounds: (settings.peek(KEY, null)?.five?.rounds || 0) + 1 } });
export const pauseFive = () => { const g = settings.peek(KEY, null); if (g?.five) touch({ five: { ...g.five, left: fiveLeft(g) } }); };
export const resumeFive = () => { const g = settings.peek(KEY, null); if (g?.five?.left != null) touch({ five: { ...g.five, endAt: new Date(Date.now() + g.five.left * 1000).toISOString(), left: null } }); };
export const careOf = () => ({ on: false, minutes: 30, ...settings.get('tasks.care', null) });

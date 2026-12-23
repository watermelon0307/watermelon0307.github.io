// 芝芝用說的操作專注。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { go, route } from '../../core/router.mjs';
import { minutesOn } from '../../core/agenda.mjs';
import { fmtDuration } from '../../core/time.mjs';
import { run as now, prefs, pause, resume, finish, complete, elapsed, leftOf, nameOf, resting, patch } from './engine.mjs';
import { begin } from './pick.mjs';

const active = () => { const r = now.peek(); if (!r) throw new Error('現在沒有在計時。'); return r; };
async function findTask(q) { if (!q) return null; const byId = store.peek(q); if (byId?.kind === 'task' && !byId.deletedAt) return byId; const { lookup } = await import('../tasks/tools.mjs'), l = lookup(q); return l.find((t) => titleOf(t) === q) || l[0] || null; }
const state = (r = now.peek()) => { if (!r) return '現在沒有在計時'; const l = leftOf(r), left = l == null ? `已經 ${fmtDuration(Math.floor(elapsed(r) / 60))}` : `還有 ${fmtDuration(Math.max(1, Math.ceil(l / 60)))}`; return r.phase === 'ask' ? `「${nameOf(r)}」這一段時間到了` : r.phase === 'ready' ? '休息完了，等你開始下一輪' : `${resting(r) ? '休息中' : `正在做「${nameOf(r)}」`}${r.pausedAt ? '（暫停）' : ''}，${left}`; };
export const run = {
  async start_focus({ minutes, task, taskId, title = '', mode, noise }) {
    const cur = now.peek(); if (cur?.phase === 'focus' && cur.mode !== 'track') throw new Error(`「${nameOf(cur)}」還在計時。要先結束，還是等它做完？`); const t = await findTask(taskId || task); if ((taskId || task) && !t) title ||= task;
    begin({ mode: mode === 'countup' ? 'up' : mode === 'five' || (!mode && minutes && minutes <= 5) ? 'five' : 'pomo', minutes: minutes || undefined, taskId: t?.id, title: t ? '' : title }); if (noise) { const { playNoise } = await import('../noise/player.mjs'); await playNoise(noise).then(() => patch({ noise: true }), () => {}); } if (route.peek().id !== 'focus') go('#/focus');
    const r = now.peek(); return { message: `開始了${r.minutes ? `，${fmtDuration(r.minutes)}` : ''}${nameOf(r) === '專注' ? '' : `：${nameOf(r)}`}。`, data: { minutes: r.minutes, taskId: r.taskId }, open: '#/focus' };
  },
  stop_focus({ note = '', done }) { const r = active(), name = nameOf(r), f = r.phase === 'focus' ? finish() : { minutes: r.got || 0 }; if (now.peek()) complete({ note, done }); return { message: f.minutes ? `「${name}」記下 ${fmtDuration(f.minutes)}${done && r.taskId ? '，待辦也勾掉了' : ''}。` : r.phase === 'focus' ? '不到一分鐘，沒有記下來。' : '計時結束了。', data: { minutes: f.minutes }, ids: f.session ? [f.session.id] : [] }; },
  pause_focus({ resume: on }) { const r = active(); if (r.phase === 'ask' || r.phase === 'ready') throw new Error('這一段已經結束了，沒有在倒數。'); if (on) resume(); else pause(); return { message: on ? '繼續計時。' : '暫停了，說「繼續」就會接著算。', undo: () => (on ? pause() : resume()) }; },
  focus_status() { const r = now.peek(), m = minutesOn(); return { message: `${state(r)}。今天${m ? `記下 ${fmtDuration(m)}` : '還沒有紀錄'}。`, data: { active: !!r, phase: r?.phase || null, title: r ? nameOf(r) : '', secondsLeft: r ? Math.round(leftOf(r) ?? 0) : 0, minutesToday: m } }; }
};
export const preview = (name) => (now.peek() ? `${state()}。會停下來並記下時間。` : '現在沒有在計時。');

const HAN = { 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 }, num = (s) => (/^\d+$/.test(s) ? +s : s.length === 1 ? HAN[s] : /^十.$/.test(s) ? 10 + HAN[s[1]] : /^.十$/.test(s) ? HAN[s[0]] * 10 : /^.十.$/.test(s) ? HAN[s[0]] * 10 + HAN[s[2]] : 0);
export const minutesIn = (t) => { const h = /(\d+|[一二兩三四五六七八九十]+|半)\s*(?:個)?(半)?\s*(?:小時|鐘頭)(半)?/.exec(t), m = /(\d+|[一二兩三四五六七八九十]+)\s*分/.exec(t.replace(h?.[0] || '', '')); const a = h ? (h[1] === '半' ? 30 : num(h[1]) * 60 + (h[2] || h[3] ? 30 : 0)) : 0, b = m ? num(m[1]) : 0; return a + b || undefined; };
export const match = {
  start_focus(text) {
    if (/(停止|結束|暫停|取消|多久|剩|紀錄|記錄|統計|昨天|明天|後天|每天)/.test(text)) return null; const five = /(先做|只做)\s*(五|5)\s*分鐘/.test(text), ask = /(開始|開|來|進入|幫我|陪我|我要|想).{0,6}(專注|番茄鐘|番茄|專心|自習|讀書計時|倒數計時)|^(專注|番茄鐘|專心)/.test(text); if (!five && !ask) return null; const minutes = minutesIn(text), up = /正計時|不倒數/.test(text);
    const title = (/(?:專注|番茄鐘?|專心|自習|先做五分鐘|先做5分鐘)[^，,：:]*?[，,：:]\s*(.+)$/.exec(text)?.[1] || /(?:做|寫|讀|看|處理|整理|準備)(.{2,20}?)(?:\s*\d+\s*分鐘?.*)?$/.exec(text.replace(/先做\s*(五|5)\s*分鐘/, ''))?.[0] || '').replace(/[，,。]?\s*(\d+|[一二兩三四五六七八九十半]+)\s*(個)?\s*(分鐘|分|小時).*$/, '').trim();
    return { args: { ...(five ? { mode: 'five' } : up ? { mode: 'countup' } : {}), ...(minutes && !five && !up && { minutes }), ...(title && { task: title }) }, score: 0.88 };
  },
  stop_focus: (text) => (/(結束|停止|停掉|不做了|做完了).{0,4}(專注|番茄鐘|番茄|計時)|(專注|番茄鐘|計時).{0,3}(結束|停止|到這裡)/.test(text) ? { args: {}, score: now.peek() ? 0.9 : 0.6 } : null),
  pause_focus: (text) => (!now.peek() ? null : /(暫停|等我一下|先停一下)/.test(text) && !/(流程|音樂|播放|習慣)/.test(text) ? { args: {}, score: 0.82 } : /^(繼續(計時|專注|倒數)?|接著(計時|做))$/.test(text.trim()) ? { args: { resume: true }, score: 0.84 } : null),
  focus_status: (text) => (/(還剩|剩下?|還有)(多久|幾分鐘)/.test(text) && now.peek() ? { args: {}, score: 0.86 } : /今天(專注|讀書)(了)?(多久|幾分鐘|多少)/.test(text) ? { args: {}, score: 0.86 } : null)
};

// 談到時間了響一聲。聲音要先在按鈕按下時準備好，手機才放得出來。
import { settings } from '../../core/settings.mjs';
import { currentOf, leftOf, lengthOf } from './logic.mjs';

let ctx = null, timer = 0; const rung = new Set();
export function warm() { try { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); ctx.resume?.().catch(() => {}); } catch { /* 沒有聲音也能開會 */ } }
function ding() {
  navigator.vibrate?.(120); if (!ctx || ctx.state !== 'running') return; const t = ctx.currentTime;
  [[740, 0], [988, 0.22]].forEach(([f, at]) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; o.connect(g); g.connect(ctx.destination); g.gain.setValueAtTime(0.0001, t + at); g.gain.linearRampToValueAtTime(0.14, t + at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.9); o.start(t + at); o.stop(t + at + 1); });
}
/** 等到這一項的時間用完。一項只響一次，加了時間就重新等。away：人在別頁時多說一句 */
export function waitBell(m, away) {
  clearTimeout(timer); const cur = m && currentOf(m); if (!cur || !m.clock?.since) return; const left = leftOf(m, cur, Date.now()), key = `${m.id} ${cur.id} ${lengthOf(cur)}`; if (left <= -3000 || rung.has(key)) return;
  timer = setTimeout(() => { rung.add(key); if (settings.peek('meeting.ding', true)) ding(); away?.(cur); }, Math.max(0, Math.min(left, 2 ** 31 - 1)));
}
export const quietBell = () => clearTimeout(timer);

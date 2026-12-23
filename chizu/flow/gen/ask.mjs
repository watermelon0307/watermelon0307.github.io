// 還不確定的地方變成問題，附上選項；使用者回答之後套回觸發器或步驟。
//   問題＝{ id, text, options:[{ label, value, best }], input?:'time'|'email'|'place'|'text' }；input 代表選項以外也可以自己填
import { setTime } from './when.mjs';
import { spanText } from './words.mjs';

const TIMES = { wake: ['06:30', '07:00', '07:30'], morning: ['07:00', '08:00', '09:00'], noon: ['12:00', '12:30', '13:00'], afternoon: ['14:00', '15:00', '16:00'], dusk: ['17:30', '18:00', '18:30'], evening: ['20:00', '21:00', '22:00'], bed: ['22:00', '22:30', '23:00'], night: ['00:00', '01:00', '02:00'], '': ['07:00', '12:00', '18:00', '21:00'] };
const BEST = { wake: '07:00', morning: '07:00', noon: '12:00', afternoon: '15:00', dusk: '18:00', evening: '21:00', bed: '22:30', night: '00:00', '': '21:00' };
const WEEK = ['', '週一', '週二', '週三', '週四', '週五', '週六', '週日'];
const part12 = (t) => { const [h, m] = t.split(':').map(Number); return `${h < 5 ? '凌晨' : h < 12 ? '早上' : h < 13 ? '中午' : h < 18 ? '下午' : '晚上'} ${h % 12 || 12}:${String(m).padStart(2, '0')}`; };
const options = (list, best) => list.map((o) => ({ ...o, ...(o.value === best && { best: true }) }));
const monthDay = (d) => (d === -1 ? '每月最後一天' : `每月 ${d} 日`);

/** when.mjs 的 ask → 問題 */
export function askWhen(ask, said, { nightly = false } = {}) {
  if (!ask) return null; const quoted = said ? `「${said}」` : '';
  if (ask.kind === 'half') return { id: 'time', text: `${quoted}是早上還是晚上？`, options: options(ask.times.map((t) => ({ label: part12(t), value: t })), ask.times[0]) };
  if (ask.kind === 'time') {
    // 備份、快照這種夜裡跑比較不打擾的，建議晚一點
    const late = nightly && ['', 'evening', 'bed', 'night'].includes(ask.part || ''), list = late ? ['21:00', '22:00', '23:00'] : TIMES[ask.part || ''], best = late ? '23:00' : BEST[ask.part || ''];
    return { id: 'time', text: `${quoted || '這件事'}要在幾點${ask.once ? '提醒' : '開始'}？`, input: 'time', options: options(list.map((t) => ({ label: t, value: t })), best) };
  }
  if (ask.kind === 'day') {
    const time = ask.time, at = (d, t) => ({ label: `${ask.unit === 'week' ? WEEK[d] : monthDay(d)}${time ? '' : ' ' + t}`, value: `${d}@${time || t}` });
    const list = ask.unit === 'week' ? [at(5, '17:00'), at(7, '20:00'), at(1, '09:00')] : [at(1, '09:00'), at(15, '09:00'), at(-1, '20:00')]; return { id: 'day', text: `${quoted}要在哪一天？`, options: options(list, list[ask.unit === 'week' ? 0 : 2].value) };
  }
  if (ask.kind === 'before') { const list = ask.of === 'task' ? [0, 1440, 4320, 10080] : [5, 10, 15, 30], best = ask.of === 'task' ? 1440 : 10; return { id: 'before', text: ask.of === 'task' ? '要在到期前多久提醒？' : '要在開始前多久？', options: options(list.map((m) => ({ label: m ? `${spanText(m)}前` : '到期當天', value: String(m) })), String(best)) }; }
  if (ask.kind === 'repeat') return { id: 'repeat', text: `每天 ${ask.time} 都要嗎？`, options: options([{ label: '每天', value: 'daily' }, { label: '平日', value: 'weekday' }, { label: '只有一次', value: 'once' }], 'daily') };
  return null;
}
const pad = (n) => String(n).padStart(2, '0');
// 「只有一次」：下一個還沒過的那個時刻
function nextAt(time, now) { const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2}).*?([+-]\d{2}:?\d{2}|Z)?$/.exec(now), d = new Date(Date.UTC(+m[1], m[2] - 1, +m[3] + (time <= m[4] ? 1 : 0))); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${time}:00${m[5] || ''}`; }
/** 把答案（或建議值）套進觸發器 */
export function answerWhen(trigger, ask, value, ctx) {
  if (!ask || value == null) return trigger; const v = String(value);
  if (ask.kind === 'half' || ask.kind === 'time') return /^\d{1,2}:\d{2}$/.test(v) ? setTime(trigger, v.padStart(5, '0')) : trigger;
  if (ask.kind === 'day') { const [d, time] = v.split('@'), day = Number(d); if (!Number.isInteger(day)) return trigger; const t = ask.unit === 'week' ? { ...trigger, days: [Math.min(7, Math.max(1, day))] } : { ...trigger, monthDay: day }; return time ? setTime(t, time) : t; }
  if (ask.kind === 'before') return { ...trigger, beforeMinutes: Math.max(0, Number(v) || 0) };
  if (ask.kind === 'repeat') return v === 'once' ? { type: 'once', at: nextAt(ask.time, ctx.now) } : v === 'weekday' ? { type: 'repeat', every: 'week', days: [1, 2, 3, 4, 5], time: ask.time } : trigger;
  return trigger;
}
export const bestOf = (q) => (q.options.find((o) => o.best) || q.options[0])?.value ?? null;

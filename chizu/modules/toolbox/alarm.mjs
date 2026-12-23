// 倒數計時的鬧鐘：離開那一頁也會響。結束時間存著，重新整理之後接著數。
import { settings } from '../../core/settings.mjs';
let t = 0;
const KEY = 'toolbox.timer';
export function stopTimer() { clearTimeout(t); t = 0; }
export function startTimer(ms, total = ms) { settings.set(KEY, { ms: total, endAt: Date.now() + ms }); arm(); }
/** 開機時接著數；關著的時候就到了，只輕輕說一聲 */
export function arm() {
  stopTimer(); const now = settings.peek(KEY); if (!now?.endAt) return; const left = now.endAt - Date.now();
  if (left < -60000) return settings.set(KEY, { ms: now.ms });
  t = setTimeout(ring, Math.max(0, Math.min(left, 2 ** 31 - 1)));
}
async function ring() {
  const [{ toast }, { play }, { show }, { go, route }] = await Promise.all([import('../../core/ui.mjs'), import('../../core/sound.mjs'), import('../../core/notify.mjs'), import('../../core/router.mjs')]), total = settings.peek(KEY)?.ms || 0, m = Math.round(total / 60000), name = total < 60000 ? `${Math.round(total / 1000)} 秒` : `${m} 分鐘`;
  for (let i = 0; i < 3; i++) setTimeout(() => play('done', { force: true }), i * 900); navigator.vibrate?.([200, 120, 200]); show({ title: '時間到', body: `${name}的倒數結束了`, tag: 'chizu-timer', url: '#/toolbox/timer' });
  const here = route.peek().id === 'toolbox' && route.peek().path[0] === 'timer'; if (!here) { settings.set(KEY, { ms: total }); toast(`時間到，${name}`, { icon: 'timer', ms: 12000, action: { label: '再來一次', run: () => { startTimer(total); go('#/toolbox/timer'); } } }); }
}

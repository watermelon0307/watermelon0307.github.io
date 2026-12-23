// 開機後才接上的事：提醒來源、鬧鐘聲、別人傳來的投票連結、自動同步。任何一件壞掉都不影響其他。
import { effect } from '../../core/lib.mjs';
import { addReminders, alerts } from '../../core/remind.mjs';
import { route } from '../../core/router.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';

export function boot() {
  addReminders('calendar', async (range) => (await import('./extras/remind.mjs')).eventReminders(range));
  const heard = new Set(alerts.peek().map((a) => a.key));
  effect(() => { for (const a of alerts.value) if (!heard.has(a.key)) { heard.add(a.key); if (a.source === 'calendar' && (a.channel === 'alarm' || a.channel === 'voice')) import('./extras/alarm.mjs').then((m) => m.sound(a)); } });
  effect(() => { const r = route.value; if (r?.id === 'calendar' && (r.query?.vote || r.query?.reply || r.query?.add)) setTimeout(() => import('./extras/vote.mjs').then((m) => m.arrive(r.query)), 300); });
  const pull = () => { if (navigator.onLine !== false && !document.hidden && settings.peek('cal.autoSync', true)) import('./sync/run.mjs').then((m) => m.syncDue()).catch((e) => console.warn('日曆同步沒有完成', e)); };
  // 旅行模式到了日子自己切；用公式算日期的，基準改了就跟著改
  const turn = () => { if (settings.peek('cal.travel', {}).away) import('./extras/travel.mjs').then((m) => m.checkTravel()); };
  let later; const recount = () => { clearTimeout(later); later = setTimeout(() => { if (store.where('event', (e) => e.props?.formula).length) import('./extras/formula.mjs').then((m) => m.refreshFormulas()); }, 1500); };
  recount(); store.on((e) => { if (e.type !== 'change' || e.changes?.some((c) => ['event', 'project'].includes((c.after || c.before)?.kind))) recount(); }); setTimeout(turn, 4000); setInterval(turn, 15 * 60000);
  setTimeout(pull, 8000); setInterval(pull, 15 * 60000); addEventListener('online', () => setTimeout(pull, 3000));
}

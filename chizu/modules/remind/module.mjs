import { defineModule } from '../../core/registry.mjs';
import { effect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { addReminders, alerts, later } from '../../core/remind.mjs';
import { go } from '../../core/router.mjs';

// 沒有在安靜就不用下載那顆小膠囊
const calm = new Promise((ok) => { const off = effect(() => { if (settings.get('remind.pause')) { ok(); setTimeout(() => off(), 0); } }); });
export default defineModule({
  id: 'remind', name: '提醒中心', en: 'Reminders', icon: 'bell', tint: 'cheese', group: 'core', order: 4.5, base: import.meta.url, alias: ['alarm', 'alarms', 'clock', 'reminders', 'reminder'], desc: '鬧鐘，還有接下來會提醒你的每一件事', keywords: '鬧鐘 提醒 鬧鈴 叫我起床 安靜 勿擾 暫停提醒 通知',
  // days 空的＝只響一次，date 是哪一天；有 days 就每週照著響
  kinds: [{ kind: 'alarm', name: '鬧鐘', icon: 'alarm-clock', color: 'cheese', route: (o) => '#/remind/' + o.id, text: (o) => `${o.title || '鬧鐘'} ${o.time}`, sub: (o) => o.time, defaults: { time: '07:00', days: [], date: null, on: true, sound: 'bell', snooze: 10 } }],
  tools: () => import('./late.mjs').then((m) => m.tools),
  commands: [
    { id: 'remind.new', title: '新增鬧鐘', icon: 'alarm-clock', keywords: '鬧鐘 叫我起床 鬧鈴', run: () => go('#/remind?new=1') },
    { id: 'remind.quiet', title: '先不要提醒我', icon: 'bell-off', keywords: '安靜 勿擾 暫停提醒 休息', run: () => import('./acts.mjs').then((m) => m.askQuiet()) }
  ],
  widgets: [
    { id: 'remind.alarm', title: '下一個鬧鐘', desc: '幾點響，還有多久', icon: 'alarm-clock', sizes: ['s', 'm'], load: () => import('./widgets.mjs').then((m) => m.NextAlarm) },
    { id: 'remind.next', title: '接下來的提醒', desc: '接著會提醒你的三件事', icon: 'bell', sizes: ['m'], load: () => import('./widgets.mjs').then((m) => m.NextThree) }
  ],
  slots: { status: { load: () => calm.then(() => import('./status.mjs')), order: 7 } },
  samples({ create, day }) {
    // 範例的鬧鐘都關著，不要真的在早上響起來
    create('alarm', { title: '起床', time: '07:00', days: [1, 2, 3, 4, 5], on: false }); create('alarm', { title: '趕高鐵', time: '05:40', date: day(3), sound: 'beep', on: false });
  },
  onBoot() {
    addReminders('remind', async (range) => { const list = store.all('alarm', { archived: false }).filter((a) => a.on !== false); return list.length ? (await import('./logic.mjs')).alarmReminders(list, range, later) : []; });
    // 時間到才下載響鈴的程式；晚了一刻鐘以上（芝芝那時關著）只留提醒卡，不要一打開就大響
    const heard = new Set(), mine = (a) => a.channel === 'alarm' && (a.source === 'remind' || a.again?.from === 'remind');
    effect(() => { for (const a of alerts.value) if (!heard.has(a.key)) { heard.add(a.key); if (mine(a) && Date.now() - a.t < 15 * 60000) { a.full = true; import('./ring.mjs').then((m) => m.sound(a)).catch(() => { a.full = false; alerts.value = [...alerts.peek()]; }); } } });
  }
});

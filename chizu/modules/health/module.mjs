import { defineModule } from '../../core/registry.mjs';
import { addReminders } from '../../core/remind.mjs';
import { go } from '../../core/router.mjs';

const widget = (id, title, desc, icon, sizes, name) => ({ id: 'health.' + id, title, desc, icon, sizes, load: () => import('./widgets.mjs').then((m) => m[name]) });

export default defineModule({
  id: 'health', name: '健康', en: 'Health', icon: 'heartbeat', tint: 'strawberry', group: 'life', order: 2, base: import.meta.url, desc: '喝水、睡眠、經期、就診，只存在這台裝置', keywords: '喝水 睡眠 經期 就診 起司健康',
  commands: [
    { id: 'health.water', title: '喝了一杯水', icon: 'glass-water', keywords: '喝水 紀錄 water', run: async () => { const [d, { toast }] = await Promise.all([import('./data.mjs'), import('../../core/ui.mjs')]); const o = d.addWater(); toast(`記下 ${o.value} ml`, { undo: true, icon: 'glass-water' }); } },
    { id: 'health.sleep', title: '記昨晚的睡眠', icon: 'moon', keywords: '睡覺 起床 sleep', run: () => go('#/health?log=sleep') },
    { id: 'health.visit', title: '準備看診', icon: 'stethoscope', keywords: '回診 看醫生 就診', run: () => go('#/health/visits') }
  ],
  tools: () => import('./late.mjs').then((m) => m.tools),
  widgets: [widget('water', '今天的水', '一碰加一杯', 'glass-water', ['s', 'm'], 'Water'), widget('sleep', '昨晚睡眠', '睡多久、這週幾點睡', 'moon', ['s', 'm'], 'Sleep'), widget('visit', '下次回診', '哪一天、還想問什麼', 'stethoscope', ['s'], 'Visit')],
  settings: [{ id: 'health', title: '健康', icon: 'heart-pulse', order: 42, load: () => import('./settings.mjs') }],
  templates: [{ id: 'health.visit', title: '就診', desc: '看診的時間、要帶的東西、想問的問題', icon: 'stethoscope', kind: 'event', group: '生活', vars: [{ id: 'name', label: '診所或科別', type: 'text', default: '看診' }, { id: 'date', label: '哪一天', type: 'date' }, { id: 'time', label: '幾點', type: 'text', default: '10:00' }, { id: 'place', label: '地點', type: 'text' }, { id: 'ask', label: '想問的問題（一行一個）', type: 'text' }], make: (v) => visitEvent(v) }],
  onBoot() { addReminders('health', async (range) => (await import('./remind.mjs')).list(range)); }
});
// 就診的日程模板：提醒前一天與一小時前，清單是出門前要帶的東西
function visitEvent({ name = '看診', date, time = '10:00', place = '', ask = '' } = {}) {
  const p2 = (n) => String(n).padStart(2, '0'), t = /^\d{1,2}:\d{2}$/.test(time) ? time : '10:00', d = new Date(`${date || new Date(Date.now() + 86400000).toLocaleDateString('sv')}T${t.padStart(5, '0')}:00`), iso = (x) => { const o = -x.getTimezoneOffset(), a = Math.abs(o); return `${x.getFullYear()}-${p2(x.getMonth() + 1)}-${p2(x.getDate())}T${p2(x.getHours())}:${p2(x.getMinutes())}:00${o < 0 ? '-' : '+'}${p2(Math.floor(a / 60))}:${p2(a % 60)}`; };
  return { title: name || '看診', startAt: iso(d), endAt: iso(new Date(+d + 3600000)), allDay: false, category: 'life', location: place, description: ask ? '想問醫生：\n' + ask : '', reminders: [{ offsetMinutes: 1440, channel: 'notification' }, { offsetMinutes: 60, channel: 'notification' }], checklist: ['健保卡', '正在吃的藥或藥袋', '以前的檢查報告'].map((title) => ({ title, completed: false })) };
}

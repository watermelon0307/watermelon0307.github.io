import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { today } from '../../core/time.mjs';
import { addReminders } from '../../core/remind.mjs';
import { loadCSS } from '../../core/ui/hooks.mjs';
import { healthTools, healthReminders } from './tools.mjs';

// 面板會從別的頁面打開，樣式要自己帶
const css = () => loadCSS(new URL('./style.css', import.meta.url).href), log = (type, date) => Promise.all([import('./forms.mjs'), css()]).then(([m]) => m.openLog({ type, date })), W = (id, title, desc, icon, sizes, more) => ({ id: 'health.' + id, title, desc, icon, sizes, ...more, load: () => import('./widgets.mjs').then((m) => m[id]) });
export default defineModule({
  id: 'health', name: '健康管理', short: '健康', en: 'Health', icon: 'heartbeat', tint: 'strawberry', group: 'life', order: 2, base: import.meta.url, desc: '飲水、睡眠、心情、用藥、看診', keywords: '喝水 睡眠 經期 就診 體重 血壓 吃藥 心情',
  // private：AI、搜尋都不碰；要不要給 AI 看在「隱私與安全」決定
  kinds: [
    { kind: 'health', name: '健康紀錄', icon: 'heart-pulse', color: 'strawberry', private: true, noSearch: true, linkable: false, route: (o) => (o.type === 'visit' ? '#/health/visits' : !o.date || o.date >= today() ? '#/health' : '#/health/' + o.date), when: (o) => o.date, defaults: { type: 'water', date: null, value: null, note: '' } },
    { kind: 'med', name: '用藥', icon: 'pill', color: 'strawberry', private: true, noSearch: true, linkable: false, route: () => '#/health', defaults: { dose: '', times: ['08:00'], days: null, start: null, end: null, note: '', paused: false, logs: {} } },
    { kind: 'cycle', name: '經期', icon: 'flower-2', color: 'strawberry', private: true, noSearch: true, linkable: false, route: () => '#/health', defaults: { start: null, end: null } }
  ],
  tools: healthTools,
  acts: () => [{ label: '這七天怎麼樣', icon: 'heart-pulse', tool: 'read_health', args: { days: 7 } }, { label: '最近睡得怎樣', icon: 'moon', tool: 'read_health', args: { type: 'sleep', days: 14 } }, { label: '藥有沒有吃', icon: 'pill', tool: 'read_health', args: { type: 'med', days: 7 } }],
  quick: [{ id: 'health', title: '健康紀錄', act: '記健康', icon: 'heart-pulse', tint: 'strawberry', order: 7, tool: 'log_health', verb: '記下來', hint: '喝了兩杯水、體重 52.3、昨晚 12 點睡到 7 點', args: async (text) => { const r = (await import('./read.mjs')).read(text); if (!r) return { text }; const { ml, q, ...a } = r; return { ...a, ...(ml && { value: ml }), ...(q && { quality: q }) }; }, run: ({ date } = {}) => log('', date) }],
  commands: [
    { id: 'health.log', title: '記健康', icon: 'heart-pulse', keywords: '喝水 睡眠 心情 體重 血壓', run: () => log('') },
    { id: 'health.water', title: '喝一杯水', icon: 'glass-water', keywords: '飲水 喝水', run: async () => { const [H, { toast }] = await Promise.all([import('./data.mjs'), import('../../core/ui.mjs')]), o = H.drink(H.cup()); toast(`今天喝了 ${o.value.toLocaleString('en-US')} ml`, { undo: true, icon: 'glass-water' }); } },
    { id: 'health.med', title: '加用藥', icon: 'pill', keywords: '吃藥 保健品 提醒', run: () => go('#/health?med=') },
    { id: 'health.visit', title: '加看診', icon: 'stethoscope', keywords: '看醫生 回診 健檢', run: () => go('#/health?visit=') }
  ],
  widgets: [W('day', '健康紀錄', '飲水、睡眠、用藥，看一眼就記', 'heart-pulse', ['s', 'm', 'l'], { full: true }), W('mood', '今日心情', '現在是什麼天氣', 'cloud-sun', ['s', 'm'], { tint: 'cheese' }), W('water', '飲水', '一排杯子，點一下就是一杯', 'glass-water', ['s', 'm'], { tint: 'sea' }), W('sleep', '睡眠', '昨晚幾點睡、幾點起', 'moon', ['s', 'm'], { tint: 'taro', full: true }), W('med', '用藥', '今天要吃的，吃了就打勾', 'pill', ['s', 'm'], { tint: 'strawberry' }), W('cycle', '經期', '這一輪走到第幾天', 'flower-2', ['s', 'm'], { tint: 'strawberry' })],
  settings: [{ id: 'health', title: '健康提醒', icon: 'heart-pulse', order: 40, cat: 'alerts', words: '吃藥 喝水 睡覺 看診 心情', load: () => import('./settings.mjs') }],
  samples({ create, day }) {
    [[-6, 1500, '00:10', '07:20', 2, 3], [-5, 2000, '23:40', '07:10', 3, 4], [-4, 1750, '23:50', '07:00', 2, 4], [-3, 1250, '01:20', '07:30', 1, 2], [-2, 2000, '23:30', '07:30', 3, 5], [-1, 2250, '23:20', '07:00', 3, 4], [0, 750, null]].forEach(([n, ml, start, end, q, mood]) => { create('health', { type: 'water', date: day(n), value: ml }); if (start) { const m = (t) => +t.slice(0, 2) * 60 + +t.slice(3); create('health', { type: 'sleep', date: day(n), start, end, q, value: (m(end) - m(start) + 1440) % 1440 }); create('health', { type: 'mood', date: day(n), time: '21:00', value: mood }); } });
    create('med', { title: '維他命 D', dose: '1 顆，飯後', times: ['08:00'], start: day(-6), logs: { [day(-2)]: { '08:00': '08:12' }, [day(-1)]: { '08:00': '08:05' } } });
  },
  onBoot() { addReminders('health', healthReminders); }
});

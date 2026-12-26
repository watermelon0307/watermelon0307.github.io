// 十種養成方式。挑一種，表單就先填好那種的欄位。
import { html } from '../../core/lib.mjs';
import { today } from '../../core/time.mjs';
import { sheet, Icon } from '../../core/ui.mjs';

export const MODES = [
  { id: 'daily', name: '每日習慣', icon: 'calendar-check', desc: '每天閱讀、寫日記', first: { schedule: { type: 'daily' } } }, { id: 'weekly', name: '每週習慣', icon: 'calendar-days', desc: '每週固定幾天整理房間', first: { schedule: { type: 'weekdays', days: [6] } } },
  { id: 'flex', name: '彈性習慣', icon: 'shuffle', desc: '一週任意完成三次', first: { schedule: { type: 'weekly', times: 3 } } }, { id: 'every', name: '間隔習慣', icon: 'repeat', desc: '每隔幾天照顧植物', first: { schedule: { type: 'every', n: 3 } } },
  { id: 'plan', name: '階段習慣', icon: 'flag-triangle-right', desc: '7 天、21 天、30 天計畫', first: () => ({ plan: { days: 21, start: today() } }) }, { id: 'stack', name: '疊加習慣', icon: 'layers', desc: '起床後喝水、早餐後背單字', first: { open: 'after' } },
  { id: 'tiny', name: '微習慣', icon: 'feather', desc: '只讀一頁也算完成', first: { open: 'tiny' } }, { id: 'rest', name: '休息模式', icon: 'moon', desc: '生病、旅行、考試期間暫停', run: () => import('./rest.mjs').then((m) => m.openRest()) },
  { id: 'quit', name: '戒除習慣', icon: 'shield', desc: '少拖延、睡前不滑手機', first: { quit: true } }, { id: 'draw', name: '隨機任務', icon: 'dice-5', desc: '每天抽一個生活小任務', run: () => import('../../core/router.mjs').then((m) => m.go('#/habits')) }
];
export const openModes = () => sheet(({ close }) => html`<div class="hi-modes">${MODES.map((m) => html`<button type="button" key=${m.id} onClick=${async () => { close(); if (m.run) return m.run(); const { create } = await import('./edit.mjs'); create(typeof m.first === 'function' ? m.first() : m.first); }}><span class="hi-ic"><${Icon} n=${m.icon} /></span><span><b>${m.name}</b><small>${m.desc}</small></span></button>`)}</div>`, { title: '養成方式', size: 'm', center: true });

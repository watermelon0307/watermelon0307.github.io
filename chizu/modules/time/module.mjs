import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

export default defineModule({
  id: 'time', name: '時間帳本', en: 'Time', icon: 'clock-clockwise', tint: 'matcha', group: 'tool', order: 13, base: import.meta.url, desc: '時間花在哪裡、工時與報告', keywords: '工時 時間分析 週報 計時 補記 工時單 時間軸 timesheet',
  commands: [
    { id: 'time.start', title: '開始計時', icon: 'play', keywords: '手動計時 工時 記時間', run: () => go('#/time') }, { id: 'time.add', title: '補記一段時間', icon: 'clock-counter-clockwise', keywords: '補登 工時 時間', run: () => import('./entry.mjs').then((m) => m.openEntry(null)) },
    { id: 'time.report', title: '這週的時間花在哪', icon: 'chart-bar', keywords: '週報 月報 時間分析 統計', run: () => go('#/time/report') }, { id: 'time.sheet', title: '工時單', icon: 'receipt', keywords: '匯出 請款 時薪 excel', run: () => import('./export.mjs').then((m) => m.openSheet({})) }
  ],
  tools: () => import('./late.mjs').then((m) => m.tools),
  widgets: [{ id: 'time.today', title: '今天的時間', desc: '記下多久、花在哪一類', icon: 'clock-clockwise', sizes: ['s', 'm'], load: () => import('./widgets.mjs').then((m) => m.Today) }]
});

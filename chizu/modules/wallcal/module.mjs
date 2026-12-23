import { defineModule } from '../../core/registry.mjs';
import { go, link } from '../../core/router.mjs';

export default defineModule({
  id: 'wallcal', name: '日曆牆', en: 'Wall calendar', icon: 'gallery-vertical', tint: 'sea', group: 'small', order: 19, base: import.meta.url, desc: '一整季攤開來看，可以投影和列印', keywords: '年曆 全年 月牆 投影 輪班 圖層',
  tools: () => import('./late.mjs').then((m) => m.tools),
  commands: [{ id: 'wallcal.open', title: '打開日曆牆', icon: 'gallery-vertical', keywords: '投影 年曆', run: () => go('#/wallcal') }, { id: 'wallcal.shifts', title: '輪班表', icon: 'users', keywords: '排班 早班 晚班', run: () => go(link('calendar', [], { v: 'shifts' })) }]
});

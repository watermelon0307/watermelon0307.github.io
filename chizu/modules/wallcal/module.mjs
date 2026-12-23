import { defineModule } from '../../core/registry.mjs';
import { go, link } from '../../core/router.mjs';

const s = (description, more) => ({ type: 'string', description, ...more });
const run = (name) => (args) => import('./tools.mjs').then((m) => m[name](args));
export default defineModule({
  id: 'wallcal', name: '日曆牆', en: 'Wall calendar', icon: 'gallery-vertical', tint: 'sea', group: 'small', order: 19, base: import.meta.url, desc: '一整季攤開來看，可以投影和列印', keywords: '年曆 全年 月牆 投影 輪班 圖層',
  tools: [
    { name: 'show_calendar', title: '打開日曆', icon: 'calendar-days', perm: 'read', keywords: '看日曆 換檢視 週檢視 月檢視 年檢視 甘特 課程表 輪班表', desc: '把畫面換到日曆的某一天、某一種檢視。',
      params: { type: 'object', properties: { date: s('看哪一天（YYYY-MM-DD），不寫就是今天'), view: s('檢視', { enum: ['day', 'three', 'week', 'month', 'year', 'timeline', 'list', 'gantt', 'heat', 'classes', 'shifts', 'wall'] }) } }, run: run('show'), match: (t) => import('./tools.mjs').then((m) => m.matchShow(t)) },
    { name: 'set_calendar_layer', title: '開關日曆圖層', icon: 'layers-2', perm: 'update', keywords: '顯示 隱藏 農曆 節日 待辦 習慣 生日', desc: '日曆上要不要顯示農曆、節日、待辦、習慣、生日，或某一個行事曆。',
      params: { type: 'object', required: ['layer', 'on'], properties: { layer: s('lunar 農曆、festivals 節日、tasks 待辦、habits 習慣、birthdays 生日與紀念日，或行事曆的名稱'), on: { type: 'boolean', description: '要不要顯示' } } }, brief: (a) => `${a.on ? '顯示' : '隱藏'}圖層：${a.layer}`, run: run('layer') },
    { name: 'set_shift', title: '排班', icon: 'users', perm: 'update', keywords: '輪班 早班 晚班 夜班 休假 排班', desc: '在輪班表上排班。給 pattern 就照順序一直輪下去，例如早早晚晚休休。',
      params: { type: 'object', required: ['from'], properties: { from: s('從哪天（YYYY-MM-DD）'), to: s('到哪天（YYYY-MM-DD），不寫就是一天'), shift: s('班別的名稱，例如「早班」「休」；寫「清除」就拿掉'), pattern: { type: 'array', items: { type: 'string' }, description: '輪替的順序，例如 ["早","早","晚","晚","休","休"]' }, person: s('誰的班，不寫就是使用者自己') } }, brief: (a) => `排班：${a.from}${a.to ? ` 到 ${a.to}` : ''}`, run: run('shift') }
  ],
  commands: [{ id: 'wallcal.open', title: '打開日曆牆', icon: 'gallery-vertical', keywords: '投影 年曆', run: () => go('#/wallcal') }, { id: 'wallcal.shifts', title: '輪班表', icon: 'users', keywords: '排班 早班 晚班', run: () => go(link('calendar', [], { v: 'shifts' })) }]
});

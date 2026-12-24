import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'garden', name: '花園', en: 'Garden', icon: 'plant', tint: 'matcha', group: 'life', order: 6, base: import.meta.url, desc: '植物照顧、澆水與生長紀錄', keywords: '植物 澆水 盆栽',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});

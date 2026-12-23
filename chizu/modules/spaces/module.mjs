import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'spaces', name: '空間與情境', en: 'Spaces', icon: 'door-open', tint: 'taro', group: 'core', order: 11, base: import.meta.url, desc: '學習、創作、生活各有一間房，一鍵回到當時的樣子', keywords: '工作區 情境模式 上課 會議',
  noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});

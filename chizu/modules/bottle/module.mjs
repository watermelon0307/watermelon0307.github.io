import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'bottle', name: '靈感瓶', en: 'Idea bottle', icon: 'jar', tint: 'taro', group: 'small', order: 20, base: import.meta.url, desc: '隨機撈起一個舊點子', keywords: '靈感 隨機',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});

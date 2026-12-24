import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'health', name: '健康管理', short: '健康', en: 'Health', icon: 'heartbeat', tint: 'strawberry', group: 'life', order: 2, base: import.meta.url, desc: '喝水、睡眠、經期、就診，只存在這台裝置', keywords: '喝水 睡眠 經期 就診 起司健康',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});

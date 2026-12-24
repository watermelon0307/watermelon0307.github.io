import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'recorder', name: '錄音筆', en: 'Recorder', icon: 'record', tint: 'strawberry', group: 'small', order: 8, base: import.meta.url, desc: '按一下就錄，邊錄邊有文字', keywords: '錄音',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});

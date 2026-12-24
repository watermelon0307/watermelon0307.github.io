import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'album', name: '相冊', en: 'Album', icon: 'image-square', tint: 'sea', group: 'small', order: 4, base: import.meta.url, desc: '照片分類與管理', keywords: '照片 圖片',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});

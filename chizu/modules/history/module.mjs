import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'history', name: '時光機', en: 'History', icon: 'clock-counter-clockwise', tint: 'taro', group: 'system', order: 5, base: import.meta.url, desc: '回到之前的樣子', keywords: '版本 復原 歷史',
  noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});

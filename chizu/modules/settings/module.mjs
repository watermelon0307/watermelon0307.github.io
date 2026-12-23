import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'settings', name: '設定', en: 'Settings', icon: 'gear-six', group: 'system', order: 2, base: import.meta.url, desc: '語言、時間、提醒、隱私與快捷鍵', keywords: '偏好 選項 快捷鍵',
  noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});

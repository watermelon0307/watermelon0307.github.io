import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'lamp', name: '閱讀燈', en: 'Lamp', icon: 'lamp', tint: 'cheese', group: 'small', order: 10, base: import.meta.url, desc: '只剩文字的閱讀畫面', keywords: '專注閱讀 夜讀',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});

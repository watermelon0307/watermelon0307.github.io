import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'decide', name: '決策盤', en: 'Decide', icon: 'scales', tint: 'cocoa', group: 'small', order: 22, base: import.meta.url, desc: '把選項放上盤子比一比', keywords: '決定 選擇 比較',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});

import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'ink', name: '手寫', en: 'Ink', icon: 'pen-nib', tint: 'cocoa', group: 'make', order: 4, base: import.meta.url, desc: '無限紙、筆壓、套索、筆記錄音同步', keywords: '手寫筆記 塗鴉 畫圖',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});

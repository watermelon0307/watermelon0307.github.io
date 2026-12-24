import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'clipper', name: '網頁剪藏', en: 'Clipper', icon: 'scissors', tint: 'caramel', group: 'learn', order: 6, base: import.meta.url, desc: '把網頁剪下來讀、畫線、問問題', keywords: '剪藏 稍後閱讀 網頁',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});

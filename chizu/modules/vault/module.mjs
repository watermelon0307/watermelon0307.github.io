import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'vault', name: '密碼箱', en: 'Vault', icon: 'vault', tint: 'cocoa', group: 'tool', order: 11, base: import.meta.url, desc: '密碼與證件，加密鎖在這台裝置', keywords: '密碼 證件 加密',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});

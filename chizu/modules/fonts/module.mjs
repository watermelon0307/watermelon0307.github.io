import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'fonts', name: '字體庫', en: 'Fonts', icon: 'text-aa', tint: 'cocoa', group: 'small', order: 5, base: import.meta.url, desc: '字體預覽、比較與收藏', keywords: '字型 字體',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});

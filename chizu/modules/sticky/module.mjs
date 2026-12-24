import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'sticky', name: '便利貼牆', en: 'Sticky wall', icon: 'sticker', tint: 'cheese', group: 'make', order: 2, base: import.meta.url, desc: '自由貼、分組、連線、直接排期', keywords: '便籤 便利貼',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});

import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'gallery', name: '展覽館', en: 'Gallery', icon: 'frame-corners', tint: 'cocoa', group: 'make', order: 12, base: import.meta.url, desc: '把收藏與作品策展成一場展覽', keywords: '展覽 作品集 博物館',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});

import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'assets', name: '素材箱', en: 'Assets', icon: 'shapes', tint: 'taro', group: 'small', order: 6, base: import.meta.url, desc: '圖像、材質、3D 模型與授權', keywords: '素材 3D 模型 美術',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});

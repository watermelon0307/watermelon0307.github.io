import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'story', name: '劇情與分鏡', en: 'Story', icon: 'film-slate', tint: 'taro', group: 'make', order: 10, base: import.meta.url, desc: '劇情節點、多結局、分鏡、動畫時間軸', keywords: '分鏡 劇情 分支 影片企劃',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});

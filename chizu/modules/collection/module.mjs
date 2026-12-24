import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'collection', name: '收藏館', en: 'Collection', icon: 'books', tint: 'strawberry', group: 'life', order: 10, base: import.meta.url, desc: '電影、動畫、漫畫、書、音樂、遊戲', keywords: '追番 電影 書單 遊戲 TRPG',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});

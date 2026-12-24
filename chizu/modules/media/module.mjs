import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'media', name: '影音', en: 'Media', icon: 'video', tint: 'taro', group: 'ai', order: 4, base: import.meta.url, desc: '影片與音檔：逐字稿、章節、字幕、重點', keywords: '影片 字幕 解析 MP4',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});

import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'subtitles', name: '字幕組', en: 'Subtitles', icon: 'subtitles', tint: 'taro', group: 'small', order: 9, base: import.meta.url, desc: '影片與圖片字幕、雙語翻譯', keywords: '字幕 SRT 翻譯',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});

// 影音工作室：影音庫、播放頁（逐字稿、章節、筆記、重點）、做成檔案、關鍵畫面。開機只載入這一支。
import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

// 底下那條小播放器會帶進整個播放頁，真的播了聲音才載入
const heard = typeof addEventListener === 'function' ? new Promise((ok) => addEventListener('chizu-media', ok, { once: true })) : Promise.resolve();

defineModule({
  id: 'media',
  name: '影音',
  en: 'Media',
  icon: 'video',
  tint: 'taro',
  group: 'ai',
  order: 4,
  base: import.meta.url,
  desc: '影片與音檔：逐字稿、章節、字幕、重點',
  keywords: '影片 字幕 解析 MP4 MP3 錄音 錄影 逐字稿 音樂 專輯 歌詞 播客 Podcast YouTube 截圖 剪輯 GIF 降噪',
  tools: () => Promise.all([import('./tools.mjs'), import('./edit-tools.mjs')]).then(([a, b]) => [...a.TOOLS, ...b.EDIT_TOOLS]),
  commands: [
    { id: 'media.open', title: '影音庫', icon: 'video', keywords: '影片 播客 課程 錄音', run: () => go('#/media') },
    {
      id: 'media.file',
      title: '加入影片或錄音',
      icon: 'file-video',
      keywords: '匯入 MP4 MP3 上傳',
      run: () => import('./add.mjs').then((m) => m.chooseFiles())
    },
    {
      id: 'media.link',
      title: '貼影片連結',
      icon: 'link',
      keywords: 'YouTube Vimeo Bilibili 播客 RSS',
      run: () => {
        go('#/media');
        return import('./add.mjs').then((m) => m.linkSheet());
      }
    }
  ],
  finders: [{ id: 'media', title: '影片裡講過的話', order: 7, run: async (q) => (await import('./tools.mjs')).findSaid(q) }],
  widgets: [
    { id: 'media.going', title: '接著看', desc: '上次看到一半的影片或錄音', icon: 'video', sizes: ['s', 'm'], load: () => import('./widget.mjs') }
  ],
  slots: { dock: { load: () => heard.then(() => import('./mini.mjs')), order: 4 } }
});
export default null;

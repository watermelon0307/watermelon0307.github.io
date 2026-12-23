// 字幕組：影片字幕的對時間、翻譯、樣式、匯出；圖片上的字翻好蓋回去。可以單獨開關。
import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

defineModule({
  id: 'subtitles',
  name: '字幕組',
  en: 'Subtitles',
  icon: 'subtitles',
  tint: 'taro',
  group: 'small',
  order: 9,
  base: import.meta.url,
  desc: '影片與圖片字幕、雙語翻譯',
  keywords: '字幕 SRT VTT ASS 翻譯 雙語 燒字幕 漫畫 圖片翻譯 打點',
  tools: () => import('./tools.mjs').then((m) => m.TOOLS),
  opens: [
    {
      title: '改字幕',
      icon: 'captions',
      exts: ['srt', 'vtt', 'ass', 'ssa', 'lrc', 'sbv', 'ttml'],
      run: async ({ id, name }) => {
        const [{ blobs }, { take }] = await Promise.all([import('../../core/blobs.mjs'), import('./home.mjs')]);
        return take([new File([await blobs.blob(id)], name)]);
      }
    }
  ],
  commands: [{ id: 'subtitles.open', title: '字幕組', icon: 'subtitles', keywords: 'SRT 雙語 上字幕', run: () => go('#/subtitles') }]
});
export default null;

import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

export default defineModule({
  id: 'mood', name: '心情盒', en: 'Mood', icon: 'smile', tint: 'strawberry', group: 'small', order: 21, base: import.meta.url, desc: '每天放一格心情，只有自己看得到', keywords: '心情 情緒 日記',
  // 不另外定義資料：和「健康」用同一種紀錄（kind health、type mood），同樣是私密，芝芝和搜尋預設都碰不到
  tools: () => import('./late.mjs').then((m) => m.tools),
  commands: [{ id: 'mood.now', title: '記一下心情', icon: 'smile', keywords: '心情 情緒', run: () => go('#/mood') }],
  widgets: [{ id: 'mood.tap', title: '心情', desc: '一碰就記下來', icon: 'smile', sizes: ['s', 'm'], load: () => import('./widget.mjs').then((m) => m.Tap) }]
});

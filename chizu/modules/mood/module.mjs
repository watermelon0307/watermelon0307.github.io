import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

export default defineModule({
  id: 'mood', name: '心情盒', en: 'Mood', icon: 'smile', tint: 'strawberry', group: 'small', order: 21, base: import.meta.url, desc: '每天放一格心情，只有自己看得到', keywords: '心情 情緒 日記',
  // 不另外定義資料：和「健康」用同一種紀錄（kind health、type mood），同樣是私密，芝芝和搜尋預設都碰不到
  tools: [{ name: 'log_mood', title: '記一次心情', icon: 'smile', perm: 'create', keywords: '心情 情緒 今天很累 開心 難過', desc: '使用者要你記下心情時用。value：1 很低落、2 不太好、3 普通、4 不錯、5 很好；note 是他自己說的一句話，原樣保留。不要評論、不要分析、不要下診斷。',
    params: { type: 'object', required: ['value'], properties: { value: { type: 'integer', minimum: 1, maximum: 5 }, note: { type: 'string', description: '可省略' } } }, brief: () => '記一次心情',
    match: async (t) => (await import('./data.mjs')).matchMood(t), run: async (a) => (await import('./data.mjs')).fromTool(a) }],
  commands: [{ id: 'mood.now', title: '記一下心情', icon: 'smile', keywords: '心情 情緒', run: () => go('#/mood') }],
  widgets: [{ id: 'mood.tap', title: '心情', desc: '一碰就記下來', icon: 'smile', sizes: ['s', 'm'], load: () => import('./widget.mjs').then((m) => m.Tap) }]
});

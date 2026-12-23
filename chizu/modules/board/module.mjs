// 參考板。畫面和引擎等打開才載；這裡只登錄資料種類、工具、指令和小工具。
import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

const wordsOf = (o) => (o.doc?.nodes || []).flatMap((n) => [n.data?.alt, n.data?.note, n.data?.author, n.data?.text, n.data?.title]);

export default defineModule({
  id: 'board', name: '參考板', en: 'Reference board', icon: 'images-square', tint: 'strawberry', group: 'make', order: 3, base: import.meta.url, desc: '把參考圖攤開來看，取色、翻轉、批註', keywords: 'PureRef 情緒板 圖板 姿勢練習 色票',
  kinds: [{
    kind: 'board', name: '參考板', icon: 'images-square', color: 'strawberry', route: (o) => '#/board/' + o.id,
    text: (o) => [o.title, o.group, ...wordsOf(o)].filter(Boolean).join('\n'),
    sub: (o) => [`${(o.doc?.nodes || []).filter((n) => n.type === 'image').length} 張圖`, o.group].filter(Boolean).join('・'),
    defaults: () => ({ group: '', gray: false, back: null, doc: { nodes: [], edges: [] }, count: 0, seenAt: null })
  }],
  tools: () => import('./late.mjs').then((m) => m.tools),
  commands: [
    { id: 'board.open', title: '打開參考板', icon: 'images', keywords: 'PureRef 參考圖 圖板', run: () => go('#/board') },
    { id: 'board.new', title: '新的參考板', icon: 'image-plus', keywords: 'PureRef 參考圖 情緒板', run: () => go('#/board/new') },
    { id: 'board.practice', title: '姿勢練習', icon: 'timer', keywords: '速寫 人體 計時 gesture 30秒', run: () => go('#/board?do=practice') }
  ],
  // 示範：一塊小小的配色參考，圖是當場畫的，不從網路抓
  samples: async (ctx) => (await import('./samples.mjs')).addBoardSample(ctx)
});

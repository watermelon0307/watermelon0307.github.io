// 無限畫布。畫面、引擎、起點都等打開才載；這裡只登錄資料種類、工具和指令。
import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

const words = (doc) => (doc?.nodes || []).map((n) => [n.data?.text, n.data?.title, n.data?.alt, n.data?.code, ...(n.data?.rows || []).flat()].filter((v) => typeof v === 'string' && v).join(' ')).concat((doc?.edges || []).map((e) => e.label || '')).filter(Boolean).join('\n');

defineModule({
  id: 'canvas', name: '畫布', en: 'Canvas', icon: 'bezier-curve', tint: 'sea', group: 'make', order: 1, base: import.meta.url, desc: '無限畫布、流程圖、UML、心智圖', keywords: '白板 流程圖 架構圖 心智圖 分鏡 情緒板 UML 塗鴉 whiteboard',
  kinds: [{
    kind: 'canvas', name: '畫布', icon: 'bezier-curve', color: 'sea', route: (o) => (o.mode === 'flow' ? '#/flowroom/' : '#/canvas/') + o.id, text: (o) => [o.title, words(o.doc)].filter(Boolean).join('\n'), sub: (o) => (o.count ? `${o.count} 個物件` : '空白'),
    defaults: () => ({ doc: { nodes: [], edges: [] }, mode: 'free', grid: 'dots', marks: [], count: 0, source: '' })
  }],
  commands: [
    { id: 'canvas.new', title: '新增畫布', icon: 'bezier-curve', keywords: '白板 塗鴉 畫圖', run: () => import('./list.mjs').then((m) => m.newCanvas()) },
    { id: 'canvas.mind', title: '畫心智圖', icon: 'tree-structure', keywords: 'mindmap 樹狀', run: () => go('#/canvas/new?start=mind') }, { id: 'canvas.story', title: '畫分鏡', icon: 'film-strip', keywords: 'storyboard', run: () => go('#/canvas/new?start=storyboard') }
  ],
  tools: () => import('./late.mjs').then((m) => m.tools),
  samples: async ({ create }) => { const { toDoc, readText } = await import('./diagram/index.mjs'); const doc = toDoc(readText('有想法 → 記到收件箱 → 需要做嗎？ 要 → 排進待辦 : 不用 → 變成筆記\n排進待辦 → 找時間做 → 完成')); create('canvas', { title: '想到一件事之後', mode: 'flow', doc, count: doc.nodes.length, source: '' }); }
});

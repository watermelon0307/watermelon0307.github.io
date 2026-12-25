import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { boardTools } from './tools.mjs';

const add = async () => (await import('./view.mjs')).newBoard(go);
export default defineModule({
  id: 'board', name: '參考板', en: 'Reference board', icon: 'images-square', tint: 'strawberry', group: 'make', order: 3, base: import.meta.url, desc: '把參考圖攤開來看，取色、翻轉、批註', keywords: 'PureRef 情緒板 圖板 素材 靈感',
  kinds: [
    { kind: 'refboard', name: '參考板', icon: 'images-square', color: 'strawberry', route: (o) => '#/board/' + o.id, toText: (o) => (o.nodes || []).map((n) => n.data?.text || n.data?.title || '').filter(Boolean).join('\n'), defaults: { nodes: [], edges: [], bg: null } },
    { kind: 'asset', name: '素材', icon: 'library', color: 'caramel', linkable: false, route: () => '#/board/assets', defaults: { type: 'image', colors: null, ratio: 1 } }
  ],
  tools: boardTools,
  acts: ({ one }) => (one?.kind === 'refboard' ? [{ label: '取出配色', icon: 'pipette', tool: 'board_palette', args: { id: one.id } }] : []),
  commands: [{ id: 'board.new', title: '新增參考板', icon: 'images-square', keywords: '情緒板 靈感板', run: add }, { id: 'board.assets', title: '素材', icon: 'library', keywords: '素材庫 圖片 顏色', run: () => go('#/board/assets') }],
  widgets: [{ id: 'board.recent', title: '參考板', desc: '最近動過的板子', icon: 'images-square', tint: 'strawberry', sizes: ['s', 'm', 'l'], load: () => import('./widgets.mjs').then((m) => m.boards) }, { id: 'board.assets', title: '素材', desc: '最近收的圖和顏色', icon: 'library', tint: 'caramel', sizes: ['s', 'm', 'l'], load: () => import('./widgets.mjs').then((m) => m.lib) }]
});

import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { genesisTools } from './tools.mjs';
import { store } from '../../core/store.mjs';
import { watchChanges } from './versions.mjs';
store.on(watchChanges);

export default defineModule({
  id: 'genesis', area:'know', name: 'Genesis', short: 'Genesis', en: 'Genesis', icon: 'wand-sparkles', tint: 'cheese', group: 'make', order: 11, base: import.meta.url, desc: '說出想法，做成自己的應用', keywords: '自訂應用 App 產生器 應用生成 無程式碼 小工具',
  kinds: [{ kind: 'capp', name: '自訂應用', icon: 'wand-sparkles', color: 'cheese', route: (o) => '#/genesis/' + o.id, defaults: { note: '', tables: [], cards: [] } }],
  tools: genesisTools,
  commands: [{ id: 'genesis.new', title: '做一個應用', icon: 'wand-sparkles', keywords: '自訂應用 Genesis 設計', run: () => go('#/genesis') }],
  quick: [{ id: 'genesis', title: '自訂應用', act: '做應用', icon: 'wand-sparkles', tint: 'cheese', order: 12, run: () => go('#/genesis') }],
  widgets: [{ id: 'genesis.mine', title: '我的應用', desc: '自己做的應用', icon: 'wand-sparkles', tint: 'cheese', sizes: ['s', 'm'], load: () => import('./widgets.mjs').then((m) => m.mine) }]
});

// 筆記裡的「我的小應用」：直接在筆記裡用，資料和打開應用時是同一份。畫面等捲到時才載。
import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { useAsync } from '../../core/ui/hooks.mjs';
import { defineBlock } from '../../editor/registry.mjs';

function AppBlock(props) {
  const [m, error, again] = useAsync(() => import('./block-view.mjs'), []);
  if (m) return html`<${m.AppBlock} ...${props} />`;
  return error ? html`<p class="eb-tip">小應用沒有載入。<button type="button" class="cz-link" onClick=${again}>再試一次</button></p>` : html`<div style=${{ height: (props.block.h || 200) + 'px' }} />`;
}
defineBlock({
  type: 'miniapp', name: '我的小應用', group: 'data', icon: 'app-window', keywords: 'app 應用 造物 小工具 自訂元件 清單 統計 表單 widget component', View: AppBlock,
  make: () => ({ to: '', name: '', page: '', part: '', label: '', h: 0 }), toText: (b) => { const o = b.to && store.peek(b.to), t = o && !o.deletedAt ? titleOf(o) : b.name || ''; return t && b.label ? `${t}・${b.label}` : t; },
  still: async (b) => (await import('./embed.mjs')).stillApp(b)
});

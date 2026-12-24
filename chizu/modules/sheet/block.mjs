// 筆記裡的「試算表」區塊：看得到真的那一本，那邊改了這裡跟著變。畫面等捲到時才載。
import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { useAsync, loadCSS } from '../../core/ui/hooks.mjs';
import { defineBlock } from '../../editor/registry.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
function SheetBlock(props) {
  const [m, error, again] = useAsync(() => import('./block-view.mjs'), []);
  if (m) return html`<${m.SheetBlock} ...${props} />`;
  return error ? html`<p class="eb-tip">試算表沒有載入。<button type="button" class="ss-a" onClick=${again}>再試一次</button></p>` : html`<div style=${{ height: (props.block.h || 200) + 'px' }} />`;
}
defineBlock({
  type: 'sheet', name: '試算表', group: 'data', icon: 'file-spreadsheet', keywords: 'excel spreadsheet sheet csv 表格 公式 記帳', View: SheetBlock,
  make: () => ({ to: '', tab: '', chart: '', h: 0 }), toText: (b) => { const o = b.to && store.peek(b.to); return o && !o.deletedAt ? titleOf(o) : ''; },
  still: async (b) => { const { stillSheet } = await import('./still.mjs'); return stillSheet(b); }
});

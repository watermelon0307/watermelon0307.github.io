// 筆記裡的「簡報」：直接翻頁看，那邊改了這裡跟著變。
import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { useAsync } from '../../core/ui/hooks.mjs';
import { defineBlock } from '../../editor/registry.mjs';
function DeckBlock(props) {
  const [m, error, again] = useAsync(() => import('./block-view.mjs'), []);
  if (m) return html`<${m.DeckBlock} ...${props} />`;
  return error ? html`<p class="eb-tip">簡報沒有載入。<button type="button" onClick=${again}>再試一次</button></p>` : html`<div style="height:220px" />`;
}
defineBlock({ type: 'slides', name: '簡報', group: 'data', icon: 'presentation-chart', keywords: 'ppt 投影片 slides', View: DeckBlock, make: () => ({ to: '', at: 0 }), toText: (b) => { const o = b.to && store.peek(b.to); return o && !o.deletedAt ? titleOf(o) : ''; } });

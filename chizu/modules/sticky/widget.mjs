// 今日頁的小工具：釘起來的便利貼。
import { html, useRef } from '../../core/lib.mjs';
import { Btn, useSize } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { usePane, go } from '../../core/router.mjs';
import { loadCSS } from '../../core/ui/hooks.mjs';
import { wallOf, wallHash } from './data.mjs';
import { NotePaper } from './card.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export default function PinnedWidget() {
  const pane = usePane(), list = store.all('sticky', { archived: false }).filter((s) => s.pinned).sort((a, b) => a.done - b.done || b.updatedAt.localeCompare(a.updatedAt)), ref = useRef(), size = useSize(ref), wide = size?.w || size?.width || 320, each = Math.min(168, Math.max(116, (wide - 12) / Math.max(2, Math.floor(wide / 170)) - 8)), open = (s) => { const w = wallOf(s); pane.go(w ? wallHash(w, s.id) : '#/sticky?at=' + s.id); };
  return html`<section class="sw-wg" ref=${ref}><header><a href="#/sticky">便利貼</a></header>${list.length ? html`<div class="sw-wg-l">${list.slice(0, 12).map((s) => html`<${NotePaper} key=${s.id} id=${s.id} width=${each} onOpen=${() => open(s)} />`)}</div>` : html`<div class="sw-wg-0"><p>常看的那幾張可以釘在這裡。</p><${Btn} size="s" icon="plus" onClick=${() => go('#/sticky?new=1')}>寫一張</${Btn}></div>`}</section>`;
}

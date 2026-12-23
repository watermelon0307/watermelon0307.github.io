// 給別的地方用的畫布：
//   <CanvasPreview id height onOpen/>　　筆記、文件裡的一塊：靜態的圖，點了才打開（很多張也不會慢）
//   <CanvasBoard id readOnly tools/>　　可以直接畫的整塊白板（會議用），高度跟著外層
//   newEmbed({ title, start })　　　　　開一張只屬於那個地方的畫布（mode:'embed'，不會出現在畫布清單）→ 物件
import { html, useEffect, useState } from '../../core/lib.mjs';
import { Icon, loadCSS } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { titleOf, routeOf } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { Thumb } from './thumb.mjs';
import { Board } from './board.mjs';
import { startOf } from './starts.mjs';

const CSS = new URL('./style.css', import.meta.url).href;
function useStyle() { const [ok, set] = useState(false); useEffect(() => { let live = true; Promise.resolve(loadCSS(CSS)).then(() => live && set(true), () => live && set(true)); return () => { live = false; }; }, []); return ok; }
export function newEmbed({ title = '', start = '' } = {}) { const st = startOf(start), doc = st ? st.make() : { nodes: [], edges: [] }; return store.create('canvas', { title, doc, mode: 'embed', count: doc.nodes.length }, { label: '新增畫布', undo: false }); }

export function CanvasPreview({ id, height = 240, onOpen }) {
  const ready = useStyle(), o = store.get(id), gone = !o || o.deletedAt || o.kind !== 'canvas';
  if (gone) return html`<div class="cnv-prev is-gone" style=${{ minHeight: '72px' }}><${Icon} n="search-x" /><span>${o?.deletedAt ? '這張畫布在垃圾桶裡' : '找不到這張畫布'}</span></div>`;
  const open = () => (onOpen ? onOpen(o) : go(routeOf(o)));
  return html`<button type="button" class="cnv-prev" onClick=${open} aria-label=${`打開畫布「${titleOf(o)}」`}>${ready && html`<${Thumb} doc=${o.doc} px=${560} ratio=${Math.max(1, Math.min(3, 640 / height))} whole />`}<span class="cnv-prev-t"><${Icon} n="bezier-curve" size=${16} />${titleOf(o)}</span></button>`;
}
export function CanvasBoard({ id, readOnly, tools, children }) {
  const ready = useStyle(), o = store.get(id);
  if (!o || o.deletedAt) return html`<${CanvasPreview} id=${id} />`;
  return ready ? html`<${Board} key=${id} id=${id} embed readOnly=${readOnly} tools=${tools}>${children}</${Board}>` : null;
}

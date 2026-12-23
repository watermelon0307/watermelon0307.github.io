// 清單上的小圖：劇情是節點的縮影，分鏡是第一格。只畫形狀，不載入編輯器。
import { html, useMemo } from '../../core/lib.mjs';
import { Img, loadCSS } from '../../core/ui.mjs';
import { TONES, stats } from './model.mjs';
export { stats };
loadCSS(new URL('./style.css', import.meta.url).href);                                   // 作品頁也用這兩種縮圖

const FILL = { start: 'cheese', talk: 'sea', pick: 'cheese', if: 'taro', do: 'matcha', go: 'line-2', note: 'caramel' };
/** 整份劇情縮成一張小地圖：看得出有幾條路、幾個結局 */
export function StoryMap({ s }) {
  const map = useMemo(() => {
    const nodes = (s.doc?.nodes || []).filter((n) => n.type !== 'note'); if (!nodes.length) return null; const x0 = Math.min(...nodes.map((n) => n.x)), y0 = Math.min(...nodes.map((n) => n.y)), x1 = Math.max(...nodes.map((n) => n.x + (n.w || 160))), y1 = Math.max(...nodes.map((n) => n.y + (n.h || 60))), by = new Map(nodes.map((n) => [n.id, n]));
    return { box: `${x0 - 60} ${y0 - 60} ${x1 - x0 + 120} ${y1 - y0 + 120}`, nodes, lines: (s.doc.edges || []).map((e) => [by.get(e.from?.node), by.get(e.to?.node), e.id]).filter(([a, b]) => a && b) };
  }, [s.doc]);
  if (!map) return html`<span class="ju-map" />`;
  return html`<svg class="ju-map" viewBox=${map.box} preserveAspectRatio="xMidYMid meet" aria-hidden="true">${map.lines.map(([a, b, id]) => { const x1 = a.x + (a.w || 160), y1 = a.y + (a.h || 60) / 2, x2 = b.x, y2 = b.y + (b.h || 60) / 2, k = Math.max(60, Math.abs(x2 - x1) / 2); return html`<path key=${id} d=${`M${x1} ${y1}C${x1 + k} ${y1} ${x2 - k} ${y2} ${x2} ${y2}`} />`; })}${map.nodes.map((n) => html`<rect key=${n.id} x=${n.x} y=${n.y} width=${n.w || 160} height=${n.h || 60} rx="18" style=${{ fill: `var(--${n.type === 'end' ? (TONES.find((t) => t[0] === n.data?.tone) || TONES[2])[2] : FILL[n.type] || 'line-2'})` }} />`)}</svg>`;
}
/** 一格分鏡的畫面：照片、手繪、或只有一句動作 */
export function ShotThumb({ shot, ratio = '16:9', alt = '' }) {
  const pic = shot?.pic?.blobId || shot?.pic?.url || shot?.thumb; return html`<span class="ju-pic" style=${{ aspectRatio: ratio.replace(':', '/') }}>${pic ? html`<${Img} id=${pic} alt=${alt} />` : html`<small>${shot?.act || shot?.line || ''}</small>`}</span>`;
}

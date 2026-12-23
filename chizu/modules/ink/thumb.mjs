// 縮圖：真的把那一頁畫小。看到了才畫，畫過的記著，寫了新的字再補畫。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { cx, loadCSS } from '../../core/ui.mjs';
import { paintPage } from './engine/paint.mjs';
import { rowsOf, PAGE_H } from './engine/paper.mjs';
import { lookFor } from './export.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
/** 只有線條的紙放近一點看，有版面的紙看整張 */
export const nearOf = (paper) => (['line', 'grid', 'dot'].includes(paper) ? 2.6 : 1);
const made = new WeakMap(), A4 = PAGE_H / 720;
export const toneOf = (p) => (p.tone && p.tone !== 'auto' ? p.tone : p.bg ? 'white' : 'auto');
const lookOf = (p) => lookFor(toneOf(p) === 'auto' ? 'here' : toneOf(p) === 'dark' ? 'dark' : 'white'), stamp = () => { const d = document.documentElement.dataset; return `${d.theme} ${d.mode}`; };

/** near：放大幾倍看左上角（挑紙的時候，線和點太細會看不出是哪一種） */
export function Thumb({ page, w = 160, crop = true, near = 1, class: cls }) {
  const ref = useRef(), [seen, see] = useState(false), rows = rowsOf(page), ratio = Math.min(rows / 1000, crop ? A4 : 9), tone = toneOf(page), key = `${w} ${near} ${stamp()}`;
  useEffect(() => { if (seen) return; const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) see(true); }, { rootMargin: '300px' }); io.observe(ref.current); return () => io.disconnect(); }, [seen]);
  useEffect(() => {
    if (!seen) return; let live = true; const t = setTimeout(async () => {
      const c = ref.current?.querySelector('canvas'); if (!c) return; const dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(w * dpr); c.width = W; c.height = Math.round(W * ratio); const had = made.get(page); if (had?.key === key) { c.getContext('2d').drawImage(had.canvas, 0, 0); return; }
      let bg = null; if (page.bg) { try { bg = await (await import('./backdrop.mjs')).paintBackdrop(page, W); } catch { bg = null; } } if (!live) return;
      paintPage(c.getContext('2d'), page, { width: W * near, look: lookOf(page), fill: false, bg }); const keep = document.createElement('canvas'); keep.width = c.width; keep.height = c.height; keep.getContext('2d').drawImage(c, 0, 0); made.set(page, { key, canvas: keep });
    }, made.has(page) ? 0 : 30); return () => { live = false; clearTimeout(t); };
  }, [seen, page.strokes, page.paper, page.bg, tone, key, ratio]);
  const mode = tone === 'auto' ? {} : { 'data-mode': tone === 'dark' ? 'dark' : 'light', 'data-theme': document.documentElement.dataset.theme };
  return html`<span ref=${ref} class=${cx('ik-th', `is-${tone}`, cls)} style=${{ aspectRatio: `1 / ${ratio}` }} ...${mode}><canvas aria-hidden="true"></canvas></span>`;
}

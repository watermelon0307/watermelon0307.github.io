// 風格的小樣子：用真的紙縮小畫出來，看到什麼換過去就是什麼。
import { html, useRef, useLayoutEffect } from '../../core/lib.mjs';
import { lookOf, PAPERS } from './look.mjs';
import { paintPaper } from './paper.mjs';
import { loadCSS } from '../../core/ui/hooks.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
// 後面那張不寫字：小圖裡的字不能被切掉
const SAMPLE = [['', PAPERS[1][0], -1], ['想做的甜點', PAPERS[0][0], 1]];
export function MiniLook({ id, night, texts = SAMPLE, scale = 0.34 }) {
  const box = useRef(), look = lookOf(id);
  useLayoutEffect(() => { const el = box.current; el.textContent = ''; texts.forEach(([content, color, side], i) => { const p = document.createElement('div'), k = scale * (200 / Math.max(look.w, look.h)); p.className = 'sw-mp'; el.append(p); paintPaper(p, { id: `mini${id}${i}`, content, color, w: look.w, h: look.h }, look, { night, live: false }); Object.assign(p.style, { width: look.w + 'px', height: look.h + 'px', transform: `translate(-50%, -50%) translate(${side > 0 ? 7 : -15}px, ${side > 0 ? 5 : -7}px) scale(${k}) rotate(${look.tilt * side * 1.6}deg)` }); }); }, [id, night]);
  return html`<span class=${night ? 'sw-mini is-night' : 'sw-mini'} data-look=${id} aria-hidden="true"><i class="sw-back" /><span ref=${box} /></span>`;
}

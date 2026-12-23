// 把一個區塊畫成圖片：匯出 Word、PDF、網頁時，圖表、心智圖、流程圖、手寫要變成別的軟體也看得到的圖。
// 一律用白天的顏色畫，印在白紙上才看得清楚。
import { html, render } from '../core/lib.mjs';
import { BlockView } from './view.mjs';
import { settings } from '../core/settings.mjs';

export const DRAWN = new Set(['chart', 'mindmap', 'diagram', 'ink']);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** → PNG 的 Blob；畫不出來回 null（匯出時改用文字） */
export async function pictureOf(block, { width = 640 } = {}) {
  const host = document.createElement('div'); host.dataset.theme = document.documentElement.dataset.theme || settings.peek('theme.id', 'origin'); host.dataset.mode = 'light'; host.style.cssText = `position:fixed;left:-12000px;top:0;width:${width}px;padding:0;background:#fff;color:var(--ink);pointer-events:none`; host.setAttribute('aria-hidden', 'true'); document.body.append(host);
  try {
    render(html`<${BlockView} blocks=${[{ ...block, indent: 0 }]} />`, host); let last = '', same = 0;
    for (let i = 0; i < 80 && same < 3; i++) { await wait(50); const drawn = host.querySelector('svg:not(.ic) *, canvas') && !host.querySelector('.cz-sk, [aria-busy=true]'), now = drawn ? host.innerHTML.length + ':' + host.offsetHeight : ''; same = now && now === last ? same + 1 : 0; last = now; }
    if (!last) return null; const { chartToPNG } = await import('../charts/export.mjs'), box = host.querySelector('.ed-b, .ed-root') || host; for (const x of host.querySelectorAll('button, .ed-under, .ed-fig-bar')) x.remove();
    return await chartToPNG(box, { background: '#fff', padding: 8, scale: 2 });
  } catch (e) { console.warn('這個區塊畫不成圖片', e); return null; } finally { render(null, host); host.remove(); }
}

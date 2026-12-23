// 縮圖：看到才畫，一張一張來；離開畫面很遠就把圖放掉，幾千頁也不會吃光記憶體。
import { html, useRef, useEffect } from '../../core/lib.mjs';
import { cx, loadCSS } from '../../core/ui.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const queue = []; let busy = false;
async function pump() { if (busy) return; busy = true; while (queue.length) { const job = queue.pop(); if (!job.off) try { await job.run(); } catch { /* 這一張畫不出來就留白 */ } } busy = false; }
/** w：畫出來的寬度（CSS 像素） */
export function Thumb({ doc, n, w = 150, ratio = 1.414, turn = 0, class: c, children }) {
  const box = useRef();
  useEffect(() => {
    if (!doc || !n) return; const el = box.current, cv = el.querySelector('canvas'); let job = null, done = false;
    const run = async () => { const page = await doc.getPage(n), b = page.getViewport({ scale: 1 }), v = page.getViewport({ scale: (w * Math.min(2, devicePixelRatio || 1)) / b.width }); el.style.setProperty('--r', b.width / b.height); cv.width = Math.round(v.width); cv.height = Math.round(v.height); await page.render({ canvas: cv, canvasContext: cv.getContext('2d', { alpha: false }), viewport: v }).promise; done = true; el.classList.add('is-in'); };
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { if (!done && !job) queue.push(job = { run: () => run().finally(() => { job = null; }), off: false }); pump(); } else { if (job) { job.off = true; job = null; } if (done) { cv.width = cv.height = 0; done = false; el.classList.remove('is-in'); } } }, { rootMargin: '500px 0px' }); io.observe(el); return () => { io.disconnect(); if (job) job.off = true; cv.width = cv.height = 0; };
  }, [doc, n, w]);
  return html`<span class=${cx('pf-th', c)} ref=${box} style=${{ '--r': 1 / ratio, '--turn': turn + 'deg' }} data-side=${turn % 180 ? '' : undefined}><canvas aria-hidden="true" />${children}</span>`;
}

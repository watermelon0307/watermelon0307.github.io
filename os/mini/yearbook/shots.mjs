// 小張的頁面：縮圖一張一張排隊畫，捲到附近才畫。內容沒變就不重畫，變了也先留著舊的那張，不會閃。
//   shot(key, 內容的指紋, 寬, 高, async (px) => 畫布, 樣式)
import { h } from '../../social/kit.mjs';

const jobs = []; let running = false;
const dpr = () => Math.min(3, window.devicePixelRatio || 1) * 1.15;
async function run() { running = true; while (jobs.length) { const c = jobs.shift(), w = c.__want; if (!w || !c.isConnected) continue; c.__want = null; try { const o = await w.make(Math.round(w.w * dpr())); if (o && c.__sig === w.sig) { c.width = o.width; c.height = o.height; c.getContext('2d').drawImage(o, 0, 0); c.classList.add('ok'); } if (o) o.width = 1; } catch (e) { console.warn('[yearbook]', e); } await new Promise((r) => setTimeout(r, 0)); } running = false; }
const io = new IntersectionObserver((es) => { for (const e of es) { if (!e.isIntersecting) continue; io.unobserve(e.target); jobs.push(e.target); } if (jobs.length && !running) run(); }, { rootMargin: '320px' });
export const shot = (key, sig, w, hh, make, cls) => h('canvas', { key, keep: true, class: ['yb-shot', cls], 'aria-hidden': 'true', style: { width: w + 'px', height: hh + 'px' }, ref: (c) => { const s = sig + '|' + w; if (c.__sig === s) return; c.__sig = s; c.__want = { make, w, sig: s }; setTimeout(() => { if (c.isConnected) { io.unobserve(c); io.observe(c); } }, 0); } });

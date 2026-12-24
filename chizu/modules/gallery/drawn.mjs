// 沒有現成圖檔、要現場畫的作品：畫布、手寫、手帳、劇情圖、動畫的一格、角色替身、作品封面。
// 畫的方法都用那個模組自己的縮圖；看到了才載，大廳不會一次把所有編輯器搬進來。
import { html, render, useEffect, useRef } from '../../core/lib.mjs';
import { useAsync, useSize } from '../../core/ui.mjs';

const stage = () => document.documentElement.dataset.theme;
async function motionFrame(m, W) {
  const { drawAnim, loadArt } = await import('../story/anim-draw.mjs'), full = canvas(m.w, m.h), out = canvas(W, (W * m.h) / m.w); drawAnim(full.getContext('2d'), m, (m.length || 0) / 2, await loadArt(m)); out.getContext('2d').drawImage(full, 0, 0, out.width, out.height); return out;
}
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
function Frame({ motion, px }) { const box = useRef(); useEffect(() => { let live = true; motionFrame(motion, Math.min(960, px * 2)).then((c) => live && box.current?.replaceChildren(c), () => {}); return () => { live = false; }; }, [motion]); return html`<span class="gy-frame" ref=${box} />`; }
const VIEW = {
  figure: async () => { const { svgUrl } = await import('../creator/figure.mjs'); return (a, px, w) => html`<img src=${svgUrl(a.svg)} alt=${w.title || '角色'} draggable=${false} />`; },
  cover: async () => { const { Cover } = await import('../creator/kit.mjs'); return (a) => html`<${Cover} w=${a.work} />`; },
  canvas: async () => { const { Thumb } = await import('../canvas/thumb.mjs'); return (a, px, w) => html`<${Thumb} doc=${a.doc} px=${px} ratio=${w.ratio} whole pad=${0.05} />`; },
  ink: async () => { const { Thumb } = await import('../ink/thumb.mjs'); return (a, px) => html`<${Thumb} page=${{ ...a.page, tone: 'white' }} w=${Math.min(900, Math.round(px))} />`; },
  journal: async () => { const { PageView } = await import('../journal/page.mjs'); return (a, px) => html`<${PageView} page=${a.page} w=${px} />`; },
  story: async () => { const { StoryMap } = await import('../story/thumb.mjs'); return (a) => html`<${StoryMap} s=${a.story} />`; },
  motion: async () => (a, px) => html`<${Frame} motion=${a.motion} px=${px} />`
};
/** 牆上看到的那一件。作品是掛在牆上的紙，夜間外觀也維持白底 */
export function Drawn({ w }) {
  const box = useRef(), size = useSize(box), [view] = useAsync(() => VIEW[w.art.type](), [w.art.type]);
  return html`<span class=${'gy-draw is-' + w.art.type} ref=${box} data-mode="light" data-theme=${stage()}>${view && size.w > 0 && view(w.art, size.w, w)}</span>`;
}

// 存成圖檔用的：每一種都交給原本模組的匯出去畫
const imageFrom = async (blob) => { const b = await createImageBitmap(blob); const c = canvas(b.width, b.height); c.getContext('2d').drawImage(b, 0, 0); return c; };
/** 只有形狀的小圖（劇情圖）：把算好的顏色寫進去，才能單獨變成一張圖 */
async function svgImage(vnode, W, ratio) {
  const host = Object.assign(document.createElement('div'), { inert: true }); host.style.cssText = `position:fixed;left:-4000px;top:0;width:${W}px;height:${W / ratio}px`; host.dataset.mode = 'light'; host.dataset.theme = stage(); document.body.append(host); render(vnode, host);
  try {
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); const svg = host.querySelector('svg'); if (!svg) return null; for (const el of svg.querySelectorAll('path, rect')) { const s = getComputedStyle(el); el.setAttribute('style', `fill:${s.fill};stroke:${s.stroke};stroke-width:${s.strokeWidth}`); }
    svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); svg.setAttribute('width', W); svg.setAttribute('height', Math.round(W / ratio)); const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg)); await im.decode();
    const c = canvas(W, W / ratio), g = c.getContext('2d'); g.fillStyle = '#fffdf8'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); return c;
  } finally { render(null, host); host.remove(); }
}
const PAINT = {
  async figure(a, side, w) { const { pictureOf } = await import('../creator/portrait.mjs'), im = await pictureOf(a.svg); if (!im) return null; const c = canvas(side * w.ratio, side), g = c.getContext('2d'); g.fillStyle = '#f4eee3'; g.fillRect(0, 0, c.width, c.height); const k = Math.min(c.width / im.width, c.height / im.height); g.drawImage(im, (c.width - im.width * k) / 2, c.height - im.height * k, im.width * k, im.height * k); return c; },
  async cover(a, side, w) { const c = canvas(side * w.ratio, side), g = c.getContext('2d'), size = c.width * 0.13, { wrap } = await import('../countdown/share.mjs'); g.fillStyle = a.work.color || '#d9b48f'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#3b302a'; g.textBaseline = 'top'; g.font = `700 ${size}px ${getComputedStyle(document.documentElement).getPropertyValue('--f-title') || 'sans-serif'}`; wrap(g, a.work.title, c.width * 0.76, 4).forEach((t, i) => g.fillText(t, c.width * 0.14, c.height * 0.13 + i * size * 1.4)); return c; },
  async canvas(a, side) { const { makeExport, withCanvas } = await import('../canvas/export.mjs'), r = await withCanvas(a.id, (s) => makeExport(s, { format: 'png', scale: 1.5 })); return imageFrom(r.blob); },
  ink: async (a, side) => (await import('../ink/export.mjs')).toCanvas(a.page, { width: side, tone: 'white' }),
  journal: async (a, side) => (await import('../journal/out.mjs')).pageCanvas(a.page, Math.min(3, side / 560)),
  async story(a, side, w) { const { StoryMap } = await import('../story/thumb.mjs'); return svgImage(html`<${StoryMap} s=${a.story} />`, Math.round(side), w.ratio); },
  motion: (a, side) => motionFrame(a.motion, side)
};
/** 畫不出來就回 null：那一件只留名字，不要整場存不了 */
export async function paintArt(w, side) { try { return await PAINT[w.art.type](w.art, side, w); } catch (e) { console.warn('這一件畫不出來', e); return null; } }

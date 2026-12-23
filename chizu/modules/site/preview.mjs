// 即時預覽：整個網站畫在一個隔開的框裡，按連結會換頁
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { blobs } from '../../core/blobs.mjs';
import { useSize } from '../../core/ui.mjs';
import { contextOf, documentOf, indexOf } from './build.mjs';
import { live } from './live.mjs';
import { assetsOf, resolve } from './resolve.mjs';

const EMPTY = '<!doctype html><html lang="zh-Hant-TW"><head><meta charset="utf-8"><title>預覽</title><style></style></head><body></body></html>', NONE = new Map();
function useMedia(ids) {
  const [map, set] = useState(NONE), key = ids.join();
  useEffect(() => {
    let on = true; const next = new Map();
    (async () => { for (const id of ids) { if (map.has(id)) { next.set(id, map.get(id)); continue; } const f = await blobs.get(id); if (f) next.set(id, { image: !!f.mime?.startsWith('image/'), src: await blobs.url(id) }); } if (on) set(next); })();
    return () => { on = false; };
  }, [key]);
  return map;
}
// 網站裡的連結 → 要看哪一頁
const pageOf = (raw) => { const [file, hash] = raw.split('#'), name = file.split('/').pop(); return { slug: !name || name === 'index.html' ? null : name.replace(/\.html$/, ''), hash }; };

/** device：phone 390 寬、desktop 1280 寬，放不下就等比縮小 */
// allow-scripts 是為了 iPhone、iPad：沒有它，Safari 連外面掛上去的點擊都不會觸發。內容已經清過，頁面的安全規則也不准跑寫在裡面的程式
export function Preview({ site, slug, onSlug, device }) {
  const box = useRef(null), frame = useRef(null), shown = useRef(), jump = useRef(null), { w, h } = useSize(box), [ready, setReady] = useState(false), media = useMedia(assetsOf(site));
  const face = media.get(site.avatar), full = { ...site, avatar: face ? { ...face, alt: site.author || '' } : null }, c = contextOf(full, resolve(site, media)), page = slug ? c.pages.find((x) => x.slug === slug) : null, doc = documentOf(full, c, page, { inline: true });
  const tall = device === 'phone', W = tall ? Math.min(390, w || 390) : 1280, k = w ? Math.min(1, w / W) : 1, H = Math.min((h || 700) / k, tall ? 800 : c.d.screen ? 900 : 2000);
  const go = useRef(onSlug); go.current = onSlug;
  useEffect(() => {
    if (!ready) return; const d = frame.current.contentDocument, stop = new AbortController();
    d.addEventListener('click', (e) => {
      const a = e.target.closest?.('a[href]'); if (!a) return; e.preventDefault(); const raw = a.getAttribute('href');
      if (raw[0] === '#') return d.getElementById(raw.slice(1))?.scrollIntoView(); if (/^mailto:/.test(raw)) return; if (/^(https?|blob):/.test(raw)) return void window.open(raw, '_blank', 'noopener');
      const to = pageOf(raw); jump.current = to.hash; go.current(to.slug); if (to.hash) d.getElementById(to.hash)?.scrollIntoView();
    }, { signal: stop.signal });
    return () => stop.abort();
  }, [ready]);
  // 改字時只換內容，不重新載入，捲到哪裡就留在哪裡
  useEffect(() => {
    if (!ready) return; const f = frame.current, d = f.contentDocument, next = new DOMParser().parseFromString(doc, 'text/html'), same = shown.current === (page?.slug || ''), y = d.scrollingElement.scrollTop, x = d.querySelector('[data-walk]')?.scrollLeft || 0, open = d.querySelector('.tr')?.open;
    d.head.querySelector('style').textContent = next.head.querySelector('style').textContent; d.body.replaceWith(d.importNode(next.body, true));
    const stop = new AbortController(); live(d, f.contentWindow, c.root || (page ? '../' : ''), async () => indexOf(c.pages), stop.signal);
    d.scrollingElement.scrollTop = same ? y : 0; const wall = d.querySelector('[data-walk]'); if (same && wall) wall.scrollLeft = x; if (same && open && d.querySelector('.tr')) d.querySelector('.tr').open = true;
    if (!same && jump.current) d.getElementById(jump.current)?.scrollIntoView(); jump.current = null; shown.current = page?.slug || ''; return () => stop.abort();
  }, [ready, doc, device]);
  return html`<div class="si-pv" ref=${box}><div style=${{ width: W * k + 'px', height: H * k + 'px' }} class=${tall ? 'is-phone' : ''}><iframe ref=${frame} title="網站預覽" sandbox="allow-same-origin allow-scripts" srcdoc=${EMPTY} onLoad=${() => setReady(true)} style=${{ width: W + 'px', height: H + 'px', transform: `scale(${k})` }}></iframe></div></div>`;
}

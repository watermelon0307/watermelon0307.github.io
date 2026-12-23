// 把一個網站的資料排成檔案。純函式：不碰資料庫、不連網，圖片網址由外面給好。
import { inkOn, isHex, readable } from '../../core/color.mjs';
import { BASE, at, esc } from './design/kit.mjs';
import { designOf, FONTS, paletteOf } from './design/index.mjs';

export const trimSlash = (u) => String(u || '').trim().replace(/\/+$/, '');
const plain = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const cut = (s, n) => { const t = plain(s); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
export function colorsFor(site) { const d = designOf(site.design), p = paletteOf(d, site.palette), acc = isHex(site.accent) ? site.accent : p.acc; return { ...p, acc, accText: readable(acc, d.id === 'resume' ? p.soft : p.bg, 4.5) }; }
export function cssOf(site) {
  const d = designOf(site.design), p = colorsFor(site), f = FONTS.find((x) => x.v === (site.font || d.font)) || FONTS[0];
  return `:root{--bg:${p.bg};--ink:${p.ink};--sub:${p.sub};--line:${p.line};--acc:${p.acc};--acc-t:${p.accText};--soft:${p.soft};--fh:${f.h};--fb:${f.b};color-scheme:${inkOn(p.bg) === '#ffffff' || p.bg < '#5' ? 'dark' : 'light'}}\n${BASE}\n${d.css}`;
}
/** 版型看得到的東西：s 網站資料、items 要放的、pages 有自己一頁的、root 到根目錄的相對路徑 */
export function contextOf(site, items, now = new Date().toISOString()) {
  const s = { ...site, title: plain(site.title) || plain(site.author) || '我的網站', tagline: plain(site.tagline), author: plain(site.author), links: site.links || [], year: now.slice(0, 4), updated: now.slice(0, 10), base: trimSlash(site.baseUrl) };
  return { s, items, pages: items.filter((x) => x.type !== 'link'), root: '', d: designOf(site.design) };
}
const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
function schemaOf(c, x) {
  const { s } = c, who = s.author ? { '@type': 'Person', name: s.author, ...(s.base && { url: s.base + '/' }) } : undefined;
  if (!x) return { '@context': 'https://schema.org', '@type': 'WebSite', name: s.title, description: s.tagline || undefined, inLanguage: 'zh-Hant-TW', author: who, url: s.base ? s.base + '/' : undefined };
  return { '@context': 'https://schema.org', '@type': x.type === 'work' ? 'CreativeWork' : 'BlogPosting', [x.type === 'work' ? 'name' : 'headline']: x.title, description: x.summary || undefined, datePublished: x.date || undefined, inLanguage: 'zh-Hant-TW', author: who, keywords: x.tags?.length ? x.tags.join(',') : undefined, image: s.base && x.images?.[0] ? at(x.images[0].src, s.base + '/') : undefined, url: s.base ? `${s.base}/p/${x.slug}.html` : undefined };
}
/** 一頁完整的 HTML。inline：預覽用，樣式直接寫在頁面裡、不掛程式 */
export function documentOf(site, c0, x, { inline, notFound } = {}) {
  const c = { ...c0, root: x ? '../' : '' }, { s, d } = c, title = notFound ? `找不到這一頁 — ${s.title}` : x ? `${x.title} — ${s.title}` : s.tagline && s.tagline.length < 40 ? `${s.title} — ${s.tagline}` : s.title, desc = cut(x ? x.summary : s.tagline || s.about || c.items.slice(0, 4).map((i) => i.title).join('、'), 150), p = colorsFor(site), url = s.base && (x ? `${s.base}/p/${x.slug}.html` : s.base + '/'), img = s.base && (x?.images?.[0] ? at(x.images[0].src, s.base + '/') : `${s.base}/og.png`);
  const body = notFound ? `<main id="main" style="min-height:100vh;display:grid;place-content:center;gap:16px;text-align:center;padding:24px"><h1>這一頁不在了</h1><p><a href="${s.base ? s.base + '/' : './'}">回到 ${esc(s.title)}</a></p></main>` : x ? d.item(c, x) : d.home(c), m = (k, v, a = 'name') => (v ? `<meta ${a}="${k}" content="${esc(v)}">\n` : '');
  return `<!doctype html>
<html lang="zh-Hant-TW" data-root="${c.root}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
${inline ? '' : `<meta http-equiv="Content-Security-Policy" content="default-src 'none';img-src 'self' https: data:;media-src 'self' https:;style-src 'self' 'unsafe-inline';script-src 'self';connect-src 'self';manifest-src 'self';worker-src 'self';base-uri 'none';form-action 'none'">\n`}<title>${esc(title)}</title>
${m('description', desc)}${m('author', s.author)}${m('theme-color', p.bg)}${s.noindex || notFound ? m('robots', 'noindex') : ''}${url && !notFound ? `<link rel="canonical" href="${esc(url)}">\n` : ''}${m('og:type', x ? 'article' : 'website', 'property')}${m('og:title', x ? x.title : s.title, 'property')}${m('og:description', desc, 'property')}${m('og:site_name', s.title, 'property')}${m('og:locale', 'zh_TW', 'property')}${url ? m('og:url', url, 'property') : ''}${img ? m('og:image', img, 'property') + m('twitter:card', 'summary_large_image') : ''}${inline ? `<style>${cssOf(site)}</style>` : `<link rel="icon" href="${c.root}icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${c.root}icon-180.png">
<link rel="manifest" href="${c.root}site.webmanifest">
${s.base && c.pages.length ? `<link rel="alternate" type="application/rss+xml" title="${esc(s.title)}" href="${c.root}feed.xml">\n` : ''}${notFound ? `<style>${cssOf(site)}</style>` : `<link rel="stylesheet" href="${c.root}style.css">\n<script src="${c.root}site.js" defer></script>`}`}
${notFound ? '' : ld(schemaOf(c, x))}
</head>
<body>
<a class="skip" href="#main">跳到內容</a>
${body}
</body>
</html>
`;
}
const JS = `(function(){var h=document.documentElement,r=h.dataset.root||'';if('serviceWorker'in navigator&&location.protocol==='https:')addEventListener('load',function(){navigator.serviceWorker.register(r+'sw.js').catch(function(){})});
var w=document.querySelector('[data-walk]');if(w){w.addEventListener('wheel',function(e){if(!e.ctrlKey&&Math.abs(e.deltaY)>Math.abs(e.deltaX)){w.scrollLeft+=e.deltaY;e.preventDefault()}},{passive:false});addEventListener('keydown',function(e){var d=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;if(d){w.scrollBy({left:d*innerWidth*.7,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});e.preventDefault()}})}
var q=document.getElementById('q'),o=document.getElementById('hits'),data;if(q){var load=function(){return data?Promise.resolve(data):fetch(r+'search.json').then(function(x){return x.json()}).then(function(x){return data=x})};
q.addEventListener('focus',load);q.addEventListener('input',function(){var k=q.value.trim().toLowerCase();if(!k){o.replaceChildren();return}load().then(function(l){var hit=l.map(function(x){var t=x.t.toLowerCase(),i=x.x.toLowerCase().indexOf(k);return{x:x,i:i,n:(t.indexOf(k)>=0?10:0)+(i>=0?3:0)+((x.g||'').toLowerCase().indexOf(k)>=0?5:0)}}).filter(function(x){return x.n}).sort(function(a,b){return b.n-a.n}).slice(0,12);
o.replaceChildren.apply(o,hit.length?hit.map(function(y){var a=document.createElement('a'),b=document.createElement('b'),s=document.createElement('small');a.href=r+y.x.u;b.textContent=y.x.t;s.textContent=y.i>=0?y.x.x.slice(Math.max(0,y.i-14),y.i+44):y.x.g||'';a.append(b,s);return a}):[Object.assign(document.createElement('p'),{textContent:'沒有找到'})])}).catch(function(){o.replaceChildren(Object.assign(document.createElement('p'),{textContent:'現在搜尋不了，重新整理看看'}))})});
document.addEventListener('keydown',function(e){if(e.key==='Escape'){o.replaceChildren();q.blur()}});document.addEventListener('click',function(e){if(!e.target.closest('.sr'))o.replaceChildren()})}})();
`;
const hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
const iconSVG = (site, c) => { const p = colorsFor(site); return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${p.acc}"/><text x="32" y="44" text-anchor="middle" font-family="sans-serif" font-size="34" font-weight="700" fill="${inkOn(p.acc)}">${esc([...(c.s.author || c.s.title)][0])}</text></svg>`; };
const xml = (s) => `<?xml version="1.0" encoding="UTF-8"?>\n${s}\n`;
/** 文字類的檔案 → Map(路徑 → 內容)。圖片另外由 export.mjs 放進來 */
export function textFiles(site, items, now) {
  const c = contextOf(site, items, now), { s, d } = c, out = new Map(), put = (k, v) => out.set(k, v);
  put('index.html', documentOf(site, c, null)); for (const x of c.pages) put(`p/${x.slug}.html`, documentOf(site, c, x)); put('404.html', documentOf(site, c, null, { notFound: true }));
  put('style.css', cssOf(site)); put('site.js', JS); put('icon.svg', iconSVG(site, c)); put('.nojekyll', '');
  put('site.webmanifest', JSON.stringify({ name: s.title, short_name: s.title.slice(0, 12), description: s.tagline || undefined, start_url: './index.html', display: 'browser', background_color: colorsFor(site).bg, theme_color: colorsFor(site).bg, lang: 'zh-Hant-TW', icons: [{ src: 'icon.svg', type: 'image/svg+xml', sizes: 'any' }, { src: 'icon-180.png', type: 'image/png', sizes: '180x180' }] }, null, 1));
  if (d.search) put('search.json', JSON.stringify(c.pages.map((x) => ({ t: x.title, u: `p/${x.slug}.html`, x: plain(x.text).slice(0, 6000), g: (x.tags || []).join('、') }))));
  put('robots.txt', s.noindex ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nAllow: /\n${s.base ? `Sitemap: ${s.base}/sitemap.xml\n` : ''}`);
  if (s.base) {
    put('sitemap.xml', xml(`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[['/', s.updated], ...c.pages.map((x) => [`/p/${x.slug}.html`, x.date])].map(([u, t]) => `<url><loc>${esc(s.base + u)}</loc>${t ? `<lastmod>${t.slice(0, 10)}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>`));
    put('feed.xml', xml(`<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${esc(s.title)}</title><link>${esc(s.base)}/</link><description>${esc(s.tagline || s.title)}</description><language>zh-tw</language><atom:link href="${esc(s.base)}/feed.xml" rel="self" type="application/rss+xml"/>\n${[...c.pages].sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 30).map((x) => `<item><title>${esc(x.title)}</title><link>${esc(s.base)}/p/${x.slug}.html</link><guid>${esc(s.base)}/p/${x.slug}.html</guid>${x.date ? `<pubDate>${new Date(x.date.slice(0, 10) + 'T00:00:00+08:00').toUTCString()}</pubDate>` : ''}<description>${esc(x.summary)}</description></item>`).join('\n')}\n</channel></rss>`));
  }
  const shell = [...out.keys()].filter((k) => /\.(html|css|js|svg|json)$/.test(k) && k !== '404.html');
  // 離線也看得到：文字先存好，圖片看過就留著；內容一變就換新的一批
  put('sw.js', `var V='s-${hash([...out.values()].join('\n'))}',F=${JSON.stringify(['./', ...shell])};
addEventListener('install',function(e){e.waitUntil(caches.open(V).then(function(c){return c.addAll(F)}).then(function(){return skipWaiting()}))});
addEventListener('activate',function(e){e.waitUntil(caches.keys().then(function(k){return Promise.all(k.filter(function(x){return x.indexOf('s-')===0&&x!==V}).map(function(x){return caches.delete(x)}))}).then(function(){return clients.claim()}))});
addEventListener('fetch',function(e){var u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;e.respondWith(fetch(e.request).then(function(r){if(r.ok){var c=r.clone();caches.open(V).then(function(x){x.put(e.request,c)})}return r}).catch(function(){return caches.match(e.request,{ignoreSearch:true}).then(function(r){return r||(e.request.mode==='navigate'?caches.match('./'):Response.error())})}))});
`);
  return { files: out, pages: c.pages, ctx: c };
}

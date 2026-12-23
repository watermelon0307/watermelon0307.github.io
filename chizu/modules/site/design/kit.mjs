// 版型共用的小工具。每個版型只管排版：{ id, name, desc, font, palettes, css, home(c), item(c, x) }；screen：首頁剛好一個螢幕高
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const far = (u) => /^(blob:|data:|https?:|mailto:)/.test(u);
/** 只讓一般網頁與信箱的連結出去 */
export const safe = (u) => (/^(https?:\/\/|mailto:)\S+$/i.test(String(u || '').trim()) ? String(u).trim() : '');
export const at = (u, root) => (far(u) ? u : root + u);
export const paras = (s) => String(s || '').split(/\n{2,}/).map((x) => x.trim()).filter(Boolean).map((x) => `<p>${esc(x).replace(/\n/g, '<br>')}</p>`).join('');
export function pic(m, root, { cls = '', sizes = '100vw', eager } = {}) { if (!m) return ''; const s2 = m.small ? ` srcset="${at(m.small, root)} 800w, ${at(m.src, root)} ${m.w || 1600}w" sizes="${sizes}"` : ''; return `<img${cls ? ` class="${cls}"` : ''} src="${esc(at(m.src, root))}"${s2} alt="${esc(m.alt)}"${m.w ? ` width="${m.w}" height="${m.h}"` : ''}${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">`; }
export const href = (x, root) => (x.type === 'link' ? esc(x.url) : `${root}p/${x.slug}.html`);
export const go = (x, root, inner, attrs = '') => `<a href="${href(x, root)}"${x.type === 'link' ? ' rel="noopener"' : ''}${attrs}>${inner}</a>`;
export const ymd = (d) => (d ? d.slice(0, 10).replaceAll('-', '.') : ''), md = (d) => (d ? d.slice(5, 10).replace('-', '.') : ''), yearOf = (d) => (d ? d.slice(0, 4) : '');
export const time = (d, text = ymd(d)) => (d ? `<time datetime="${d.slice(0, 10)}">${text}</time>` : '');
export const contact = (s, root) => [...(s.email ? [{ label: s.email, url: 'mailto:' + s.email }] : []), ...(s.links || []).filter((l) => l.url)].map((l) => `<a href="${esc(at(l.url, root))}" rel="me noopener">${esc(l.label || l.url.replace(/^https?:\/\/(www\.)?/, ''))}</a>`).join('');
export const tagsText = (x) => (x.tags || []).map(esc).join('、');
export const foot = (s) => `<footer class="ft"><p>© ${s.year} ${esc(s.author || s.title)}</p></footer>`;
// cover 是首頁用的那張；images 是那一頁自己的圖（筆記的圖在內文裡，不重複放）
/** 一件作品的全部圖片；第一張先載入 */
export const gallery = (x, root, sizes) => (x.images || []).map((m, i) => `<figure>${pic(m, root, { sizes, eager: !i })}${m.caption ? `<figcaption>${esc(m.caption)}</figcaption>` : ''}</figure>`).join('');
export const body = (x) => (x.html ? `<div class="pr">${x.html}</div>` : '');
export function near(c, x) { const i = c.pages.indexOf(x); return { prev: c.pages[i - 1], next: c.pages[i + 1] }; }

export const BASE = `*,*::before,*::after{box-sizing:border-box}html{-webkit-text-size-adjust:100%;scroll-behavior:smooth}body{margin:0;background:var(--bg);color:var(--ink);font-family:var(--fb);font-size:17px;line-height:1.85;overflow-wrap:anywhere}
h1,h2,h3,h4{margin:0;font-family:var(--fh);font-weight:var(--wh,600);line-height:1.4;text-wrap:balance}p,figure,dl,dd{margin:0}img{display:block;max-width:100%;height:auto}a{color:inherit;text-decoration-thickness:1px;text-underline-offset:.22em}ul,ol{padding-left:1.4em}time{font-variant-numeric:tabular-nums}
.skip{position:absolute;left:-999px;top:0;z-index:9;padding:12px 18px;background:var(--ink);color:var(--bg)}.skip:focus{left:0}:focus-visible{outline:3px solid var(--acc);outline-offset:3px}.vh{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.pr>*{margin:0}.pr>*+*{margin-top:1.15em}.pr>*+h2,.pr>*+h3,.pr>*+h1{margin-top:2.1em}.pr h1,.pr h2{font-size:1.4em}.pr h3{font-size:1.18em}.pr h4{font-size:1em}.pr figure{margin:2em 0}.pr figcaption,figcaption{margin-top:.6em;font-size:.84em;color:var(--sub)}.pr blockquote{margin:1.7em 0;padding-left:1.2em;border-left:3px solid var(--acc);color:var(--sub)}.pr pre{overflow:auto;padding:16px 18px;background:var(--soft);font-size:.84em;line-height:1.7}.pr code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:.92em}.pr table{display:block;overflow-x:auto;border-collapse:collapse;font-size:.94em}.pr th,.pr td{padding:.55em .9em;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}.pr hr{border:0;border-top:1px solid var(--line);margin:2.6em 0}.pr .callout{padding:1em 1.2em;background:var(--soft)}.pr li+li{margin-top:.3em}.pr .tasks{list-style:none;padding-left:.2em}.pr .task input{width:1.05em;height:1.05em;margin:0 .5em 0 0;vertical-align:-.12em;accent-color:var(--acc)}.pr .done .t{color:var(--sub)}.pr summary{cursor:pointer;font-weight:600}.pr video,.pr audio{max-width:100%}.pr .math-block{overflow-x:auto}.pr a{color:var(--acc-t)}
.wiki{text-decoration:none;border-bottom:1px solid color-mix(in srgb,var(--acc) 45%,transparent)}span.wiki{border:0}.pr .wiki{color:var(--acc-t)}.pr span.wiki{color:inherit}.ft{font-size:.84em;color:var(--sub)}@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important;scroll-behavior:auto!important}}`;
const P = (id, name, bg, ink, sub, line, acc, soft) => ({ id, name, bg, ink, sub, line, acc, soft });
export const pal = P;

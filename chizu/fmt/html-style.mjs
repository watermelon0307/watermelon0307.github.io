// 單檔網頁的樣式。獨立打開也要好看：不連外部字型、不用程式，深淺色跟著系統，列印時變成白底黑字。
import { PALETTE } from './palette.mjs';
import { SIZES, FACES, letterCss } from './letters.mjs';

const each = (fn) => Object.entries(PALETTE).map(([name, p]) => fn(name, p)).join('');
const LIGHT = `--bg:#fff9ed;--card:#ffffff;--soft:#f8f3e9;--ink:#443b32;--ink2:#6a5f54;--line:rgba(68,59,50,.19);--accent:#e9af63;--link:#72510e;--mark:#ffe9ae;--note:#326581;--tip:#4c7034;--warn:#8a560c;--idea:#5b4a86;--quote:#5d5046;${each((n, p) => `--c-${n}:${p.text};--b-${n}:${p.bg};`)}`;
const DARK = `--bg:#0f0e0d;--card:#1b1a18;--soft:#262421;--ink:#f7f2e9;--ink2:#bdb5aa;--line:rgba(255,250,240,.19);--accent:#e9af63;--link:#ffdf8f;--mark:#5a4a22;--note:#9fc8e0;--tip:#b0cf8d;--warn:#f0bf6c;--idea:#d3c6ee;--quote:#d8ccbf;${each((n, p) => `--c-${n}:${p.textDark};--b-${n}:${p.dark};`)}`;

export const COLOR_CLASSES = each((n) => `.c-${n}{color:var(--c-${n})}.bg-${n}{background:var(--b-${n});border-radius:4px;padding:0 .15em}`);

const LETTER_CLASSES = [...Object.keys(SIZES).map((size) => `.s-${size}{${letterCss({ size })}}`), ...Object.keys(FACES).map((font) => `.f-${font}{${letterCss({ font })}}`)].join('');

export const PAGE_STYLE = (theme) => `
:root{color-scheme:light;${LIGHT}}
${theme === 'auto' ? `@media screen{:root{color-scheme:light dark}}@media screen and (prefers-color-scheme:dark){:root{${DARK}}}` : theme === 'dark' ? `@media screen{:root{color-scheme:dark;${DARK}}}` : ''}
@page{margin:18mm 17mm 20mm}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;scroll-behavior:smooth}
body{margin:0;background:var(--bg);color:var(--ink);font:400 17px/1.85 -apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC","Microsoft JhengHei","Segoe UI",sans-serif;overflow-wrap:break-word;line-break:strict}
.page{max-width:46rem;margin:0 auto;padding:clamp(28px,7vw,72px) clamp(20px,5vw,32px) 96px}
.head{margin-bottom:2.2em;padding-bottom:1.3em;border-bottom:1px solid var(--line)}
.head h1{font-size:clamp(1.7rem,5vw,2.3rem);line-height:1.35;margin:0;letter-spacing:.01em}
.meta{margin:.7em 0 0;color:var(--ink2);font-size:.875rem;display:flex;flex-wrap:wrap;gap:.2em 1em}
h1,h2,h3,h4,h5,h6{line-height:1.45;margin:2em 0 .7em;font-weight:700;scroll-margin-top:1.2em}
h1{font-size:1.65em}h2{font-size:1.4em}h3{font-size:1.2em}h4{font-size:1.06em}h5,h6{font-size:1em;color:var(--ink2)}
h1+h2,h2+h3,h3+h4{margin-top:.9em}
main>:first-child{margin-top:0}
p,ul,ol,dl,blockquote,figure,pre,table,details,.callout,.cols,.card,.math-block{margin:0 0 1.1em}
a{color:var(--link);text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:.22em}
a:hover{text-decoration-thickness:2px}
ul,ol{padding-left:1.6em}li{margin:.28em 0}li>p,li>ul,li>ol{margin:.28em 0}li::marker{color:var(--accent)}
ul.tasks{list-style:none;padding-left:.1em}
.task{position:relative;padding-left:1.75em}
.task>input{appearance:none;-webkit-appearance:none;position:absolute;left:0;top:.38em;width:1.1em;height:1.1em;margin:0;border:1.5px solid var(--ink2);border-radius:5px;opacity:1}
.task>input:checked{border-color:var(--accent);background:var(--accent) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='m4 8.4 2.7 2.7L12 5.4' fill='none' stroke='%23443b32' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center/100% no-repeat}
.done>.t{color:var(--ink2);text-decoration:line-through;text-decoration-color:var(--line)}
time.due,.tag{font-size:.85em;color:var(--ink2);background:var(--soft);border-radius:99px;padding:.1em .6em;white-space:nowrap}
.tag{color:var(--link)}
blockquote{padding:.1em 0 .1em 1.1em;border-left:4px solid var(--accent);color:var(--ink2)}
blockquote>:last-child,.callout>:last-child,details>:last-child,td>:last-child{margin-bottom:0}
.callout{--c:var(--note);background:color-mix(in srgb,var(--c) 11%,var(--card));border:1px solid color-mix(in srgb,var(--c) 34%,transparent);border-radius:14px;padding:.95em 1.15em .95em 3em;position:relative}
.callout>svg{position:absolute;left:1em;top:1.2em;width:1.25em;height:1.25em;color:var(--c)}
.tip{--c:var(--tip)}.warn{--c:var(--warn)}.idea{--c:var(--idea)}.quote{--c:var(--quote)}
details{border:1px solid var(--line);border-radius:12px;background:var(--card);padding:.7em 1.1em}
summary{cursor:pointer;font-weight:600}details[open]>summary{margin-bottom:.6em}
hr{border:0;height:1px;background:var(--line);margin:2.4em auto}
hr.dots{height:auto;background:none;text-align:center}hr.dots::before{content:"· · ·";color:var(--accent);letter-spacing:.6em}
code,kbd,pre{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,"Noto Sans Mono CJK TC",monospace}
code{font-size:.88em;background:var(--soft);border-radius:5px;padding:.12em .38em}
pre{font-size:.86em;line-height:1.65;background:var(--soft);border:1px solid var(--line);border-radius:12px;padding:1em 1.15em;overflow:auto;tab-size:4}
pre code{font-size:1em;background:none;padding:0}
pre.terminal{background:#3b332b;color:#fffaf0;border-color:#3b332b}
kbd{font-size:.8em;border:1px solid var(--line);border-bottom-width:2px;border-radius:6px;padding:.1em .45em;background:var(--card)}
mark{background:var(--mark);color:inherit;border-radius:3px;padding:0 .12em}
math{font-family:"STIX Two Math","Cambria Math","Latin Modern Math","Noto Sans Math",math}.math-block{overflow-x:auto;overflow-y:hidden;font-size:1.1em}
.tbl{overflow-x:auto;margin:0 0 1.1em}.tbl table{margin:0}
table{border-collapse:collapse;min-width:min(100%,24rem);font-size:.95em;line-height:1.65}
th,td{border:1px solid var(--line);padding:.5em .8em;vertical-align:top;text-align:left}th{background:var(--soft);font-weight:600}
figure{text-align:center}img,video{max-width:100%;height:auto;border-radius:12px}figure img{display:block;margin:0 auto}audio{width:100%}
figcaption{margin-top:.55em;color:var(--ink2);font-size:.875rem;line-height:1.6}
.gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:12px}.gallery figure{margin:0}.gallery img{width:100%;aspect-ratio:4/3;object-fit:cover}
.card{display:block;border:1px solid var(--line);border-radius:12px;background:var(--card);padding:.75em 1.05em;text-decoration:none;color:inherit}.card small{display:block;color:var(--ink2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}a.card:hover{border-color:var(--accent)}
.cols{display:flex;flex-wrap:wrap;gap:0 1.8em}.cols>div{min-width:min(100%,14rem)}
.toc{margin:-.8em 0 2.4em;font-size:.92em}.toc ul{list-style:none;padding:0;margin:0}.toc li{margin:0}.toc a{display:block;padding:.18em 0;color:var(--ink2);text-decoration:none}.toc a:hover{color:var(--ink);text-decoration:underline}.toc .l2{padding-left:1em}.toc .l3{padding-left:2em}
.footnotes{margin-top:3em;padding-top:1em;border-top:1px solid var(--line);font-size:.9em;color:var(--ink2)}
sup a{text-decoration:none;padding:0 .15em}
${COLOR_CLASSES}${LETTER_CLASSES}
@media screen and (min-width:1180px){.has-toc .page{max-width:66rem;display:grid;grid-template-columns:15rem minmax(0,1fr);column-gap:3.5rem}.has-toc .page>*{grid-column:2}.has-toc .toc{grid-column:1;grid-row:1/span 3;position:sticky;top:0;align-self:start;max-height:100vh;overflow:auto;margin:0;padding:.7em 0 40px}.has-toc .toc details{border:0;background:none;padding:0}}
@media (max-width:560px){body{font-size:16px}pre{border-radius:10px;padding:.85em .95em}}
@media print{:root{--bg:#fff;--card:#fff;--soft:#f8f3e9;--ink:#1d1a17;--ink2:#5a5148;--line:#d8cfbf}body{font-size:11pt;line-height:1.7;background:#fff}.page{max-width:none;padding:0}.toc{display:none}a{color:inherit}pre,code{white-space:pre-wrap;overflow-wrap:anywhere}pre.terminal{background:#f8f3e9;color:#1d1a17;border-color:#d8cfbf}h1,h2,h3,h4,h5,h6{break-after:avoid}figure,.callout,.card,tr,.gallery figure{break-inside:avoid}pre{break-inside:auto}.tbl{overflow:visible}img{max-height:22cm}thead{display:table-header-group}audio,video{display:none}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
`.replace(/\n+/g, '\n').trim();

// 提示框的五個小圖示（單色線條，顏色跟著提示框）
const icon = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const TONE_ICON = {
  note: icon('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.6v.1"/>'),
  tip: icon('<circle cx="12" cy="12" r="9"/><path d="m8 12.4 2.8 2.8L16 9.6"/>'),
  warn: icon('<path d="M12 4 2.9 19.5h18.2z"/><path d="M12 10v4.2M12 17v.1"/>'),
  idea: icon('<path d="M9.2 17.2h5.6M10.2 20.4h3.6M12 3.6a5.9 5.9 0 0 0-3.4 10.7c.5.4.6.9.6 1.5h5.6c0-.6.1-1.1.6-1.5A5.9 5.9 0 0 0 12 3.6z"/>'),
  quote: icon('<path d="M10 7H5.5v5.5H10zM10 12.5c0 2.6-1.2 4-3.6 4.6M18.5 7H14v5.5h4.5zM18.5 12.5c0 2.6-1.2 4-3.6 4.6"/>')
};

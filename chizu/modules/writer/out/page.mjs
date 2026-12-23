// 列印（存成 PDF）用的整份網頁：封面、目錄、每章換頁、明體、段首空兩格，也可以直排。頁碼與頁首由 fmt/print 加。
import { blocksToHtml } from '../../../fmt/html.mjs';
import { escapeHtml } from '../../../fmt/chars.mjs';

const SERIF = "'Songti TC','Noto Serif TC','Noto Serif CJK TC','PMingLiU',Georgia,serif";
// 直排寫在 body：寫在 html 的話，頁首和頁碼也會跟著轉成直的
const css = ({ vertical, indent, size, lead, breaks }) => `
html { background: #fff; } body { ${vertical ? 'writing-mode: vertical-rl;' : ''} margin: 0; color: #1d1a17; font: ${size}pt/${lead} ${SERIF}; text-align: justify; line-break: strict; }
p { margin: 0; ${indent ? 'text-indent: 2em;' : 'margin-block-end: .7em;'} } h1, h2, h3, h4 { font-weight: 700; line-height: 1.5; text-indent: 0; }
.wb-cover { ${vertical ? 'block-size: 96vw;' : 'block-size: 90vh;'} display: flex; flex-direction: column; justify-content: center; align-items: center; break-after: page; text-align: center; } .wb-cover h1 { margin: 0 0 .6em; font-size: 2.1em; } .wb-cover p { margin: 0; text-indent: 0; font-size: 1.1em; }
.wb-toc { break-after: page; } .wb-toc h2 { margin-block: 0 1.2em; font-size: 1.3em; text-align: ${vertical ? 'start' : 'center'}; } .wb-toc a { display: block; color: inherit; text-decoration: none; padding-block: .25em; } .wb-toc a.is-sub { padding-inline-start: 2em; }
.wb-ch { ${breaks ? 'break-before: page;' : 'margin-block-start: 2.4em;'} } .wb-ch:first-of-type { break-before: auto; margin-block-start: 0; } .wb-ch > h1 { margin-block: ${breaks ? '1.6em 1.8em' : '0 1em'}; font-size: 1.45em; text-align: ${vertical || !breaks ? 'start' : 'center'}; } .wb-ch.is-vol { display: flex; flex-direction: column; justify-content: center; align-items: center; min-block-size: ${vertical ? '80vw' : '70vh'}; }
.wb-ch h2 { font-size: 1.2em; margin-block: 1.4em .6em; } .wb-ch h3 { font-size: 1.05em; margin-block: 1.2em .5em; } [style*="center"] { text-indent: 0; margin-block: 1em; } [style*="right"] { text-indent: 0; }
blockquote { margin: 1em 0; margin-inline-start: 2em; } blockquote p, li p, td p, th p, .is-refs p { text-indent: 0; } .is-refs p { padding-inline-start: 2em; text-indent: -2em; margin-block-end: .5em; }
ul:has(> li > input[type=checkbox]) { list-style: none; padding-inline-start: 0; } li > input[type=checkbox] { margin-inline-end: .5em; } table { border-collapse: collapse; width: 100%; font-size: .9em; } th, td { padding: .4em .6em; border: 1px solid #bbb; text-align: start; vertical-align: top; } img { max-width: 100%; } figure { margin: 1em 0; text-align: center; } figcaption { font-size: .85em; } hr { border: 0; border-block-start: 1px solid #bbb; margin: 1.4em 0; } a { color: inherit; } .footnotes { margin-block-start: 2em; border-block-start: 1px solid #bbb; font-size: .85em; } .footnotes p { text-indent: 0; } .footnote-backref { display: none; } pre { white-space: pre-wrap; font-size: .85em; }`;
/** options：{ author, vertical, indent, size 幾點, lead 行距, cover, contents, breaks, asset(blobId)→網址 } */
export function bookPage(book, sections, { author = '', vertical = false, indent = true, size = 11.5, lead = 1.9, cover = true, contents = true, breaks = true, asset } = {}) {
  const title = book.title || '未命名', named = sections.filter((s) => s.title), deep = sections.some((s) => s.level === 0);
  const front = cover ? `<section class="wb-cover"><h1>${escapeHtml(title)}</h1>${author ? `<p>${escapeHtml(author)}</p>` : ''}</section>` : `<h1 style="font-size:1.8em;margin-block:0 ${author ? '.3em' : '1.2em'}">${escapeHtml(title)}</h1>${author ? `<p style="text-indent:0;margin-block-end:2em">${escapeHtml(author)}</p>` : ''}`;
  const toc = contents && named.length > 1 ? `<nav class="wb-toc"><h2>目錄</h2>${named.map((s) => `<a href="#p-${s.id}"${deep && s.level ? ' class="is-sub"' : ''}>${escapeHtml(s.title)}</a>`).join('')}</nav>` : '';
  const body = sections.map((s) => `<section class="wb-ch${s.type === 'volume' && !s.blocks.length ? ' is-vol' : ''}${s.type === 'refs' ? ' is-refs' : ''}" id="p-${s.id}">${s.title ? `<h1>${escapeHtml(s.title)}</h1>` : ''}${blocksToHtml({ blocks: s.blocks }, { asset })}</section>`).join('\n');
  return `<!DOCTYPE html>\n<html lang="zh-Hant-TW"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>${css({ vertical, indent, size, lead, breaks })}</style></head><body>${front}${toc}${body}</body></html>`;
}

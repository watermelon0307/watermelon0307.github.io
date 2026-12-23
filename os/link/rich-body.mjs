// 一段聊天文字 → 節點：有排版就排，沒有就照原樣，只把網址變成可以按的。泡泡、預覽、長圖共用，看到的才會一樣。
import { h } from '../social/kit.mjs';
import { md } from '../social/markdown.mjs';
import { shield, links } from './format.mjs';
const linked = (text) => links(text).map((x) => (typeof x === 'string' ? x : h('a.lkr-a', { href: x.href, target: '_blank', rel: 'noopener noreferrer', 'data-no-hans': '' }, x.text)));
export function body(text) { const src = shield(text); return src === null ? h('span.lkr-t', linked(text)) : h('div.md.chat.lkr-t', md(src, { chat: true })); }

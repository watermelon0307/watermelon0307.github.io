// 純文字：段首空格、段落之間空行、引號樣式、拆成好幾則。各平台的規定常常變，所以給的是「貼上去好不好讀」的選項，不寫死平台。
import { inlineText, blocksToText } from '../../../fmt/blocks.mjs';

export const WAYS = [
  { id: 'web', name: '網頁連載', sub: '段落之間空一行', opts: { indent: false, gap: true, quote: 'corner' } },
  { id: 'paper', name: '投稿、列印', sub: '段首空兩格，不空行', opts: { indent: true, gap: false, quote: 'corner' } },
  { id: 'post', name: '社群貼文', sub: '太長就拆成好幾則', opts: { indent: false, gap: true, quote: 'corner', cut: 500 } }
];
const FLAT = new Set(['paragraph', 'quote', 'callout', 'toggle']);
function linesOf(b, opt) {
  if (b.type === 'divider') return ['＊'];
  if (b.type === 'heading') return [inlineText(b.content || '')];
  if (!FLAT.has(b.type)) return [blocksToText([b])];
  const mid = b.align === 'center'; return inlineText(String(b.content || '').replace(/^\[\^([^\]]+)\]:\s*/, '［$1］').replace(/\[\^([^\]]+)\]/g, '［$1］')).split('\n').map((l) => { const t = l.replace(/^[\s\u3000]+|\s+$/g, ''); return t && opt.indent && !mid ? '　　' + t : mid && t === '＊' ? (opt.indent ? '　　　　＊' : '＊') : t; });
}
const curly = (s) => s.replace(/「/g, '“').replace(/」/g, '”').replace(/『/g, '‘').replace(/』/g, '’');
export function toPlain(sections, opt = {}) {
  const gap = opt.gap ? '\n\n' : '\n', all = sections.map((s) => [s.title, s.blocks.flatMap((b) => linesOf(b, opt)).filter(Boolean).join(gap)].filter(Boolean).join('\n\n')).filter(Boolean).join('\n\n\n');
  return opt.quote === 'curly' ? curly(all) : all;
}
/** 拆成一則最多 size 個字：先在段落斷，段落太長在句子斷，最後才硬切 */
export function cutPosts(text, size = 500, { number = true } = {}) {
  const room = size - (number ? 8 : 0), out = []; let now = '';
  const len = (s) => [...s].length, push = () => { if (now.trim()) out.push(now.trim()); now = ''; };
  const add = (piece, glue) => { if (now && len(now) + len(glue) + len(piece) > room) push(); now += (now ? glue : '') + piece; };
  for (const p of String(text).split(/\n{2,}/).map((x) => x.trim()).filter(Boolean)) {
    if (len(p) <= room) { add(p, '\n\n'); continue; }
    let first = true;
    for (const s of p.match(/[^。！？!?\n]+[。！？!?\n]*[」』）”’]*/g) || [p]) { const c = [...s]; for (let i = 0; i < c.length; i += room) { add(c.slice(i, i + room).join(''), first ? '\n\n' : ''); first = false; } }
  }
  push();
  return number && out.length > 1 ? out.map((t, i) => `${t}\n\n（${i + 1}/${out.length}）`) : out;
}

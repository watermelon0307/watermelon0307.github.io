// 匯出之前先把整本攤成一節一節：[{ id, type, level, title, blocks }]。小說的場景併回那一章，劇本換成看得懂的排法，引用變成文字。
import { flat, childrenOf } from '../tree.mjs';
import { newBlockId } from '../../../fmt/blocks.mjs';
import { toBlocks, styleOf } from '../script/format.mjs';
import { plainCites, citedIds, formatRef, sortRefs, refTitle } from '../cite.mjs';

const DIGIT = '零一二三四五六七八九';
/** 1 → 一，21 → 二十一，105 → 一百零五 */
export function cnNo(n) {
  if (n < 10) return DIGIT[n]; if (n < 20) return '十' + (n % 10 ? DIGIT[n % 10] : ''); if (n < 100) return DIGIT[Math.floor(n / 10)] + '十' + (n % 10 ? DIGIT[n % 10] : ''); if (n >= 1000) return String(n);
  const r = n % 100; return DIGIT[Math.floor(n / 100)] + '百' + (!r ? '' : r < 10 ? '零' + DIGIT[r] : r < 20 ? '一' + cnNo(r) : cnNo(r));
}
const UNIT = { novel: ['卷', '章'], script: ['部', '集'], article: ['篇', '章'] }, NAMED = /^\s*(?:第\s*[0-9０-９零〇一二三四五六七八九十百千兩]+\s*[卷部篇章回節幕集話場]|序|楔子|前言|後記|尾聲|番外|終章|附錄|chapter\s+\d+)/i;
/** 使用者自己寫了「第三章」就不再加一次 */
export function nameOf(part, no, form = 'novel', style) {
  const t = (part.title || '').trim(); if (NAMED.test(t)) return t;
  const unit = part.type === 'volume' ? UNIT[form][0] : form === 'script' ? styleOf(style).part : UNIT[form][1]; return `第${cnNo(no)}${unit}${t ? '　' + t : ''}`;
}
export const BREAK = '＊';
const para = (content, more) => ({ id: newBlockId(), type: 'paragraph', content, indent: 0, ...more });
const usable = (blocks) => { const list = (blocks || []).map((b) => (b.content?.includes('](cite:') ? { ...b, content: plainCites(b.content) } : b)); while (list.length && list[list.length - 1].type === 'paragraph' && !(list[list.length - 1].content || '').trim()) list.pop(); return list; };
/** options：{ only:Set 只要這幾章, layout 劇本排法, numbered 加上第幾章, plain 不加書目 } */
export function sectionsOf(book, parts, { only, layout = 'tw', numbered = true } = {}) {
  const rows = flat(parts), out = [], chapters = rows.filter((r) => r.part.type === 'chapter');
  for (const { part, no } of rows) {
    if (part.type === 'scene' && parts.some((p) => p.id === part.parentId)) continue; if (only && !only.has(part.id)) { if (part.type !== 'volume' || !childrenOf(parts, part.id).some((c) => only.has(c.id))) continue; }
    const named = numbered && book.form !== 'article' && !(chapters.length === 1 && part.type === 'chapter') ? nameOf(part, no, book.form, book.style) : (part.title || '').trim();
    if (book.form === 'script') { out.push({ id: part.id, type: part.type, level: part.type === 'volume' ? 0 : 1, title: named, blocks: toBlocks(part.blocks, { style: book.style, layout, shots: part.shots }) }); continue; }
    const scenes = childrenOf(parts, part.id).filter((c) => c.type === 'scene').map((s) => usable(s.blocks)).filter((b) => b.length), blocks = usable(part.blocks);
    scenes.forEach((s, i) => { if (i || blocks.length) blocks.push(para(BREAK, { align: 'center' })); blocks.push(...s); });
    out.push({ id: part.id, type: part.type, level: part.type === 'volume' ? 0 : 1, title: named, blocks });
  }
  const cited = new Set(parts.flatMap((p) => citedIds(p.blocks))), refs = (book.refs || []).filter((r) => cited.has(r.id) || (book.form === 'article' && book.allRefs));
  if (refs.length) out.push({ id: 'refs', type: 'refs', level: 1, title: refTitle(book.citeStyle || 'apa', /[\u3400-\u9fff]/.test(book.title || '') || refs.some((r) => /[\u3400-\u9fff]/.test(r.title))), blocks: sortRefs(refs).map((r) => para(formatRef(r, book.citeStyle || 'apa'), { hang: true })) });
  return out;
}
/** 接成一份：章名變成標題。文章只有一節而且沒有章名時，內文自己的標題就是章節 */
export function joined(sections) {
  const deep = sections.some((s) => s.level === 0), out = [];
  for (const s of sections) { const level = deep ? s.level + 1 : 1; if (s.title) out.push({ id: s.id, type: 'heading', level, content: s.title, indent: 0 }); for (const b of s.blocks) out.push(b.type === 'heading' && s.title ? { ...b, level: Math.min(6, (b.level || 1) + level) } : b); }
  return out;
}
export const fileName = (s) => (String(s || '').replace(/[\\/:*?"<>|\n\r\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || '未命名').replace(/^\.+|\.+$/g, '');

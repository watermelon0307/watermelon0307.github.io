// 匯入：Word、TXT（自動分章）、Markdown、EPUB、Fountain、這裡自己匯出的 JSON。
//   readBook({ name, bytes }) → { title, author, form, style, line, parts:[{ type, title, blocks, kids? }], images:[{ id, name, mime, bytes }], warnings:[文字], extra }
import { newBlockId, inlineText } from '../../fmt/blocks.mjs';
import { chapterTitle } from '../../fmt/txt.mjs';
import { fromFountain, looksFountain } from './script/fountain.mjs';

export class BookError extends Error {}
const P = (content, more) => ({ id: newBlockId(), type: 'paragraph', content, indent: 0, ...more }), nameOf = (s) => String(s || '').replace(/\.[^.]+$/, '').trim();
const paras = (text) => String(text || '').split('\n').map((l) => l.replace(/^[\s\u3000]+|\s+$/g, '')).filter(Boolean).map((l) => P(l));
const trim = (blocks) => { const l = [...blocks], blank = (b) => b && b.type === 'paragraph' && !(b.content || '').trim(); while (blank(l[0])) l.shift(); while (blank(l[l.length - 1])) l.pop(); return l; };
export function decode(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes); if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b); if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { try { return new TextDecoder('big5').decode(b); } catch { return new TextDecoder().decode(b); } }
}
/** 一長串區塊依標題切成章。最淺那一層只有一個（多半是書名）就用下一層；兩層都很多就是卷和章；沒有標題就找「第一章」這種行 */
export function cutChapters(blocks, { form = 'novel' } = {}) {
  const heads = blocks.filter((b) => b.type === 'heading' && inlineText(b.content || '').trim()), levels = [...new Set(heads.map((b) => b.level || 1))].sort(), count = (l) => heads.filter((b) => (b.level || 1) === l).length;
  if (form === 'article') return [{ type: 'chapter', title: '', blocks: trim(blocks) }];
  let title = '', chap = levels[0], vol = null; const named = (l, kind) => heads.filter((b) => (b.level || 1) === l && chapterTitle(inlineText(b.content))?.level === kind).length, spoken = levels.find((l) => named(l, 1));
  if (spoken) { chap = spoken; vol = levels.filter((l) => l < spoken && named(l, 0)).pop() ?? null; const top = heads[0]; if ((top.level || 1) < chap && (top.level || 1) !== vol) title = inlineText(top.content); }          // 自己寫了「第一章」的最準
  else if (levels.length > 1 && count(levels[0]) === 1 && blocks.find((b) => (b.content || '').trim())?.level === levels[0]) { title = inlineText(heads[0].content); chap = levels[1]; if (levels[2] && count(levels[1]) > 1 && count(levels[2]) > count(levels[1])) { vol = levels[1]; chap = levels[2]; } }
  else if (levels.length > 1 && count(levels[0]) > 1 && count(levels[1]) > count(levels[0])) { vol = levels[0]; chap = levels[1]; }
  // Word 的目錄會跟著進來：正文開始之前、和章名一樣的那幾行不要
  const start = blocks.findIndex((b) => b.type === 'heading'), names = new Set(heads.map((b) => inlineText(b.content).trim())); blocks = blocks.filter((b, i) => { if (i >= start || b.type !== 'paragraph') return true; const t = inlineText(b.content || '').replace(/[\s.…·]*\d*\s*$/, '').trim(); return t && !/^(?:目錄|目次|contents)$/i.test(t) && !names.has(t) && !names.has(inlineText(b.content).trim()); });
  const isHead = (b) => { const t = inlineText(b.content || '').trim(); if (b.type === 'heading') return (b.level || 1) === vol ? 0 : (b.level || 1) === chap ? 1 : null; if (heads.length || b.type !== 'paragraph') return null; const hit = chapterTitle(t); return hit ? hit.level : null; };
  const out = []; let now = null, home = null;
  for (const b of blocks) {
    if (title && b === heads[0]) continue; const at = isHead(b), t = inlineText(b.content || '').trim();
    if (at === 0) { home = { type: 'volume', title: t, blocks: [], kids: [] }; now = home; out.push(home); } else if (at === 1) { now = { type: 'chapter', title: t, blocks: [] }; (home ? home.kids : out).push(now); }
    else { if (!now) { if (b.type === 'paragraph' && !t) continue; now = { type: 'chapter', title: '', blocks: [] }; out.push(now); } now.blocks.push(b); }
  }
  for (const p of out) { p.blocks = trim(p.blocks); for (const k of p.kids || []) k.blocks = trim(k.blocks); }
  return Object.assign(out, { bookTitle: title });
}
// 封面頁讀進來只剩一行作者名：那不是一章
const onlyName = (p, author) => p && !p.title && !p.kids && p.type === 'chapter' && p.blocks?.length === 1 && [author, `作者：${author}`, `${author}　著`].includes(inlineText(p.blocks[0].content || '').trim());
const plain = (r) => { const out = { author: '', form: 'novel', style: null, images: [], warnings: [], ...r }; if (out.author && out.parts?.length > 1 && onlyName(out.parts[0], out.author)) out.parts = out.parts.slice(1); return out; };
export function readScript(text, name = '') { const f = fromFountain(text); return plain({ title: f.title || nameOf(name), author: f.author, form: 'script', style: f.style, parts: f.parts.map((p) => ({ type: 'chapter', title: p.title, blocks: p.blocks })) }); }
export async function readBook({ name = '', bytes, form }) {
  const ext = (/\.([a-z0-9]+)$/i.exec(name)?.[1] || '').toLowerCase(), title = nameOf(name), b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes); if (!b.length) throw new BookError('這個檔案是空的。');
  if (ext === 'docx' || ext === 'doc') { const { docxToBlocks } = await import('../../fmt/docx.mjs'), d = docxToBlocks(b), parts = cutChapters(d.blocks, { form }); return plain({ title: d.title || parts.bookTitle || title, author: d.meta?.author || '', form: form || 'novel', parts, images: d.images, warnings: d.warnings }); }
  if (ext === 'epub') {
    const [{ readEpub }, { htmlToBlocks }] = await Promise.all([import('../../fmt/epub.mjs'), import('../../fmt/html.mjs')]), e = await readEpub(b), names = new Map((e.toc || []).map((t) => [t.chapter, t.title]));
    const parts = e.chapters.map((c) => { let blocks = c.html ? htmlToBlocks(c.html) : paras(c.text); blocks = blocks.blocks || blocks; const t = names.get(c.id) || c.title || ''; if (blocks[0]?.type === 'heading' && (!t || inlineText(blocks[0].content) === t)) blocks = blocks.slice(1); return { type: 'chapter', title: t, blocks: trim(blocks) }; }).filter((p) => p.blocks.length);
    return plain({ title: e.meta?.title || title, author: [].concat(e.meta?.author || e.meta?.creator || '').join('、'), parts, warnings: ['圖片沒有一起帶進來'].filter(() => /<img/i.test(e.chapters.map((c) => c.html || '').join(''))) });
  }
  const text = decode(b).replace(/^\ufeff/, '');
  if (ext === 'json') { let j; try { j = JSON.parse(text); } catch { throw new BookError('這個 JSON 檔讀不出來，可能沒有下載完整。'); } if (j?.format !== 'chizu-book') throw new BookError('這不是從寫作室匯出的檔案。'); return plain({ ...j.book, parts: j.parts, extra: j.book }); }
  if (ext === 'fountain' || ext === 'spmd' || looksFountain(text)) return readScript(text, name);
  if (ext === 'md' || ext === 'markdown') { const { mdToBlocks } = await import('../../fmt/md.mjs'), blocks = mdToBlocks(text), list = blocks.blocks || blocks, parts = cutChapters(list, { form }); return plain({ title: parts.bookTitle || title, form: form || 'novel', parts }); }
  if (form === 'article') return plain({ title, form, parts: [{ type: 'chapter', title: '', blocks: paras(text) }] });
  const { txtToChapters } = await import('../../fmt/txt.mjs'), t = txtToChapters(b, { name }), parts = [], vols = new Map((t.toc || []).filter((x) => x.depth === 0 && chapterTitle(x.title)?.level === 0).map((x) => [x.chapter, x.title])); let home = null;
  for (const c of t.chapters) {
    const lines = paras(c.text), head = c.title || '', only = t.chapters.length === 1 && !chapterTitle(head); if (lines[0] && inlineText(lines[0].content) === head) lines.shift();
    if (vols.has(c.id)) { home = { type: 'volume', title: vols.get(c.id), blocks: [], kids: [] }; parts.push(home); if (vols.get(c.id) === head) { home.blocks = lines; continue; } }
    (home ? home.kids : parts).push({ type: 'chapter', title: only ? '' : head, blocks: lines });
  }
  return plain({ title: t.meta?.title || title, author: t.meta?.author || '', parts });
}
export const countParts = (parts) => parts.reduce((n, p) => n + (p.type === 'chapter' ? 1 : 0) + (p.kids?.length || 0), 0);

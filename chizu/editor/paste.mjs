// 剪貼簿、拖進來的檔案 → 區塊。
//   readClipboard({ html, text, files }, { plain }) → { blocks, link? }　　filesToBlocks(files) → blocks
import { newBlock, cloneBlocks, toBlocks } from '../fmt/blocks.mjs';
import { blobs } from '../core/blobs.mjs';
import { fromText } from './inline.mjs';

const para = (t) => newBlock('paragraph', { content: fromText(t) });
export const looksMarkdown = (t) => { let n = 0; for (const re of [/^#{1,6} \S/m, /^\s*[-*+] \[[ xX]\] /m, /^```/m, /^\|.+\|\s*\n\|[\s:|-]+\|/m, /^> \S/m, /\*\*[^*\n]+\*\*/, /\[[^\]\n]+\]\((?:https?:|#|\/)[^)\n]*\)/, /^\s*[-*+] \S.*\n\s*[-*+] \S/m, /^\s*1[.)] \S.*\n\s*2[.)] /m, /^---\s*$/m, /\[\[[^\]\n]+\]\]/, /`[^`\n]+`/]) if (re.test(t)) n++; return n; };
const isUrl = (t) => /^https?:\/\/[^\s<>"]+$/i.test(t);
function table(t) { const rows = t.replace(/\n+$/, '').split('\n').map((l) => l.split('\t')), w = rows[0].length; return rows.length > 1 && w > 1 && rows.every((r) => r.length === w) ? rows : null; }

export async function readClipboard({ html = '', text = '', files = [] }, { plain } = {}) {
  text = text.replace(/\r\n?/g, '\n'); const one = text.trim();
  if (!plain) {
    const own = /data-chizu="([^"]+)"/.exec(html); if (own) { try { const l = toBlocks(JSON.parse(decodeURIComponent(own[1]))); if (l.length) return { blocks: cloneBlocks(l) }; } catch { /* 內容不完整就照一般 HTML 讀 */ } }
    if (files.length && (!one || !html || /^\s*(?:<[^>]+>\s*)*<img[^>]*>(?:\s*<[^>]+>)*\s*$/i.test(html.replace(/<!--[\s\S]*?-->/g, '')))) return { blocks: await filesToBlocks(files) };
    if (isUrl(one)) return { link: one, blocks: [para(one)] };
    // 從程式碼編輯器複製的：HTML 裡全是上色用的標籤，要的是原文
    if (/vscode-|data-vscode|class="monaco|font-family:[^;"]*(?:Consolas|Menlo|Monaco|JetBrains|Fira Code)/i.test(html) && one.includes('\n') && !/<(?:h[1-6]|table|ul|ol)\b/i.test(html)) return { blocks: [newBlock('code', { content: text.replace(/\n$/, ''), lang: guess(text) })] };
    const md = looksMarkdown(text), rich = /<(?:h[1-6]|li|table|blockquote|strong|b|em|i|a|img|pre|hr)\b/i.test(html.replace(/<b [^>]*docs-internal-guid[^>]*>/i, ''));
    if (html && (rich || !md)) { const { htmlToBlocks } = await import('../fmt/html-read.mjs'), l = htmlToBlocks(html); if (l.length && l.some((b) => b.type !== 'paragraph' || b.content)) return { blocks: l }; }
    if (md) { const { mdToBlocks } = await import('../fmt/md.mjs'), l = mdToBlocks(text, { keepTitle: true }).blocks; if (l.length) return { blocks: l }; }
    const t = table(text); if (t) return { blocks: [newBlock('table', { rows: t.map((r) => r.map((c) => fromText(c.trim()))) })] };
  }
  if (!text) return files.length ? { blocks: await filesToBlocks(files) } : null;
  if (!text.includes('\n')) return { blocks: [para(text)] };
  return { blocks: text.split('\n').filter((l, i, a) => l.trim() || (i && a[i - 1].trim() && i < a.length - 1 && false)).map((l) => { const n = /^[\t ]*/.exec(l)[0].replace(/\t/g, '  ').length; return newBlock('paragraph', { content: fromText(l.trim()), indent: Math.min(6, n >> 1) }); }).map((b, i, a) => ({ ...b, indent: Math.max(0, b.indent - Math.min(...a.map((x) => x.indent))) })) };
}
const guess = (t) => (/^\s*[{[]/.test(t) && /["\]}]\s*$/.test(t) ? 'json' : /<\/?[a-z][\w-]*[^>]*>/i.test(t) ? 'html' : /\b(?:const|let|=>|function|import .* from)\b/.test(t) ? 'js' : /^\s*(?:def|import|from|class) /m.test(t) ? 'python' : /[.#]?[\w-]+\s*\{[^}]*:[^}]*\}/.test(t) ? 'css' : '');

export async function filesToBlocks(files) {
  const out = [], pics = [];
  for (const f of files) {
    const name = f.name || '檔案', ext = name.split('.').pop().toLowerCase();
    if ((ext === 'md' || ext === 'markdown') && f.size < 2e6) { const { mdToBlocks } = await import('../fmt/md.mjs'); out.push(...mdToBlocks(await f.text(), { keepTitle: true }).blocks); continue; }
    if ((ext === 'csv' || ext === 'tsv') && f.size < 60000) { const { parseDelimited } = await import('../calc/csv.mjs'), rows = parseDelimited(new Uint8Array(await f.arrayBuffer())).rows; if (rows.length > 1 && rows.length < 200) { out.push(newBlock('table', { rows: rows.map((r) => r.map((c) => fromText(String(c)))) })); continue; } }
    const blobId = await blobs.put(f, { name }), title = name.replace(/\.[^.]+$/, '');
    if (/^image\//.test(f.type)) { const b = newBlock('image', { blobId, caption: '' }); out.push(b); pics.push(b); }
    else if (/^audio\//.test(f.type)) out.push(newBlock('audio', { blobId, title })); else if (/^video\//.test(f.type)) out.push(newBlock('video', { blobId, title }));
    else if (/^(stl|obj|glb|gltf)$/.test(ext)) out.push(newBlock('model3d', { blobId, name })); else out.push(newBlock('file', { blobId, name, size: f.size, mime: f.type }));
  }
  // 一次丟很多張照片：排成相簿
  if (pics.length > 3 && pics.length === out.length) return [newBlock('gallery', { items: pics.map((p) => ({ blobId: p.blobId, caption: '' })) })];
  return out;
}

// flomo 匯出檔 → 筆記。匯出檔是一個 zip（或解開後的 .html），裡面每一則是 .memo：時間、內容、圖片與錄音。
import { parseHtml, htmlToBlocks } from '../fmt/html.mjs';
import { findAll, find, textOf, attr, hasClass } from '../fmt/html-parse.mjs';
import { unzip, toText } from '../fmt/zip.mjs';
import { fail } from './errors.mjs';
import { typeOf } from './filein.mjs';

const cls = (re) => (n) => hasClass(n, re);
const TAG = /(^|[\s　])#([^\s#,，.。!！?？:：;；()（）[\]「」"']+)/g;
const isoOf = (s) => { const m = /(\d{4})[-/](\d{1,2})[-/](\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(s); if (!m) return null; const d = new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)); return Number.isNaN(+d) ? null : d; };

export function parseFlomo(html) {
  const root = parseHtml(html), memos = findAll(root, cls(/(^|\s)memo(\s|$)/)).map((m) => {
    const body = find(m, cls(/(^|\s)content(\s|$)/)), text = body ? textOf(body, '\n').replace(/\n{2,}/g, '\n').trim() : '', files = find(m, cls(/(^|\s)files(\s|$)/));
    return { at: isoOf(textOf(find(m, cls(/(^|\s)time(\s|$)/)))), text, node: body, tags: [...new Set([...text.matchAll(TAG)].map((x) => x[2].replace(/\/+$/, '')))], files: [...findAll(files || m, 'img'), ...findAll(files || m, 'audio')].map((x) => attr(x, 'src')).filter((s) => s && !/^(https?:|data:)/.test(s)) };
  }).filter((m) => m.text || m.files.length);
  if (!memos.length) throw fail('format', '這不是 flomo 的匯出檔', { steps: ['在 flomo 的「設定 → 帳號詳情 → 匯出所有內容」下載', '把下載的 zip 整包選進來，不用先解開'] });
  return memos;
}
/** 讀匯出檔 → { memos, media: Map(路徑 → 位元組) } */
export async function readFlomo(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!(bytes[0] === 0x50 && bytes[1] === 0x4b)) return { memos: parseFlomo(toText(bytes)), media: new Map() };
  const all = unzip(bytes), pages = Object.keys(all).filter((n) => /\.html?$/i.test(n)); if (!pages.length) throw fail('format', '這個壓縮檔裡沒有 flomo 的內容', { steps: ['確認選的是 flomo 匯出的那一個 zip'] });
  const memos = pages.flatMap((n) => { const dir = n.slice(0, n.lastIndexOf('/') + 1); try { return parseFlomo(toText(all[n])).map((m) => ({ ...m, files: m.files.map((f) => dir + decodeURI(f)) })); } catch (e) { if (pages.length === 1) throw e; return []; } });
  return { memos, media: new Map(Object.entries(all)) };
}
// 一則 memo 變成一則筆記：第一行當標題，時間和標籤照舊
export function toNotes({ memos, media }, putBlob) {
  return Promise.all(memos.map(async (m) => {
    const out = htmlToBlocks(m.node ? inner(m.node) : ''), blocks = Array.isArray(out) ? out : out.blocks, extra = [];
    for (const f of m.files) { const b = media.get(f); if (!b) continue; const name = f.split('/').pop(), blob = new Blob([b], { type: /\.(m4a|mp3|wav|aac)$/i.test(name) ? 'audio/mp4' : typeOf(name) }); extra.push({ type: blob.type.startsWith('audio') ? 'audio' : 'image', blobId: await putBlob(blob, { name }), name }); }
    const title = (m.text.split('\n').find((l) => l.replace(/#\S+/g, '').trim()) || m.text || '圖片').replace(/#(\S+)/g, '').trim().slice(0, 40) || m.tags[0] || 'flomo';
    return { title, at: m.at, tags: m.tags, blocks, files: extra };
  }));
}
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const inner = (n) => (n.children || []).map((c) => (c.tag ? `<${c.tag}${c.attrs?.href ? ` href="${esc(c.attrs.href).replace(/"/g, '&quot;')}"` : ''}>${inner(c)}</${c.tag}>` : esc(c.text || ''))).join('');

// 要唸的東西從哪裡來：一段字、一則筆記、一個網址、一份文件。都變成 { text, title, titled, noteId }；
// 有章節的書是 { title, chapters:[{ title, text }] }，一次唸一章。
import { blocksToText } from '../../fmt/blocks.mjs';

const LINK = /^\s*https?:\/\/\S+\s*$/, BLANK = '這份檔案裡讀不到文字。掃描的 PDF 是一張一張的圖，要先辨識成文字。';
export const isLink = (text) => LINK.test(text);
/** 選檔案時看得到哪些 */
export const FILES = '.txt,.md,.markdown,.docx,.pdf,.epub,.html,.htm';

async function fromNote(noteId) {
  const { store } = await import('../../core/store.mjs'), n = store.peek(noteId); if (!n || n.deletedAt) throw new Error(store.all('note').length ? '找不到這則筆記。' : '還沒有筆記。先寫一則，再說一次。');
  return { title: n.title, titled: !!n.title, noteId, text: [n.title, blocksToText(n.blocks || [])].filter(Boolean).join('\n') };
}

async function fromUrl(link) {
  if (navigator.onLine === false) throw new Error('現在離線，打不開網頁。');
  const [{ request }, { extractArticle }, { relayUrl }] = await Promise.all([import('../../connect/index.mjs'), import('../../fmt/readable.mjs'), import('../../connect/relay.mjs')]);
  let page; try { page = (await request(link, { as: 'text', timeout: 25, relay: !!relayUrl() })).data; } catch { throw new Error('這個網站不讓別的網頁讀它的內容。把文章的文字複製過來貼上，就能唸。'); }
  const a = extractArticle(page, link), body = blocksToText(a.blocks || []); if (body.trim().length < 20) throw new Error('這一頁找不到文章的內容。把文字複製過來貼上試試。');
  return { title: a.title || link, titled: !!a.title, text: [a.title, body].filter(Boolean).join('\n') };
}

/** PDF 每一行都斷開。快寫滿的行是還沒說完，接回去，唸起來才不會一行停一次 */
export function rejoin(text) {
  const rows = text.split('\n').map((l) => l.trim()), long = rows.map((l) => l.length).filter((n) => n > 3).sort((a, b) => a - b), full = (long[Math.floor(long.length * 0.6)] || 0) * 0.75;
  return rows.reduce((out, row, i) => { const last = rows[i - 1] || ''; if (!i) return row; const open = last.length >= full && last && row && !/[。！？!?：:；;.」』]$/.test(last); return out + (open ? (/[\u3000-\u9fff，、]$/.test(last) ? '' : ' ') : '\n') + row; }, '');
}
const book = (title, list) => { const chapters = list.map((c, i) => ({ title: (c.title || '').trim() || `第 ${i + 1} 段`, text: String(c.text || '').trim() })).filter((c) => /[\p{L}\p{N}]/u.test(c.text)); if (!chapters.length) throw new Error(BLANK); return chapters.length > 1 ? { title, chapters } : { title, text: chapters[0].text }; };
async function fromFile(file) {
  const ext = file.name.split('.').pop().toLowerCase(), title = file.name.replace(/\.[^.]+$/, ''), bytes = async () => new Uint8Array(await file.arrayBuffer()), only = (text) => { if (text.trim().length < 2) throw new Error(BLANK); return { title, text: text.trim() }; };
  if (ext === 'pdf') { const { pdfText } = await import('../files/pdf.mjs'); return only(rejoin(await pdfText(file, { maxPages: 600, max: 1.5e6 }))); }
  if (ext === 'docx') { const { docxToBlocks } = await import('../../fmt/docx.mjs'), d = await docxToBlocks(await bytes()); return { ...only(blocksToText(d.blocks)), title: d.title || title }; }
  if (ext === 'epub') { const { readEpub } = await import('../../fmt/epub.mjs'), b = await readEpub(await bytes()); return book(b.meta?.title || title, b.chapters); }
  const { toText } = await import('../../fmt/zip.mjs'), raw = toText(await bytes());
  if (/^x?html?$/.test(ext)) { const { htmlToBlocks } = await import('../../fmt/html.mjs'); return only(blocksToText(htmlToBlocks(raw))); }
  if (/^(md|markdown)$/.test(ext)) { const { mdToBlocks } = await import('../../fmt/md.mjs'), m = mdToBlocks(raw); return { ...only(blocksToText(m.blocks)), title: m.title || title }; }
  if (ext !== 'txt' && !/^text\//.test(file.type)) throw new Error('這種檔案不會唸。可以用 Word、PDF、EPUB、網頁檔、Markdown 或純文字。');
  if (raw.length < 30000) return only(raw); const { txtToChapters } = await import('../../fmt/txt.mjs'); return book(title, (await txtToChapters(await bytes(), { name: file.name })).chapters);       // 整本小說：照章節分開
}
export async function sourceOf({ text = '', noteId = '', url = '', file }) {
  if (file) return fromFile(file); if (noteId) return fromNote(noteId);
  const link = url || (isLink(text) ? text.trim() : ''); return link ? fromUrl(link) : { text, title: '' };
}

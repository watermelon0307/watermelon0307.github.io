// PDF → 文字、Markdown、圖片，和閱讀器共用的章節格式。
import { openPdf } from '../files/pdf.mjs';
import { pageText, joinLines, cjk } from './find.mjs';
import { whereTo } from './forms.mjs';
const rest = () => new Promise((ok) => setTimeout(ok));

/** 一頁有哪幾行：[{ text, x, x2, y, size }]，由上到下 */
export async function pageLines(doc, n) {
  const t = await pageText(doc, n), out = []; let l = null;
  for (const p of t.parts) { if (p.vertical || Math.abs(p.uy) > .3) { l = null; out.push({ text: p.str, x: p.x, x2: p.x + p.size, y: p.y, size: p.size, odd: true }); continue; } if (!l || Math.abs(p.y - l.y) > Math.max(p.size, l.size) * .5 || p.x < l.x2 - p.size * 3) { if (!p.str.trim()) continue; l = { text: '', x: p.x, x2: p.x, y: p.y, size: p.size }; out.push(l); } l.text += p.str; if (p.str.trim()) { l.x2 = Math.max(l.x2, p.x + p.len); l.size = Math.max(l.size, p.size); } if (p.eol) l = null; }
  return out.map((x) => ({ ...x, text: x.text.replace(/\s+/g, ' ').trim() })).filter((x) => x.text);
}
/** 整份文件的段落：[{ page, text, level（標題 1～3，內文 0）, list }]。每頁重複的頁首、頁尾、頁碼會拿掉 */
export async function paragraphs(doc, { from = 1, to = doc.numPages, signal, onStep } = {}) {
  const pages = [], sizes = new Map(); for (let n = from; n <= to; n++) { if (signal?.aborted) throw new Error('停下來了。'); const lines = await pageLines(doc, n), v = (await doc.getPage(n)).getViewport({ scale: 1 }); pages.push({ n, lines, h: v.height, base: v.viewBox[1] }); for (const l of lines) sizes.set(Math.round(l.size * 2) / 2, (sizes.get(Math.round(l.size * 2) / 2) || 0) + l.text.length); if (n % 10 === 0) { onStep?.(n, to); await rest(); } }
  const body = [...sizes].sort((a, b) => b[1] - a[1])[0]?.[0] || 11, edge = new Map(), same = (t) => t.replace(/[\d\s]+/g, '#'), rim = (p, l) => l.y - p.base > p.h * .92 || l.y - p.base < p.h * .08; for (const p of pages) for (const k of new Set(p.lines.filter((l) => rim(p, l)).map((l) => same(l.text)))) edge.set(k, (edge.get(k) || 0) + 1);
  const out = []; let last = null; for (const p of pages) {
    const lines = p.lines.filter((l) => !(rim(p, l) && (/^[-–\s]*\d+[-–\s]*$/.test(l.text) || (pages.length > 2 && edge.get(same(l.text)) >= Math.max(3, pages.length * .4))))), left = Math.min(...lines.map((l) => l.x)), right = Math.max(...lines.map((l) => l.x2)); let prev = null;
    for (const l of lines) {
      const k = l.size / body, level = l.text.length <= 80 && k > 1.12 ? (k >= 1.7 ? 1 : k >= 1.3 ? 2 : 3) : 0, bullet = /^[•●▪◦‣·‧–]\s*/.test(l.text) || /^-\s/.test(l.text), num = /^(?:\d{1,3}[.)、]|[（(]\d{1,2}[）)])\s*\S/.test(l.text), gap = prev ? prev.y - l.y : 0, wrap = last && last.level === level && prev && gap > 0 && gap < Math.max(l.size, prev.size) * 2.1 && !bullet && !num && (level ? gap < l.size * 1.7 : !(l.x > left + l.size * 1.5 && prev.x <= left + l.size) && !(prev.x2 < right - l.size * 3 && /[。！？.!?：:」』）)]$/.test(prev.text)));
      // 段落被切到下一頁：上一頁最後一行沒有句尾，這一頁又不是新段開頭，就接起來
      const carry = !prev && last && !last.level && !level && !bullet && !num && !/[。！？.!?：:」』]$/.test(last.text) && l.x <= left + l.size * .8; if (wrap || carry) last.text = joinLines(last.text + '\n' + l.text); else { last = { page: p.n, text: bullet ? l.text.replace(/^[•●▪◦‣·‧–-]\s*/, '') : l.text, level, list: bullet }; out.push(last); } prev = l;
    }
  }
  return out;
}
const mdSafe = (t) => t.replace(/([\\`*_<])/g, '\\$1').replace(/^([#>+-])(?=\s)/, '\\$1');
export const asText = (list) => list.map((p) => (p.list ? '・' : '') + p.text).join('\n\n');
export const asMarkdown = (list, title = '') => (title && !(list[0]?.level === 1) ? `# ${mdSafe(title)}\n\n` : '') + list.map((p, i) => (p.level ? '#'.repeat(p.level) + ' ' + mdSafe(p.text) : p.list ? '- ' + mdSafe(p.text) : mdSafe(p.text)) + (p.list && list[i + 1]?.list ? '\n' : '\n\n')).join('').trim() + '\n';

/** 目錄攤平：[{ title, depth, page, at }] */
export async function outlineOf(doc, max = 1500) { const out = [], walk = async (list, depth) => { for (const o of list || []) { if (out.length >= max) return; const to = o.dest ? await whereTo(doc, o.dest) : null; if (to || o.items?.length) out.push({ title: String(o.title || '').trim() || '（沒有標題）', depth, page: to?.page || 0, at: to?.at || null }); await walk(o.items, depth + 1); } }; try { await walk(await doc.getOutline(), 0); } catch { /* 目錄壞掉就當作沒有 */ } for (let i = out.length - 1; i >= 0; i--) out[i].page ||= out[i + 1]?.page || 1; return out; }

/** 閱讀器、實驗室、AI 要的章節格式：有目錄照目錄分，沒有就幾頁一段 */
export async function textPack(blob, book = {}, { password } = {}) {
  const { finish, escapeHtml } = await import('../reader/pack.mjs'), { doc, pages, close } = await openPdf(blob, { password }); try {
    const list = await paragraphs(doc), toc = (await outlineOf(doc)).filter((o) => o.depth === 0), cuts = toc.length > 1 ? toc.map((o) => ({ title: o.title, page: o.page })) : [], every = pages <= 60 ? 5 : 10; if (!cuts.length) for (let n = 1; n <= pages; n += every) cuts.push({ title: pages <= every ? book.title || '內文' : `第 ${n}–${Math.min(pages, n + every - 1)} 頁`, page: n }); else if (cuts[0].page > 1) cuts.unshift({ title: '前面', page: 1 });
    const chapters = cuts.map((c, i) => ({ id: 'p' + c.page + '-' + i, title: c.title, page: c.page, html: list.filter((p) => p.page >= c.page && p.page < (cuts[i + 1]?.page ?? Infinity)).map((p) => (p.level ? `<h${p.level + 1}>${escapeHtml(p.text)}</h${p.level + 1}>` : `<p>${escapeHtml(p.text)}</p>`)).join('') || '<p></p>' }));
    if (!list.length) throw new Error('這份 PDF 沒有文字，可能是掃描檔。先在 PDF 裡按「辨識文字」。'); return finish({ meta: { title: book.title || '', author: book.author || '', lang: cjk(list.find((p) => p.text.length > 6)?.text[2]) ? 'zh-Hant' : '' }, toc: chapters.map((c, i) => ({ title: c.title, depth: 0, c: i })), chapters, how: 'pdf' });
  } finally { close(); }
}
/** 每一頁一張圖 → [{ name, data }]。long：長邊的像素 */
export async function toImages(doc, { pages, long = 2000, type = 'png', signal, onStep, name = 'page' } = {}) {
  const list = pages || Array.from({ length: doc.numPages }, (_, i) => i + 1), out = [], pad = String(doc.numPages).length;
  for (const [i, n] of list.entries()) { if (signal?.aborted) throw new Error('停下來了。'); onStep?.(i, list.length); const page = await doc.getPage(n), b = page.getViewport({ scale: 1 }), v = page.getViewport({ scale: Math.min(long / Math.max(b.width, b.height), Math.sqrt(14e6 / (b.width * b.height))) }), c = document.createElement('canvas'); c.width = Math.round(v.width); c.height = Math.round(v.height); await page.render({ canvas: c, canvasContext: c.getContext('2d', { alpha: false }), viewport: v }).promise; const blob = await new Promise((ok) => c.toBlob(ok, type === 'jpg' ? 'image/jpeg' : 'image/png', .9)); c.width = 0; page.cleanup(); if (!blob) throw new Error(`第 ${n} 頁太大，這台裝置畫不出來。選小一點的尺寸再試。`); out.push({ name: `${name}-${String(n).padStart(pad, '0')}.${type}`, data: new Uint8Array(await blob.arrayBuffer()) }); }
  return out;
}

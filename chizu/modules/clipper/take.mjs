// 把網頁變成剪藏：從 HTML、從網址、從貼上的東西。正文擷取在 fmt/readable.mjs。
import { cleanUrl, hostOf, plainUrl, onlyUrl } from './url.mjs';

const engine = () => Promise.all([import('../../fmt/readable.mjs'), import('../../fmt/html.mjs'), import('../../fmt/blocks.mjs')]);
/** 一整頁的 HTML（可以帶選取的那一段）→ 剪藏的欄位 */
export async function fromHtml(raw, url = '', { selection = '', title = '', byline = '', published = '', lang = '', site = '', via = '' } = {}) {
  const [{ extractArticle }, { htmlToBlocks }, { blocksToText }] = await engine(), base = cleanUrl(url), a = extractArticle(String(raw || ''), base);
  let blocks = a.blocks || [], part = false;
  if (selection) { const picked = htmlToBlocks(selection, { base }); if (blocksToText(picked).trim() || picked.some((b) => b.type === 'image')) { blocks = picked; part = true; } }
  const cover = a.image && /^https?:/.test(a.image) ? a.image : null;
  return { url: base, title: title || a.title, site: site || a.siteName, byline: byline || a.byline, published: published || a.published, lang: a.lang || lang, excerpt: part ? '' : a.excerpt, cover, blocks, part, via, thin: !part && blocksToText(blocks).trim().length < 80 };
}
const looksHtml = (s) => /<(p|div|article|h[1-6]|br|li|table|html|body|section|span)\b[^>]*>/i.test(s);
/** 貼上的東西：網址、從網頁複製的內容（帶格式）、純文字 */
export async function fromPaste({ html = '', text = '', url = '' }) {
  const one = !html || !text.trim().includes('\n') ? onlyUrl(text) : null; if (one) return { link: one.url, title: one.title };
  if (html && looksHtml(html)) {
    const src = /<!--StartFragment-->/i.test(html) ? html.replace(/^[\s\S]*?<!--StartFragment-->/i, '').replace(/<!--EndFragment-->[\s\S]*$/i, '') : html, [, { htmlToBlocks }, { blocksToText }] = await engine(), all = htmlToBlocks(src, { base: cleanUrl(url) }), whole = blocksToText(all).length;
    const page = /<(nav|aside|footer|article|main)\b/i.test(src); if (page || whole > 1200) { const a = await fromHtml(src, url, { via: 'paste' }), n = blocksToText(a.blocks).length; if (n > (page ? 120 : 400) && n > whole * 0.35) return { data: { ...a, title: a.title || head(all, text).title } }; }   // 全選複製會帶到選單和廣告，挑出文章那一塊
    if (all.length) return { data: { ...head(all, text), blocks: all, url: cleanUrl(url), site: hostOf(url), via: 'paste' } };
  }
  if (looksHtml(text)) return { data: await fromHtml(text, url, { via: 'paste' }) };
  if (!text.trim()) return null; const { mdToBlocks } = await import('../../fmt/md.mjs'), blocks = mdToBlocks(text).blocks; return { data: { ...head(blocks, text), blocks, url: cleanUrl(url), site: hostOf(url), via: 'paste' } };
}
// 第一個標題（或夠短的第一行）當標題，並從內文拿掉，才不會出現兩次
function head(blocks, text) { const i = blocks.findIndex((b) => b.type === 'heading'), first = blocks[0]; if (i >= 0 && i < 4) { const [h] = blocks.splice(i, 1); return { title: String(h.content || '').replace(/[*_`]/g, '') }; } if (first?.type === 'paragraph' && first.content.length <= 60 && blocks.length > 1) { blocks.shift(); return { title: first.content.replace(/[*_`]/g, '') }; } return { title: String(text || '').trim().split('\n')[0].slice(0, 50) }; }

export const relayReady = () => import('../../connect/index.mjs').then((m) => !!m.relayUrl());
/** 直接去抓。多數網站不讓別的網頁讀，有自己的轉接才抓得到；失敗時錯誤帶 code，畫面照著給別的路 */
export async function fetchPage(raw, { signal } = {}) {
  const url = cleanUrl(raw); if (!url) throw Object.assign(new Error('這不是一個網址。'), { code: 'url' }); if (navigator.onLine === false) throw Object.assign(new Error('現在離線，抓不到網頁。先存下網址，連上網路後再補內容。'), { code: 'offline' });
  const { request, relayUrl } = await import('../../connect/index.mjs'), relay = !!relayUrl(); let r;
  try { r = await request(url, { as: 'bytes', timeout: 25, relay, signal, headers: { Accept: 'text/html,application/xhtml+xml' }, cors: { message: '這個網站不讓別的網頁讀它的內容。', steps: [] } }); }
  catch (e) { if (e.name === 'AbortError') throw e; if (e.code === 'cors' || e.code === 'unreachable') throw Object.assign(new Error(relay ? '轉接沒有拿到這一頁。看看轉接有沒有放行這個網站。' : '這個網站不讓別的網頁讀它的內容。'), { code: 'cors' }); throw e; }
  if (r.type && !/html|xml|text\/plain/i.test(r.type)) throw Object.assign(new Error('這個網址不是網頁，是一個檔案。可以下載後放進檔案櫃。'), { code: 'file' });
  const { decodeFeed } = await import('../../connect/feed.mjs'), html = decodeFeed(r.data, r.type || ''), data = await fromHtml(html, !relay && cleanUrl(r.url) ? r.url : url, { via: relay ? 'relay' : 'direct' });
  if (data.thin) throw Object.assign(new Error('這一頁的內容要在瀏覽器裡才會出現，直接抓只拿到空殼。'), { code: 'thin', data }); return { ...data, url: plainUrl(url) };
}

// ---------- 圖片存進這台裝置 ----------
const eachImage = (blocks, fn) => blocks.map((b) => { let n = b; if (b.type === 'image' && b.url && !b.blobId) n = fn(b) || b; if (b.children?.length) { const c = eachImage(b.children, fn); if (c.some((x, i) => x !== b.children[i])) n = { ...n, children: c }; } return n; });
export function imagesOf(blocks) { const out = []; eachImage(blocks || [], (b) => { if (/^https?:/.test(b.url)) out.push(b.url); }); return [...new Set(out)]; }
const MAX = 12 * 1024 * 1024;
async function grab(url, { ask, signal }) {
  if (ask) { const b = await ask(url).catch(() => null); if (b) return b; }
  const { request, relayUrl } = await import('../../connect/index.mjs');
  const r = await request(url, { as: 'blob', timeout: 20, relay: !!relayUrl(), signal }); return r.data;
}
/** 把圖片放進本機 → { blocks, cover, saved, failed }。ask(url)：請原本那個分頁幫忙拿（同一個網站的圖它拿得到） */
export async function keepImages({ blocks, cover }, { ask, signal, onStep } = {}) {
  const { blobs } = await import('../../core/blobs.mjs'), urls = [...new Set([...imagesOf(blocks), ...(cover && /^https?:/.test(cover) ? [cover] : [])])], got = new Map(); let done = 0, failed = 0;
  const work = async () => { while (urls.length && !signal?.aborted) { const u = urls.shift(); try { const b = await grab(u, { ask, signal }); if (!b || !b.size || b.size > MAX || !/^image\//.test(b.type)) throw new Error('不是圖片'); got.set(u, await blobs.put(b, { name: decodeURIComponent(u.split(/[?#]/)[0].split('/').pop() || '圖片').slice(0, 80) })); } catch { failed++; } onStep?.(++done, done + urls.length); } };
  await Promise.all([work(), work(), work(), work()]);
  return { blocks: eachImage(blocks, (b) => (got.has(b.url) ? { ...b, blobId: got.get(b.url), url: null, from: b.url } : null)), cover: got.get(cover) || cover, saved: got.size, failed };
}

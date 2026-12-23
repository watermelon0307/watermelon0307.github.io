// 書籤檔的讀與寫，全部是純函式。讀：瀏覽器的 HTML、Pocket、Raindrop、Instapaper、一般 CSV、瀏覽器的 JSON 備份、一串網址。
import { cleanUrl, urlsIn, hostOf } from '../clipper/url.mjs';
import { csvToJson, jsonToCsv } from '../../calc/data.mjs';
import { decodeEntities } from '../../fmt/entities.mjs';

const TAG = /<(\/?)(h1|h3|dl|ul|a|dd)\b((?:"[^"]*"|'[^']*'|[^>"'])*)>([^<]*)/gi, ATTR = /([a-z_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi;
const attrs = (s) => { const o = {}; for (const m of s.matchAll(ATTR)) o[m[1].toLowerCase()] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? ''); return o; }, text = (s) => decodeEntities(s).replace(/\s+/g, ' ').trim();
// 瀏覽器自己的最上層資料夾不是使用者分的類，不用留
const ROOTS = new Set(['書籤列', '書籤工具列', '書籤選單', '其他書籤', '行動版書籤', '行動裝置書籤', '我的最愛列', '我的最愛', 'bookmarks', 'bookmarks bar', 'bookmarks toolbar', 'bookmarks menu', 'other bookmarks', 'mobile bookmarks', 'favorites', 'favorites bar', 'favourites', 'unsorted', 'unread', 'archive', '未分類']);
const pathOf = (stack) => stack.filter((x) => x && !ROOTS.has(x.toLowerCase())).map((x) => x.replace(/\//g, '／')).join('/');
/** 秒、毫秒、微秒或日期文字 → ISO；看不懂就空的 */
export function toIso(v) { const s = String(v ?? '').trim(); if (!s) return ''; const n = Number(s), d = Number.isFinite(n) ? new Date(n > 1e14 ? n / 1000 : n > 1e11 ? n : n * 1000) : new Date(s); return Number.isNaN(+d) || d.getUTCFullYear() < 1991 || d.getUTCFullYear() > 2100 ? '' : d.toISOString(); }
const item = (o) => ({ title: '', folder: '', tags: [], desc: '', savedAt: '', pinned: false, later: false, readAt: null, ...o });
const tagList = (s, by = /[,，|;]/) => String(s || '').split(by).map((t) => t.trim()).filter(Boolean);

function fromHtml(src) {
  const out = [], stack = []; let next = '', last = null, bad = 0, pocket = /<title>\s*Pocket Export/i.test(src), unread = true;
  for (const [, end, name, raw, body] of src.matchAll(TAG)) {
    const tag = name.toLowerCase();
    if (tag === 'h1') { if (!end && pocket) unread = !/archive/i.test(body); continue; }
    if (tag === 'h3') { if (!end) { const a = attrs(raw); next = a.personal_toolbar_folder === 'true' ? 'bookmarks' : /ReadingList/i.test(a.id || '') ? '\u0000later' : text(body); last = null; } continue; }
    if (tag === 'dl' || tag === 'ul') { if (end) stack.pop(); else { stack.push(next); next = ''; } continue; }
    if (tag === 'dd') { if (!end && last) last.desc = text(body); continue; }
    if (end) continue; const a = attrs(raw), url = cleanUrl(a.href || ''); if (!url || !/^https?:/i.test(a.href || '')) { if (a.href) bad++; last = null; continue; }
    const later = stack.includes('\u0000later') || (pocket && unread), iso = toIso(a.add_date || a.time_added); last = item({ url, title: text(body), folder: pathOf(stack.filter((x) => x !== '\u0000later')), tags: tagList(a.tags), savedAt: iso, later, readAt: pocket && !unread ? iso || null : null }); out.push(last);
  }
  return { items: out, kind: pocket ? 'pocket' : 'browser', bad };
}
const COLS = { url: ['url', 'href', 'link', 'address', '網址', '連結'], title: ['title', 'name', '標題', '名稱'], folder: ['folder', 'collection', 'category', '資料夾', '分類'], tags: ['tags', 'tag', 'labels', '標籤'], note: ['note', 'notes', 'description', 'comment', 'selection', '備註', '說明'], excerpt: ['excerpt', 'summary'], at: ['created', 'time_added', 'date_added', 'added', 'timestamp', 'date', '收藏時間', '日期'], status: ['status', 'state'], favorite: ['favorite', 'favourite', 'starred', '釘選'] };
function fromCsv(src) {
  const rows = csvToJson(src, { typed: false }); if (!rows.length) return null; const heads = Object.keys(rows[0]), col = {}; for (const [k, names] of Object.entries(COLS)) col[k] = names.map((n) => heads.find((h) => h.trim().toLowerCase() === n)).find(Boolean); if (!col.url) return null;
  const get = (r, k) => String((col[k] && r[col[k]]) ?? '').trim(), has = (n) => heads.some((h) => h.trim().toLowerCase() === n), kind = has('time_added') && has('status') ? 'pocket' : has('excerpt') && has('folder') ? 'raindrop' : has('selection') && has('folder') ? 'instapaper' : 'csv'; let bad = 0; const items = [];
  for (const r of rows) {
    const url = cleanUrl(get(r, 'url')); if (!url) { if (get(r, 'url')) bad++; continue; } const f = get(r, 'folder'), st = (get(r, 'status') || (kind === 'instapaper' ? f : '')).toLowerCase(), iso = toIso(get(r, 'at'));
    items.push(item({ url, title: get(r, 'title'), folder: pathOf(f.split(/\s*\/\s*/)), tags: tagList(get(r, 'tags').replace(/^\[|\]$/g, '').replace(/"/g, '')), desc: get(r, 'note') || (kind === 'raindrop' ? '' : get(r, 'excerpt')), savedAt: iso, pinned: /^(true|1|yes|是)$/i.test(get(r, 'favorite')), later: st === 'unread', readAt: st === 'archive' ? iso || null : null }));
  } return { items, kind, bad };
}
function fromJson(src) {
  let data; try { data = JSON.parse(src); } catch { return null; } const items = []; let bad = 0;
  const go = (n, path) => { if (!n || typeof n !== 'object') return; if (Array.isArray(n)) { n.forEach((x) => go(x, path)); return; } const raw = n.url || n.uri, name = String(n.title || n.name || ''); if (typeof raw === 'string') { const url = cleanUrl(raw); if (url && /^https?:/i.test(raw)) items.push(item({ url, title: name, folder: pathOf(path), tags: Array.isArray(n.tags) ? n.tags.map(String) : tagList(n.tags), savedAt: toIso(n.savedAt || n.created || (n.dateAdded && +n.dateAdded)) })); else bad++; return; } const kids = n.children || n.roots || n.items || n.bookmarks; if (Array.isArray(kids)) go(kids, name ? [...path, name] : path); else if (kids) for (const k of Object.values(kids)) go(k, path); };
  go(data, []); return items.length ? { items, kind: 'json', bad } : null;
}
/** 一個檔案的文字 → { items, kind, bad }；bad 是看不懂或不是網頁的有幾個。裡面沒有網址時 items 是空的 */
export function readBookmarks(raw) {
  const src = String(raw || '').replace(/^\ufeff/, ''); if (!src.trim()) return { items: [], kind: 'text', bad: 0 };
  if (/<a\s[^>]*href/i.test(src)) return fromHtml(src); if (/^\s*[[{]/.test(src)) { const j = fromJson(src); if (j) return j; }
  const c = /^[^\n]*[,\t;]/.test(src) ? fromCsv(src) : null; if (c?.items.length) return c; return { items: urlsIn(src).map((u) => item(u)), kind: 'text', bad: 0 };
}
export const KIND = { browser: '瀏覽器的書籤', pocket: 'Pocket', raindrop: 'Raindrop', instapaper: 'Instapaper', csv: '表格', json: '書籤備份', text: '一串網址' };

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'), sec = (b) => Math.floor((Date.parse(b.savedAt || b.createdAt) || 0) / 1000);
/** 每一種瀏覽器都能匯入的 HTML */
export function toNetscape(list) {
  const root = { items: [], kids: new Map() }; for (const b of list) { let at = root; for (const p of (b.folder || '').split('/').filter(Boolean)) { if (!at.kids.has(p)) at.kids.set(p, { items: [], kids: new Map() }); at = at.kids.get(p); } at.items.push(b); }
  const out = ['<!DOCTYPE NETSCAPE-Bookmark-file-1>', '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">', '<TITLE>Bookmarks</TITLE>', '<H1>Bookmarks</H1>', '<DL><p>'];
  const go = (n, pad) => { for (const [name, k] of n.kids) { out.push(`${pad}<DT><H3>${esc(name)}</H3>`, `${pad}<DL><p>`); go(k, pad + '    '); out.push(`${pad}</DL><p>`); } for (const b of n.items) { out.push(`${pad}<DT><A HREF="${esc(b.url)}"${sec(b) ? ` ADD_DATE="${sec(b)}"` : ''}${b.tags?.length ? ` TAGS="${esc(b.tags.join(','))}"` : ''}>${esc(b.title)}</A>`); if (b.desc) out.push(`${pad}<DD>${esc(b.desc.replace(/\s+/g, ' '))}`); } }; go(root, '    '); out.push('</DL><p>'); return out.join('\n') + '\n';
}
export const toCsv = (list) => jsonToCsv(list.map((b) => ({ title: b.title, url: b.url, folder: b.folder || '', tags: (b.tags || []).join(', '), note: b.desc || '', created: b.savedAt || b.createdAt || '', favorite: b.pinned ? 'true' : 'false' })), { bom: true, guard: true });
export function toMarkdown(list) { const m = new Map(); for (const b of list) { const f = b.folder || ''; if (!m.has(f)) m.set(f, []); m.get(f).push(b); } const line = (b) => `- [${String(b.title || hostOf(b.url)).replace(/([\[\]\\])/g, '\\$1')}](${b.url.replace(/\(/g, '%28').replace(/\)/g, '%29')})${b.desc ? `：${b.desc.replace(/\s+/g, ' ')}` : ''}`; return [...m].sort(([a], [b]) => a.localeCompare(b, 'zh-Hant')).map(([f, l]) => (f ? `## ${f.replace(/\//g, ' › ')}\n\n` : '') + l.map(line).join('\n')).join('\n\n') + '\n'; }

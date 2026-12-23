// RSS 2.0、RSS 1.0、Atom、JSON Feed 的解析與讀取。
// 多數網站沒有開放網頁直接讀訂閱，所以讀取分幾條路：直接讀、自己的轉接、使用者自己選的轉換服務。
import { parseXml, xmlText } from '../fmt/xml.mjs';
import { decodeEntities } from '../fmt/entities.mjs';
import { settings } from '../core/settings.mjs';
import { request, checkUrl } from './http.mjs';
import { fail } from './errors.mjs';
import { deep, kids, kid, textIn } from './dav.mjs';
import { relayUrl } from './relay.mjs';

const VOID_TEXT = /<(script|style|template|noscript)\b[\s\S]*?<\/\1>/gi;
// 摘要只留文字：段落換行、標籤拿掉、實體還原
export const plain = (html) => decodeEntities(String(html || '').replace(VOID_TEXT, '').replace(/<br\s*\/?>|<\/(p|div|li|h\d|tr|blockquote)>/gi, '\n').replace(/<[^>]*>/g, ''), { html: true }).replace(/[ \t\u00a0]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
const dateOf = (s) => { const n = Date.parse(String(s || '').trim()); return Number.isNaN(n) ? null : new Date(n).toISOString(); };
const absolute = (href, base) => { try { const u = new URL(href, base); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; } };
const firstImage = (html, base) => { const m = /<img\b[^>]*?\bsrc\s*=\s*["']?([^"'\s>]+)/i.exec(html || ''); return m ? absolute(decodeEntities(m[1]), base) : ''; };
const short = (s, n = 280) => (s.length > n ? s.slice(0, n).trimEnd() + '…' : s);

function itemOf({ id, title, link, at, author, body, brief, image, tags, media }, base) {
  const html = body || brief || '', text = plain(brief || body), url = absolute(link, base);
  return { id: id || url || title, title: plain(title).replace(/\n/g, ' ') || short(text, 40) || '（沒有標題）', link: url, at, author: plain(author), summary: short(text), html, image: absolute(image, base) || firstImage(html, url || base), tags: [...new Set(tags.map(plain).filter(Boolean))], media: absolute(media, base) };
}
// Atom 的內容可能是純文字、跳脫過的 HTML，或直接包 XHTML
const inner = (node) => (node ? (node.attrs.type === 'xhtml' ? serialize(node) : xmlText(node)) : '');
const serialize = (n) => (n.children || []).map((c) => (c.tag ? `<${c.tag.split(':').pop()}${Object.entries(c.attrs).map(([k, v]) => ` ${k}="${String(v).replace(/"/g, '&quot;')}"`).join('')}>${serialize(c)}</${c.tag.split(':').pop()}>` : c.text.replace(/&/g, '&amp;').replace(/</g, '&lt;'))).join('');
const atomLink = (node) => { const all = kids(node, 'link'); return (all.find((l) => (l.attrs.rel || 'alternate') === 'alternate') || all[0])?.attrs.href || textIn(node, 'link'); };

function fromAtom(feed, url) {
  const base = atomLink(feed) || url;
  return { title: plain(textIn(feed, 'title')), link: absolute(base, url), desc: plain(textIn(feed, 'subtitle')), items: kids(feed, 'entry').map((e) => {
    const group = kid(e, 'group') || e, links = kids(e, 'link');
    return itemOf({ id: textIn(e, 'id'), title: textIn(e, 'title'), link: atomLink(e), at: dateOf(textIn(e, 'published') || textIn(e, 'updated')), author: textIn(kid(e, 'author'), 'name'), body: inner(kid(e, 'content')), brief: inner(kid(e, 'summary')) || textIn(group, 'description'), image: kid(group, 'thumbnail')?.attrs.url || '', tags: kids(e, 'category').map((c) => c.attrs.label || c.attrs.term || ''), media: links.find((l) => l.attrs.rel === 'enclosure')?.attrs.href || '' }, base);
  }) };
}
function fromRss(root, url) {
  const channel = deep(root, 'channel')[0], base = plain(textIn(channel, 'link')) || url;
  return { title: plain(textIn(channel, 'title')), link: absolute(base, url), desc: plain(textIn(channel, 'description')), items: deep(root, 'item').map((e) => {
    const enc = kid(e, 'enclosure'), guid = kid(e, 'guid'), image = kid(e, 'thumbnail')?.attrs.url || (/^image/.test(enc?.attrs.type || '') ? enc.attrs.url : '') || kid(e, 'image')?.attrs.href || '';
    const link = textIn(e, 'link') || (guid && guid.attrs.isPermaLink !== 'false' ? textIn(e, 'guid') : '');
    return itemOf({ id: textIn(e, 'guid') || e.attrs['rdf:about'] || link, title: textIn(e, 'title'), link, at: dateOf(textIn(e, 'pubdate') || textIn(e, 'date')), author: textIn(e, 'creator') || textIn(e, 'author'), body: textIn(e, 'encoded'), brief: textIn(e, 'description'), image, tags: kids(e, 'category').map((c) => xmlText(c)), media: enc && !/^image/.test(enc.attrs.type || '') ? enc.attrs.url : '' }, base);
  }) };
}
function fromJson(j, url) {
  if (j.status === 'error') throw fail('server', `轉換服務說：${j.message || '讀不到這個訂閱'}`, { steps: ['確認訂閱網址用瀏覽器打得開', '這類免費服務有次數限制，等一下再試'] });
  if (Array.isArray(j.items) && j.feed) return { title: j.feed.title || '', link: j.feed.link || '', desc: j.feed.description || '', items: j.items.map((e) => itemOf({ id: e.guid, title: e.title, link: e.link, at: dateOf(/[zZ+]/.test(e.pubDate || '') ? e.pubDate : `${e.pubDate || ''}Z`.replace(' ', 'T')), author: e.author, body: e.content, brief: e.description, image: e.thumbnail, tags: e.categories || [], media: e.enclosure?.link || '' }, url)) };   // rss2json
  if (!Array.isArray(j.items)) throw notFeed();
  return { title: j.title || '', link: j.home_page_url || '', desc: j.description || '', items: j.items.map((e) => itemOf({ id: String(e.id ?? ''), title: e.title, link: e.url || e.external_url, at: dateOf(e.date_published || e.date_modified), author: e.authors?.[0]?.name || e.author?.name, body: e.content_html || e.content_text, brief: e.summary, image: e.image || e.banner_image, tags: e.tags || [], media: e.attachments?.[0]?.url || '' }, url)) };
}
const notFeed = (found = []) => fail('format', '這個網址不是訂閱', { found, steps: found.length ? found.map((f) => `這一頁有訂閱可以用：${f}`) : ['到那個網站找「RSS」或「訂閱」的連結，把那個網址貼上來', '很多部落格的訂閱是網址後面加 /feed 或 /rss.xml'] });

/** 解析一份訂閱 → { title, link, desc, items:[{ id, title, link, at, author, summary, html, image, tags, media }] } */
export function parseFeed(text, url = '') {
  const s = String(text || '').trim();
  if (s[0] === '{') { let j; try { j = JSON.parse(s); } catch { throw notFeed(); } return fromJson(j, url); }
  const root = parseXml(s), atom = deep(root, 'feed')[0];
  if (atom) return fromAtom(atom, url);
  if (deep(root, 'channel').length) return fromRss(root, url);
  throw notFeed(findFeeds(s, url));
}
// 使用者常常貼網站首頁而不是訂閱：從網頁裡找出訂閱的網址
export function findFeeds(html, base) {
  return [...String(html).matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]).filter((t) => /type\s*=\s*["']?application\/(rss|atom|feed)\+(xml|json)/i.test(t)).map((t) => absolute(decodeEntities(/href\s*=\s*["']?([^"'\s>]+)/i.exec(t)?.[1] || ''), base)).filter(Boolean);
}
// OPML（其他閱讀器匯出的訂閱清單）→ [{ title, url }]
export const feedsIn = (opml) => { const out = []; const go = (n) => { for (const c of n?.children || []) if (c.tag) { const a = c.attrs || {}, url = a.xmlUrl || a.xmlurl || a.XMLURL; if (url) out.push({ title: a.title || a.text || '', url: url.trim() }); go(c); } }; go(parseXml(String(opml))); return out; };
// 舊網站的訂閱可能是 Big5 或 GBK：照標頭或檔案開頭寫的編碼解
export function decodeFeed(bytes, type = '') {
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 200)), name = /charset=["']?([\w-]+)/i.exec(type)?.[1] || /encoding=["']([\w-]+)["']/i.exec(head)?.[1] || 'utf-8';
  try { return new TextDecoder(name).decode(bytes); } catch { return new TextDecoder().decode(bytes); }
}

// ── 讀取 ──
export const FEED_VIA = [
  { v: 'direct', label: '直接讀', hint: '網站有開放才行' },
  { v: 'relay', label: '自己的轉接', hint: '最穩，內容不經過別人' },
  { v: 'rss2json', label: 'rss2json', hint: '第三方服務，會看到你訂閱的網址' },
  { v: 'custom', label: '其他轉換網址', hint: '自己架的 RSSHub 或轉換服務' }
];
const HELP = { message: '這個網站沒有開放網頁讀取它的訂閱', copy: null, steps: ['改用「自己的轉接」：內容只經過你自己的帳號', '或選 rss2json：馬上能用，但那個服務會看到你訂閱的網址', '自己架 RSSHub 的話，把環境變數 ALLOW_ORIGIN 設成這個網頁的網址'] };
const VIAS = {
  direct: (url) => ({ url }),
  relay: (url) => ({ url, relay: true }),
  rss2json: (url) => ({ url: 'https://api.rss2json.com/v1/api.json?rss_url=' + encodeURIComponent(url) }),
  custom: (url, { template }) => { if (!/\{url\}/.test(template || '')) throw fail('setup', '轉換網址裡要有 {url}', { steps: ['例如 https://你的服務/?url={url}'] }); return { url: template.replace('{url}', encodeURIComponent(url)) }; }
};
export const feedVia = () => ({ via: 'direct', template: '', ...settings.get('connect.feed', {}) });
export const setFeedVia = (v) => settings.set('connect.feed', { ...settings.peek('connect.feed', {}), ...v });

/** 讀一個訂閱。limit 幾則、days 幾天內、via／template 不寫就用設定裡的 */
export async function readFeed(url, { limit = 20, days = 0, via, template, signal } = {}) {
  const own = { ...feedVia(), ...(via ? { via } : {}), ...(template ? { template } : {}) }, target = checkUrl(/^feed:/i.test(url) ? String(url).replace(/^feed:(\/\/)?/i, 'https://') : url).href;
  if (own.via === 'relay' && !relayUrl()) own.via = 'direct';
  const to = VIAS[own.via](target, own), get = (o) => request(o.url, { ...o, as: 'bytes', signal, name: '這個訂閱', cors: HELP, headers: { Accept: 'application/rss+xml, application/atom+xml, application/xml, application/json;q=0.9, */*;q=0.5' } });
  // 直接讀被擋、又設好了自己的轉接：自動改走轉接，不必一個一個改
  const res = await get(to).catch((e) => { if (e.code === 'cors' && !to.relay && own.via === 'direct' && relayUrl()) return get({ url: target, relay: true }); throw e; });
  const feed = parseFeed(decodeFeed(res.data, res.type), target), since = days ? Date.now() - days * 86400000 : 0;
  const items = feed.items.filter((i) => !since || !i.at || Date.parse(i.at) >= since).sort((a, b) => (b.at || '').localeCompare(a.at || '')).slice(0, limit || undefined);
  return { ...feed, items };
}
export const feedText = (items) => items.map((i) => `- [${i.title}](${i.link})${i.summary ? `\n  ${i.summary.replace(/\n/g, ' ')}` : ''}`).join('\n');

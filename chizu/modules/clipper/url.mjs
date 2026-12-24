// 網址的共用處理：剪藏、書籤、研究室都用這一份。沒有畫面，也不碰資料。

/** 補上 https、去掉前後空白；不是網址回空字串 */
export function cleanUrl(raw) {
  let s = String(raw ?? '').trim().replace(/^<|>$/g, ''); if (!s || /\s/.test(s)) return '';
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) { if (!/^[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)+([/?#:].*)?$/u.test(s)) return ''; s = 'https://' + s; }
  try { const u = new URL(s); return /^https?:$/.test(u.protocol) && (u.hostname.includes('.') || u.hostname === 'localhost') ? u.href : ''; } catch { return ''; }
}
export const isUrl = (s) => !!cleanUrl(s);

const TRACK = /^(utm_\w+|fbclid|gclid|dclid|gbraid|wbraid|msclkid|yclid|igshid|igsh|mc_[ce]id|mkt_tok|_hs(enc|mi)|ref_src|ref_url|spm|scm|share_source|vd_source|si)$/i;
/** 拿掉追蹤參數，留下真的有用的 */
export function plainUrl(raw) {
  const s = cleanUrl(raw); if (!s) return String(raw || '');
  const u = new URL(s), bad = [...u.searchParams.keys()].filter((k) => TRACK.test(k)); if (!bad.length) return u.href;
  bad.forEach((k) => u.searchParams.delete(k)); return u.href;
}
/** 看是不是同一頁：不管 http／https、www、最後的斜線、追蹤參數、頁內位置（#/ 開頭的是單頁網站的路徑，要留著） */
export function urlKey(raw) {
  const s = plainUrl(raw); let u; try { u = new URL(s); } catch { return String(raw || '').trim().toLowerCase(); }
  u.searchParams.sort(); const q = u.searchParams.toString(), hash = /^#!?\//.test(u.hash) ? u.hash : ''; let path = u.pathname; try { path = decodeURIComponent(path); } catch { /* 本來就不是合法的編碼 */ }
  return u.host.replace(/^(www|m|mobile)\./, '') + path.replace(/\/(index\.\w+)?$/, '') + (q ? '?' + q : '') + hash;
}
export const sameUrl = (a, b) => !!a && !!b && urlKey(a) === urlKey(b);
export function hostOf(raw) { try { return new URL(raw).hostname.replace(/^www\./, ''); } catch { return ''; } }
const TWO = /\.(com|net|org|edu|gov|idv|co|ac|or|ne|go)\.[a-z]{2}$/;
/** 網站本身（不分子網域）：news.example.com.tw → example.com.tw */
export function siteOf(raw) { const h = hostOf(raw), p = h.split('.'); if (p.length < 3 || /^[\d.]+$/.test(h)) return h; return p.slice(TWO.test(h) ? -3 : -2).join('.'); }

const TONES = ['cheese', 'caramel', 'taro', 'matcha', 'strawberry', 'sea', 'cocoa'];
/** 沒有向任何人要網站圖示：用網站名稱的第一個字，顏色照網站固定。name：知道網站叫什麼就用那個字 */
export function letterOf(raw, name = '') { const s = siteOf(raw) || String(raw || name || '?'), own = name && name !== hostOf(raw) ? name : s, c = [...own.replace(/^[^\p{L}\p{N}]+/u, '')][0] || '?'; let n = 0; for (const ch of s) n = (n * 31 + ch.codePointAt(0)) >>> 0; return { letter: c.toUpperCase(), tone: TONES[n % TONES.length] }; }

/** 一段文字裡的網址（貼上一整串分頁）→ [{ url, title }]，同一頁只留一次。認得「標題 網址」、「- [標題](網址)」、一行標題下一行網址 */
export function urlsIn(text) {
  const out = [], seen = new Set(), add = (raw, title = '') => { const url = cleanUrl(raw.replace(/[，。、；！？）】」』》〉]+$/u, '').replace(/[.,;:!?'"]+$/, '')); if (!url) return; const k = urlKey(url); if (seen.has(k)) { const old = out.find((x) => urlKey(x.url) === k); if (old && !old.title) old.title = title; return; } seen.add(k); out.push({ url, title: title.replace(/^[\s\-*•・|｜：:\d.)]+|[\s\-|｜：:]+$/g, '').trim().slice(0, 200) }); };
  let last = '';
  for (const line of String(text || '').split(/\r?\n/)) {
    const md = [...line.matchAll(/\[([^\]]*)\]\((https?:\/\/[^\s()]+(?:\([^\s()]*\)[^\s()]*)*)\)/g)]; if (md.length) { md.forEach((m) => add(m[2], m[1])); last = ''; continue; }
    const hit = [...line.matchAll(/https?:\/\/[^\s<>"「」『』（）]+/g)];
    if (hit.length) { hit.forEach((m, i) => add(m[0], i ? '' : line.slice(0, m.index).trim() || last)); last = ''; continue; }
    if (isUrl(line.trim())) { add(line.trim(), last); last = ''; } else last = line.trim();
  }
  return out;
}

/** 從整段文字猜「這是不是只有一個網址（也許帶標題）」；不是就回 null */
export function onlyUrl(text) { const t = String(text || '').trim(), list = urlsIn(t); if (list.length !== 1) return null; const rest = t.replace(/https?:\/\/\S+/g, '').trim(); return rest.length <= 160 && rest.split('\n').length <= 3 ? { url: list[0].url, title: list[0].title || rest.split('\n')[0].slice(0, 160) } : null; }

const pad = (n) => String(n).padStart(2, '0');
/** 網頁時光機：某一天前後的備份、全部的備份、現在存一份。只給連結，讓使用者自己點 */
export function archiveLinks(url, day) {
  const d = day ? new Date(day) : null, stamp = d && !Number.isNaN(+d) ? `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}` : '';
  return { near: `https://web.archive.org/web/${stamp || 2}/${url}`, all: `https://web.archive.org/web/*/${url}`, save: `https://web.archive.org/save/${url}` };
}
/** 找搬家後的文章：在原本的網站裡找標題、在整個網路找標題 */
export function searchLinks(url, title) {
  const q = (s) => 'https://duckduckgo.com/?q=' + encodeURIComponent(s), t = String(title || '').trim().slice(0, 80), host = hostOf(url);
  return [t && host && { label: `在 ${host} 找這個標題`, url: q(`site:${host} ${t}`) }, t && { label: '在整個網路找這個標題', url: q(`"${t}"`) }, host && { label: `${host} 的首頁`, url: `https://${host}/` }].filter(Boolean);
}
/** 開到原文的那一句：新的瀏覽器會自己捲過去並標起來 */
export function textLink(url, quote) {
  const base = String(url || '').split('#')[0], q = String(quote || '').replace(/\s+/g, ' ').trim(); if (!base || !q) return base || '';
  const enc = (s) => encodeURIComponent(s).replace(/-/g, '%2D'), chars = [...q], cjk = /[\u3040-\u30ff\u3400-\u9fff]/.test(q); if (chars.length <= 60) return `${base}#:~:text=${enc(q)}`;
  if (cjk) return `${base}#:~:text=${enc(chars.slice(0, 16).join(''))},${enc(chars.slice(-16).join(''))}`; const w = q.split(' '); return `${base}#:~:text=${enc(w.slice(0, 5).join(' '))},${enc(w.slice(-5).join(' '))}`;
}
/** 看網址像不像 RSS、Atom 訂閱（/feed、/rss.xml、feeds.…）。只看字面，不連線 */
export function looksFeed(raw) { const url = cleanUrl(raw); if (!url) return false; const u = new URL(url), at = u.pathname + u.search; return !/sitemap/i.test(at) && (/^feeds?\./i.test(u.hostname) || /(?:^|[/?&=_.-])(?:feeds?|rss2?|atom|rdf)(?:$|[/?&=_.-])/i.test(at) || /\.(?:xml|rss|atom|rdf)(?:$|\?)/i.test(at)); }
/** 芝芝自己的頁面（…/chizu/#/notes/…）→ '#/notes/…'，別人的網址回空字串。存在別的裝置上的也認得 */
export function ownHash(raw) { const m = /^(https?:\/\/[^#]*?\/)(?:index\.html)?(#\/.*)$/.exec(String(raw || '')); return m && (/\/chizu\/$/.test(m[1]) || (typeof location !== 'undefined' && m[1] === location.href.replace(/(?:index\.html)?(?:[?#].*)?$/, ''))) ? m[2] : ''; }

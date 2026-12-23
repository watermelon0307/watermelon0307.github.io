// 讓信件可以安心打開：不跑腳本、外部圖片先不載入、連結先看清楚會去哪裡。
import { sanitize, parseHtml } from '../../fmt/html.mjs';

const isWeb = (u) => /^(https?:)?\/\//i.test(String(u || '').trim());
const eachTag = (node, fn) => { for (const c of node.children || []) if (c.tag) { fn(c); eachTag(c, fn); } };
const sizeOf = (t, k) => { const css = new RegExp(`(?:^|;)\\s*(?:max-)?${k}\\s*:\\s*([\\d.]+)`).exec(t.attrs.style || ''), n = parseFloat(css ? css[1] : t.attrs[k]); return Number.isNaN(n) ? null : n; };
const isTracker = (t) => { const w = sizeOf(t, 'width'), h = sizeOf(t, 'height'); return (w != null && w <= 2) || (h != null && h <= 2) || /display\s*:\s*none|visibility\s*:\s*hidden/i.test(t.attrs.style || ''); };
const HIDE = /display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*[01](?:\.\d+)?(?:px|pt|em)?\s*(?:;|$)|opacity\s*:\s*0(?:\.0+)?\s*(?:;|$)|(?:max-)?height\s*:\s*0/i;
const textIn = (n) => (n.tag ? (n.children || []).map(textIn).join('') : n.text || '');

/** 清過的內容＋統計。images：要不要放外部圖片；cids：信裡附的圖 { cid: 網址 } */
export function prepare(html, { images = false, cids = {} } = {}) {
  const tree = parseHtml(String(html || '')), hosts = new Set(); let remote = 0, trackers = 0, hidden = '';
  eachTag(tree, (t) => {
    if (t.tag === 'img' && isWeb(t.attrs.src)) { if (isTracker(t)) trackers++; else remote++; try { hosts.add(new URL(t.attrs.src, 'https://x.invalid').hostname); } catch { /* 網址壞掉就不算 */ } }
    if (HIDE.test(t.attrs.style || '') || t.attrs.hidden !== undefined) hidden += textIn(t) + '\n';
  });
  // 就算按了顯示圖片，看不見的追蹤圖還是不載入
  const spies = new Set(); eachTag(tree, (t) => { if (t.tag === 'img' && isTracker(t)) spies.add(t.attrs.src); });
  const clean = sanitize(html, { style: true, asset: (src) => { const cid = /^cid:(.+)$/i.exec(src)?.[1]; if (cid) return cids[decodeURIComponent(cid)] || cids[cid] || null; if (/^data:image\/(png|jpe?g|gif|webp);/i.test(src)) return src; return images && isWeb(src) && !spies.has(src) ? src.replace(/^\/\//, 'https://') : null; } });
  return { html: clean, remote, trackers, hosts: [...hosts], hidden: hidden.trim() };
}
// 很多信其實沒有版面，只是包了一層 HTML：這種用芝芝自己的字體顯示最好讀
export function isPlainish(html) { let heavy = 0; eachTag(parseHtml(String(html || '')), (t) => { if (t.tag === 'table' || t.tag === 'center' || (t.tag === 'img' && !isTracker(t)) || /background(?:-color)?\s*:\s*(?!#?fff|white|transparent|none|initial|inherit)/i.test(t.attrs.style || '')) heavy++; }); return heavy === 0; }

const SHORT = /^(bit\.ly|t\.co|tinyurl\.com|goo\.gl|reurl\.cc|pse\.is|lihi\d?\.\w+|is\.gd|ow\.ly|buff\.ly|rb\.gy|cutt\.ly|ppt\.cc|psee\.io|maac\.io|supr\.link|shorturl\.at|t\.ly)$/i;
const base = (h) => { const p = h.replace(/^www\./, '').toLowerCase().split('.'), two = /^(com|co|org|net|edu|gov|idv|game|club|ac|or|ne)$/.test(p[p.length - 2]) && p[p.length - 1].length === 2; return p.slice(two ? -3 : -2).join('.'); };
const WRAP = ['url', 'q', 'u', 'target', 'redirect', 'redirect_url', 'dest', 'destination', 'link'];
/** 這個連結真的會去哪裡：{ url, host, path, warns:[…] } */
export function linkInfo(href, text = '') {
  let u; try { u = new URL(String(href).trim()); } catch { return { url: String(href), host: '', path: '', warns: ['這個網址不完整'] }; }
  if (u.protocol === 'mailto:' || u.protocol === 'tel:') return { url: u.href, host: decodeURIComponent(u.pathname), path: '', scheme: u.protocol.slice(0, -1), warns: [] };
  const warns = []; let real = u;
  for (const k of WRAP) { const v = u.searchParams.get(k); if (v && /^https?:\/\//i.test(v)) { try { real = new URL(v); warns.push(`會先經過 ${u.hostname} 再轉過去`); } catch { /* 不是網址 */ } break; } }
  const shown = /(?:https?:\/\/)?((?:[\w-]+\.)+[a-z]{2,})(?:[/:?#]|$)/i.exec(String(text).trim())?.[1];
  if (shown && base(shown) !== base(real.hostname) && base(shown) !== base(u.hostname)) warns.unshift(`上面寫的是 ${shown}，其實會去 ${real.hostname}`);
  if (/^(\d+\.){3}\d+$|^\[/.test(real.hostname)) warns.push('網址是一串數字，正常的網站很少這樣');
  if (/(^|\.)xn--/.test(real.hostname)) warns.push('網址用了長得像英文的特殊字');
  if (u.username || real.username) warns.push('網址裡有 @，前面那段是用來混淆的');
  if (SHORT.test(real.hostname)) warns.push('短網址，看不出真正會去哪裡');
  if (real.protocol === 'http:') warns.push('沒有加密，不要在上面輸入密碼');
  return { url: u.href, real: real.href, host: real.hostname, path: real.pathname + real.search, warns };
}
/** 信裡「寫的是一個網址、按下去是另一個」的連結 → 真正會去的網域 */
export function liars(html) { const out = new Set(); eachTag(parseHtml(String(html || '')), (t) => { if (t.tag !== 'a' || !isWeb(t.attrs.href)) return; const x = linkInfo(t.attrs.href, textIn(t)); if (x.warns.some((w) => w.startsWith('上面寫的是'))) out.add(x.host); }); return [...out]; }
// 名字寫著銀行，地址卻是別的網域
const BRANDS = [[/paypal/i, 'paypal.com'], [/apple(?! ?tree)|icloud/i, 'apple.com'], [/google|gmail/i, 'google.com'], [/microsoft|outlook/i, 'microsoft.com'], [/netflix/i, 'netflix.com'], [/amazon/i, 'amazon'], [/facebook|instagram|meta 帳號/i, 'facebook'], [/line ?(官方|台灣|pay)/i, 'line'], [/中華郵政/, 'post.gov.tw'], [/國稅局|財政部/, 'gov.tw']];
export function oddSender(from) { const hit = from?.email && BRANDS.find(([re]) => re.test(from.name || '')); if (!hit || from.email.includes(hit[1].split('.')[0])) return null; return `名字寫著「${from.name}」，但是從 ${from.email.split('@')[1]} 寄來的`; }

/** 放進 iframe 的整頁。沙盒裡不能跑程式，再加一層 CSP；外部圖片要使用者按了才放行 */
export function frameDoc(html, { images = false, plain = false, vars = '' } = {}) {
  const look = plain ? `:root{${vars}}body{color:var(--ink);background:transparent;font:16px/1.75 var(--font,system-ui,sans-serif)}a{color:var(--link)}blockquote{margin:.6em 0;padding-left:12px;border-left:2px solid var(--line);color:var(--ink2)}` : 'body{color:#222;background:#fff;font:15px/1.6 system-ui,sans-serif;padding:14px}';
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:${images ? ' https: http:' : ''}; style-src 'unsafe-inline'"><meta name="viewport" content="width=device-width"><meta name="referrer" content="no-referrer"><base target="_blank"><style>html{overflow-x:auto;overflow-y:hidden}body{margin:0;display:flow-root;overflow-wrap:anywhere;-webkit-text-size-adjust:100%}img{max-width:100%;height:auto}table{max-width:100%}pre{white-space:pre-wrap}${look}</style></head><body>${html}</body></html>`;
}
/** 退訂：List-Unsubscribe 標頭優先，沒有才找內文裡的退訂連結 */
export function unsubOf(header, html = '') {
  const list = String(header || '').match(/<([^<>]+)>/g)?.map((x) => x.slice(1, -1).trim()) || [], url = list.find((x) => /^https?:/i.test(x)), mail = list.find((x) => /^mailto:/i.test(x)); if (url || mail) return { url: url || null, mail: mail || null };
  let found = null; if (html) eachTag(parseHtml(html), (t) => { if (!found && t.tag === 'a' && isWeb(t.attrs.href) && (/退訂|取消訂閱|取消订阅|退订|不想再收到|unsubscribe|opt.?out/i.test(textIn(t)) || /unsubscribe|optout|opt-out/i.test(t.attrs.href))) found = t.attrs.href; }); return found ? { url: found, mail: null } : null;
}

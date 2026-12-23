// 格式轉換共用的字元判斷與小工具。純函式，Node 與瀏覽器都能用。

const SPACE = /\s/;                                  // 含全形空白、不換行空白
const PUNCT = /[\p{P}\p{S}]/u;
const WORD = /[\p{L}\p{N}]/u;
// 中日韓文字、注音、全形標點；“”‘’…— 也算，因為中文文章裡它們就是全形標點
const CJK = /[\u1100-\u11FF\u2E80-\u303F\u3040-\u30FF\u3100-\u33FF\u3400-\u4DBF\u4E00-\u9FFF\uA960-\uA97F\uAC00-\uD7FF\uF900-\uFAFF\uFE10-\uFE1F\uFE30-\uFE4F\uFF00-\uFFEF\u2018\u2019\u201C\u201D\u2026\u2014\u00B7]|[\u{1B000}-\u{1B2FF}\u{20000}-\u{3FFFF}]/u;

export const isSpace = (ch) => ch === '' || SPACE.test(ch);      // 開頭與結尾當成空白
export const isPunct = (ch) => ch !== '' && PUNCT.test(ch);
export const isCJK = (ch) => ch !== '' && CJK.test(ch);
export const isWord = (ch) => ch !== '' && WORD.test(ch);
export const isDigit = (ch) => ch >= '0' && ch <= '9' && ch.length === 1;
export const isAsciiWord = (ch) => ch.length === 1 && /[A-Za-z0-9]/.test(ch);
export const ASCII_PUNCT = /[!-/:-@[-`{-~]/;
export const isAsciiPunct = (ch) => ch !== undefined && ch.length === 1 && ASCII_PUNCT.test(ch);

// 取某個位置前／後的「一個字」（表情符號、罕用字是兩個單位，要一起拿）
export function charBefore(s, i) {
  if (i <= 0) return '';
  const lo = s.charCodeAt(i - 1);
  if (lo >= 0xDC00 && lo <= 0xDFFF && i > 1) { const hi = s.charCodeAt(i - 2); if (hi >= 0xD800 && hi <= 0xDBFF) return s.slice(i - 2, i); }
  return s[i - 1];
}
export function charAfter(s, i) {
  if (i >= s.length) return '';
  const hi = s.charCodeAt(i);
  if (hi >= 0xD800 && hi <= 0xDBFF && i + 1 < s.length) { const lo = s.charCodeAt(i + 1); if (lo >= 0xDC00 && lo <= 0xDFFF) return s.slice(i, i + 2); }
  return s[i];
}

// 只去掉半形空白與 Tab：String.trim() 會連段首的全形空白「　　」一起吃掉
export const trimSp = (s) => s.replace(/^[ \t\n\r\f]+/, '').replace(/[ \t\n\r\f]+$/, '');
export const trimEndSp = (s) => { let i = s.length; while (i > 0) { const c = s.charCodeAt(i - 1); if (c !== 32 && c !== 9 && c !== 10 && c !== 13 && c !== 12) break; i--; } return i === s.length ? s : s.slice(0, i); };

const HTML_ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' };
export const escapeHtml = (s) => String(s ?? '').replace(/[&<>"'`]/g, (c) => HTML_ESC[c]);
export const escapeText = (s) => String(s ?? '').replace(/[&<>]/g, (c) => HTML_ESC[c]);

// XML 不收的控制字元與落單的代理字，寫檔前先拿掉，否則 Word 會說檔案毀損
export function cleanXml(s) {
  return String(s ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/g, '\uFFFD')
    .replace(/(^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '$1\uFFFD');
}
export const escapeXml = (s) => cleanXml(s).replace(/[&<>"]/g, (c) => HTML_ESC[c]);

// 隨機短代號：一次取一批亂數，避免一份大檔案每個區塊都呼叫一次
const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';
let pool = null, at = 0;
export function randomId(n = 8) {
  let out = '';
  while (out.length < n) {
    if (!pool || at >= pool.length) { pool = globalThis.crypto.getRandomValues(new Uint8Array(4096)); at = 0; }
    const b = pool[at++];
    if (b < 252) out += ALPHABET[b % 36];            // 252＝36×7，丟掉多的才平均
  }
  return out;
}

// 擋掉會執行程式的網址；比對前先去掉控制字元與空白，因為瀏覽器解析網址時也會忽略它們
const BAD_SCHEME = /^(?:javascript|vbscript|livescript|mocha|jscript|data|view-source|blob|filesystem|about|jar)$/i;
export function urlScheme(url) {
  const m = /^([a-z][a-z0-9+.-]*):/i.exec(String(url ?? '').replace(/[\u0000-\u0020\u007F-\u00A0\u00AD\u200B-\u200F\u2028-\u202F\u2060\uFEFF]+/g, ''));
  return m ? m[1].toLowerCase() : '';
}
export const isSafeHref = (url) => { const s = urlScheme(url); return !s || !BAD_SCHEME.test(s); };
// 圖片、聲音、影片的 data: 沒有地方可以執行程式；svg 不收，因為單獨打開時會
const DATA_MEDIA = /^data:(?:image\/(?:png|jpe?g|gif|webp|avif|bmp|x-icon|vnd\.microsoft\.icon)|(?:audio|video)\/[\w.+-]+)(?:;[\w-]+(?:=[\w-]+)?)*;base64,[A-Za-z0-9+/=\s]*$/i;
export const isSafeSrc = (url) => isSafeHref(url) || DATA_MEDIA.test(String(url).trim()) || /^blob:/i.test(String(url).trim());

// 物件代號用的 26 碼（和 core/id.mjs 同一種格式）。給了 now 才帶時間；沒給就全部隨機，因為這裡不讀系統時間
const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export function randomUlid(now) {
  let head = '';
  if (now !== undefined) for (let i = 0, n = Math.floor(+new Date(now)) || 0; i < 10; i++) { head = B32[n % 32] + head; n = Math.floor(n / 32); }
  const r = globalThis.crypto.getRandomValues(new Uint8Array(26 - head.length));
  return head + [...r].map((b, i) => B32[!head && i === 0 ? b & 7 : b & 31]).join('');
}

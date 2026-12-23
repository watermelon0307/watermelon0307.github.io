// ZIP 讀寫（docx、epub、備份、Obsidian 筆記庫共用）。壓縮與解壓用 fflate，目錄自己讀：
// 中文檔名常常沒有標明編碼（Windows 存 Big5／GBK、舊的 Mac 存 UTF-8），要自己猜；大小與密碼也要先檢查。
//
//   zip({ '資料夾/筆記.md': '文字或 Uint8Array', … }, { now, level }) → Uint8Array
//   unzip(bytes, { filter?, onError?, maxBytes? }) → { 檔名: Uint8Array }
//   listZip(bytes) → [{ name, size, dir, mtime（毫秒，可能沒有）, … }]　只看目錄，不解壓
//   toBytes(字串) / toText(bytes)　UTF-8 互轉
import * as umd from '../../vendor/fflate/fflate.umd.js';

// 這份 fflate 是舊式打包：Node 從 default 拿，瀏覽器掛在全域
const { zipSync, inflateSync } = umd.default || globalThis.fflate;

const MAX_TOTAL = 1024 * 1024 * 1024;                 // 解開後超過 1 GB 的不收，避免分頁當掉
const PACKED = /\.(?:png|jpe?g|gif|webp|avif|heic|mp3|m4a|aac|ogg|opus|mp4|webm|mov|mkv|zip|7z|rar|gz|docx|xlsx|pptx|epub|woff2?)$/i;
const enc = new TextEncoder(), dec = new TextDecoder('utf-8');

export class ZipError extends Error { constructor(message) { super(message); this.name = 'ZipError'; } }

export const toBytes = (s) => (typeof s === 'string' ? enc.encode(s) : s instanceof Uint8Array ? s : s instanceof ArrayBuffer ? new Uint8Array(s) : ArrayBuffer.isView(s) ? new Uint8Array(s.buffer, s.byteOffset, s.byteLength) : fail('壓縮的內容要是文字或位元組'));
// 記事本存的檔案可能是 UTF-16 或 Big5／GBK，不能一律當 UTF-8
export function toText(bytes) {
  if (typeof bytes === 'string') return bytes;
  const b = toBytes(bytes);
  if (b[0] === 0xFF && b[1] === 0xFE) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0xFE && b[1] === 0xFF) return new TextDecoder('utf-16be').decode(b);
  if (b.subarray(0, 4000).includes(0)) {                // 一般文字檔不會有 0：有就是沒寫開頭記號的 UTF-16，兩種順序都解解看
    const like = (code) => new TextDecoder(code).decode(b.subarray(0, 4000)).match(/[\u0009-\u007E\u3000-\u30FF\u4E00-\u9FFF\uFF01-\uFF5E]/g)?.length || 0;
    return new TextDecoder(like('utf-16le') >= like('utf-16be') ? 'utf-16le' : 'utf-16be').decode(b);
  }
  return utf8(b) ?? patched(b) ?? new TextDecoder(guessLegacy(b)).decode(b);
}
// 幾萬字裡只壞了幾個位元組（傳輸中斷、最後一個字被切斷）的還是 UTF-8，不能因此整份當成 Big5
function patched(b) {
  const s = dec.decode(b), lost = s.match(/\uFFFD/g)?.length || 0, wide = s.match(/[^\u0000-\u007F\uFFFD]/g)?.length || 0;
  return lost * 30 < wide ? s : null;
}
const fail = (m) => { throw new ZipError(m); };
const utf8 = (b) => { try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return null; } };

// ── 寫 ──

// opts.now：檔案時間（不給就寫 1980-01-01，也就是「沒有日期」）。值可以是 { data, level } 指定壓縮程度
export function zip(files, { now, level = 6 } = {}) {
  const out = {}, given = new Date(now ?? NaN), year = given.getFullYear(), mtime = year >= 1980 && year < 2100 ? given : new Date(1980, 0, 1);      // ZIP 只記得住 1980–2099 年；手機時間亂掉也要包得起來
  for (const [name, v] of Object.entries(files || {})) {
    const own = v && typeof v === 'object' && 'data' in v && !ArrayBuffer.isView(v), data = toBytes(own ? v.data : v), path = name.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!path) continue;
    out[path] = [data, { level: own && v.level !== undefined ? v.level : PACKED.test(path) ? 0 : level, mtime }];
  }
  return zipSync(out);
}

// ── 讀 ──

const u16 = (b, i) => b[i] | (b[i + 1] << 8);
const u32 = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;
const u64 = (b, i) => u32(b, i) + u32(b, i + 4) * 4294967296;

// 目錄在檔案最後面；結尾可能還有註解，所以往前找記號
function findEnd(b) {
  for (let i = b.length - 22; i >= 0 && i >= b.length - 65557; i--) if (u32(b, i) === 0x06054B50 && i + 22 + u16(b, i + 20) <= b.length) return i;
  return -1;
}
export function listZip(bytes) {
  const b = toBytes(bytes), end = findEnd(b);
  if (end < 0) fail(b.length < 4 || u32(b, 0) !== 0x04034B50 ? '這不是 ZIP 格式的檔案' : '這個 ZIP 不完整，可能沒有下載完');
  let count = u16(b, end + 10), at = u32(b, end + 16);
  if ((count === 0xFFFF || at === 0xFFFFFFFF) && end >= 20 && u32(b, end - 20) === 0x07064B50) {
    const e = u64(b, end - 12);
    if (e + 56 <= b.length && u32(b, e) === 0x06064B50) { count = u64(b, e + 32); at = u64(b, e + 48); }
  }
  // 前面被加了東西（自解壓程式）時，目錄位置要整個往後移
  const size = u32(b, end + 12), shift = size !== 0xFFFFFFFF && at + size < end && u32(b, end - size) === 0x02014B50 && u32(b, at) !== 0x02014B50 ? end - size - at : 0;
  const list = [];
  for (let i = at + shift, n = 0; n < count; n++) {
    if (i + 46 > b.length || u32(b, i) !== 0x02014B50) fail('這個 ZIP 的目錄壞了，請重新下載或重新壓縮一次');
    const nameLen = u16(b, i + 28), extraLen = u16(b, i + 30), next = i + 46 + nameLen + extraLen + u16(b, i + 32);
    const e = { raw: b.subarray(i + 46, i + 46 + nameLen), flag: u16(b, i + 8), method: u16(b, i + 10), crc: u32(b, i + 16), packed: u32(b, i + 20), size: u32(b, i + 24), at: u32(b, i + 42) };
    const day = u16(b, i + 14), clock = u16(b, i + 12);
    if (day >> 9 > 0) e.mtime = new Date(1980 + (day >> 9), ((day >> 5) & 15) - 1, day & 31, clock >> 11, (clock >> 5) & 63, (clock & 31) * 2).getTime();      // 1980 年是「沒有日期」
    readExtra(b.subarray(i + 46 + nameLen, i + 46 + nameLen + extraLen), e);
    e.at += shift;
    list.push(e);
    i = next;
  }
  nameAll(list);
  return list;
}
function readExtra(x, e) {
  for (let i = 0; i + 4 <= x.length;) {
    const id = u16(x, i), len = u16(x, i + 2), end = i + 4 + len;
    if (id === 1) { let k = i + 4; for (const f of ['size', 'packed', 'at']) if (e[f] === 0xFFFFFFFF && k + 8 <= end) { e[f] = u64(x, k); k += 8; } }
    if (id === 0x5455 && x[i + 4] & 1 && len >= 5) e.mtime = u32(x, i + 5) * 1000;      // 有寫世界時間的比較準
    if (id === 0x7075 && x[i + 4] === 1) e.unicode = x.subarray(i + 9, end);
    i = end;
  }
}
function nameAll(list) {
  let legacy = null;
  for (const e of list) {
    const text = e.unicode ? utf8(e.unicode) : null;
    e.name = text ?? utf8(e.raw);
    if (e.name === null) {
      legacy ||= guessLegacy(...list.map((x) => x.raw));      // 同一個壓縮檔裡編碼都一樣，全部的檔名一起猜比較準
      e.name = new TextDecoder(legacy).decode(e.raw);
    }
    if (/(^|[\\/])\.\.([\\/]|$)|^[\\/~]|^[A-Za-z]:|\\/.test(e.name)) e.odd = e.name;   // 原本想跑到外面的檔名：照樣改成安全的，要不要收由用的人決定
    e.name = safePath(e.name);
    e.dir = e.name.endsWith('/');
    delete e.raw; delete e.unicode;
  }
}
// 只留資料夾裡面的相對路徑：反斜線、磁碟機代號、.. 都不能跑到外面去
export function safePath(name) {
  const s = name.replace(/\\/g, '/').replace(/\u0000/g, ''), out = [];
  for (const p of s.replace(/^[A-Za-z]:\//, '/').split('/')) { if (p === '..') out.pop(); else if (p && p !== '.') out.push(p); }
  return (out.join('/') + (s.endsWith('/') && out.length ? '/' : '')).normalize('NFC');   // Mac 會把 é、が 拆成兩個字存
}

// Big5 還是 GBK：看哪一種解出來落在「常用字」的位元組區比較多
export function guessLegacy(...parts) {
  let big5 = 0, gbk = 0, kana = 0;
  for (const b of parts) {
    for (let i = 0; i < b.length; i++) {
      if (b[i] < 0x81) continue;
      const hi = b[i], lo = b[i + 1] ?? 0;
      if (hi >= 0xA4 && hi <= 0xC6 && ((lo >= 0x40 && lo <= 0x7E) || lo >= 0xA1)) big5 += lo < 0x7F ? 3 : 2; else if (hi >= 0xC9 && hi <= 0xF9) big5 -= 1; else if (hi === 0xA1) big5 += 1;
      if (hi >= 0xB0 && hi <= 0xD7 && lo >= 0xA1) gbk += 3; else if (hi >= 0xA1 && hi <= 0xA3 && lo >= 0xA1) gbk += 1; else if (lo < 0x80) gbk -= 2;
      if ((hi === 0x82 || hi === 0x83) && lo >= 0x40) kana += 3; else if (hi >= 0x88 && hi <= 0x9F) kana += 1;
      i++;
    }
  }
  return kana > big5 && kana > gbk ? 'shift_jis' : gbk > big5 ? 'gb18030' : 'big5';
}

let table = null;
export function crc32(b) {
  if (!table) table = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? (n >>> 1) ^ 0xEDB88320 : n >>> 1; return n >>> 0; });
  let c = 0xFFFFFFFF;
  for (let i = 0; i < b.length; i++) c = table[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function extract(b, e) {
  if (e.dir) return new Uint8Array(0);
  if (e.flag & 1) fail(`「${e.name}」有密碼保護，請先解開再匯入`);
  if (e.method !== 0 && e.method !== 8) fail(`「${e.name}」的壓縮方式不支援，請用一般的 ZIP 重新壓縮`);
  if (e.at + 30 > b.length || u32(b, e.at) !== 0x04034B50) fail(`「${e.name}」壞了，可能沒有下載完`);
  const from = e.at + 30 + u16(b, e.at + 26) + u16(b, e.at + 28), src = b.subarray(from, from + e.packed);
  if (src.length < e.packed) fail(`「${e.name}」不完整，可能沒有下載完`);
  let data;
  try { data = e.method ? inflateSync(src, { out: new Uint8Array(e.size) }) : src.slice(); } catch { fail(`「${e.name}」壞了，解不開`); }
  if (data.length !== e.size || (e.crc && crc32(data) !== e.crc)) fail(`「${e.name}」的內容和壓縮時不一樣，檔案可能壞了`);
  return data;
}

// opts.filter({ name, size, dir })：回 false 的不解　opts.onError(訊息, 檔名)：有給就跳過壞掉的那個繼續，沒給就丟出錯誤
export function unzip(bytes, { filter, onError, maxBytes = MAX_TOTAL } = {}) {
  const b = toBytes(bytes), out = {};
  let total = 0;
  for (const e of listZip(b)) {
    if (!e.name || (filter && !filter(e))) continue;
    if ((total += e.size) > maxBytes) fail(`解開後超過 ${Math.round(maxBytes / 1048576)} MB，檔案太大了，請分成幾個再匯入`);
    let data;
    try { data = extract(b, e); } catch (err) { if (!onError || !(err instanceof ZipError)) throw err; onError(err.message, e.name); continue; }
    Object.defineProperty(out, e.name, { value: data, enumerable: true, writable: true, configurable: true });
  }
  return out;
}
export const decodeUtf8 = (b) => dec.decode(b);

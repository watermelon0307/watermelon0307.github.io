import { define } from './registry.mjs';
import { CalcError, Grid, flat, halfWidth, isBlank, isNumeric, readNumber, tidy, toNumber, toText, sameValue } from '../values.mjs';
import { parseDate } from '../dates.mjs';
import { formatText } from '../numfmt.mjs';
import { chineseNumeral, readChinese } from '../chinese.mjs';
import { compileRegex } from '../regex.mjs';
import { fail, need, roundTo } from './shared.mjs';
import { hasWildcard, wildcard } from './criteria.mjs';

const MAX_TEXT = 1000000;
const HAS_PAIR = /[\ud800-\udbff]/;
/** 表情符號佔兩個單位；用「字」來數，LEFT 才不會切出半個字。 */
const chars = (s) => (HAS_PAIR.test(s) ? Array.from(s) : null);
const cut = (s, from, to) => { const c = chars(s); return c ? c.slice(from, to).join('') : s.slice(from, to); };
const size = (s) => chars(s)?.length ?? s.length;
const count = (n, what = '字數') => { need(n >= 0, `${what}不能是負的。`, '#VALUE!'); return Math.trunc(n); };

/** 找第幾個字；字數與內部單位不同時要換算。 */
function position(s, from, search) {
  need(from >= 1 && from <= size(s) + 1, '起始位置超出文字的長度。', '#VALUE!');
  const c = chars(s), offset = c ? c.slice(0, from - 1).join('').length : from - 1, hit = search(s.slice(offset));
  if (hit < 0) return -1;
  return c ? Array.from(s.slice(0, offset + hit)).length + 1 : offset + hit + 1;
}
function find(what, s, from = 1) {
  const p = position(s, Math.trunc(from), (rest) => rest.indexOf(what));
  return p < 0 ? fail('#VALUE!', `文字裡找不到「${what}」。`) : p;
}
function search(what, s, from = 1) {
  const p = position(s, Math.trunc(from), (rest) => (hasWildcard(what) ? rest.search(wildcard(what, false)) : rest.toLowerCase().indexOf(what.toLowerCase())));
  return p < 0 ? fail('#VALUE!', `文字裡找不到「${what}」。`) : p;
}

/** 第幾次出現的才換；沒指定就全部換掉。 */
function substitute(s, from, to, nth) {
  if (!from) return s;
  if (nth === undefined) return s.split(from).join(to);
  need(nth >= 1, '第幾個要從 1 開始。', '#VALUE!');
  let i = -1;
  for (let k = 0; k < Math.trunc(nth); k++) { i = s.indexOf(from, k ? i + from.length : 0); if (i < 0) return s; }
  return s.slice(0, i) + to + s.slice(i + from.length);
}

const listOf = (args) => args.flatMap((a) => (a instanceof Grid ? flat(a) : a === undefined ? [] : [a]));
const words = (values) => values.map((v) => { if (v instanceof CalcError) throw v; return toText(v); });
const limit = (s) => { need(s.length <= MAX_TEXT, '組出來的文字太長了。', '#VALUE!'); return s; };
/** 分隔符號可以給好幾個，會輪流使用。 */
function textJoin(sep, skip, ...rest) {
  const seps = words(sep instanceof Grid ? flat(sep) : [sep]), list = words(listOf(rest)).filter((s) => !skip || s !== '');
  return limit(list.map((s, i) => (i ? seps[(i - 1) % seps.length] : '') + s).join(''));
}

// ── 切開文字 ──
const delimiters = (d) => (d === undefined ? [] : words(d instanceof Grid ? flat(d) : [d]).filter((s) => s !== ''));
const escapeRe = (s) => s.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');
const splitter = (list, ignoreCase) => new RegExp([...list].sort((a, b) => b.length - a.length).map(escapeRe).join('|'), ignoreCase ? 'giu' : 'gu');
const cell = (s) => readNumber(s)?.n ?? parseDate(s) ?? s;
function split(text, delim, each = true, tidyUp = true) {
  need(delim, '要給一個分隔符號。', '#VALUE!');
  const parts = text.split(each ? splitter(Array.from(delim), false) : splitter([delim], false)).filter((s) => !tidyUp || s !== '');
  return Grid.row(parts.length ? parts.map((s) => (readNumber(s) && !/^0\d/.test(s.trim()) ? cell(s) : s)) : ['']);
}
function textSplit(text, colSep, rowSep, skip = false, ignoreCase = false, pad) {
  const cols = delimiters(colSep), rows = delimiters(rowSep);
  need(cols.length || rows.length, '要給一個分隔符號。', '#VALUE!');
  const lines = (rows.length ? text.split(splitter(rows, ignoreCase)) : [text]).filter((s) => !skip || s !== '');
  const data = lines.map((s) => (cols.length ? s.split(splitter(cols, ignoreCase)).filter((x) => !skip || x !== '') : [s]));
  const width = Math.max(1, ...data.map((l) => l.length)), blank = pad === undefined ? new CalcError('#N/A', '這一列切出來的個數比較少。') : pad;
  return data.length ? Grid.make(data.length, width, (r, c) => (c < data[r].length ? data[r][c] : blank)) : new CalcError('#CALC!', '切開之後沒有內容。');
}
/** TEXTBEFORE／TEXTAFTER：第幾個分隔符號之前或之後，負數從後面數。 */
function around(after) {
  return (text, delim, nth = 1, ignoreCase = 0, toEnd = 0, missing) => {
    const list = delimiters(delim), n = Math.trunc(nth);
    need(n !== 0, '第幾個不能是 0。', '#VALUE!');
    if (!list.length) return after === (n > 0) ? text : '';
    const hits = [...text.matchAll(splitter(list, !!ignoreCase))].map((m) => [m.index, m.index + m[0].length]);
    if (toEnd) { if (n > 0) hits.push([text.length, text.length]); else hits.unshift([0, 0]); }
    const hit = n > 0 ? hits[n - 1] : hits[hits.length + n];
    if (!hit) return missing === undefined ? fail('#N/A', `文字裡找不到${Math.abs(n) > 1 ? `第 ${Math.abs(n)} 個` : ''}「${list[0]}」。`) : missing;
    return after ? text.slice(hit[1]) : text.slice(0, hit[0]);
  };
}

// ── 正規表示式 ──
const pattern = (src, flags, insensitive) => { const r = compileRegex(src, flags + (insensitive ? 'i' : '')); if (r.error) fail('#VALUE!', r.error); return r.regex; };
const guard = (text) => { need(text.length <= 200000, '文字太長了，先切短再找。', '#VALUE!'); return text; };
function regexExtract(text, src, mode, insensitive = 0) {
  const re = pattern(src, mode === 1 ? 'g' : '', insensitive);
  if (mode === 1) { const all = [...guard(text).matchAll(re)].map((m) => m[0]); return all.length ? Grid.column(all) : fail('#N/A', '沒有符合樣式的文字。'); }
  const m = re.exec(guard(text));
  if (!m) fail('#N/A', '沒有符合樣式的文字。');
  const groups = m.slice(1).map((g) => g ?? '');
  if (mode === undefined || mode === 2) return groups.length > 1 ? Grid.row(groups) : groups[0] ?? m[0];
  return m[0];
}
function regexReplace(text, src, to, nth = 0, insensitive = 0) {
  const re = pattern(src, 'g', insensitive);
  if (!nth) return guard(text).replace(re, to);
  const hits = [...guard(text).matchAll(re)], hit = nth > 0 ? hits[nth - 1] : hits[hits.length + nth];
  if (!hit) return text;
  return text.slice(0, hit.index) + hit[0].replace(pattern(src, '', insensitive), to) + text.slice(hit.index + hit[0].length);
}

// ── 全形半形、大小寫 ──
const KANA = { '。': '｡', '「': '｢', '」': '｣', '、': '､' };
const toHalf = (s) => halfWidth(s).replace(/[。「」、]/g, (c) => KANA[c]);
const toFull = (s) => s.replace(/[!-~]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xFEE0)).replace(/ /g, '\u3000');
const proper = (s) => s.toLowerCase().replace(/\p{L}+/gu, (w) => w[0].toUpperCase() + w.slice(1));
/** Excel 的 TRIM 清不掉全形空白和網頁貼上來的不斷行空白，這裡一起處理。 */
const trim = (s) => s.replace(/[ \u00a0\u3000]+/g, (m, i, all) => (i === 0 || i + m.length === all.length ? '' : ' '));
/** 固定欄寬的資料檔會用位元組切；切在中文字的正中間時，那半個字用空格代替，欄位才不會錯開。 */
function bytes(s, from, to) {
  let out = '', at = 0;
  for (const ch of s) {
    const w = byteLength(ch), a = Math.max(from, at), b = Math.min(to, at + w);
    if (b > a) out += b - a === w ? ch : ' ';
    at += w;
    if (at >= to) break;
  }
  return out;
}
const byteLength = (s) => [...s].reduce((n, c) => n + (/[\u0000-\u00ff\uff61-\uff9f]/.test(c) ? 1 : 2), 0);

function code(s) { need(s, '文字是空的。', '#VALUE!'); return s.codePointAt(0); }
function char(n) { n = Math.trunc(n); need(n >= 1 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff), '沒有這個編號的字。', '#VALUE!'); return String.fromCodePoint(n); }
/** 試算表是分隔符號在前，資料庫公式與程式語言習慣清單在前；只有一邊是清單，分得出來。 */
const join = (sep, ...rest) => (sep instanceof Grid && rest.length === 1 && !(rest[0] instanceof Grid) ? textJoin(rest[0], false, sep) : textJoin(sep, false, ...rest));
const grouped = (n, d, plain) => { d = Math.trunc(d); const x = roundTo(n, d); return formatText(x, `${plain ? '0' : '#,##0'}${d > 0 ? '.' + '0'.repeat(Math.min(d, 30)) : ''}`); };

function value(v) {
  if (isNumeric(v)) return v;
  if (typeof v === 'boolean') fail('#VALUE!', 'TRUE 和 FALSE 不是數字。');
  const s = toText(v), n = readNumber(s);
  return n ? n.n : toNumber(parseDate(s) ?? readChinese(s.replace(/\s/g, '')) ?? s);
}
function numberValue(text, dot = '.', comma = ',') {
  let s = halfWidth(text).replace(/\s/g, '');
  need(dot && comma && dot[0] !== comma[0], '小數點和千分位要用不同的符號。', '#VALUE!');
  if (!s) return 0;
  const [head, ...tail] = s.split(dot[0]);
  need(tail.length < 2 && !tail.join('').includes(comma[0]), `「${text}」不是數字。`, '#VALUE!');
  s = head.split(comma[0]).join('') + (tail.length ? '.' + tail[0] : '');
  const pct = s.length - s.replace(/%+$/, '').length, n = readNumber(s.slice(0, s.length - pct) || '0');
  if (!n) fail('#VALUE!', `「${text}」不是數字。`);
  return tidy(n.n / 100 ** pct);
}
/** 找文字，也可以找清單裡有沒有這一項。 */
function includes(where, what) {
  if (!(where instanceof Grid) || (where.rows * where.cols === 1 && typeof where.at(0, 0) === 'string')) return toText(where).toLowerCase().includes(toText(what).toLowerCase());
  return flat(where).some((v) => (v && typeof v === 'object' && !isNumeric(v) ? v.id === what || sameValue(toText(v), what, true) : !isBlank(v) && sameValue(v, what, true)));
}
const progress = (ratio, width = 10) => { const w = Math.min(100, Math.max(1, Math.trunc(width))), n = Math.round(Math.min(1, Math.max(0, ratio)) * w); return '█'.repeat(n) + '░'.repeat(w - n); };

define('文字', [
  ['CONCAT', '文字1, [文字2], …', '把文字接起來，可以放整個範圍', 'CONCAT("芝", "芝")', '芝芝', 'a+', (...a) => limit(words(listOf(a)).join(''))],
  ['CONCATENATE', '文字1, [文字2], …', '把文字接起來，和 & 一樣', 'CONCATENATE("2026", "年")', '2026年', 's+', (...a) => limit(a.join(''))],
  ['TEXTJOIN', '分隔符號, 略過空白, 文字1, …', '用分隔符號把一整排文字接起來', 'TEXTJOIN("、", TRUE, {"蘋果","","香蕉"})', '蘋果、香蕉', 'aba+', textJoin],
  ['JOIN', '分隔符號, 範圍1, …', '用分隔符號接起來，空白也會留著；寫成 JOIN(範圍, 分隔符號) 也可以', 'JOIN("-", {1,2,3})', '1-2-3', 'aa+', join],
  ['LEFT', '文字, [字數]', '從左邊取幾個字', 'LEFT("起司蛋糕", 2)', '起司', 'sn?', (s, n = 1) => cut(s, 0, count(n))],
  ['RIGHT', '文字, [字數]', '從右邊取幾個字', 'RIGHT("起司蛋糕", 2)', '蛋糕', 'sn?', (s, n = 1) => { const k = count(n); return k ? cut(s, Math.max(0, size(s) - k)) : ''; }],
  ['MID', '文字, 第幾個字開始, 字數', '從中間取幾個字', 'MID("起司蛋糕", 2, 2)', '司蛋', 'snn', (s, from, n) => { need(from >= 1, '要從第 1 個字以後開始。', '#VALUE!'); return cut(s, Math.trunc(from) - 1, Math.trunc(from) - 1 + count(n)); }],
  ['LEN', '文字', '有幾個字', 'LEN("起司蛋糕")', '4', 's', size],
  ['LEFTB', '文字, [位元組數]', '取左邊幾個位元組，中文字算 2；切到半個字就補空格', 'LEFTB("起司abc", 5)', '起司a', 'sn?', (s, n = 1) => bytes(s, 0, count(n))],
  ['RIGHTB', '文字, [位元組數]', '取右邊幾個位元組，中文字算 2', 'RIGHTB("起司abc", 5)', '司abc', 'sn?', (s, n = 1) => { const all = byteLength(s); return bytes(s, Math.max(0, all - count(n)), all); }],
  ['MIDB', '文字, 從第幾個, 幾個位元組', '從中間取幾個位元組，中文字算 2', 'MIDB("起司abc", 3, 3)', '司a', 'snn', (s, from, n) => { need(from >= 1, '從第 1 個開始數。', '#VALUE!'); return bytes(s, Math.trunc(from) - 1, Math.trunc(from) - 1 + count(n)); }],
  ['LENB', '文字', '佔幾個位元組，中文字算 2', 'LENB("起司abc")', '7', 's', byteLength],
  ['LOWER', '文字', '英文變小寫', 'LOWER("CHIZU")', 'chizu', 's', (s) => s.toLowerCase()],
  ['UPPER', '文字', '英文變大寫', 'UPPER("chizu")', 'CHIZU', 's', (s) => s.toUpperCase()],
  ['PROPER', '文字', '每個英文字的第一個字母變大寫', 'PROPER("hello world")', 'Hello World', 's', proper],
  ['TRIM', '文字', '去掉前後多餘的空白，中間連續的只留一個；全形空白也算', 'TRIM("  起司   蛋糕 ")', '起司 蛋糕', 's', trim],
  ['CLEAN', '文字', '去掉換行這類看不見的字元', 'CLEAN("起司" & CHAR(10) & "蛋糕")', '起司蛋糕', 's', (s) => s.replace(/[\u0000-\u001f\u007f\u200b\ufeff]/g, '')],
  ['SUBSTITUTE', '文字, 原本的字, 新的字, [第幾個]', '把文字裡的某些字換掉', 'SUBSTITUTE("2026-12-24", "-", "/")', '2026/12/24', 'sssn?', substitute],
  ['REPLACE', '文字, 第幾個字開始, 字數, 新的字', '把指定位置的字換掉', 'REPLACE("0912345678", 5, 3, "***")', '0912***678', 'snns', (s, from, n, to) => { need(from >= 1, '要從第 1 個字以後開始。', '#VALUE!'); const i = Math.trunc(from) - 1; return cut(s, 0, i) + to + cut(s, i + count(n)); }],
  ['REPT', '文字, 次數', '重複幾次', 'REPT("★", 3)', '★★★', 'sn', (s, n) => { const k = count(n, '次數'); need(s.length * k <= 100000, '重複太多次了。', '#VALUE!'); return s.repeat(k); }],
  ['FIND', '要找的字, 文字, [從第幾個字]', '在第幾個字，分大小寫', 'FIND("蛋", "起司蛋糕")', '3', 'ssn?', find],
  ['SEARCH', '要找的字, 文字, [從第幾個字]', '在第幾個字，不分大小寫，可以用 * 和 ?', 'SEARCH("ZU", "chizu")', '4', 'ssn?', search],
  ['EXACT', '文字1, 文字2', '是不是完全一樣，分大小寫', 'EXACT("Chizu", "chizu")', 'FALSE', 'ss', (a, b) => a === b],
  ['TEXT', '值, 格式', '照指定格式變成文字', 'TEXT(DATE(2026,12,24), "yyyy年m月d日 aaaa")', '2026年12月24日 星期四', 'vs', (v, f) => (typeof v === 'string' && (readNumber(v) || parseDate(v)) && !f.includes('@') ? formatText(readNumber(v)?.n ?? parseDate(v), f) : formatText(v, f || ';;;'))],
  ['VALUE', '文字', '把看起來像數字的文字變成數字，千分位、百分比、中文數字都可以', 'VALUE("1,200")', '1200', 'v', value],
  ['NUMBERVALUE', '文字, [小數點], [千分位]', '用指定的小數點符號讀數字', 'NUMBERVALUE("1.200,5", ",", ".")', '1200.5', 'ss?s?', numberValue],
  ['FIXED', '數字, [小數位], [不要千分位]', '固定小數位的文字', 'FIXED(1234.5, 2)', '1,234.50', 'nn?b?', (n, d = 2, plain = false) => grouped(n, d, plain)],
  ['DOLLAR', '數字, [小數位]', '加上 $ 和千分位的文字', 'DOLLAR(1234.5)', '$1,234.50', 'nn?', (n, d = 2) => `${roundTo(n, Math.trunc(d)) < 0 ? '-' : ''}$${grouped(Math.abs(n), d, false)}`],
  ['CHAR', '編號', '編號對應的字，10 是換行', 'CHAR(65)', 'A', 'n', char, { alias: ['UNICHAR'] }],
  ['CODE', '文字', '第一個字的編號', 'CODE("A")', '65', 's', code, { alias: ['UNICODE'] }],
  ['T', '值', '是文字就原樣，不是就變空白', 'T("起司")', '起司', 'v', (v) => (typeof v === 'string' ? v : '')],
  ['SPLIT', '文字, 分隔符號, [每個字都算], [略過空白]', '用符號切開，往右展開', 'COUNTA(SPLIT("蘋果,香蕉,芒果", ","))', '3', 'ssb?b?', split],
  ['TEXTSPLIT', '文字, [換欄符號], [換列符號], [略過空白], [不分大小寫], [補空格]', '用符號切成一個表格', 'ROWS(TEXTSPLIT("a=1;b=2", "=", ";"))', '2', 'sa?a?b?b?v?', textSplit],
  ['TEXTBEFORE', '文字, 分隔符號, [第幾個], [不分大小寫], [以結尾當分隔], [找不到時]', '分隔符號前面的文字', 'TEXTBEFORE("chizu@example.com", "@")', 'chizu', 'sai?i?i?v?', around(false)],
  ['TEXTAFTER', '文字, 分隔符號, [第幾個], [不分大小寫], [以結尾當分隔], [找不到時]', '分隔符號後面的文字', 'TEXTAFTER("chizu@example.com", "@")', 'example.com', 'sai?i?i?v?', around(true)],
  ['REGEXMATCH', '文字, 樣式, [不分大小寫]', '有沒有符合正規表示式', 'REGEXMATCH("A-1024", "[0-9]+")', 'TRUE', 'ssi?', (s, p, i = 0) => pattern(p, '', i).test(guard(s)), { alias: ['REGEXTEST'] }],
  ['REGEXEXTRACT', '文字, 樣式, [1 全部／2 各組], [不分大小寫]', '取出符合正規表示式的部分；樣式有括號就取括號裡的', 'REGEXEXTRACT("訂單 A-1024", "[0-9]+")', '1024', 'ssi?i?', regexExtract],
  ['REGEXREPLACE', '文字, 樣式, 新的字, [第幾個], [不分大小寫]', '把符合正規表示式的部分換掉，$1 是第一組括號', 'REGEXREPLACE("0912-345-678", "-", "")', '0912345678', 'sssi?i?', regexReplace],
  ['CONTAINS', '文字或清單, 要找的', '有沒有包含，不分大小寫', 'CONTAINS("起司蛋糕", "蛋糕")', 'TRUE', 'av', includes],
  ['STARTSWITH', '文字, 開頭', '是不是用這幾個字開頭', 'STARTSWITH("起司蛋糕", "起司")', 'TRUE', 'ss', (s, x) => s.toLowerCase().startsWith(x.toLowerCase())],
  ['ENDSWITH', '文字, 結尾', '是不是用這幾個字結尾', 'ENDSWITH("封面.png", ".png")', 'TRUE', 'ss', (s, x) => s.toLowerCase().endsWith(x.toLowerCase())],
  ['LENGTH', '文字或清單', '文字有幾個字，或清單有幾項', 'LENGTH({"a","b","c"})', '3', 'a', (v) => (v instanceof Grid && !(v.rows * v.cols === 1 && typeof v.at(0, 0) === 'string') ? flat(v).filter((x) => !isBlank(x)).length : size(toText(v)))],
  ['ASC', '文字', '全形變半形', 'ASC("ＡＢＣ１２３")', 'ABC123', 's', toHalf],
  ['BIG5', '文字', '半形變全形', 'BIG5("ABC")', 'ＡＢＣ', 's', toFull, { alias: ['DBCS', 'JIS'] }],
  ['NUMBERSTRING', '數字, 類型', '變成中文數字。1 一千二百、2 壹仟貳佰、3 一二〇〇', 'NUMBERSTRING(1234, 2)', '壹仟貳佰參拾肆', 'ni', (n, t) => { need(t >= 1 && t <= 3 && Math.abs(n) < 1e15, '類型是 1、2 或 3，數字不能太大。'); return chineseNumeral(tidy(n), t); }],
  ['ENCODEURL', '文字', '換成可以放在網址裡的寫法', 'ENCODEURL("起司")', '%E8%B5%B7%E5%8F%B8', 's', (s) => encodeURIComponent(s.replace(/[\ud800-\udbff](?![\udc00-\udfff])|(^|[^\ud800-\udbff])[\udc00-\udfff]/g, '$1'))],
  ['PROGRESS', '比例, [長度]', '用方塊畫出進度條', 'PROGRESS(0.6)', '██████░░░░', 'nn?', progress]
]);

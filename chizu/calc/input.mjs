// 使用者打進格子的字 ↔ 存檔的內容 ↔ 計算用的值。
//
// 存檔的內容（raw）只有四種：數字、是非、文字、空白。文字裡有兩種特別的：= 開頭是算式、'2026-12-24' 這種標準寫法是日期或時刻。
// 真的要當文字的（= 開頭、長得像日期…）前面加一個單引號，跟 Excel 打字的習慣一樣。
import { CalcError, DateValue, ERROR_CODES, halfWidth, numberToText, readNumber, tidy } from './values.mjs';
import { parseDate } from './dates.mjs';
import { canonical } from './lexer.mjs';
import { compile } from './parser.mjs';
import { dateForFormat, isDateFormat } from './numfmt.mjs';

const RE_STORED = /^(?:\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2})?)?|\d{1,5}:\d{2}(?::\d{2})?)$/;
const isErrorCode = (s) => s[0] === '#' && ERROR_CODES.includes(s);
const looksSpecial = (s) => s[0] === '=' || s[0] === "'" || isErrorCode(s) || (RE_STORED.test(s) && !!parseDate(s));

/** 一段純文字 → 存檔的寫法。 */
export const textRaw = (s) => (s === '' ? null : looksSpecial(s) ? "'" + s : s);

/** 存檔的內容 → 值。算式不在這裡處理。 */
export function readRaw(raw) {
  if (typeof raw !== 'string') return typeof raw === 'number' ? (Number.isFinite(raw) ? raw : null) : typeof raw === 'boolean' ? raw : null;
  const first = raw.charCodeAt(0);
  if (first === 39) return raw.slice(1);
  if (first >= 48 && first <= 57 && RE_STORED.test(raw)) return parseDate(raw) ?? raw;
  if (first === 35 && isErrorCode(raw)) return new CalcError(raw);
  return raw === '' ? null : raw;
}

/** 值 → 存檔的內容（貼上「只貼值」、匯入時用）。 */
export function rawOf(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : '#NUM!';
  if (typeof value === 'boolean') return value;
  if (value instanceof DateValue) {
    if (value.serial < 0 && value.kind !== 'date' && value.kind !== 'datetime') return value.serial; // 負的時數沒有標準寫法
    const iso = value.toISO().replace(/(?:Z|[+-]\d{2}:\d{2})$/, '');
    return iso.endsWith(':00') && iso.length === 19 ? iso.slice(0, 16) : iso;
  }
  if (value instanceof CalcError) return value.code;
  return textRaw(String(value));
}

const zeros = (n) => (n ? '.' + '0'.repeat(Math.min(n, 10)) : '');
/** 打 1,200 就用千分位顯示、打 5% 就用百分比顯示。 */
function numberFormat({ percent, grouped, currency, decimals }) {
  if (percent) return `0${zeros(decimals)}%`;
  if (currency && decimals) decimals = Math.max(2, decimals); // 有角分就顯示兩位
  if (currency === '元') return `#,##0${zeros(decimals)}"元"`;
  if (currency) return `"${currency.toUpperCase()}"#,##0${zeros(decimals)}`;
  return grouped ? `#,##0${zeros(decimals)}` : '';
}
function dateFormat(text, date, year) {
  if (date.kind === 'time') return /[上下中午早晚凌晨]/.test(text) ? '上午/下午 h:mm' : /[ap]\.?m/i.test(text) ? 'h:mm AM/PM' : '';
  if (date.kind === 'duration') return '[h]:mm';
  const day = /民國|民国/.test(text) ? '"民國"e"年"m"月"d"日"' : /年/.test(text) ? 'yyyy"年"m"月"d"日"' : /^\d{4}-/.test(text) ? 'yyyy-mm-dd' : year ? 'm"月"d"日"' : '';
  return day && date.kind === 'datetime' ? `${day} h:mm` : day;
}

const RE_FRACTION = /^(-?)(\d+)\s+(\d+)\/(\d+)$/;
/** 「+A1*2」這種試算表老手的寫法也當算式，但「- 買牛奶」還是文字。 */
function isSignedFormula(s) {
  if (!/^[+-]\s*[$A-Za-z(@'\p{L}]/u.test(s)) return false;
  try { return compile('=' + s).refs.length > 0; } catch { return false; }
}

/**
 * 使用者打的字 → { raw, num }。num 是建議的顯示格式（格子原本沒有設定格式時才套用）。
 * 0 開頭的一串數字（電話、統編）與 16 位以上的數字（卡號）留成文字，才不會掉零或失真。
 */
export function parseInput(input, { year = null, asText = false } = {}) {
  if (input === null || input === undefined || input === '') return { raw: null };
  if (input instanceof DateValue || input instanceof CalcError) return { raw: rawOf(input) };
  if (typeof input === 'number' || typeof input === 'boolean') return { raw: rawOf(input) };
  const text = String(input), s = halfWidth(text).trim();
  if (text[0] === "'") return { raw: textRaw(text.slice(1)) ?? "'" };
  if (asText) return { raw: textRaw(text) };
  if (s[0] === '=' && s.length > 1) return { raw: canonical('=' + text.trim().slice(1)) };
  if (!s) return { raw: textRaw(text) };
  if (/^\+?\d[\d-]*$/.test(s) && (/^0\d/.test(s) || /^\+?\d{16,}$/.test(s) || /^\+\d{9,}$/.test(s))) return { raw: textRaw(text) };
  const n = readNumber(s);
  if (n) return { raw: n.n, num: numberFormat(n) || undefined };
  const f = RE_FRACTION.exec(s);
  if (f && +f[4]) return { raw: tidy((f[1] ? -1 : 1) * (+f[2] + f[3] / f[4])), num: f[4].length > 1 ? '# ??/??' : '# ?/?' };
  if (/^(true|false)$/i.test(s)) return { raw: /^true$/i.test(s) };
  if (isErrorCode(s.toUpperCase())) return { raw: s.toUpperCase() };
  const plain = parseDate(s), date = plain ?? (year ? parseDate(s, { year }) : null);
  if (date) return { raw: rawOf(date), num: dateFormat(s, date, !plain) || undefined };
  if (isSignedFormula(s)) return { raw: canonical('=' + text.trim()) };
  return { raw: textRaw(text) };
}

/** 存檔的內容 → 編輯框裡的字；原樣再打一次會得到同樣的內容。 */
export function inputText(raw, num = '') {
  if (raw === null || raw === undefined) return '';
  if (typeof raw === 'boolean') return raw ? 'TRUE' : 'FALSE';
  if (typeof raw === 'number') {
    if (/%/.test(num)) return numberToText(tidy(raw * 100)) + '%';
    return isDateFormat(num) ? dateForFormat(raw, num).toString() : numberToText(raw);
  }
  if (raw[0] === '=' || raw[0] === "'") return raw;
  const v = readRaw(raw);
  if (v instanceof DateValue) return v.toString();
  return typeof v !== 'string' || parseInput(raw).raw === raw ? raw : "'" + raw;
}

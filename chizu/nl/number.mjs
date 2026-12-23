// 中文數字與阿拉伯數字。
import { fold } from './fold.mjs';

const VALUES = { 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 壹: 1, 贰: 2, 叁: 3, 参: 3, 肆: 4, 伍: 5, 陆: 6, 柒: 7, 捌: 8, 玖: 9 };
const UNITS = { 十: 10, 拾: 10, 百: 100, 佰: 100, 千: 1000, 仟: 1000 };
const BIG = [['亿', 1e8], ['万', 1e4]];

// 一萬以內：一千零一、兩百五（省略最後的單位）、十二。寫法不通（一十百、百）回 null
function readSmall(s) {
  let total = 0, last = 1e4, zero = false;
  for (let i = 0; i < s.length; i++) {
    let digit = VALUES[s[i]];
    if (digit === 0) { zero = true; if (i === s.length - 1) return s.length === 1 ? 0 : null; continue; }
    if (digit === undefined) { if (UNITS[s[i]] !== 10 || (total && !zero)) return null; digit = 1; } else i++;
    const unit = UNITS[s[i]];
    if (unit === undefined) return i < s.length ? null : total + digit * (last > 10 && last < 1e4 && !zero ? last / 10 : 1);
    if (unit >= last) return null;
    total += digit * unit; last = unit; zero = false;
  }
  return total;
}

function readInteger(s) {
  if (s.length > 1 && [...s].every((c) => VALUES[c] !== undefined)) return +[...s].map((c) => VALUES[c]).join('');
  for (const [name, unit] of BIG) {
    const at = s.lastIndexOf(name);
    if (at < 0) continue;
    const head = readInteger(s.slice(0, at)), tail = s.slice(at + 1);
    if (!head) return null;
    if (!tail) return head * unit;
    const rest = readInteger(tail);
    // 三萬五＝35000；三萬零五＝30005
    return rest === null || rest >= unit ? null : head * unit + rest * (tail.length === 1 && VALUES[tail] ? unit / 10 : 1);
  }
  return s ? readSmall(s) : null;
}

/** '十二'、'兩百五'、'一個半'、'三點五'、'1,200'、'3萬' → 數字；不是數字回 null。 */
export function chineseNumber(input) {
  let s = fold(input).replace(/\s/g, '').replace(/廿/g, '二十').replace(/卅/g, '三十').replace(/卌/g, '四十');
  const sign = /^[负-]/.test(s) ? -1 : 1;
  s = s.replace(/^[负+-]/, '');
  const signed = (n) => (n === null || Number.isNaN(n) ? null : n === 0 ? 0 : sign * n);
  if (!s) return null;
  if (/^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/.test(s)) return signed(+s.replace(/,/g, ''));
  if (s === '半' || s === '一半') return signed(0.5);
  let m = /^(.+?)个?半$/.exec(s);
  if (m) { const n = chineseNumber(m[1]); return n === null ? null : signed(n + 0.5); }
  m = /^(\d+(?:\.\d+)?)([十百千万亿])(.*)$/.exec(s);
  if (m) {
    const unit = UNITS[m[2]] ?? BIG.find((b) => b[0] === m[2])[1], rest = m[3] ? chineseNumber(m[3]) : 0;
    return rest === null || rest >= unit ? null : signed(Math.round(m[1] * unit * 1e6) / 1e6 + rest);
  }
  m = /^(.+)点(.+)$/.exec(s);
  if (m) {
    const whole = readInteger(m[1]), digits = [...m[2]].map((c) => VALUES[c]);
    return whole === null || digits.some((d) => d === undefined) ? null : signed(+`${whole}.${digits.join('')}`);
  }
  return signed(readInteger(s));
}

// 規則裡會遇到的 0–99：阿拉伯數字或中文。十位數要排在單字前面，否則「二十四」只會讀到「二」
export const N = '(?:\\d{1,2}|[二兩三四五六七八九]?十[一二三四五六七八九]?|廿[一二三四五六七八九]?|卅一?|[零〇一二兩三四五六七八九])';
// 數量：可以有小數、半、三位數
export const QTY = '(?:\\d{1,3}(?:\\.\\d+)?|[二兩三四五六七八九]?十[一二三四五六七八九]?|[一兩二三]百|[一二兩三四五六七八九]|半)';
export const num = (s) => chineseNumber(s);
/** s[i] 是不是在一串阿拉伯數字的中間；「12/24三點」的三不是。 */
export const inNumber = (s, i) => /\d/.test(s[i] ?? '') && /[\d.:]/.test(s[i - 1] ?? '');

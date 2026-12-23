// 中文數字：一千二百三十四、壹仟貳佰參拾肆（國字大寫）、一二三四，以及讀回數字。
const LOWER = '〇一二三四五六七八九', UPPER = '零壹貳參肆伍陸柒捌玖';
const SMALL = [['', '十', '百', '千'], ['', '拾', '佰', '仟']], BIG = ['', '萬', '億', '兆', '京'];

/**
 * type 1＝一千二百三十四、2＝壹仟貳佰參拾肆、3＝一二三四、4＝壹貳參肆。
 * width 只給逐字念的 3、4 用，補足前面的零（年份 07 → 〇七）。
 */
export function chineseNumeral(n, type = 1, width = 0) {
  const sign = n < 0 ? '負' : '', [int, frac = ''] = plain(Math.abs(n)).split('.'), upper = type === 2 || type === 4;
  const digits = upper ? UPPER : LOWER, spell = (s) => [...s].map((d) => digits[+d]).join('');
  const tail = frac ? '點' + spell(frac) : '';
  if (type >= 3) return sign + spell(int.padStart(width, '0')) + tail;
  return sign + readInteger(int, upper) + tail;
}
const plain = (n) => (Number.isInteger(n) ? BigInt(n).toString() : String(n).includes('e') ? n.toFixed(12).replace(/0+$/, '') : String(n));

function readInteger(s, upper) {
  const digits = upper ? UPPER : '零' + LOWER.slice(1), units = SMALL[upper ? 1 : 0];
  if (/^0+$/.test(s)) return digits[0];
  if (s.length > 20) return [...s].map((d) => digits[+d]).join('');
  const groups = s.padStart(Math.ceil(s.length / 4) * 4, '0').match(/.{4}/g);
  let out = '', gap = false;
  groups.forEach((g, i) => {
    if (g === '0000') { gap = out !== ''; return; }
    let part = '', zero = false;
    [...g].forEach((d, k) => {
      if (d === '0') { zero = part !== ''; return; }
      part += (zero ? digits[0] : '') + digits[+d] + units[3 - k];
      zero = false;
    });
    out += (out && (gap || g[0] === '0') ? digits[0] : '') + part + BIG[groups.length - 1 - i];
    gap = false;
  });
  return upper ? out : out.replace(/^一十/, '十');
}

const VALUE = { 〇: 0, 零: 0, 一: 1, 二: 2, 兩: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 壹: 1, 貳: 2, 參: 3, 肆: 4, 伍: 5, 陸: 6, 柒: 7, 捌: 8, 玖: 9 };
const UNIT = { 十: 10, 拾: 10, 百: 100, 佰: 100, 千: 1000, 仟: 1000, 萬: 1e4, 万: 1e4, 億: 1e8, 亿: 1e8, 兆: 1e12 };
export const CHINESE_DIGITS = Object.keys(VALUE).join('') + Object.keys(UNIT).join('');

/** 三百二十、兩萬五、一點五、二〇二六、半 → 數字；讀不懂回 null。 */
export function readChinese(text) {
  const s = text.trim();
  if (s === '半') return 0.5;
  if (!s || [...s].some((c) => !(c in VALUE) && !(c in UNIT) && c !== '點' && c !== '点')) return null;
  const [head, tail, more] = s.split(/[點点]/);
  if (more !== undefined || (tail !== undefined && (!tail || [...tail].some((c) => !(c in VALUE))))) return null;
  const whole = head ? readWhole(head) : 0;
  if (whole === null) return null;
  return tail ? Number(`${whole}.${[...tail].map((c) => VALUE[c]).join('')}`) : whole;
}

function readWhole(s) {
  const chars = [...s];
  if (!chars.some((c) => c in UNIT)) return Number(chars.map((c) => VALUE[c]).join(''));
  let total = 0, section = 0, digit = null, last = 0;
  for (const c of chars) {
    if (c in VALUE) {
      if (digit) return null;
      digit = VALUE[c];
      if (!digit) last = 0; // 「一百零五」的五不是「五十」
      continue;
    }
    const u = UNIT[c];
    if (u !== 10 && digit === null && !(u >= 1e4 && (section || total))) return null; // 單獨一個「萬」「百」不是數字
    if (u >= 1e4) { total = u > 1e4 && total && total < u ? (total + section + (digit || 0)) * u : total + (section + (digit || 0)) * u; section = 0; } else section += (digit ?? 1) * u;
    digit = null; last = u;
  }
  // 口語省略最後的單位：三萬五＝35000、兩百五＝250
  return total + section + (digit ? digit * (last >= 100 ? last / 10 : 1) : 0);
}

// 金額怎麼寫、鍵盤上的算式怎麼算。純函式，不碰儲存；換算要的匯率從參數進來。
import { CURRENCIES } from '../../calc/units.mjs';

const NAMES = new Map(CURRENCIES.map((c) => [c.code, c.name]));
export const CODES = CURRENCIES.map((c) => c.code);
export const nameOf = (code) => NAMES.get(code) || code || '';
const cents = (n) => Math.round((Number(n) || 0) * 100) / 100;

/** 1234.5 → '1,234.50'；整數不帶小數 */
export function num(n) {
  const v = cents(n);
  return v.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 });
}
/** 台幣寫「120 元」，外幣把幣別寫在前面「日圓 1,200」：¥ 分不出是日圓還是人民幣 */
export const money = (n, cur = 'TWD') => (cur === 'TWD' ? `${num(n)} 元` : `${nameOf(cur)} ${num(n)}`);
export const round = cents;

const OPS = '+−×÷';
const tidy = (s) =>
  String(s ?? '')
    .replace(/[*xX]/g, '×')
    .replace(/\//g, '÷')
    .replace(/-/g, '−')
    .replace(/[^\d.+−×÷]/g, '');
/** '120+45×2' → 210。先乘除後加減；停在符號上就先不管那個符號。算不出來回 null */
export function work(src) {
  const parts = tidy(src)
    .replace(/[+−×÷.]+$/, '')
    .match(/\d+\.?\d*|\.\d+|[+−×÷]/g);
  if (!parts) return null;
  let total = 0,
    sign = 1,
    now = null,
    op = '';
  for (const p of parts) {
    if (/\d/.test(p)) now = now === null || !op ? +p : op === '×' ? now * p : now / p;
    else if (p === '×' || p === '÷') op = p;
    else {
      total += sign * (now ?? 0);
      now = null;
      op = '';
      sign = p === '−' ? -1 : 1;
    }
  }
  total += sign * (now ?? 0);
  return Number.isFinite(total) ? cents(total) : null;
}
export const isSum = (expr) => /\d[+−×÷]/.test(expr);

/** 按一個鍵之後的算式。key：0–9、00、.、+−×÷、back、clear */
export function press(expr, key) {
  if (key === 'clear') return '';
  if (key === 'back') return expr.slice(0, -1);
  const last = expr.at(-1) || '',
    n = /[\d.]*$/.exec(expr)[0];
  if (OPS.includes(key)) return !expr ? '' : OPS.includes(last) ? expr.slice(0, -1) + key : expr.replace(/\.$/, '') + key;
  if (expr.length > 40) return expr;
  if (key === '.') return n.includes('.') ? expr : expr + (n ? '.' : '0.');
  if (/^0+$/.test(key) && (!n || n === '0')) return n ? expr : key === '00' ? expr : expr + '0';
  if (/\.\d\d$/.test(n) || (!n.includes('.') && (n + key).length > 9)) return expr; // 小數兩位、整數九位就夠了，多打的不理
  return (n === '0' ? expr.slice(0, -1) : expr) + key;
}
/** 給人看的算式：數字加千分位 */
export const showSum = (expr) =>
  expr
    .replace(/\d+(?:\.\d*)?/g, (s) => {
      const [a, b] = s.split('.');
      return Number(a).toLocaleString('en-US') + (b === undefined ? '' : '.' + b);
    })
    .replace(/([+−×÷])/g, ' $1 ');

// 小遊戲和同好匹配共用的小工具：同一個種子永遠一樣的亂數、撕過的紙邊、手蓋的偏移。
export const hash = (s) => { let x = 2166136261; for (const c of String(s ?? '')) x = Math.imul(x ^ c.codePointAt(0), 16777619); x ^= x >>> 13; x = Math.imul(x, 0x5bd1e995); return (x ^ (x >>> 15)) >>> 0; };
/** const r = dice('誰'); r() → 0 到 1；r(6) → 0 到 5 的整數；同一個種子每次都一樣，重畫才不會跳 */
export function dice(seed) {
  let a = typeof seed === 'number' ? seed >>> 0 : hash(seed);
  return (n) => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; const v = ((t ^ (t >>> 14)) >>> 0) / 4294967296; return n ? Math.floor(v * n) : v; };
}
/** 撕過的邊：給 clip-path 用的多邊形。side＝哪一邊是撕的，deep＝最深撕到幾 %（或 '7px' 這種長度的上限） */
export function ragged(seed, side = 'bottom', deep = 60, steps = 9) {
  const r = dice(seed), unit = typeof deep === 'string' ? 'px' : '%', max = parseFloat(deep), cut = [];
  for (let i = 0; i <= steps; i++) cut.push([(i / steps * 100).toFixed(1) + '%', (max * (.15 + r() * .85)).toFixed(1) + unit]);
  const far = (v) => 'calc(100% - ' + v + ')';
  if (side === 'left') return 'polygon(' + ['100% 0', '100% 100%', ...cut.reverse().map(([a, b]) => b + ' ' + a)].join(', ') + ')';
  if (side === 'top') return 'polygon(' + ['100% 100%', '0 100%', ...cut.map(([a, b]) => a + ' ' + b)].join(', ') + ')';
  return 'polygon(' + ['0 0', '100% 0', ...cut.reverse().map(([a, b]) => a + ' ' + far(b))].join(', ') + ')';
}
/** 字有多寬：中文一個字算 1，英文數字算一半多 */
export const width = (s) => [...String(s ?? '')].reduce((n, c) => n + (c.codePointAt(0) < 0x2e80 ? .56 : 1), 0);
export const cut = (s, n) => { const c = [...String(s ?? '')]; return c.length > n ? c.slice(0, n - 1).join('') + '…' : c.join(''); };
const CN = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
/** 1 → 一、12 → 十二、25 → 二十五 */
export const cn = (n) => (n <= 10 ? CN[n] : n < 20 ? '十' + CN[n - 10] : n < 100 ? CN[Math.floor(n / 10)] + '十' + (n % 10 ? CN[n % 10] : '') : String(n));

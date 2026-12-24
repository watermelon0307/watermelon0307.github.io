// 手寫的筆劃：鉛筆寫的 A 到 F、○ ✕，紅筆的分數、打勾打叉。全部是一筆一筆的線，不是字型。
import { h, svg } from '../../social/kit.mjs';

const D = {
  0: 'M20 6C8 8 5 22 6 34C7 46 14 52 22 50C32 47 36 34 34 22C32 11 26 4 17 7', 1: 'M12 14C17 12 20 9 22 5C21 20 20 36 19 51', 2: 'M8 16C9 8 16 4 23 6C31 9 31 18 26 26C21 34 13 42 7 49C15 46 25 47 35 48',
  3: 'M9 10C15 4 28 4 28 13C28 21 20 24 15 25C25 24 33 29 31 38C29 48 15 53 7 45', 4: 'M24 5C18 16 11 26 5 34C15 33 26 33 36 32M25 20C24 31 23 42 22 53', 5: 'M31 7C25 8 18 8 12 8C11 14 10 19 9 25C16 20 29 21 31 32C32 44 17 54 6 46',
  6: 'M28 6C17 10 8 22 7 35C7 46 14 52 21 50C30 48 33 38 28 32C22 26 11 30 8 38', 7: 'M6 10C15 10 25 9 34 7C27 20 20 35 16 52M12 30C18 29 24 28 29 27', 8: 'M28 11C22 3 9 6 10 15C11 24 29 26 31 38C32 49 15 54 9 45C4 36 22 27 28 19C31 14 30 12 26 9', 9: 'M30 16C27 6 12 5 9 16C7 27 20 30 28 22C31 19 31 14 30 12C30 26 28 40 22 52',
  A: 'M6 50C12 34 17 18 21 6C25 20 30 36 35 50M11 34C18 33 25 33 31 33', B: 'M10 7C10 22 10 37 9 50M10 8C22 4 30 10 27 18C25 25 17 27 11 27C23 25 33 30 31 40C29 49 18 52 9 49', C: 'M33 14C27 5 14 6 9 18C4 32 9 48 21 50C27 51 32 47 35 42',
  D: 'M10 7C10 22 10 36 9 50M10 8C26 6 35 18 33 31C31 45 20 51 9 49', E: 'M31 8C24 8 17 8 10 9C10 22 10 36 9 49C17 49 25 49 33 48M10 28C16 28 22 27 28 27', F: 'M31 8C24 8 17 8 10 9C10 22 10 37 9 51M10 29C16 29 22 28 28 28',
  o: 'M20 7C8 8 4 20 5 30C7 43 17 50 26 46C36 41 37 26 33 17C30 10 24 6 15 9', x: 'M7 8C17 18 27 32 35 46M34 7C25 18 15 32 5 46', v: 'M2 28C7 31 11 38 14 46C20 28 32 11 46 2'
};
/** 一個手寫的字。o：{ red 紅筆, label } */
export const pen = (c, o = {}) => svg('svg.study-pen', { viewBox: '0 0 40 56', class: [o.red && 'red', c === 'v' && 'tick'], 'data-so': '', key: o.key, role: o.label ? 'img' : undefined, 'aria-label': o.label, 'aria-hidden': o.label ? undefined : 'true' }, svg('path', { d: D[c] || '' }));
/** 紅筆打的分數，底下畫兩條線 */
export const score = (n) => h('span.study-score', { role: 'img', 'aria-label': n + ' 分' }, h('span', String(n).split('').map((c, i) => pen(c, { red: true, key: i }))), svg('svg.under', { viewBox: '0 0 80 12', preserveAspectRatio: 'none', 'data-so': '', 'aria-hidden': 'true' }, svg('path', { d: 'M3 4C24 2 52 3 77 2M8 10C28 8 54 9 74 7' })));
export const LETTER = 'ABCDEF';
/** 一個答案寫出來的樣子 */
export const written = (q, a, o) => (a == null ? null : q.t === 'one' ? pen(LETTER[a], o) : q.t === 'tf' ? pen(a ? 'o' : 'x', o) : null);
export const spoken = (q, a) => (a == null ? '沒寫' : q.t === 'one' ? LETTER[a] : q.t === 'tf' ? (a ? '對' : '錯') : String(a));

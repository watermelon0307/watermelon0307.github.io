// 瓶子和裡面的紙條。紙條的位置由順序決定，每次看都在同一個地方。
import { html } from '../../core/lib.mjs';
import { cx } from '../../core/ui.mjs';

const hash = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const ROWS = [[58, 5], [54, 5], [58, 4], [60, 5], [62, 4], [66, 4], [74, 3]];           // 每一層從哪裡開始、放幾張，由下往上
function spot(i) { let row = 0, k = i; while (row < ROWS.length - 1 && k >= ROWS[row][1]) k -= ROWS[row++][1]; const [x0, n] = ROWS[row]; return [x0 + (k * (220 - x0 * 2 - 26)) / Math.max(1, n - 1), 210 - row * 21]; }
export const MOST = ROWS.reduce((n, r) => n + r[1], 0);
export function Jar({ slips, shake, fresh, class: c }) {
  return html`<svg class=${cx('bt-jar', shake && 'is-shake', c)} viewBox="0 0 220 262" aria-hidden="true">
    <path class="bt-glass" d="M78 22h64v18c0 13 40 22 40 60v114c0 21-13 34-34 34H72c-21 0-34-13-34-34V100c0-38 40-47 40-60z" />
    <g class="bt-in">${slips.slice(-MOST).map((s, i) => { const h = hash(s.id), [x, y] = spot(i); return html`<g key=${s.id} transform=${`translate(${(x + (h % 9) - 4).toFixed(1)} ${y + (h % 5)}) rotate(${(h % 50) - 25} 13 9)`}><g class=${cx('bt-p t-' + s.color, fresh === s.id && 'is-new')}><rect width="28" height="19" rx="2" /><path d="M0 6.5h28M4 11h15M4 14.5h10" /></g></g>`; })}</g>
    <path class="bt-shine" d="M52 112c0-14 6-22 13-29M50 128v40" /><rect class="bt-lip" x="70" y="12" width="80" height="13" rx="6.5" />
  </svg>`;
}

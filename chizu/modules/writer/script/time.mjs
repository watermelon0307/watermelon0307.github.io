/** 75 → 1:15；3725 → 1:02:05 */
export const fmtSec = (n) => { const s = Math.round(n || 0), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, two = (x) => String(x).padStart(2, '0'); return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`; };
/** 說給人聽的長度：大約 12 分鐘 */
export const sayLength = (n) => (n < 50 ? `大約 ${Math.max(5, Math.round(n / 5) * 5)} 秒` : `大約 ${Math.max(1, Math.round(n / 60))} 分鐘`);

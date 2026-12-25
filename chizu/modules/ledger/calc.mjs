// 記帳用的小算式：只有加減乘除，先乘除後加減。算到一半（最後是運算符號）就先算前面的。
export const OPS = '+−×÷';
const norm = (s) => String(s || '').replace(/[,\s$]/g, '').replace(/[-–—]/g, '−').replace(/[*xX]/g, '×').replace(/\//g, '÷').replace(/＋/g, '+').replace(/[０-９]/g, (d) => '０１２３４５６７８９'.indexOf(d)).replace(/．/g, '.');
export const tidy = (s) => norm(s).replace(/[^\d.+−×÷]/g, '').replace(/^[+×÷]+/, '');
export function solve(s) {
  const t = tidy(s).replace(/[+−×÷.]+$/, ''); if (!t) return null; const nums = t.split(/[+−×÷]/), ops = t.replace(/^−/, '0−').match(/[+−×÷]/g) || [], v = (t[0] === '−' ? ['0', ...nums.slice(1)] : nums).map(Number); if (v.some((n) => !Number.isFinite(n))) return null;
  const a = [v[0]], o = []; for (let i = 0; i < ops.length; i++) { const n = v[i + 1]; if (n === undefined) return null; if (ops[i] === '×') a.push(a.pop() * n); else if (ops[i] === '÷') { if (!n) return null; a.push(a.pop() / n); } else { o.push(ops[i]); a.push(n); } }
  const r = a.slice(1).reduce((x, n, i) => (o[i] === '+' ? x + n : x - n), a[0]); return Number.isFinite(r) ? Math.round(r * 100) / 100 : null;
}
/** 按一個鍵。連按兩個符號換成後面那個；同一個數字只有一個小數點 */
export function press(s, k) {
  if (k === 'back') return s.slice(0, -1); if (OPS.includes(k)) return !s ? s : OPS.includes(s.at(-1)) ? s.slice(0, -1) + k : s + k; const cur = s.split(/[+−×÷]/).at(-1);
  if (k === '.') return cur.includes('.') ? s : s + (cur ? '.' : '0.'); if (k === '00' && !cur) return s; if (cur === '0') return s.slice(0, -1) + k; if (/\.\d\d$/.test(cur) || cur.length >= 10) return s; return s + k;
}
export const pretty = (s) => s.replace(/\d+(?=\.|$|[+−×÷])/g, (n, i) => (s[i - 1] === '.' ? n : (+n).toLocaleString('en-US'))).replace(/([+−×÷])/g, ' $1 ').trim();

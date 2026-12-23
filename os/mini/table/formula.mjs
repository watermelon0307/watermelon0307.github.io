// 公式：四則、括號、幾個小函式。存的時候欄位用編號（{ab12}），改欄名不會壞；給人看、讓人打的時候用欄名。
//   toText('{a}*{b}', cols) → '單價×數量'    toCode('單價 × 數量', cols) → '{a}*{b}'
//   const f = compile('{a}*{b}'); f.error || f.run((欄) => 數字或 null)
const FUNCS = { 加總: 'sum', 平均: 'avg', 最大: 'max', 最小: 'min', 取整: 'round' }, NAMES = Object.fromEntries(Object.entries(FUNCS).map(([a, b]) => [b, a]));
const fail = (m) => { throw new Error(m); };

/** 打的字 → 存的樣子。欄名長的先比，「總價」才不會被「價」吃掉 */
export function toCode(text, cols) {
  const names = cols.map((c) => [c.n, c.id]).filter(([n]) => n).sort((a, b) => b[0].length - a[0].length); let out = '', i = 0;
  text = String(text).normalize('NFKC').replace(/×|✕/g, '*').replace(/÷/g, '/').replace(/[−–—]/g, '-').replace(/、/g, ',');
  while (i < text.length) {
    const hit = names.find(([n]) => text.startsWith(n.normalize('NFKC'), i)); if (hit) { out += '{' + hit[1] + '}'; i += hit[0].normalize('NFKC').length; continue; }
    const fn = Object.keys(FUNCS).find((f) => text.startsWith(f, i)); if (fn) { out += FUNCS[fn]; i += fn.length; continue; }
    if (text.startsWith('今天', i)) { out += 'today'; i += 2; continue; }
    out += text[i++];
  }
  return out.replace(/\s+/g, '');
}
export const toText = (code, cols) => String(code || '').replace(/\{([^}]*)\}/g, (_, id) => cols.find((c) => c.id === id)?.n || '（刪掉的欄位）').replace(/sum|avg|max|min|round/g, (f) => NAMES[f]).replace(/today/g, '今天').replace(/\*/g, ' × ').replace(/\//g, ' ÷ ').replace(/\+/g, ' + ').replace(/-/g, ' − ').replace(/,/g, '、');
export const refs = (code) => [...String(code || '').matchAll(/\{([^}]*)\}/g)].map((m) => m[1]);

/** 讀成可以算的樣子。沒填的欄當 0，全部都沒填就不算（空白） */
export function compile(code) {
  const src = String(code || ''), use = refs(src); let at = 0;
  const eat = (c) => (src[at] === c ? (at++, true) : false), all = (fs) => (get) => fs.map((f) => f(get)).filter((x) => x != null);
  const expr = () => { let a = term(); for (;;) { if (eat('+')) { const l = a, r = term(); a = (g) => (l(g) ?? 0) + (r(g) ?? 0); } else if (eat('-')) { const l = a, r = term(); a = (g) => (l(g) ?? 0) - (r(g) ?? 0); } else return a; } };
  const term = () => { let a = sign(); for (;;) { if (eat('*')) { const l = a, r = sign(); a = (g) => (l(g) ?? 0) * (r(g) ?? 0); } else if (eat('/')) { const l = a, r = sign(); a = (g) => (l(g) ?? 0) / (r(g) ?? 0); } else return a; } };
  const sign = () => { if (eat('-')) { const f = sign(); return (g) => -(f(g) ?? 0); } return one(); };
  const one = () => {
    if (eat('(')) { const f = expr(); eat(')') || fail('少了右邊的括號'); return f; }
    if (src[at] === '{') { const e = src.indexOf('}', at), id = src.slice(at + 1, e); at = e + 1; return (g) => g(id); }
    const n = /^\d+(\.\d+)?/.exec(src.slice(at)); if (n) { at += n[0].length; const v = +n[0]; return () => v; }
    if (src.startsWith('today', at)) { at += 5; return () => today(); }
    const f = /^(sum|avg|max|min|round)\(/.exec(src.slice(at)); if (!f) fail(at >= src.length ? '後面還少一個數字或欄位' : '「' + src.slice(at, at + 8) + '」看不懂');
    at += f[0].length; const list = []; if (!eat(')')) { do list.push(expr()); while (eat(',')); eat(')') || fail('少了右邊的括號'); }
    if (!list.length) fail(NAMES[f[1]] + '裡要放欄位'); const vals = all(list);
    return { sum: (g) => vals(g).reduce((a, b) => a + b, 0), avg: (g) => { const v = vals(g); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; }, max: (g) => { const v = vals(g); return v.length ? Math.max(...v) : null; }, min: (g) => { const v = vals(g); return v.length ? Math.min(...v) : null; }, round: (g) => { const k = 10 ** Math.min(6, Math.max(0, list[1]?.(g) || 0)); return Math.round((list[0](g) ?? 0) * k) / k; } }[f[1]];
  };
  try {
    if (!src) fail('還沒寫公式'); const f = expr(); if (at < src.length) fail('「' + src.slice(at, at + 8) + '」看不懂');
    return { refs: use, run: (get) => { if (use.length && use.every((id) => get(id) == null)) return null; const v = f(get); return Number.isFinite(v) ? v : NaN; } };
  } catch (e) { return { refs: use, error: e.message, run: () => null }; }
}
/** 日期拿來算的時候是「第幾天」：到期日 − 今天＝還有幾天 */
export const today = () => { const d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5; };
export const dayNo = (s) => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s || ''); return m ? Date.UTC(+m[1], m[2] - 1, +m[3]) / 864e5 : null; };
